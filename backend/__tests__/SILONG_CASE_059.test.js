// CASE-059  Claiming an Unlocked Achievement
// Module: Player Engagement and Progression   Function: View Achievements
//
// Player claims the reward of an unlocked achievement.
// Expected: the coin reward is credited and the achievement is marked as
// claimed.
//
// See the note in CASE-058: these coins are the SECOND payment for the
// same achievement. The first went out when it unlocked. The claim path
// itself is correct -- it is the credit inside checkAchievements that has
// to go.

const db = require('../config/database');
const { claimAchievementReward } = require('../controllers/achievements.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('CASE-059: the reward is credited and the achievement is marked claimed', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([[{
      reward_claimed: 0, title: 'First Sapling', reward_coins: 500,
    }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);
  db.query.mockResolvedValueOnce([[{ coin_balance: 1700 }]]);

  const res = mockRes();
  await claimAchievementReward(
    { params: { id: '4' }, gamePlayer: { player_id: 7 } },
    res
  );

  const body = res.json.mock.calls[0][0];
  expect(body.coins_awarded).toBe(500);
  expect(body.achievement_id).toBe(4);
  expect(body.coin_balance).toBe(1700);
  expect(body.message).toBe('Claimed 500 coins for First Sapling!');

  const credit = conn.query.mock.calls.find((c) => c[0].includes('INSERT INTO player_wallets'));
  expect(credit[1]).toEqual([7, 500, 500]);

  const claimed = conn.query.mock.calls.find((c) => c[0].includes('reward_claimed = 1'));
  expect(claimed[1]).toEqual([7, 4]);

  expect(conn.commit).toHaveBeenCalled();
});

test('CASE-059 (b): an achievement the player has not unlocked cannot be claimed', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([[undefined]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  const res = mockRes();
  await claimAchievementReward(
    { params: { id: '4' }, gamePlayer: { player_id: 7 } },
    res
  );

  expect(res.status).toHaveBeenCalledWith(403);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'You have not unlocked this achievement yet.' })
  );
  expect(conn.rollback).toHaveBeenCalled();
});

test('CASE-059 (c): the row is locked while it is being settled', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([[{
      reward_claimed: 0, title: 'First Sapling', reward_coins: 500,
    }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);
  db.query.mockResolvedValueOnce([[{ coin_balance: 1700 }]]);

  const res = mockRes();
  await claimAchievementReward({ params: { id: '4' }, gamePlayer: { player_id: 7 } }, res);

  // FOR UPDATE is what stops two taps both passing the reward_claimed check
  expect(conn.query.mock.calls[0][0]).toContain('FOR UPDATE');
  expect(conn.beginTransaction).toHaveBeenCalled();
});
