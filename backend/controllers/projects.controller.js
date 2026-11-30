const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const audit = require('../services/audit.service');

// ============================================================
// REFORESTATION PROJECTS
//
// An administrator creates a project: a named planting effort with a place,
// a species, a target number of saplings and (optionally) the NGO that will
// plant it. Active projects appear in the game when the player presses
// Sponsor Sapling, and the player chooses which one their 12,000 coins go to.
//
// "sponsored" is never stored on the project. It is always counted from the
// sponsorships table, so it cannot drift from what players actually did.
// ============================================================

const STATUSES = ['active', 'completed', 'closed'];

// One query shape for every list, so admin, game and public portal agree.
const PROJECT_SELECT = `
  SELECT p.*,
         n.ngo_name,
         COALESCE(s.sponsored, 0)  AS sponsored_saplings,
         COALESCE(s.sponsors, 0)   AS sponsor_count,
         GREATEST(0, p.target_saplings - COALESCE(s.sponsored, 0)) AS remaining_saplings
  FROM reforestation_projects p
  LEFT JOIN ngos n ON n.ngo_id = p.ngo_id
  LEFT JOIN (
    SELECT project_id,
           SUM(tree_quantity)        AS sponsored,
           COUNT(DISTINCT player_id) AS sponsors
    FROM sponsorships
    WHERE project_id IS NOT NULL
    GROUP BY project_id
  ) s ON s.project_id = p.project_id
`;

const toInt = (v) => {
  const n = parseInt(v, 10);
  return Number.isInteger(n) ? n : null;
};
const clean = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};

const shape = (row) => ({
  ...row,
  sponsored_saplings: Number(row.sponsored_saplings) || 0,
  sponsor_count: Number(row.sponsor_count) || 0,
  remaining_saplings: Number(row.remaining_saplings) || 0,
  progress_percent: row.target_saplings > 0
    ? Math.min(100, Math.round((Number(row.sponsored_saplings) || 0) / row.target_saplings * 100))
    : 0,
  location: [row.barangay, row.municipality, row.province].filter(Boolean).join(', ')
});

const removeUploadedFile = (url) => {
  if (!url || !url.startsWith('/uploads/projects/')) return;
  const file = path.join(__dirname, '..', url);
  fs.promises.unlink(file).catch(() => {});
};

// ---------------- Game / public ----------------

/** Active projects that still need saplings, for the in-game picker. */
const listOpenProjects = async (req, res) => {
  try {
    const [rows] = await db.query(`
      ${PROJECT_SELECT}
      WHERE p.status = 'active'
        AND (p.end_date IS NULL OR p.end_date >= CURDATE())
        AND p.target_saplings > COALESCE(s.sponsored, 0)
      ORDER BY p.created_at DESC
    `);
    const projects = rows.map(shape).map(p => ({
      project_id: p.project_id,
      title: p.title,
      description: p.description,
      ngo_name: p.ngo_name,
      tree_species: p.tree_species,
      location: p.location,
      image_url: p.image_url,
      target_saplings: p.target_saplings,
      sponsored_saplings: p.sponsored_saplings,
      remaining_saplings: p.remaining_saplings,
      progress_percent: p.progress_percent,
      end_date: p.end_date
    }));
    res.json({ projects });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load projects' });
  }
};

// ---------------- Admin ----------------

const adminListProjects = async (req, res) => {
  try {
    const { status } = req.query;
    const where = STATUSES.includes(status) ? 'WHERE p.status = ?' : '';
    const [rows] = await db.query(
      `${PROJECT_SELECT} ${where} ORDER BY FIELD(p.status, 'active', 'completed', 'closed'), p.created_at DESC`,
      where ? [status] : []
    );
    res.json(rows.map(shape));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load projects' });
  }
};

const validate = (body, { partial = false } = {}) => {
  const errors = [];
  const title = clean(body.title);
  const target = toInt(body.target_saplings);

  if (!partial || body.title !== undefined) {
    if (!title) errors.push('Title is required');
    else if (title.length > 150) errors.push('Title must be 150 characters or fewer');
  }
  if (!partial || body.target_saplings !== undefined) {
    if (!target || target < 1) errors.push('Target saplings must be at least 1');
    else if (target > 1000000) errors.push('Target saplings is unrealistically large');
  }
  const start = clean(body.start_date);
  const end = clean(body.end_date);
  if (start && end && end < start) errors.push('End date cannot be before the start date');
  if (body.status !== undefined && !STATUSES.includes(body.status)) {
    errors.push('Status must be active, completed or closed');
  }
  return errors;
};

