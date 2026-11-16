const db = require('../config/database');

// ============ ADMIN: Achievements ============

const adminGetAchievements = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM achievements ORDER BY category, condition_value');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch achievements' });
  }
};

const adminCreateAchievement = async (req, res) => {
  try {
    const { title, description, category, icon, condition_type, condition_value, reward_coins, reward_points } = req.body;
    const [result] = await db.query(
      `INSERT INTO achievements (title, description, category, icon, condition_type, condition_value, reward_coins, reward_points, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, description, category, icon || 'trophy', condition_type, condition_value, reward_coins || 0, reward_points || 0, req.user.id]
    );
    res.status(201).json({ message: 'Achievement created', achievement_id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create achievement' });
  }
};

const adminUpdateAchievement = async (req, res) => {
  try {
    const { title, description, category, icon, condition_type, condition_value, reward_coins, reward_points, is_active } = req.body;
    await db.query(
      `UPDATE achievements SET title=?, description=?, category=?, icon=?, condition_type=?, condition_value=?, reward_coins=?, reward_points=?, is_active=?
       WHERE achievement_id=?`,
      [title, description, category, icon, condition_type, condition_value, reward_coins, reward_points, is_active, req.params.id]
    );
    res.json({ message: 'Achievement updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update achievement' });
  }
};

// ============ ADMIN: Badges ============

const adminGetBadges = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM badges ORDER BY rarity, condition_value');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch badges' });
  }
};

const adminCreateBadge = async (req, res) => {
  try {
    const { name, description, icon, rarity, unlock_condition, condition_type, condition_value } = req.body;
    const [result] = await db.query(
      `INSERT INTO badges (name, description, icon, rarity, unlock_condition, condition_type, condition_value, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, description, icon || 'award', rarity || 'common', unlock_condition, condition_type, condition_value || 0, req.user.id]
    );
    res.status(201).json({ message: 'Badge created', badge_id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create badge' });
  }
};

const adminUpdateBadge = async (req, res) => {
  try {
    const { name, description, icon, rarity, unlock_condition, condition_type, condition_value, is_active } = req.body;
    await db.query(
      `UPDATE badges SET name=?, description=?, icon=?, rarity=?, unlock_condition=?, condition_type=?, condition_value=?, is_active=?
       WHERE badge_id=?`,
      [name, description, icon, rarity, unlock_condition, condition_type, condition_value, is_active, req.params.id]
    );
    res.json({ message: 'Badge updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update badge' });
  }
};

// ============ ADMIN: Rank Definitions ============

const adminGetRanks = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM rank_definitions ORDER BY rank_level');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch ranks' });
  }
};

const adminUpdateRank = async (req, res) => {
  try {
    const { rank_name, min_saplings, min_points, icon, color, description } = req.body;
    await db.query(
      `UPDATE rank_definitions SET rank_name=?, min_saplings=?, min_points=?, icon=?, color=?, description=?
       WHERE rank_id=?`,
      [rank_name, min_saplings, min_points, icon, color, description, req.params.id]
    );
    res.json({ message: 'Rank updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update rank' });
  }
};

// ============ GAME ============

/**
 * The player's current lifetime value for every condition type, so the
 * collection screen can show "49 / 50" progress on locked items.
 * Each figure comes from the same source the unlock checks use.
 */
const getProgressValues = async (player_id) => {
  const one = async (sql) => {
    try {
      const [[row]] = await db.query(sql, [player_id]);
      return Number(row?.v || 0);
    } catch (e) {
      return 0; // a missing table should never break the screen
    }
  };

  const [collected, sold, watered, earned, ads, saplings, coinsSponsored, tasks, achievements, rankId, streak] =
    await Promise.all([
      one('SELECT total_leaves_collected AS v FROM player_game_progress WHERE player_id = ?'),
      one('SELECT total_leaves_sold AS v FROM player_game_progress WHERE player_id = ?'),
      one('SELECT total_trees_watered AS v FROM player_game_progress WHERE player_id = ?'),
      one('SELECT total_coins_earned AS v FROM player_game_progress WHERE player_id = ?'),
      one('SELECT COUNT(*) AS v FROM ad_watches WHERE player_id = ?'),
      one('SELECT COALESCE(SUM(tree_quantity), 0) AS v FROM sponsorships WHERE player_id = ?'),
      one('SELECT COALESCE(SUM(coins_spent), 0) AS v FROM sponsorships WHERE player_id = ?'),
      one('SELECT COUNT(*) AS v FROM player_weekly_tasks WHERE player_id = ? AND is_completed = 1'),
      one('SELECT COUNT(*) AS v FROM player_achievements WHERE player_id = ?'),
      one('SELECT rank_id AS v FROM player_ranks WHERE player_id = ?'),
      one('SELECT login_streak AS v FROM player_statistics WHERE player_id = ?'),
    ]);

  return {
    collect_leaves: collected,
    sell_leaves: sold,
    water_trees: watered,
    earn_coins: earned,
    watch_ads: ads,
    sponsor_saplings: saplings,
    sponsor_coins: coinsSponsored,
    complete_tasks: tasks,
    achievement_count: achievements,
    rank_reached: Math.max(rankId, 1),
    login_days: streak,
  };
};

