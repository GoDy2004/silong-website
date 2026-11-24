// CASE-058  Achievement Unlocks When Its Condition Is Met
// Module: Player Engagement and Progression   Function: View Achievements
//
// Player meets the condition of an achievement that is still locked.
// Expected: the achievement unlocks and is shown as ready to claim.
//
// ============================================================
// THIS TEST RECORDS A DEFECT. Read the second test before using
// this figure in the appendix.
//
// checkAchievements unlocks the achievement AND credits its coins
// (services/notification.service.js, the `if (ach.reward_coins > 0)`
// branch). claimAchievementReward then credits the same coins again when
// the player taps CLAIM -- and its own comment states the reward is
// granted "HERE, not when the achievement unlocks". Both run, so an
// achievement worth 500 coins pays 1,000.
//
// The test asserts what the code does today, not what it should do. Once
// the credit is removed from checkAchievements, the third test here is
// the one that will start passing.
// ============================================================

const db = require('../config/database');
const notifService = require('../services/notification.service');

jest.mock('../config/database', () => ({ query: jest.fn() }));

beforeEach(() => {
  db.query.mockReset();
  // Anything the service asks for beyond what a test spells out comes back
  // empty, so the run stays quiet and the assertions stay the point.
  db.query.mockResolvedValue([[]]);
});

test('CASE-058: meeting the condition unlocks the achievement and tells the player', async () => {
  db.query
    .mockResolvedValueOnce([[{
      achievement_id: 4,
      title: 'First Sapling',
      description: 'Sponsor your first real sapling',
      condition_type: 'sponsor_saplings',
      condition_value: 1,
      reward_coins: 500,
      reward_points: 0,
    }]])
    .mockResolvedValueOnce([{}])      // INSERT IGNORE player_achievements
    .mockResolvedValueOnce([{}])      // the coin credit (see the note above)
    .mockResolvedValueOnce([{}])      // the ledger entry
    .mockResolvedValueOnce([{}])      // the notification
    .mockResolvedValueOnce([{}])      // INSERT IGNORE player_ranks
    .mockResolvedValueOnce([[]])      // no rank row yet, so the rank check stops
    .mockResolvedValueOnce([[{ n: 1 }]])   // achievements held, after this one
    .mockResolvedValueOnce([[]]);     // nothing unlocks on the count itself

  await notifService.checkAchievements(7, 'sponsor_saplings', 1);

  // the achievement is recorded against the player
  const unlock = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT IGNORE INTO player_achievements')
  );
  expect(unlock[1]).toEqual([7, 4]);

  // and the player is told
  const notice = db.query.mock.calls.find((c) => c[0].includes('INSERT INTO notifications'));
  expect(notice[1][1]).toBe('achievement_unlocked');
  expect(notice[1][2]).toBe('Achievement Unlocked: First Sapling');

  // only achievements whose condition the player has actually reached are
  // considered, and only ones not already held
  const lookup = db.query.mock.calls[0];
  expect(lookup[0]).toContain('a.condition_value <= ?');
  expect(lookup[0]).toContain('NOT IN');
});

test('CASE-058 (b): the coins are credited at unlock -- which is the defect', async () => {
  db.query
    .mockResolvedValueOnce([[{
      achievement_id: 4, title: 'First Sapling', description: '',
      condition_type: 'sponsor_saplings', condition_value: 1,
      reward_coins: 500, reward_points: 0,
    }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[]])
    .mockResolvedValueOnce([[{ n: 1 }]])
    .mockResolvedValueOnce([[]]);

  await notifService.checkAchievements(7, 'sponsor_saplings', 1);

  const credit = db.query.mock.calls.find((c) =>
    c[0].includes('UPDATE player_wallets SET coin_balance = coin_balance + ?')
  );

  // 500 coins land in the wallet before the player has tapped anything.
  // CASE-059 then credits the same 500 again on the tap.
  expect(credit).toBeDefined();
  expect(credit[1]).toEqual([500, 7]);
});

test('CASE-058 (c): an achievement worth no coins unlocks without touching the wallet', async () => {
  db.query
    .mockResolvedValueOnce([[{
      achievement_id: 6, title: 'First Steps', description: '',
      condition_type: 'plant_tree', condition_value: 1,
      reward_coins: 0, reward_points: 0,
    }]])
    .mockResolvedValueOnce([{}])      // INSERT IGNORE player_achievements
    .mockResolvedValueOnce([{}])      // the notification
    .mockResolvedValueOnce([{}])      // INSERT IGNORE player_ranks
    .mockResolvedValueOnce([[]])      // no rank row yet
    .mockResolvedValueOnce([[{ n: 1 }]])
    .mockResolvedValueOnce([[]]);

  await notifService.checkAchievements(7, 'plant_tree', 1);

  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('UPDATE player_wallets'))).toBe(false);
});
