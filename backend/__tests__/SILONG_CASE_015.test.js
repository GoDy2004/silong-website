// CASE-015  NGO Account Refused an Administrative Page
// Module: Registration and Login      Function: Role-Based Access Control
//
// An organisation account requests an Administrator Portal page.
// Expected: access is refused on the grounds of role. The organisation is
// signed in perfectly well -- it simply is not an administrator.

const { requireAdmin, requireNGO } = require('../middleware/auth.middleware');

// the role checks never touch the database; this keeps the suite runnable
// without a connection
jest.mock('../config/database', () => ({ query: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

test('CASE-015: an NGO account is refused an administrative page', () => {
  const req = { user: { id: 5, role: 'NGO' } };
  const res = mockRes();
  const next = jest.fn();

  requireAdmin(req, res, next);

  expect(next).not.toHaveBeenCalled();
  expect(res.status).toHaveBeenCalledWith(403);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Admin access required' })
  );
});

test('CASE-015 (b): the same account is admitted to its own NGO Portal', () => {
  const req = { user: { id: 5, role: 'NGO' } };
  const res = mockRes();
  const next = jest.fn();

  requireNGO(req, res, next);

  // refused above, admitted here: the refusal is about role, not the account
  expect(next).toHaveBeenCalled();
  expect(res.status).not.toHaveBeenCalled();
});
