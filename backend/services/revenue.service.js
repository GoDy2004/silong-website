const db = require('../config/database');

// ============================================================
//  SILONG — REVENUE COMPUTATION
//
//  Two income streams, computed differently:
//
//    COIN PURCHASES  exact. The player paid a real amount via GCash and
//                    an admin verified the reference number, so the
//                    figure is recorded as-is on approval.
//
//    ADVERTISEMENTS  estimated. Ad networks pay per thousand impressions
//                    (eCPM), so one ad is worth eCPM / 1000. Only ads
//                    that passed the anti-cheat checks count — a rate
//                    limit or cooldown violation earns nothing, which
//                    matches how real networks treat invalid traffic.
//
//  Every rate lives in revenue_settings so an administrator can change
//  it without a code deploy, and so the paper can state where the
//  numbers come from.
// ============================================================

// Every key an admin is allowed to change must appear here — updateSetting
// whitelists against it, so a setting missing from DEFAULTS is a setting
// that can never be edited through the API.
//
// allocation_percent and operating_percent are one split of the same
// money, not two independent dials. They should always add to 100:
// 90% buys saplings, 10% pays for hosting and fees.
const DEFAULTS = {
  ad_ecpm_php: 35.0,
  allocation_percent: 90.0,
  operating_percent: 10.0,
  sapling_cost_php: 25.0,
  hosting_cost_usd_monthly: 5.0,
  usd_to_php: 62.79
};

/** Reads all rates, falling back to DEFAULTS if a row is missing. */
const getSettings = async () => {
  try {
    const [rows] = await db.query('SELECT setting_key, setting_value FROM revenue_settings');
    const settings = { ...DEFAULTS };
    for (const r of rows) {
      settings[r.setting_key] = parseFloat(r.setting_value);
    }
    return settings;
  } catch (err) {
    console.error('Revenue settings unavailable, using defaults:', err.message);
    return { ...DEFAULTS };
  }
};

/**
 * Revenue earned by ONE valid rewarded ad impression.
 *   eCPM is "earnings per mille" — per 1,000 impressions.
 *   revenue_per_ad = eCPM / 1000
 * At an eCPM of PHP 35.00 that is PHP 0.035 per ad.
 */
const revenuePerAd = (ecpm) => ecpm / 1000;

/**
 * Records the revenue earned by a single valid ad watch.
 * Called from logAdWatch AFTER the anti-cheat checks pass, so invalid
 * impressions never generate income.
 *
 * Individual amounts are tiny (about 3.5 centavos), which is correct:
 * ad revenue is a volume business, and summing real rows is more honest
 * than an admin typing a round number into a form once a month.
 */
const recordAdRevenue = async (player_id, ad_log_id = null) => {
  try {
    const settings = await getSettings();
    const amount = revenuePerAd(settings.ad_ecpm_php);

    await db.query(
      `INSERT INTO revenue_records (source, amount, description, reference_id)
       VALUES ('advertisement', ?, ?, ?)`,
      [
        amount.toFixed(4),
        `Rewarded ad impression (eCPM PHP ${settings.ad_ecpm_php.toFixed(2)})`,
        ad_log_id
      ]
    );

    return amount;
  } catch (err) {
    // Never fail the player's ad reward because bookkeeping failed.
    console.error('Ad revenue record failed:', err.message);
    return 0;
  }
};

/**
 * Full revenue picture for the admin dashboard and the public portal.
 *
 *   total            = ads + coin purchases
 *   operating        = total * operating_percent / 100
 *   allocated        = total - operating
 *   saplings_funded  = floor(allocated / sapling_cost_php)
 *
 * The operating slice comes off BOTH sources, not just one. Hosting has
 * to be paid whether this month's money came from ads or from coin
 * purchases, and taking it from one stream only would make the figure
 * depend on the mix rather than on the bill.
 *
 * "Funded" is deliberately separate from "sponsored". Sponsored counts
 * what players converted their coins into; funded is what the money
 * could actually pay for. If funded is lower than sponsored, the
 * platform has promised more trees than its revenue covers — which is
 * exactly the number an administrator needs to see.
 */
