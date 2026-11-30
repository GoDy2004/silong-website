// CASE-106  Sponsoring a Reforestation Project
// Module: Sponsorship and Conversion   Function: Choose Project to Sponsor
//
// Player presses Sponsor Sapling and chooses one of the projects the
// administrator created.
// Expected: a sponsorship that names no project is refused; a project that
// is full or closed is refused without spending coins; the last sapling a
// project needs marks it completed.

const db = require('../config/database');
const { convertCoinsToSaplings } = require('../controllers/conversion.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/notification.service', () => ({
  checkAchievements: jest.fn(), updateWeeklyTaskProgress: jest.fn(),
  updatePlayerRank: jest.fn(), create: jest.fn(),
}));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

const FUNDED = [[{ revenue: 3000, allocated: 0, sponsored: 0, operating_percent: 10, sapling_cost: 25 }]];

function conn({ status = 'active', target = 10, sponsored = 0, balance = 50000 } = {}) {
  const c = {
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
    query: jest.fn(async (sql) => {
      if (sql.includes('FROM reforestation_projects')) {
        return [[{ project_id: 3, title: 'Mangroves', status, target_saplings: target, ngo_id: null, end_date: null }]];
      }
      if (sql.includes('SUM(tree_quantity)')) return [[{ sponsored }]];
      if (sql.includes('FROM player_wallets')) return [[{ coin_balance: balance }]];
      return [{ insertId: 70, affectedRows: 1 }];
    }),
  };
  db.getConnection.mockResolvedValue(c);
  return c;
}

beforeEach(() => { db.query.mockReset(); db.getConnection.mockReset(); });

test('CASE-106: a sponsorship must name a project', async () => {
  const res = mockRes();
  await convertCoinsToSaplings({ body: { sapling_count: 1 }, gamePlayer: { player_id: 7 } }, res);
  expect(res.status).toHaveBeenCalledWith(400);
  expect(res.json.mock.calls[0][0].code).toBe('PROJECT_REQUIRED');
  expect(db.getConnection).not.toHaveBeenCalled();
});

test('CASE-106 (b): a project that only needs 1 more refuses 2, and spends nothing', async () => {
  db.query.mockResolvedValueOnce([[{ coins_per_sapling: 12000 }]]).mockResolvedValueOnce(FUNDED);
  const c = conn({ target: 10, sponsored: 9 });
  const res = mockRes();
  await convertCoinsToSaplings({ body: { sapling_count: 2, project_id: 3 }, gamePlayer: { player_id: 7 } }, res);
  expect(res.status).toHaveBeenCalledWith(409);
  expect(res.json.mock.calls[0][0].code).toBe('PROJECT_FULL');
  expect(c.rollback).toHaveBeenCalled();
  expect(c.query.mock.calls.some((q) => q[0].includes('UPDATE player_wallets'))).toBe(false);
});

test('CASE-106 (c): a closed project is refused', async () => {
  db.query.mockResolvedValueOnce([[{ coins_per_sapling: 12000 }]]).mockResolvedValueOnce(FUNDED);
  conn({ status: 'closed' });
  const res = mockRes();
  await convertCoinsToSaplings({ body: { sapling_count: 1, project_id: 3 }, gamePlayer: { player_id: 7 } }, res);
  expect(res.json.mock.calls[0][0].code).toBe('PROJECT_UNAVAILABLE');
});

test('CASE-106 (d): the last sapling a project needs marks it completed', async () => {
  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: 12000 }]]).mockResolvedValueOnce(FUNDED)
    .mockResolvedValueOnce([[{ total: 1 }]]).mockResolvedValueOnce([[{ total: 12000 }]]);
  const c = conn({ target: 10, sponsored: 9 });
  const res = mockRes();
  await convertCoinsToSaplings({ body: { sapling_count: 1, project_id: 3 }, gamePlayer: { player_id: 7 } }, res);
  expect(res.json.mock.calls[0][0].project_completed).toBe(true);
  expect(c.query.mock.calls.some((q) => q[0].includes("status = 'completed'"))).toBe(true);
  expect(c.commit).toHaveBeenCalled();
});
