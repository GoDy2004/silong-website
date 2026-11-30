// CASE-093  Administrator Saves a New Conversion Rate
// Module: Admin Portal                 Function: Manage Coin Conversion Settings
//
// Administrator saves a new number of coins required for one sapling.
// Expected: the new rate is stored, the previous rate is kept in the
// history, and the change is used in the next conversion without the
// service being restarted.

const db = require('../config/database');
const {
  adminUpdateRate,
  adminGetSettings,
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

// The sponsorship now runs inside one transaction that locks the chosen
// project and the wallet. This connection answers each statement by what
// it is, so the test does not depend on statement order.
function fakeConn({ balance, projectRemaining = 100, project = { project_id: 3, title: 'Mangrove Restoration', status: 'active', target_saplings: 100, ngo_id: 4, end_date: null } } = {}) {
  const conn = {
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
    query: jest.fn(async (sql) => {
      if (sql.includes('FROM reforestation_projects')) return [[project]];
      if (sql.includes('SUM(tree_quantity)') && sql.includes('project_id')) return [[{ sponsored: project.target_saplings - projectRemaining }]];
      if (sql.includes('FROM player_wallets')) return [[{ coin_balance: balance }]];
      return [{ insertId: 55, affectedRows: 1 }];
    }),
  };
  db.getConnection.mockResolvedValue(conn);
  return conn;
}

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

// The funding gate reads ONE row holding the raw figures and derives
// everything from them -- saplingsStillFunded() in conversion.controller.js
// floors (revenue less the operating slice) by the sapling cost, then takes
// the larger of what is committed and what is allocated. So the mock feeds
// the raw figures, not the derived ones.
beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('CASE-093: the new rate is stored as the active one', async () => {
  db.query.mockResolvedValueOnce([{}]).mockResolvedValueOnce([{}]);

  const res = mockRes();
  await adminUpdateRate(
    { body: { coins_per_sapling: 8000 }, user: { id: 1 }, ip: '::1' },
    res
  );

  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ coins_per_sapling: 8000 })
  );
  expect(db.query.mock.calls[1][0]).toContain('is_active');
  expect(db.query.mock.calls[1][1][0]).toBe(8000);
});

test('CASE-093 (b): earlier rates are kept and shown in the history', async () => {
  db.query.mockResolvedValueOnce([[
    { setting_id: 4, coins_per_sapling: 8000, is_active: 1, updated_by_name: 'admin' },
    { setting_id: 3, coins_per_sapling: 12000, is_active: 0, updated_by_name: 'admin' },
    { setting_id: 2, coins_per_sapling: 15000, is_active: 0, updated_by_name: 'admin' },
  ]]);

  const res = mockRes();
  await adminGetSettings({}, res);

  const rows = res.json.mock.calls[0][0];
  expect(rows).toHaveLength(3);
  expect(rows[0].is_active).toBe(1);

  // the older rows are still there, switched off rather than deleted
  expect(rows.slice(1).every((r) => r.is_active === 0)).toBe(true);
  expect(rows.map((r) => r.coins_per_sapling)).toEqual([8000, 12000, 15000]);
});

test('CASE-093 (c): the very next conversion charges the new rate', async () => {
  const conn = fakeConn({ balance: 10000 });

  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: 8000 }]])    // the new rate
    .mockResolvedValueOnce([[{ revenue: 300, allocated: 0, sponsored: 0,
        operating_percent: 10, sapling_cost: 25 }]])
    .mockResolvedValueOnce([[{ total: 1 }]])
    .mockResolvedValueOnce([[{ total: 8000 }]]);

  const res = mockRes();
  await convertCoinsToSaplings(
    { body: { sapling_count: 1, project_id: 3 }, gamePlayer: { player_id: 7 } },
    res
  );

  // 8,000 was charged, not the 12,000 that was in force before
  expect(res.json.mock.calls[0][0].coins_used).toBe(8000);

  const deduct = conn.query.mock.calls.find((c) => c[0].includes('UPDATE player_wallets'));
  expect(deduct[1]).toEqual([8000, 7]);
});
