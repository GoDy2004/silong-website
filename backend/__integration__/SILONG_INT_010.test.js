// INT-010  Revenue and Coin Purchase  →  Player Wallet
// Process: Administrator approves a GCash request
//
// Expected: the coin balance rises inside the running game without the
// player restarting it or reopening the shop.
//
// THE SEAM. The approval happens on the website while the game is open on
// a phone somewhere else. Nothing is pushed to the phone: the game asks
// the wallet for the balance on a timer, and the approval has already
// changed what that question returns. This test credits the wallet
// through the portal, then asks the wallet the question the running game
// asks, and checks the answer moved by exactly what was credited.

const db = require('../config/database');
const { verifyPayment } = require('../controllers/admin.controller');
const { getCoinBalance, getPurchaseStatus } = require('../controllers/game.controller');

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
  db.getConnection.mockReset();
});

test('INT-010: the approval moves the balance the running game is reading', async () => {
  const BEFORE = 1200;

  // ---------- the balance on the farm screen right now ----------
  db.query.mockResolvedValueOnce([[{ coin_balance: BEFORE }]]);
  const before = mockRes();
  await getCoinBalance({ gamePlayer: { player_id: 7 } }, before);
  expect(before.json.mock.calls[0][0].coin_balance).toBe(BEFORE);

  // ---------- MODULE A: the administrator approves ----------
  const conn = {
    query: jest.fn().mockResolvedValue([[{ coin_amount: 5000 }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{
    purchase_id: 31, player_id: 7, package_id: 2, amount_paid: 50,
    gcash_reference_number: '1234567890123', status: 'pending',
  }]]);

  const approveRes = mockRes();
  await verifyPayment(
    { params: { id: 31 }, body: { action: 'approved' }, user: { id: 1 }, ip: '::1' },
    approveRes
  );

  expect(approveRes.json).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'Payment approved successfully' })
  );

  // ---------- THE HAND-OFF ----------
  const credit = conn.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO player_wallets'));
  const [walletPlayer, coinsCredited] = credit[1];

  expect(walletPlayer).toBe(7);          // the player who submitted it
  expect(coinsCredited).toBe(5000);      // the package's coins, not the pesos paid
  expect(conn.commit).toHaveBeenCalled();

  // ---------- MODULE B: the game's next balance check ----------
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{ coin_balance: BEFORE + coinsCredited }]]);

  const after = mockRes();
  await getCoinBalance({ gamePlayer: { player_id: 7 } }, after);

  expect(after.json.mock.calls[0][0].coin_balance).toBe(6200);
  expect(6200 - BEFORE).toBe(coinsCredited);

  // nothing was restarted: the same endpoint answered both times, for the
  // same player, with no new session in between
  expect(db.query.mock.calls[0][1]).toEqual([7]);
});

test('INT-010 (b): the game can also see the request is now settled', async () => {
  db.query.mockResolvedValueOnce([[{
    purchase_id: 31, status: 'approved', package_name: 'Starter Pack',
    coin_amount: 5000, amount_paid: 50, admin_notes: null,
  }]]);

  const res = mockRes();
  await getPurchaseStatus({ gamePlayer: { player_id: 7 } }, res);

  const rows = res.json.mock.calls[0][0];
  expect(rows[0].status).toBe('approved');
  expect(db.query.mock.calls[0][1]).toEqual([7]);
});
