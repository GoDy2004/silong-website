// CASE-056  Claiming the Same Weekly Task Twice
// Module: Player Engagement and Progression   Function: View and Claim Weekly Tasks
//
// Player claims the reward for the same completed task a second time.
// Expected: the second claim is refused and no further coins are
// credited.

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

test('CASE-056: a task already claimed is refused and nothing is credited', async () => {
  db.query.mockResolvedValueOnce([[{
    task_id: 9,
    is_completed: 1,
    is_reward_claimed: 1,     // the first claim already went through
    reward_coins: 500,
    reward_points: 50,
    title: 'Water twenty trees',
  }]]);

  const res = mockRes();
  await claimTaskReward({ params: { task_id: 9 }, gamePlayer: { player_id: 7 } }, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Reward already claimed' })
  );

  // no transaction was opened, so the wallet was never touched
  expect(db.getConnection).not.toHaveBeenCalled();
});

test('CASE-056 (b): a task belonging to another player or week is not found', async () => {
  db.query.mockResolvedValueOnce([[undefined]]);

  const res = mockRes();
  await claimTaskReward({ params: { task_id: 9 }, gamePlayer: { player_id: 44 } }, res);

  expect(res.status).toHaveBeenCalledWith(404);
  expect(db.getConnection).not.toHaveBeenCalled();

  // the lookup is pinned to this player and this week
  const lookup = db.query.mock.calls[0];
  expect(lookup[0]).toContain('pwt.player_id = ? AND pwt.task_id = ? AND pwt.week_start = ?');
  expect(lookup[1][0]).toBe(44);
});
