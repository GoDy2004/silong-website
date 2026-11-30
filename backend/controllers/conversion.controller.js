const db = require('../config/database');
const notifService = require('../services/notification.service');

/**
 * How many more saplings current revenue can honestly pay for.
 *
 * A sponsorship is a promise that a real tree gets planted, and the promise
 * is only good if revenue covers it. "Funded" is derived the same way
 * revenue.service.js derives it -- total revenue minus the operating slice,
 * divided by the cost of a sapling -- so the two never disagree. "Sponsored"
 * is what players have already been promised.
 *
 * The operating slice is SUBTRACTED rather than the total multiplied by the
 * allocation percentage, so that every peso is accounted for even if an
 * administrator ever edits one percentage and forgets the other.
 */
const saplingsStillFunded = async (conn = db) => {
  const [[row]] = await conn.query(`
    SELECT
      (SELECT COALESCE(SUM(amount), 0) FROM revenue_records)      AS revenue,
      (SELECT COALESCE(SUM(amount), 0) FROM fund_allocations)     AS allocated,
      (SELECT COALESCE(SUM(tree_quantity), 0) FROM sponsorships)  AS sponsored,
      COALESCE((SELECT setting_value FROM revenue_settings
                WHERE setting_key = 'operating_percent'), 10)     AS operating_percent,
      COALESCE((SELECT setting_value FROM revenue_settings
                WHERE setting_key = 'sapling_cost_php'), 25)      AS sapling_cost
  `);

  const revenue = Number(row.revenue) || 0;
  const allocated = Number(row.allocated) || 0;
  const sponsored = Number(row.sponsored) || 0;
  const cost = Number(row.sapling_cost) || 25;
  const earmarked = revenue * (1 - (Number(row.operating_percent) || 10) / 100);

  // A sponsorship promises a tree; an allocation pays for one. They are two
  // stages of the SAME peso, not two separate drains, so the larger of the
  // two is what has actually been spoken for.
  //
  // Subtracting both would charge every sponsorship twice -- once when the
  // player makes it and again when the money reaches the NGO -- and
  // sponsorship would close long before the money ran out. Taking only the
  // committed figure would miss money paid to an NGO over and above the
  // trees players asked for.
  const committed = sponsored * cost;
  const spokenFor = Math.max(committed, allocated);

  const availablePhp = earmarked - spokenFor;
  const funded = Math.floor(earmarked / cost);

  return {
    funded,
    sponsored,
    allocated,
    committed_php: parseFloat(committed.toFixed(2)),
    earmarked_php: parseFloat(earmarked.toFixed(2)),
    available_php: parseFloat(Math.max(0, availablePhp).toFixed(2)),
    remaining: Math.max(0, Math.floor(availablePhp / cost))
  };
};

// ============ PUBLIC / GAME ============

