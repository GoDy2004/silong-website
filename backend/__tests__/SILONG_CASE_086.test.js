// CASE-086  Administrator Allocates Funds Within the Balance
// Module: Admin Portal                 Function: Record Revenue and Fund Allocation
//
// Administrator allocates to an active organisation an amount within the
// funds available.
// Expected: the allocation is recorded, the amount available falls by
// that amount and an entry is written to the audit log.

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

test('CASE-086: the allocation is recorded, the balance falls and the action is audited', async () => {
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3, ngo_name: 'Green Earth Foundation', status: 'active' }]])
    // the balance before: 4,820.50 revenue, 10% operating, 1,500 already out
    .mockResolvedValueOnce([[{ revenue: 4820.5, allocated: 1500, operating_percent: 10 }]])
    .mockResolvedValueOnce([{}])    // INSERT INTO fund_allocations
    // the balance after, with this 800 now included
    .mockResolvedValueOnce([[{ revenue: 4820.5, allocated: 2300, operating_percent: 10 }]]);

  const res = mockRes();
  await createAllocation(
    {
      body: { ngo_id: 3, amount: 800, description: 'November planting run' },
      user: { id: 1 },
      ip: '127.0.0.1',
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(201);

  const body = res.json.mock.calls[0][0];
  expect(body.message).toBe('Fund allocated');
  expect(body.remaining_php).toBe(2038.45);   // 2,838.45 less the 800

  // recorded against the organisation and the administrator
  const insert = db.query.mock.calls.find((c) => c[0].includes('INSERT INTO fund_allocations'));
  expect(insert[1][0]).toBe(3);
  expect(insert[1][1]).toBe(800);
  expect(insert[1][2]).toBe('November planting run');
  expect(insert[1][4]).toBe(1);

  expect(audit.log).toHaveBeenCalledWith(
    'FUNDS_ALLOCATED',
    1,
    {
      ngo_id: 3,
      ngo_name: 'Green Earth Foundation',
      amount: 800,
      remaining_after: 2038.45,
    },
    '127.0.0.1'
  );
});

test('CASE-086 (b): an allocation with no organisation chosen is refused', async () => {
  const res = mockRes();
  await createAllocation({ body: { amount: 800 }, user: { id: 1 }, ip: '::1' }, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'An NGO must be selected' })
  );
  expect(db.query).not.toHaveBeenCalled();
});

test('CASE-086 (c): an organisation that does not exist is reported as not found', async () => {
  db.query.mockResolvedValueOnce([[undefined]]);

  const res = mockRes();
  await createAllocation(
    { body: { ngo_id: 99, amount: 800 }, user: { id: 1 }, ip: '::1' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(404);
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('INSERT INTO fund_allocations'))).toBe(false);
});
