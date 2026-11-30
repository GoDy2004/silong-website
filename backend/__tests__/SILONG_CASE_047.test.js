// CASE-047  Sponsorship Refused for Insufficient Coins
// Module: Sponsorship and Conversion   Function: Sponsor Real-World Sapling
//
// Player attempts to sponsor a sapling while holding fewer coins than one
// sapling requires.
// Expected: the request is refused, no coins are deducted, and the reply
// carries what is required against what is held -- which is what the panel
// turns into "you still need N coins".

const db = require('../config/database');
const { convertCoinsToSaplings } = require('../controllers/conversion.controller');

jest.mock('../config/database', () => ({
  query: jest.fn(),
  getConnection: jest.fn(),
}));
jest.mock('../services/notification.service', () => ({
  checkAchievements: jest.fn(),
  updateWeeklyTaskProgress: jest.fn(),
  updatePlayerRank: jest.fn(),
  create: jest.fn(),
}));

// The sponsorship now runs inside one transaction that locks the chosen
// project and the wallet. This connection answers each statement by what
// it is, so the test does not depend on statement order.
function fakeConn({ balance, projectRemaining = 100, project = { project_id: 3, title: 'Mangrove Restoration', status: 'active', target_saplings: 100, ngo_id: 4, end_date: null } } = {}) {
  const conn = {
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
    query: jest.fn(async (sql) => {
      if (sql.includes('FROM reforestation_projects')) return [[project]];
      if (sql.includes('SUM(tree_quantity)') && sql.includes('project_id')) return [[{ sponsored: project.target_saplings - projectRemaining }]];
      if (sql.includes('FROM player_wallets')) return [[{ coin_balance: balance }]];
      return [{ insertId: 55, affectedRows: 1 }];
    }),
  };
  db.getConnection.mockResolvedValue(conn);
  return conn;
}

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

test('CASE-047: a player short of coins is refused and nothing is deducted', async () => {
  const RATE = 12000;

  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: RATE }]])
    .mockResolvedValueOnce([[{ revenue: 300, allocated: 0, sponsored: 0,
        operating_percent: 10, sapling_cost: 25 }]]);       // funding is not the issue
  const conn = fakeConn({ balance: 8500 });                // 3,500 short

  const req = { body: { sapling_count: 1, project_id: 3 }, gamePlayer: { player_id: 7 } };
  const res = mockRes();

  await convertCoinsToSaplings(req, res);

  expect(res.status).toHaveBeenCalledWith(400);

  const body = res.json.mock.calls[0][0];
  expect(body.error).toBe('Insufficient coins');
  expect(body.required).toBe(RATE);
  expect(body.current).toBe(8500);
  // what the panel states: 12,000 - 8,500 = 3,500 still needed
  expect(body.required - body.current).toBe(3500);

  // no transaction was ever opened, so no coins could be deducted
  // The balance is read under a row lock inside the transaction, and the
  // transaction is rolled back: no coins are deducted.
  expect(conn.rollback).toHaveBeenCalled();
  expect(conn.commit).not.toHaveBeenCalled();
  expect(conn.query.mock.calls.some((c) => c[0].includes('UPDATE player_wallets'))).toBe(false);
});
