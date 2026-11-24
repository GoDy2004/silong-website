// CASE-068  Player Profile and Statistics
// Module: Player Engagement and Progression   Function: View Player Profile and Statistics
//
// Player opens their own profile.
// Expected: the saplings sponsored, leaves collected, coins held and
// current rank are all shown.

const db = require('../config/database');
const { getPlayerStatistics } = require('../controllers/playerstats.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/notification.service', () => ({
  checkAchievements: jest.fn(),
  updatePlayerRank: jest.fn(),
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

async function profile() {
  db.query
    .mockResolvedValueOnce([{}])                      // the stats row is ensured
    .mockResolvedValueOnce([[{                        // the statistics
      player_id: 7,
      total_saplings_sponsored: 3,
      total_leaves_collected: 1420,
      total_coins_converted: 36000,
      total_trees_watered: 88,
    }]])
    .mockResolvedValueOnce([[{ coin_balance: 8500 }]])
    .mockResolvedValueOnce([[{                        // the rank
      rank_id: 2,
      rank_name: 'Planter',
      rank_level: 2,
      next_rank: 'Guardian',
      next_min_saplings: 5,
    }]])
    .mockResolvedValueOnce([[{ position: 4 }]])
    .mockResolvedValueOnce([[{ coins_per_sapling: 12000 }]])
    .mockResolvedValueOnce([[{ count: 6 }]])
    .mockResolvedValueOnce([[{ count: 2 }]]);

  const res = mockRes();
  await getPlayerStatistics({ gamePlayer: { player_id: 7 } }, res);
  return res.json.mock.calls[0][0];
}

test('CASE-068: the profile carries the sponsored count, leaves, coins and rank', async () => {
  const body = await profile();

  expect(body.stats.total_saplings_sponsored).toBe(3);
  expect(body.stats.total_leaves_collected).toBe(1420);
  expect(body.coin_balance).toBe(8500);
  expect(body.rank.rank_name).toBe('Planter');
  expect(body.rank.next_rank).toBe('Guardian');
  expect(body.leaderboard_position).toBe(4);
  expect(body.achievement_count).toBe(6);
});

test('CASE-068 (b): the progress towards the next sapling is worked out from the live rate', async () => {
  const body = await profile();

  expect(body.coins_per_sapling).toBe(12000);
  expect(body.progress_to_next_sapling).toBe(8500);
  expect(body.progress_percent).toBe(71);
  expect(body.can_afford_saplings).toBe(0);
});

test('CASE-068 (c): a player with no rank row still gets a profile', async () => {
  db.query
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ player_id: 99 }]])
    .mockResolvedValueOnce([[]])          // no wallet yet
    .mockResolvedValueOnce([[]])          // no rank yet
    .mockResolvedValueOnce([[{ position: 120 }]])
    .mockResolvedValueOnce([[]])          // no conversion setting
    .mockResolvedValueOnce([[{ count: 0 }]])
    .mockResolvedValueOnce([[{ count: 0 }]]);

  const res = mockRes();
  await getPlayerStatistics({ gamePlayer: { player_id: 99 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.coin_balance).toBe(0);
  expect(body.rank).toEqual({ rank_name: 'Seedling', rank_level: 1 });
  expect(body.coins_per_sapling).toBe(12000);   // the fallback rate
  expect(res.status).not.toHaveBeenCalledWith(500);
});
