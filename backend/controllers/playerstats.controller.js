const db = require('../config/database');

const getPlayerStatistics = async (req, res) => {
  try {
    const player_id = req.gamePlayer.player_id;

    // Ensure stats row exists
    await db.query(
      'INSERT IGNORE INTO player_statistics (player_id) VALUES (?)', [player_id]
    );

    const [[stats]] = await db.query(
      'SELECT * FROM player_statistics WHERE player_id = ?', [player_id]
    );
    const [[wallet]] = await db.query(
      'SELECT coin_balance FROM player_wallets WHERE player_id = ?', [player_id]
    );
    const [[rank]] = await db.query(`
      SELECT pr.*, rd.rank_name, rd.rank_level, rd.color, rd.icon,
        (SELECT rd2.rank_name FROM rank_definitions rd2 WHERE rd2.rank_level = rd.rank_level + 1) as next_rank,
        (SELECT rd2.min_saplings FROM rank_definitions rd2 WHERE rd2.rank_level = rd.rank_level + 1) as next_min_saplings
      FROM player_ranks pr
      JOIN rank_definitions rd ON pr.rank_id = rd.rank_id
      WHERE pr.player_id = ?
    `, [player_id]);

    // Get leaderboard position
    const [[pos]] = await db.query(`
      SELECT COUNT(*) + 1 as position FROM (
        SELECT player_id, COALESCE(SUM(tree_quantity), 0) as saplings
        FROM sponsorships GROUP BY player_id
      ) ranked
      WHERE ranked.saplings > (
        SELECT COALESCE(SUM(tree_quantity), 0) FROM sponsorships WHERE player_id = ?
      )
    `, [player_id]);

    // Conversion info
    const [[setting]] = await db.query(
      'SELECT coins_per_sapling FROM conversion_settings WHERE is_active = 1 ORDER BY setting_id DESC LIMIT 1'
    );
    const rate = setting?.coins_per_sapling || 12000;
    const balance = wallet?.coin_balance || 0;

    // Achievement count
    const [[achCount]] = await db.query(
      'SELECT COUNT(*) as count FROM player_achievements WHERE player_id = ?', [player_id]
    );
    const [[badgeCount]] = await db.query(
      'SELECT COUNT(*) as count FROM player_badges WHERE player_id = ?', [player_id]
    );

    res.json({
      player_id,
      coin_balance: balance,
      coins_per_sapling: rate,
      progress_to_next_sapling: balance % rate,
      progress_percent: Math.round(((balance % rate) / rate) * 100),
      can_afford_saplings: Math.floor(balance / rate),
      stats: stats || {},
      rank: rank || { rank_name: 'Seedling', rank_level: 1 },
      leaderboard_position: pos.position,
      achievement_count: achCount.count,
      badge_count: badgeCount.count
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch player statistics' });
  }
};

const updatePlayerStats = async (req, res) => {
  try {
    const player_id = req.gamePlayer.player_id;
    const {
      leaves_collected = 0, leaves_sold = 0, trees_watered = 0,
      coins_earned = 0
    } = req.body;

    await db.query(`
      INSERT INTO player_statistics (player_id, total_leaves_collected, total_leaves_sold, total_trees_watered, total_coins_earned)
      VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        total_leaves_collected = total_leaves_collected + ?,
        total_leaves_sold = total_leaves_sold + ?,
        total_trees_watered = total_trees_watered + ?,
        total_coins_earned = total_coins_earned + ?
    `, [player_id, leaves_collected, leaves_sold, trees_watered, coins_earned,
        leaves_collected, leaves_sold, trees_watered, coins_earned]);

    // Update weekly task progress
    const notifService = require('../services/notification.service');
    if (leaves_collected > 0) {
      await notifService.updateWeeklyTaskProgress(player_id, 'collect_leaves', leaves_collected);
      const [[total]] = await db.query('SELECT total_leaves_collected FROM player_statistics WHERE player_id = ?', [player_id]);
      await notifService.checkAchievements(player_id, 'collect_leaves', parseInt(total.total_leaves_collected));
    }
    if (leaves_sold > 0) {
      await notifService.updateWeeklyTaskProgress(player_id, 'sell_leaves', leaves_sold);
      const [[total]] = await db.query('SELECT total_leaves_sold FROM player_statistics WHERE player_id = ?', [player_id]);
      await notifService.checkAchievements(player_id, 'sell_leaves', parseInt(total.total_leaves_sold));
    }
    if (trees_watered > 0) {
      await notifService.updateWeeklyTaskProgress(player_id, 'water_trees', trees_watered);
      const [[total]] = await db.query('SELECT total_trees_watered FROM player_statistics WHERE player_id = ?', [player_id]);
      await notifService.checkAchievements(player_id, 'water_trees', parseInt(total.total_trees_watered));
    }
    if (coins_earned > 0) {
      const [[total]] = await db.query('SELECT total_coins_earned FROM player_statistics WHERE player_id = ?', [player_id]);
      await notifService.checkAchievements(player_id, 'earn_coins', parseInt(total.total_coins_earned));
    }

    res.json({ message: 'Stats updated' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update stats' });
  }
};

// Admin overview of all player stats
const adminGetPlayerStats = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    const [players] = await db.query(`
      SELECT gp.player_id, gp.username, gp.game_user_id,
        COALESCE(pw.coin_balance, 0) as coin_balance,
        COALESCE(ps.total_leaves_collected, 0) as leaves_collected,
        COALESCE(ps.total_saplings_sponsored, 0) as saplings_sponsored,
        COALESCE(ps.total_coins_converted, 0) as coins_converted,
        COALESCE(ps.total_ads_watched, 0) as ads_watched,
        rd.rank_name,
        gp.created_at
      FROM game_players gp
      LEFT JOIN player_wallets pw ON gp.player_id = pw.player_id
      LEFT JOIN player_statistics ps ON gp.player_id = ps.player_id
      LEFT JOIN player_ranks pr ON gp.player_id = pr.player_id
      LEFT JOIN rank_definitions rd ON pr.rank_id = rd.rank_id
      ORDER BY saplings_sponsored DESC, coins_converted DESC
      LIMIT ? OFFSET ?
    `, [parseInt(limit), offset]);
    const [[{ total }]] = await db.query('SELECT COUNT(*) as total FROM game_players');
    res.json({ players, total });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch player stats' });
  }
};

module.exports = { getPlayerStatistics, updatePlayerStats, adminGetPlayerStats };
