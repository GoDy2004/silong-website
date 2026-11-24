// INT-021  Admin Portal  →  Player Notifications
// Process: Administrator posts an announcement to players
//
// Expected: the announcement reaches the notification list of every
// player account.
//
// THE SEAM. One announcement is written once; a notification row is
// raised for each player. The join is the announcement id carried on
// every row, which is what lets a player's notice be traced back to the
// announcement that caused it. This test posts to three accounts and
// checks all three rows point at the one announcement.
//
// The alert that appears on a phone is raised by the game from the row
// this creates, and is covered by the game-side test for this case.

const db = require('../config/database');
const notifService = require('../services/notification.service');
const { createAnnouncement, getPlayerNotifications } =
  require('../controllers/notification.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('INT-021: the announcement raises one notice per player, all pointing back at it', async () => {
  // ---------- MODULE A: the administrator posts ----------
  db.query
    .mockResolvedValueOnce([{ insertId: 12 }])                             // announcement
    .mockResolvedValueOnce([[{ player_id: 3 }, { player_id: 7 }, { player_id: 12 }]])
    .mockResolvedValueOnce([{}]);                                          // notifications

  const postRes = mockRes();
  await createAnnouncement(
    {
      body: {
        title: 'New saplings funded',
        content: 'Twenty more saplings are available to sponsor this week.',
        type: 'general',
        status: 'published',
        send_to_players: true,
      },
      user: { id: 1 },
    },
    postRes
  );

  expect(postRes.status).toHaveBeenCalledWith(201);
  const announcementId = postRes.json.mock.calls[0][0].announcement_id;

  // ---------- THE HAND-OFF ----------
  const notices = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO notifications'));
  const rows = notices[1][0];

  // one row per registered player -- nobody is left out, nobody is told twice
  expect(rows).toHaveLength(3);
  expect(rows.map((r) => r[0])).toEqual([3, 7, 12]);

  // every row names the announcement it came from
  rows.forEach((r) => {
    expect(r[1]).toBe('announcement');
    expect(r[2]).toBe('New saplings funded');
    expect(r[4]).toBe(announcementId);
  });

  // ---------- MODULE B: one player opens their list ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{
      notification_id: 88,
      type: 'announcement',
      title: 'New saplings funded',
      message: 'Twenty more saplings are available to sponsor this week.',
      reference_id: announcementId,
      is_read: 0,
    }]])
    .mockResolvedValueOnce([[{ unread_count: 1 }]]);

  const listRes = mockRes();
  await getPlayerNotifications({ gamePlayer: { player_id: 7 }, query: {} }, listRes);

  const body = listRes.json.mock.calls[0][0];
  expect(body.notifications[0].title).toBe('New saplings funded');
  expect(body.notifications[0].reference_id).toBe(announcementId);
  expect(body.unread_count).toBe(1);

  // and the list is that player's own
  expect(db.query.mock.calls[0][1][0]).toBe(7);
});

test('INT-021 (b): a draft reaches nobody', async () => {
  db.query.mockResolvedValueOnce([{ insertId: 13 }]);

  const res = mockRes();
  await createAnnouncement(
    { body: { title: 'Maintenance window', content: 'Still being decided.',
              status: 'draft', send_to_players: true },
      user: { id: 1 } },
    res
  );

  expect(res.status).toHaveBeenCalledWith(201);

  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('INSERT INTO notifications'))).toBe(false);
  expect(statements.some((s) => s.includes('FROM game_players'))).toBe(false);
});
