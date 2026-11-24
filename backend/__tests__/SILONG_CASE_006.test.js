// CASE-006  Returning Player with a Stored Session
// Module: Registration and Login      Function: Game Login
//
// Player reopens the game after signing in on a previous day without
// signing out.
// Expected: the stored session is reused and the player returns straight
// to the farm without typing the password again.

const db = require('../config/database');
const jwt = require('jsonwebtoken');
const { gameAuth } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

test('CASE-006: the session stored on the device is accepted without signing in again', async () => {
  const session_id = 'a1b2c3d4e5f60718';

  // the token the game kept on disk from the previous day
  const token = jwt.sign(
    { player_id: 7, game_user_id: 'Fan_01', session_id },
    process.env.JWT_SECRET,
    { expiresIn: '24h' }
  );

  // the account still carries that same session
  db.query.mockResolvedValueOnce([[{ active_session_id: session_id }]]);

  const req = { headers: { authorization: 'Bearer ' + token } };
  const res = mockRes();
  const next = jest.fn();

  await gameAuth(req, res, next);

  // the request goes through: no password was asked for
  expect(next).toHaveBeenCalled();
  expect(res.status).not.toHaveBeenCalled();

  // and the player it carries is the one whose farm will be loaded
  expect(req.gamePlayer.player_id).toBe(7);
});
