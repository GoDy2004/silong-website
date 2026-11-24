// CASE-062  All-Time, Weekly and Monthly Views
// Module: Player Engagement and Progression   Function: View Leaderboard Ranking
//
// Player switches the leaderboard between the all-time, weekly and
// monthly views.
// Expected: each view counts only the sponsorships made within its own
// period.

const db = require('../config/database');
const { getLeaderboard } = require('../controllers/leaderboard.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

async function boardFor(type) {
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[
    { player_id: 3, username: 'Fan_01', saplings_sponsored: 2, coins_contributed: 24000 },
  ]]);

  const res = mockRes();
  await getLeaderboard({ query: type ? { type } : {} }, res);
  return { body: res.json.mock.calls[0][0], sql: db.query.mock.calls[0][0] };
}

test('CASE-062: the all-time view counts every sponsorship, with no date condition', async () => {
  const { body, sql } = await boardFor('global');

  expect(body.type).toBe('global');
  expect(sql).not.toContain('DATE_FORMAT(NOW()');
  expect(sql).not.toContain('WEEKDAY(NOW())');
});

test('CASE-062 (b): the monthly view counts from the first day of this month', async () => {
  const { body, sql } = await boardFor('monthly');

  expect(body.type).toBe('monthly');
  expect(sql).toContain("s.created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')");
});

test('CASE-062 (c): the weekly view counts from the start of this week', async () => {
  const { body, sql } = await boardFor('weekly');

  expect(body.type).toBe('weekly');
  expect(sql).toContain('DATE_SUB(NOW(), INTERVAL WEEKDAY(NOW()) DAY)');
});

test('CASE-062 (d): the period narrows the join, so a player stays listed with a smaller count', async () => {
  const weekly = await boardFor('weekly');

  // the condition sits on the LEFT JOIN to sponsorships, not on the
  // players table, so the board is still every player -- each one counted
  // over the chosen period only
  expect(weekly.sql).toContain('LEFT JOIN sponsorships s ON gp.player_id = s.player_id');
  expect(weekly.body.leaderboard[0].saplings_sponsored).toBe(2);
});