const getConversionRate = async (req, res) => {
  try {
    const [[setting]] = await db.query(
      'SELECT * FROM conversion_settings WHERE is_active = 1 ORDER BY setting_id DESC LIMIT 1'
    );
    // saplings_available lets the game show the limit up front instead of
    // letting a player tap Sponsor and only then be refused.
    const funding = await saplingsStillFunded();
    res.json({
      ...(setting || { coins_per_sapling: 12000, is_active: true }),
      saplings_available: funding.remaining,
      saplings_funded: funding.funded,
      saplings_sponsored: funding.sponsored,
      funds_available_php: funding.available_php
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch conversion rate' });
  }
};

const getPlayerConversionProgress = async (req, res) => {
  try {
    const player_id = req.gamePlayer.player_id;

    const [[setting]] = await db.query(
      'SELECT coins_per_sapling FROM conversion_settings WHERE is_active = 1 ORDER BY setting_id DESC LIMIT 1'
    );
    const rate = setting?.coins_per_sapling || 12000;

    const [[wallet]] = await db.query(
      'SELECT coin_balance FROM player_wallets WHERE player_id = ?', [player_id]
    );
    const [[stats]] = await db.query(
      'SELECT total_coins_converted, total_saplings_sponsored FROM player_statistics WHERE player_id = ?',
      [player_id]
    );
    const [[sponsored]] = await db.query(
      'SELECT COALESCE(SUM(tree_quantity), 0) as total FROM sponsorships WHERE player_id = ?', [player_id]
    );

    const balance = wallet?.coin_balance || 0;
    const converted = stats?.total_coins_converted || 0;
    const saplings = parseInt(sponsored.total);
    const progressToNext = balance % rate;
    const canAfford = Math.floor(balance / rate);

    res.json({
      coin_balance: balance,
      coins_per_sapling: rate,
      progress_to_next_sapling: progressToNext,
      progress_percent: Math.round((progressToNext / rate) * 100),
      can_afford_saplings: canAfford,
      total_coins_converted: parseInt(converted),
      total_saplings_sponsored: saplings
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch conversion progress' });
  }
};

// Sponsor saplings via conversion (game-triggered).
//
// The player now chooses WHICH reforestation project the saplings go to.
// project_id is required: the game shows the admin-created projects when
// Sponsor Sapling is pressed, and a sponsorship that names no project would
// be a tree with no place to be planted.
const convertCoinsToSaplings = async (req, res) => {
  try {
    const sapling_count = parseInt(req.body.sapling_count, 10);
    const project_id = parseInt(req.body.project_id, 10);
    const player_id = req.gamePlayer.player_id;
    if (!Number.isInteger(sapling_count) || sapling_count < 1) {
      return res.status(400).json({ error: 'sapling_count must be at least 1' });
    }
    if (!Number.isInteger(project_id)) {
      return res.status(400).json({
        error: 'Choose a reforestation project to support.',
        code: 'PROJECT_REQUIRED'
      });
    }

    const [[setting]] = await db.query(
      'SELECT coins_per_sapling FROM conversion_settings WHERE is_active = 1 ORDER BY setting_id DESC LIMIT 1'
    );
    const rate = setting?.coins_per_sapling || 12000;
    const totalCost = rate * sapling_count;

    // FUNDING GATE.
    //
    // Refuses a sponsorship that revenue cannot pay for. Without this the
    // game can promise more trees than SILONG can buy, which is the one
    // claim the whole project rests on.
    const funding = await saplingsStillFunded();
    if (sapling_count > funding.remaining) {
      return res.status(409).json({
        error: funding.remaining === 0
          ? 'Every funded sapling has been claimed for now. More open up as SILONG receives revenue.'
          : `Only ${funding.remaining} funded sapling${funding.remaining === 1 ? '' : 's'} left right now.`,
        code: 'FUNDING_LIMIT',
        saplings_available: funding.remaining,
        requested: sapling_count
      });
    }

    const conn = await db.getConnection();
    let project;
    let projectFilled = false;
    let sponsorId;
    try {
      await conn.beginTransaction();

      // Lock the project row, so two players sponsoring the last sapling at
      // the same moment cannot both get it.
      const [[proj]] = await conn.query(
        'SELECT * FROM reforestation_projects WHERE project_id = ? FOR UPDATE', [project_id]
      );
      if (!proj || proj.status !== 'active' ||
          (proj.end_date && new Date(proj.end_date) < new Date(new Date().toDateString()))) {
        await conn.rollback();
        return res.status(409).json({
          error: 'That project is no longer accepting sponsorships. Please choose another one.',
          code: 'PROJECT_UNAVAILABLE'
        });
      }
      const [[{ sponsored }]] = await conn.query(
        'SELECT COALESCE(SUM(tree_quantity), 0) AS sponsored FROM sponsorships WHERE project_id = ?',
        [project_id]
      );
      const projectRemaining = proj.target_saplings - Number(sponsored);
      if (sapling_count > projectRemaining) {
        await conn.rollback();
        return res.status(409).json({
          error: projectRemaining <= 0
            ? 'That project just reached its goal. Please choose another one.'
            : `That project only needs ${projectRemaining} more sapling${projectRemaining === 1 ? '' : 's'}.`,
          code: 'PROJECT_FULL',
          project_remaining: Math.max(0, projectRemaining)
        });
      }
      project = proj;

      // Lock the wallet too: the balance is checked and spent in one step.
      const [[wallet]] = await conn.query(
        'SELECT coin_balance FROM player_wallets WHERE player_id = ? FOR UPDATE', [player_id]
      );
      if (!wallet || wallet.coin_balance < totalCost) {
        await conn.rollback();
        return res.status(400).json({
          error: 'Insufficient coins',
          required: totalCost,
          current: wallet?.coin_balance || 0
        });
      }

      // Deduct coins
      await conn.query(
        'UPDATE player_wallets SET coin_balance = coin_balance - ? WHERE player_id = ?',
        [totalCost, player_id]
      );

      // Log transaction
      await conn.query(
        'INSERT INTO wallet_transactions (player_id, transaction_type, amount, description) VALUES (?, "debit", ?, ?)',
        [player_id, totalCost, `Sponsored ${sapling_count} sapling(s) for "${proj.title}"`]
      );

      // Log conversion
      await conn.query(
        'INSERT INTO coin_conversion_logs (player_id, coins_used, saplings_converted, conversion_rate) VALUES (?, ?, ?, ?)',
        [player_id, totalCost, sapling_count, rate]
      );

      // Create sponsorship record, tied to the project and its NGO
      const [sponsor] = await conn.query(
        'INSERT INTO sponsorships (player_id, tree_quantity, coins_spent, ngo_id, project_id) VALUES (?, ?, ?, ?, ?)',
        [player_id, sapling_count, totalCost, proj.ngo_id || null, project_id]
      );
      sponsorId = sponsor.insertId;

      // The last sapling closes the project to further sponsorship.
      if (sapling_count >= projectRemaining) {
        await conn.query(
          "UPDATE reforestation_projects SET status = 'completed' WHERE project_id = ?", [project_id]
        );
        projectFilled = true;
      }

      // Update player statistics
      await conn.query(`
        INSERT INTO player_statistics (player_id, total_coins_converted, total_saplings_sponsored, total_coins_spent)
        VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          total_coins_converted = total_coins_converted + ?,
          total_saplings_sponsored = total_saplings_sponsored + ?,
          total_coins_spent = total_coins_spent + ?
      `, [player_id, totalCost, sapling_count, totalCost, totalCost, sapling_count, totalCost]);

      // Update player_ranks aggregate
      await conn.query(`
        INSERT INTO player_ranks (player_id, rank_id, total_saplings_sponsored, total_coins_contributed)
        VALUES (?, 1, ?, ?)
        ON DUPLICATE KEY UPDATE
          total_saplings_sponsored = total_saplings_sponsored + ?,
          total_coins_contributed = total_coins_contributed + ?
      `, [player_id, sapling_count, totalCost, sapling_count, totalCost]);

      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    // Post-commit: achievements, tasks, notifications, rank update
    const [[totalSponsored]] = await db.query(
      'SELECT COALESCE(SUM(tree_quantity), 0) as total FROM sponsorships WHERE player_id = ?', [player_id]
    );
    const [[totalCoins]] = await db.query(
      'SELECT COALESCE(SUM(coins_spent), 0) as total FROM sponsorships WHERE player_id = ?', [player_id]
    );

    await notifService.checkAchievements(player_id, 'sponsor_saplings', parseInt(totalSponsored.total));
    await notifService.checkAchievements(player_id, 'sponsor_coins', parseInt(totalCoins.total));
    await notifService.updateWeeklyTaskProgress(player_id, 'sponsor_sapling', sapling_count);
    await notifService.updatePlayerRank(player_id);
    await notifService.create(
      player_id, 'sponsorship_completed',
      `You sponsored ${sapling_count} real sapling(s)!`,
      `${totalCost.toLocaleString()} coins went to "${project.title}". Your saplings will be planted by our NGO partners.`,
      sponsorId, 'sponsorship'
    );

    res.json({
      message: 'Conversion successful!',
      saplings_sponsored: sapling_count,
      coins_used: totalCost,
      sponsorship_id: sponsorId,
      project_id,
      project_title: project.title,
      project_completed: projectFilled
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Conversion failed' });
  }
};

// ============ ADMIN ============

const adminGetSettings = async (req, res) => {
  try {
    const [settings] = await db.query(
      'SELECT cs.*, u.username as updated_by_name FROM conversion_settings cs LEFT JOIN users u ON cs.updated_by = u.id ORDER BY cs.setting_id DESC LIMIT 5'
    );
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
};

const adminUpdateRate = async (req, res) => {
  try {
    const { coins_per_sapling, description } = req.body;
    if (!coins_per_sapling || coins_per_sapling < 1) {
      return res.status(400).json({ error: 'coins_per_sapling must be at least 1' });
    }
    // Deactivate old settings
    await db.query('UPDATE conversion_settings SET is_active = 0');
    // Insert new setting
    await db.query(
      'INSERT INTO conversion_settings (coins_per_sapling, is_active, description, updated_by) VALUES (?, 1, ?, ?)',
      [coins_per_sapling, description || null, req.user.id]
    );

    const audit = require('../services/audit.service');
    await audit.log('CONVERSION_RATE_CHANGED', req.user.id, { coins_per_sapling }, req.ip);

    res.json({ message: 'Conversion rate updated', coins_per_sapling });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update rate' });
  }
};

const adminGetConversionHistory = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    const [logs] = await db.query(`
      SELECT cl.*, gp.username, gp.game_user_id
      FROM coin_conversion_logs cl
      JOIN game_players gp ON cl.player_id = gp.player_id
      ORDER BY cl.created_at DESC
      LIMIT ? OFFSET ?
    `, [parseInt(limit), offset]);
    const [[{ total }]] = await db.query('SELECT COUNT(*) as total FROM coin_conversion_logs');

    const [[summary]] = await db.query(`
      SELECT COALESCE(SUM(coins_used), 0) as total_coins,
             COALESCE(SUM(saplings_converted), 0) as total_saplings
      FROM coin_conversion_logs
    `);
    res.json({ logs, total, summary });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch history' });
  }
};

const adminGetAdLimits = async (req, res) => {
  try {
    const [limits] = await db.query('SELECT * FROM advertisement_limits ORDER BY limit_id');
    res.json(limits);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch ad limits' });
  }
};

const adminUpdateAdLimit = async (req, res) => {
  try {
    const { limit_value, is_active } = req.body;
    await db.query(
      'UPDATE advertisement_limits SET limit_value = ?, is_active = ?, updated_by = ? WHERE limit_id = ?',
      [limit_value, is_active, req.user.id, req.params.id]
    );
    res.json({ message: 'Ad limit updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update' });
  }
};

module.exports = {
  getConversionRate, getPlayerConversionProgress, convertCoinsToSaplings,
  adminGetSettings, adminUpdateRate, adminGetConversionHistory,
  adminGetAdLimits, adminUpdateAdLimit
};
