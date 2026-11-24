// CASE-060  Tapping Claim Twice in Quick Succession
// Module: Player Engagement and Progression   Function: View Achievements
//
// Player taps claim twice in quick succession on the same achievement.
// Expected: only one payment is made, because the claim is settled in a
// single transaction that refuses a repeat.

const db = require('../config/database');
const { claimAchievementReward } = require('../controllers/achievements.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function connReturning(row) {
  return {
    query: jest.fn().mockResolvedValue([[row]]),
    beginTransaction: jest.fn(),
    commit: jest.fn(),
    rollback: jest.fn(),
    release: jest.fn(),
  };
}

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('CASE-060: the first tap pays and the second is refused', async () => {
  // --- first tap: the row is unclaimed ---
  const first = connReturning({ reward_claimed: 0, title: 'First Sapling', reward_coins: 500 });
  db.getConnection.mockResolvedValueOnce(first);
  db.query.mockResolvedValueOnce([[{ coin_balance: 1700 }]]);

  const res1 = mockRes();
  await claimAchievementReward({ params: { id: '4' }, gamePlayer: { player_id: 7 } }, res1);

  expect(res1.json.mock.calls[0][0].coins_awarded).toBe(500);
  const paid = first.query.mock.calls.filter((c) => c[0].includes('INSERT INTO player_wallets'));
  expect(paid).toHaveLength(1);

  // --- second tap: the row the first transaction left behind ---
  const second = connReturning({ reward_claimed: 1, title: 'First Sapling', reward_coins: 500 });
  db.getConnection.mockResolvedValueOnce(second);

  const res2 = mockRes();
  await claimAchievementReward({ params: { id: '4' }, gamePlayer: { player_id: 7 } }, res2);

  expect(res2.status).toHaveBeenCalledWith(409);
  expect(res2.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Reward already claimed.' })
  );

  // nothing was paid the second time, and the transaction was rolled back
  const paidAgain = second.query.mock.calls.filter((c) =>
    c[0].includes('INSERT INTO player_wallets')
  );
  expect(paidAgain).toHaveLength(0);
  expect(second.rollback).toHaveBeenCalled();
  expect(second.commit).not.toHaveBeenCalled();
});

test('CASE-060 (b): the check and the write happen inside one locked transaction', async () => {
  const conn = connReturning({ reward_claimed: 0, title: 'First Sapling', reward_coins: 500 });
  db.getConnection.mockResolvedValue(conn);
  db.query.mockResolvedValueOnce([[{ coin_balance: 1700 }]]);

  const res = mockRes();
  await claimAchievementReward({ params: { id: '4' }, gamePlayer: { player_id: 7 } }, res);

  // the order matters: begin, then read FOR UPDATE, then write, then commit
  expect(conn.beginTransaction).toHaveBeenCalled();
  expect(conn.query.mock.calls[0][0]).toContain('FOR UPDATE');
  expect(conn.query.mock.calls[1][0]).toContain('reward_claimed = 1');
  expect(conn.commit).toHaveBeenCalled();
});

test('CASE-060 (c): a claim with no achievement named is refused outright', async () => {
  const conn = connReturning({});
  db.getConnection.mockResolvedValue(conn);

  const res = mockRes();
  await claimAchievementReward({ params: { id: 'abc' }, gamePlayer: { player_id: 7 } }, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(conn.beginTransaction).not.toHaveBeenCalled();
});
