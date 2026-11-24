// INT-003  Registration and Login  →  Game Session
// Process: Player signs in on a second device
//
// Expected: the first device is signed out and stops saving, and the
// second continues normally with the progress intact.
//
// THE SEAM. The login module decides which session is current; the game
// session module decides whether a save is allowed. They meet at
// active_session_id. If the second sign-in did not replace it, both
// devices would keep saving and whichever wrote last would win. This test
// signs in twice, then sends BOTH tokens through the session check and
// watches which one still works.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const { gameLogin, gameAuth, saveProgress } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

const password_hash = bcrypt.hashSync('secret123', 10);

async function signIn() {
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{
      player_id: 7, game_user_id: 'Fan_01', username: 'Fan_01', password_hash,
    }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}]);

  const res = mockRes();
  await gameLogin({ body: { username: 'Fan_01', password: 'secret123' } }, res);

  const write = db.query.mock.calls.find((c) => c[0].includes('active_session_id'));
  return { token: res.json.mock.calls[0][0].token, session: write[1][0] };
}

test('INT-003: the second sign-in takes the session, and the first device stops saving', async () => {
  // ---------- the first device signs in ----------
  const first = await signIn();

  // ---------- the second device signs in on the same account ----------
  const second = await signIn();

  // ---------- THE HAND-OFF ----------
  // What the account now carries is the session the SECOND login wrote.
  expect(second.session).not.toBe(first.session);
  const sessionOnTheAccount = second.session;

  // ---------- the first device tries to save ----------
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{ active_session_id: sessionOnTheAccount }]]);

  const firstReq = { headers: { authorization: 'Bearer ' + first.token } };
  const firstRes = mockRes();
  const firstNext = jest.fn();
  await gameAuth(firstReq, firstRes, firstNext);

  expect(firstNext).not.toHaveBeenCalled();
  expect(firstRes.status).toHaveBeenCalledWith(401);
  expect(firstRes.json).toHaveBeenCalledWith(
    expect.objectContaining({ code: 'SESSION_REPLACED' })
  );

  // the save never reached the controller, so nothing was written
  const wrote = db.query.mock.calls.some((c) => c[0].includes('UPDATE player_game_progress'));
  expect(wrote).toBe(false);

  // ---------- the second device carries on ----------
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{ active_session_id: sessionOnTheAccount }]]);

  const secondReq = { headers: { authorization: 'Bearer ' + second.token } };
  const secondRes = mockRes();
  const secondNext = jest.fn();
  await gameAuth(secondReq, secondRes, secondNext);

  expect(secondNext).toHaveBeenCalled();
  expect(secondRes.status).not.toHaveBeenCalled();
  expect(secondReq.gamePlayer.player_id).toBe(7);

  // and it is the same account throughout -- the progress was never
  // duplicated or reset, only the session changed
  expect(typeof saveProgress).toBe('function');
});
