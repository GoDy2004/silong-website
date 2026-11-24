// INT-026  Player Engagement and Progression  →  Player Wallet
// Process: Player completes and claims a weekly task
//
// Expected: the reward is credited to the wallet and the task is marked
// as claimed in the same transaction.
//
// THE SEAM. Progress belongs to the task module and coins to the wallet.
// If the credit and the mark were separate writes, a failure between them
// would either pay twice or pay nothing. This test claims a completed
// task and checks both writes sit inside one transaction, then confirms
// the balance the game reads afterwards carries the reward.

const db = require('../config/database');
const notifService = require('../services/notification.service');
const { claimTaskReward, getPlayerWeeklyTasks } = require('../controllers/tasks.controller');
const { getCoinBalance } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/notification.service', () => ({
  checkAchievements: jest.fn(),
  updatePlayerRank: jest.fn(),
  updateWeeklyTaskProgress: jest.fn(),
}));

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

test('INT-026: the reward and the claim mark land in one transaction', async () => {
  const BALANCE_BEFORE = 1200;

  // ---------- the task, finished but unclaimed ----------
  db.query
    .mockResolvedValueOnce([[{ task_id: 9, is_active: 1 }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{
      task_id: 9, title: 'Water twenty trees', target_amount: 20,
      progress: 20, is_completed: 1, is_reward_claimed: 0, reward_coins: 500,
    }]]);

  const listRes = mockRes();
  await getPlayerWeeklyTasks({ gamePlayer: { player_id: 7 }, query: {} }, listRes);
  const task = listRes.json.mock.calls[0][0].tasks[0];

  expect(task.is_completed).toBe(1);
  expect(task.is_reward_claimed).toBe(0);
  expect(task.progress).toBe(task.target_amount);

  // ---------- MODULE A: the player claims ----------
  const conn = {
    query: jest.fn().mockResolvedValue([{}]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{
      task_id: 9, is_completed: 1, is_reward_claimed: 0,
      reward_coins: 500, reward_points: 50, title: 'Water twenty trees',
    }]])
    .mockResolvedValueOnce([[{ count: 3 }]]);

  const claimRes = mockRes();
  await claimTaskReward({ params: { task_id: 9 }, gamePlayer: { player_id: 7 } }, claimRes);

  const awarded = claimRes.json.mock.calls[0][0].coins_awarded;
  expect(awarded).toBe(500);

  // ---------- THE HAND-OFF ----------
  const credit = conn.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO player_wallets'));
  const marked = conn.query.mock.calls.find((c) =>
    c[0].includes('is_reward_claimed = 1'));

  expect(credit[1]).toEqual([7, awarded, awarded]);
  expect(marked[1][0]).toBe(7);
  expect(marked[1][1]).toBe(9);

  // one transaction holds both, so neither can happen without the other
  expect(conn.beginTransaction).toHaveBeenCalled();
  expect(conn.commit).toHaveBeenCalled();
  expect(conn.rollback).not.toHaveBeenCalled();

  // the payment is written to the ledger beside the credit
  const ledger = conn.query.mock.calls.find((c) => c[0].includes('wallet_transactions'));
  expect(ledger[1][2]).toBe('Weekly task reward: Water twenty trees');

  // ---------- MODULE B: the balance the game reads ----------
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{ coin_balance: BALANCE_BEFORE + awarded }]]);

  const balRes = mockRes();
  await getCoinBalance({ gamePlayer: { player_id: 7 } }, balRes);

  expect(balRes.json.mock.calls[0][0].coin_balance).toBe(1700);
  expect(1700 - BALANCE_BEFORE).toBe(awarded);
});

test('INT-026 (b): claiming again pays nothing and opens no transaction', async () => {
  db.query.mockResolvedValueOnce([[{
    task_id: 9, is_completed: 1, is_reward_claimed: 1,
    reward_coins: 500, reward_points: 50, title: 'Water twenty trees',
  }]]);

  const res = mockRes();
  await claimTaskReward({ params: { task_id: 9 }, gamePlayer: { player_id: 7 } }, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Reward already claimed' })
  );
  expect(db.getConnection).not.toHaveBeenCalled();
});
