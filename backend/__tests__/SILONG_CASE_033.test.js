// CASE-033  Oversized Sale Refused
// Module: Game Mechanics               Function: Sell Leaves to NPC Merchant
//
// A sale is submitted for more items than the system accepts in one
// transaction.
// Expected: the sale is refused and the limit is stated, so a modified
// client cannot mint coins in one call.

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

test('CASE-033: a sale above the per-transaction limit is refused and nothing is credited', async () => {
  db.query.mockResolvedValueOnce([[
    { seed_type_key: 'narra_seed', name: 'Narra', leaf_value: 4 },
  ]]);

  const res = mockRes();
  await sellLeaves(
    {
      gamePlayer: { player_id: 7 },
      body: { leaves_by_type: { narra_seed: 20001 } },
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'You can sell at most 20000 leaves at a time.' })
  );

  // the refusal comes before any transaction is opened
  expect(db.getConnection).not.toHaveBeenCalled();
});

test('CASE-033 (b): the limit is on the total, not on any one seed type', async () => {
  db.query.mockResolvedValueOnce([[
    { seed_type_key: 'narra_seed', name: 'Narra', leaf_value: 4 },
    { seed_type_key: 'apple_seed', name: 'Apple', leaf_value: 10 },
  ]]);

  const res = mockRes();
  await sellLeaves(
    {
      gamePlayer: { player_id: 7 },
      // neither one is over the limit; together they are
      body: { leaves_by_type: { narra_seed: 15000, apple_seed: 6000 } },
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(db.getConnection).not.toHaveBeenCalled();
});

test('CASE-033 (c): a sale exactly at the limit is allowed', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([[{ total_leaves_sold: 20000 }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);
  // After the sale commits, sellLeaves reads the player's running totals
  // back. Nothing here asserts that figure, but it has to be a row rather
  // than nothing, or the controller throws into its own catch and the
  // terminal fills with a TypeError under a passing test.
  db.query.mockResolvedValue([[{ total_leaves_sold: 540, total: 540 }]]);
  db.query.mockResolvedValueOnce([[
    { seed_type_key: 'narra_seed', name: 'Narra', leaf_value: 4 },
  ]]);

  const res = mockRes();
  await sellLeaves(
    { gamePlayer: { player_id: 7 }, body: { leaves_by_type: { narra_seed: 20000 } } },
    res
  );

  expect(res.status).not.toHaveBeenCalledWith(400);
  expect(conn.commit).toHaveBeenCalled();
});
