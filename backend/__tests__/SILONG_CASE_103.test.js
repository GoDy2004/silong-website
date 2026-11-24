// CASE-103  Planting Gallery Shows Approved Photographs Only
// Module: Public Transparency Portal   Function: View Planting Gallery
//
// A visitor opens the planting gallery.
// Expected: only photographs belonging to approved reports are displayed.

const db = require('../config/database');
const { getGallery } = require('../controllers/public.controller');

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

test('CASE-103: both the images and their count are restricted to approved reports', async () => {
  db.query
    .mockResolvedValueOnce([[
      {
        image_id: 1, image_url: '/uploads/reports/site1.jpg', report_id: 18,
        project_name: 'Barangay Luyang Planting', ngo_name: 'Green Earth', province: 'Cebu',
      },
      {
        image_id: 2, image_url: '/uploads/reports/site2.jpg', report_id: 18,
        project_name: 'Barangay Luyang Planting', ngo_name: 'Green Earth', province: 'Cebu',
      },
    ]])
    .mockResolvedValueOnce([[{ total: 2 }]]);

  const res = mockRes();
  await getGallery({ query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.images).toHaveLength(2);
  expect(body.total).toBe(2);

  // a photograph from a pending or rejected report cannot appear in
  // either the page or the count
  expect(db.query.mock.calls[0][0]).toContain("pr.status = 'approved'");
  expect(db.query.mock.calls[1][0]).toContain("pr.status = 'approved'");
});

test('CASE-103 (b): each photograph carries the project it belongs to', async () => {
  db.query
    .mockResolvedValueOnce([[{
      image_id: 9, image_url: '/uploads/reports/ridge.jpg', report_id: 14,
      project_name: 'Cantipla Ridge', ngo_name: 'Green Earth', province: 'Cebu',
    }]])
    .mockResolvedValueOnce([[{ total: 1 }]]);

  const res = mockRes();
  await getGallery({ query: {} }, res);

  const image = res.json.mock.calls[0][0].images[0];
  expect(image.project_name).toBe('Cantipla Ridge');
  expect(image.ngo_name).toBe('Green Earth');
  expect(image.report_id).toBe(14);
});
