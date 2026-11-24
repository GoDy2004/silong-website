// INT-023  Admin Portal  →  NGO Portal
// Process: Administrator deactivates a partner organisation
//
// Expected: the organisation can no longer sign in or submit reports,
// while the reports it has already had approved remain published.
//
// THE SEAM. Deactivation is one column on the organisation. The sign-in
// path reads it to refuse entry; the public pages do not read it at all,
// because a tree that was planted stays planted whatever becomes of the
// partnership afterwards. This test deactivates, then tries the door and
// checks the published history is untouched.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const { toggleNGOStatus } = require('../controllers/admin.controller');
const { login } = require('../controllers/auth.controller');
const { getApprovedReports } = require('../controllers/public.controller');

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
});

test('INT-023: deactivation closes the door but leaves the published work standing', async () => {
  // ---------- MODULE A: the administrator deactivates ----------
  db.query
    .mockResolvedValueOnce([[{ status: 'active' }]])
    .mockResolvedValueOnce([{}]);

  const toggleRes = mockRes();
  await toggleNGOStatus({ params: { id: 3 }, user: { id: 1 }, ip: '::1' }, toggleRes);

  expect(toggleRes.json).toHaveBeenCalledWith({ message: 'NGO inactive', status: 'inactive' });

  // ---------- THE HAND-OFF ----------
  const update = db.query.mock.calls[1];
  const newStatus = update[1][0];

  expect(newStatus).toBe('inactive');

  // the row is updated, never deleted, so everything attached to it
  // survives -- its reports, its images, its allocations
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('DELETE'))).toBe(false);

  // ---------- MODULE B (1): the organisation tries to sign in ----------
  const password = bcrypt.hashSync('ngo-password', 10);

  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{
      id: 5, username: 'greenearth', email: 'contact@greenearth.org',
      password, role: 'NGO',
    }]])
    .mockResolvedValueOnce([[{ ngo_id: 3, ngo_name: 'Green Earth Foundation',
                               status: newStatus }]]);

  const loginRes = mockRes();
  await login(
    { body: { email: 'contact@greenearth.org', password: 'ngo-password' }, ip: '::1' },
    loginRes
  );

  // the password is right; only the status stops them
  expect(loginRes.status).toHaveBeenCalledWith(403);
  expect(loginRes.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Your NGO account has been deactivated' })
  );

  // with no token issued, the portal cannot be reached and no report can
  // be submitted
  expect(loginRes.json.mock.calls[0][0].token).toBeUndefined();

  // ---------- MODULE B (2): the work it already did stays published ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{
      report_id: 18, ngo_id: 3, ngo_name: 'Green Earth Foundation',
      project_name: 'Barangay Luyang Planting', tree_count: 120, status: 'approved',
    }]])
    .mockResolvedValueOnce([[{ total: 1 }]]);

  const publicRes = mockRes();
  await getApprovedReports({ query: {} }, publicRes);

  const reports = publicRes.json.mock.calls[0][0].reports;
  expect(reports).toHaveLength(1);
  expect(reports[0].ngo_id).toBe(3);
  expect(reports[0].status).toBe('approved');

  // the public listing filters on the REPORT's status, not the
  // organisation's, which is why a past planting is not unpublished by a
  // partnership ending
  const sql = db.query.mock.calls[0][0];
  expect(sql).toContain('r.status = "approved"');
  expect(sql).not.toContain("n.status = 'active'");
});

test('INT-023 (b): deactivating is reversible, and the same switch does both', async () => {
  db.query
    .mockResolvedValueOnce([[{ status: 'inactive' }]])
    .mockResolvedValueOnce([{}]);

  const res = mockRes();
  await toggleNGOStatus({ params: { id: 3 }, user: { id: 1 }, ip: '::1' }, res);

  expect(res.json).toHaveBeenCalledWith({ message: 'NGO active', status: 'active' });
  expect(db.query.mock.calls[1][1]).toEqual(['active', 3]);
});
