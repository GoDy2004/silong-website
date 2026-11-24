// CASE-002  Registration with a Duplicate Username
// Module: Registration and Login      Function: Register Account
//
// Registration is submitted with a username that already exists.
// Expected: registration is refused and the player is told that the
// username is already taken.

const db = require('../config/database');
const { gameRegister } = require('../controllers/game.controller');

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

test('CASE-002: registration is refused when the username is already taken', async () => {
  // the lookup finds an existing player under that username
  db.query.mockResolvedValueOnce([[{ player_id: 7 }]]);

  const req = { body: { username: 'Fan_01', password: 'secret123' } };
  const res = mockRes();

  await gameRegister(req, res);

  expect(res.status).toHaveBeenCalledWith(409);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Username already taken' })
  );

  // the lookup ran, but no INSERT followed it
  expect(db.query).toHaveBeenCalledTimes(1);
  expect(db.query.mock.calls[0][0]).toContain('SELECT player_id FROM game_players');
});
