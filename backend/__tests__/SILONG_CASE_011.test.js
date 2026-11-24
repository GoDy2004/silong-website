// CASE-011  Administrator Login with an Incorrect Password
// Module: Registration and Login      Function: Portal Login
//
// Administrator signs in with an incorrect password.
// Expected: sign-in is refused and no token is issued, so no
// administrative page is reachable.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const audit = require('../services/audit.service');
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

test('CASE-011: an incorrect administrator password is refused and no token is issued', async () => {
  const password = bcrypt.hashSync('correct-password', 10);

  db.query.mockResolvedValueOnce([[{
    id: 1,
    username: 'admin',
    email: 'admin@silong.ph',
    password,
    role: 'ADMIN',
  }]]);

  const req = {
    body: { email: 'admin@silong.ph', password: 'wrong-password' },
    ip: '127.0.0.1',
  };
  const res = mockRes();

  await login(req, res);

  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Invalid credentials' })
  );

  // nothing was issued, so no administrative page can be opened
  const body = res.json.mock.calls[0][0];
  expect(body.token).toBeUndefined();
  expect(audit.log).not.toHaveBeenCalled();
});
