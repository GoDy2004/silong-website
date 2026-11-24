// CASE-012  Successful Partner Organisation Login
// Module: Registration and Login      Function: Portal Login
//
// Partner organisation signs in on the website with valid credentials.
// Expected: the organisation is admitted to the NGO Portal, and the reply
// carries its own NGO record -- which is what scopes the portal to its own
// submissions.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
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

test('CASE-012: a partner organisation is admitted and receives its own NGO record', async () => {
  const password = bcrypt.hashSync('ngo-password', 10);

  db.query
    .mockResolvedValueOnce([[{                    // the user account
      id: 5,
      username: 'greenearth',
      email: 'contact@greenearth.org',
      password,
      role: 'NGO',
    }]])
    .mockResolvedValueOnce([[{                    // the organisation behind it
      ngo_id: 3,
      ngo_name: 'Green Earth Foundation',
      status: 'active',
    }]]);

  const req = {
    body: { email: 'contact@greenearth.org', password: 'ngo-password' },
    ip: '127.0.0.1',
  };
  const res = mockRes();

  await login(req, res);

  expect(res.status).not.toHaveBeenCalledWith(401);
  expect(res.status).not.toHaveBeenCalledWith(403);

  const body = res.json.mock.calls[0][0];
  expect(body.user.role).toBe('NGO');
  expect(body.user.ngo.ngo_id).toBe(3);
  expect(body.user.ngo.ngo_name).toBe('Green Earth Foundation');

  const decoded = jwt.verify(body.token, process.env.JWT_SECRET);
  expect(decoded.role).toBe('NGO');

  // the organisation was looked up by its own user id, so the portal can
  // only ever show that organisation's records
  const ngoLookup = db.query.mock.calls.find((c) => c[0].includes('FROM ngos'));
  expect(ngoLookup[1]).toEqual([5]);
});
