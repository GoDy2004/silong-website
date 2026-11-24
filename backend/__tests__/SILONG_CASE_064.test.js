// CASE-064  Personal Impact Summary
// Module: Player Engagement and Progression   Function: View Personal Impact Summary
//
// Player opens the impact summary after sponsoring saplings.
// Expected: the saplings sponsored, the coins still needed for the next
// one and the trees verified as planted are all shown.

const db = require('../config/database');
const { getPlayerConversionProgress, getConversionRate } = require('../controllers/conversion.controller');
const { getHeroStats } = require('../controllers/public.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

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
beforeEach(() => {
  db.query.mockReset();
});

test('CASE-064: the summary reports what the player has sponsored and what the next one needs', async () => {
  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: 12000 }]])
    .mockResolvedValueOnce([[{ coin_balance: 8500 }]])
    .mockResolvedValueOnce([[{ total_coins_converted: 36000, total_saplings_sponsored: 3 }]])
    .mockResolvedValueOnce([[{ total: 3 }]]);

  const res = mockRes();
  await getPlayerConversionProgress({ gamePlayer: { player_id: 7 } }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.total_saplings_sponsored).toBe(3);
  expect(body.coin_balance).toBe(8500);
  expect(body.progress_to_next_sapling).toBe(8500);

  // 12,000 less 8,500 is what the panel shows as still needed
  expect(body.coins_per_sapling - body.progress_to_next_sapling).toBe(3500);
  expect(body.progress_percent).toBe(71);
  expect(body.total_coins_converted).toBe(36000);
});

test('CASE-064 (b): the trees verified as planted come from approved reports', async () => {
  db.query
    .mockResolvedValueOnce([[{ total: 140 }]])
    .mockResolvedValueOnce([[{ total: 96 }]])
    .mockResolvedValueOnce([[{ total: 4820.5 }]])
    .mockResolvedValueOnce([[{ count: 3 }]]);

  const res = mockRes();
  await getHeroStats({}, res);

  const body = res.json.mock.calls[0][0];
  expect(body.treesPlanted).toBe(140);
  expect(body.treesSponsored).toBe(96);

  // sponsored is a promise, planted is a fact: the two are counted from
  // different tables and never merged
  expect(db.query.mock.calls[0][0]).toContain('planting_reports');
  expect(db.query.mock.calls[1][0]).toContain('sponsorships');
});

test('CASE-064 (c): the panel is told how many funded saplings are left to claim', async () => {
  db.query
    .mockResolvedValueOnce([[{ setting_id: 3, coins_per_sapling: 12000, is_active: 1 }]])
    .mockResolvedValueOnce([[{ revenue: 260, allocated: 0, sponsored: 6,
        operating_percent: 10, sapling_cost: 25 }]]);

  const res = mockRes();
  await getConversionRate({}, res);

  expect(res.json.mock.calls[0][0].saplings_available).toBe(3);
});
