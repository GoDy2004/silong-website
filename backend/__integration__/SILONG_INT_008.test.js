// INT-008  Game Mechanics  →  Audit and Monitoring
// Process: Player exceeds an advertisement limit
//
// Expected: the refused attempt is recorded for monitoring while no
// revenue is credited, so the limits can be reviewed without rewarding
// the attempt.
//
// THE SEAM. The refusal belongs to the game module; the record of it
// belongs to monitoring. The two must not be confused: a refused attempt
// has to reach the administrator's report, and must not reach the revenue
// total. This test runs a refusal and checks both sides at once -- the
// row that was written, and the row that was not.

const db = require('../config/database');
const { watchAd } = require('../controllers/game.controller');
const { adminGetAdStats, adminGetViolations } =
  require('../controllers/advertisement.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/notification.service', () => ({
  checkAchievements: jest.fn(),
  updateWeeklyTaskProgress: jest.fn(),
  updatePlayerRank: jest.fn(),
  create: jest.fn(),
}));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('INT-008: a refused attempt is recorded for monitoring and earns nothing', async () => {
  // ---------- MODULE A: the limit refuses the attempt ----------
  db.query
    .mockResolvedValueOnce([[{ last_action_at: new Date() }]])
    .mockResolvedValueOnce([[{ c: 3 }]])     // the hourly limit is reached
    .mockResolvedValueOnce([[{ c: 3 }]])
    .mockResolvedValueOnce([[{ watched_at: new Date(Date.now() - 3600000) }]])
    .mockResolvedValueOnce([{ insertId: 92 }]);   // the refusal is logged

  const res = mockRes();
  await watchAd({ gamePlayer: { player_id: 7 }, ip: '10.0.0.9' }, res);

  expect(res.status).toHaveBeenCalledWith(403);

  const calls = db.query.mock.calls;

  // ---------- THE HAND-OFF: what WAS written ----------
  const logged = calls.find((c) => c[0].includes('INSERT INTO advertisement_logs'));
  expect(logged[1]).toEqual([7, 0, 1, '10.0.0.9']);   // rate limit, not cooldown

  // ---------- and what was NOT ----------
  const statements = calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('INSERT INTO revenue_records'))).toBe(false);
  expect(statements.some((s) => s.includes('INSERT INTO ad_watches'))).toBe(false);

  // ---------- MODULE B: the administrator's report ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ count: 412 }]])
    .mockResolvedValueOnce([[{ count: 37 }]])
    .mockResolvedValueOnce([[{ count: 19 }]])   // refusals, now including this one
    .mockResolvedValueOnce([[{ count: 3 }]])
    .mockResolvedValueOnce([[{
      player_id: 7, username: 'Fan_01', total_ads: 61, ads_today: 3,
      cooldown_violations: 2, rate_violations: 1,
    }]])
    .mockResolvedValueOnce([[{ hour: 19, count: 12 }]])
    .mockResolvedValueOnce([[{ date: '2026-11-24', count: 37, violations: 3 }]]);

  const statsRes = mockRes();
  await adminGetAdStats({}, statsRes);

  const stats = statsRes.json.mock.calls[0][0];
  expect(stats.summary.total_violations).toBe(19);
  expect(stats.per_player[0].rate_violations).toBe(1);

  // the refusal is counted as a breach of either guard
  expect(db.query.mock.calls[2][0])
    .toContain('cooldown_violation = 1 OR rate_limit_violation = 1');
});

test('INT-008 (b): the refusal is listed against the player who made it', async () => {
  db.query
    .mockResolvedValueOnce([[{
      log_id: 92, player_id: 7, username: 'Fan_01',
      cooldown_violation: 0, rate_limit_violation: 1,
      watched_at: '2026-11-24 19:14:02',
    }]])
    .mockResolvedValueOnce([[{ total: 19 }]]);

  const res = mockRes();
  await adminGetViolations({ query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.violations[0].username).toBe('Fan_01');
  expect(body.violations[0].rate_limit_violation).toBe(1);
  expect(body.total).toBe(19);
});
