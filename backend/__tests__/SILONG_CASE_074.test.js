// CASE-074  Submitting a GCash Coin Purchase Request
// Module: Revenue and Coin Purchase    Function: Submit GCash Coin Purchase Request
//
// Player selects a coin package, enters the amount paid and the GCash
// reference number.
// Expected: the request is recorded as pending and appears in the
// player's own purchase history.

const db = require('../config/database');
const {
  submitPurchase,
  getPurchaseStatus,
} = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('CASE-074: the request is recorded against the player and awaits verification', async () => {
  db.query
    .mockResolvedValueOnce([[{ package_id: 2, coin_amount: 5000, is_active: 1 }]])  // package
    .mockResolvedValueOnce([[{ receipt_id: 12, player_id: 7, ocr_reference: '1234567890123', purchase_id: null }]])  // uploaded receipt
    .mockResolvedValueOnce([[]]);                                                   // reference unused

  // The request and the receipt link are written in one transaction.
  const conn = {
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
    query: jest.fn(async (sql) => sql.includes('INSERT INTO coin_purchase_requests')
      ? [{ insertId: 31 }] : [{ affectedRows: 1 }]),
  };
  db.getConnection.mockResolvedValue(conn);

  const req = {
    body: { package_id: 2, amount_paid: 50, gcash_reference_number: '1234567890123', receipt_id: 12 },
    gamePlayer: { player_id: 7 },
  };
  const res = mockRes();

  await submitPurchase(req, res);

  expect(res.status).toHaveBeenCalledWith(201);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({
      message: 'Purchase request submitted. Awaiting admin verification.',
      purchase_id: 31,
    })
  );

  // recorded against this player, with the reference number as entered
  // ...pointing at the uploaded receipt; 0 = the player kept the OCR reference
  const insert = conn.query.mock.calls.find((c) => c[0].includes('INSERT INTO coin_purchase_requests'));
  expect(insert[1]).toEqual([7, 2, 50, '1234567890123', 12, 0]);
  expect(conn.commit).toHaveBeenCalled();
});

test('CASE-074 (b): the request then appears in that player\'s own purchase history', async () => {
  db.query.mockResolvedValueOnce([[{
    purchase_id: 31,
    status: 'pending',
    package_name: 'Starter Pack',
    coin_amount: 5000,
    amount_paid: 50,
    gcash_reference_number: '1234567890123',
  }]]);

  const res = mockRes();
  await getPurchaseStatus({ gamePlayer: { player_id: 7 } }, res);

  const rows = res.json.mock.calls[0][0];
  expect(rows[0].purchase_id).toBe(31);
  expect(rows[0].status).toBe('pending');

  // the history is read for this player only
  expect(db.query.mock.calls[0][1]).toEqual([7]);
});

test('CASE-074 (c): a request missing the reference number is refused', async () => {
  const res = mockRes();
  await submitPurchase(
    { body: { package_id: 2, amount_paid: 50 }, gamePlayer: { player_id: 7 } },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(db.query).not.toHaveBeenCalled();
});

test('CASE-074 (d): a request without an uploaded GCash receipt is refused', async () => {
  const res = mockRes();
  await submitPurchase(
    { body: { package_id: 2, amount_paid: 50, gcash_reference_number: '1234567890123' }, gamePlayer: { player_id: 7 } },
    res
  );
  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json.mock.calls[0][0].code).toBe('RECEIPT_REQUIRED');
  expect(db.query).not.toHaveBeenCalled();
});
