// INT-013  Sponsorship and Conversion  →  Leaderboard and Ranks
// Process: Player sponsors a sapling
//
// Expected: the player's sponsored count, rank and leaderboard position
// are all updated from the same figure.
//
// THE SEAM. Three places show how much a player has sponsored: their
// statistics, their rank, and the public board. All three must come from
// the one sponsorship that was recorded, or a player sees one number on
// their profile and a different one on the board. This test sponsors,
// then checks each of the three was written from the same quantity.

const db = require('../config/database');
const notifService = require('../services/notification.service');
const { convertCoinsToSaplings } = require('../controllers/conversion.controller');
const { getLeaderboard, getPlayerLeaderboardPosition } =
  require('../controllers/leaderboard.controller');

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

function fundingRow(revenue, sponsored) {
  return [[{ revenue, allocated: 0, sponsored, operating_percent: 10, sapling_cost: 25 }]];
}

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
  notifService.updatePlayerRank.mockReset();
});

test('INT-013: one sponsorship updates the statistics, the rank and the board alike', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([{ insertId: 55 }]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: 12000 }]])
    .mockResolvedValueOnce([[{ coin_balance: 40000 }]])
    .mockResolvedValueOnce(fundingRow(500, 2))
    .mockResolvedValueOnce([[{ total: 3 }]])      // sponsored in all, after this
    .mockResolvedValueOnce([[{ total: 36000 }]]); // coins in all, after this

  const res = mockRes();
  await convertCoinsToSaplings(
    { body: { sapling_count: 1 }, gamePlayer: { player_id: 7 } },
    res
  );

  // ---------- THE HAND-OFF ----------
  const sponsorship = conn.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO sponsorships'));
  const quantity = sponsorship[1][1];
  const coins = sponsorship[1][2];

  expect(quantity).toBe(1);
  expect(coins).toBe(12000);

  // the statistics row was raised by that same quantity, not by a
  // separately counted one
  const stats = conn.query.mock.calls.find((c) =>
    c[0].includes('player_statistics'));
  expect(stats[1]).toContain(quantity);
  expect(stats[1]).toContain(coins);

  // and so was the rank aggregate the board is built from
  const ranks = conn.query.mock.calls.find((c) => c[0].includes('player_ranks'));
  expect(ranks[1]).toContain(quantity);
  expect(ranks[1]).toContain(coins);

  // the rank itself is recalculated for this player once it is committed
  expect(notifService.updatePlayerRank).toHaveBeenCalledWith(7);
  expect(conn.commit).toHaveBeenCalled();

  // ---------- MODULE B: the public board ----------
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[
    { player_id: 3, username: 'Maya', saplings_sponsored: 9, coins_contributed: 108000 },
    { player_id: 7, username: 'Fan_01', saplings_sponsored: 3, coins_contributed: 36000 },
  ]]);

  const boardRes = mockRes();
  await getLeaderboard({ query: {} }, boardRes);
  const board = boardRes.json.mock.calls[0][0].leaderboard;
  const mine = board.find((r) => r.player_id === 7);

  // the board shows the total this sponsorship brought the player to
  expect(mine.saplings_sponsored).toBe(3);
  expect(mine.coins_contributed).toBe(36000);
  expect(mine.rank_position).toBe(2);

  // ---------- and the player's own position agrees with it ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ position: 2 }]])
    .mockResolvedValueOnce([[{ saplings_sponsored: 3, coins_contributed: 36000 }]]);

  const mineRes = mockRes();
  await getPlayerLeaderboardPosition({ gamePlayer: { player_id: 7 } }, mineRes);
  const own = mineRes.json.mock.calls[0][0];

  expect(own.global_position).toBe(mine.rank_position);
  expect(own.saplings_sponsored).toBe(mine.saplings_sponsored);
});
