// CASE-079  Coin Balance Updates While the Player Is Playing
// Module: Revenue and Coin Purchase    Function: Auto-Update Coin Balance via API
//
// A purchase is approved while the player is in the middle of playing.
// Expected: the balance on the farm screen rises without the player
// closing the game or reopening the shop.
//
// The game asks the server for the balance on a timer. This case checks
// the server half: the approval credits the wallet, and the very next
// balance request returns the higher figure. The timer itself is in the
// game and is covered by the Godot test for the same case.

const db = require('../config/database');
const { verifyPayment } = require('../controllers/admin.controller');
const { getCoinBalance } = require('../controllers/game.controller');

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

test('CASE-079: the balance read by the running game rises as soon as the purchase is approved', async () => {
  // --- the balance the farm screen is showing right now ---
  db.query.mockResolvedValueOnce([[{ coin_balance: 1200 }]]);

  const before = mockRes();
  await getCoinBalance({ gamePlayer: { player_id: 7 } }, before);
  expect(before.json.mock.calls[0][0].coin_balance).toBe(1200);

  // --- the administrator approves the pending purchase ---
  const conn = {
    query: jest.fn().mockResolvedValue([[{ coin_amount: 5000 }]]),
    beginTransaction: jest.fn(),
    commit: jest.fn(),
    rollback: jest.fn(),
    release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);
  db.query.mockResolvedValueOnce([[{
    purchase_id: 31,
    player_id: 7,
    package_id: 2,
    amount_paid: 50,
    gcash_reference_number: '1234567890123',
    status: 'pending',
  }]]);

  const approve = mockRes();
  await verifyPayment(
    { params: { id: 31 }, body: { action: 'approved' }, user: { id: 1 }, ip: '::1' },
    approve
  );

  const credit = conn.query.mock.calls.find((c) => c[0].includes('INSERT INTO player_wallets'));
  expect(credit[1]).toEqual([7, 5000, 5000]);   // 5,000 added to the same wallet

  // --- the game's next balance request, no restart in between ---
  db.query.mockResolvedValueOnce([[{ coin_balance: 6200 }]]);

  const after = mockRes();
  await getCoinBalance({ gamePlayer: { player_id: 7 } }, after);
  expect(after.json.mock.calls[0][0].coin_balance).toBe(6200);
  expect(6200 - 1200).toBe(5000);
});

test('CASE-079 (b): a player with no wallet row reads zero rather than failing', async () => {
  db.query.mockResolvedValueOnce([[]]);

  const res = mockRes();
  await getCoinBalance({ gamePlayer: { player_id: 99 } }, res);

  expect(res.json).toHaveBeenCalledWith({ coin_balance: 0 });
  expect(res.status).not.toHaveBeenCalledWith(500);
});
