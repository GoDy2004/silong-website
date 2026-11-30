// CASE-046  Successful Sapling Sponsorship
// Module: Sponsorship and Conversion   Function: Sponsor Real-World Sapling
//
// Player with enough coins sponsors a sapling while funded saplings are
// still available.
// Expected: the coins are deducted, the sponsorship is recorded against
// the player, and the sponsored count and rank both rise.

const db = require('../config/database');
const notifService = require('../services/notification.service');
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

// The funding gate reads ONE row holding the raw figures and derives
// everything from them -- saplingsStillFunded() in conversion.controller.js
// floors (revenue less the operating slice) by the sapling cost, then takes
// the larger of what is committed and what is allocated. So the mock feeds
// the raw figures, not the derived ones.
test('CASE-046: coins are deducted, the sponsorship is recorded and the rank rises', async () => {
  const RATE = 12000;

  const conn = fakeConn({ balance: 30000 });

  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: RATE }]])          // active rate
    .mockResolvedValueOnce([[{ revenue: 300, allocated: 0, sponsored: 4,
        operating_percent: 10, sapling_cost: 25 }]])
    .mockResolvedValueOnce([[{ total: 1 }]])                         // saplings so far
    .mockResolvedValueOnce([[{ total: RATE }]]);                     // coins so far

  const req = { body: { sapling_count: 1, project_id: 3 }, gamePlayer: { player_id: 7 } };
  const res = mockRes();

  await convertCoinsToSaplings(req, res);

  // the sponsorship went through
  const body = res.json.mock.calls[0][0];
  expect(body.saplings_sponsored).toBe(1);
  expect(body.coins_used).toBe(RATE);
  expect(body.sponsorship_id).toBe(55);

  const statements = conn.query.mock.calls.map((c) => c[0]);

  // the coins were deducted inside the transaction
  const deduct = conn.query.mock.calls.find((c) =>
    c[0].includes('UPDATE player_wallets')
  );
  expect(deduct[1]).toEqual([RATE, 7]);

  // the sponsorship was recorded against this player
  const sponsorship = conn.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO sponsorships')
  );
  // ...and against the project the player chose, and that project's NGO
  expect(sponsorship[1]).toEqual([7, 1, RATE, 4, 3]);
  expect(body.project_id).toBe(3);

  // the sponsored count and the rank aggregate both rise
  expect(statements.some((s) => s.includes('player_statistics'))).toBe(true);
  expect(statements.some((s) => s.includes('player_ranks'))).toBe(true);
  expect(notifService.updatePlayerRank).toHaveBeenCalledWith(7);

  // and the work was committed, not rolled back
  expect(conn.commit).toHaveBeenCalled();
  expect(conn.rollback).not.toHaveBeenCalled();
  expect(conn.release).toHaveBeenCalled();
});
