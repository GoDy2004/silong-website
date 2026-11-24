// CASE-008  Replaced Session Refused by the Server
// Module: Registration and Login      Function: Single Device Session
//
// The replaced device sends its next request to the server after being
// signed out elsewhere.
// Expected: the request is refused as a replaced session, with the code
// the game uses to return to the login screen instead of failing silently.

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

test('CASE-008: a request carrying a replaced session is refused with SESSION_REPLACED', async () => {
  const oldToken = jwt.sign(
    { player_id: 7, game_user_id: 'Fan_01', session_id: 'the-old-session' },
    process.env.JWT_SECRET
  );

  // the account now carries the session minted for the newer device
  db.query.mockResolvedValueOnce([[{ active_session_id: 'the-new-session' }]]);

  const req = { headers: { authorization: 'Bearer ' + oldToken } };
  const res = mockRes();
  const next = jest.fn();

  await gameAuth(req, res, next);

  expect(next).not.toHaveBeenCalled();
  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({
      code: 'SESSION_REPLACED',
      error: 'Someone signed in to this account on another device.',
    })
  );
});

test('CASE-008 (b): a token issued before sessions existed is refused the same way', async () => {
  // older tokens carry no session_id at all; accepting one would leave two
  // devices saving over each other
  const legacyToken = jwt.sign(
    { player_id: 7, game_user_id: 'Fan_01' },
    process.env.JWT_SECRET
  );

  db.query.mockResolvedValueOnce([[{ active_session_id: 'the-new-session' }]]);

  const res = mockRes();
  const next = jest.fn();
  await gameAuth({ headers: { authorization: 'Bearer ' + legacyToken } }, res, next);

  expect(next).not.toHaveBeenCalled();
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ code: 'SESSION_REPLACED' })
  );
});
