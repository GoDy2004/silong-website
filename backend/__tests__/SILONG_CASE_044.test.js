// CASE-044  Advertisement Refused at the Daily Limit
// Module: Game Mechanics               Function: Watch Rewarded Advertisement
//
// Player requests an advertisement after reaching the number allowed
// within the day.
// Expected: the request is refused and the player is told to come back
// tomorrow.

const db = require('../config/database');
const { checkAdEligibility } = require('../controllers/game.controller');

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

test('CASE-044: ten in the day is the limit, and the eleventh is refused', async () => {
  eligibilityReads({
    lastActionAt: new Date(),
    adsThisHour: 0,     // the hour has rolled over
    adsToday: 10,       // but the day has not
    lastAdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
  });

  const res = mockRes();
  await checkAdEligibility({ gamePlayer: { player_id: 7 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.eligible).toBe(false);
  expect(body.reason).toBe('Daily ad limit reached. Come back tomorrow.');
  expect(body.daily_remaining).toBe(0);
  expect(body.max_per_day).toBe(10);

  // the hourly allowance is untouched; it is the daily count that stops it
  expect(body.hourly_remaining).toBe(3);
});

test('CASE-044 (b): nine in the day still leaves one', async () => {
  eligibilityReads({
    lastActionAt: new Date(),
    adsThisHour: 0,
    adsToday: 9,
    lastAdAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
  });

  const res = mockRes();
  await checkAdEligibility({ gamePlayer: { player_id: 7 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.eligible).toBe(true);
  expect(body.daily_remaining).toBe(1);
  expect(body.ads_watched_today).toBe(9);
});

test('CASE-044 (c): the hourly limit is checked before the daily one', async () => {
  // both limits are reached; the hourly message is the one given
  eligibilityReads({
    lastActionAt: new Date(),
    adsThisHour: 3,
    adsToday: 10,
    lastAdAt: new Date(Date.now() - 60 * 1000),
  });

  const res = mockRes();
  await checkAdEligibility({ gamePlayer: { player_id: 7 } }, res);

  expect(res.json.mock.calls[0][0].reason).toBe('Hourly ad limit reached. Try again later.');
});
