// CASE-003  Registration with a Password Below the Minimum Length
// Module: Registration and Login      Function: Register Account
//
// Registration is submitted with a password shorter than six characters.
// Expected: registration is refused, the minimum length is stated, and no
// account is created behind a password that short.

const db = require('../config/database');
const { gameRegister } = require('../controllers/game.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

test('CASE-003: registration is refused when the password is below six characters', async () => {
  const req = { body: { username: 'newplayer', password: 'abc12' } };  // 5 characters
  const res = mockRes();

  await gameRegister(req, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({
      error: 'Password must be at least 6 characters',
    })
  );

  // nothing was written to the database, so no account exists
  expect(db.query).not.toHaveBeenCalled();
});
