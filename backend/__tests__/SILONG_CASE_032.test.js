// CASE-032  Selling a Full Farm's Harvest
// Module: Game Mechanics               Function: Sell Leaves to NPC Merchant
//
// Player sells 540 items, the amount a full farm of eighteen plots
// yields.
// Expected: the sale goes through, every item is priced from the server's
// own price list, and the coins are credited in one transaction.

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
  // After the sale commits, sellLeaves reads the player's running totals
  // back. Nothing here asserts that figure, but it has to be a row rather
  // than nothing, or the controller throws into its own catch and the
  // terminal fills with a TypeError under a passing test.
  db.query.mockResolvedValue([[{ total_leaves_sold: 540, total: 540 }]]);
  db.getConnection.mockReset();
});

test('CASE-032: 540 items are sold and priced from the server list', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([[{ total_leaves_sold: 540 }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query.mockResolvedValueOnce([[
    { seed_type_key: 'narra_seed', name: 'Narra', leaf_value: 4 },
    { seed_type_key: 'apple_seed', name: 'Apple', leaf_value: 10 },
  ]]);

  const res = mockRes();
  await sellLeaves(
    {
      gamePlayer: { player_id: 7 },
      body: { leaves_by_type: { narra_seed: 450, apple_seed: 90 } },
    },
    res
  );

  const credit = conn.query.mock.calls.find((c) =>
    c[0].includes('SET coin_balance = coin_balance + ?')
  );

  // 450 x 4 plus 90 x 10 = 2,700 coins
  expect(credit[1]).toEqual([2700, 7]);
  expect(conn.commit).toHaveBeenCalled();
  expect(conn.rollback).not.toHaveBeenCalled();
});

test('CASE-032 (b): a price sent by the client is ignored in favour of the server list', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([[{ total_leaves_sold: 10 }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query.mockResolvedValueOnce([[
    { seed_type_key: 'narra_seed', name: 'Narra', leaf_value: 4 },
  ]]);

  const res = mockRes();
  await sellLeaves(
    {
      gamePlayer: { player_id: 7 },
      // a modified client claiming each leaf is worth 9,999
      body: { leaves_by_type: { narra_seed: 10 }, leaf_value: 9999 },
    },
    res
  );

  const credit = conn.query.mock.calls.find((c) =>
    c[0].includes('SET coin_balance = coin_balance + ?')
  );
  expect(credit[1]).toEqual([40, 7]);   // 10 x 4, not 10 x 9,999
});

test('CASE-032 (c): an unknown seed type is refused rather than priced at zero', async () => {
  db.query.mockResolvedValueOnce([[
    { seed_type_key: 'narra_seed', name: 'Narra', leaf_value: 4 },
  ]]);

  const res = mockRes();
  await sellLeaves(
    {
      gamePlayer: { player_id: 7 },
      body: { leaves_by_type: { diamond_seed: 500 } },
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Unknown seed type: diamond_seed' })
  );
  expect(db.getConnection).not.toHaveBeenCalled();
});
