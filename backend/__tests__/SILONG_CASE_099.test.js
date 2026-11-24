// CASE-099  Organisation Changes Its Own Password
// Module: NGO Portal                   Function: Manage NGO Profile and Password
//
// Organisation changes its own password.
// Expected: the new password is required at the next sign-in and the old
// one is refused.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const { changePassword, login } = require('../controllers/auth.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));
jest.mock('../services/audit.service', () => ({ log: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('CASE-099: the password is replaced only when the current one is given correctly', async () => {
  const currentHash = bcrypt.hashSync('old-password', 10);

  db.query
    .mockResolvedValueOnce([[{ password: currentHash }]])
    .mockResolvedValueOnce([{}]);   // UPDATE users SET password

  const res = mockRes();
  await changePassword(
    {
      user: { id: 5 },
      body: { currentPassword: 'old-password', newPassword: 'new-password' },
      ip: '127.0.0.1',
    },
    res
  );

  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'Password changed successfully' })
  );

  // what was stored is a hash of the NEW password, not the password itself
  const update = db.query.mock.calls.find((c) => c[0].includes('UPDATE users SET password'));
  const storedHash = update[1][0];
  expect(storedHash).not.toBe('new-password');
  expect(bcrypt.compareSync('new-password', storedHash)).toBe(true);
  expect(bcrypt.compareSync('old-password', storedHash)).toBe(false);
});

test('CASE-099 (b): the old password is refused at the next sign-in', async () => {
  const newHash = bcrypt.hashSync('new-password', 10);

  db.query.mockResolvedValueOnce([[{
    id: 5,
    username: 'greenearth',
    email: 'contact@greenearth.org',
    password: newHash,
    role: 'NGO',
  }]]);

  const res = mockRes();
  await login(
    { body: { email: 'contact@greenearth.org', password: 'old-password' }, ip: '::1' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Invalid credentials' })
  );
});

test('CASE-099 (c): a wrong current password leaves the stored one alone', async () => {
  const currentHash = bcrypt.hashSync('old-password', 10);
  db.query.mockResolvedValueOnce([[{ password: currentHash }]]);

  const res = mockRes();
  await changePassword(
    {
      user: { id: 5 },
      body: { currentPassword: 'not-the-old-one', newPassword: 'new-password' },
      ip: '::1',
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Current password is incorrect' })
  );

  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('UPDATE users SET password'))).toBe(false);
});
