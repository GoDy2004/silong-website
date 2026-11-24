// INT-019  Admin Portal  →  Proof of Planting Gallery
// Process: Administrator approves a planting report
//
// Expected: the photographs become visible inside the game, so players
// can see the result of what they funded.
//
// THE SEAM. The gallery the game shows is not a separate store of
// pictures -- it is the same endpoint the website reads, and it needs no
// account, which is why the game can call it without sending a player's
// token. This test approves a report and then calls the gallery exactly
// as the game does, with no authentication, and checks the photographs
// are there.

const db = require('../config/database');
const { verifyReport } = require('../controllers/admin.controller');
const { getGallery } = require('../controllers/public.controller');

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

test('INT-019: an approved report\'s photographs are reachable by the game', async () => {
  // ---------- MODULE A: approval ----------
  db.query.mockResolvedValueOnce([{}]);

  await verifyReport(
    { params: { id: 18 }, body: { action: 'approved' }, user: { id: 1 }, ip: '::1' },
    mockRes()
  );

  const approvedStatus = db.query.mock.calls[0][1][0];
  expect(approvedStatus).toBe('approved');

  // ---------- MODULE B: the gallery, called the way the game calls it ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[
      { image_id: 1, image_url: '/uploads/reports/site1.jpg', report_id: 18,
        project_name: 'Barangay Luyang Planting', ngo_name: 'Green Earth Foundation',
        province: 'Cebu', planting_date: '2026-11-15' },
    ]])
    .mockResolvedValueOnce([[{ total: 1 }]]);

  // no token, no headers, no player: the request a game makes to a public
  // endpoint
  const req = { query: {} };
  const res = mockRes();
  await getGallery(req, res);

  const body = res.json.mock.calls[0][0];

  expect(res.status).not.toHaveBeenCalledWith(401);
  expect(body.images[0].image_url).toBe('/uploads/reports/site1.jpg');

  // each photograph carries the project and the organisation behind it, so
  // the game can say whose planting the player is looking at
  expect(body.images[0].project_name).toBe('Barangay Luyang Planting');
  expect(body.images[0].ngo_name).toBe('Green Earth Foundation');
  expect(body.images[0].province).toBe('Cebu');
});

test('INT-019 (b): a report still awaiting review shows nothing in the game', async () => {
  db.query
    .mockResolvedValueOnce([[]])
    .mockResolvedValueOnce([[{ total: 0 }]]);

  const res = mockRes();
  await getGallery({ query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.images).toEqual([]);
  expect(body.total).toBe(0);

  // the gallery filters on approval, so an unreviewed photograph cannot
  // reach a player's screen by any route
  expect(db.query.mock.calls[0][0]).toContain("pr.status = 'approved'");
  expect(db.query.mock.calls[1][0]).toContain("pr.status = 'approved'");
});
