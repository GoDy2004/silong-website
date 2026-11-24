// CASE-084  Administrator Rejects a Planting Report
// Module: Admin Portal                 Function: Review and Approve NGO Reports
//
// Administrator rejects a tree-planting report and records the reason.
// Expected: the report stays private, its trees are not counted, and the
// organisation can see why it was rejected.

const db = require('../config/database');
const audit = require('../services/audit.service');
const { verifyReport } = require('../controllers/admin.controller');
const { getReports } = require('../controllers/ngo.controller');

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

test('CASE-084: rejection records the reason and leaves the report unapproved', async () => {
  db.query.mockResolvedValueOnce([{}]);

  const res = mockRes();
  await verifyReport(
    {
      params: { id: 21 },
      body: {
        action: 'rejected',
        admin_remarks: 'The photographs show a different site from the one stated',
      },
      user: { id: 1 },
      ip: '127.0.0.1',
    },
    res
  );

  expect(res.json).toHaveBeenCalledWith({ message: 'Report rejected' });

  const update = db.query.mock.calls[0];
  expect(update[1][0]).toBe('rejected');
  expect(update[1][1]).toBe('The photographs show a different site from the one stated');

  // approved_at stays empty, which is what keeps it off the public page
  expect(update[1][2]).toBeNull();

  expect(audit.log).toHaveBeenCalledWith(
    'REPORT_REJECTED', 1, { reportId: 21 }, '127.0.0.1'
  );
});

test('CASE-084 (b): the organisation sees the rejection and the reason in its own history', async () => {
  db.query
    .mockResolvedValueOnce([[{ ngo_id: 3 }]])
    .mockResolvedValueOnce([[{
      report_id: 21,
      status: 'rejected',
      admin_remarks: 'The photographs show a different site from the one stated',
    }]]);

  const res = mockRes();
  await getReports({ user: { id: 5 }, query: {} }, res);

  const row = res.json.mock.calls[0][0][0];
  expect(row.status).toBe('rejected');
  expect(row.admin_remarks).toContain('different site');
});

test('CASE-084 (c): an action that is neither approval nor rejection changes nothing', async () => {
  const res = mockRes();
  await verifyReport(
    { params: { id: 21 }, body: { action: 'pending' }, user: { id: 1 }, ip: '::1' },
    res
  );

  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'Invalid action' }));
  expect(db.query).not.toHaveBeenCalled();
});
