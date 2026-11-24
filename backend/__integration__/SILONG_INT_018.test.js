// INT-018  Admin Portal  →  Public Transparency Portal
// Process: Administrator approves a planting report
//
// Expected: the report appears publicly, its photographs enter the
// gallery and the verified tree count rises by the number it reports.
//
// THE SEAM. Approval is one word written to one column, and three public
// pages change because of it. Nothing is copied: each page filters on
// that same status. This test approves a report of 120 trees and then
// checks all three reads -- the listing, the gallery and the verified
// total -- against the figure the report carried.

const db = require('../config/database');
const { verifyReport } = require('../controllers/admin.controller');
const { getApprovedReports, getGallery, getHeroStats } =
  require('../controllers/public.controller');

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

test('INT-018: approval publishes the report, its photographs and its trees', async () => {
  const REPORT_ID = 18;
  const TREES = 120;
  const PLANTED_BEFORE = 140;

  // ---------- MODULE A: the administrator approves ----------
  db.query.mockResolvedValueOnce([{}]);

  const approveRes = mockRes();
  await verifyReport(
    {
      params: { id: REPORT_ID },
      body: { action: 'approved', admin_remarks: 'Photographs match the location given' },
      user: { id: 1 },
      ip: '::1',
    },
    approveRes
  );

  expect(approveRes.json).toHaveBeenCalledWith({ message: 'Report approved' });

  // ---------- THE HAND-OFF ----------
  const update = db.query.mock.calls[0];
  const [statusWritten, remarks, approvedAt, reviewer, idWritten] = update[1];

  expect(statusWritten).toBe('approved');
  expect(idWritten).toBe(REPORT_ID);
  expect(approvedAt).toBeInstanceOf(Date);    // stamped, which is what dates the entry
  expect(reviewer).toBe(1);
  expect(remarks).toContain('Photographs match');

  // ---------- MODULE B (1): the public reports page ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{
      report_id: REPORT_ID, status: statusWritten, tree_count: TREES,
      project_name: 'Barangay Luyang Planting', ngo_name: 'Green Earth Foundation',
    }]])
    .mockResolvedValueOnce([[{ total: 1 }]]);

  const listRes = mockRes();
  await getApprovedReports({ query: {} }, listRes);

  expect(listRes.json.mock.calls[0][0].reports[0].report_id).toBe(REPORT_ID);
  expect(db.query.mock.calls[0][0]).toContain('r.status = "approved"');

  // ---------- MODULE B (2): the gallery ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[
      { image_id: 1, image_url: '/uploads/reports/site1.jpg', report_id: REPORT_ID,
        project_name: 'Barangay Luyang Planting', ngo_name: 'Green Earth Foundation' },
      { image_id: 2, image_url: '/uploads/reports/site2.jpg', report_id: REPORT_ID,
        project_name: 'Barangay Luyang Planting', ngo_name: 'Green Earth Foundation' },
    ]])
    .mockResolvedValueOnce([[{ total: 2 }]]);

  const galleryRes = mockRes();
  await getGallery({ query: {} }, galleryRes);

  const images = galleryRes.json.mock.calls[0][0].images;
  expect(images).toHaveLength(2);
  images.forEach((i) => expect(i.report_id).toBe(REPORT_ID));
  expect(db.query.mock.calls[0][0]).toContain("pr.status = 'approved'");

  // ---------- MODULE B (3): the verified tree count ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ total: PLANTED_BEFORE + TREES }]])
    .mockResolvedValueOnce([[{ total: 96 }]])
    .mockResolvedValueOnce([[{ total: 4820.5 }]])
    .mockResolvedValueOnce([[{ count: 3 }]]);

  const statsRes = mockRes();
  await getHeroStats({}, statsRes);

  const planted = statsRes.json.mock.calls[0][0].treesPlanted;
  expect(planted).toBe(260);
  expect(planted - PLANTED_BEFORE).toBe(TREES);

  // the total counts approved reports only, which is what makes approval
  // the thing that moves it
  expect(db.query.mock.calls[0][0]).toContain('status = "approved"');
});
