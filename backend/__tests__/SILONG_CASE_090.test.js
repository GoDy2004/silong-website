// CASE-090  Administrator Posts an Announcement
// Module: Admin Portal                 Function: Manage Announcements
//
// Administrator posts an announcement addressed to players.
// Expected: the announcement appears in the notification list of every
// player account.

const db = require('../config/database');
const notifService = require('../services/notification.service');
const { createAnnouncement } = require('../controllers/notification.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));
jest.mock('../services/notification.service', () => ({ broadcast: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
  notifService.broadcast.mockReset();
});

test('CASE-090: a published announcement is sent out to the players', async () => {
  db.query.mockResolvedValueOnce([{ insertId: 12 }]);

  const res = mockRes();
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
    res
  );

  expect(res.status).toHaveBeenCalledWith(201);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'Announcement created', announcement_id: 12 })
  );

  const insert = db.query.mock.calls[0];
  expect(insert[0]).toContain('INSERT INTO announcements');
  expect(insert[1][0]).toBe('New saplings funded');
  expect(insert[1][5]).toBe(1);   // recorded against the administrator

  // and it goes out to the players, carrying the announcement it came from
  expect(notifService.broadcast).toHaveBeenCalledWith(
    12,
    'New saplings funded',
    'Twenty more saplings are available to sponsor this week.'
  );
});

test('CASE-090 (b): a draft is stored but not sent', async () => {
  db.query.mockResolvedValueOnce([{ insertId: 13 }]);

  const res = mockRes();
  await createAnnouncement(
    {
      body: {
        title: 'Maintenance window',
        content: 'Still being decided.',
        status: 'draft',
        send_to_players: true,
      },
      user: { id: 1 },
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(201);
  expect(notifService.broadcast).not.toHaveBeenCalled();
});

test('CASE-090 (c): a published announcement not addressed to players is not sent either', async () => {
  db.query.mockResolvedValueOnce([{ insertId: 14 }]);

  const res = mockRes();
  await createAnnouncement(
    {
      body: {
        title: 'Partner note',
        content: 'For the website only.',
        status: 'published',
        send_to_players: false,
      },
      user: { id: 1 },
    },
    res
  );

  expect(notifService.broadcast).not.toHaveBeenCalled();
});
