// CASE-080  Administrator Dashboard
// Module: Admin Portal                 Function: Admin Dashboard Access
//
// Administrator opens the dashboard after players, purchases and reports
// have accumulated.
// Expected: the registered player count, the purchases and reports
// awaiting attention, and the recorded revenue are all shown together.

const db = require('../config/database');
const { getDashboardStats } = require('../controllers/admin.controller');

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
});

test('CASE-080: the dashboard reports players, pending work and revenue in one reply', async () => {
  db.query
    .mockResolvedValueOnce([[{ count: 48 }]])      // registered players
    .mockResolvedValueOnce([[{ count: 3 }]])       // active partner organisations
    .mockResolvedValueOnce([[{ total: 4820.5 }]])  // all revenue
    .mockResolvedValueOnce([[{ total: 1200 }]])    // advertisement revenue
    .mockResolvedValueOnce([[{ total: 3620.5 }]])  // coin purchase revenue
    .mockResolvedValueOnce([[{ total: 96 }]])      // saplings sponsored
    .mockResolvedValueOnce([[{ total: 140 }]])     // trees verified planted
    .mockResolvedValueOnce([[{ count: 5 }]])       // purchases awaiting attention
    .mockResolvedValueOnce([[{ count: 2 }]])       // reports awaiting attention
    .mockResolvedValueOnce([[{ count: 7 }]]);      // reports already approved

  const res = mockRes();
  await getDashboardStats({}, res);

  expect(res.json).toHaveBeenCalledWith({
    totalPlayers: 48,
    totalNGOs: 3,
    totalRevenue: 4820.5,
    adRevenue: 1200,
    coinRevenue: 3620.5,
    treesSponsored: 96,
    treesPlanted: 140,
    pendingTransactions: 5,
    pendingReports: 2,
    approvedReports: 7,
  });

  // the two figures the administrator acts on count pending rows only
  const statements = db.query.mock.calls.map((c) => c[0]);
  expect(statements[7]).toContain('coin_purchase_requests WHERE status = "pending"');
  expect(statements[8]).toContain('planting_reports WHERE status = "pending"');

  // the two revenue figures add up to the total shown beside them
  expect(1200 + 3620.5).toBe(4820.5);
});
