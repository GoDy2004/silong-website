// CASE-100  Public Transparency Figures
// Module: Public Transparency Portal   Function: View Total Trees Planted and Sponsored
//
// A visitor opens the transparency page after sponsorships and approved
// reports have accumulated.
// Expected: the saplings sponsored by players and the trees verified as
// planted by partner organisations are both shown -- as two separate
// figures, because a sponsorship is a promise and a planting is a fact.

const db = require('../config/database');
const { getHeroStats, getTransparencyData } = require('../controllers/public.controller');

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

test('CASE-100: sponsored saplings and verified plantings are reported separately', async () => {
  db.query
    .mockResolvedValueOnce([[{ total: 140 }]])   // trees planted, approved reports only
    .mockResolvedValueOnce([[{ total: 96 }]])    // saplings sponsored by players
    .mockResolvedValueOnce([[{ total: 4820.5 }]])// revenue received
    .mockResolvedValueOnce([[{ count: 3 }]]);    // active partner organisations

  const res = mockRes();
  await getHeroStats({}, res);

  expect(res.json).toHaveBeenCalledWith({
    treesPlanted: 140,
    treesSponsored: 96,
    fundsRaised: 4820.5,
    partnerNGOs: 3,
  });

  // the planted figure counts approved reports only
  expect(db.query.mock.calls[0][0]).toContain('status = "approved"');
});

test('CASE-100 (b): the transparency breakdown shows what is left after the operating share', async () => {
  db.query
    .mockResolvedValueOnce([[                      // revenue by source
      { source: 'advertisement', total: 1200 },
      { source: 'coin_purchase', total: 3620.5 },
    ]])
    .mockResolvedValueOnce([[{ total: 4820.5 }]])  // total revenue
    .mockResolvedValueOnce([[{ total: 1500 }]])    // funds already allocated
    .mockResolvedValueOnce([[{ total: 96 }]])      // saplings sponsored
    .mockResolvedValueOnce([[{ total: 140 }]])     // trees planted
    .mockResolvedValueOnce([[{ count: 7 }]])       // approved reports
    .mockResolvedValueOnce([[{ count: 3 }]])       // active NGOs
    .mockResolvedValueOnce([[{ setting_value: 10 }]]);  // operating percent

  const res = mockRes();
  await getTransparencyData({}, res);

  const body = res.json.mock.calls[0][0];
  expect(body.treesSponsored).toBe(96);
  expect(body.treesPlanted).toBe(140);
  expect(body.adRevenue).toBe(1200);
  expect(body.coinRevenue).toBe(3620.5);
  expect(body.totalRevenue).toBe(4820.5);
  expect(body.fundsAllocated).toBe(1500);

  // 4,820.50 less the 10% operating share, less what is already allocated
  expect(body.fundsRemaining).toBe(2838.45);
  expect(body.approvedReports).toBe(7);
  expect(body.partnerNGOs).toBe(3);
});
