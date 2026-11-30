// CASE-075  Duplicate GCash Reference Number Refused
// Module: Revenue and Coin Purchase    Function: Submit GCash Coin Purchase Request
//
// Player submits a reference number that has already been used by an
// earlier request.
// Expected: the request is refused, so one payment cannot be claimed
// twice.

const db = require('../config/database');
const { submitPurchase } = require('../controllers/game.controller');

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

test('CASE-075: a reference number already on file is refused and nothing is recorded', async () => {
  db.query
    .mockResolvedValueOnce([[{ package_id: 2, coin_amount: 5000, is_active: 1 }]])
    .mockResolvedValueOnce([[{ receipt_id: 12, player_id: 9, ocr_reference: '1234567890123', purchase_id: null }]])  // uploaded receipt
    .mockResolvedValueOnce([[{ purchase_id: 31 }]]);   // the reference is already used

  const req = {
    body: { package_id: 2, amount_paid: 50, gcash_reference_number: '1234567890123', receipt_id: 12 },
    gamePlayer: { player_id: 9 },
  };
  const res = mockRes();

  await submitPurchase(req, res);

  expect(res.status).toHaveBeenCalledWith(409);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Reference number already used' })
  );

  // no second request was created against that one payment
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('INSERT INTO coin_purchase_requests'))).toBe(false);
});

test('CASE-075 (b): the check is on the reference number itself, whoever submits it', async () => {
  db.query
    .mockResolvedValueOnce([[{ package_id: 2, coin_amount: 5000, is_active: 1 }]])
    .mockResolvedValueOnce([[{ receipt_id: 12, player_id: 44, ocr_reference: '1234567890123', purchase_id: null }]])  // uploaded receipt
    .mockResolvedValueOnce([[{ purchase_id: 31 }]]);

  const res = mockRes();
  await submitPurchase(
    {
      body: { package_id: 2, amount_paid: 50, gcash_reference_number: '1234567890123', receipt_id: 12 },
      gamePlayer: { player_id: 44 },   // a different player entirely
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(409);

  const lookup = db.query.mock.calls.find((c) => c[0].includes('gcash_reference_number'));
  expect(lookup[1]).toEqual(['1234567890123']);   // no player_id in the condition
});
