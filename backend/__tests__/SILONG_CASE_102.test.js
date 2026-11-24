// CASE-102  Active Partner Organisations Are Listed
// Module: Public Transparency Portal   Function: View Participating NGO Partners
//
// A visitor opens the partners page.
// Expected: the active partner organisations are listed with their
// details, and deactivated organisations are left out.

const db = require('../config/database');
const { getNGODirectory } = require('../controllers/public.controller');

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

test('CASE-102: the directory lists active organisations with their planting totals', async () => {
  db.query.mockResolvedValueOnce([[
    {
      ngo_id: 3, ngo_name: 'Green Earth Foundation',
      description: 'Reforestation in Cebu',
      contact_email: 'contact@greenearth.org',
      projects_completed: 4, trees_planted: 320,
    },
    {
      ngo_id: 5, ngo_name: 'Bantay Kalikasan',
      description: 'Watershed rehabilitation',
      contact_email: 'info@bantaykalikasan.org',
      projects_completed: 2, trees_planted: 150,
    },
  ]]);

  const res = mockRes();
  await getNGODirectory({}, res);

  const rows = res.json.mock.calls[0][0];
  expect(rows).toHaveLength(2);
  expect(rows[0].ngo_name).toBe('Green Earth Foundation');
  expect(rows[0].trees_planted).toBe(320);

  const sql = db.query.mock.calls[0][0];

  // deactivated organisations are excluded
  expect(sql).toContain("n.status = 'active'");

  // and the totals beside each one count approved reports only
  expect(sql).toContain("pr.status = 'approved'");
});
