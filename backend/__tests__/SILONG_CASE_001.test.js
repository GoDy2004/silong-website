// CASE-001  Successful Player Registration
// Module: Registration and Login      Function: Register Account
//
// Player registers with an unused username, e-mail address and password.
// Expected: the account is created together with its wallet and progress
// record, and the player is taken into the game with a session token.

const db = require('../config/database');
const jwt = require('jsonwebtoken');
const { gameRegister } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

test('CASE-001: a new account is created with its wallet, progress record and session', async () => {
  db.query
    .mockResolvedValueOnce([[]])                 // username is not taken
    .mockResolvedValueOnce([{ insertId: 42 }])   // INSERT INTO game_players
    .mockResolvedValueOnce([{}])                 // INSERT IGNORE player_wallets
    .mockResolvedValueOnce([{}])                 // INSERT IGNORE player_game_progress
    .mockResolvedValueOnce([{}]);                // UPDATE active_session_id

  const req = {
    body: {
      username: 'NewPlayer01',
      password: 'secret123',
      email: 'newplayer@example.com',
      age: '21',
      gender: 'Female',
    },
  };
  const res = mockRes();

  await gameRegister(req, res);

  expect(res.status).toHaveBeenCalledWith(201);

  const body = res.json.mock.calls[0][0];
  expect(body.player_id).toBe(42);
  expect(body.username).toBe('NewPlayer01');
  expect(typeof body.token).toBe('string');

  // the wallet and the progress record were created for the new player
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('player_wallets'))).toBe(true);
  expect(statements.some((s) => s.includes('player_game_progress'))).toBe(true);

  // the player is taken into the game: the token identifies the account
  const decoded = jwt.verify(body.token, process.env.JWT_SECRET);
  expect(decoded.player_id).toBe(42);
  expect(decoded.game_user_id).toBe('NewPlayer01');
});
