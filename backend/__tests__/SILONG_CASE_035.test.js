// CASE-035  Buying a Seed with Enough Coins
// Module: Game Mechanics               Function: Purchase Better Seeds
//
// Player buys a seed while holding enough coins for it.
// Expected: the coins are deducted, the pack is added to the inventory
// and the new balance is returned.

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

test('CASE-035: the coins are deducted and the pack lands in the inventory', async () => {
  const conn = {
    query: jest.fn(),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  conn.query
    .mockResolvedValueOnce([[{ coin_balance: 900 }]])                      // wallet, locked
    .mockResolvedValueOnce([{}])                                           // deduct
    .mockResolvedValueOnce([{}])                                           // ledger
    .mockResolvedValueOnce([[{ seeds_owned: '{"narra_seed":2}' }]])        // inventory
    .mockResolvedValueOnce([{}]);                                          // save inventory
  db.getConnection.mockResolvedValue(conn);

  db.query.mockResolvedValueOnce([[{
    seed_type_key: 'apple_seed',
    name: 'Apple',
    cost_coins: 400,
    pack_size: 3,
    is_active: 1,
  }]]);

  const res = mockRes();
  await buySeed(
    { gamePlayer: { player_id: 7 }, body: { seed_type_key: 'apple_seed' } },
    res
  );

  const body = res.json.mock.calls[0][0];
  expect(body.success).toBe(true);
  expect(body.new_balance).toBe(500);      // 900 less 400
  expect(body.granted).toBe(3);
  expect(body.seeds_owned).toEqual({ narra_seed: 2, apple_seed: 3 });

  const deduct = conn.query.mock.calls.find((c) =>
    c[0].includes('SET coin_balance = coin_balance - ?')
  );
  expect(deduct[1]).toEqual([400, 7]);
  expect(conn.commit).toHaveBeenCalled();
});

test('CASE-035 (b): the wallet is locked while the purchase is settled', async () => {
  const conn = {
    query: jest.fn(),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  conn.query
    .mockResolvedValueOnce([[{ coin_balance: 900 }]])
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

  expect(conn.query.mock.calls[0][0]).toContain('FOR UPDATE');
  // a first purchase starts the inventory from nothing rather than failing
  expect(res.json.mock.calls[0][0].seeds_owned).toEqual({ apple_seed: 3 });
});

test('CASE-035 (c): a seed type that is not on sale is refused', async () => {
  db.query.mockResolvedValueOnce([[undefined]]);

  const res = mockRes();
  await buySeed(
    { gamePlayer: { player_id: 7 }, body: { seed_type_key: 'diamond_seed' } },
    res
  );

  expect(res.status).toHaveBeenCalledWith(404);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Unknown or inactive seed type' })
  );
  expect(db.getConnection).not.toHaveBeenCalled();

  // only seeds marked active can be bought
  expect(db.query.mock.calls[0][0]).toContain('is_active = 1');
});
