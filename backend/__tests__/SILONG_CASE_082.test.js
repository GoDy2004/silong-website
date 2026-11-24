// CASE-082  Administrator Deactivates an Organisation
// Module: Admin Portal                 Function: Manage NGO Accounts
//
// Administrator sets an organisation to inactive.
// Expected: the organisation can no longer sign in or receive allocated
// funds, while its past records are kept.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const audit = require('../services/audit.service');
const { toggleNGOStatus, createAllocation } = require('../controllers/admin.controller');
const { login } = require('../controllers/auth.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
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
  audit.log.mockReset();
});

test('CASE-082: an active organisation is switched to inactive and the change is recorded', async () => {
  db.query
    .mockResolvedValueOnce([[{ status: 'active' }]])
    .mockResolvedValueOnce([{}]);

  const res = mockRes();
  await toggleNGOStatus({ params: { id: 3 }, user: { id: 1 }, ip: '127.0.0.1' }, res);

  expect(res.json).toHaveBeenCalledWith({ message: 'NGO inactive', status: 'inactive' });

  const update = db.query.mock.calls[1];
  expect(update[0]).toContain('UPDATE ngos SET status = ?');
  expect(update[1]).toEqual(['inactive', 3]);

  // the row is updated, never deleted, so past reports stay attached to it
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('DELETE'))).toBe(false);

  expect(audit.log).toHaveBeenCalledWith(
    'NGO_STATUS_CHANGE', 1, { ngo_id: 3, newStatus: 'inactive' }, '127.0.0.1'
  );
});

test('CASE-082 (b): the deactivated organisation can no longer sign in', async () => {
  const password = bcrypt.hashSync('partner-password', 10);

  db.query
    .mockResolvedValueOnce([[{
      id: 5, username: 'greenearth', email: 'contact@greenearth.org',
      password, role: 'NGO',
    }]])
    .mockResolvedValueOnce([[{ ngo_id: 3, ngo_name: 'Green Earth', status: 'inactive' }]]);

  const res = mockRes();
  await login(
    { body: { email: 'contact@greenearth.org', password: 'partner-password' }, ip: '::1' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(403);
});

test('CASE-082 (c): funds cannot be allocated to it either', async () => {
  db.query.mockResolvedValueOnce([[{
    ngo_id: 3, ngo_name: 'Green Earth', status: 'inactive',
  }]]);

  const res = mockRes();
  await createAllocation(
    { body: { ngo_id: 3, amount: 500 }, user: { id: 1 }, ip: '::1' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Green Earth is not an active partner.' })
  );

  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('INSERT INTO fund_allocations'))).toBe(false);
});
