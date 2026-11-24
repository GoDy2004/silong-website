// INT-015  Admin Portal  →  Public Transparency Portal
// Process: Administrator allocates funds to an organisation
//
// Expected: the amount allocated rises and the amount still available
// falls by the same figure on the public page.
//
// THE SEAM. The allocation is an administrative act; the public page is
// what a stranger reads to check the project's honesty. They meet at the
// fund_allocations table. The figure that matters is the subtraction: if
// allocating money raised the allocated total without lowering what
// remains, the page would show more headroom than the project has.

const db = require('../config/database');
const { createAllocation } = require('../controllers/admin.controller');
const { getTransparencyData } = require('../controllers/public.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/audit.service', () => ({ log: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

async function publicPage(allocated) {
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ source: 'coin_purchase', total: 4820.5 }]])
    .mockResolvedValueOnce([[{ total: 4820.5 }]])   // revenue
    .mockResolvedValueOnce([[{ total: allocated }]])
    .mockResolvedValueOnce([[{ total: 96 }]])
    .mockResolvedValueOnce([[{ total: 140 }]])
    .mockResolvedValueOnce([[{ count: 7 }]])
    .mockResolvedValueOnce([[{ count: 3 }]])
    .mockResolvedValueOnce([[{ setting_value: 10 }]]);

  const res = mockRes();
  await getTransparencyData({}, res);
  return res.json.mock.calls[0][0];
}

beforeEach(() => {
  db.query.mockReset();
});

test('INT-015: an allocation raises the allocated total and lowers what remains', async () => {
  // ---------- the public page beforehand ----------
  const before = await publicPage(1500);
  expect(before.fundsAllocated).toBe(1500);
  expect(before.fundsRemaining).toBe(2838.45);   // 4,820.50 less 10%, less 1,500

  // ---------- MODULE A: the administrator allocates ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3, ngo_name: 'Green Earth Foundation', status: 'active' }]])
    .mockResolvedValueOnce([[{ revenue: 4820.5, allocated: 1500, operating_percent: 10 }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ revenue: 4820.5, allocated: 2300, operating_percent: 10 }]]);

  const allocRes = mockRes();
  await createAllocation(
    { body: { ngo_id: 3, amount: 800, description: 'November planting run' },
      user: { id: 1 }, ip: '::1' },
    allocRes
  );

  expect(allocRes.status).toHaveBeenCalledWith(201);

  // ---------- THE HAND-OFF ----------
  const written = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO fund_allocations'));
  const amountAllocated = written[1][1];
  const toOrganisation = written[1][0];

  expect(amountAllocated).toBe(800);
  expect(toOrganisation).toBe(3);

  // ---------- MODULE B: the public page afterwards ----------
  const after = await publicPage(1500 + amountAllocated);

  expect(after.fundsAllocated).toBe(2300);
  expect(after.fundsAllocated - before.fundsAllocated).toBe(amountAllocated);

  // and what remains fell by exactly the same figure -- the two move
  // together, from one source
  expect(after.fundsRemaining).toBe(2038.45);
  expect(parseFloat((before.fundsRemaining - after.fundsRemaining).toFixed(2)))
    .toBe(amountAllocated);

  // revenue itself is unchanged: allocating money does not earn any
  expect(after.totalRevenue).toBe(before.totalRevenue);
});
