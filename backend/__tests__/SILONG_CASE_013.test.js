// CASE-013  Login by a Deactivated Organisation
// Module: Registration and Login      Function: Portal Login
//
// An organisation whose account has been set to inactive attempts to
// sign in.
// Expected: sign-in is refused and the organisation is told the account is
// no longer active. The password is correct, so only the status stops it.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const { login } = require('../controllers/auth.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));
jest.mock('../services/audit.service', () => ({ log: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

test('CASE-013: a deactivated organisation is refused even with the right password', async () => {
  const password = bcrypt.hashSync('ngo-password', 10);

  db.query
    .mockResolvedValueOnce([[{
      id: 5,
      username: 'greenearth',
      email: 'contact@greenearth.org',
      password,
      role: 'NGO',
    }]])
    .mockResolvedValueOnce([[{
      ngo_id: 3,
      ngo_name: 'Green Earth Foundation',
      status: 'inactive',
    }]]);

  const req = {
    body: { email: 'contact@greenearth.org', password: 'ngo-password' },
    ip: '127.0.0.1',
  };
  const res = mockRes();

  await login(req, res);

  expect(res.status).toHaveBeenCalledWith(403);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Your NGO account has been deactivated' })
  );

  // no token was issued, so the NGO Portal cannot be opened
  const body = res.json.mock.calls[0][0];
  expect(body.token).toBeUndefined();
});
