// CASE-097  Organisation Submits a Tree-Planting Report
// Module: NGO Portal                   Function: Submit Tree-Planting Report
//
// Organisation submits a report with its location, date, number of trees
// and photographs.
// Expected: the report is recorded as pending review and is not yet
// visible on the Public Transparency Portal.

const db = require('../config/database');
const { submitReport } = require('../controllers/ngo.controller');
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

test('CASE-097: the report is recorded against the organisation with its photographs', async () => {
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3 }]])     // the organisation behind the user
    .mockResolvedValueOnce([{ insertId: 18 }])    // INSERT the report
    .mockResolvedValueOnce([{}]);                 // INSERT the images

  const req = {
    user: { id: 5 },
    body: {
      project_name: 'Barangay Luyang Planting',
      tree_species: 'Narra',
      tree_count: 120,
      planting_date: '2026-11-15',
      province: 'Cebu',
      municipality: 'Carmen',
      barangay: 'Luyang',
      notes: 'Planted with the barangay youth council',
    },
    files: [{ filename: 'site1.jpg' }, { filename: 'site2.jpg' }],
  };
  const res = mockRes();

  await submitReport(req, res);

  expect(res.status).toHaveBeenCalledWith(201);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'Report submitted successfully', reportId: 18 })
  );

  // recorded under this organisation, with the details as submitted
  const insert = db.query.mock.calls.find((c) => c[0].includes('INSERT INTO planting_reports'));
  expect(insert[1][0]).toBe(3);
  expect(insert[1][3]).toBe(120);
  expect(insert[1][5]).toBe('Cebu');

  // both photographs were attached to that report
  const images = db.query.mock.calls.find((c) => c[0].includes('INSERT INTO report_images'));
  expect(images[1][0]).toEqual([
    [18, '/uploads/reports/site1.jpg'],
    [18, '/uploads/reports/site2.jpg'],
  ]);
});

test('CASE-097 (b): a report just submitted does not appear on the public reports page', async () => {
  db.query
    .mockResolvedValueOnce([[]])                  // no approved reports yet
    .mockResolvedValueOnce([[{ total: 0 }]]);

  const res = mockRes();
  await getApprovedReports({ query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.reports).toEqual([]);

  // the public page reads approved reports only, so a pending one is out
  expect(db.query.mock.calls[0][0]).toContain('r.status = "approved"');
});
