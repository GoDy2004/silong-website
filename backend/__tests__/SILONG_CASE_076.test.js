// CASE-076  Administrator Approves a Coin Purchase
// Module: Revenue and Coin Purchase    Function: Verify and Approve Coin Purchase
//
// Administrator approves a pending request after matching its reference
// number against the GCash record.
// Expected: the coins are credited to the player's wallet and the amount
// paid is recorded as revenue.
//
// NOTE ON THE MANUSCRIPT: the written expected result for this case ends
// "and the player is notified". The code raises no notification here. The
// game learns of the approval from getPurchaseStatus on its next poll,
// which is what CASE-079 covers. The wording should be corrected to match.

const db = require('../config/database');
const audit = require('../services/audit.service');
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

test('CASE-076: approval credits the wallet and records the payment as revenue', async () => {
  const conn = {
    query: jest.fn(),
    beginTransaction: jest.fn(),
    commit: jest.fn(),
    rollback: jest.fn(),
    release: jest.fn(),
  };
  // the package lookup inside the transaction
  conn.query.mockResolvedValue([[{ coin_amount: 5000 }]]);
  db.getConnection.mockResolvedValue(conn);

  db.query.mockResolvedValueOnce([[{
    purchase_id: 31,
    player_id: 7,
    package_id: 2,
    amount_paid: 50,
    gcash_reference_number: '1234567890123',
    status: 'pending',
  }]]);

  const req = {
    params: { id: 31 },
    body: { action: 'approved', admin_notes: 'Matched in the GCash record' },
    user: { id: 1 },
    ip: '127.0.0.1',
  };
  const res = mockRes();

  await verifyPayment(req, res);

  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'Payment approved successfully' })
  );

  // the coins reached the player's wallet
  const wallet = conn.query.mock.calls.find((c) => c[0].includes('INSERT INTO player_wallets'));
  expect(wallet[1]).toEqual([7, 5000, 5000]);

  // the amount PAID -- not the coin amount -- became revenue
  const revenue = conn.query.mock.calls.find((c) => c[0].includes('INSERT INTO revenue_records'));
  expect(revenue[1][0]).toBe(50);
  expect(revenue[0]).toContain('"coin_purchase"');

  // the request itself is marked approved against the administrator
  const update = conn.query.mock.calls.find((c) => c[0].includes('UPDATE coin_purchase_requests'));
  expect(update[1]).toEqual(['approved', 'Matched in the GCash record', 1, 31]);

  expect(conn.commit).toHaveBeenCalled();
  expect(conn.rollback).not.toHaveBeenCalled();
  expect(audit.log).toHaveBeenCalledWith(
    'PAYMENT_APPROVED', 1, { purchaseId: 31 }, '127.0.0.1'
  );
});
