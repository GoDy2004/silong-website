const db = require('../config/database');

const getHeroStats = async (req, res) => {
  try {
    const [[treesPlanted]] = await db.query('SELECT COALESCE(SUM(tree_count), 0) as total FROM planting_reports WHERE status = "approved"');
    const [[treesSponsored]] = await db.query('SELECT COALESCE(SUM(tree_quantity), 0) as total FROM sponsorships');
    const [[fundsRaised]] = await db.query('SELECT COALESCE(SUM(amount), 0) as total FROM revenue_records');
    const [[ngoCount]] = await db.query('SELECT COUNT(*) as count FROM ngos WHERE status = "active"');

    res.json({
      treesPlanted: parseInt(treesPlanted.total),
      treesSponsored: parseInt(treesSponsored.total),
      fundsRaised: parseFloat(fundsRaised.total),
      partnerNGOs: ngoCount.count
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
};

const getTransparencyData = async (req, res) => {
  try {
    const [revenueBySource] = await db.query(
      'SELECT source, COALESCE(SUM(amount), 0) as total FROM revenue_records GROUP BY source'
    );
    const [[totalRevenue]] = await db.query('SELECT COALESCE(SUM(amount), 0) as total FROM revenue_records');
    const [[fundsAllocated]] = await db.query('SELECT COALESCE(SUM(amount), 0) as total FROM fund_allocations');
    const [[treesSponsored]] = await db.query('SELECT COALESCE(SUM(tree_quantity), 0) as total FROM sponsorships');
    const [[treesPlanted]] = await db.query('SELECT COALESCE(SUM(tree_count), 0) as total FROM planting_reports WHERE status = "approved"');
    // The Transparency page shows these two as tiles ("Completed Projects"
    // and "Partner NGOs"). They were read by the page but never sent, so
    // both rendered empty.
    const [[approvedReports]] = await db.query('SELECT COUNT(*) as count FROM planting_reports WHERE status = "approved"');
    const [[ngoCount]] = await db.query('SELECT COUNT(*) as count FROM ngos WHERE status = "active"');

    const [[opSetting]] = await db.query(
      "SELECT setting_value FROM revenue_settings WHERE setting_key = 'operating_percent'"
    );
    const operatingPercent = parseFloat(opSetting?.setting_value) || 10;

    const revenueMap = {};
    revenueBySource.forEach(r => { revenueMap[r.source] = parseFloat(r.total); });

    res.json({
      adRevenue: revenueMap.advertisement || 0,
      coinRevenue: revenueMap.coin_purchase || 0,
      sponsorshipRevenue: revenueMap.sponsorship || 0,
      totalRevenue: parseFloat(totalRevenue.total),
      fundsAllocated: parseFloat(fundsAllocated.total),
      treesSponsored: parseInt(treesSponsored.total),
      treesPlanted: parseInt(treesPlanted.total),
      approvedReports: parseInt(approvedReports.count),
      partnerNGOs: parseInt(ngoCount.count),
      // What is left after the operating slice is held back and the money
      // already paid to NGOs is taken out. Without this the page shows
      // total revenue and total allocated side by side and leaves the
      // reader to work out that they are not the same pot.
      // Cash still held: the earmark less what has actually been paid out.
      // Deliberately NOT less the saplings players have promised, because
      // that money has not left yet -- it is still in the account, waiting
      // to be sent to an NGO.
      fundsRemaining: parseFloat(
        (parseFloat(totalRevenue.total) * (1 - operatingPercent / 100)
         - parseFloat(fundsAllocated.total)).toFixed(2)
      )
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch transparency data' });
  }
};

const getApprovedReports = async (req, res) => {
  try {
    const { page = 1, limit = 12, province, ngo_id } = req.query;
    const offset = (page - 1) * limit;

    let where = 'WHERE r.status = "approved"';
    const params = [];
    if (province) { where += ' AND r.province = ?'; params.push(province); }
    if (ngo_id) { where += ' AND r.ngo_id = ?'; params.push(ngo_id); }

    const [reports] = await db.query(`
      SELECT r.*, n.ngo_name,
        (SELECT JSON_ARRAYAGG(image_url) FROM report_images ri WHERE ri.report_id = r.report_id) as images
      FROM planting_reports r
      JOIN ngos n ON r.ngo_id = n.ngo_id
      ${where}
      ORDER BY r.approved_at DESC
      LIMIT ? OFFSET ?
    `, [...params, parseInt(limit), offset]);

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) as total FROM planting_reports r ${where}`, params
    );

    res.json({ reports, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch reports' });
  }
};

const getNGODirectory = async (req, res) => {
  try {
    const [ngos] = await db.query(`
      SELECT n.ngo_id, n.ngo_name, n.description, n.contact_email,
        COUNT(DISTINCT pr.report_id) as projects_completed,
        COALESCE(SUM(pr.tree_count), 0) as trees_planted
      FROM ngos n
      LEFT JOIN planting_reports pr ON pr.ngo_id = n.ngo_id AND pr.status = 'approved'
      WHERE n.status = 'active'
      GROUP BY n.ngo_id
      ORDER BY trees_planted DESC
    `);
    res.json(ngos);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch NGO directory' });
  }
};

const getGallery = async (req, res) => {
  try {
    const { page = 1, limit = 24 } = req.query;
    const offset = (page - 1) * limit;

    const [images] = await db.query(`
      SELECT ri.image_id, ri.image_url, ri.report_id, pr.project_name, pr.planting_date, n.ngo_name, pr.province
      FROM report_images ri
      JOIN planting_reports pr ON ri.report_id = pr.report_id
      JOIN ngos n ON pr.ngo_id = n.ngo_id
      WHERE pr.status = 'approved'
      ORDER BY ri.uploaded_at DESC
      LIMIT ? OFFSET ?
    `, [parseInt(limit), offset]);

    const [[{ total }]] = await db.query(`
      SELECT COUNT(*) as total FROM report_images ri
      JOIN planting_reports pr ON ri.report_id = pr.report_id
      WHERE pr.status = 'approved'
    `);

    res.json({ images, total });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch gallery' });
  }
};

module.exports = { getHeroStats, getTransparencyData, getApprovedReports, getNGODirectory, getGallery };
