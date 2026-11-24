// CASE-066  Opening a Single Unread Notification
// Module: Player Engagement and Progression   Function: Receive Notifications and Tree Reminders
//
// Player opens a single unread notification.
// Expected: that notice is marked as read and the unread count falls by
// one.

const db = require('../config/database');
const {
  markNotificationRead,
  getPlayerNotifications,
} = require('../controllers/notification.controller');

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

test('CASE-066: the notice is marked read, and only that one', async () => {
  db.query.mockResolvedValueOnce([{}]);

  const res = mockRes();
  await markNotificationRead(
    { params: { id: '90' }, gamePlayer: { player_id: 7 } },
    res
  );

  expect(res.json).toHaveBeenCalledWith({ message: 'Marked as read' });

  const update = db.query.mock.calls[0];
  expect(update[0]).toContain('SET is_read = 1');
  expect(update[0]).toContain('notification_id = ? AND player_id = ?');

  // pinned to this player, so one account cannot mark another's notices
  expect(update[1]).toEqual(['90', 7]);
});

test('CASE-066 (b): the unread count falls by one afterwards', async () => {
  // before: two unread
  db.query
    .mockResolvedValueOnce([[
      { notification_id: 91, is_read: 0 },
      { notification_id: 90, is_read: 0 },
    ]])
    .mockResolvedValueOnce([[{ unread_count: 2 }]]);

  const before = mockRes();
  await getPlayerNotifications({ gamePlayer: { player_id: 7 }, query: {} }, before);
  expect(before.json.mock.calls[0][0].unread_count).toBe(2);

  // one is opened
  db.query.mockReset();
  db.query.mockResolvedValueOnce([{}]);
  await markNotificationRead({ params: { id: '90' }, gamePlayer: { player_id: 7 } }, mockRes());

  // after: one unread, and the notice is still in the list
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[
      { notification_id: 91, is_read: 0 },
      { notification_id: 90, is_read: 1 },
    ]])
    .mockResolvedValueOnce([[{ unread_count: 1 }]]);

  const after = mockRes();
  await getPlayerNotifications({ gamePlayer: { player_id: 7 }, query: {} }, after);

  const body = after.json.mock.calls[0][0];
  expect(body.unread_count).toBe(1);
  expect(body.notifications).toHaveLength(2);   // read, not removed
});
