// CASE-078  Second Approval of the Same Purchase Refused
// Module: Revenue and Coin Purchase    Function: Verify and Approve Coin Purchase
//
// Administrator approves the same pending request a second time.
// Expected: the second approval is refused, so one payment can never
// credit coins twice.

const db = require('../config/database');
const { verifyPayment } = require('../controllers/admin.controller');

jest.mock('../config/database', () => ({
  query: jest.fn(),
  getConnection: jest.fn(),
}));
jest.mock('../services/audit.service', () => ({ log: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('CASE-078: a request already approved cannot be approved again', async () => {
  // the same purchase, now carrying the status left by the first approval
  db.query.mockResolvedValueOnce([[{
    purchase_id: 31,
    player_id: 7,
    package_id: 2,
    amount_paid: 50,
    status: 'approved',
  }]]);

  const res = mockRes();
  await verifyPayment(
    {
      params: { id: 31 },
      body: { action: 'approved' },
      user: { id: 1 },
      ip: '127.0.0.1',
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Purchase already processed' })
  );

  // no transaction was opened, so no second credit could occur
  expect(db.getConnection).not.toHaveBeenCalled();
});

test('CASE-078 (b): a rejected request cannot then be approved', async () => {
  db.query.mockResolvedValueOnce([[{
    purchase_id: 32,
    player_id: 7,
    package_id: 2,
    amount_paid: 50,
    status: 'rejected',
  }]]);

  const res = mockRes();
  await verifyPayment(
    { params: { id: 32 }, body: { action: 'approved' }, user: { id: 1 }, ip: '::1' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(db.getConnection).not.toHaveBeenCalled();
});

test('CASE-078 (c): a purchase that does not exist is reported as not found', async () => {
  db.query.mockResolvedValueOnce([[]]);

  const res = mockRes();
  await verifyPayment(
    { params: { id: 999 }, body: { action: 'approved' }, user: { id: 1 }, ip: '::1' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(404);
  expect(db.getConnection).not.toHaveBeenCalled();
});
