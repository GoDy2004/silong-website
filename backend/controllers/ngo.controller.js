const db = require('../config/database');
const path = require('path');

const getDashboardStats = async (req, res) => {
  try {
    const [ngoRows] = await db.query('SELECT ngo_id FROM ngos WHERE user_id = ?', [req.user.id]);
    if (!ngoRows.length) return res.status(404).json({ error: 'NGO not found' });
    const ngoId = ngoRows[0].ngo_id;

    const [[assigned]] = await db.query('SELECT COUNT(*) as count FROM planting_reports WHERE ngo_id = ?', [ngoId]);
    const [[planted]] = await db.query('SELECT COALESCE(SUM(tree_count), 0) as total FROM planting_reports WHERE ngo_id = ? AND status = "approved"', [ngoId]);
    const [[pending]] = await db.query('SELECT COUNT(*) as count FROM planting_reports WHERE ngo_id = ? AND status = "pending"', [ngoId]);
    const [[approved]] = await db.query('SELECT COUNT(*) as count FROM planting_reports WHERE ngo_id = ? AND status = "approved"', [ngoId]);

    res.json({
      assignedProjects: assigned.count,
      treesPlanted: parseInt(planted.total),
      pendingReports: pending.count,
      approvedReports: approved.count
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
};

const submitReport = async (req, res) => {
  try {
    const [ngoRows] = await db.query('SELECT ngo_id FROM ngos WHERE user_id = ?', [req.user.id]);
    if (!ngoRows.length) return res.status(404).json({ error: 'NGO not found' });
    const ngoId = ngoRows[0].ngo_id;

    const { project_name, tree_species, tree_count, planting_date, province, municipality, barangay, notes } = req.body;

    const [result] = await db.query(
      'INSERT INTO planting_reports (ngo_id, project_name, tree_species, tree_count, planting_date, province, municipality, barangay, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [ngoId, project_name, tree_species, tree_count, planting_date, province, municipality, barangay, notes]
    );

    // Save uploaded images
    if (req.files && req.files.length > 0) {
      const imageValues = req.files.map(f => [result.insertId, `/uploads/reports/${f.filename}`]);
      await db.query('INSERT INTO report_images (report_id, image_url) VALUES ?', [imageValues]);
    }

    res.status(201).json({ message: 'Report submitted successfully', reportId: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to submit report' });
  }
};

const getReports = async (req, res) => {
  try {
    const [ngoRows] = await db.query('SELECT ngo_id FROM ngos WHERE user_id = ?', [req.user.id]);
    if (!ngoRows.length) return res.status(404).json({ error: 'NGO not found' });

    const { status } = req.query;
    let where = 'WHERE r.ngo_id = ?';
    const params = [ngoRows[0].ngo_id];
    if (status) { where += ' AND r.status = ?'; params.push(status); }

    const [reports] = await db.query(`
      SELECT r.*,
        (SELECT JSON_ARRAYAGG(image_url) FROM report_images ri WHERE ri.report_id = r.report_id) as images
      FROM planting_reports r
      ${where}
      ORDER BY r.created_at DESC
    `, params);

    res.json(reports);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch reports' });
  }
};

const getReport = async (req, res) => {
  try {
    const [ngoRows] = await db.query('SELECT ngo_id FROM ngos WHERE user_id = ?', [req.user.id]);
    const [reports] = await db.query(`
      SELECT r.*,
        (SELECT JSON_ARRAYAGG(image_url) FROM report_images ri WHERE ri.report_id = r.report_id) as images
      FROM planting_reports r
      WHERE r.report_id = ? AND r.ngo_id = ?
    `, [req.params.id, ngoRows[0].ngo_id]);

    if (!reports.length) return res.status(404).json({ error: 'Report not found' });
    res.json(reports[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch report' });
  }
};

const getNGOProfile = async (req, res) => {
  try {
    const [ngos] = await db.query(`
      SELECT n.*, u.username, u.email
      FROM ngos n JOIN users u ON n.user_id = u.id
      WHERE n.user_id = ?
    `, [req.user.id]);
    if (!ngos.length) return res.status(404).json({ error: 'NGO not found' });
    res.json(ngos[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

module.exports = { getDashboardStats, submitReport, getReports, getReport, getNGOProfile };
