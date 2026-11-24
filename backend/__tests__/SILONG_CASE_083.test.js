// CASE-083  Administrator Approves a Planting Report
// Module: Admin Portal                 Function: Review and Approve NGO Reports
//
// Administrator approves a pending tree-planting report.
// Expected: the report becomes publicly visible, its photographs enter
// the planting gallery and its trees count towards the verified total.

const db = require('../config/database');
const audit = require('../services/audit.service');
const { verifyReport } = require('../controllers/admin.controller');
const { getApprovedReports, getGallery, getHeroStats } = require('../controllers/public.controller');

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
  audit.log.mockReset();
});

test('CASE-083: approval stamps the report with the date and the reviewer', async () => {
  db.query.mockResolvedValueOnce([{}]);

  const res = mockRes();
  await verifyReport(
    {
      params: { id: 18 },
      body: { action: 'approved', admin_remarks: 'Photographs match the stated location' },
      user: { id: 1 },
      ip: '127.0.0.1',
    },
    res
  );

  expect(res.json).toHaveBeenCalledWith({ message: 'Report approved' });

  const update = db.query.mock.calls[0];
  expect(update[1][0]).toBe('approved');
  expect(update[1][1]).toBe('Photographs match the stated location');
  expect(update[1][2]).toBeInstanceOf(Date);   // approved_at is set
  expect(update[1][3]).toBe(1);                // reviewed_by
  expect(update[1][4]).toBe(18);

  expect(audit.log).toHaveBeenCalledWith(
    'REPORT_APPROVED', 1, { reportId: 18 }, '127.0.0.1'
  );
});

test('CASE-083 (b): the approved report is then published, and its photographs with it', async () => {
  db.query
    .mockResolvedValueOnce([[{ report_id: 18, status: 'approved', project_name: 'Barangay Luyang Planting' }]])
    .mockResolvedValueOnce([[{ total: 1 }]]);

  const reports = mockRes();
  await getApprovedReports({ query: {} }, reports);
  expect(reports.json.mock.calls[0][0].reports[0].report_id).toBe(18);

  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ image_id: 1, image_url: '/uploads/reports/site1.jpg', report_id: 18 }]])
    .mockResolvedValueOnce([[{ total: 1 }]]);

  const gallery = mockRes();
  await getGallery({ query: {} }, gallery);
  expect(gallery.json.mock.calls[0][0].images[0].report_id).toBe(18);
});

test('CASE-083 (c): its trees count towards the verified total', async () => {
  db.query
    .mockResolvedValueOnce([[{ total: 260 }]])   // 140 before, plus this report's 120
    .mockResolvedValueOnce([[{ total: 96 }]])
    .mockResolvedValueOnce([[{ total: 4820.5 }]])
    .mockResolvedValueOnce([[{ count: 3 }]]);

  const res = mockRes();
  await getHeroStats({}, res);

  expect(res.json.mock.calls[0][0].treesPlanted).toBe(260);
  expect(db.query.mock.calls[0][0]).toContain('status = "approved"');
});
