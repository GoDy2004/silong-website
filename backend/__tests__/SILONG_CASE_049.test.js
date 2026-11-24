// CASE-049  Impact Panel While No Funded Sapling Is Available
// Module: Sponsorship and Conversion   Function: Funding Limit
//
// Player opens the impact panel while holding enough coins but while no
// funded sapling is available.
// Expected: the panel can show the sponsor button as unavailable and say
// the sponsorship is waiting for funding -- which it can only do because
// the rate reply carries the number still available, rather than the game
// finding out by being refused after tapping.

const db = require('../config/database');
const { getConversionRate } = require('../controllers/conversion.controller');

jest.mock('../config/database', () => ({ query: jest.fn() }));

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

test('CASE-049: the rate reply reports nothing available when every funded sapling is claimed', async () => {
  db.query
    .mockResolvedValueOnce([[{ setting_id: 3, coins_per_sapling: 12000, is_active: 1 }]])
    .mockResolvedValueOnce([[{ revenue: 180, allocated: 0, sponsored: 6,
        operating_percent: 10, sapling_cost: 25 }]]);

  const res = mockRes();
  await getConversionRate({}, res);

  const body = res.json.mock.calls[0][0];
  expect(body.saplings_available).toBe(0);   // the button is shown unavailable
  expect(body.saplings_funded).toBe(6);
  expect(body.saplings_sponsored).toBe(6);
  expect(body.coins_per_sapling).toBe(12000);
});

test('CASE-049 (b): the same reply reports what is available once revenue covers more', async () => {
  db.query
    .mockResolvedValueOnce([[{ setting_id: 3, coins_per_sapling: 12000, is_active: 1 }]])
    .mockResolvedValueOnce([[{ revenue: 260, allocated: 0, sponsored: 6,
        operating_percent: 10, sapling_cost: 25 }]]);

  const res = mockRes();
  await getConversionRate({}, res);

  expect(res.json.mock.calls[0][0].saplings_available).toBe(3);
});

test('CASE-049 (c): more sponsored than funded never reports a negative number', async () => {
  db.query
    .mockResolvedValueOnce([[{ setting_id: 3, coins_per_sapling: 12000, is_active: 1 }]])
    .mockResolvedValueOnce([[{ revenue: 120, allocated: 0, sponsored: 7,
        operating_percent: 10, sapling_cost: 25 }]]);

  const res = mockRes();
  await getConversionRate({}, res);

  expect(res.json.mock.calls[0][0].saplings_available).toBe(0);
});
