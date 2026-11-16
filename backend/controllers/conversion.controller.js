const db = require('../config/database');
const notifService = require('../services/notification.service');

// ============ PUBLIC / GAME ============

const getConversionRate = async (req, res) => {
  try {
    const [[setting]] = await db.query(
      'SELECT * FROM conversion_settings WHERE is_active = 1 ORDER BY setting_id DESC LIMIT 1'
    );
    res.json(setting || { coins_per_sapling: 12000, is_active: true });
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

// Sponsor saplings via conversion (game-triggered)
const convertCoinsToSaplings = async (req, res) => {
  try {
    const { sapling_count } = req.body;
    const player_id = req.gamePlayer.player_id;
    if (!sapling_count || sapling_count < 1) {
      return res.status(400).json({ error: 'sapling_count must be at least 1' });
    }

    const [[setting]] = await db.query(
      'SELECT coins_per_sapling FROM conversion_settings WHERE is_active = 1 ORDER BY setting_id DESC LIMIT 1'
    );
    const rate = setting?.coins_per_sapling || 12000;
    const totalCost = rate * sapling_count;

    const [[wallet]] = await db.query(
      'SELECT coin_balance FROM player_wallets WHERE player_id = ?', [player_id]
    );
    if (!wallet || wallet.coin_balance < totalCost) {
      return res.status(400).json({
        error: 'Insufficient coins',
        required: totalCost,
        current: wallet?.coin_balance || 0
      });
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Deduct coins
      await conn.query(
        'UPDATE player_wallets SET coin_balance = coin_balance - ? WHERE player_id = ?',
        [totalCost, player_id]
      );

      // Log transaction
      await conn.query(
        'INSERT INTO wallet_transactions (player_id, transaction_type, amount, description) VALUES (?, "debit", ?, ?)',
        [player_id, totalCost, `Converted ${totalCost} coins → ${sapling_count} sapling(s)`]
      );

      // Log conversion
      await conn.query(
        'INSERT INTO coin_conversion_logs (player_id, coins_used, saplings_converted, conversion_rate) VALUES (?, ?, ?, ?)',
        [player_id, totalCost, sapling_count, rate]
      );

      // Create sponsorship record
      const [sponsor] = await conn.query(
        'INSERT INTO sponsorships (player_id, tree_quantity, coins_spent) VALUES (?, ?, ?)',
        [player_id, sapling_count, totalCost]
      );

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
        `${totalCost.toLocaleString()} coins converted. Your saplings will be planted by our NGO partners.`,
        sponsor.insertId, 'sponsorship'
      );

      res.json({
        message: 'Conversion successful!',
        saplings_sponsored: sapling_count,
        coins_used: totalCost,
        sponsorship_id: sponsor.insertId
      });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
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
