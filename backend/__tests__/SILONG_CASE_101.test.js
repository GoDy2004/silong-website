// CASE-101  Only Approved Reports Are Published
// Module: Public Transparency Portal   Function: View Approved NGO Planting Reports
//
// A visitor opens the reports page while both approved and pending
// reports exist.
// Expected: only the approved reports are listed, so nothing unverified
// is presented as planted.

const db = require('../config/database');
const { getApprovedReports } = require('../controllers/public.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('CASE-101: the listing is filtered to approved reports and the count agrees', async () => {
  db.query
    .mockResolvedValueOnce([[
      { report_id: 18, project_name: 'Barangay Luyang Planting', status: 'approved', ngo_name: 'Green Earth' },
      { report_id: 14, project_name: 'Cantipla Ridge', status: 'approved', ngo_name: 'Green Earth' },
    ]])
    .mockResolvedValueOnce([[{ total: 2 }]]);

  const res = mockRes();
  await getApprovedReports({ query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.reports).toHaveLength(2);
  expect(body.reports.every((r) => r.status === 'approved')).toBe(true);
  expect(body.total).toBe(2);

  // both the listing and the count carry the same condition, so a pending
  // report cannot slip into either
  expect(db.query.mock.calls[0][0]).toContain('r.status = "approved"');
  expect(db.query.mock.calls[1][0]).toContain('r.status = "approved"');
});

test('CASE-101 (b): filtering by province keeps the approved condition', async () => {
  db.query
    .mockResolvedValueOnce([[]])
    .mockResolvedValueOnce([[{ total: 0 }]]);

  const res = mockRes();
  await getApprovedReports({ query: { province: 'Cebu' } }, res);

  const listing = db.query.mock.calls[0];
  expect(listing[0]).toContain('r.status = "approved"');
  expect(listing[0]).toContain('AND r.province = ?');
  expect(listing[1][0]).toBe('Cebu');
});
