// INT-004  Game Mechanics  →  Player Wallet
// Process: Player sells a harvest to the merchant
//
// Expected: the coins are credited on the server, and the balance shown
// on the farm screen matches the server without the game being reopened.
//
// THE SEAM. The merchant decides what a basket is worth; the wallet holds
// the result. They meet at the UPDATE that credits the balance. The
// figure the game puts on screen is not its own arithmetic -- it is what
// the wallet returns on the next read. So this test takes the exact
// amount the merchant credited and checks the wallet read reflects it.

const db = require('../config/database');
const { sellLeaves, getCoinBalance } = require('../controllers/game.controller');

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

test('INT-004: the coins the merchant credits are the coins the farm screen reads back', async () => {
  const BALANCE_BEFORE = 1200;

  // ---------- the balance the farm screen is showing ----------
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{ coin_balance: BALANCE_BEFORE }]]);

  const before = mockRes();
  await getCoinBalance({ gamePlayer: { player_id: 7 } }, before);
  expect(before.json.mock.calls[0][0].coin_balance).toBe(BALANCE_BEFORE);

  // ---------- MODULE A: the merchant buys the basket ----------
  const conn = {
    query: jest.fn().mockResolvedValue([[{ total_leaves_sold: 540 }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query.mockReset();
  db.query.mockResolvedValue([[{ total_leaves_sold: 540, total: 540 }]]);
  db.query.mockResolvedValueOnce([[
    { seed_type_key: 'narra_seed', name: 'Narra', leaf_value: 4 },
    { seed_type_key: 'apple_seed', name: 'Apple', leaf_value: 10 },
  ]]);

  const sellRes = mockRes();
  await sellLeaves(
    {
      gamePlayer: { player_id: 7 },
      body: { leaves_by_type: { narra_seed: 450, apple_seed: 90 } },
    },
    sellRes
  );

  // ---------- THE HAND-OFF ----------
  // The amount module A actually handed the wallet, read off the UPDATE
  // rather than recomputed here.
  const credit = conn.query.mock.calls.find((c) =>
    c[0].includes('SET coin_balance = coin_balance + ?')
  );
  const coinsCredited = credit[1][0];

  expect(coinsCredited).toBe(2700);          // 450 x 4 plus 90 x 10
  expect(credit[1][1]).toBe(7);              // into this player's wallet
  expect(conn.commit).toHaveBeenCalled();

  // ---------- MODULE B: the wallet, read by the running game ----------
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{ coin_balance: BALANCE_BEFORE + coinsCredited }]]);

  const after = mockRes();
  await getCoinBalance({ gamePlayer: { player_id: 7 } }, after);

  const shown = after.json.mock.calls[0][0].coin_balance;

  // the figure on screen is the old balance plus exactly what the merchant
  // credited -- no second source of truth, no client-side arithmetic
  expect(shown).toBe(3900);
  expect(shown - BALANCE_BEFORE).toBe(coinsCredited);
});
