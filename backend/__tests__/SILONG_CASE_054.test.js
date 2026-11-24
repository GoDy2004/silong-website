// CASE-054  Weekly Task Progress Rises
// Module: Player Engagement and Progression   Function: View and Claim Weekly Tasks
//
// Player performs the action counted by a weekly task.
// Expected: progress against that task rises, and the task is marked
// complete once its target is reached.

const db = require('../config/database');
const notifService = require('../services/notification.service');

jest.mock('../config/database', () => ({ query: jest.fn() }));

beforeEach(() => {
  db.query.mockReset();
  // Anything the service asks for beyond what a test spells out comes back
  // empty, so the run stays quiet and the assertions stay the point.
  db.query.mockResolvedValue([[]]);
});

test('CASE-054: progress rises and is capped at the target', async () => {
  db.query
    .mockResolvedValueOnce([[{ task_id: 9, title: 'Water twenty trees', target_amount: 20 }]])
    .mockResolvedValueOnce([{}])                                   // the upsert
    .mockResolvedValueOnce([[{ progress: 6, is_completed: 0 }]]);  // read back

  await notifService.updateWeeklyTaskProgress(7, 'water_tree', 1);

  const upsert = db.query.mock.calls[1];
  expect(upsert[0]).toContain('INSERT INTO player_weekly_tasks');

  // progress never climbs past the target, however many times it is called
  expect(upsert[0]).toContain('LEAST(progress + ?, ?)');
  expect(upsert[1][0]).toBe(7);     // the player
  expect(upsert[1][1]).toBe(9);     // the task
  expect(upsert[1][5]).toBe(20);    // the ceiling

  // not yet at the target, so the task is left open
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('SET is_completed = 1'))).toBe(false);
});

test('CASE-054 (b): reaching the target marks the task complete and tells the player', async () => {
  db.query
    .mockResolvedValueOnce([[{ task_id: 9, title: 'Water twenty trees', target_amount: 20 }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ progress: 20, is_completed: 0 }]])  // target reached
    .mockResolvedValueOnce([{}])                                   // mark complete
    .mockResolvedValueOnce([{}])                                   // the notification
    .mockResolvedValueOnce([[{ count: 3 }]])                       // tasks completed so far
    .mockResolvedValueOnce([[]])                                   // no achievement matches
    .mockResolvedValueOnce([{}])                                   // INSERT IGNORE player_ranks
    .mockResolvedValueOnce([[]]);                                  // no rank row yet

  await notifService.updateWeeklyTaskProgress(7, 'water_tree', 1);

  const complete = db.query.mock.calls.find((c) => c[0].includes('SET is_completed = 1'));
  expect(complete).toBeDefined();
  expect(complete[1]).toEqual([7, 9, expect.any(String)]);

  const notice = db.query.mock.calls.find((c) => c[0].includes('INSERT INTO notifications'));
  expect(notice[1][1]).toBe('weekly_task_completed');
  expect(notice[1][2]).toBe('Task Complete: Water twenty trees');
});

test('CASE-054 (c): a task already complete is not completed a second time', async () => {
  db.query
    .mockResolvedValueOnce([[{ task_id: 9, title: 'Water twenty trees', target_amount: 20 }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ progress: 20, is_completed: 1 }]]);

  await notifService.updateWeeklyTaskProgress(7, 'water_tree', 1);

  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('SET is_completed = 1'))).toBe(false);
  expect(statements.some((s) => s.includes('INSERT INTO notifications'))).toBe(false);
});