const getRevenueSummary = async (from = null, to = null) => {
  const settings = await getSettings();

  const where = [];
  const params = [];
  if (from) { where.push('created_at >= ?'); params.push(from); }
  if (to)   { where.push('created_at <= ?'); params.push(to); }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [bySource] = await db.query(
    `SELECT source, COALESCE(SUM(amount), 0) AS total, COUNT(*) AS entries
     FROM revenue_records ${whereSql} GROUP BY source`,
    params
  );

  // Every source that can appear in revenue_records must be listed here.
  // A source missing from this object still gets a key from the loop below
  // and is still counted in `total`, but it is left out of the returned
  // `revenue` object — and then the public portal shows a total larger
  // than the sum of the sources printed beside it, with nothing to explain
  // the gap. That is exactly what happened when donations were added.
  const breakdown = { advertisement: 0, coin_purchase: 0, sponsorship: 0 };
  const counts = { advertisement: 0, coin_purchase: 0, sponsorship: 0 };
  for (const row of bySource) {
    breakdown[row.source] = parseFloat(row.total);
    counts[row.source] = row.entries;
  }

  const total = Object.values(breakdown).reduce((a, b) => a + b, 0);

  // Derive the sapling share by subtracting the operating slice rather
  // than multiplying by allocation_percent. If the two settings ever
  // drift apart (someone edits one and forgets the other), subtraction
  // still accounts for every peso; multiplying by both would silently
  // lose or invent money.
  const operating = total * (settings.operating_percent / 100);
  const allocated = total - operating;
  const saplingsFunded = Math.floor(allocated / settings.sapling_cost_php);

  const hostingMonthlyPhp = settings.hosting_cost_usd_monthly * settings.usd_to_php;
  const hostingMonthsCovered = hostingMonthlyPhp > 0
    ? operating / hostingMonthlyPhp
    : null;
  // The revenue per month at which the slice starts paying for hosting by
  // itself. Below it, someone is covering the difference out of pocket.
  const breakEvenMonthlyPhp = settings.operating_percent > 0
    ? hostingMonthlyPhp / (settings.operating_percent / 100)
    : null;

  // How many saplings players have actually claimed through gameplay.
  const [[sponsored]] = await db.query(
    'SELECT COALESCE(SUM(tree_quantity), 0) AS n FROM sponsorships'
  );
  const [[planted]] = await db.query(
    `SELECT COALESCE(SUM(tree_quantity), 0) AS n FROM sponsorships WHERE status = 'planted'`
  );

  // Valid vs rejected ad impressions, for the anti-cheat report.
  const [[ads]] = await db.query(`
    SELECT
      COUNT(*) AS total_impressions,
      SUM(cooldown_violation = 0 AND rate_limit_violation = 0) AS valid_impressions,
      SUM(cooldown_violation = 1 OR rate_limit_violation = 1) AS rejected_impressions
    FROM advertisement_logs
  `);

  return {
    settings: {
      ad_ecpm_php: settings.ad_ecpm_php,
      revenue_per_ad_php: parseFloat(revenuePerAd(settings.ad_ecpm_php).toFixed(4)),
      allocation_percent: settings.allocation_percent,
      operating_percent: settings.operating_percent,
      sapling_cost_php: settings.sapling_cost_php
    },
    revenue: {
      advertisement: parseFloat(breakdown.advertisement.toFixed(2)),
      coin_purchase: parseFloat(breakdown.coin_purchase.toFixed(2)),
      sponsorship: parseFloat(breakdown.sponsorship.toFixed(2)),
      total: parseFloat(total.toFixed(2))
    },
    entries: counts,
    allocation: {
      percent: settings.allocation_percent,
      allocated_php: parseFloat(allocated.toFixed(2)),
      retained_php: parseFloat(operating.toFixed(2)),
      sapling_cost_php: settings.sapling_cost_php,
      saplings_funded: saplingsFunded
    },
    // What the retained slice is actually for. Published so the
    // transparency page can say "10% kept for running costs" and then
    // show the running cost, instead of asking people to take it on faith.
    operating: {
      percent: settings.operating_percent,
      slice_php: parseFloat(operating.toFixed(2)),
      hosting_usd_monthly: settings.hosting_cost_usd_monthly,
      usd_to_php: settings.usd_to_php,
      hosting_php_monthly: parseFloat(hostingMonthlyPhp.toFixed(2)),
      hosting_months_covered: hostingMonthsCovered === null
        ? null : parseFloat(hostingMonthsCovered.toFixed(2)),
      break_even_revenue_php_monthly: breakEvenMonthlyPhp === null
        ? null : parseFloat(breakEvenMonthlyPhp.toFixed(2))
    },
    saplings: {
      sponsored_by_players: parseInt(sponsored.n),
      confirmed_planted: parseInt(planted.n),
      funded_by_revenue: saplingsFunded,
      // Positive means revenue covers every promise made so far.
      coverage: saplingsFunded - parseInt(sponsored.n)
    },
    advertisements: {
      total_impressions: parseInt(ads.total_impressions || 0),
      valid_impressions: parseInt(ads.valid_impressions || 0),
      rejected_impressions: parseInt(ads.rejected_impressions || 0)
    }
  };
};

/** Updates one rate. Admin only; the caller writes the audit entry. */
const updateSetting = async (key, value, admin_id) => {
  if (!Object.prototype.hasOwnProperty.call(DEFAULTS, key)) {
    throw new Error(`Unknown revenue setting: ${key}`);
  }
  const num = parseFloat(value);
  if (!isFinite(num) || num < 0) {
    throw new Error('Value must be a non-negative number');
  }
  await db.query(
    `INSERT INTO revenue_settings (setting_key, setting_value, updated_by)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
    [key, num, admin_id || null]
  );
  return num;
};

module.exports = {
  getSettings,
  revenuePerAd,
  recordAdRevenue,
  getRevenueSummary,
  updateSetting
};