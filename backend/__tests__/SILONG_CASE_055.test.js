// CASE-055  Claiming a Completed Weekly Task
// Module: Player Engagement and Progression   Function: View and Claim Weekly Tasks
//
// Player claims the reward for a task that is complete.
// Expected: the coin reward is credited to the wallet and the task is
// marked as claimed.

const db = require('../config/database');
const { claimTaskReward } = require('../controllers/tasks.controller');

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

test('CASE-055: the reward is credited and the task is marked claimed', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([{}]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query
    .mockResolvedValueOnce([[{
      task_id: 9,
      is_completed: 1,
      is_reward_claimed: 0,
      reward_coins: 500,
      reward_points: 50,
      title: 'Water twenty trees',
    }]])
    .mockResolvedValueOnce([[{ count: 3 }]]);   // tasks completed, for achievements

  const res = mockRes();
  await claimTaskReward(
    { params: { task_id: 9 }, gamePlayer: { player_id: 7 } },
    res
  );

  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({
      message: 'Reward claimed!',
      coins_awarded: 500,
      points_awarded: 50,
    })
  );

  // the coins reached the wallet
  const credit = conn.query.mock.calls.find((c) => c[0].includes('INSERT INTO player_wallets'));
  expect(credit[1]).toEqual([7, 500, 500]);

  // the task is marked claimed inside the same transaction
  const claimed = conn.query.mock.calls.find((c) => c[0].includes('is_reward_claimed = 1'));
  expect(claimed[1][0]).toBe(7);
  expect(claimed[1][1]).toBe(9);

  // and the payment is written to the ledger beside it
  const ledger = conn.query.mock.calls.find((c) => c[0].includes('wallet_transactions'));
  expect(ledger[1][2]).toBe('Weekly task reward: Water twenty trees');

  expect(conn.commit).toHaveBeenCalled();
  expect(conn.rollback).not.toHaveBeenCalled();
});

test('CASE-055 (b): a task worth no coins still marks itself claimed', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([{}]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query
    .mockResolvedValueOnce([[{
      task_id: 11, is_completed: 1, is_reward_claimed: 0,
      reward_coins: 0, reward_points: 0, title: 'Say hello',
    }]])
    .mockResolvedValueOnce([[{ count: 4 }]]);

  const res = mockRes();
  await claimTaskReward({ params: { task_id: 11 }, gamePlayer: { player_id: 7 } }, res);

  const statements = conn.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('is_reward_claimed = 1'))).toBe(true);
  expect(statements.some((s) => s.includes('INSERT INTO player_wallets'))).toBe(false);
});
