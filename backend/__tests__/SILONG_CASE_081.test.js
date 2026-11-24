// CASE-081  Administrator Adds a Partner Organisation
// Module: Admin Portal                 Function: Manage NGO Accounts
//
// Administrator adds a partner organisation with its details and contact
// information.
// Expected: the organisation is created, is able to sign in, and appears
// in the public directory of partners.

const db = require('../config/database');
const bcrypt = require('bcryptjs');
const audit = require('../services/audit.service');
const { createNGO } = require('../controllers/admin.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/audit.service', () => ({ log: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
  audit.log.mockReset();
});

test('CASE-081: the account and the organisation record are created together', async () => {
  const conn = {
    query: jest.fn().mockResolvedValue([{ insertId: 11 }]),
    beginTransaction: jest.fn(),
    commit: jest.fn(),
    rollback: jest.fn(),
    release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);
  db.query.mockResolvedValueOnce([[]]);   // the e-mail is not already in use

  const req = {
    body: {
      username: 'bantaykalikasan',
      email: 'info@bantaykalikasan.org',
      password: 'partner-password',
      ngo_name: 'Bantay Kalikasan',
      description: 'Watershed rehabilitation',
      contact_email: 'info@bantaykalikasan.org',
      contact_phone: '09171234567',
      address: 'Cebu City',
    },
    user: { id: 1 },
    ip: '127.0.0.1',
  };
  const res = mockRes();

  await createNGO(req, res);

  expect(res.status).toHaveBeenCalledWith(201);

  // the sign-in account, with the password stored as a hash
  const user = conn.query.mock.calls.find((c) => c[0].includes('INSERT INTO users'));
  expect(user[0]).toContain('"NGO"');
  expect(user[1][0]).toBe('bantaykalikasan');
  expect(user[1][2]).not.toBe('partner-password');
  expect(bcrypt.compareSync('partner-password', user[1][2])).toBe(true);

  // the organisation record, tied to that account
  const ngo = conn.query.mock.calls.find((c) => c[0].includes('INSERT INTO ngos'));
  expect(ngo[1]).toEqual([
    11, 'Bantay Kalikasan', 'Watershed rehabilitation',
    'info@bantaykalikasan.org', '09171234567', 'Cebu City',
  ]);

  // both rows land together or not at all
  expect(conn.commit).toHaveBeenCalled();
  expect(conn.rollback).not.toHaveBeenCalled();
  expect(audit.log).toHaveBeenCalledWith(
    'NGO_CREATED', 1, { ngo_name: 'Bantay Kalikasan' }, '127.0.0.1'
  );
});

test('CASE-081 (b): an e-mail already in use is refused before anything is written', async () => {
  db.query.mockResolvedValueOnce([[{ id: 5 }]]);

  const res = mockRes();
  await createNGO(
    {
      body: { username: 'x', email: 'contact@greenearth.org', password: 'p', ngo_name: 'Y' },
      user: { id: 1 },
      ip: '::1',
    },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Email already exists' })
  );
  expect(db.getConnection).not.toHaveBeenCalled();
});
