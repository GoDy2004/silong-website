// CASE-045  Second Advertisement Without Playing in Between
// Module: Game Mechanics               Function: Watch Rewarded Advertisement
//
// Player requests a second advertisement without having played in
// between.
// Expected: the request is refused. An advertisement is a reward for
// playing, so something has to happen in the game between one and the
// next -- otherwise the farm can be left idle and the advertisements
// farmed on their own.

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

test('CASE-045: nothing done since the last advertisement, so the next is refused', async () => {
  const lastAd = new Date(Date.now() - 10 * 60 * 1000);          // ten minutes ago
  const lastAction = new Date(lastAd.getTime() - 60 * 1000);     // before that

  eligibilityReads({
    lastActionAt: lastAction,
    adsThisHour: 1,
    adsToday: 1,
    lastAdAt: lastAd,
  });

  const res = mockRes();
  await checkAdEligibility({ gamePlayer: { player_id: 7 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.eligible).toBe(false);
  expect(body.needs_gameplay_action).toBe(true);
  expect(body.reason).toBe(
    'Do something in-game (water, sell, or collect leaves) before watching another ad.'
  );

  // neither limit has been reached; it is the idleness that stops it
  expect(body.hourly_remaining).toBe(2);
  expect(body.daily_remaining).toBe(9);
});

test('CASE-045 (b): watering a tree in between makes the next one allowed', async () => {
  const lastAd = new Date(Date.now() - 10 * 60 * 1000);
  const lastAction = new Date();                                  // just watered

  eligibilityReads({
    lastActionAt: lastAction,
    adsThisHour: 1,
    adsToday: 1,
    lastAdAt: lastAd,
  });

  const res = mockRes();
  await checkAdEligibility({ gamePlayer: { player_id: 7 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.eligible).toBe(true);
  expect(body.needs_gameplay_action).toBe(false);
});

test('CASE-045 (c): a player who has never done anything is asked to play first', async () => {
  eligibilityReads({
    lastActionAt: null,
    adsThisHour: 0,
    adsToday: 0,
    lastAdAt: null,
  });

  const res = mockRes();
  await checkAdEligibility({ gamePlayer: { player_id: 99 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.eligible).toBe(false);
  expect(body.reason).toBe(
    'Play a bit first (water, sell, or collect leaves) before watching an ad.'
  );
});

test('CASE-045 (d): a request too soon after the last one is logged as a cooldown breach', async () => {
  const lastAd = new Date(Date.now() - 5 * 1000);                 // five seconds ago
  const lastAction = new Date();                                  // but they did play

  eligibilityReads({
    lastActionAt: lastAction,
    adsThisHour: 1,
    adsToday: 1,
    lastAdAt: lastAd,
  });
  db.query.mockResolvedValueOnce([{}]);

  const res = mockRes();
  await watchAd({ gamePlayer: { player_id: 7 }, ip: '10.0.0.9' }, res);

  expect(res.status).toHaveBeenCalledWith(403);

  const logged = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO advertisement_logs')
  );
  expect(logged[1]).toEqual([7, 1, 0, '10.0.0.9']);   // cooldown, not rate limit
});
