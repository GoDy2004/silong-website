// INT-022  Admin Portal  →  Game Impact Panel
// Process: Administrator changes the coins required per sapling
//
// Expected: the game shows the new requirement without the player
// reinstalling or restarting it.
//
// THE SEAM. The rate is not built into the application. The portal writes
// a new active row; the impact panel asks for the active row every time
// it opens. That is the whole reason a change takes effect at once. This
// test changes the rate, takes the figure the portal actually stored, and
// checks the game's own endpoint answers with it -- and that a sponsorship
// made straight afterwards is charged at the new price.

const db = require('../config/database');
const {
  adminUpdateRate,
  getConversionRate,
  getPlayerConversionProgress,
  convertCoinsToSaplings,
} = require('../controllers/conversion.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/audit.service', () => ({ log: jest.fn() }));
jest.mock('../services/notification.service', () => ({
  checkAchievements: jest.fn(),
  updateWeeklyTaskProgress: jest.fn(),
  updatePlayerRank: jest.fn(),
  create: jest.fn(),
}));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function fundingRow(revenue, sponsored) {
  return [[{ revenue, allocated: 0, sponsored, operating_percent: 10, sapling_cost: 25 }]];
}

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('INT-022: the rate the portal stores is the rate the game asks for next', async () => {
  // ---------- what the game is showing now ----------
  db.query
    .mockResolvedValueOnce([[{ setting_id: 3, coins_per_sapling: 12000, is_active: 1 }]])
    .mockResolvedValueOnce(fundingRow(5000, 0));

  const before = mockRes();
  await getConversionRate({}, before);
  expect(before.json.mock.calls[0][0].coins_per_sapling).toBe(12000);

  // ---------- MODULE A: the administrator lowers it ----------
  db.query.mockReset();
  db.query.mockResolvedValueOnce([{}]).mockResolvedValueOnce([{}]);

  const updateRes = mockRes();
  await adminUpdateRate(
    { body: { coins_per_sapling: 8000, description: 'Lowered for the pilot run' },
      user: { id: 1 }, ip: '::1' },
    updateRes
  );

  // ---------- THE HAND-OFF ----------
  const deactivate = db.query.mock.calls[0];
  const insert = db.query.mock.calls[1];
  const newRate = insert[1][0];

  // exactly one row stays active, so there is never a question of which
  // rate is in force
  expect(deactivate[0]).toContain('SET is_active = 0');
  expect(insert[0]).toContain('INSERT INTO conversion_settings');
  expect(newRate).toBe(8000);

  // ---------- MODULE B: the game's next request ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ setting_id: 4, coins_per_sapling: newRate, is_active: 1 }]])
    .mockResolvedValueOnce(fundingRow(5000, 0));

  const after = mockRes();
  await getConversionRate({}, after);

  expect(after.json.mock.calls[0][0].coins_per_sapling).toBe(8000);

  // the game reads whichever row is active -- no version, no cache, no
  // reinstall
  expect(db.query.mock.calls[0][0]).toContain('WHERE is_active = 1');

  // ---------- and the impact panel recalculates against it ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: newRate }]])
    .mockResolvedValueOnce([[{ coin_balance: 6000 }]])
    .mockResolvedValueOnce([[{ total_coins_converted: 0, total_saplings_sponsored: 0 }]])
    .mockResolvedValueOnce([[{ total: 0 }]]);

  const panelRes = mockRes();
  await getPlayerConversionProgress({ gamePlayer: { player_id: 7 } }, panelRes);
  const panel = panelRes.json.mock.calls[0][0];

  // 6,000 coins was half way at the old rate; at the new one it is
  // three quarters of the way
  expect(panel.coins_per_sapling).toBe(8000);
  expect(panel.progress_percent).toBe(75);
});

test('INT-022 (b): the very next sponsorship is charged the new price', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([{ insertId: 60 }]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: 8000 }]])
    .mockResolvedValueOnce([[{ coin_balance: 10000 }]])
    .mockResolvedValueOnce(fundingRow(5000, 0))
    .mockResolvedValueOnce([[{ total: 1 }]])
    .mockResolvedValueOnce([[{ total: 8000 }]]);

  const res = mockRes();
  await convertCoinsToSaplings(
    { body: { sapling_count: 1 }, gamePlayer: { player_id: 7 } },
    res
  );

  expect(res.json.mock.calls[0][0].coins_used).toBe(8000);

  const deduct = conn.query.mock.calls.find((c) =>
    c[0].includes('UPDATE player_wallets'));
  expect(deduct[1]).toEqual([8000, 7]);
});
