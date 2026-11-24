// CASE-010  Successful Administrator Login
// Module: Registration and Login      Function: Portal Login
//
// Administrator signs in on the website with valid credentials.
// Expected: the administrator is admitted and the token carries the ADMIN
// role, which is what opens the Administrator Portal dashboard.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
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

test('CASE-010: valid administrator credentials are accepted and carry the ADMIN role', async () => {
  const password = bcrypt.hashSync('correct-password', 10);

  db.query.mockResolvedValueOnce([[{
    id: 1,
    username: 'admin',
    email: 'admin@silong.ph',
    password,
    role: 'ADMIN',
  }]]);

  const req = {
    body: { email: 'admin@silong.ph', password: 'correct-password' },
    ip: '127.0.0.1',
  };
  const res = mockRes();

  await login(req, res);

  expect(res.status).not.toHaveBeenCalledWith(401);

  const body = res.json.mock.calls[0][0];
  expect(body.user.role).toBe('ADMIN');
  expect(body.user.email).toBe('admin@silong.ph');

  // the role travels inside the token, which is what the portal checks
  const decoded = jwt.verify(body.token, process.env.JWT_SECRET);
  expect(decoded.role).toBe('ADMIN');
  expect(decoded.id).toBe(1);

  // the sign-in is written to the audit log
  expect(audit.log).toHaveBeenCalledWith(
    'LOGIN', 1, { email: 'admin@silong.ph' }, '127.0.0.1'
  );
});
