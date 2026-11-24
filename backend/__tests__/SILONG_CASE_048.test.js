// CASE-048  Sponsorship Refused Beyond the Funding Limit
// Module: Sponsorship and Conversion   Function: Funding Limit
//
// Player attempts to sponsor more saplings than the revenue recorded by
// the platform can pay for.
// Expected: the request is refused and the player is told how many funded
// saplings remain, so no tree is promised that cannot be paid for.
//
// The player here holds plenty of coins. Only the funding gate stops them.

const db = require('../config/database');
const { convertCoinsToSaplings } = require('../controllers/conversion.controller');

jest.mock('../config/database', () => ({
  query: jest.fn(),
  getConnection: jest.fn(),
}));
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

// The funding gate reads ONE row holding the raw figures and derives
// everything from them -- saplingsStillFunded() in conversion.controller.js
// floors (revenue less the operating slice) by the sapling cost, then takes
// the larger of what is committed and what is allocated. So the mock feeds
// the raw figures, not the derived ones.
beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('CASE-048: sponsoring beyond the funded saplings is refused, and the remainder is stated', async () => {
  const RATE = 12000;

  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: RATE }]])
    .mockResolvedValueOnce([[{ coin_balance: 60000 }]])        // enough for 5
    .mockResolvedValueOnce([[{ revenue: 300, allocated: 0, sponsored: 8,
        operating_percent: 10, sapling_cost: 25 }]]);

  const req = { body: { sapling_count: 5 }, gamePlayer: { player_id: 7 } };
  const res = mockRes();

  await convertCoinsToSaplings(req, res);

  expect(res.status).toHaveBeenCalledWith(409);

  const body = res.json.mock.calls[0][0];
  expect(body.code).toBe('FUNDING_LIMIT');
  expect(body.saplings_available).toBe(2);
  expect(body.requested).toBe(5);
  expect(body.error).toContain('Only 2 funded saplings left');

  // nothing was promised: no transaction was opened
  expect(db.getConnection).not.toHaveBeenCalled();
});

test('CASE-048 (b): when nothing is funded at all the player is told so', async () => {
  const RATE = 12000;

  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: RATE }]])
    .mockResolvedValueOnce([[{ coin_balance: 60000 }]])
    .mockResolvedValueOnce([[{ revenue: 240, allocated: 0, sponsored: 8,
        operating_percent: 10, sapling_cost: 25 }]]);

  const res = mockRes();
  await convertCoinsToSaplings(
    { body: { sapling_count: 1 }, gamePlayer: { player_id: 7 } },
    res
  );

  const body = res.json.mock.calls[0][0];
  expect(body.saplings_available).toBe(0);
  expect(body.error).toContain('More open up as SILONG receives revenue');
  expect(db.getConnection).not.toHaveBeenCalled();
});
