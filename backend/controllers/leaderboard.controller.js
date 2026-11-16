const db = require('../config/database');

const getLeaderboard = async (req, res) => {
  try {
    const { type = 'global', limit = 50 } = req.query;

    let dateFilter = '';
    if (type === 'monthly') {
      dateFilter = "AND s.created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')";
    } else if (type === 'weekly') {
      dateFilter = "AND s.created_at >= DATE_SUB(NOW(), INTERVAL WEEKDAY(NOW()) DAY)";
    }

    const [rows] = await db.query(`
      SELECT
        gp.player_id,
        gp.username,
        COALESCE(SUM(s.tree_quantity), 0) as saplings_sponsored,
        COALESCE(SUM(s.coins_spent), 0) as coins_contributed,
        COALESCE((
          SELECT SUM(pr2.tree_count)
          FROM planting_reports pr2
          WHERE pr2.status = 'approved'
        ), 0) as trees_planted,
        COALESCE(SUM(s.tree_quantity) * 10 + SUM(s.coins_spent) * 0.01, 0) as contribution_score,
        rd.rank_name, rd.rank_level, rd.color as rank_color
      FROM game_players gp
      LEFT JOIN sponsorships s ON gp.player_id = s.player_id ${dateFilter}
      LEFT JOIN player_ranks pr ON gp.player_id = pr.player_id
      LEFT JOIN rank_definitions rd ON pr.rank_id = rd.rank_id
      GROUP BY gp.player_id, gp.username, rd.rank_name, rd.rank_level, rd.color
      HAVING saplings_sponsored > 0
      ORDER BY saplings_sponsored DESC, coins_contributed DESC
      LIMIT ?
    `, [parseInt(limit)]);

    const leaderboard = rows.map((row, i) => ({
      rank_position: i + 1,
      ...row,
      saplings_sponsored: parseInt(row.saplings_sponsored),
      coins_contributed: parseInt(row.coins_contributed),
      contribution_score: parseFloat(row.contribution_score)
    }));

    res.json({ type, leaderboard });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
};

const getPlayerLeaderboardPosition = async (req, res) => {
  try {
    const player_id = req.gamePlayer.player_id;

    const [[pos]] = await db.query(`
      SELECT COUNT(*) + 1 as position
      FROM (
        SELECT gp.player_id, COALESCE(SUM(s.tree_quantity), 0) as saplings
        FROM game_players gp
        LEFT JOIN sponsorships s ON gp.player_id = s.player_id
        GROUP BY gp.player_id
      ) ranked
      WHERE ranked.saplings > (
        SELECT COALESCE(SUM(tree_quantity), 0) FROM sponsorships WHERE player_id = ?
      )
    `, [player_id]);

    const [[myStats]] = await db.query(`
      SELECT COALESCE(SUM(tree_quantity), 0) as saplings_sponsored,
             COALESCE(SUM(coins_spent), 0) as coins_contributed
      FROM sponsorships WHERE player_id = ?
    `, [player_id]);

    res.json({
      global_position: pos.position,
      saplings_sponsored: parseInt(myStats.saplings_sponsored),
      coins_contributed: parseInt(myStats.coins_contributed)
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get position' });
  }
};

// Admin stats overview of leaderboard
const adminGetLeaderboardOverview = async (req, res) => {
  try {
    const [top10] = await db.query(`
      SELECT gp.username, COALESCE(SUM(s.tree_quantity), 0) as saplings,
             COALESCE(SUM(s.coins_spent), 0) as coins
      FROM game_players gp
      LEFT JOIN sponsorships s ON gp.player_id = s.player_id
      GROUP BY gp.player_id, gp.username
      ORDER BY saplings DESC LIMIT 10
    `);
    res.json(top10);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch overview' });
  }
};

module.exports = { getLeaderboard, getPlayerLeaderboardPosition, adminGetLeaderboardOverview };
