// CASE-091  Announcement Reaches a Player Already Playing
// Module: Admin Portal                 Function: Manage Announcements
//
// An announcement is posted while a player has the game running.
// Expected: an entry is raised against every player account, including
// the one currently playing, which is what the running game picks up and
// shows on the phone.
//
// This covers the server half. The alert that appears on the phone is
// raised by the game from this same entry, and is covered by the Godot
// test for this case.

const db = require('../config/database');
const notifService = require('../services/notification.service');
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

test('CASE-091: the broadcast raises one entry for every player account', async () => {
  db.query
    .mockResolvedValueOnce([[{ player_id: 3 }, { player_id: 7 }, { player_id: 12 }]])
    .mockResolvedValueOnce([{}]);

  await notifService.broadcast(12, 'New saplings funded', 'Twenty more are available.');

  const insert = db.query.mock.calls[1];
  expect(insert[0]).toContain('INSERT INTO notifications');

  const rows = insert[1][0];
  expect(rows).toHaveLength(3);
  expect(rows.map((r) => r[0])).toEqual([3, 7, 12]);
  // every row carries the announcement it came from
  expect(rows[0][1]).toBe('announcement');
  expect(rows[0][4]).toBe(12);
});

test('CASE-091 (b): the player who is mid-game reads it on their next check', async () => {
  db.query
    .mockResolvedValueOnce([[{
      notification_id: 88,
      type: 'announcement',
      title: 'New saplings funded',
      is_read: 0,
    }]])
    .mockResolvedValueOnce([[{ unread_count: 1 }]]);

  const res = mockRes();
  await getPlayerNotifications({ gamePlayer: { player_id: 7 }, query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.notifications[0].title).toBe('New saplings funded');
  expect(body.unread_count).toBe(1);
});

test('CASE-091 (c): with no players registered nothing is written', async () => {
  db.query.mockResolvedValueOnce([[]]);

  await notifService.broadcast(12, 'Nobody to tell', 'No players yet.');

  expect(db.query).toHaveBeenCalledTimes(1);
});
