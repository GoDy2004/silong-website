// CASE-016  Direct Access to an Administrative Page Refused
// Module: Registration and Login      Function: Role-Based Access Control
//
// A visitor with no account types the address of an administrative page
// directly into the browser.
// Expected: access is refused. With no token the request never reaches a
// controller, so there is nothing to return but the refusal.

const db = require('../config/database');
const { authenticate } = require('../middleware/auth.middleware');

jest.mock('../config/database', () => ({ query: jest.fn() }));

process.env.JWT_SECRET = 'test-secret';

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('CASE-016: a request with no token at all is refused', async () => {
  const req = { headers: {} };
  const res = mockRes();
  const next = jest.fn();

  await authenticate(req, res, next);

  expect(next).not.toHaveBeenCalled();
  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Access token required' })
  );

  // nothing was read from the database
  expect(db.query).not.toHaveBeenCalled();
});

test('CASE-016 (b): a made-up token is refused as well', async () => {
  const req = { headers: { authorization: 'Bearer not-a-real-token' } };
  const res = mockRes();
  const next = jest.fn();

  await authenticate(req, res, next);

  expect(next).not.toHaveBeenCalled();
  expect(res.status).toHaveBeenCalledWith(401);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Invalid token' })
  );
  expect(db.query).not.toHaveBeenCalled();
});
