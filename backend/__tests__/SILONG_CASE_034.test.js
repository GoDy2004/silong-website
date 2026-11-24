// CASE-034  Approaching the Merchant with Nothing to Sell
// Module: Game Mechanics               Function: Sell Leaves to NPC Merchant
//
// Player approaches the merchant while carrying no harvest at all.
// Expected: nothing is sold and no coins are credited.

const db = require('../config/database');
const { sellLeaves } = require('../controllers/game.controller');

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

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('CASE-034: an empty basket is refused with nothing to sell', async () => {
  db.query.mockResolvedValueOnce([[
    { seed_type_key: 'narra_seed', name: 'Narra', leaf_value: 4 },
  ]]);

  const res = mockRes();
  await sellLeaves(
    { gamePlayer: { player_id: 7 }, body: { leaves_by_type: {} } },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Nothing to sell' })
  );
  expect(db.getConnection).not.toHaveBeenCalled();
});

test('CASE-034 (b): counts of zero or below are ignored, which comes to the same thing', async () => {
  db.query.mockResolvedValueOnce([[
    { seed_type_key: 'narra_seed', name: 'Narra', leaf_value: 4 },
  ]]);

  const res = mockRes();
  await sellLeaves(
    {
      gamePlayer: { player_id: 7 },
      body: { leaves_by_type: { narra_seed: 0 } },
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Nothing to sell' })
  );
});

test('CASE-034 (c): a negative count cannot be used to take coins away', async () => {
  db.query.mockResolvedValueOnce([[
    { seed_type_key: 'narra_seed', name: 'Narra', leaf_value: 4 },
  ]]);

  const res = mockRes();
  await sellLeaves(
    {
      gamePlayer: { player_id: 7 },
      body: { leaves_by_type: { narra_seed: -500 } },
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(db.getConnection).not.toHaveBeenCalled();
});

test('CASE-034 (d): a request with no basket at all is refused', async () => {
  const res = mockRes();
  await sellLeaves({ gamePlayer: { player_id: 7 }, body: {} }, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'leaves_by_type is required' })
  );
  expect(db.query).not.toHaveBeenCalled();
});