const createProject = async (req, res) => {
  try {
    const errors = validate(req.body);
    if (errors.length) {
      if (req.file) removeUploadedFile(`/uploads/projects/${req.file.filename}`);
      return res.status(400).json({ error: errors.join('. ') });
    }

    const ngoId = toInt(req.body.ngo_id);
    if (ngoId) {
      const [[ngo]] = await db.query('SELECT ngo_id FROM ngos WHERE ngo_id = ?', [ngoId]);
      if (!ngo) return res.status(400).json({ error: 'Selected NGO does not exist' });
    }

    const imageUrl = req.file ? `/uploads/projects/${req.file.filename}` : null;
    const [result] = await db.query(
      `INSERT INTO reforestation_projects
         (title, description, ngo_id, tree_species, province, municipality, barangay,
          target_saplings, image_url, start_date, end_date, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      [
        clean(req.body.title), clean(req.body.description), ngoId,
        clean(req.body.tree_species), clean(req.body.province),
        clean(req.body.municipality), clean(req.body.barangay),
        toInt(req.body.target_saplings), imageUrl,
        clean(req.body.start_date), clean(req.body.end_date), req.user.id
      ]
    );

    await audit.log('PROJECT_CREATED', req.user.id,
      { project_id: result.insertId, title: clean(req.body.title), target: toInt(req.body.target_saplings) }, req.ip);

    const [[row]] = await db.query(`${PROJECT_SELECT} WHERE p.project_id = ?`, [result.insertId]);
    res.status(201).json(shape(row));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create project' });
  }
};

const updateProject = async (req, res) => {
  try {
    const id = toInt(req.params.id);
    const [[current]] = await db.query(`${PROJECT_SELECT} WHERE p.project_id = ?`, [id]);
    if (!current) return res.status(404).json({ error: 'Project not found' });

    const errors = validate(req.body, { partial: true });
    if (errors.length) {
      if (req.file) removeUploadedFile(`/uploads/projects/${req.file.filename}`);
      return res.status(400).json({ error: errors.join('. ') });
    }

    const sponsored = Number(current.sponsored_saplings) || 0;
    const target = req.body.target_saplings !== undefined ? toInt(req.body.target_saplings) : current.target_saplings;
    if (target < sponsored) {
      return res.status(400).json({
        error: `Players have already sponsored ${sponsored} saplings for this project, so the target cannot go below that.`
      });
    }

    let status = req.body.status !== undefined ? req.body.status : current.status;
    // A project that is full cannot be marked active: the game would list a
    // project nobody can sponsor. Raising the target reopens it instead.
    if (status === 'active' && sponsored >= target) status = 'completed';
    // A completed project whose target was raised goes back to accepting.
    if (current.status === 'completed' && req.body.status === undefined && sponsored < target) status = 'active';

    const ngoId = req.body.ngo_id !== undefined ? toInt(req.body.ngo_id) : current.ngo_id;
    if (ngoId) {
      const [[ngo]] = await db.query('SELECT ngo_id FROM ngos WHERE ngo_id = ?', [ngoId]);
      if (!ngo) return res.status(400).json({ error: 'Selected NGO does not exist' });
    }

    let imageUrl = current.image_url;
    if (req.file) {
      imageUrl = `/uploads/projects/${req.file.filename}`;
      removeUploadedFile(current.image_url);
    } else if (req.body.remove_image === 'true' || req.body.remove_image === true) {
      removeUploadedFile(current.image_url);
      imageUrl = null;
    }

    const pick = (key) => (req.body[key] !== undefined ? clean(req.body[key]) : current[key]);

    await db.query(
      `UPDATE reforestation_projects
       SET title = ?, description = ?, ngo_id = ?, tree_species = ?, province = ?,
           municipality = ?, barangay = ?, target_saplings = ?, image_url = ?,
           start_date = ?, end_date = ?, status = ?
       WHERE project_id = ?`,
      [
        pick('title'), pick('description'), ngoId, pick('tree_species'), pick('province'),
        pick('municipality'), pick('barangay'), target, imageUrl,
        pick('start_date'), pick('end_date'), status, id
      ]
    );

    await audit.log('PROJECT_UPDATED', req.user.id, { project_id: id, status, target }, req.ip);

    const [[row]] = await db.query(`${PROJECT_SELECT} WHERE p.project_id = ?`, [id]);
    res.json(shape(row));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update project' });
  }
};

/**
 * Deletes a project nobody has sponsored yet. Once a player has put coins
 * into it, it is part of the transparency record and can only be closed.
 */
const deleteProject = async (req, res) => {
  try {
    const id = toInt(req.params.id);
    const [[project]] = await db.query('SELECT * FROM reforestation_projects WHERE project_id = ?', [id]);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM sponsorships WHERE project_id = ?', [id]);
    if (n > 0) {
      return res.status(409).json({
        error: 'Players have already sponsored saplings for this project. Close it instead of deleting it, so the record stays.'
      });
    }

    await db.query('DELETE FROM reforestation_projects WHERE project_id = ?', [id]);
    removeUploadedFile(project.image_url);
    await audit.log('PROJECT_DELETED', req.user.id, { project_id: id, title: project.title }, req.ip);
    res.json({ message: 'Project deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete project' });
  }
};

/** Who sponsored a project, newest first. */
const getProjectSponsors = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT s.sponsorship_id, s.tree_quantity, s.coins_spent, s.status, s.created_at,
             gp.username, gp.game_user_id
      FROM sponsorships s
      JOIN game_players gp ON gp.player_id = s.player_id
      WHERE s.project_id = ?
      ORDER BY s.created_at DESC
      LIMIT 200
    `, [toInt(req.params.id)]);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load sponsors' });
  }
};

module.exports = {
  PROJECT_SELECT,
  listOpenProjects,
  adminListProjects, createProject, updateProject, deleteProject, getProjectSponsors
};
