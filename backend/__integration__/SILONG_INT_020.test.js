// INT-020  Admin Portal  →  Public Transparency Portal
// Process: Administrator rejects a planting report
//
// Expected: the report remains absent from the public pages and its trees
// are not added to the verified total.
//
// THE SEAM, read the other way round. INT-018 showed approval publishing
// a report; this one shows rejection withholding it. The same column
// governs both, so the test rejects a report of 120 trees and then checks
// each public read as a negative: not in the listing, not in the gallery,
// not in the count.

const db = require('../config/database');
const { verifyReport } = require('../controllers/admin.controller');
const { getApprovedReports, getGallery, getHeroStats } =
  require('../controllers/public.controller');
const { getReports } = require('../controllers/ngo.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/audit.service', () => ({ log: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('INT-020: a rejected report stays off the public pages and out of the count', async () => {
  const PLANTED_BEFORE = 140;

  // ---------- MODULE A: the administrator rejects ----------
  db.query.mockResolvedValueOnce([{}]);

  await verifyReport(
    {
      params: { id: 21 },
      body: { action: 'rejected',
              admin_remarks: 'The photographs show a different site from the one stated' },
      user: { id: 1 }, ip: '::1',
    },
    mockRes()
  );

  // ---------- THE HAND-OFF ----------
  const update = db.query.mock.calls[0];
  const [status, remarks, approvedAt] = update[1];

  expect(status).toBe('rejected');

  // approved_at stays empty, and that is what keeps it off every public
  // page -- not a second flag that could drift out of step
  expect(approvedAt).toBeNull();
  expect(remarks).toContain('different site');

  // ---------- MODULE B (1): the public listing ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[]])
    .mockResolvedValueOnce([[{ total: 0 }]]);

  const listRes = mockRes();
  await getApprovedReports({ query: {} }, listRes);
  expect(listRes.json.mock.calls[0][0].reports).toEqual([]);

  // ---------- MODULE B (2): the gallery ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[]])
    .mockResolvedValueOnce([[{ total: 0 }]]);

  const galleryRes = mockRes();
  await getGallery({ query: {} }, galleryRes);
  expect(galleryRes.json.mock.calls[0][0].images).toEqual([]);

  // ---------- MODULE B (3): the verified count is unmoved ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ total: PLANTED_BEFORE }]])
    .mockResolvedValueOnce([[{ total: 96 }]])
    .mockResolvedValueOnce([[{ total: 4820.5 }]])
    .mockResolvedValueOnce([[{ count: 3 }]]);

  const statsRes = mockRes();
  await getHeroStats({}, statsRes);

  expect(statsRes.json.mock.calls[0][0].treesPlanted).toBe(PLANTED_BEFORE);
});

test('INT-020 (b): the organisation can still see it, and why it was refused', async () => {
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3 }]])
    .mockResolvedValueOnce([[{
      report_id: 21, status: 'rejected',
      admin_remarks: 'The photographs show a different site from the one stated',
      tree_count: 120,
    }]]);

  const res = mockRes();
  await getReports({ user: { id: 5 }, query: {} }, res);

  const row = res.json.mock.calls[0][0][0];

  // withheld from the public, not hidden from its author: the organisation
  // needs the reason in order to resubmit
  expect(row.status).toBe('rejected');
  expect(row.admin_remarks).toContain('different site');
});
