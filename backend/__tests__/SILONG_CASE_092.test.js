// CASE-092  Audit Log Records Administrative Actions
// Module: Admin Portal                 Function: View Audit Logs
//
// Administrator approves a payment, validates a planting report and
// allocates funds.
// Expected: each of the three actions is recorded with the administrator
// responsible, the record affected and the time it took place.

const db = require('../config/database');
const audit = require('../services/audit.service');
const {
  verifyPayment,
  verifyReport,
  createAllocation,
  getAuditLogs,
} = require('../controllers/admin.controller');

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

test('CASE-092: all three actions write an entry naming the administrator and the record', async () => {
  // --- 1. a payment is approved ---
  const conn = {
    query: jest.fn().mockResolvedValue([[{ coin_amount: 5000 }]]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);
  db.query.mockResolvedValueOnce([[{
    purchase_id: 31, player_id: 7, package_id: 2, amount_paid: 50, status: 'pending',
  }]]);

  await verifyPayment(
    { params: { id: 31 }, body: { action: 'approved' }, user: { id: 1 }, ip: '10.0.0.4' },
    mockRes()
  );

  // --- 2. a planting report is validated ---
  db.query.mockResolvedValueOnce([{}]);
  await verifyReport(
    { params: { id: 18 }, body: { action: 'approved' }, user: { id: 1 }, ip: '10.0.0.4' },
    mockRes()
  );

  // --- 3. funds are allocated ---
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3, ngo_name: 'Green Earth Foundation', status: 'active' }]])
    .mockResolvedValueOnce([[{ revenue: 4820.5, allocated: 1500, operating_percent: 10 }]])
    .mockResolvedValueOnce([{}])
    .mockResolvedValueOnce([[{ revenue: 4820.5, allocated: 2300, operating_percent: 10 }]]);

  await createAllocation(
    { body: { ngo_id: 3, amount: 800 }, user: { id: 1 }, ip: '10.0.0.4' },
    mockRes()
  );

  expect(audit.log).toHaveBeenCalledTimes(3);

  const actions = audit.log.mock.calls.map((c) => c[0]);
  expect(actions).toEqual(['PAYMENT_APPROVED', 'REPORT_APPROVED', 'FUNDS_ALLOCATED']);

  // every entry names the same administrator, the record it touched and
  // where the request came from
  audit.log.mock.calls.forEach((call) => {
    expect(call[1]).toBe(1);
    expect(call[3]).toBe('10.0.0.4');
  });
  expect(audit.log.mock.calls[0][2]).toEqual({ purchaseId: 31 });
  expect(audit.log.mock.calls[1][2]).toEqual({ reportId: 18 });
  expect(audit.log.mock.calls[2][2].ngo_id).toBe(3);
});

test('CASE-092 (b): the log is read back newest first, with the administrator named', async () => {
  db.query
    .mockResolvedValueOnce([[
      { log_id: 9, action: 'FUNDS_ALLOCATED', username: 'admin', role: 'ADMIN', created_at: '2026-11-20 16:12:00' },
      { log_id: 8, action: 'REPORT_APPROVED', username: 'admin', role: 'ADMIN', created_at: '2026-11-20 16:08:00' },
      { log_id: 7, action: 'PAYMENT_APPROVED', username: 'admin', role: 'ADMIN', created_at: '2026-11-20 16:04:00' },
    ]])
    .mockResolvedValueOnce([[{ total: 3 }]]);

  const res = mockRes();
  await getAuditLogs({ query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.logs.map((l) => l.action)).toEqual([
    'FUNDS_ALLOCATED', 'REPORT_APPROVED', 'PAYMENT_APPROVED',
  ]);
  expect(body.logs.every((l) => l.username === 'admin')).toBe(true);
  expect(body.total).toBe(3);
  expect(db.query.mock.calls[0][0]).toContain('ORDER BY al.created_at DESC');
});