const progressFor = (values, condition_type, goal, done) => {
  if (!(condition_type in values)) return null; // e.g. 'manual' badges
  const current = done ? Number(goal) : Math.min(values[condition_type], Number(goal));
  return current;
};

/**
 * THE COLLECTION: achievements and badges in one list.
 *
 * The game shows them in a single grid, so this returns both. Field
 * names are normalised across the two tables (achievements use
 * achievement_id/reward_coins, badges use badge_id and pay nothing) so
 * the client never has to care which table a row came from.
 *
 * Badges are prestige only: can_claim is always false for them.
 */
const getPlayerAchievements = async (req, res) => {
  try {
    const player_id = req.gamePlayer.player_id;

    const [achievements] = await db.query(
      'SELECT * FROM achievements WHERE is_active = 1 ORDER BY category, condition_value'
    );
    const [unlocked] = await db.query(
      'SELECT achievement_id, unlocked_at, reward_claimed FROM player_achievements WHERE player_id = ?',
      [player_id]
    );
    const unlockedMap = {};
    unlocked.forEach(u => { unlockedMap[u.achievement_id] = u; });

    const [badges] = await db.query('SELECT * FROM badges WHERE is_active = 1 ORDER BY rarity');
    const [earned] = await db.query(
      'SELECT badge_id, earned_at FROM player_badges WHERE player_id = ?',
      [player_id]
    );
    const earnedMap = {};
    earned.forEach(e => { earnedMap[e.badge_id] = e.earned_at; });

    const values = await getProgressValues(player_id);
    const items = [];

    for (const a of achievements) {
      const row = unlockedMap[a.achievement_id];
      const done = !!row;
      const coins = Number(a.reward_coins || 0);
      items.push({
        ...a,
        id: a.achievement_id,
        kind: 'achievement',
        // The achievements table calls it `title`; badges call it `name`.
        // Expose both so the client has one field to match on.
        name: a.title,
        reward_coins: coins,
        target_value: Number(a.condition_value || 0),
        current_value: progressFor(values, a.condition_type, a.condition_value, done),
        is_unlocked: done,
        unlocked_at: done ? row.unlocked_at : null,
        // The player must tap CLAIM to collect the coins.
        is_claimed: done ? !!row.reward_claimed : false,
        can_claim: done && !row.reward_claimed && coins > 0
      });
    }

    for (const b of badges) {
      const done = !!earnedMap[b.badge_id];
      items.push({
        ...b,
        id: b.badge_id,
        kind: 'badge',
        title: b.name,
        // Badges carry no coin reward, so there is nothing to claim.
        reward_coins: 0,
        target_value: Number(b.condition_value || 0),
        current_value: progressFor(values, b.condition_type, b.condition_value, done),
        is_unlocked: done,
        is_earned: done,
        earned_at: done ? earnedMap[b.badge_id] : null,
        is_claimed: done,
        can_claim: false
      });
    }

    res.json({ ok: true, items });
  } catch (err) {
    console.error('[achievements] collection failed:', err);
    res.status(500).json({ error: 'Failed to fetch achievements' });
  }
};

/**
 * Pays out an unlocked achievement's coins. The reward is granted HERE,
 * not when the achievement unlocks, so the player taps CLAIM and sees the
 * coins arrive. Every guard below matters: without them a modified client
 * could claim the same achievement repeatedly.
 */
