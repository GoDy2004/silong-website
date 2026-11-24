// CASE-077  Administrator Rejects a Coin Purchase
// Module: Revenue and Coin Purchase    Function: Verify and Approve Coin Purchase
//
// Administrator rejects a request whose reference number cannot be matched
// to any payment.
// Expected: no coins are credited and no revenue is recorded. The reason
// is kept on the request, where the player's purchase history shows it.
//
// NOTE ON THE MANUSCRIPT: as with CASE-076, the written expected result
// says the player is notified. No notification is raised; the reason
// travels in admin_notes and is read back by getPurchaseStatus.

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

test('CASE-077: rejection credits nothing and records no revenue', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([{}]),
    beginTransaction: jest.fn(),
    commit: jest.fn(),
    rollback: jest.fn(),
    release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query.mockResolvedValueOnce([[{
    purchase_id: 32,
    player_id: 7,
    package_id: 2,
    amount_paid: 50,
    gcash_reference_number: 'NOT-IN-THE-RECORD',
    status: 'pending',
  }]]);

  const req = {
    params: { id: 32 },
    body: { action: 'rejected', admin_notes: 'No payment found under this reference' },
    user: { id: 1 },
    ip: '127.0.0.1',
  };
  const res = mockRes();

  await verifyPayment(req, res);

  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'Payment rejected successfully' })
  );

  const statements = conn.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('player_wallets'))).toBe(false);
  expect(statements.some((s) => s.includes('wallet_transactions'))).toBe(false);
  expect(statements.some((s) => s.includes('revenue_records'))).toBe(false);

  // the reason is kept on the request for the player to read
  const update = conn.query.mock.calls.find((c) => c[0].includes('UPDATE coin_purchase_requests'));
  expect(update[1]).toEqual([
    'rejected', 'No payment found under this reference', 1, 32,
  ]);

  expect(audit.log).toHaveBeenCalledWith(
    'PAYMENT_REJECTED', 1, { purchaseId: 32 }, '127.0.0.1'
  );
});

test('CASE-077 (b): an action that is neither approval nor rejection is refused', async () => {
  const res = mockRes();
  await verifyPayment(
    { params: { id: 32 }, body: { action: 'maybe' }, user: { id: 1 }, ip: '::1' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Action must be approved or rejected' })
  );
});
