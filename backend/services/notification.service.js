const db = require('../config/database');

/**
 * Create a notification for a player
 */
const create = async (player_id, type, title, message, reference_id = null, reference_type = null) => {
  try {
    await db.query(
      `INSERT INTO notifications (player_id, type, title, message, reference_id, reference_type)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [player_id, type, title, message, reference_id, reference_type]
    );
  } catch (err) {
    console.error('Notification create error:', err.message);
  }
};

/**
 * Broadcast an announcement notification to all players
 */
const broadcast = async (announcement_id, title, message) => {
  try {
    const [players] = await db.query('SELECT player_id FROM game_players');
    if (!players.length) return;

    const values = players.map(p => [p.player_id, 'announcement', title, message, announcement_id, 'announcement']);
    await db.query(
      `INSERT INTO notifications (player_id, type, title, message, reference_id, reference_type) VALUES ?`,
      [values]
    );
  } catch (err) {
    console.error('Broadcast error:', err.message);
  }
};

/**
 * Check and award achievements for a player based on updated stats
 */
/**
 * Unlocks every achievement whose condition this value now satisfies.
 *
 * `_depth` stops the two feedback loops this function has:
 *   - unlocking changes the player's achievement COUNT, which can unlock
 *     count-based achievements, which would change the count again;
 *   - unlocking can change their RANK, and rank changes check for
 *     rank-based achievements, which calls back in here.
 * One extra pass is enough to settle both; beyond that it would spin.
 */
const checkAchievements = async (player_id, condition_type, current_value, _depth = 0) => {
  try {
    // Get achievements that match this condition not yet unlocked
    const [achievements] = await db.query(`
      SELECT a.* FROM achievements a
      WHERE a.condition_type = ?
        AND a.condition_value <= ?
        AND a.is_active = 1
        AND a.achievement_id NOT IN (
          SELECT achievement_id FROM player_achievements WHERE player_id = ?
        )
    `, [condition_type, current_value, player_id]);

    for (const ach of achievements) {
      // Unlock achievement
      await db.query(
        'INSERT IGNORE INTO player_achievements (player_id, achievement_id) VALUES (?, ?)',
        [player_id, ach.achievement_id]
      );

      // Award coins if any
      if (ach.reward_coins > 0) {
        await db.query(
          'UPDATE player_wallets SET coin_balance = coin_balance + ? WHERE player_id = ?',
          [ach.reward_coins, player_id]
        );
        await db.query(
          'INSERT INTO wallet_transactions (player_id, transaction_type, amount, description) VALUES (?, "credit", ?, ?)',
          [player_id, ach.reward_coins, `Achievement reward: ${ach.title}`]
        );
      }

      // Award points
      if (ach.reward_points > 0) {
        await db.query(
          'UPDATE player_ranks SET total_points = total_points + ? WHERE player_id = ?',
          [ach.reward_points, player_id]
        );
      }

      // Send notification
      await create(player_id, 'achievement_unlocked', `Achievement Unlocked: ${ach.title}`, ach.description, ach.achievement_id, 'achievement');
    }

    // Badges were folded into achievements — there is no second system
    // to check any more.

    if (_depth === 0) {
      // A rank change can unlock a rank_reached achievement.
      await updatePlayerRank(player_id);

      // If anything unlocked, the player's achievement count moved, which
      // is what achievement_count achievements are watching. Nothing was
      // triggering this before, so Achievement Hunter and Completionist
      // could never fire.
      if (achievements.length > 0) {
        const [[counted]] = await db.query(
          'SELECT COUNT(*) AS n FROM player_achievements WHERE player_id = ?',
          [player_id]
        );
        await checkAchievements(player_id, 'achievement_count', counted.n, 1);
      }
    }
  } catch (err) {
    console.error('Check achievements error:', err.message);
  }
};

/**
 * Check and award badges
 */
/**
 * RETIRED. Badges were folded into achievements; the badges table is all
 * inactive, so this would never match a row. Kept as a no-op because it
 * is still named in module.exports and removing it would break any
 * caller that has not been updated.
 */
const checkBadges = async () => { /* no-op */ };

// eslint-disable-next-line no-unused-vars
const _checkBadgesLegacy = async (player_id, condition_type, current_value) => {
  try {
    const [badges] = await db.query(`
      SELECT b.* FROM badges b
      WHERE b.condition_type = ?
        AND b.condition_value <= ?
        AND b.is_active = 1
        AND b.badge_id NOT IN (
          SELECT badge_id FROM player_badges WHERE player_id = ?
        )
    `, [condition_type, current_value, player_id]);

    for (const badge of badges) {
      await db.query(
        'INSERT IGNORE INTO player_badges (player_id, badge_id) VALUES (?, ?)',
        [player_id, badge.badge_id]
      );
      await create(player_id, 'badge_earned', `Badge Earned: ${badge.name}`, badge.description || 'You earned a new badge!', badge.badge_id, 'badge');
    }
  } catch (err) {
    console.error('Check badges error:', err.message);
  }
};

/**
 * Update player rank based on current stats
 */
const updatePlayerRank = async (player_id) => {
  try {
    // Ensure rank row exists
    await db.query(
      `INSERT IGNORE INTO player_ranks (player_id, rank_id, total_points, total_saplings_sponsored)
       VALUES (?, 1, 0, 0)`,
      [player_id]
    );

    const [[stats]] = await db.query(
      'SELECT total_saplings_sponsored, total_points FROM player_ranks WHERE player_id = ?',
      [player_id]
    );
    if (!stats) return;

    // Find highest rank the player qualifies for
    const [[newRank]] = await db.query(`
      SELECT rank_id, rank_name FROM rank_definitions
      WHERE min_saplings <= ? AND min_points <= ?
      ORDER BY rank_level DESC LIMIT 1
    `, [stats.total_saplings_sponsored, stats.total_points]);

    if (!newRank) return;

    // Get current rank
    const [[current]] = await db.query(
      'SELECT rank_id FROM player_ranks WHERE player_id = ?', [player_id]
    );

    if (current && current.rank_id !== newRank.rank_id) {
      await db.query(
        'UPDATE player_ranks SET rank_id = ? WHERE player_id = ?',
        [newRank.rank_id, player_id]
      );
      await create(player_id, 'rank_up', `Rank Up: ${newRank.rank_name}!`, `Congratulations! You've reached the rank of ${newRank.rank_name}.`, newRank.rank_id, 'rank');

      // Rank milestones are achievements now. Depth 1: this call came
      // from inside a rank update, so it must not start another one.
      await checkAchievements(player_id, 'rank_reached', newRank.rank_id, 1);
    }
  } catch (err) {
    console.error('Update rank error:', err.message);
  }
};

