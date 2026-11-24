// CASE-087  Allocation Beyond the Funds Available Refused
// Module: Admin Portal                 Function: Record Revenue and Fund Allocation
//
// Administrator attempts to allocate more than the funds available.
// Expected: the allocation is refused and the amount still available is
// stated, so the platform cannot promise money it does not hold.

const db = require('../config/database');
const audit = require('../services/audit.service');
const { createAllocation } = require('../controllers/admin.controller');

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

test('CASE-087: an amount above the balance is refused and the balance is stated', async () => {
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3, ngo_name: 'Green Earth Foundation', status: 'active' }]])
    .mockResolvedValueOnce([[{ revenue: 4820.5, allocated: 1500, operating_percent: 10 }]]);

  const res = mockRes();
  await createAllocation(
    { body: { ngo_id: 3, amount: 5000 }, user: { id: 1 }, ip: '::1' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);

  const body = res.json.mock.calls[0][0];
  expect(body.code).toBe('INSUFFICIENT_FUNDS');
  expect(body.remaining_php).toBe(2838.45);
  expect(body.requested_php).toBe(5000);
  expect(body.error).toBe('Only PHP 2838.45 is left to allocate.');

  // nothing was written, and nothing was audited
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('INSERT INTO fund_allocations'))).toBe(false);
  expect(audit.log).not.toHaveBeenCalled();
});

test('CASE-087 (b): the balance counts the operating share as already spoken for', async () => {
  // PHP 1,000 of revenue, nothing allocated. The whole amount is NOT
  // available: 10% is held back for hosting, leaving 900.
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3, ngo_name: 'Green Earth Foundation', status: 'active' }]])
    .mockResolvedValueOnce([[{ revenue: 1000, allocated: 0, operating_percent: 10 }]]);

  const res = mockRes();
  await createAllocation(
    { body: { ngo_id: 3, amount: 950 }, user: { id: 1 }, ip: '::1' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json.mock.calls[0][0].remaining_php).toBe(900);
});

test('CASE-087 (c): with nothing left the wording changes accordingly', async () => {
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3, ngo_name: 'Green Earth Foundation', status: 'active' }]])
    .mockResolvedValueOnce([[{ revenue: 1000, allocated: 900, operating_percent: 10 }]]);

  const res = mockRes();
  await createAllocation(
    { body: { ngo_id: 3, amount: 100 }, user: { id: 1 }, ip: '::1' },
    res
  );

  expect(res.json.mock.calls[0][0].error).toBe(
    'There are no unallocated funds left to distribute.'
  );
});
