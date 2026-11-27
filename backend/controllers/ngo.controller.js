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

/**
 * The projects an administrator has funded for this NGO.
 *
 * An allocation is the project: the money, the date and what the planting is
 * for. One the NGO has not acknowledged is new to them, which is what the
 * dashboard panel raises. The amount is also reported as the number of
 * saplings it covers at the current cost, so the partner is told what to
 * plant and not only what was sent.
 */
const getProjects = async (req, res) => {
  try {
    const [ngoRows] = await db.query('SELECT ngo_id FROM ngos WHERE user_id = ?', [req.user.id]);
    if (!ngoRows.length) return res.status(404).json({ error: 'NGO not found' });
    const ngoId = ngoRows[0].ngo_id;

    const [[costRow]] = await db.query(
      `SELECT COALESCE(
         (SELECT setting_value FROM revenue_settings WHERE setting_key = 'sapling_cost_php'),
         0) AS sapling_cost_php`
    );
    const saplingCost = parseFloat(costRow.sapling_cost_php) || 0;

    const [rows] = await db.query(`
      SELECT fa.allocation_id, fa.amount, fa.description, fa.allocation_date,
             fa.created_at, fa.acknowledged_at, u.username AS allocated_by
      FROM fund_allocations fa
      LEFT JOIN users u ON fa.created_by = u.id
      WHERE fa.ngo_id = ?
      ORDER BY fa.acknowledged_at IS NULL DESC, fa.allocation_date DESC, fa.allocation_id DESC
    `, [ngoId]);

    const projects = rows.map(r => {
      const amount = parseFloat(r.amount) || 0;
      return {
        allocation_id: r.allocation_id,
        amount,
        description: r.description,
        allocation_date: r.allocation_date,
        allocated_by: r.allocated_by,
        acknowledged_at: r.acknowledged_at,
        is_new: r.acknowledged_at === null,
        // Floored, for the same reason the platform floors its own count: an
        // NGO should never be told to plant a tree the money cannot cover.
        trees_funded: saplingCost > 0 ? Math.floor(amount / saplingCost) : null,
        sapling_cost_php: saplingCost || null
      };
    });

    res.json({
      projects,
      new_count: projects.filter(p => p.is_new).length,
      total_allocated: parseFloat(projects.reduce((s, p) => s + p.amount, 0).toFixed(2))
    });
  } catch (err) {
    console.error('getProjects error:', err.message);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
};

/**
 * Marks one funded project as seen, so it stops being raised as new.
 *
 * Scoped by ngo_id as well as allocation_id: a partner cannot clear another
 * partner's alert by changing the number in the URL. The IS NULL condition
 * keeps the first acknowledgement's timestamp if the button is pressed twice.
 */
const acknowledgeProject = async (req, res) => {
  try {
    const [ngoRows] = await db.query('SELECT ngo_id FROM ngos WHERE user_id = ?', [req.user.id]);
    if (!ngoRows.length) return res.status(404).json({ error: 'NGO not found' });
    const ngoId = ngoRows[0].ngo_id;

    const [result] = await db.query(
      `UPDATE fund_allocations
       SET acknowledged_at = CURRENT_TIMESTAMP
       WHERE allocation_id = ? AND ngo_id = ? AND acknowledged_at IS NULL`,
      [req.params.id, ngoId]
    );

    if (!result.affectedRows) {
      return res.status(404).json({ error: 'Project not found, or already acknowledged' });
    }
    res.json({ message: 'Project acknowledged' });
  } catch (err) {
    console.error('acknowledgeProject error:', err.message);
    res.status(500).json({ error: 'Failed to acknowledge project' });
  }
};

module.exports = {
  getDashboardStats, submitReport, getReports, getReport, getNGOProfile,
  getProjects, acknowledgeProject
};
