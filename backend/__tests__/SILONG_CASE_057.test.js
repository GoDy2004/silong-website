// CASE-057  Claiming a Task That Is Not Yet Complete
// Module: Player Engagement and Progression   Function: View and Claim Weekly Tasks
//
// Player attempts to claim the reward for a task that is not yet
// complete.
// Expected: the claim is refused.
//
// NOTE ON THE MANUSCRIPT: the written expected result adds "and the
// remaining progress is stated". The refusal carries the message
// 'Task not completed yet' and nothing else -- no progress figure. The
// panel does show how far along the task is, because
// getPlayerWeeklyTasks returns progress against target, which the second
// test below covers. Either the wording drops that clause, or the
// progress has to be added to the refusal.

const db = require('../config/database');
const { claimTaskReward, getPlayerWeeklyTasks } = require('../controllers/tasks.controller');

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

test('CASE-057: an unfinished task cannot be claimed', async () => {
  db.query.mockResolvedValueOnce([[{
    task_id: 9,
    is_completed: 0,
    is_reward_claimed: 0,
    progress: 12,
    reward_coins: 500,
    title: 'Water twenty trees',
  }]]);

  const res = mockRes();
  await claimTaskReward({ params: { task_id: 9 }, gamePlayer: { player_id: 7 } }, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Task not completed yet' })
  );

  expect(db.getConnection).not.toHaveBeenCalled();
});

test('CASE-057 (b): the panel itself shows how far the task has got', async () => {
  db.query
    .mockResolvedValueOnce([[{ task_id: 9, is_active: 1 }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{
      task_id: 9,
      title: 'Water twenty trees',
      target_amount: 20,
      progress: 12,
      is_completed: 0,
      is_reward_claimed: 0,
    }]]);

  const res = mockRes();
  await getPlayerWeeklyTasks({ gamePlayer: { player_id: 7 }, query: {} }, res);

  const task = res.json.mock.calls[0][0].tasks[0];
  expect(task.progress).toBe(12);
  expect(task.target_amount).toBe(20);
  expect(task.target_amount - task.progress).toBe(8);   // eight still to go
});
