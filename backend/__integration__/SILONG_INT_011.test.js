// INT-011  Revenue and Coin Purchase  →  Revenue Monitoring
// Process: Administrator approves a GCash request
//
// Expected: the amount is added to the revenue total and raises the
// number of saplings the platform is able to fund.
//
// THE SEAM, and the one that matters most in this project. Approving a
// payment records money received; the funding gate decides how many real
// saplings that money can pay for. If the two ever came apart, SILONG
// would promise trees it could not buy. This test takes the amount the
// approval actually booked as revenue and feeds that figure into the
// funding calculation, then checks the number of funded saplings moved by
// the right amount.

const db = require('../config/database');
const { verifyPayment } = require('../controllers/admin.controller');
const { getConversionRate } = require('../controllers/conversion.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/audit.service', () => ({ log: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

// What the funding gate reads. The controller derives everything from
// these raw figures, so the test supplies the raw figures and lets the
// system do its own arithmetic.
function fundingRow(revenue, sponsored) {
  return [[{
    revenue, allocated: 0, sponsored,
    operating_percent: 10, sapling_cost: 25,
  }]];
}

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('INT-011: the approved amount becomes revenue and funds more saplings', async () => {
  const REVENUE_BEFORE = 1000;

  // ---------- how many saplings the platform could fund beforehand ----------
  db.query
    .mockResolvedValueOnce([[{ setting_id: 3, coins_per_sapling: 12000, is_active: 1 }]])
    .mockResolvedValueOnce(fundingRow(REVENUE_BEFORE, 0));

  const before = mockRes();
  await getConversionRate({}, before);
  const fundedBefore = before.json.mock.calls[0][0].saplings_funded;

  // PHP 1,000 less the 10% operating slice is 900, which buys 36 saplings
  // at PHP 25 each
  expect(fundedBefore).toBe(36);

  // ---------- MODULE A: the administrator approves a purchase ----------
  const conn = {
    query: jest.fn().mockResolvedValue([[{ coin_amount: 5000 }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{
    purchase_id: 31, player_id: 7, package_id: 2, amount_paid: 500,
    gcash_reference_number: '1234567890123', status: 'pending',
  }]]);

  await verifyPayment(
    { params: { id: 31 }, body: { action: 'approved' }, user: { id: 1 }, ip: '::1' },
    mockRes()
  );

  // ---------- THE HAND-OFF ----------
  const booked = conn.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO revenue_records'));

  // the money RECEIVED is booked, not the coins issued. Booking the coins
  // would invent revenue the project never took in.
  const amountBooked = booked[1][0];
  expect(amountBooked).toBe(500);
  expect(booked[0]).toContain('"coin_purchase"');

  const walletCredit = conn.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO player_wallets'));
  expect(walletCredit[1][1]).toBe(5000);        // coins to the player
  expect(amountBooked).not.toBe(5000);          // pesos to the revenue total

  // ---------- MODULE B: the funding gate, with that amount included ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ setting_id: 3, coins_per_sapling: 12000, is_active: 1 }]])
    .mockResolvedValueOnce(fundingRow(REVENUE_BEFORE + amountBooked, 0));

  const after = mockRes();
  await getConversionRate({}, after);
  const body = after.json.mock.calls[0][0];

  // PHP 1,500 less 10% is 1,350, which funds 54 saplings
  expect(body.saplings_funded).toBe(54);
  expect(body.saplings_funded - fundedBefore).toBe(18);

  // PHP 500 at PHP 25 a sapling is 20, less the 10% held back for hosting
  expect(Math.floor((amountBooked * 0.9) / 25)).toBe(18);

  // and with nothing sponsored yet, all of them are available to claim
  expect(body.saplings_available).toBe(54);
});
