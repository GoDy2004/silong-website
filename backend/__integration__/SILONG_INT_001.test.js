// INT-001  Registration and Login  →  Game Session
// Process: Player signs in from the game
//
// Expected: the saved farm, inventory, seeds and coin balance are restored
// to the device as they were last saved.
//
// THE SEAM. Signing in mints a session and puts the player's identity
// inside a token. Loading the farm reads that token back and fetches the
// saved state for whoever it names. The join between the two modules is
// the token: if login writes one player's identity and the game session
// reads another's, the wrong farm loads. So this test does not mock the
// token -- it takes the one gameLogin actually issued and hands it
// straight to gameAuth, then loads the farm behind it.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const { gameLogin, gameAuth, getProgress } = require('../controllers/game.controller');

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

test('INT-001: the session issued at sign-in loads that player\'s saved farm', async () => {
  // ---------- MODULE A: Registration and Login ----------
  const password_hash = bcrypt.hashSync('secret123', 10);

  db.query
    .mockResolvedValueOnce([[{
      player_id: 7, game_user_id: 'Fan_01', username: 'Fan_01', password_hash,
    }]])
    .mockResolvedValueOnce([{}])    // wallets
    .mockResolvedValueOnce([{}])    // progress
    .mockResolvedValueOnce([{}])    // read notifications
    .mockResolvedValueOnce([{}]);   // UPDATE active_session_id

  const loginRes = mockRes();
  await gameLogin({ body: { username: 'Fan_01', password: 'secret123' } }, loginRes);

  const issued = loginRes.json.mock.calls[0][0];
  const sessionWrite = db.query.mock.calls.find((c) => c[0].includes('active_session_id'));
  const storedSession = sessionWrite[1][0];

  expect(typeof issued.token).toBe('string');

  // ---------- THE HAND-OFF ----------
  // The token the game now holds, carried across unchanged.
  const tokenOnTheDevice = issued.token;

  // ---------- MODULE B: Game Session ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ active_session_id: storedSession }]])   // gameAuth
    .mockResolvedValueOnce([{}])                                       // progress row ensured
    .mockResolvedValueOnce([[{                                         // the saved farm
      leaf_count: 46,
      leaves_by_type: { narra_seed: 40, apple_seed: 6 },
      tutorial_step: 7,
      seeds_owned: { narra_seed: 3, apple_seed: 2 },
      selected_seed: 'apple_seed',
      pos_x: 318, pos_y: 192,
      planted_trees: { '2,3': { stage: 2 } },
      total_leaves_collected: 1420,
      total_leaves_sold: 1374,
      total_trees_watered: 88,
      total_coins_earned: 5120,
      last_saved: '2026-11-23 19:40:02',
    }]])
    .mockResolvedValueOnce([[{ coin_balance: 8500 }]]);                // the wallet

  const req = { headers: { authorization: 'Bearer ' + tokenOnTheDevice } };
  const authRes = mockRes();
  const next = jest.fn();

  await gameAuth(req, authRes, next);

  // the session minted by module A is accepted by module B
  expect(next).toHaveBeenCalled();
  expect(authRes.status).not.toHaveBeenCalled();

  // and it names the same player, which is what makes the right farm load
  expect(req.gamePlayer.player_id).toBe(issued.player_id);

  const progressRes = mockRes();
  await getProgress(req, progressRes);

  const farm = progressRes.json.mock.calls[0][0];

  // ---------- the farm came back as it was saved ----------
  expect(farm.planted_trees).toEqual({ '2,3': { stage: 2 } });
  expect(farm.seeds).toEqual({ narra_seed: 3, apple_seed: 2 });
  expect(farm.selected_seed).toBe('apple_seed');
  expect(farm.leaf_count).toBe(46);
  expect(farm.coin_balance).toBe(8500);
  expect(farm.tutorial_step).toBe(7);
  expect(farm.pos_x).toBe(318);

  // every read was made for the player the token names, not for a player
  // the request asked for
  const reads = db.query.mock.calls.filter((c) => Array.isArray(c[1]));
  reads.forEach((c) => expect(c[1]).toContain(7));
});
