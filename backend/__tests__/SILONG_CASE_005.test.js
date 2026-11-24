// CASE-005  Game Login with an Incorrect Password
// Module: Registration and Login      Function: Game Login
//
// Player signs in with an incorrect password.
// Expected: sign-in is refused, no session is stored on the device and the
// saved progress is left untouched.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const { gameLogin } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

test('CASE-005: a wrong password is refused and no session is issued', async () => {
  const password_hash = bcrypt.hashSync('secret123', 10);

  db.query.mockResolvedValueOnce([[{
    player_id: 7,
    game_user_id: 'Fan_01',
    username: 'Fan_01',
    password_hash,
  }]]);

  const req = { body: { username: 'Fan_01', password: 'wrongpassword' } };
  const res = mockRes();

  await gameLogin(req, res);

  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Invalid username or password' })
  );

  // no token was returned, so nothing is stored on the device
  const body = res.json.mock.calls[0][0];
  expect(body.token).toBeUndefined();

  // the saved progress is untouched: the account was read and nothing else
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('active_session_id'))).toBe(false);
  expect(statements.some((s) => s.includes('player_game_progress'))).toBe(false);
});
