// CASE-051  Administrator Changes the Conversion Rate
// Module: Sponsorship and Conversion   Function: Conversion Rate
//
// Administrator changes the number of coins required for one sapling.
// Expected: the new requirement is used immediately, without the game
// being reinstalled -- because the rate is read from the database on every
// request rather than built into the app.

const db = require('../config/database');
const audit = require('../services/audit.service');
const {
  adminUpdateRate,
  getConversionRate,
} = require('../controllers/conversion.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));
jest.mock('../services/audit.service', () => ({ log: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
  audit.log.mockReset();
});

test('CASE-051: a new rate deactivates the old one and is recorded against the administrator', async () => {
  db.query
    .mockResolvedValueOnce([{}])    // UPDATE conversion_settings SET is_active = 0
    .mockResolvedValueOnce([{}]);   // INSERT the new active setting

  const req = {
    body: { coins_per_sapling: 9000, description: 'Lowered for the pilot run' },
    user: { id: 1 },
    ip: '127.0.0.1',
  };
  const res = mockRes();

  await adminUpdateRate(req, res);

  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ message: 'Conversion rate updated', coins_per_sapling: 9000 })
  );

  // exactly one setting stays active: the old ones are switched off first
  expect(db.query.mock.calls[0][0]).toContain('SET is_active = 0');
  const insert = db.query.mock.calls[1];
  expect(insert[0]).toContain('INSERT INTO conversion_settings');
  expect(insert[1]).toEqual([9000, 'Lowered for the pilot run', 1]);

  expect(audit.log).toHaveBeenCalledWith(
    'CONVERSION_RATE_CHANGED', 1, { coins_per_sapling: 9000 }, '127.0.0.1'
  );
});

test('CASE-051 (b): the game reads the new rate on its next request, with no reinstall', async () => {
  db.query
    .mockResolvedValueOnce([[{ setting_id: 4, coins_per_sapling: 9000, is_active: 1 }]])
    .mockResolvedValueOnce([[{ funded: 10, sponsored: 3 }]]);

  const res = mockRes();
  await getConversionRate({}, res);

  expect(res.json.mock.calls[0][0].coins_per_sapling).toBe(9000);
  // the active row is what is read, so the change takes effect at once
  expect(db.query.mock.calls[0][0]).toContain('WHERE is_active = 1');
});

test('CASE-051 (c): a rate below one is refused', async () => {
  const res = mockRes();
  await adminUpdateRate({ body: { coins_per_sapling: 0 }, user: { id: 1 }, ip: '::1' }, res);

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'coins_per_sapling must be at least 1' })
  );
  expect(db.query).not.toHaveBeenCalled();
});
