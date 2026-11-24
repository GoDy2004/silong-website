// INT-016  Admin Portal  →  Audit Log
// Process: Administrator allocates funds to an organisation
//
// Expected: an entry is written naming the administrator, the
// organisation, the amount and the time.
//
// THE SEAM. Money leaving the project is the act most in need of a
// record. The portal performs it; the audit log remembers who did it. The
// test checks the entry carries the same administrator and amount the
// allocation used -- an audit entry that disagreed with the transfer it
// describes would be worse than none.

const db = require('../config/database');
const audit = require('../services/audit.service');
const { createAllocation, getAuditLogs } = require('../controllers/admin.controller');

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

test('INT-016: the allocation and its audit entry describe the same act', async () => {
  // ---------- MODULE A: the allocation ----------
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3, ngo_name: 'Green Earth Foundation', status: 'active' }]])
    .mockResolvedValueOnce([[{ revenue: 4820.5, allocated: 1500, operating_percent: 10 }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ revenue: 4820.5, allocated: 2300, operating_percent: 10 }]]);

  const res = mockRes();
  await createAllocation(
    { body: { ngo_id: 3, amount: 800 }, user: { id: 1 }, ip: '10.0.0.4' },
    res
  );

  const written = db.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO fund_allocations'));

  // ---------- THE HAND-OFF ----------
  expect(audit.log).toHaveBeenCalledTimes(1);
  const [action, userId, detail, ip] = audit.log.mock.calls[0];

  expect(action).toBe('FUNDS_ALLOCATED');

  // the same administrator the transfer was made by
  expect(userId).toBe(written[1][4]);
  expect(userId).toBe(1);

  // the same organisation and the same amount
  expect(detail.ngo_id).toBe(written[1][0]);
  expect(detail.amount).toBe(written[1][1]);
  expect(detail.ngo_name).toBe('Green Earth Foundation');

  // and what was left afterwards, so the entry stands on its own
  expect(detail.remaining_after).toBe(2038.45);
  expect(ip).toBe('10.0.0.4');
});

test('INT-016 (b): a refused allocation writes no entry', async () => {
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3, ngo_name: 'Green Earth Foundation', status: 'active' }]])
    .mockResolvedValueOnce([[{ revenue: 4820.5, allocated: 1500, operating_percent: 10 }]]);

  const res = mockRes();
  await createAllocation(
    { body: { ngo_id: 3, amount: 99999 }, user: { id: 1 }, ip: '10.0.0.4' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);

  // nothing happened, so nothing is recorded as having happened
  expect(audit.log).not.toHaveBeenCalled();
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements.some((s) => s.includes('INSERT INTO fund_allocations'))).toBe(false);
});

test('INT-016 (c): the entry is readable afterwards with the administrator named', async () => {
  db.query
    .mockResolvedValueOnce([[{
      log_id: 9, action: 'FUNDS_ALLOCATED', user_id: 1,
      username: 'admin', role: 'ADMIN',
      details: '{"ngo_id":3,"amount":800}',
      ip_address: '10.0.0.4',
      created_at: '2026-11-24 16:12:00',
    }]])
    .mockResolvedValueOnce([[{ total: 1 }]]);

  const res = mockRes();
  await getAuditLogs({ query: {} }, res);

  const row = res.json.mock.calls[0][0].logs[0];
  expect(row.action).toBe('FUNDS_ALLOCATED');
  expect(row.username).toBe('admin');
  expect(row.created_at).toBe('2026-11-24 16:12:00');
});
