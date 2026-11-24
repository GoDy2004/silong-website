// CASE-052  Tutorial Step Recorded
// Module: Player Engagement and Progression   Function: Complete In-Game Tutorial
//
// New player finishes a step of the guided tutorial.
// Expected: the step reached is recorded on the server against that
// account.

const db = require('../config/database');
const { setTutorialStep } = require('../controllers/game.controller');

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

test('CASE-052: the step reached is stored against the player', async () => {
  db.query
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ tutorial_step: 3 }]]);

  const res = mockRes();
  await setTutorialStep({ body: { step: 3 }, gamePlayer: { player_id: 7 } }, res);

  expect(res.json).toHaveBeenCalledWith({ tutorial_step: 3 });

  const upsert = db.query.mock.calls[0];
  expect(upsert[0]).toContain('player_game_progress');
  expect(upsert[1]).toEqual([7, 3, 3]);
});

test('CASE-052 (b): the recorded step never goes backwards', async () => {
  db.query
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ tutorial_step: 5 }]]);

  const res = mockRes();
  await setTutorialStep({ body: { step: 2 }, gamePlayer: { player_id: 7 } }, res);

  // a late message from an earlier step cannot undo progress: the stored
  // value is the greater of the two
  expect(db.query.mock.calls[0][0]).toContain('GREATEST(tutorial_step, ?)');
  expect(res.json).toHaveBeenCalledWith({ tutorial_step: 5 });
});

test('CASE-052 (c): a step that is not a whole number is refused', async () => {
  const res = mockRes();
  await setTutorialStep({ body: { step: 'three' }, gamePlayer: { player_id: 7 } }, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(db.query).not.toHaveBeenCalled();
});
