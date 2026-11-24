// CASE-043  Advertisement Refused at the Hourly Limit
// Module: Game Mechanics               Function: Watch Rewarded Advertisement
//
// Player requests an advertisement after reaching the number allowed
// within the hour.
// Expected: the request is refused, the refused attempt is recorded for
// the anti-cheat report, and no revenue is earned by it.

const db = require('../config/database');
const { checkAdEligibility, watchAd } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/notification.service', () => ({
  checkAchievements: jest.fn(),
  updateWeeklyTaskProgress: jest.fn(),
  updatePlayerRank: jest.fn(),
  create: jest.fn(),
}));
jest.mock('../services/revenue.service', () => ({ recordAdRevenue: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

// the four reads getAdEligibility makes, in order
function eligibilityReads({ lastActionAt, adsThisHour, adsToday, lastAdAt }) {
  db.query
    .mockResolvedValueOnce([[{ last_action_at: lastActionAt }]])
    .mockResolvedValueOnce([[{ c: adsThisHour }]])
    .mockResolvedValueOnce([[{ c: adsToday }]])
    .mockResolvedValueOnce([[lastAdAt ? { watched_at: lastAdAt } : undefined]]);
}

beforeEach(() => {
  db.query.mockReset();
  db.query.mockResolvedValue([[]]);
});

test('CASE-043: three advertisements in the hour is the limit, and the fourth is refused', async () => {
  eligibilityReads({
    lastActionAt: new Date(),
    adsThisHour: 3,     // the limit
    adsToday: 3,
    lastAdAt: new Date(Date.now() - 60 * 60 * 1000),
  });

  const res = mockRes();
  await checkAdEligibility({ gamePlayer: { player_id: 7 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.eligible).toBe(false);
  expect(body.reason).toBe('Hourly ad limit reached. Try again later.');
  expect(body.hourly_remaining).toBe(0);
  expect(body.max_per_hour).toBe(3);
});

test('CASE-043 (b): the refused attempt is logged as a rate-limit breach and earns nothing', async () => {
  eligibilityReads({
    lastActionAt: new Date(),
    adsThisHour: 3,
    adsToday: 3,
    lastAdAt: new Date(Date.now() - 60 * 60 * 1000),
  });
  db.query.mockResolvedValueOnce([{}]);   // the advertisement_logs entry

  const res = mockRes();
  await watchAd({ gamePlayer: { player_id: 7 }, ip: '10.0.0.9' }, res);

  expect(res.status).toHaveBeenCalledWith(403);

  const logged = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO advertisement_logs')
  );
  expect(logged[1]).toEqual([7, 0, 1, '10.0.0.9']);   // rate limit, not cooldown

  // no reward was recorded for a refused attempt
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('INSERT INTO ad_watches'))).toBe(false);
});

test('CASE-043 (c): two in the hour still leaves one', async () => {
  eligibilityReads({
    lastActionAt: new Date(),
    adsThisHour: 2,
    adsToday: 2,
    lastAdAt: new Date(Date.now() - 60 * 60 * 1000),
  });

  const res = mockRes();
  await checkAdEligibility({ gamePlayer: { player_id: 7 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.eligible).toBe(true);
  expect(body.hourly_remaining).toBe(1);
});
