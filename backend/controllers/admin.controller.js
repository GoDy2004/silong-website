const bcrypt = require('bcryptjs');
const db = require('../config/database');
const audit = require('../services/audit.service');

// Dashboard Stats
const getDashboardStats = async (req, res) => {
  try {
    const [[players]] = await db.query('SELECT COUNT(*) as count FROM game_players');
    const [[ngos]] = await db.query('SELECT COUNT(*) as count FROM ngos WHERE status = "active"');
    const [[revenue]] = await db.query('SELECT COALESCE(SUM(amount), 0) as total FROM revenue_records');
    const [[adRevenue]] = await db.query('SELECT COALESCE(SUM(amount), 0) as total FROM revenue_records WHERE source = "advertisement"');
    const [[coinRevenue]] = await db.query('SELECT COALESCE(SUM(amount), 0) as total FROM revenue_records WHERE source = "coin_purchase"');
    const [[treesSponsored]] = await db.query('SELECT COALESCE(SUM(tree_quantity), 0) as total FROM sponsorships');
    const [[treesPlanted]] = await db.query('SELECT COALESCE(SUM(tree_count), 0) as total FROM planting_reports WHERE status = "approved"');
    const [[pendingTx]] = await db.query('SELECT COUNT(*) as count FROM coin_purchase_requests WHERE status = "pending"');
    const [[pendingReports]] = await db.query('SELECT COUNT(*) as count FROM planting_reports WHERE status = "pending"');
    const [[approvedReports]] = await db.query('SELECT COUNT(*) as count FROM planting_reports WHERE status = "approved"');

    res.json({
      totalPlayers: players.count,
      totalNGOs: ngos.count,
      totalRevenue: parseFloat(revenue.total),
      adRevenue: parseFloat(adRevenue.total),
      coinRevenue: parseFloat(coinRevenue.total),
      treesSponsored: parseInt(treesSponsored.total),
      treesPlanted: parseInt(treesPlanted.total),
      pendingTransactions: pendingTx.count,
      pendingReports: pendingReports.count,
      approvedReports: approvedReports.count
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
};

// Payment Management
const getPayments = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let where = '';
    const params = [];
    if (status) { where = 'WHERE r.status = ?'; params.push(status); }

    const [payments] = await db.query(`
      SELECT r.*, p.package_name, p.coin_amount, gp.game_user_id, gp.username as player_name
      FROM coin_purchase_requests r
      JOIN coin_packages p ON r.package_id = p.package_id
      JOIN game_players gp ON r.player_id = gp.player_id
      ${where}
      ORDER BY r.submitted_at DESC
      LIMIT ? OFFSET ?
    `, [...params, parseInt(limit), offset]);

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) as total FROM coin_purchase_requests r ${where}`, params
    );

    res.json({ payments, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch payments' });
  }
};

const verifyPayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, admin_notes } = req.body;

    if (!['approved', 'rejected'].includes(action)) {
      return res.status(400).json({ error: 'Action must be approved or rejected' });
    }

    const [purchases] = await db.query(
      'SELECT * FROM coin_purchase_requests WHERE purchase_id = ?', [id]
    );
    if (!purchases.length) return res.status(404).json({ error: 'Purchase not found' });

    const purchase = purchases[0];
    if (purchase.status !== 'pending') {
      return res.status(400).json({ error: 'Purchase already processed' });
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(
        'UPDATE coin_purchase_requests SET status = ?, admin_notes = ?, verified_at = NOW(), verified_by = ? WHERE purchase_id = ?',
        [action, admin_notes, req.user.id, id]
      );

      if (action === 'approved') {
        const [pkg] = await conn.query('SELECT coin_amount FROM coin_packages WHERE package_id = ?', [purchase.package_id]);
        const coinAmount = pkg[0].coin_amount;

        // Upsert wallet
        await conn.query(
          'INSERT INTO player_wallets (player_id, coin_balance) VALUES (?, ?) ON DUPLICATE KEY UPDATE coin_balance = coin_balance + ?',
          [purchase.player_id, coinAmount, coinAmount]
        );

        await conn.query(
          'INSERT INTO wallet_transactions (player_id, transaction_type, amount, description, reference_id) VALUES (?, "credit", ?, ?, ?)',
          [purchase.player_id, coinAmount, `Coin purchase approved - Ref: ${purchase.gcash_reference_number}`, id]
        );

        // Record revenue
        await conn.query(
          'INSERT INTO revenue_records (source, amount, description, reference_id) VALUES ("coin_purchase", ?, ?, ?)',
          [purchase.amount_paid, `GCash Ref: ${purchase.gcash_reference_number}`, id]
        );
      }

      await conn.commit();
      await audit.log(`PAYMENT_${action.toUpperCase()}`, req.user.id, { purchaseId: id }, req.ip);
      res.json({ message: `Payment ${action} successfully` });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to process payment' });
  }
};

// NGO Management
const createNGO = async (req, res) => {
  try {
    const { username, email, password, ngo_name, description, contact_email, contact_phone, address } = req.body;

    const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length) return res.status(400).json({ error: 'Email already exists' });

    const hashed = await bcrypt.hash(password, 10);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const [userResult] = await conn.query(
        'INSERT INTO users (username, email, password, role) VALUES (?, ?, ?, "NGO")',
        [username, email, hashed]
      );
      await conn.query(
        'INSERT INTO ngos (user_id, ngo_name, description, contact_email, contact_phone, address) VALUES (?, ?, ?, ?, ?, ?)',
        [userResult.insertId, ngo_name, description, contact_email, contact_phone, address]
      );
      await conn.commit();
      await audit.log('NGO_CREATED', req.user.id, { ngo_name }, req.ip);
      res.status(201).json({ message: 'NGO created successfully' });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create NGO' });
  }
};

const getNGOs = async (req, res) => {
  try {
    const [ngos] = await db.query(`
      SELECT n.*, u.username, u.email,
        (SELECT COUNT(*) FROM planting_reports pr WHERE pr.ngo_id = n.ngo_id AND pr.status = 'approved') as projects_completed,
        (SELECT COALESCE(SUM(pr.tree_count),0) FROM planting_reports pr WHERE pr.ngo_id = n.ngo_id AND pr.status = 'approved') as trees_planted
      FROM ngos n
      JOIN users u ON n.user_id = u.id
      ORDER BY n.created_at DESC
    `);
    res.json(ngos);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch NGOs' });
  }
};

const updateNGO = async (req, res) => {
  try {
    const { id } = req.params;
    const { ngo_name, description, contact_email, contact_phone, address, status } = req.body;
    await db.query(
      'UPDATE ngos SET ngo_name = ?, description = ?, contact_email = ?, contact_phone = ?, address = ?, status = ? WHERE ngo_id = ?',
      [ngo_name, description, contact_email, contact_phone, address, status, id]
    );
    await audit.log('NGO_UPDATED', req.user.id, { ngo_id: id }, req.ip);
    res.json({ message: 'NGO updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update NGO' });
  }
};

const toggleNGOStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const [ngos] = await db.query('SELECT status FROM ngos WHERE ngo_id = ?', [id]);
    if (!ngos.length) return res.status(404).json({ error: 'NGO not found' });
    const newStatus = ngos[0].status === 'active' ? 'inactive' : 'active';
    await db.query('UPDATE ngos SET status = ? WHERE ngo_id = ?', [newStatus, id]);
    await audit.log('NGO_STATUS_CHANGE', req.user.id, { ngo_id: id, newStatus }, req.ip);
    res.json({ message: `NGO ${newStatus}`, status: newStatus });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update NGO status' });
  }
};

// Report Verification
const getReports = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let where = '';
    const params = [];
    if (status) { where = 'WHERE r.status = ?'; params.push(status); }

    const [reports] = await db.query(`
      SELECT r.*, n.ngo_name,
        (SELECT JSON_ARRAYAGG(image_url) FROM report_images ri WHERE ri.report_id = r.report_id) as images
      FROM planting_reports r
      JOIN ngos n ON r.ngo_id = n.ngo_id
      ${where}
      ORDER BY r.created_at DESC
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

const verifyReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, admin_remarks } = req.body;

    if (!['approved', 'rejected'].includes(action)) {
      return res.status(400).json({ error: 'Invalid action' });
    }

    const approvedAt = action === 'approved' ? new Date() : null;
    await db.query(
      'UPDATE planting_reports SET status = ?, admin_remarks = ?, approved_at = ?, reviewed_by = ? WHERE report_id = ?',
      [action, admin_remarks, approvedAt, req.user.id, id]
    );

    await audit.log(`REPORT_${action.toUpperCase()}`, req.user.id, { reportId: id }, req.ip);
    res.json({ message: `Report ${action}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to verify report' });
  }
};

// Revenue
const getRevenue = async (req, res) => {
  try {
    const [records] = await db.query(`
      SELECT source, SUM(amount) as total FROM revenue_records GROUP BY source
    `);
    const [[{ grand_total }]] = await db.query('SELECT COALESCE(SUM(amount), 0) as grand_total FROM revenue_records');
    const [monthly] = await db.query(`
      SELECT DATE_FORMAT(created_at, '%Y-%m') as month, source, SUM(amount) as total
      FROM revenue_records
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
      GROUP BY month, source
      ORDER BY month DESC
    `);
    const [allocations] = await db.query(`
      SELECT fa.*, n.ngo_name FROM fund_allocations fa JOIN ngos n ON fa.ngo_id = n.ngo_id ORDER BY fa.created_at DESC LIMIT 20
    `);
    // ---- The obligation side ----
    //
    // Sponsorships are NOT revenue. A sponsorship spends coins, and those
    // coins were either bought with GCash — already counted here as
    // coin_purchase — or earned by playing, which brought in no money at
    // all. Recording them as income would double-count the first and
    // invent the second.
    //
    // What they are is a promise: every sponsored sapling is a tree
    // somebody has to pay a partner NGO to plant. That belongs beside the
    // revenue, not inside it, so the admin can see whether the money
    // coming in covers what has been committed.
    const [[sponsored]] = await db.query(
      'SELECT COALESCE(SUM(tree_quantity), 0) AS n FROM sponsorships'
    );
    const [[planted]] = await db.query(
      `SELECT COALESCE(SUM(tree_count), 0) AS n FROM planting_reports WHERE status = 'approved'`
    );
    const [[allocated]] = await db.query(
      'SELECT COALESCE(SUM(amount), 0) AS total FROM fund_allocations'
    );

    // ---- The running-costs side ----
    //
    // The backend has to be hosted, so a fixed slice of EVERY peso that
    // comes in — ad revenue and coin purchases alike — is kept back
    // before any of it is counted as available for saplings. Reading
    // these from revenue_settings rather than hardcoding them means the
    // admin can correct the exchange rate when it drifts without a deploy.
    const [settingRows] = await db.query(
      `SELECT setting_key, setting_value FROM revenue_settings
        WHERE setting_key IN
          ('sapling_cost_php','operating_percent','hosting_cost_usd_monthly','usd_to_php')`
    );
    const setting = (key, fallback) => {
      const row = settingRows.find(r => r.setting_key === key);
      const n = parseFloat(row?.setting_value);
      return Number.isFinite(n) ? n : fallback;
    };

    const saplingCost = setting('sapling_cost_php', 25);
    const operatingPercent = setting('operating_percent', 10);
    const hostingUsd = setting('hosting_cost_usd_monthly', 5);
    const usdToPhp = setting('usd_to_php', 62.79);

    const saplingsSponsored = parseInt(sponsored.n, 10);
    const moneyIn = parseFloat(grand_total);
    const operatingSlice = moneyIn * (operatingPercent / 100);
    const hostingPhpMonthly = hostingUsd * usdToPhp;

    res.json({
      records,
      grandTotal: moneyIn,
      monthly,
      allocations,
      commitments: {
        saplings_sponsored: saplingsSponsored,
        saplings_planted: parseInt(planted.n, 10),
        sapling_cost_php: saplingCost,
        committed_php: saplingsSponsored * saplingCost,
        allocated_php: parseFloat(allocated.total),
        // Money in, minus what is held back to keep the service running.
        // This — not grandTotal — is the figure a commitment has to be
        // measured against, otherwise the page reports headroom that is
        // already spoken for by next month's hosting bill.
        operating_percent: operatingPercent,
        operating_slice_php: parseFloat(operatingSlice.toFixed(2)),
        available_for_saplings_php: parseFloat((moneyIn - operatingSlice).toFixed(2)),

        // THREE FIGURES, THREE DIFFERENT QUESTIONS.
        //
        // available_for_saplings_php — the whole earmark, before anything
        //   is promised or paid. Useful as a total, useless as a limit.
        //
        // unallocated_php — cash still in hand. This is what bounds a
        //   transfer to an NGO: you cannot wire money you have spent.
        //
        // spare_php — what is free to back NEW sponsorships. A sponsorship
        //   promises a tree and an allocation pays for one; they are two
        //   stages of the same peso, so the LARGER of the two is what has
        //   really been spoken for. Subtracting both would charge every
        //   sponsorship twice and close the game long before the money ran
        //   out; subtracting only the promises would miss money given to an
        //   NGO over and above the trees players asked for.
        unallocated_php: parseFloat((moneyIn - operatingSlice - parseFloat(allocated.total)).toFixed(2)),
        spoken_for_php: parseFloat(Math.max(saplingsSponsored * saplingCost, parseFloat(allocated.total)).toFixed(2)),
        spare_php: parseFloat((moneyIn - operatingSlice
                    - Math.max(saplingsSponsored * saplingCost, parseFloat(allocated.total))).toFixed(2)),
        hosting_php_monthly: parseFloat(hostingPhpMonthly.toFixed(2)),
        hosting_months_covered: hostingPhpMonthly > 0
          ? parseFloat((operatingSlice / hostingPhpMonthly).toFixed(2))
          : null,
        // The monthly income at which the slice covers hosting by itself.
        break_even_revenue_php_monthly: operatingPercent > 0
          ? parseFloat((hostingPhpMonthly / (operatingPercent / 100)).toFixed(2))
          : null
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch revenue' });
  }
};

const addRevenue = async (req, res) => {
  try {
    const { source, amount, description } = req.body;

    // 'sponsorship' is in the column's enum but must never be written.
    // Sponsorships spend coins that were already recorded as a
    // coin_purchase, so booking them again would count the same pesos
    // twice and overstate how much money the project has actually taken in.
    if (source === 'sponsorship') {
      return res.status(400).json({
        error: 'Sponsorships are not revenue — the coins behind them were already recorded as a coin purchase. Record the money, not the spend.'
      });
    }
    // Two sources, and they are the only two. 'donation' was removed with
    // the donations feature: leaving it accepted here would let revenue be
    // booked against a source nothing produces and no page explains, which
    // is worse than not having it at all.
    if (!['advertisement', 'coin_purchase'].includes(source)) {
      return res.status(400).json({ error: 'Source must be advertisement or coin_purchase' });
    }
    if (!(Number(amount) > 0)) {
      return res.status(400).json({ error: 'Amount must be greater than zero' });
    }
    await db.query(
      'INSERT INTO revenue_records (source, amount, description) VALUES (?, ?, ?)',
      [source, amount, description]
    );
    res.status(201).json({ message: 'Revenue recorded' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add revenue' });
  }
};

/**
 * How much money is still free to hand to an NGO.
 *
 *   revenue  -  operating slice  -  everything already allocated
 *
 * The operating slice is held back first because hosting has to be paid
 * whatever else happens. Subtracting past allocations is what stops the
 * same peso being promised to two NGOs.
 */
const unallocatedFunds = async () => {
  const [[row]] = await db.query(`
    SELECT
      (SELECT COALESCE(SUM(amount), 0) FROM revenue_records)   AS revenue,
      (SELECT COALESCE(SUM(amount), 0) FROM fund_allocations)  AS allocated,
      COALESCE((SELECT setting_value FROM revenue_settings
                WHERE setting_key = 'operating_percent'), 10)  AS operating_percent
  `);
  const revenue = parseFloat(row.revenue) || 0;
  const allocated = parseFloat(row.allocated) || 0;
  const operating = revenue * (parseFloat(row.operating_percent) / 100);
  const earmarked = revenue - operating;
  return {
    revenue,
    allocated,
    earmarked: parseFloat(earmarked.toFixed(2)),
    remaining: parseFloat((earmarked - allocated).toFixed(2))
  };
};

const createAllocation = async (req, res) => {
  try {
    const { ngo_id, amount, description, allocation_date } = req.body;

    // This handler previously inserted whatever it was given: no amount
    // check, no NGO check, no balance check, no audit entry. An admin
    // could allocate a million pesos the project does not have, and
    // nothing recorded who did it.
    const value = parseFloat(amount);
    if (!Number.isFinite(value) || value <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than zero' });
    }
    if (!ngo_id) {
      return res.status(400).json({ error: 'An NGO must be selected' });
    }

    const [[ngo]] = await db.query(
      'SELECT ngo_id, ngo_name, status FROM ngos WHERE ngo_id = ?', [ngo_id]
    );
    if (!ngo) {
      return res.status(404).json({ error: 'NGO not found' });
    }
    if (ngo.status !== 'active') {
      return res.status(400).json({ error: `${ngo.ngo_name} is not an active partner.` });
    }

    // THE BALANCE GUARD.
    const funds = await unallocatedFunds();
    if (value > funds.remaining) {
      return res.status(400).json({
        error: funds.remaining <= 0
          ? 'There are no unallocated funds left to distribute.'
          : `Only PHP ${funds.remaining.toFixed(2)} is left to allocate.`,
        code: 'INSUFFICIENT_FUNDS',
        remaining_php: funds.remaining,
        requested_php: value
      });
    }

    await db.query(
      'INSERT INTO fund_allocations (ngo_id, amount, description, allocation_date, created_by) VALUES (?, ?, ?, ?, ?)',
      [ngo_id, value, description || null, allocation_date || new Date().toISOString().slice(0, 10), req.user.id]
    );

    await audit.log('FUNDS_ALLOCATED', req.user.id, {
      ngo_id, ngo_name: ngo.ngo_name, amount: value,
      remaining_after: parseFloat((funds.remaining - value).toFixed(2))
    }, req.ip);

    const after = await unallocatedFunds();
    res.status(201).json({
      message: 'Fund allocated',
      remaining_php: after.remaining
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create allocation' });
  }
};

// Audit Logs
const getAuditLogs = async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;
    const [logs] = await db.query(`
      SELECT al.*, u.username, u.role
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ORDER BY al.created_at DESC
      LIMIT ? OFFSET ?
    `, [parseInt(limit), offset]);
    const [[{ total }]] = await db.query('SELECT COUNT(*) as total FROM audit_logs');
    res.json({ logs, total });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
};

module.exports = {
  getDashboardStats, getPayments, verifyPayment,
  createNGO, getNGOs, updateNGO, toggleNGOStatus,
  getReports, verifyReport,
  getRevenue, addRevenue, createAllocation,
  getAuditLogs
};