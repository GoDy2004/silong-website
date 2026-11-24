// CASE-036  Buying a Seed Without Enough Coins
// Module: Game Mechanics               Function: Purchase Better Seeds
//
// Player attempts to buy a seed while holding fewer coins than it costs.
// Expected: the purchase is refused, no coins are deducted and no seed is
// added.

const db = require('../config/database');
const { buySeed } = require('../controllers/game.controller');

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

function connWithBalance(balance) {
  const conn = {
    query: jest.fn().mockResolvedValue([[{ coin_balance: balance }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  return conn;
}

test('CASE-036: a player short of coins is refused and nothing changes', async () => {
  const conn = connWithBalance(150);
  db.getConnection.mockResolvedValue(conn);

  db.query.mockResolvedValueOnce([[{
    seed_type_key: 'apple_seed', name: 'Apple', cost_coins: 400, pack_size: 3, is_active: 1,
  }]]);

  const res = mockRes();
  await buySeed(
    { gamePlayer: { player_id: 7 }, body: { seed_type_key: 'apple_seed' } },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Not enough coins for this purchase' })
  );

  const statements = conn.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('coin_balance - ?'))).toBe(false);
  expect(statements.some((s) => s.includes('seeds_owned'))).toBe(false);

  // the transaction is rolled back and the connection handed back
  expect(conn.rollback).toHaveBeenCalled();
  expect(conn.commit).not.toHaveBeenCalled();
  expect(conn.release).toHaveBeenCalled();
});

test('CASE-036 (b): a player with no wallet row at all is refused the same way', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([[undefined]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query.mockResolvedValueOnce([[{
    seed_type_key: 'apple_seed', name: 'Apple', cost_coins: 400, pack_size: 3, is_active: 1,
  }]]);

  const res = mockRes();
  await buySeed({ gamePlayer: { player_id: 99 }, body: { seed_type_key: 'apple_seed' } }, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(conn.rollback).toHaveBeenCalled();
});

test('CASE-036 (c): a balance exactly equal to the cost is enough', async () => {
  const conn = {
    query: jest.fn(),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  conn.query
    .mockResolvedValueOnce([[{ coin_balance: 400 }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ seeds_owned: null }]])
    .mockResolvedValueOnce([{}]);
  db.getConnection.mockResolvedValue(conn);

  db.query.mockResolvedValueOnce([[{
    seed_type_key: 'apple_seed', name: 'Apple', cost_coins: 400, pack_size: 3, is_active: 1,
  }]]);

  const res = mockRes();
  await buySeed({ gamePlayer: { player_id: 7 }, body: { seed_type_key: 'apple_seed' } }, res);

  expect(res.json.mock.calls[0][0].new_balance).toBe(0);
  expect(conn.commit).toHaveBeenCalled();
});

test('CASE-036 (d): a request naming no seed is refused before anything is read', async () => {
  const res = mockRes();
  await buySeed({ gamePlayer: { player_id: 7 }, body: {} }, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(db.query).not.toHaveBeenCalled();
});
