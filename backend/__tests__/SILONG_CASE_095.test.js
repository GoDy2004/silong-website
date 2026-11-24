// CASE-095  Administrator Creates a Weekly Task
// Module: Admin Portal                 Function: Manage Weekly Tasks
//
// Administrator creates a weekly task with its target and reward.
// Expected: the task appears for players in the current week and its
// progress begins to be counted.

const db = require('../config/database');
const {
  adminCreateTask,
  getPlayerWeeklyTasks,
} = require('../controllers/tasks.controller');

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
});

test('CASE-095: the task is created with its target and reward, against the administrator', async () => {
  db.query.mockResolvedValueOnce([{ insertId: 9 }]);

  const res = mockRes();
  await adminCreateTask(
    {
      body: {
        title: 'Water twenty trees',
        description: 'Water any twenty trees this week',
        task_type: 'water_tree',
        target_amount: 20,
        reward_coins: 500,
        reward_points: 50,
      },
      user: { id: 1 },
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(201);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'Task created', task_id: 9 })
  );

  const insert = db.query.mock.calls[0];
  expect(insert[0]).toContain('INSERT INTO weekly_tasks');
  expect(insert[1]).toEqual([
    'Water twenty trees', 'Water any twenty trees this week',
    'water_tree', 20, 500, 50, 1,
  ]);
});

test('CASE-095 (b): a reward left blank defaults to nothing rather than to undefined', async () => {
  db.query.mockResolvedValueOnce([{ insertId: 10 }]);

  const res = mockRes();
  await adminCreateTask(
    {
      body: { title: 'Plant five trees', task_type: 'plant_tree', target_amount: 5 },
      user: { id: 1 },
    },
    res
  );

  const insert = db.query.mock.calls[0];
  expect(insert[1][4]).toBe(0);   // reward_coins
  expect(insert[1][5]).toBe(0);   // reward_points
});

test('CASE-095 (c): the task then appears for a player, at zero progress for this week', async () => {
  db.query
    .mockResolvedValueOnce([[{ task_id: 9, title: 'Water twenty trees', is_active: 1 }]])
    .mockResolvedValueOnce([{}])   // the player's row for this week is created
    .mockResolvedValueOnce([[{
      task_id: 9,
      title: 'Water twenty trees',
      target_amount: 20,
      reward_coins: 500,
      progress: 0,
      is_completed: 0,
      is_reward_claimed: 0,
    }]]);

  const res = mockRes();
  await getPlayerWeeklyTasks({ gamePlayer: { player_id: 7 }, query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.tasks[0].task_id).toBe(9);
  expect(body.tasks[0].progress).toBe(0);
  expect(body.week_start).toMatch(/^\d{4}-\d{2}-\d{2}$/);

  // the row that will carry the progress is created for this week
  expect(db.query.mock.calls[1][0]).toContain('INSERT IGNORE INTO player_weekly_tasks');
  expect(db.query.mock.calls[1][1][0]).toBe(7);
});
