// CASE-050  Conversion Progress Follows the Coin Balance
// Module: Sponsorship and Conversion   Function: Conversion Progress
//
// The coin balance changes while the impact panel is open, as it does
// while a harvest is being sold.
// Expected: the progress towards the next sapling follows the balance.

const db = require('../config/database');
const { getPlayerConversionProgress } = require('../controllers/conversion.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

async function progressAtBalance(balance) {
  db.query.mockReset();
  db.query
    .mockResolvedValueOnce([[{ coins_per_sapling: 12000 }]])
    .mockResolvedValueOnce([[{ coin_balance: balance }]])
    .mockResolvedValueOnce([[{ total_coins_converted: 24000, total_saplings_sponsored: 2 }]])
    .mockResolvedValueOnce([[{ total: 2 }]]);

  const res = mockRes();
  await getPlayerConversionProgress({ gamePlayer: { player_id: 7 } }, res);
  return res.json.mock.calls[0][0];
}

test('CASE-050: progress towards the next sapling follows the balance as it rises', async () => {
  const a = await progressAtBalance(3000);
  expect(a.progress_to_next_sapling).toBe(3000);
  expect(a.progress_percent).toBe(25);
  expect(a.can_afford_saplings).toBe(0);

  // the player sells a harvest mid-panel
  const b = await progressAtBalance(9000);
  expect(b.progress_to_next_sapling).toBe(9000);
  expect(b.progress_percent).toBe(75);
  expect(b.can_afford_saplings).toBe(0);
});

test('CASE-050 (b): crossing the rate affords a sapling and the bar starts again', async () => {
  const c = await progressAtBalance(12000);
  expect(c.can_afford_saplings).toBe(1);
  expect(c.progress_to_next_sapling).toBe(0);
  expect(c.progress_percent).toBe(0);

  const d = await progressAtBalance(13500);
  expect(d.can_afford_saplings).toBe(1);
  expect(d.progress_to_next_sapling).toBe(1500);
});

test('CASE-050 (c): the sponsored total is reported alongside the progress', async () => {
  const e = await progressAtBalance(6000);
  expect(e.total_saplings_sponsored).toBe(2);
  expect(e.total_coins_converted).toBe(24000);
  expect(e.coins_per_sapling).toBe(12000);
});
