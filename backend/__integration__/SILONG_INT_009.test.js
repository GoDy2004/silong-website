// INT-009  Revenue and Coin Purchase  →  Admin Portal
// Process: Player submits a GCash purchase request
//
// Expected: the request appears in the administrator's queue of pending
// purchases with the amount and reference number as submitted.
//
// THE SEAM. The game writes the request; the portal reads the queue.
// Nothing passes between them but the row, so this test takes the values
// the game actually inserted and feeds those same values back as the row
// the portal reads. If the game wrote a different reference number from
// the one the player typed, the administrator would be checking GCash
// against the wrong number.

const db = require('../config/database');
const { submitPurchase } = require('../controllers/game.controller');
const { getPayments } = require('../controllers/admin.controller');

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

test('INT-009: the request the game writes is the request the portal queues', async () => {
  const REFERENCE = '1234567890123';

  // ---------- MODULE A: the game submits ----------
  db.query
    .mockResolvedValueOnce([[{ package_id: 2, coin_amount: 5000, is_active: 1 }]])
    .mockResolvedValueOnce([[]])                   // the reference is unused
    .mockResolvedValueOnce([{ insertId: 31 }]);

  const submitRes = mockRes();
  await submitPurchase(
    {
      gamePlayer: { player_id: 7 },
      body: { package_id: 2, amount_paid: 50, gcash_reference_number: REFERENCE },
    },
    submitRes
  );

  expect(submitRes.status).toHaveBeenCalledWith(201);

  // ---------- THE HAND-OFF ----------
  const insert = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO coin_purchase_requests'));
  const [playerId, packageId, amountPaid, reference] = insert[1];

  expect(reference).toBe(REFERENCE);     // exactly as the player typed it
  expect(amountPaid).toBe(50);
  expect(playerId).toBe(7);

  // ---------- MODULE B: the administrator's queue ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{
      purchase_id: 31,
      player_id: playerId,
      package_id: packageId,
      amount_paid: amountPaid,
      gcash_reference_number: reference,
      status: 'pending',
      package_name: 'Starter Pack',
      coin_amount: 5000,
      player_name: 'Fan_01',
      game_user_id: 'Fan_01',
    }]])
    .mockResolvedValueOnce([[{ total: 1 }]]);

  const queueRes = mockRes();
  await getPayments({ query: { status: 'pending' } }, queueRes);

  const queue = queueRes.json.mock.calls[0][0];
  const row = queue.payments[0];

  // the administrator sees the figures the player submitted, and the
  // player they belong to
  expect(row.gcash_reference_number).toBe(REFERENCE);
  expect(row.amount_paid).toBe(50);
  expect(row.player_name).toBe('Fan_01');
  expect(row.status).toBe('pending');
  expect(queue.total).toBe(1);

  // the queue was filtered to pending work, so a settled request does not
  // sit there waiting to be approved twice
  expect(db.query.mock.calls[0][0]).toContain('WHERE r.status = ?');
  expect(db.query.mock.calls[0][1][0]).toBe('pending');
});
