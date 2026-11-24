// INT-024  Admin Portal  →  Fund Allocation
// Process: Administrator deactivates a partner organisation
//
// Expected: the organisation is no longer offered as a destination for
// new allocations, and the allocations already made to it stand.
//
// THE SEAM. Allocation reads the organisation's status before it writes.
// Money already transferred is a fact of the past and is not reversed by
// the partnership ending -- but no further money may be sent. This test
// deactivates, attempts an allocation, and then checks the earlier one is
// still counted.

const db = require('../config/database');
const audit = require('../services/audit.service');
const { toggleNGOStatus, createAllocation, getRevenue } =
  require('../controllers/admin.controller');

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
  audit.log.mockReset();
});

test('INT-024: no new money may be sent, and the money already sent stands', async () => {
  // ---------- MODULE A: the administrator deactivates ----------
  db.query
    .mockResolvedValueOnce([[{ status: 'active' }]])
    .mockResolvedValueOnce([{}]);

  await toggleNGOStatus({ params: { id: 3 }, user: { id: 1 }, ip: '::1' }, mockRes());
  const newStatus = db.query.mock.calls[1][1][0];
  expect(newStatus).toBe('inactive');

  // Deactivating is itself an audited act, so the counter is not zero
  // going into the next step. What matters below is that the REFUSED
  // allocation adds nothing to it.
  expect(audit.log).toHaveBeenCalledWith(
    'NGO_STATUS_CHANGE', 1, { ngo_id: 3, newStatus: 'inactive' }, '::1'
  );
  const entriesBefore = audit.log.mock.calls.length;

  // ---------- MODULE B: an allocation is attempted ----------
  db.query.mockReset();
  db.query.mockResolvedValueOnce([[{
    ngo_id: 3, ngo_name: 'Green Earth Foundation', status: newStatus,
  }]]);

  const allocRes = mockRes();
  await createAllocation(
    { body: { ngo_id: 3, amount: 500 }, user: { id: 1 }, ip: '::1' },
    allocRes
  );

  // ---------- THE HAND-OFF ----------
  expect(allocRes.status).toHaveBeenCalledWith(400);
  expect(allocRes.json).toHaveBeenCalledWith(
    expect.objectContaining({ error: 'Green Earth Foundation is not an active partner.' })
  );

  // the status is checked BEFORE the balance, so an inactive partner is
  // refused whether or not there is money to send
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('INSERT INTO fund_allocations'))).toBe(false);
  expect(statements.some((s) => s.includes('revenue_records'))).toBe(false);

  // nothing happened, so nothing further was recorded as having happened
  expect(audit.log.mock.calls.length).toBe(entriesBefore);
});

test('INT-024 (b): earlier allocations to that organisation are still counted', async () => {
  db.query
    .mockResolvedValueOnce([[{ source: 'coin_purchase', total: 4820.5 }]])
    .mockResolvedValueOnce([[{ grand_total: 4820.5 }]])
    .mockResolvedValueOnce([[]])
    .mockResolvedValueOnce([[{                         // the history
      allocation_id: 1, ngo_id: 3, amount: 1500,
      ngo_name: 'Green Earth Foundation',
      description: 'October planting run',
    }]])
    .mockResolvedValueOnce([[{ n: 96 }]])
    .mockResolvedValueOnce([[{ n: 140 }]])
    .mockResolvedValueOnce([[{ total: 1500 }]])        // still in the total
    .mockResolvedValueOnce([[
      { setting_key: 'sapling_cost_php', setting_value: 25 },
      { setting_key: 'operating_percent', setting_value: 10 },
    ]]);

  const res = mockRes();
  await getRevenue({}, res);
  const body = res.json.mock.calls[0][0];

  // the allocation is listed with the organisation still named
  expect(body.allocations[0].ngo_name).toBe('Green Earth Foundation');
  expect(body.allocations[0].amount).toBe(1500);

  // and it still counts against what is left to allocate -- money that
  // has gone out has gone out
  expect(body.commitments.allocated_php).toBe(1500);
  expect(body.commitments.unallocated_php).toBe(2838.45);
});
