// INT-002  Registration and Login  →  Wallet and Inventory
// Process: Player registers a new account
//
// Expected: the account, its wallet and its progress record are created
// together, so the player never meets a half-made account.
//
// THE SEAM. Registration belongs to one module and the wallet and
// inventory to another, but a player who owns an account without a wallet
// cannot be shown a coin balance, and one without a progress row has no
// farm to load. The join is the player_id minted by the INSERT into
// game_players: every row that follows has to carry that same id. This
// test takes the id registration generated and checks the other modules
// were seeded with it, then loads the farm behind it.

const db = require('../config/database');
const { gameRegister, getProgress } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('INT-002: registration seeds the wallet and the progress record under the same player', async () => {
  // ---------- MODULE A: Registration ----------
  db.query
    .mockResolvedValueOnce([[]])                  // the username is free
    .mockResolvedValueOnce([{ insertId: 42 }])    // INSERT INTO game_players
    .mockResolvedValueOnce([{}])                  // INSERT IGNORE player_wallets
    .mockResolvedValueOnce([{}])                  // INSERT IGNORE player_game_progress
    .mockResolvedValueOnce([{}]);                 // UPDATE active_session_id

  const regRes = mockRes();
  await gameRegister(
    { body: { username: 'NewPlayer01', password: 'secret123' } },
    regRes
  );

  expect(regRes.status).toHaveBeenCalledWith(201);
  const newPlayerId = regRes.json.mock.calls[0][0].player_id;

  // ---------- THE HAND-OFF ----------
  const calls = db.query.mock.calls;
  const wallet = calls.find((c) => c[0].includes('player_wallets'));
  const progress = calls.find((c) => c[0].includes('player_game_progress'));

  expect(wallet).toBeDefined();
  expect(progress).toBeDefined();

  // both were seeded under the id the account insert produced -- not under
  // a value supplied by the request
  expect(wallet[1]).toContain(newPlayerId);
  expect(progress[1]).toContain(newPlayerId);

  // and they were created at registration, not lazily on first use
  const order = calls.map((c) => c[0]);
  expect(order.findIndex((s) => s.includes('player_wallets')))
    .toBeGreaterThan(order.findIndex((s) => s.includes('INSERT INTO game_players')));

  // ---------- MODULE B: Wallet and Inventory ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{
      leaf_count: 0, tutorial_step: 0, seeds_owned: null, selected_seed: 'starter_seed',
      pos_x: 0, pos_y: 0, planted_trees: null,
      total_leaves_collected: 0, total_leaves_sold: 0,
      total_trees_watered: 0, total_coins_earned: 0,
    }]])
    .mockResolvedValueOnce([[{ coin_balance: 0 }]]);

  const farmRes = mockRes();
  await getProgress({ gamePlayer: { player_id: newPlayerId } }, farmRes);

  const farm = farmRes.json.mock.calls[0][0];

  // a brand new player gets a usable farm rather than an error: a balance
  // of nothing, an empty plot list, and a starting handful of seeds
  expect(farm.coin_balance).toBe(0);
  expect(farm.planted_trees).toEqual({});
  expect(farm.seeds).toEqual({ narra_seed: 5 });
  expect(farm.tutorial_step).toBe(0);
  expect(farmRes.status).not.toHaveBeenCalledWith(500);
});
