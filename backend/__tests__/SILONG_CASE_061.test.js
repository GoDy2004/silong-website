// CASE-061  Leaderboard Ordered by Saplings Sponsored
// Module: Player Engagement and Progression   Function: View Leaderboard Ranking
//
// Several players have sponsored different numbers of saplings.
// Expected: the leaderboard orders players by the number of saplings
// sponsored rather than by time played or coins held.

const db = require('../config/database');
const { getLeaderboard } = require('../controllers/leaderboard.controller');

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

test('CASE-061: places follow the sponsored count, not coins held', async () => {
  // the rows come back in the order the database sorted them
  db.query.mockResolvedValueOnce([[
    { player_id: 3, username: 'Fan_01', saplings_sponsored: 9, coins_contributed: 108000 },
    { player_id: 7, username: 'Maya', saplings_sponsored: 5, coins_contributed: 60000 },
    { player_id: 2, username: 'Dex', saplings_sponsored: 2, coins_contributed: 24000 },
  ]]);

  const res = mockRes();
  await getLeaderboard({ query: {} }, res);

  const board = res.json.mock.calls[0][0].leaderboard;
  expect(board.map((r) => r.username)).toEqual(['Fan_01', 'Maya', 'Dex']);
  expect(board.map((r) => r.rank_position)).toEqual([1, 2, 3]);

  // the sort is on saplings first, with coins only breaking a tie
  const sql = db.query.mock.calls[0][0];
  expect(sql).toContain('ORDER BY saplings_sponsored DESC, coins_contributed DESC');
});

test('CASE-061 (b): a player who has sponsored nothing is left off entirely', async () => {
  db.query.mockResolvedValueOnce([[]]);

  const res = mockRes();
  await getLeaderboard({ query: {} }, res);

  expect(res.json.mock.calls[0][0].leaderboard).toEqual([]);
  expect(db.query.mock.calls[0][0]).toContain('HAVING saplings_sponsored > 0');
});

test('CASE-061 (c): the rank each player has reached travels with their row', async () => {
  db.query.mockResolvedValueOnce([[
    { player_id: 3, username: 'Fan_01', saplings_sponsored: 9, coins_contributed: 108000, rank_name: 'Guardian', rank_level: 3 },
  ]]);

  const res = mockRes();
  await getLeaderboard({ query: {} }, res);

  const row = res.json.mock.calls[0][0].leaderboard[0];
  expect(row.rank_name).toBe('Guardian');
  expect(row.rank_level).toBe(3);
});
