// CASE-096  Administrator Changes an Achievement's Reward
// Module: Admin Portal                 Function: Manage Achievements
//
// Administrator changes the coin reward attached to an achievement.
// Expected: the new reward is paid on the next claim, while claims
// already settled are left as they were.

const db = require('../config/database');
const {
  adminUpdateAchievement,
  claimAchievementReward,
} = require('../controllers/achievements.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function mockConn(rows) {
  const conn = {
    query: jest.fn().mockResolvedValue([rows]),
    beginTransaction: jest.fn(),
    commit: jest.fn(),
    rollback: jest.fn(),
    release: jest.fn(),
  };
  return conn;
}

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('CASE-096: the new reward is stored against the achievement', async () => {
  db.query.mockResolvedValueOnce([{}]);

  const res = mockRes();
  await adminUpdateAchievement(
    {
      params: { id: 4 },
      body: {
        title: 'First Sapling',
        description: 'Sponsor your first real sapling',
        category: 'sponsorship',
        icon: 'sapling',
        condition_type: 'sponsor_saplings',
        condition_value: 1,
        reward_coins: 750,
        reward_points: 25,
        is_active: 1,
      },
    },
    res
  );

  expect(res.json).toHaveBeenCalledWith({ message: 'Achievement updated' });

  const update = db.query.mock.calls[0];
  expect(update[0]).toContain('UPDATE achievements SET');
  expect(update[1][6]).toBe(750);   // reward_coins
  expect(update[1][9]).toBe(4);     // the achievement being changed
});

test('CASE-096 (b): the next claim pays the new amount', async () => {
  // the reward is read from the achievement at the moment of claiming
  const conn = mockConn([{ reward_claimed: 0, title: 'First Sapling', reward_coins: 750 }]);
  db.getConnection.mockResolvedValue(conn);
  db.query.mockResolvedValueOnce([[{ coin_balance: 1950 }]]);

  const res = mockRes();
  await claimAchievementReward(
    { params: { id: 4 }, gamePlayer: { player_id: 7 } },
    res
  );

  const body = res.json.mock.calls[0][0];
  expect(body.coins_awarded).toBe(750);

  const credit = conn.query.mock.calls.find((c) => c[0].includes('INSERT INTO player_wallets'));
  expect(credit[1]).toEqual([7, 750, 750]);
});

test('CASE-096 (c): a claim already settled is not paid again at the new rate', async () => {
  const conn = mockConn([{ reward_claimed: 1, title: 'First Sapling', reward_coins: 750 }]);
  db.getConnection.mockResolvedValue(conn);

  const res = mockRes();
  await claimAchievementReward(
    { params: { id: 4 }, gamePlayer: { player_id: 7 } },
    res
  );

  expect(res.status).toHaveBeenCalledWith(409);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Reward already claimed.' })
  );

  const statements = conn.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('INSERT INTO player_wallets'))).toBe(false);
  expect(conn.rollback).toHaveBeenCalled();
});
