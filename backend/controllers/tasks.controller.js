const db = require('../config/database');
const notifService = require('../services/notification.service');

// Get current week start (Monday)
const getWeekStart = () => {
  const now = new Date();
  const day = now.getDay();
  const diff = now.getDate() - day + (day === 0 ? -6 : 1);
  const week = new Date(now);
  week.setDate(diff);
  return week.toISOString().split('T')[0];
};

// ============ ADMIN ============

const adminGetTasks = async (req, res) => {
  try {
    const [tasks] = await db.query('SELECT * FROM weekly_tasks ORDER BY created_at DESC');
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
};

const adminCreateTask = async (req, res) => {
  try {
    const { title, description, task_type, target_amount, reward_coins, reward_points } = req.body;
    const [result] = await db.query(
      `INSERT INTO weekly_tasks (title, description, task_type, target_amount, reward_coins, reward_points, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [title, description, task_type, target_amount, reward_coins || 0, reward_points || 0, req.user.id]
    );
    res.status(201).json({ message: 'Task created', task_id: result.insertId });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create task' });
  }
};

const adminUpdateTask = async (req, res) => {
  try {
    const { title, description, task_type, target_amount, reward_coins, reward_points, is_active } = req.body;
    await db.query(
      `UPDATE weekly_tasks SET title=?, description=?, task_type=?, target_amount=?, reward_coins=?, reward_points=?, is_active=?
       WHERE task_id=?`,
      [title, description, task_type, target_amount, reward_coins, reward_points, is_active, req.params.id]
    );
    res.json({ message: 'Task updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update task' });
  }
};

const adminDeleteTask = async (req, res) => {
  try {
    await db.query('UPDATE weekly_tasks SET is_active = 0 WHERE task_id = ?', [req.params.id]);
    res.json({ message: 'Task deactivated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete task' });
  }
};

// ============ GAME ============

const getPlayerWeeklyTasks = async (req, res) => {
  try {
    const weekStart = getWeekStart();
    const player_id = req.gamePlayer.player_id;

    // Ensure entries exist for all active tasks this week
    const [activeTasks] = await db.query('SELECT * FROM weekly_tasks WHERE is_active = 1');
    for (const task of activeTasks) {
      await db.query(`
        INSERT IGNORE INTO player_weekly_tasks (player_id, task_id, week_start, progress)
        VALUES (?, ?, ?, 0)
      `, [player_id, task.task_id, weekStart]);
    }

    const [tasks] = await db.query(`
      SELECT wt.*, pwt.progress, pwt.is_completed, pwt.is_reward_claimed, pwt.completed_at
      FROM weekly_tasks wt
      LEFT JOIN player_weekly_tasks pwt
        ON wt.task_id = pwt.task_id AND pwt.player_id = ? AND pwt.week_start = ?
      WHERE wt.is_active = 1
    `, [player_id, weekStart]);

    res.json({ week_start: weekStart, tasks });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch weekly tasks' });
  }
};

const claimTaskReward = async (req, res) => {
  try {
    const { task_id } = req.params;
    const player_id = req.gamePlayer.player_id;
    const weekStart = getWeekStart();

    const [[row]] = await db.query(
      `SELECT pwt.*, wt.reward_coins, wt.reward_points, wt.title
       FROM player_weekly_tasks pwt
       JOIN weekly_tasks wt ON pwt.task_id = wt.task_id
       WHERE pwt.player_id = ? AND pwt.task_id = ? AND pwt.week_start = ?`,
      [player_id, task_id, weekStart]
    );

    if (!row) return res.status(404).json({ error: 'Task not found' });
    if (!row.is_completed) return res.status(400).json({ error: 'Task not completed yet' });
    if (row.is_reward_claimed) return res.status(400).json({ error: 'Reward already claimed' });

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Mark claimed
      await conn.query(
        'UPDATE player_weekly_tasks SET is_reward_claimed = 1, claimed_at = NOW() WHERE player_id = ? AND task_id = ? AND week_start = ?',
        [player_id, task_id, weekStart]
      );

      // Award coins
      if (row.reward_coins > 0) {
        await conn.query(
          'INSERT INTO player_wallets (player_id, coin_balance) VALUES (?, ?) ON DUPLICATE KEY UPDATE coin_balance = coin_balance + ?',
          [player_id, row.reward_coins, row.reward_coins]
        );
        await conn.query(
          'INSERT INTO wallet_transactions (player_id, transaction_type, amount, description) VALUES (?, "credit", ?, ?)',
          [player_id, row.reward_coins, `Weekly task reward: ${row.title}`]
        );
      }

      // Award points
      if (row.reward_points > 0) {
        await conn.query(
          'INSERT INTO player_ranks (player_id, rank_id, total_points) VALUES (?, 1, ?) ON DUPLICATE KEY UPDATE total_points = total_points + ?',
          [player_id, row.reward_points, row.reward_points]
        );
      }

      await conn.commit();

      // Check achievements
      const [[taskCount]] = await db.query(
        'SELECT COUNT(*) as count FROM player_weekly_tasks WHERE player_id = ? AND is_completed = 1',
        [player_id]
      );
      await notifService.checkAchievements(player_id, 'complete_tasks', taskCount.count);
      await notifService.updatePlayerRank(player_id);

      res.json({ message: 'Reward claimed!', coins_awarded: row.reward_coins, points_awarded: row.reward_points });
    } catch (e) {
      await conn.rollback(); throw e;
    } finally { conn.release(); }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to claim reward' });
  }
};

// Called by game to update task progress
const updateProgress = async (req, res) => {
  try {
    const { task_type, increment = 1 } = req.body;
    await notifService.updateWeeklyTaskProgress(req.gamePlayer.player_id, task_type, increment);
    res.json({ message: 'Progress updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update progress' });
  }
};

module.exports = {
  adminGetTasks, adminCreateTask, adminUpdateTask, adminDeleteTask,
  getPlayerWeeklyTasks, claimTaskReward, updateProgress
};
