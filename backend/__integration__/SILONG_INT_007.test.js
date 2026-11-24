// INT-007  Game Mechanics  →  Revenue Monitoring
// Process: Player completes a rewarded advertisement
//
// Expected: the view is recorded and its advertising revenue is added to
// the recorded total for the platform.
//
// THE SEAM. The game decides an impression was valid; the revenue module
// decides what it is worth. They meet at recordAdRevenue, which is called
// with the id of the log row the game just wrote. The revenue service is
// NOT mocked here -- mocking it would remove the very join this case is
// about -- so the amount below is the one the live service computed from
// the rate in revenue_settings.

const db = require('../config/database');
const { watchAd } = require('../controllers/game.controller');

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

test('INT-007: a valid impression is logged and its revenue recorded against that log', async () => {
  const justPlayed = new Date();
  const lastAdLongAgo = new Date(Date.now() - 60 * 60 * 1000);

  db.query
    // --- the eligibility check ---
    .mockResolvedValueOnce([[{ last_action_at: justPlayed }]])
    .mockResolvedValueOnce([[{ c: 0 }]])              // none this hour
    .mockResolvedValueOnce([[{ c: 2 }]])              // two today
    .mockResolvedValueOnce([[{ watched_at: lastAdLongAgo }]])
    // --- the reward is granted ---
    .mockResolvedValueOnce([{}])                      // INSERT INTO ad_watches
    .mockResolvedValueOnce([{ insertId: 91 }])        // INSERT advertisement_logs
    // --- the revenue service reads the rates for itself ---
    .mockResolvedValueOnce([[{ setting_key: 'ad_ecpm_php', setting_value: '35.00' }]])
    .mockResolvedValueOnce([{}])                      // INSERT revenue_records
    .mockResolvedValueOnce([[{ c: 3 }]])              // lifetime ads watched
    // --- the reply reads the eligibility again ---
    .mockResolvedValueOnce([[{ last_action_at: justPlayed }]])
    .mockResolvedValueOnce([[{ c: 1 }]])
    .mockResolvedValueOnce([[{ c: 3 }]])
    .mockResolvedValueOnce([[{ watched_at: new Date() }]]);

  const res = mockRes();
  await watchAd({ gamePlayer: { player_id: 7 }, ip: '10.0.0.9' }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.message).toBe('Ad reward granted');

  const calls = db.query.mock.calls;

  // ---------- MODULE A wrote the impression ----------
  const watch = calls.find((c) => c[0].includes('INSERT INTO ad_watches'));
  expect(watch[1]).toEqual([7]);

  const log = calls.find((c) =>
    c[0].includes('INSERT INTO advertisement_logs') && c[0].includes('0, 0'));
  expect(log[1]).toEqual([7, '10.0.0.9']);   // logged as a clean impression

  // ---------- THE HAND-OFF ----------
  const revenue = calls.find((c) => c[0].includes('INSERT INTO revenue_records'));
  expect(revenue).toBeDefined();

  // booked against the advertisement stream, not as a coin purchase
  expect(revenue[0]).toContain("'advertisement'");

  // the amount is eCPM / 1000: PHP 35.00 across a thousand impressions is
  // 3.5 centavos for this one
  expect(revenue[1][0]).toBe('0.0350');
  expect(body.revenue_earned).toBe(0.035);

  // and it points back at the very log row module A created, so an
  // impression and its revenue can always be matched up afterwards
  expect(revenue[1][2]).toBe(log ? 91 : null);
});

test('INT-007 (b): a thousand impressions come to the eCPM figure exactly', () => {
  // the arithmetic the service applies, stated plainly for the record
  const ecpm = 35.0;
  const perAd = ecpm / 1000;
  expect(perAd).toBeCloseTo(0.035, 6);
  expect(perAd * 1000).toBeCloseTo(ecpm, 6);
});
