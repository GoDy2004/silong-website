// CASE-053  Tutorial Resumes Where It Stopped
// Module: Player Engagement and Progression   Function: Complete In-Game Tutorial
//
// Player closes the game part-way through the tutorial and opens it
// again.
// Expected: the tutorial resumes at the step last recorded rather than
// starting again from the beginning.

const db = require('../config/database');
const { setTutorialStep, getProgress } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('CASE-053: the step saved before closing is the step returned on opening', async () => {
  // --- the player reaches step 4, then closes the game ---
  db.query
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ tutorial_step: 4 }]]);

  const saved = mockRes();
  await setTutorialStep({ body: { step: 4 }, gamePlayer: { player_id: 7 } }, saved);
  expect(saved.json.mock.calls[0][0].tutorial_step).toBe(4);

  // --- the game is opened again and loads the saved farm ---
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([{}])                         // progress row ensured
    .mockResolvedValueOnce([[{
      leaf_count: 12,
      tutorial_step: 4,
      seeds_owned: { narra_seed: 3 },
      selected_seed: 'narra_seed',
      planted_trees: {},
      pos_x: 320, pos_y: 180,
      total_leaves_collected: 12, total_leaves_sold: 0,
      total_trees_watered: 5, total_coins_earned: 240,
    }]])
    .mockResolvedValueOnce([[{ coin_balance: 240 }]]);

  const res = mockRes();
  await getProgress({ gamePlayer: { player_id: 7 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.tutorial_step).toBe(4);   // not 0: the tutorial resumes
});

test('CASE-053 (b): a player who has never started the tutorial reads step zero', async () => {
  db.query
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{
      leaf_count: 0, tutorial_step: null, planted_trees: {},
      pos_x: 0, pos_y: 0,
    }]])
    .mockResolvedValueOnce([[{ coin_balance: 0 }]]);

  const res = mockRes();
  await getProgress({ gamePlayer: { player_id: 99 } }, res);

  expect(res.json.mock.calls[0][0].tutorial_step).toBe(0);
});
