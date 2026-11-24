// CASE-065  Opening the Notification List
// Module: Player Engagement and Progression   Function: Receive Notifications and Tree Reminders
//
// Player opens the notification list after several notices have been
// raised.
// Expected: the notices are listed newest first with the unread ones
// marked.

const db = require('../config/database');
const { getPlayerNotifications } = require('../controllers/notification.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('CASE-065: the list comes back newest first, with the unread ones counted', async () => {
  db.query
    .mockResolvedValueOnce([[
      { notification_id: 91, type: 'announcement', title: 'New saplings funded', is_read: 0, created_at: '2026-11-20 18:00:00' },
      { notification_id: 90, type: 'achievement_unlocked', title: 'Achievement Unlocked: First Sapling', is_read: 0, created_at: '2026-11-20 14:02:00' },
      { notification_id: 88, type: 'weekly_task_completed', title: 'Task Complete: Water twenty trees', is_read: 1, created_at: '2026-11-19 09:30:00' },
    ]])
    .mockResolvedValueOnce([[{ unread_count: 2 }]]);

  const res = mockRes();
  await getPlayerNotifications({ gamePlayer: { player_id: 7 }, query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.notifications.map((n) => n.notification_id)).toEqual([91, 90, 88]);
  expect(body.unread_count).toBe(2);
  expect(body.notifications.filter((n) => n.is_read === 0)).toHaveLength(2);

  // this player's own notices only, newest first
  expect(db.query.mock.calls[0][0]).toContain('WHERE player_id = ?');
  expect(db.query.mock.calls[0][0]).toContain('ORDER BY created_at DESC');
  expect(db.query.mock.calls[0][1][0]).toBe(7);
});

test('CASE-065 (b): the list can be narrowed to the unread ones', async () => {
  db.query
    .mockResolvedValueOnce([[{ notification_id: 91, is_read: 0 }]])
    .mockResolvedValueOnce([[{ unread_count: 1 }]]);

  const res = mockRes();
  await getPlayerNotifications(
    { gamePlayer: { player_id: 7 }, query: { unread_only: 'true' } },
    res
  );

  expect(db.query.mock.calls[0][0]).toContain('AND is_read = 0');
});

test('CASE-065 (c): an empty list reports a count of zero rather than failing', async () => {
  db.query
    .mockResolvedValueOnce([[]])
    .mockResolvedValueOnce([[{ unread_count: 0 }]]);

  const res = mockRes();
  await getPlayerNotifications({ gamePlayer: { player_id: 99 }, query: {} }, res);

  expect(res.json).toHaveBeenCalledWith({ notifications: [], unread_count: 0 });
});
