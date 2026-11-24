// CASE-025  Watering a Planted Tree
// Module: Game Mechanics               Function: Plant and Water Virtual Trees
//
// Player waters a planted tree.
// Expected: the watering is counted against the player, and it feeds both
// the achievement that counts waterings and any weekly task that does.
//
// The animation and the tree's own thirst are in the game; this is the
// server half, which is what the counts in the profile are read from.

const db = require('../config/database');
const notifService = require('../services/notification.service');
const { waterTree } = require('../controllers/game.controller');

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
  db.query.mockResolvedValue([[]]);
  notifService.checkAchievements.mockReset();
  notifService.updateWeeklyTaskProgress.mockReset();
});

test('CASE-025: the watering is counted and the new total is returned', async () => {
  db.query
    .mockResolvedValueOnce([{}])                               // the upsert
    .mockResolvedValueOnce([[{ total_trees_watered: 89 }]])    // read back
    .mockResolvedValueOnce([{}]);                              // last_action_at

  const res = mockRes();
  await waterTree({ gamePlayer: { player_id: 7 } }, res);

  expect(res.json).toHaveBeenCalledWith({ total_trees_watered: 89 });

  const upsert = db.query.mock.calls[0];
  expect(upsert[0]).toContain('total_trees_watered = total_trees_watered + 1');
  expect(upsert[1]).toEqual([7]);
});

test('CASE-025 (b): the watering feeds the achievement and the weekly task', async () => {
  db.query
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ total_trees_watered: 89 }]])
    .mockResolvedValueOnce([{}]);

  await waterTree({ gamePlayer: { player_id: 7 } }, mockRes());

  expect(notifService.checkAchievements).toHaveBeenCalledWith(7, 'water_trees', 89);
  expect(notifService.updateWeeklyTaskProgress).toHaveBeenCalledWith(7, 'water_trees', 1);
});

test('CASE-025 (c): watering counts as playing, which is what an ad request requires', async () => {
  db.query
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ total_trees_watered: 1 }]])
    .mockResolvedValueOnce([{}]);

  await waterTree({ gamePlayer: { player_id: 7 } }, mockRes());

  // last_action_at is stamped, which is the condition CASE-045 rests on
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('last_action_at'))).toBe(true);
});
