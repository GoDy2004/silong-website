// CASE-085  Revenue and Operating Costs Screen
// Module: Admin Portal                 Function: Monitor Revenue and Operating Costs
//
// Administrator opens the revenue screen after revenue, expenses,
// sponsorships and allocations have all been recorded.
// Expected: the revenue received, the operating share, the amount
// available for saplings and the amount not yet allocated are each shown.

const db = require('../config/database');
const { getRevenue } = require('../controllers/admin.controller');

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

async function revenueScreen() {
  db.query
    .mockResolvedValueOnce([[                                  // by source
      { source: 'advertisement', total: 1200 },
      { source: 'coin_purchase', total: 3620.5 },
    ]])
    .mockResolvedValueOnce([[{ grand_total: 4820.5 }]])        // all revenue
    .mockResolvedValueOnce([[]])                               // month by month
    .mockResolvedValueOnce([[{ allocation_id: 1, amount: 1500, ngo_name: 'Green Earth' }]])
    .mockResolvedValueOnce([[{ n: 96 }]])                      // saplings sponsored
    .mockResolvedValueOnce([[{ n: 140 }]])                     // saplings planted
    .mockResolvedValueOnce([[{ total: 1500 }]])                // already allocated
    .mockResolvedValueOnce([[                                  // settings
      { setting_key: 'sapling_cost_php', setting_value: 25 },
      { setting_key: 'operating_percent', setting_value: 10 },
      { setting_key: 'hosting_cost_usd_monthly', setting_value: 5 },
      { setting_key: 'usd_to_php', setting_value: 62.79 },
    ]]);

  const res = mockRes();
  await getRevenue({}, res);
  return res.json.mock.calls[0][0];
}

test('CASE-085: the four figures are each reported and each follows from the one before', async () => {
  const body = await revenueScreen();
  const c = body.commitments;

  expect(body.grandTotal).toBe(4820.5);            // revenue received
  expect(c.operating_percent).toBe(10);
  expect(c.operating_slice_php).toBe(482.05);      // the operating share
  expect(c.available_for_saplings_php).toBe(4338.45);
  expect(c.allocated_php).toBe(1500);
  expect(c.unallocated_php).toBe(2838.45);         // not yet allocated

  // each figure is the one above it, less the next deduction
  expect(4820.5 - 482.05).toBeCloseTo(4338.45, 2);
  expect(4338.45 - 1500).toBeCloseTo(2838.45, 2);
});

test('CASE-085 (b): the obligation side is reported beside the revenue, not inside it', async () => {
  const c = (await revenueScreen()).commitments;

  expect(c.saplings_sponsored).toBe(96);
  expect(c.sapling_cost_php).toBe(25);
  expect(c.committed_php).toBe(2400);     // 96 saplings at PHP 25
  expect(c.saplings_planted).toBe(140);

  // sponsorships never appear as a revenue source
  const sources = (await revenueScreen()).records.map((r) => r.source);
  expect(sources).not.toContain('sponsorship');
});

test('CASE-085 (c): the hosting figures are derived from the settings, not hardcoded', async () => {
  const c = (await revenueScreen()).commitments;

  expect(c.hosting_php_monthly).toBe(313.95);           // USD 5.00 at 62.79
  expect(c.hosting_months_covered).toBe(1.54);          // 482.05 / 313.95
  expect(c.break_even_revenue_php_monthly).toBe(3139.5);// 313.95 / 10%
});