const claimAchievementReward = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const player_id = req.gamePlayer.player_id;
    const achievement_id = parseInt(req.params.id, 10);
    if (!achievement_id) {
      return res.status(400).json({ error: 'Invalid achievement' });
    }

    await conn.beginTransaction();

    // Lock the row so two taps in a row can't both pass the check.
    const [[owned]] = await conn.query(
      `SELECT pa.reward_claimed, a.title, a.reward_coins
         FROM player_achievements pa
         JOIN achievements a ON a.achievement_id = pa.achievement_id
        WHERE pa.player_id = ? AND pa.achievement_id = ?
        FOR UPDATE`,
      [player_id, achievement_id]
    );

    if (!owned) {
      await conn.rollback();
      return res.status(403).json({ error: 'You have not unlocked this achievement yet.' });
    }
    if (owned.reward_claimed) {
      await conn.rollback();
      return res.status(409).json({ error: 'Reward already claimed.' });
    }

    const coins = Number(owned.reward_coins) || 0;

    await conn.query(
      'UPDATE player_achievements SET reward_claimed = 1, claimed_at = NOW() WHERE player_id = ? AND achievement_id = ?',
      [player_id, achievement_id]
    );

    if (coins > 0) {
      await conn.query(
        'INSERT INTO player_wallets (player_id, coin_balance) VALUES (?, ?) ON DUPLICATE KEY UPDATE coin_balance = coin_balance + ?',
        [player_id, coins, coins]
      );
      await conn.query(
        'INSERT INTO wallet_transactions (player_id, transaction_type, amount, description) VALUES (?, "credit", ?, ?)',
        [player_id, coins, `Achievement reward: ${owned.title}`]
      );
    }

    await conn.commit();

    const [[wallet]] = await db.query(
      'SELECT coin_balance FROM player_wallets WHERE player_id = ?', [player_id]
    );

    res.json({
      message: `Claimed ${coins} coins for ${owned.title}!`,
      achievement_id,
      coins_awarded: coins,
      coin_balance: wallet ? wallet.coin_balance : 0
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ error: 'Could not claim that reward. Try again.' });
  } finally {
    conn.release();
  }
};

const getPlayerBadges = async (req, res) => {
  try {
    const player_id = req.gamePlayer.player_id;
    const [all] = await db.query('SELECT * FROM badges WHERE is_active = 1 ORDER BY rarity');
    const [earned] = await db.query(
      'SELECT badge_id, earned_at FROM player_badges WHERE player_id = ?', [player_id]
    );
    const earnedMap = {};
    earned.forEach(e => { earnedMap[e.badge_id] = e.earned_at; });

    const values = await getProgressValues(player_id);
    const result = all.map(b => {
      const done = !!earnedMap[b.badge_id];
      return {
        ...b,
        is_earned: done,
        earned_at: earnedMap[b.badge_id] || null,
        current_value: progressFor(values, b.condition_type, b.condition_value, done)
      };
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch badges' });
  }
};

const getPlayerRank = async (req, res) => {
  try {
    const player_id = req.gamePlayer.player_id;

    // Ensure rank row exists
    await db.query(
      'INSERT IGNORE INTO player_ranks (player_id, rank_id) VALUES (?, 1)',
      [player_id]
    );

    const [[rankData]] = await db.query(`
      SELECT pr.*, rd.rank_name, rd.rank_level, rd.icon, rd.color, rd.description as rank_description,
        (SELECT rd2.rank_name FROM rank_definitions rd2 WHERE rd2.rank_level = rd.rank_level + 1) as next_rank_name,
        (SELECT rd2.min_saplings FROM rank_definitions rd2 WHERE rd2.rank_level = rd.rank_level + 1) as next_rank_saplings,
        (SELECT rd2.min_points FROM rank_definitions rd2 WHERE rd2.rank_level = rd.rank_level + 1) as next_rank_points
      FROM player_ranks pr
      JOIN rank_definitions rd ON pr.rank_id = rd.rank_id
      WHERE pr.player_id = ?
    `, [player_id]);

    res.json(rankData || { rank_name: 'Seedling', rank_level: 1 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch rank' });
  }
};

module.exports = {
  adminGetAchievements, adminCreateAchievement, adminUpdateAchievement,
  adminGetBadges, adminCreateBadge, adminUpdateBadge,
  adminGetRanks, adminUpdateRank,
  getPlayerAchievements, claimAchievementReward, getPlayerBadges, getPlayerRank
};