const db = require('../config/database');
const notifService = require('../services/notification.service');

// ============ ADMIN: Announcements ============

const getAnnouncements = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT a.*, u.username as created_by_name
      FROM announcements a
      LEFT JOIN users u ON a.created_by = u.id
      ORDER BY a.created_at DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
};

const createAnnouncement = async (req, res) => {
  try {
    const { title, content, type, status, scheduled_at, send_to_players } = req.body;
    const [result] = await db.query(
      `INSERT INTO announcements (title, content, type, status, scheduled_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [title, content, type || 'general', status || 'published', scheduled_at || null, req.user.id]
    );

    // Broadcast notification to all players if published and send_to_players
    if (status === 'published' && send_to_players) {
      await notifService.broadcast(result.insertId, title, content.substring(0, 200));
    }

    res.status(201).json({ message: 'Announcement created', announcement_id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create announcement' });
  }
};

const updateAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content, type, status, scheduled_at } = req.body;
    await db.query(
      `UPDATE announcements SET title=?, content=?, type=?, status=?, scheduled_at=? WHERE announcement_id=?`,
      [title, content, type, status, scheduled_at || null, id]
    );
    res.json({ message: 'Announcement updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update announcement' });
  }
};

const deleteAnnouncement = async (req, res) => {
  try {
    await db.query('DELETE FROM announcements WHERE announcement_id = ?', [req.params.id]);
    res.json({ message: 'Announcement deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete' });
  }
};

const publishAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.query('SELECT * FROM announcements WHERE announcement_id = ?', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Not found' });
    await db.query('UPDATE announcements SET status = "published" WHERE announcement_id = ?', [id]);
    await notifService.broadcast(id, rows[0].title, rows[0].content.substring(0, 200));
    res.json({ message: 'Announcement published and sent to all players' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to publish' });
  }
};

// ============ GAME: Notifications ============

const getPlayerNotifications = async (req, res) => {
  try {
    const { page = 1, limit = 20, unread_only } = req.query;
    const offset = (page - 1) * limit;
    let where = 'WHERE player_id = ?';
    const params = [req.gamePlayer.player_id];
    if (unread_only === 'true') { where += ' AND is_read = 0'; }

    const [notifications] = await db.query(
      `SELECT * FROM notifications ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );
    const [[{ unread_count }]] = await db.query(
      'SELECT COUNT(*) as unread_count FROM notifications WHERE player_id = ? AND is_read = 0',
      [req.gamePlayer.player_id]
    );
    res.json({ notifications, unread_count });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
};

const markNotificationRead = async (req, res) => {
  try {
    const { id } = req.params;
    if (id === 'all') {
      // "Mark all read" clears the list outright. Marking them read and
      // keeping them would leave a bell the player can never empty.
      const [result] = await db.query(
        'DELETE FROM notifications WHERE player_id = ?',
        [req.gamePlayer.player_id]
      );
      return res.json({
        message: 'All notifications cleared',
        cleared: result.affectedRows
      });
    } else {
      await db.query(
        'UPDATE notifications SET is_read = 1 WHERE notification_id = ? AND player_id = ?',
        [id, req.gamePlayer.player_id]
      );
    }
    res.json({ message: 'Marked as read' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark as read' });
  }
};

const getPublicAnnouncements = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT announcement_id, title, content, type, created_at
      FROM announcements
      WHERE status = 'published'
        AND (scheduled_at IS NULL OR scheduled_at <= NOW())
      ORDER BY created_at DESC
      LIMIT 20
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
};

module.exports = {
  getAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement, publishAnnouncement,
  getPlayerNotifications, markNotificationRead, getPublicAnnouncements
};