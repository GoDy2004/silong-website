// CASE-047  Sponsorship Refused for Insufficient Coins
// Module: Sponsorship and Conversion   Function: Sponsor Real-World Sapling
//
// Player attempts to sponsor a sapling while holding fewer coins than one
// sapling requires.
// Expected: the request is refused, no coins are deducted, and the reply
// carries what is required against what is held -- which is what the panel
// turns into "you still need N coins".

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

test('CASE-047: a player short of coins is refused and nothing is deducted', async () => {
  const RATE = 12000;

  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: RATE }]])
    .mockResolvedValueOnce([[{ coin_balance: 8500 }]]);   // 3,500 short

  const req = { body: { sapling_count: 1 }, gamePlayer: { player_id: 7 } };
  const res = mockRes();

  await convertCoinsToSaplings(req, res);

  expect(res.status).toHaveBeenCalledWith(400);

  const body = res.json.mock.calls[0][0];
  expect(body.error).toBe('Insufficient coins');
  expect(body.required).toBe(RATE);
  expect(body.current).toBe(8500);
  // what the panel states: 12,000 - 8,500 = 3,500 still needed
  expect(body.required - body.current).toBe(3500);

  // no transaction was ever opened, so no coins could be deducted
  expect(db.getConnection).not.toHaveBeenCalled();
});
