// CASE-098  Organisation Views Its Own Submission History
// Module: NGO Portal                   Function: View Report Submission History
//
// Organisation opens its submission history after reports have been
// approved and rejected.
// Expected: only that organisation's own reports are listed, each with
// its current status.

const db = require('../config/database');
const { getReports } = require('../controllers/ngo.controller');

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

test('CASE-098: the history is scoped to the signed-in organisation and carries each status', async () => {
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3 }]])
    .mockResolvedValueOnce([[
      { report_id: 18, project_name: 'Barangay Luyang Planting', status: 'approved', tree_count: 120 },
      { report_id: 21, project_name: 'Mananga Watershed', status: 'pending', tree_count: 80 },
      { report_id: 14, project_name: 'Cantipla Ridge', status: 'rejected', tree_count: 60 },
    ]]);

  const res = mockRes();
  await getReports({ user: { id: 5 }, query: {} }, res);

  const rows = res.json.mock.calls[0][0];
  expect(rows.map((r) => r.status)).toEqual(['approved', 'pending', 'rejected']);

  // the query is filtered by this organisation's own id and nothing else
  const listing = db.query.mock.calls[1];
  expect(listing[0]).toContain('WHERE r.ngo_id = ?');
  expect(listing[1]).toEqual([3]);
});

test('CASE-098 (b): the history can be narrowed to one status', async () => {
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3 }]])
    .mockResolvedValueOnce([[{ report_id: 18, status: 'approved' }]]);

  const res = mockRes();
  await getReports({ user: { id: 5 }, query: { status: 'approved' } }, res);

  const listing = db.query.mock.calls[1];
  expect(listing[0]).toContain('AND r.status = ?');
  expect(listing[1]).toEqual([3, 'approved']);
});

test('CASE-098 (c): a user with no organisation behind it gets nothing', async () => {
  db.query.mockResolvedValueOnce([[]]);

  const res = mockRes();
  await getReports({ user: { id: 99 }, query: {} }, res);

  expect(res.status).toHaveBeenCalledWith(404);
  expect(db.query).toHaveBeenCalledTimes(1);
});
