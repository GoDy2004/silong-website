// CASE-014  Player Token Refused on an Administrative Endpoint
// Module: Registration and Login      Function: Role-Based Access Control
//
// A player's session token is used to call an administrative endpoint
// directly.
// Expected: the request is refused and nothing is read or written.
//
// Two things stop it, and both are checked here. A game token belongs to
// the game_players table, not to users, so the portal's authenticate()
// finds no account behind it. And even an account that does exist is
// refused by requireAdmin unless its role is ADMIN.

const db = require('../config/database');
const jwt = require('jsonwebtoken');
const { authenticate, requireAdmin } = require('../middleware/auth.middleware');

jest.mock('../config/database', () => ({ query: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

test('CASE-014: a game player token is refused before any administrative data is read', async () => {
  // a token exactly as the game issues it: player_id, no portal account id
  const playerToken = jwt.sign(
    { player_id: 7, game_user_id: 'Fan_01', session_id: 'abc123' },
    process.env.JWT_SECRET
  );

  db.query.mockResolvedValueOnce([[]]);   // no portal user behind that token

  const req = { headers: { authorization: 'Bearer ' + playerToken } };
  const res = mockRes();
  const next = jest.fn();

  await authenticate(req, res, next);

  expect(next).not.toHaveBeenCalled();
  expect(res.status).toHaveBeenCalledWith(401);

  // only the account lookup ran; no administrative table was touched
  expect(db.query).toHaveBeenCalledTimes(1);
  expect(db.query.mock.calls[0][0]).toContain('FROM users');
});

test('CASE-014 (b): a non-administrator role is refused by requireAdmin', () => {
  const req = { user: { id: 9, role: 'PLAYER' } };
  const res = mockRes();
  const next = jest.fn();

  requireAdmin(req, res, next);

  expect(next).not.toHaveBeenCalled();
  expect(res.status).toHaveBeenCalledWith(403);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Admin access required' })
  );
});
