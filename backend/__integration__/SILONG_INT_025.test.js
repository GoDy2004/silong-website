// INT-025  Player Engagement and Progression  →  Wallet and Notifications
// Process: Player meets an achievement condition
//
// Expected: the reward is credited on claim and the player is notified,
// with the claim recorded so it cannot be made twice.
//
// ============================================================
// THIS TEST RECORDS A DEFECT. The expected result above is the
// intended behaviour and it is what the claim path implements --
// claimAchievementReward's own comment says the reward is granted
// "HERE, not when the achievement unlocks".
//
// It is not what the system does. checkAchievements credits the
// coins at UNLOCK as well (services/notification.service.js, the
// `if (ach.reward_coins > 0)` branch), so an achievement worth 500
// coins pays 1,000: once when it unlocks and again when the player
// taps claim. The second test below demonstrates the double
// payment.
//
// Remove the credit from checkAchievements and this case passes as
// written. Until then the expected result overstates what happens.
// ============================================================

const db = require('../config/database');
const notifService = require('../services/notification.service');
const { claimAchievementReward } = require('../controllers/achievements.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
  db.query.mockResolvedValue([[]]);
  db.getConnection.mockReset();
});

test('INT-025: the unlock raises a notice, and the claim credits and records itself', async () => {
  // ---------- MODULE A: the condition is met ----------
  db.query
    .mockResolvedValueOnce([[{
      achievement_id: 4, title: 'First Sapling',
      description: 'Sponsor your first real sapling',
      condition_type: 'sponsor_saplings', condition_value: 1,
      reward_coins: 500, reward_points: 0,
    }]])
    .mockResolvedValueOnce([{}])      // INSERT IGNORE player_achievements
    .mockResolvedValueOnce([{}])      // the credit at unlock -- see the note
    .mockResolvedValueOnce([{}])      // its ledger entry
    .mockResolvedValueOnce([{}])      // the notification
    .mockResolvedValueOnce([{}])      // INSERT IGNORE player_ranks
    .mockResolvedValueOnce([[]])      // no rank row yet
    .mockResolvedValueOnce([[{ n: 1 }]])
    .mockResolvedValueOnce([[]]);

  await notifService.checkAchievements(7, 'sponsor_saplings', 1);

  // ---------- THE HAND-OFF (1): the player is told ----------
  const notice = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO notifications'));

  expect(notice[1][0]).toBe(7);
  expect(notice[1][1]).toBe('achievement_unlocked');
  expect(notice[1][2]).toBe('Achievement Unlocked: First Sapling');
  expect(notice[1][4]).toBe(4);      // pointing back at the achievement

  // and the achievement is recorded as held
  const held = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT IGNORE INTO player_achievements'));
  expect(held[1]).toEqual([7, 4]);

  // ---------- MODULE B: the player claims ----------
  const conn = {
    query: jest.fn().mockResolvedValue([[{
      reward_claimed: 0, title: 'First Sapling', reward_coins: 500,
    }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{ coin_balance: 1700 }]]);

  const claimRes = mockRes();
  await claimAchievementReward(
    { params: { id: '4' }, gamePlayer: { player_id: 7 } },
    claimRes
  );

  const body = claimRes.json.mock.calls[0][0];
  expect(body.coins_awarded).toBe(500);

  // the coins reach the wallet
  const credit = conn.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO player_wallets'));
  expect(credit[1]).toEqual([7, 500, 500]);

  // and the claim is recorded in the SAME transaction, which is what
  // stops it being made twice
  const marked = conn.query.mock.calls.find((c) => c[0].includes('reward_claimed = 1'));
  expect(marked[1]).toEqual([7, 4]);
  expect(conn.query.mock.calls[0][0]).toContain('FOR UPDATE');
  expect(conn.commit).toHaveBeenCalled();
});

test('INT-025 (b): THE DEFECT — the same 500 coins are paid at unlock and again on claim', async () => {
  // ---------- the unlock ----------
  db.query
    .mockResolvedValueOnce([[{
      achievement_id: 4, title: 'First Sapling', description: '',
      condition_type: 'sponsor_saplings', condition_value: 1,
      reward_coins: 500, reward_points: 0,
    }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[]])
    .mockResolvedValueOnce([[{ n: 1 }]])
    .mockResolvedValueOnce([[]]);

  await notifService.checkAchievements(7, 'sponsor_saplings', 1);

  const creditAtUnlock = db.query.mock.calls.find((c) =>
    c[0].includes('UPDATE player_wallets SET coin_balance = coin_balance + ?'));

  // nobody has tapped anything yet, and 500 coins have already been paid
  expect(creditAtUnlock).toBeDefined();
  expect(creditAtUnlock[1]).toEqual([500, 7]);

  // ---------- the claim ----------
  const conn = {
    query: jest.fn().mockResolvedValue([[{
      reward_claimed: 0, title: 'First Sapling', reward_coins: 500,
    }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{ coin_balance: 2200 }]]);

  await claimAchievementReward(
    { params: { id: '4' }, gamePlayer: { player_id: 7 } },
    mockRes()
  );

  const creditOnClaim = conn.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO player_wallets'));

  // the same reward, a second time
  expect(creditOnClaim[1][1]).toBe(500);
  expect(creditAtUnlock[1][0] + creditOnClaim[1][1]).toBe(1000);
});