/**
 * Update weekly task progress for a player
 */
const updateWeeklyTaskProgress = async (player_id, task_type, increment = 1) => {
  try {
    // Get current week start (Monday)
    const now = new Date();
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const weekStart = new Date(now.setDate(diff));
    const weekStartStr = weekStart.toISOString().split('T')[0];

    // Get active tasks of this type
    const [tasks] = await db.query(
      'SELECT * FROM weekly_tasks WHERE task_type = ? AND is_active = 1',
      [task_type]
    );

    for (const task of tasks) {
      // Upsert progress. target_amount lives on weekly_tasks, not on
      // player_weekly_tasks, so it has to be passed in as a parameter.
      await db.query(`
        INSERT INTO player_weekly_tasks (player_id, task_id, week_start, progress)
        VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          progress = LEAST(progress + ?, ?)
      `, [player_id, task.task_id, weekStartStr, Math.min(increment, task.target_amount), increment, task.target_amount]);

      // Check if just completed
      const [[row]] = await db.query(
        'SELECT * FROM player_weekly_tasks WHERE player_id = ? AND task_id = ? AND week_start = ?',
        [player_id, task.task_id, weekStartStr]
      );

      if (row && row.progress >= task.target_amount && !row.is_completed) {
        await db.query(
          'UPDATE player_weekly_tasks SET is_completed = 1, completed_at = NOW() WHERE player_id = ? AND task_id = ? AND week_start = ?',
          [player_id, task.task_id, weekStartStr]
        );
        await create(player_id, 'weekly_task_completed', `Task Complete: ${task.title}`, `You completed the weekly task! Claim your reward.`, task.task_id, 'weekly_task');

        // Check complete_tasks achievement
        const [[taskCount]] = await db.query(
          'SELECT COUNT(*) as count FROM player_weekly_tasks WHERE player_id = ? AND is_completed = 1',
          [player_id]
        );
        await checkAchievements(player_id, 'complete_tasks', taskCount.count);
      }
    }
  } catch (err) {
    console.error('Update weekly task error:', err.message);
  }
};

module.exports = { create, broadcast, checkAchievements, checkBadges, updatePlayerRank, updateWeeklyTaskProgress };