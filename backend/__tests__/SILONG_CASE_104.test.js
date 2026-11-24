// CASE-104  Public Player Leaderboard
// Module: Public Transparency Portal   Function: View Player Leaderboard
//
// A visitor opens the public leaderboard.
// Expected: the leading players are listed by the number of saplings they
// have sponsored.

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

test('CASE-104: players are listed by saplings sponsored, numbered from first place', async () => {
  db.query.mockResolvedValueOnce([[
    { player_id: 3, username: 'Fan_01', saplings_sponsored: 9, coins_contributed: 108000, rank_name: 'Guardian' },
    { player_id: 7, username: 'Maya', saplings_sponsored: 5, coins_contributed: 60000, rank_name: 'Planter' },
    { player_id: 2, username: 'Dex', saplings_sponsored: 2, coins_contributed: 24000, rank_name: 'Seedling' },
  ]]);

  const res = mockRes();
  await getLeaderboard({ query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.leaderboard.map((r) => r.rank_position)).toEqual([1, 2, 3]);
  expect(body.leaderboard[0].username).toBe('Fan_01');
  expect(body.leaderboard[0].saplings_sponsored).toBe(9);

  const sql = db.query.mock.calls[0][0];

  // ordered by saplings sponsored -- not by coins held or time played
  expect(sql).toContain('ORDER BY saplings_sponsored DESC');

  // and a player who has sponsored nothing is not on the board at all
  expect(sql).toContain('HAVING saplings_sponsored > 0');
});

test('CASE-104 (b): the counts are returned as numbers, not database strings', async () => {
  db.query.mockResolvedValueOnce([[
    { player_id: 3, username: 'Fan_01', saplings_sponsored: '9', coins_contributed: '108000' },
  ]]);

  const res = mockRes();
  await getLeaderboard({ query: {} }, res);

  const row = res.json.mock.calls[0][0].leaderboard[0];
  expect(row.saplings_sponsored).toBe(9);
  expect(row.coins_contributed).toBe(108000);
});
