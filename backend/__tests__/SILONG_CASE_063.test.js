// CASE-063  Player Outside the Listed Places
// Module: Player Engagement and Progression   Function: View Leaderboard Ranking
//
// Player who is outside the listed places asks for their own position.
// Expected: their rank and sponsored count are returned even though they
// do not appear in the list itself.

const db = require('../config/database');
const { getPlayerLeaderboardPosition } = require('../controllers/leaderboard.controller');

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

test('CASE-063: a player far down the board still gets their own place and count', async () => {
  db.query
    .mockResolvedValueOnce([[{ position: 87 }]])      // 86 players are ahead
    .mockResolvedValueOnce([[{ saplings_sponsored: 1, coins_contributed: 12000 }]]);

  const res = mockRes();
  await getPlayerLeaderboardPosition({ gamePlayer: { player_id: 7 } }, res);

  expect(res.json).toHaveBeenCalledWith({
    global_position: 87,
    saplings_sponsored: 1,
    coins_contributed: 12000,
  });

  // the place is worked out by counting those ahead, so it does not
  // depend on the player being inside the listed fifty
  expect(db.query.mock.calls[0][0]).toContain('COUNT(*) + 1 as position');
  expect(db.query.mock.calls[0][1]).toEqual([7]);
});

test('CASE-063 (b): the player at the top is first', async () => {
  db.query
    .mockResolvedValueOnce([[{ position: 1 }]])
    .mockResolvedValueOnce([[{ saplings_sponsored: 9, coins_contributed: 108000 }]]);

  const res = mockRes();
  await getPlayerLeaderboardPosition({ gamePlayer: { player_id: 3 } }, res);

  expect(res.json.mock.calls[0][0].global_position).toBe(1);
});

test('CASE-063 (c): a player who has sponsored nothing still gets an answer', async () => {
  db.query
    .mockResolvedValueOnce([[{ position: 120 }]])
    .mockResolvedValueOnce([[{ saplings_sponsored: 0, coins_contributed: 0 }]]);

  const res = mockRes();
  await getPlayerLeaderboardPosition({ gamePlayer: { player_id: 99 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.saplings_sponsored).toBe(0);
  expect(body.global_position).toBe(120);
  expect(res.status).not.toHaveBeenCalledWith(500);
});
