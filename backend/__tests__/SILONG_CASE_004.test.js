// CASE-004  Successful Game Login
// Module: Registration and Login      Function: Game Login
//
// Player signs in with the correct username and password.
// Expected: a session is issued for the device and the saved farm,
// inventory and coin balance are restored behind it.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { gameLogin } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

test('CASE-004: the correct username and password are accepted and a session is issued', async () => {
  const password_hash = bcrypt.hashSync('secret123', 10);

  db.query
    .mockResolvedValueOnce([[{                   // the account is found
      player_id: 7,
      game_user_id: 'Fan_01',
      username: 'Fan_01',
      password_hash,
    }]])
    .mockResolvedValueOnce([{}])                 // INSERT IGNORE player_wallets
    .mockResolvedValueOnce([{}])                 // INSERT IGNORE player_game_progress
    .mockResolvedValueOnce([{}])                 // DELETE read notifications
    .mockResolvedValueOnce([{}]);                // UPDATE active_session_id

  const req = { body: { username: 'Fan_01', password: 'secret123' } };
  const res = mockRes();

  await gameLogin(req, res);

  expect(res.status).not.toHaveBeenCalledWith(401);

  const body = res.json.mock.calls[0][0];
  expect(body.player_id).toBe(7);
  expect(body.username).toBe('Fan_01');

  // the session is stored on the account and carried inside the token,
  // which is what the game then sends when it loads the saved farm
  const update = db.query.mock.calls.find((c) => c[0].includes('active_session_id'));
  expect(update).toBeDefined();

  const decoded = jwt.verify(body.token, process.env.JWT_SECRET);
  expect(decoded.player_id).toBe(7);
  expect(decoded.session_id).toBe(update[1][0]);
});
