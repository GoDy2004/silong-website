// CASE-067  Marking Every Notification as Read
// Module: Player Engagement and Progression   Function: Receive Notifications and Tree Reminders
//
// Player chooses to mark every notification as read.
// Expected (as written in the manuscript): the unread count falls to zero
// and the notices remain readable in the list.
//
// ============================================================
// THIS IS NOT WHAT THE CODE DOES. "Mark all read" DELETES every
// notification for that player:
//
//     DELETE FROM notifications WHERE player_id = ?
//
// The comment above it in notification.controller.js says this is
// deliberate -- "Marking them read and keeping them would leave a bell
// the player can never empty." Whether or not that is the right choice,
// the notices do NOT remain readable, so the expected result as written
// is wrong.
//
// Suggested rewording:
//   "The list is cleared and the unread count falls to zero."
//
// The tests below assert the clearing behaviour the code actually has.
// ============================================================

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

test('CASE-067: choosing "all" clears this player\'s notifications and reports how many', async () => {
  db.query.mockResolvedValueOnce([{ affectedRows: 3 }]);

  const res = mockRes();
  await markNotificationRead(
    { params: { id: 'all' }, gamePlayer: { player_id: 7 } },
    res
  );

  expect(res.json).toHaveBeenCalledWith({
    message: 'All notifications cleared',
    cleared: 3,
  });

  const statement = db.query.mock.calls[0];
  expect(statement[0]).toContain('DELETE FROM notifications WHERE player_id = ?');
  expect(statement[1]).toEqual([7]);
});

test('CASE-067 (b): the unread count is zero afterwards, and the list is empty with it', async () => {
  db.query.mockResolvedValueOnce([{ affectedRows: 3 }]);
  await markNotificationRead({ params: { id: 'all' }, gamePlayer: { player_id: 7 } }, mockRes());

  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[]])                      // nothing left to list
    .mockResolvedValueOnce([[{ unread_count: 0 }]]);

  const res = mockRes();
  await getPlayerNotifications({ gamePlayer: { player_id: 7 }, query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.unread_count).toBe(0);
  expect(body.notifications).toEqual([]);   // cleared, not merely read
});

test('CASE-067 (c): only this player\'s notices are cleared', async () => {
  db.query.mockResolvedValueOnce([{ affectedRows: 0 }]);

  const res = mockRes();
  await markNotificationRead(
    { params: { id: 'all' }, gamePlayer: { player_id: 44 } },
    res
  );

  expect(db.query.mock.calls[0][1]).toEqual([44]);
  expect(res.json.mock.calls[0][0].cleared).toBe(0);
});
