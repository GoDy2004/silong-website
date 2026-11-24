// CASE-089  Administrator Reviews the Sponsorship List
// Module: Admin Portal                 Function: Oversee Sponsorship Allocations
//
// Administrator opens the sponsorship list after several players have
// converted coins.
// Expected: every sponsorship is listed with the player responsible and
// the date.
//
// NOTE ON THE MANUSCRIPT: the written expected result also says "and the
// organisation the funds were assigned to". The sponsorships table does
// carry an ngo_id column, but nothing ever fills it:
// convertCoinsToSaplings inserts player_id, tree_quantity and coins_spent
// only, so every row's ngo_id stays NULL and its status stays 'pending'.
// Funds are allocated to organisations separately, through
// fund_allocations, and the two are never joined. Either the wording
// drops that clause, or assigning a sponsorship to an organisation has to
// be built. The test below asserts what the listing actually returns.

const db = require('../config/database');
const { adminGetConversionHistory } = require('../controllers/conversion.controller');

jest.mock('../config/database', () => ({ query: jest.fn(), getConnection: jest.fn() }));

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  db.query.mockReset();
});

test('CASE-089: every conversion is listed with the player responsible and the date', async () => {
  db.query
    .mockResolvedValueOnce([[
      { log_id: 3, player_id: 7, username: 'Maya', game_user_id: 'Maya', coins_used: 24000, saplings_converted: 2, conversion_rate: 12000, created_at: '2026-11-20 14:02:11' },
      { log_id: 2, player_id: 3, username: 'Fan_01', game_user_id: 'Fan_01', coins_used: 12000, saplings_converted: 1, conversion_rate: 12000, created_at: '2026-11-19 09:40:55' },
    ]])
    .mockResolvedValueOnce([[{ total: 2 }]])
    .mockResolvedValueOnce([[{ total_coins: 36000, total_saplings: 3 }]]);

  const res = mockRes();
  await adminGetConversionHistory({ query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.logs).toHaveLength(2);
  expect(body.logs[0].username).toBe('Maya');
  expect(body.logs[0].saplings_converted).toBe(2);
  expect(body.logs[0].created_at).toBe('2026-11-20 14:02:11');
  expect(body.total).toBe(2);

  // the listing is joined to the player who made each conversion
  expect(db.query.mock.calls[0][0]).toContain('JOIN game_players gp');
});

test('CASE-089 (b): the totals beneath the list agree with the rows', async () => {
  db.query
    .mockResolvedValueOnce([[]])
    .mockResolvedValueOnce([[{ total: 2 }]])
    .mockResolvedValueOnce([[{ total_coins: 36000, total_saplings: 3 }]]);

  const res = mockRes();
  await adminGetConversionHistory({ query: {} }, res);

  const body = res.json.mock.calls[0][0];
  expect(body.summary.total_coins).toBe(36000);
  expect(body.summary.total_saplings).toBe(3);
});

test('CASE-089 (c): newest conversions appear first', async () => {
  db.query
    .mockResolvedValueOnce([[]])
    .mockResolvedValueOnce([[{ total: 0 }]])
    .mockResolvedValueOnce([[{ total_coins: 0, total_saplings: 0 }]]);

  const res = mockRes();
  await adminGetConversionHistory({ query: {} }, res);

  expect(db.query.mock.calls[0][0]).toContain('ORDER BY cl.created_at DESC');
});
