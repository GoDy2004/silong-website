// CASE-094  Advertisement Monitor
// Module: Admin Portal                 Function: Monitor Advertisement Activity
//
// Administrator opens the advertisement monitor after views and refused
// attempts have accumulated.
// Expected: the views counted and the attempts refused by the limits are
// shown, per player and over time.
//
// NOTE ON THE MANUSCRIPT: the written expected result also says "the
// revenue attributed to them". The advertisement monitor does not report
// revenue -- adminGetAdStats returns counts only. Advertisement revenue is
// reported on the dashboard and the revenue screen, as the
// 'advertisement' source in revenue_records. The second test below shows
// where it is. Either the wording points at the revenue screen, or the
// figure has to be added to this endpoint.

const db = require('../config/database');
const { adminGetAdStats, adminGetViolations } = require('../controllers/advertisement.controller');
const { getDashboardStats } = require('../controllers/admin.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/audit.service', () => ({ log: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('CASE-094: views counted and attempts refused are both reported', async () => {
  db.query
    .mockResolvedValueOnce([[{ count: 412 }]])   // views in all
    .mockResolvedValueOnce([[{ count: 37 }]])    // views today
    .mockResolvedValueOnce([[{ count: 18 }]])    // refused in all
    .mockResolvedValueOnce([[{ count: 2 }]])     // refused today
    .mockResolvedValueOnce([[                    // per player
      { player_id: 7, username: 'Maya', total_ads: 61, ads_today: 5, cooldown_violations: 3, rate_violations: 1 },
    ]])
    .mockResolvedValueOnce([[{ hour: 19, count: 12 }]])
    .mockResolvedValueOnce([[{ date: '2026-11-20', count: 37, violations: 2 }]]);

  const res = mockRes();
  await adminGetAdStats({}, res);

  const body = res.json.mock.calls[0][0];
  expect(body.summary).toEqual({
    total_ads: 412,
    ads_today: 37,
    total_violations: 18,
    violations_today: 2,
  });
  expect(body.per_player[0].username).toBe('Maya');
  expect(body.per_player[0].cooldown_violations).toBe(3);
  expect(body.daily[0].violations).toBe(2);

  // a refusal is either a cooldown breach or a rate-limit breach
  expect(db.query.mock.calls[2][0]).toContain('cooldown_violation = 1 OR rate_limit_violation = 1');
});

test('CASE-094 (b): the revenue those views earned is reported on the revenue side', async () => {
  db.query
    .mockResolvedValueOnce([[{ count: 48 }]])
    .mockResolvedValueOnce([[{ count: 3 }]])
    .mockResolvedValueOnce([[{ total: 4820.5 }]])
    .mockResolvedValueOnce([[{ total: 1200 }]])     // advertisement revenue
    .mockResolvedValueOnce([[{ total: 3620.5 }]])
    .mockResolvedValueOnce([[{ total: 96 }]])
    .mockResolvedValueOnce([[{ total: 140 }]])
    .mockResolvedValueOnce([[{ count: 5 }]])
    .mockResolvedValueOnce([[{ count: 2 }]])
    .mockResolvedValueOnce([[{ count: 7 }]]);

  const res = mockRes();
  await getDashboardStats({}, res);

  expect(res.json.mock.calls[0][0].adRevenue).toBe(1200);
  expect(db.query.mock.calls[3][0]).toContain('source = "advertisement"');
});

test('CASE-094 (c): the refused attempts can be listed one by one with the player named', async () => {
  db.query
    .mockResolvedValueOnce([[
      { log_id: 90, player_id: 7, username: 'Maya', cooldown_violation: 1, rate_limit_violation: 0, watched_at: '2026-11-20 19:14:02' },
    ]])
    .mockResolvedValueOnce([[{ total: 18 }]]);

  const res = mockRes();
  await adminGetViolations({ query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.violations[0].username).toBe('Maya');
  expect(body.total).toBe(18);
});
