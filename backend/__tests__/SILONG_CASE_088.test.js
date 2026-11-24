// CASE-088  Allocation of Zero or a Negative Amount Refused
// Module: Admin Portal                 Function: Record Revenue and Fund Allocation
//
// Administrator attempts to allocate an amount of zero or a negative
// amount.
// Expected: the allocation is refused and nothing is written to the
// records.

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

async function attempt(amount) {
  const res = mockRes();
  await createAllocation(
    { body: { ngo_id: 3, amount }, user: { id: 1 }, ip: '::1' },
    res
  );
  return res;
}

test('CASE-088: zero is refused and nothing is written', async () => {
  const res = await attempt(0);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Amount must be greater than zero' })
  );

  // the check comes before the organisation is even looked up
  expect(db.query).not.toHaveBeenCalled();
  expect(audit.log).not.toHaveBeenCalled();
});

test('CASE-088 (b): a negative amount is refused', async () => {
  const res = await attempt(-500);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(db.query).not.toHaveBeenCalled();
});

test('CASE-088 (c): text in the amount field is refused rather than treated as zero', async () => {
  const res = await attempt('five hundred');

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Amount must be greater than zero' })
  );
  expect(db.query).not.toHaveBeenCalled();
});
