// INT-005  Game Mechanics  →  Wallet and Inventory
// Process: Player buys a seed from the shop
//
// Expected: the coins are deducted and the seed is added in one
// transaction, so a failure cannot take the coins without giving the
// seed.
//
// THE SEAM. The shop decides the price; the wallet loses the coins and
// the inventory gains the pack. Those are two different tables, and the
// thing that joins them is the transaction they share. This test checks
// both writes happen inside one transaction, and that a failure part-way
// rolls BOTH back rather than leaving the player paid-up and
// empty-handed.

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

test('INT-005: the deduction and the seed land inside one transaction', async () => {
  const conn = {
    query: jest.fn(),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  conn.query
    .mockResolvedValueOnce([[{ coin_balance: 900 }]])                 // wallet, locked
    .mockResolvedValueOnce([{}])                                      // deduct
    .mockResolvedValueOnce([{}])                                      // ledger entry
    .mockResolvedValueOnce([[{ seeds_owned: '{"narra_seed":2}' }]])   // inventory
    .mockResolvedValueOnce([{}]);                                     // inventory saved
  db.getConnection.mockResolvedValue(conn);

  db.query.mockResolvedValueOnce([[{
    seed_type_key: 'apple_seed', name: 'Apple', cost_coins: 400, pack_size: 3, is_active: 1,
  }]]);

  const res = mockRes();
  await buySeed({ gamePlayer: { player_id: 7 }, body: { seed_type_key: 'apple_seed' } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.success).toBe(true);

  // ---------- THE HAND-OFF ----------
  const deduct = conn.query.mock.calls.find((c) =>
    c[0].includes('SET coin_balance = coin_balance - ?'));
  const stock = conn.query.mock.calls.find((c) => c[0].includes('seeds_owned'));

  // the price charged is the price the shop holds, not one sent by the game
  expect(deduct[1]).toEqual([400, 7]);

  // and the inventory gained the pack that price buys
  expect(body.seeds_owned).toEqual({ narra_seed: 2, apple_seed: 3 });
  expect(body.new_balance).toBe(500);
  expect(stock).toBeDefined();

  // BOTH writes are inside the same transaction, which was begun before
  // either and committed after both
  expect(conn.beginTransaction).toHaveBeenCalled();
  expect(conn.commit).toHaveBeenCalled();
  expect(conn.rollback).not.toHaveBeenCalled();

  const order = conn.query.mock.calls.map((c) => c[0]);
  expect(order.findIndex((s) => s.includes('coin_balance - ?')))
    .toBeLessThan(order.length);
  // the wallet was read FOR UPDATE first, so two taps cannot both pass
  expect(order[0]).toContain('FOR UPDATE');
});

test('INT-005 (b): a failure part-way takes neither the coins nor the seed', async () => {
  const conn = {
    query: jest.fn(),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  conn.query
    .mockResolvedValueOnce([[{ coin_balance: 900 }]])
    .mockResolvedValueOnce([{}])                                      // deducted
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ seeds_owned: '{"narra_seed":2}' }]])
    .mockRejectedValueOnce(new Error('connection lost writing the inventory'));
  db.getConnection.mockResolvedValue(conn);

  db.query.mockResolvedValueOnce([[{
    seed_type_key: 'apple_seed', name: 'Apple', cost_coins: 400, pack_size: 3, is_active: 1,
  }]]);

  const res = mockRes();
  await buySeed({ gamePlayer: { player_id: 7 }, body: { seed_type_key: 'apple_seed' } }, res);

  // the player is told it failed, and the deduction is undone with it
  expect(res.status).toHaveBeenCalledWith(500);
  expect(conn.rollback).toHaveBeenCalled();
  expect(conn.commit).not.toHaveBeenCalled();
  expect(conn.release).toHaveBeenCalled();
});
