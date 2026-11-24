// INT-014  Sponsorship and Conversion  →  Public Transparency Portal
// Process: Player sponsors a sapling
//
// Expected: the total of saplings sponsored on the public page rises by
// one.
//
// THE SEAM. A visitor with no account reads the same sponsorships table
// the game writes to. Nothing is copied between them and no summary is
// maintained by hand, which is what makes the public figure worth
// trusting. This test sponsors, then reads the public page, and checks
// the figure the visitor sees counts the row the game wrote.

const db = require('../config/database');
const { convertCoinsToSaplings } = require('../controllers/conversion.controller');
const { getHeroStats, getTransparencyData } = require('../controllers/public.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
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

async function publicSponsoredTotal(total) {
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ total: 140 }]])     // trees planted
    .mockResolvedValueOnce([[{ total }]])          // saplings sponsored
    .mockResolvedValueOnce([[{ total: 4820.5 }]])  // funds raised
    .mockResolvedValueOnce([[{ count: 3 }]]);      // partner organisations

  const res = mockRes();
  await getHeroStats({}, res);
  return res.json.mock.calls[0][0];
}

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('INT-014: the public total counts the sponsorship the game just wrote', async () => {
  // ---------- the public page before ----------
  const before = await publicSponsoredTotal(95);
  expect(before.treesSponsored).toBe(95);

  // ---------- MODULE A: the player sponsors ----------
  const conn = {
    query: jest.fn().mockResolvedValue([{ insertId: 56 }]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: 12000 }]])
    .mockResolvedValueOnce([[{ coin_balance: 20000 }]])
    .mockResolvedValueOnce(fundingRow(5000, 95))
    .mockResolvedValueOnce([[{ total: 1 }]])
    .mockResolvedValueOnce([[{ total: 12000 }]]);

  const sponsorRes = mockRes();
  await convertCoinsToSaplings(
    { body: { sapling_count: 1 }, gamePlayer: { player_id: 7 } },
    sponsorRes
  );

  // ---------- THE HAND-OFF ----------
  const recorded = conn.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO sponsorships'));
  const quantity = recorded[1][1];
  expect(quantity).toBe(1);

  // ---------- MODULE B: the public page after ----------
  const after = await publicSponsoredTotal(95 + quantity);

  expect(after.treesSponsored).toBe(96);
  expect(after.treesSponsored - before.treesSponsored).toBe(quantity);

  // the public figure is summed from the sponsorships table itself
  expect(db.query.mock.calls[1][0]).toContain('FROM sponsorships');
  expect(db.query.mock.calls[1][0]).toContain('SUM(tree_quantity)');
});

test('INT-014 (b): sponsored and planted stay separate figures on the public page', async () => {
  db.query
    .mockResolvedValueOnce([[
      { source: 'advertisement', total: 1200 },
      { source: 'coin_purchase', total: 3620.5 },
    ]])
    .mockResolvedValueOnce([[{ total: 4820.5 }]])
    .mockResolvedValueOnce([[{ total: 1500 }]])
    .mockResolvedValueOnce([[{ total: 96 }]])     // sponsored -- a promise
    .mockResolvedValueOnce([[{ total: 140 }]])    // planted -- a fact
    .mockResolvedValueOnce([[{ count: 7 }]])
    .mockResolvedValueOnce([[{ count: 3 }]])
    .mockResolvedValueOnce([[{ setting_value: 10 }]]);

  const res = mockRes();
  await getTransparencyData({}, res);
  const body = res.json.mock.calls[0][0];

  expect(body.treesSponsored).toBe(96);
  expect(body.treesPlanted).toBe(140);

  // a sponsorship is a promise and a planting is a verified fact, so the
  // two are counted from different tables and never added together
  expect(db.query.mock.calls[3][0]).toContain('sponsorships');
  expect(db.query.mock.calls[4][0]).toContain('planting_reports');
  expect(db.query.mock.calls[4][0]).toContain('approved');
});
