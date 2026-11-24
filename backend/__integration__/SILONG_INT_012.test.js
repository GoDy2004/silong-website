// INT-012  Sponsorship and Conversion  →  Revenue Monitoring
// Process: Player converts coins into a sapling
//
// Expected: the sponsorship is recorded and the number of funded saplings
// still available falls by one, so the same money cannot be promised
// twice.
//
// THE SEAM. Sponsoring writes a row; the funding gate counts those rows
// against what revenue can pay for. If a sponsorship did not reduce what
// remains, two players could each be promised the last funded tree. This
// test sponsors, takes the quantity actually recorded, and feeds it into
// the gate as the new sponsored total.

const db = require('../config/database');
const { convertCoinsToSaplings, getConversionRate } =
  require('../controllers/conversion.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../services/notification.service', () => ({
  checkAchievements: jest.fn(),
  updateWeeklyTaskProgress: jest.fn(),
  updatePlayerRank: jest.fn(),
  create: jest.fn(),
}));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function fundingRow(revenue, sponsored) {
  return [[{ revenue, allocated: 0, sponsored, operating_percent: 10, sapling_cost: 25 }]];
}

beforeEach(() => {
  db.query.mockReset();
  db.getConnection.mockReset();
});

test('INT-012: a sponsorship reduces what the funding gate still has to give', async () => {
  const REVENUE = 300;        // 270 after the operating slice: 10 saplings
  const SPONSORED_BEFORE = 4;

  // ---------- what the gate says beforehand ----------
  db.query
    .mockResolvedValueOnce([[{ setting_id: 3, coins_per_sapling: 12000, is_active: 1 }]])
    .mockResolvedValueOnce(fundingRow(REVENUE, SPONSORED_BEFORE));

  const before = mockRes();
  await getConversionRate({}, before);
  const availableBefore = before.json.mock.calls[0][0].saplings_available;

  expect(before.json.mock.calls[0][0].saplings_funded).toBe(10);
  expect(availableBefore).toBe(6);

  // ---------- MODULE A: the player sponsors one ----------
  const conn = {
    query: jest.fn().mockResolvedValue([{ insertId: 55 }]),
    beginTransaction: jest.fn(), commit: jest.fn(), rollback: jest.fn(), release: jest.fn(),
  };
  db.getConnection.mockResolvedValue(conn);

  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: 12000 }]])
    .mockResolvedValueOnce([[{ coin_balance: 30000 }]])
    .mockResolvedValueOnce(fundingRow(REVENUE, SPONSORED_BEFORE))
    .mockResolvedValueOnce([[{ total: 5 }]])
    .mockResolvedValueOnce([[{ total: 60000 }]]);

  const sponsorRes = mockRes();
  await convertCoinsToSaplings(
    { body: { sapling_count: 1 }, gamePlayer: { player_id: 7 } },
    sponsorRes
  );

  // ---------- THE HAND-OFF ----------
  const recorded = conn.query.mock.calls.find((c) =>
    c[0].includes('INSERT INTO sponsorships'));
  const [, quantityRecorded, coinsSpent] = recorded[1];

  expect(quantityRecorded).toBe(1);
  expect(coinsSpent).toBe(12000);
  expect(sponsorRes.json.mock.calls[0][0].sponsorship_id).toBe(55);

  // ---------- MODULE B: the gate, counting the new row ----------
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ setting_id: 3, coins_per_sapling: 12000, is_active: 1 }]])
    .mockResolvedValueOnce(fundingRow(REVENUE, SPONSORED_BEFORE + quantityRecorded));

  const after = mockRes();
  await getConversionRate({}, after);
  const body = after.json.mock.calls[0][0];

  expect(body.saplings_sponsored).toBe(5);
  expect(body.saplings_available).toBe(availableBefore - 1);
  expect(body.saplings_available).toBe(5);

  // the money behind it did not change -- only what it has been promised to
  expect(body.saplings_funded).toBe(10);
});

test('INT-012 (b): sponsoring the last funded sapling closes the gate behind it', async () => {
  const REVENUE = 300;        // funds 10

  db.query
    .mockResolvedValueOnce([[{ setting_id: 3, coins_per_sapling: 12000, is_active: 1 }]])
    .mockResolvedValueOnce(fundingRow(REVENUE, 10));

  const res = mockRes();
  await getConversionRate({}, res);

  const body = res.json.mock.calls[0][0];
  expect(body.saplings_funded).toBe(10);
  expect(body.saplings_sponsored).toBe(10);
  expect(body.saplings_available).toBe(0);

  // and the next request is refused rather than promised
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: 12000 }]])
    .mockResolvedValueOnce([[{ coin_balance: 60000 }]])
    .mockResolvedValueOnce(fundingRow(REVENUE, 10));

  const refused = mockRes();
  await convertCoinsToSaplings(
    { body: { sapling_count: 1 }, gamePlayer: { player_id: 9 } },
    refused
  );

  expect(refused.status).toHaveBeenCalledWith(409);
  expect(refused.json.mock.calls[0][0].code).toBe('FUNDING_LIMIT');
  expect(db.getConnection).not.toHaveBeenCalled();
});
