const db = require('../config/database');

// ============ GAME: Log ad watch ============

const logAdWatch = async (req, res) => {
  try {
    const player_id = req.gamePlayer.player_id;
    const ip = req.ip;

    const [limits] = await db.query(
      'SELECT * FROM advertisement_limits WHERE is_active = 1'
    );
    const cooldown = limits.find(l => l.limit_type === 'cooldown_seconds')?.limit_value || 120;
    const hourlyMax = limits.find(l => l.limit_type === 'hourly_max')?.limit_value || 5;
    const dailyMax = limits.find(l => l.limit_type === 'daily_max')?.limit_value || 20;

    let cooldown_violation = false;
    let rate_limit_violation = false;

    const [[lastAd]] = await db.query(
      'SELECT watched_at FROM advertisement_logs WHERE player_id = ? ORDER BY watched_at DESC LIMIT 1',
      [player_id]
    );
    if (lastAd) {
      const secondsSince = (Date.now() - new Date(lastAd.watched_at).getTime()) / 1000;
      if (secondsSince < cooldown) {
        cooldown_violation = true;
      }
    }

    const [[hourlyCount]] = await db.query(
      'SELECT COUNT(*) as count FROM advertisement_logs WHERE player_id = ? AND watched_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)',
      [player_id]
    );
    if (hourlyCount.count >= hourlyMax) rate_limit_violation = true;

    const [[dailyCount]] = await db.query(
      'SELECT COUNT(*) as count FROM advertisement_logs WHERE player_id = ? AND DATE(watched_at) = CURDATE()',
      [player_id]
    );
    if (dailyCount.count >= dailyMax) rate_limit_violation = true;

    // --- NEW: gameplay-gate check (same rule as getAdStatus) ---
    const [[progress]] = await db.query(
      'SELECT last_action_at FROM player_game_progress WHERE player_id = ?', [player_id]
    );
    const lastActionAt = progress?.last_action_at ? new Date(progress.last_action_at) : null;
    const lastAdAt = lastAd?.watched_at ? new Date(lastAd.watched_at) : null;

    let needs_gameplay_action = false;
    if (!lastActionAt || (lastAdAt && lastActionAt <= lastAdAt)) {
      needs_gameplay_action = true;
      rate_limit_violation = true; // reuse existing column — no schema change needed
    }
    // --- END NEW ---

    // Log regardless (for monitoring)
    await db.query(
      'INSERT INTO advertisement_logs (player_id, cooldown_violation, rate_limit_violation, ip_address) VALUES (?, ?, ?, ?)',
      [player_id, cooldown_violation, rate_limit_violation, ip]
    );

    await db.query(`
      INSERT INTO player_statistics (player_id, total_ads_watched)
      VALUES (?, 1)
      ON DUPLICATE KEY UPDATE total_ads_watched = total_ads_watched + 1
    `, [player_id]);

    if (cooldown_violation || rate_limit_violation) {
      return res.status(429).json({
        error: cooldown_violation
          ? `Please wait ${cooldown} seconds between ads`
          : needs_gameplay_action
            ? 'Play a bit first (water, sell, or collect leaves) before watching another ad.'
            : 'You have reached your ad limit. Please play more to unlock more ads.',
        cooldown_violation,
        rate_limit_violation,
        needs_gameplay_action
      });
    }

    const notifService = require('../services/notification.service');
    await notifService.updateWeeklyTaskProgress(player_id, 'watch_ads', 1);

    const [[totalAds]] = await db.query(
      'SELECT total_ads_watched FROM player_statistics WHERE player_id = ?', [player_id]
    );
    await notifService.checkAchievements(player_id, 'watch_ads', totalAds?.total_ads_watched || 1);

    res.json({
      success: true,
      message: 'Ad logged successfully',
      daily_remaining: Math.max(0, dailyMax - dailyCount.count - 1),
      hourly_remaining: Math.max(0, hourlyMax - hourlyCount.count - 1)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to log ad' });
  }
};

const getAdStatus = async (req, res) => {
  try {
    const player_id = req.gamePlayer.player_id;
    const [limits] = await db.query('SELECT * FROM advertisement_limits WHERE is_active = 1');
    const cooldown = limits.find(l => l.limit_type === 'cooldown_seconds')?.limit_value || 120;
    const hourlyMax = limits.find(l => l.limit_type === 'hourly_max')?.limit_value || 5;
    const dailyMax = limits.find(l => l.limit_type === 'daily_max')?.limit_value || 20;

    const [[lastAd]] = await db.query(
      'SELECT watched_at FROM advertisement_logs WHERE player_id = ? AND cooldown_violation = 0 AND rate_limit_violation = 0 ORDER BY watched_at DESC LIMIT 1',
      [player_id]
    );
    const [[hourlyCount]] = await db.query(
      'SELECT COUNT(*) as count FROM advertisement_logs WHERE player_id = ? AND watched_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR) AND rate_limit_violation = 0',
      [player_id]
    );
    const [[dailyCount]] = await db.query(
      'SELECT COUNT(*) as count FROM advertisement_logs WHERE player_id = ? AND DATE(watched_at) = CURDATE() AND rate_limit_violation = 0',
      [player_id]
    );

    // --- NEW: gameplay-gate check (ported from game.controller.js's getAdEligibility) ---
    const [[progress]] = await db.query(
      'SELECT last_action_at FROM player_game_progress WHERE player_id = ?', [player_id]
    );
    const lastActionAt = progress?.last_action_at ? new Date(progress.last_action_at) : null;
    const lastAdAt = lastAd?.watched_at ? new Date(lastAd.watched_at) : null;

    let needs_gameplay_action = false;
    if (!lastActionAt) {
      needs_gameplay_action = true;
    } else if (lastAdAt && lastActionAt <= lastAdAt) {
      needs_gameplay_action = true;
    }
    // --- END NEW ---

    let seconds_until_available = 0;
    if (lastAd) {
      const elapsed = (Date.now() - new Date(lastAd.watched_at).getTime()) / 1000;
      seconds_until_available = Math.max(0, Math.ceil(cooldown - elapsed));
    }

    res.json({
      can_watch_ad: seconds_until_available === 0
        && hourlyCount.count < hourlyMax
        && dailyCount.count < dailyMax
        && !needs_gameplay_action,                 // NEW: folded into eligibility
      needs_gameplay_action,                        // NEW: lets the client show a specific reason
      seconds_until_available,
      hourly_remaining: Math.max(0, hourlyMax - hourlyCount.count),
      daily_remaining: Math.max(0, dailyMax - dailyCount.count),
      cooldown_seconds: cooldown,
      hourly_max: hourlyMax,
      daily_max: dailyMax
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get ad status' });
  }
};

// ============ ADMIN ============

const adminGetAdStats = async (req, res) => {
  try {
    const [[total]] = await db.query('SELECT COUNT(*) as count FROM advertisement_logs');
    const [[today]] = await db.query(
      'SELECT COUNT(*) as count FROM advertisement_logs WHERE DATE(watched_at) = CURDATE()'
    );
    const [[violations]] = await db.query(
      'SELECT COUNT(*) as count FROM advertisement_logs WHERE cooldown_violation = 1 OR rate_limit_violation = 1'
    );
    const [[todayViolations]] = await db.query(
      'SELECT COUNT(*) as count FROM advertisement_logs WHERE DATE(watched_at) = CURDATE() AND (cooldown_violation = 1 OR rate_limit_violation = 1)'
    );

    // Per player stats
    const [perPlayer] = await db.query(`
      SELECT gp.player_id, gp.username, gp.game_user_id,
        COUNT(*) as total_ads,
        SUM(CASE WHEN DATE(al.watched_at) = CURDATE() THEN 1 ELSE 0 END) as ads_today,
        SUM(CASE WHEN al.cooldown_violation = 1 THEN 1 ELSE 0 END) as cooldown_violations,
        SUM(CASE WHEN al.rate_limit_violation = 1 THEN 1 ELSE 0 END) as rate_violations,
        MAX(al.watched_at) as last_ad_at
      FROM advertisement_logs al
      JOIN game_players gp ON al.player_id = gp.player_id
      GROUP BY gp.player_id, gp.username, gp.game_user_id
      ORDER BY total_ads DESC
      LIMIT 50
    `);

    // Hourly usage today
    const [hourly] = await db.query(`
      SELECT HOUR(watched_at) as hour, COUNT(*) as count
      FROM advertisement_logs
      WHERE DATE(watched_at) = CURDATE()
      GROUP BY HOUR(watched_at)
      ORDER BY hour
    `);

    // Daily for last 7 days
    const [daily] = await db.query(`
      SELECT DATE(watched_at) as date, COUNT(*) as count,
        SUM(CASE WHEN cooldown_violation = 1 OR rate_limit_violation = 1 THEN 1 ELSE 0 END) as violations
      FROM advertisement_logs
      WHERE watched_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
      GROUP BY DATE(watched_at)
      ORDER BY date DESC
    `);

    res.json({
      summary: {
        total_ads: total.count,
        ads_today: today.count,
        total_violations: violations.count,
        violations_today: todayViolations.count
      },
      per_player: perPlayer,
      hourly,
      daily
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch ad stats' });
  }
};

const adminGetViolations = async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;
    const [violations] = await db.query(`
      SELECT al.*, gp.username, gp.game_user_id
      FROM advertisement_logs al
      JOIN game_players gp ON al.player_id = gp.player_id
      WHERE al.cooldown_violation = 1 OR al.rate_limit_violation = 1
      ORDER BY al.watched_at DESC
      LIMIT ? OFFSET ?
    `, [parseInt(limit), offset]);
    const [[{ total }]] = await db.query(
      'SELECT COUNT(*) as total FROM advertisement_logs WHERE cooldown_violation = 1 OR rate_limit_violation = 1'
    );
    res.json({ violations, total });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch violations' });
  }
};

module.exports = { logAdWatch, getAdStatus, adminGetAdStats, adminGetViolations };
