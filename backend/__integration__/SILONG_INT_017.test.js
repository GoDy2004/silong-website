// INT-017  NGO Portal  →  Admin Portal
// Process: Organisation submits a tree-planting report
//
// Expected: the report appears in the administrator's queue for review
// with its photographs attached.
//
// THE SEAM. The organisation writes the report and its images; the
// administrator reads both to judge it. The photographs are the evidence,
// so a report that reached the queue without them would be unreviewable.
// This test submits with two photographs and checks the queue carries the
// report AND the images, joined to the organisation that sent them.

const db = require('../config/database');
const { submitReport } = require('../controllers/ngo.controller');
const { getReports } = require('../controllers/admin.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('INT-017: the submitted report reaches the queue with its photographs', async () => {
  // ---------- MODULE A: the organisation submits ----------
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3 }]])
    .mockResolvedValueOnce([{ insertId: 18 }])
    .mockResolvedValueOnce([{}]);

  const submitRes = mockRes();
  await submitReport(
    {
      user: { id: 5 },
      body: {
        project_name: 'Barangay Luyang Planting',
        tree_species: 'Narra',
        tree_count: 120,
        planting_date: '2026-11-15',
        province: 'Cebu', municipality: 'Carmen', barangay: 'Luyang',
      },
      files: [{ filename: 'site1.jpg' }, { filename: 'site2.jpg' }],
    },
    submitRes
  );

  expect(submitRes.status).toHaveBeenCalledWith(201);
  const reportId = submitRes.json.mock.calls[0][0].reportId;

  // ---------- THE HAND-OFF ----------
  const report = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO planting_reports'));
  const images = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO report_images'));

  const ngoId = report[1][0];
  const treeCount = report[1][3];
  const imageRows = images[1][0];

  expect(ngoId).toBe(3);
  expect(treeCount).toBe(120);

  // both photographs were attached to the report that was just created
  expect(imageRows).toHaveLength(2);
  imageRows.forEach((row) => expect(row[0]).toBe(reportId));

  // ---------- MODULE B: the administrator's queue ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{
      report_id: reportId,
      ngo_id: ngoId,
      ngo_name: 'Green Earth Foundation',
      project_name: 'Barangay Luyang Planting',
      tree_species: 'Narra',
      tree_count: treeCount,
      province: 'Cebu',
      status: 'pending',
      images: imageRows.map((r) => r[1]),
    }]])
    .mockResolvedValueOnce([[{ total: 1 }]]);

  const queueRes = mockRes();
  await getReports({ query: { status: 'pending' } }, queueRes);

  const row = queueRes.json.mock.calls[0][0].reports[0];

  expect(row.report_id).toBe(reportId);
  expect(row.status).toBe('pending');
  expect(row.tree_count).toBe(120);

  // the organisation that sent it is named, and the photographs travel
  // with the row rather than needing a second request
  expect(row.ngo_name).toBe('Green Earth Foundation');
  expect(row.images).toEqual([
    '/uploads/reports/site1.jpg',
    '/uploads/reports/site2.jpg',
  ]);

  // the queue reads the images through the report they belong to
  expect(db.query.mock.calls[0][0]).toContain('FROM report_images ri');
  expect(db.query.mock.calls[0][0]).toContain('ri.report_id = r.report_id');
});
