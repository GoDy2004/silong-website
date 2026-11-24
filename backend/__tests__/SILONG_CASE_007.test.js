// CASE-007  Signing In on a Second Device
// Module: Registration and Login      Function: Single Device Session
//
// The same account is used to sign in on a second device while the first
// is still playing.
// Expected: the first device is signed out -- a new session replaces the
// one it holds, so the token on the first device stops working.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { gameLogin, gameAuth } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

test('CASE-007: the second sign-in replaces the session the first device holds', async () => {
  const password_hash = bcrypt.hashSync('secret123', 10);
  const firstDeviceSession = 'session-held-by-the-first-device';

  // --- the second device signs in ---
  db.query
    .mockResolvedValueOnce([[{
      player_id: 7,
      game_user_id: 'Fan_01',
      username: 'Fan_01',
      password_hash,
      active_session_id: firstDeviceSession,
    }]])
    .mockResolvedValueOnce([{}])    // wallets
    .mockResolvedValueOnce([{}])    // progress
    .mockResolvedValueOnce([{}])    // read notifications
    .mockResolvedValueOnce([{}]);   // UPDATE active_session_id

  const res = mockRes();
  await gameLogin({ body: { username: 'Fan_01', password: 'secret123' } }, res);

  const update = db.query.mock.calls.find((c) => c[0].includes('active_session_id'));
  const secondDeviceSession = update[1][0];

  // the stored session is a new one, not the one the first device holds
  expect(secondDeviceSession).not.toBe(firstDeviceSession);

  // --- the first device's token is now refused ---
  const firstDeviceToken = jwt.sign(
    { player_id: 7, game_user_id: 'Fan_01', session_id: firstDeviceSession },
    process.env.JWT_SECRET
  );

  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{ active_session_id: secondDeviceSession }]]);

  const res2 = mockRes();
  const next = jest.fn();
  await gameAuth({ headers: { authorization: 'Bearer ' + firstDeviceToken } }, res2, next);

  expect(next).not.toHaveBeenCalled();
  expect(res2.status).toHaveBeenCalledWith(401);
  expect(res2.json).toHaveBeenCalledWith(
    expect.objectContaining({ code: 'SESSION_REPLACED' })
  );
});
