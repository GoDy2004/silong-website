const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../config/database');
const notifService = require('../services/notification.service');
const revenueService = require('../services/revenue.service');

// ---------------- Rewarded ads config ----------------
const MAX_ADS_PER_HOUR = 3;
const MAX_ADS_PER_DAY = 10;
const MIN_SECONDS_BETWEEN_ADS = 20;

// Marks that the player just did a real gameplay action (water/sell/collect/
// plant/etc). Watching an ad deliberately does NOT call this — that's what
// forces "must play again before the next ad" in checkAdEligibility below.
const touchPlayerAction = async (pid) => {
  await db.query(
    `INSERT INTO player_game_progress (player_id, last_action_at)
     VALUES (?, NOW())
     ON DUPLICATE KEY UPDATE last_action_at = NOW()`,
    [pid]
  );
};

// Register a new game account
const gameRegister = async (req, res) => {
  try {
    const { username, password, email, age, gender } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'username and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const [existing] = await db.query(
      'SELECT player_id FROM game_players WHERE username = ?', [username]
    );
    if (existing.length) {
      return res.status(409).json({ error: 'Username already taken' });
    }

    // age comes in as text from the game UI; store it only if it's a real number
    const parsedAge = parseInt(age, 10);
    const ageValue = Number.isInteger(parsedAge) ? parsedAge : null;
    const genderValue = gender && String(gender).trim() !== '' ? String(gender).trim() : null;

    const password_hash = await bcrypt.hash(password, 10);
    // game_user_id doubles as the username for simple device/account identification
    const [result] = await db.query(
      `INSERT INTO game_players (game_user_id, username, email, password_hash, age, gender)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [username, username, email || null, password_hash, ageValue, genderValue]
    );

    const player_id = result.insertId;

    // Ensure wallet + progress rows exist
    await db.query('INSERT IGNORE INTO player_wallets (player_id, coin_balance) VALUES (?, 0)', [player_id]);
    await db.query('INSERT IGNORE INTO player_game_progress (player_id) VALUES (?)', [player_id]);

    // New accounts get a session id straight away, for the same reason
    // logins do -- see the note in gameLogin below.
    const session_id = crypto.randomBytes(16).toString('hex');
    await db.query(
      'UPDATE game_players SET active_session_id = ? WHERE player_id = ?',
      [session_id, player_id]
    );

    const token = jwt.sign(
      { player_id, game_user_id: username, session_id },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.status(201).json({ token, player_id, username });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed' });
  }
};

// Game Login - verifies username + password against the database
const gameLogin = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'username and password are required' });
    }

    const [players] = await db.query(
      'SELECT * FROM game_players WHERE username = ?', [username]
    );
    const player = players[0];

    if (!player || !player.password_hash) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const valid = await bcrypt.compare(password, player.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // Ensure wallet + progress rows exist (covers accounts created before this update)
    await db.query('INSERT IGNORE INTO player_wallets (player_id, coin_balance) VALUES (?, 0)', [player.player_id]);
    await db.query('INSERT IGNORE INTO player_game_progress (player_id) VALUES (?)', [player.player_id]);

    // Clear notifications the player has already seen, so the bell starts
    // clean on each login. UNREAD ones are deliberately kept: an admin may
    // have approved a payment or logged a planting while they were away,
    // and deleting those would mean they never find out.
    await db.query(
      'DELETE FROM notifications WHERE player_id = ? AND is_read = 1',
      [player.player_id]
    );

    // ONE DEVICE AT A TIME.
    //
    // A fresh session id is minted on every login, stored on the player
    // row, and carried inside the token. gameAuth rejects any token whose
    // session id is not the current one, so signing in elsewhere signs the
    // previous device out. Without this, two devices on one account
    // autosave over each other every five seconds and whichever wrote last
    // wins -- quietly destroying trees, leaves and coins.
    const session_id = crypto.randomBytes(16).toString('hex');
    await db.query(
      'UPDATE game_players SET active_session_id = ? WHERE player_id = ?',
      [session_id, player.player_id]
    );

    const token = jwt.sign(
      { player_id: player.player_id, game_user_id: player.game_user_id, session_id },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ token, player_id: player.player_id, username: player.username });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Game login failed' });
  }
};

// Middleware for game auth
const gameAuth = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Token required' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const [[row]] = await db.query(
      'SELECT active_session_id FROM game_players WHERE player_id = ?',
      [decoded.player_id]
    );
    if (!row) return res.status(401).json({ error: 'Account not found' });

    // Tokens issued before this update carry no session_id. Accepting them
    // would leave the old two-devices-at-once behaviour in place, so they
    // are refused and the player simply signs in again.
    //
    // The distinct code lets the game tell "you were signed out elsewhere"
    // apart from an expired token, and show the right message.
    if (!decoded.session_id || row.active_session_id !== decoded.session_id) {
      return res.status(401).json({
        error: 'Someone signed in to this account on another device.',
        code: 'SESSION_REPLACED'
      });
    }

    req.gamePlayer = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid game token' });
  }
};

const getPlayerProfile = async (req, res) => {
  try {
    const [players] = await db.query(
      'SELECT player_id, game_user_id, username, email, created_at FROM game_players WHERE player_id = ?',
      [req.gamePlayer.player_id]
    );
    if (!players.length) return res.status(404).json({ error: 'Player not found' });
    res.json(players[0]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

const getWallet = async (req, res) => {
  try {
    const [wallets] = await db.query(
      'SELECT * FROM player_wallets WHERE player_id = ?', [req.gamePlayer.player_id]
    );
    const wallet = wallets[0] || { coin_balance: 0 };

    const [transactions] = await db.query(
      'SELECT * FROM wallet_transactions WHERE player_id = ? ORDER BY created_at DESC LIMIT 20',
      [req.gamePlayer.player_id]
    );

    res.json({ coin_balance: wallet.coin_balance, transactions });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch wallet' });
  }
};

const getCoinBalance = async (req, res) => {
  try {
    const [wallets] = await db.query(
      'SELECT coin_balance FROM player_wallets WHERE player_id = ?',
      [req.gamePlayer.player_id]
    );
    res.json({ coin_balance: wallets[0]?.coin_balance || 0 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch balance' });
  }
};

const getPurchaseStatus = async (req, res) => {
  try {
    const [purchases] = await db.query(`
      SELECT r.purchase_id, r.status, r.submitted_at, r.verified_at, r.admin_notes,
        p.package_name, p.coin_amount, r.amount_paid, r.gcash_reference_number
      FROM coin_purchase_requests r
      JOIN coin_packages p ON r.package_id = p.package_id
      WHERE r.player_id = ?
      ORDER BY r.submitted_at DESC
      LIMIT 10
    `, [req.gamePlayer.player_id]);
    res.json(purchases);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch purchase status' });
  }
};

// Submit coin purchase from game.
//
// The player must first upload their GCash receipt (POST /receipts/scan),
// which OCR reads to fill in the reference number. The purchase then points
// at that receipt, so the admin sees the real screenshot when verifying.
// The player may still correct a misread reference; reference_edited
// records that so the admin knows to look closely.
const submitPurchase = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;
    const { package_id, amount_paid, receipt_id } = req.body;
    const reference = String(req.body.gcash_reference_number || '').replace(/\D/g, '');

    if (!package_id || !amount_paid || !reference) {
      return res.status(400).json({ error: 'package_id, amount_paid, and gcash_reference_number are required' });
    }
    if (!receipt_id) {
      return res.status(400).json({
        error: 'Upload a screenshot of your GCash receipt first.',
        code: 'RECEIPT_REQUIRED'
      });
    }
    if (reference.length < 10 || reference.length > 20) {
      return res.status(400).json({ error: 'A GCash reference number is 13 digits. Please check it.' });
    }

    const [pkgs] = await db.query('SELECT * FROM coin_packages WHERE package_id = ? AND is_active = 1', [package_id]);
    if (!pkgs.length) return res.status(404).json({ error: 'Package not found' });

    const [[receipt]] = await db.query(
      'SELECT * FROM gcash_receipts WHERE receipt_id = ? AND player_id = ?', [receipt_id, pid]
    );
    if (!receipt) return res.status(404).json({ error: 'Receipt not found. Please upload it again.' });
    if (receipt.purchase_id) {
      return res.status(409).json({ error: 'This receipt has already been used for a purchase.', code: 'RECEIPT_ALREADY_USED' });
    }

    // Check for duplicate reference number (ignoring spaces older rows may hold)
    const [dupes] = await db.query(
      `SELECT purchase_id FROM coin_purchase_requests
       WHERE REPLACE(REPLACE(gcash_reference_number, ' ', ''), '-', '') = ?`,
      [reference]
    );
    if (dupes.length) return res.status(409).json({ error: 'Reference number already used' });

    const edited = receipt.ocr_reference ? (receipt.ocr_reference !== reference ? 1 : 0) : 1;

    const conn = await db.getConnection();
    let purchaseId;
    try {
      await conn.beginTransaction();
      const [result] = await conn.query(
        `INSERT INTO coin_purchase_requests
           (player_id, package_id, amount_paid, gcash_reference_number, receipt_id, reference_edited)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [pid, package_id, amount_paid, reference, receipt.receipt_id, edited]
      );
      purchaseId = result.insertId;
      // Guarded so a double-tap cannot attach one receipt to two purchases.
      const [link] = await conn.query(
        'UPDATE gcash_receipts SET purchase_id = ? WHERE receipt_id = ? AND purchase_id IS NULL',
        [purchaseId, receipt.receipt_id]
      );
      if (link.affectedRows !== 1) {
        await conn.rollback();
        return res.status(409).json({ error: 'This receipt has already been used for a purchase.', code: 'RECEIPT_ALREADY_USED' });
      }
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    res.status(201).json({
      message: 'Purchase request submitted. Awaiting admin verification.',
      purchase_id: purchaseId
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to submit purchase' });
  }
};

// DISABLED: this accepted `coins_to_spend` and `tree_quantity` straight
// from the client, letting a modified build sponsor any number of saplings
// for any price. Sponsorship is now handled ONLY by
// POST /api/game/convert (conversion.controller.js), which reads the rate
// from conversion_settings and computes the cost server-side.
//
// Kept as an explicit 410 so any old client build fails loudly rather than
// silently doing nothing.
const spendCoins = async (req, res) => {
  console.warn(`Deprecated /game/sponsor called by player ${req.gamePlayer?.player_id}`);
  return res.status(410).json({
    error: 'This endpoint has been removed. Use /api/game/convert to sponsor saplings.'
  });
};

const getSponsorships = async (req, res) => {
  try {
    const [sponsorships] = await db.query(`
      SELECT s.*, n.ngo_name, rp.title AS project_title
      FROM sponsorships s
      LEFT JOIN ngos n ON s.ngo_id = n.ngo_id
      LEFT JOIN reforestation_projects rp ON rp.project_id = s.project_id
      WHERE s.player_id = ?
      ORDER BY s.created_at DESC
    `, [req.gamePlayer.player_id]);
    res.json(sponsorships);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch sponsorships' });
  }
};

// =====================================================
// AUTO-SAVE / PROGRESS
// =====================================================

// Load saved world state (leaves held, position, planted trees, lifetime counters)
const getProgress = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;
    await db.query('INSERT IGNORE INTO player_game_progress (player_id) VALUES (?)', [pid]);

    const [rows] = await db.query(
      'SELECT * FROM player_game_progress WHERE player_id = ?', [pid]
    );
    const progress = rows[0];

    const [wallets] = await db.query(
      'SELECT coin_balance FROM player_wallets WHERE player_id = ?', [pid]
    );

    res.json({
      leaf_count: progress.leaf_count,
      leaves_by_type: progress.leaves_by_type || {},
      tutorial_step: progress.tutorial_step || 0,
      seeds: progress.seeds_owned || { narra_seed: 5 },
      selected_seed: progress.selected_seed || 'starter_seed',
      pos_x: progress.pos_x,
      pos_y: progress.pos_y,
      planted_trees: progress.planted_trees || {},
      total_leaves_collected: progress.total_leaves_collected,
      total_leaves_sold: progress.total_leaves_sold,
      total_trees_watered: progress.total_trees_watered,
      total_coins_earned: progress.total_coins_earned,
      coin_balance: wallets[0]?.coin_balance || 0,
      last_saved: progress.last_saved
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load progress' });
  }
};

// Auto-save world state. Called periodically and on key events by the game client.
const saveProgress = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;
    const {
      leaf_count, leaves_by_type, seeds, selected_seed, pos_x, pos_y,
      planted_trees, total_leaves_collected, allow_empty_trees
    } = req.body;

    const [[prev]] = await db.query(
      'SELECT total_leaves_collected FROM player_game_progress WHERE player_id = ?', [pid]
    );
    const prevCollected = prev?.total_leaves_collected || 0;

    await db.query(
      `INSERT INTO player_game_progress
         (player_id, leaf_count, leaves_by_type, seeds_owned, selected_seed, pos_x, pos_y, planted_trees, total_leaves_collected)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         leaf_count = VALUES(leaf_count),
         leaves_by_type = VALUES(leaves_by_type),
         seeds_owned = VALUES(seeds_owned),
         selected_seed = VALUES(selected_seed),
         pos_x = VALUES(pos_x),
         pos_y = VALUES(pos_y),
         planted_trees = COALESCE(VALUES(planted_trees), planted_trees),
         total_leaves_collected = VALUES(total_leaves_collected)`,
      [
        pid,
        leaf_count ?? 0,
        // Empty is meaningful here (the player sold everything), so unlike
        // planted_trees this is stored as-is rather than preserved.
        leaves_by_type ? JSON.stringify(leaves_by_type) : JSON.stringify({}),
        seeds ? JSON.stringify(seeds) : JSON.stringify({ narra_seed: 5 }),
        selected_seed || 'starter_seed',
        pos_x ?? 0,
        pos_y ?? 0,
        // An empty tree list is ambiguous: it can mean "the client never
        // loaded, don't overwrite anything" OR "the player genuinely
        // shovelled their last tree". The client sets allow_empty_trees
        // only once a load has succeeded, so an empty list is trusted
        // then and ignored otherwise (NULL -> the COALESCE below keeps
        // what was already saved).
        (planted_trees && typeof planted_trees === 'object' &&
          (Object.keys(planted_trees).length > 0 || allow_empty_trees === true))
          ? JSON.stringify(planted_trees)
          : null,
        total_leaves_collected ?? 0
      ]
    );

    // Lifetime leaf-collection achievement check (safe to call repeatedly)
    if (total_leaves_collected) {
      await notifService.checkAchievements(pid, 'collect_leaves', total_leaves_collected);

      // Weekly task progress only wants the delta since the last save, not the running total
      const delta = total_leaves_collected - prevCollected;
      if (delta > 0) {
        await notifService.updateWeeklyTaskProgress(pid, 'collect_leaves', delta);
        await touchPlayerAction(pid);
      }
    }

    res.json({ message: 'Progress saved', saved_at: new Date().toISOString() });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save progress' });
  }
};

// Highest number of leaves accepted in one sale. A request above this is a
// tampered client, not a player.
//
// 500 was BELOW what honest play produces. The farm has 18 plots and a
// watered tree drops 30 leaves per cycle, so one watering of a full farm
// yields 540 leaves -- a player who planted everything could never sell
// again. This figure sits far above any plausible hoard (about 37 full
// waterings) and exists only to reject absurd values.
//
// Inflated leaves are also far less harmful than they were: sponsorship is
// now capped by real revenue in conversion.controller.js, so fabricated
// coins cannot be turned into real saplings.
const MAX_LEAVES_PER_SELL = 20000;

// Sell leaves/fruit: prices each type from seed_types, credits the wallet,
// updates lifetime stats, checks achievements/tasks.
const sellLeaves = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;
    let { leaves_by_type, leaf_count } = req.body;

    // Back-compat: older clients sent a flat count of starter leaves.
    if ((!leaves_by_type || typeof leaves_by_type !== 'object') && leaf_count) {
      leaves_by_type = { starter_seed: leaf_count };
    }

    if (!leaves_by_type || typeof leaves_by_type !== 'object' || Array.isArray(leaves_by_type)) {
      return res.status(400).json({ error: 'leaves_by_type is required' });
    }

    // Server-side price list — never trust a value sent by the client.
    const [types] = await db.query(
      'SELECT seed_type_key, name, leaf_value FROM seed_types'
    );
    if (!types.length) {
      return res.status(500).json({ error: 'Seed types are not configured.' });
    }

    const priceMap = {};
    for (const t of types) priceMap[t.seed_type_key] = t;

    let totalLeaves = 0;
    let coinsEarned = 0;
    const breakdown = [];

    for (const [key, rawCount] of Object.entries(leaves_by_type)) {
      const count = parseInt(rawCount, 10);
      if (!Number.isInteger(count) || count <= 0) continue;

      const type = priceMap[key];
      if (!type) {
        return res.status(400).json({ error: `Unknown seed type: ${key}` });
      }

      totalLeaves += count;
      coinsEarned += count * type.leaf_value;
      breakdown.push({
        seed_type_key: key,
        name: type.name,
        count,
        leaf_value: type.leaf_value,
        subtotal: count * type.leaf_value
      });
    }

    if (totalLeaves <= 0) {
      return res.status(400).json({ error: 'Nothing to sell' });
    }
    if (totalLeaves > MAX_LEAVES_PER_SELL) {
      console.warn(`Rejected oversized sell from player ${pid}: ${totalLeaves} leaves`);
      return res.status(400).json({
        error: `You can sell at most ${MAX_LEAVES_PER_SELL} leaves at a time.`
      });
    }

    const description = 'Sold ' + breakdown.map(b => `${b.count}x ${b.name}`).join(', ');

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(
        'INSERT IGNORE INTO player_wallets (player_id, coin_balance) VALUES (?, 0)', [pid]
      );
      await conn.query(
        'UPDATE player_wallets SET coin_balance = coin_balance + ? WHERE player_id = ?',
        [coinsEarned, pid]
      );
      await conn.query(
        'INSERT INTO wallet_transactions (player_id, transaction_type, amount, description) VALUES (?, "credit", ?, ?)',
        [pid, coinsEarned, description]
      );
      await conn.query(
        `INSERT INTO player_game_progress (player_id, leaf_count, leaves_by_type, total_leaves_sold, total_coins_earned)
         VALUES (?, 0, JSON_OBJECT(), ?, ?)
         ON DUPLICATE KEY UPDATE
           leaf_count = 0,
           leaves_by_type = JSON_OBJECT(),
           total_leaves_sold = total_leaves_sold + ?,
           total_coins_earned = total_coins_earned + ?`,
        [pid, totalLeaves, coinsEarned, totalLeaves, coinsEarned]
      );

      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    const [[progress]] = await db.query(
      'SELECT total_leaves_sold, total_coins_earned FROM player_game_progress WHERE player_id = ?', [pid]
    );
    const [[wallet]] = await db.query(
      'SELECT coin_balance FROM player_wallets WHERE player_id = ?', [pid]
    );

    await notifService.checkAchievements(pid, 'sell_leaves', progress.total_leaves_sold);
    await notifService.checkAchievements(pid, 'earn_coins', progress.total_coins_earned);
    await notifService.updateWeeklyTaskProgress(pid, 'sell_leaves', totalLeaves);
    await notifService.updateWeeklyTaskProgress(pid, 'earn_coins', coinsEarned);
    await touchPlayerAction(pid);

    res.json({
      message: 'Leaves sold',
      leaves_sold: totalLeaves,
      coins_earned: coinsEarned,
      coin_balance: wallet.coin_balance,
      breakdown
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to sell leaves' });
  }
};

// Water tree: tracks lifetime watering stats for achievements/weekly tasks
const waterTree = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;

    await db.query(
      `INSERT INTO player_game_progress (player_id, total_trees_watered)
       VALUES (?, 1)
       ON DUPLICATE KEY UPDATE total_trees_watered = total_trees_watered + 1`,
      [pid]
    );

    const [[progress]] = await db.query(
      'SELECT total_trees_watered FROM player_game_progress WHERE player_id = ?', [pid]
    );

    await notifService.checkAchievements(pid, 'water_trees', progress.total_trees_watered);
    await notifService.updateWeeklyTaskProgress(pid, 'water_trees', 1);
    await touchPlayerAction(pid);

    res.json({ total_trees_watered: progress.total_trees_watered });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to record watering' });
  }
};

// Generic "I did something" ping — used for actions that don't have their
// own dedicated endpoint yet (e.g. planting a seed). Feeds the same
// last_action_at gate that rewarded ads check.
const recordAction = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;
    await touchPlayerAction(pid);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to record action' });
  }
};

// =====================================================
// REWARDED ADS
// =====================================================

const getAdEligibility = async (pid) => {
  const [[state]] = await db.query(
    'SELECT last_action_at FROM player_game_progress WHERE player_id = ?', [pid]
  );
  const [[hourCount]] = await db.query(
    `SELECT COUNT(*) AS c FROM ad_watches WHERE player_id = ? AND watched_at > NOW() - INTERVAL 1 HOUR`,
    [pid]
  );
  const [[dayCount]] = await db.query(
    `SELECT COUNT(*) AS c FROM ad_watches WHERE player_id = ? AND watched_at > CURDATE()`,
    [pid]
  );
  const [[lastAd]] = await db.query(
    `SELECT watched_at FROM ad_watches WHERE player_id = ? ORDER BY watched_at DESC LIMIT 1`,
    [pid]
  );

  const adsThisHour = hourCount.c;
  const adsToday = dayCount.c;
  const lastActionAt = state?.last_action_at ? new Date(state.last_action_at) : null;
  const lastAdAt = lastAd?.watched_at ? new Date(lastAd.watched_at) : null;

  let eligible = true;
  let reason = null;

  if (adsThisHour >= MAX_ADS_PER_HOUR) {
    eligible = false;
    reason = 'Hourly ad limit reached. Try again later.';
  } else if (adsToday >= MAX_ADS_PER_DAY) {
    eligible = false;
    reason = 'Daily ad limit reached. Come back tomorrow.';
  } else if (!lastActionAt) {
    eligible = false;
    reason = 'Play a bit first (water, sell, or collect leaves) before watching an ad.';
  } else if (lastAdAt && lastActionAt <= lastAdAt) {
    eligible = false;
    reason = 'Do something in-game (water, sell, or collect leaves) before watching another ad.';
  } else if (lastAdAt && (Date.now() - lastAdAt.getTime()) / 1000 < MIN_SECONDS_BETWEEN_ADS) {
    eligible = false;
    reason = `Please wait a bit before watching another ad.`;
    var cooldownRemaining = Math.ceil(MIN_SECONDS_BETWEEN_ADS - (Date.now() - lastAdAt.getTime()) / 1000);
  }

  const cooldownLeft = typeof cooldownRemaining !== 'undefined' ? cooldownRemaining : 0;
  const needsAction = !lastActionAt || (lastAdAt && lastActionAt <= lastAdAt);

  return {
    eligible,
    reason,
    // Same answer under the field names the older ad code used, so any
    // client script (AdManager.gd) reads it correctly either way.
    can_watch_ad: eligible,
    needs_gameplay_action: !!needsAction,
    seconds_until_available: cooldownLeft,
    hourly_remaining: Math.max(0, MAX_ADS_PER_HOUR - adsThisHour),
    daily_remaining: Math.max(0, MAX_ADS_PER_DAY - adsToday),
    ads_watched_today: adsToday,
    ads_watched_this_hour: adsThisHour,
    max_per_hour: MAX_ADS_PER_HOUR,
    max_per_day: MAX_ADS_PER_DAY,
    cooldown_seconds_remaining: typeof cooldownRemaining !== 'undefined' ? cooldownRemaining : 0
  };
};

const checkAdEligibility = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;
    const result = await getAdEligibility(pid);
    console.log(`[ads] status player=${pid} eligible=${result.eligible} reason=${result.reason || '-'}`);
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to check ad eligibility' });
  }
};

// Called after the client has actually finished playing a rewarded ad.
// Server re-checks eligibility (never trust the client) before granting it.
const watchAd = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;
    const check = await getAdEligibility(pid);

    console.log(`[ads] watch player=${pid} eligible=${check.eligible} reason=${check.reason || '-'}`);
    if (!check.eligible) {
      // Log the rejected attempt so the admin anti-cheat report can see it.
      // Rejected attempts never earn revenue.
      const isCooldown = check.cooldown_seconds_remaining > 0;
      await db.query(
        'INSERT INTO advertisement_logs (player_id, cooldown_violation, rate_limit_violation, ip_address) VALUES (?, ?, ?, ?)',
        [pid, isCooldown ? 1 : 0, isCooldown ? 0 : 1, req.ip]
      ).catch(e => console.error('ad log (rejected) failed:', e.message));
      return res.status(403).json({ error: check.reason, ...check });
    }

    await db.query('INSERT INTO ad_watches (player_id) VALUES (?)', [pid]);

    // Valid impression: log it for the admin ad report and earn revenue
    // (eCPM / 1000) into revenue_records. Bookkeeping failures never block
    // the player's reward.
    let revenueEarned = 0;
    try {
      const [log] = await db.query(
        'INSERT INTO advertisement_logs (player_id, cooldown_violation, rate_limit_violation, ip_address) VALUES (?, 0, 0, ?)',
        [pid, req.ip]
      );
      revenueEarned = await revenueService.recordAdRevenue(pid, log.insertId);
    } catch (e) {
      console.error('ad log / revenue failed:', e.message);
    }

    const [[lifetime]] = await db.query(
      'SELECT COUNT(*) AS c FROM ad_watches WHERE player_id = ?', [pid]
    );

    await notifService.checkAchievements(pid, 'watch_ads', lifetime.c);
    await notifService.updateWeeklyTaskProgress(pid, 'watch_ads', 1);

    const updated = await getAdEligibility(pid);

    res.json({
      message: 'Ad reward granted',
      revenue_earned: parseFloat(Number(revenueEarned).toFixed(4)),
      ads_watched_today: updated.ads_watched_today,
      ads_watched_this_hour: updated.ads_watched_this_hour,
      max_per_hour: updated.max_per_hour,
      max_per_day: updated.max_per_day
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to record ad watch' });
  }
};

const buySeed = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;
    const { seed_type_key } = req.body;

    if (!seed_type_key) {
      return res.status(400).json({ error: 'seed_type_key is required' });
    }

    const [[seedType]] = await db.query(
      'SELECT * FROM seed_types WHERE seed_type_key = ? AND is_active = 1', [seed_type_key]
    );
    if (!seedType) {
      return res.status(404).json({ error: 'Unknown or inactive seed type' });
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      const [[wallet]] = await conn.query(
        'SELECT coin_balance FROM player_wallets WHERE player_id = ? FOR UPDATE', [pid]
      );
      const balance = wallet?.coin_balance || 0;

      if (balance < seedType.cost_coins) {
        await conn.rollback();
        return res.status(400).json({ error: 'Not enough coins for this purchase' });
      }

      await conn.query(
        'UPDATE player_wallets SET coin_balance = coin_balance - ? WHERE player_id = ?',
        [seedType.cost_coins, pid]
      );
      await conn.query(
        'INSERT INTO wallet_transactions (player_id, transaction_type, amount, description) VALUES (?, "debit", ?, ?)',
        [pid, seedType.cost_coins, `Bought ${seedType.pack_size}x ${seedType.name}`]
      );

      const [[progress]] = await conn.query(
        'SELECT seeds_owned FROM player_game_progress WHERE player_id = ?', [pid]
      );
      let seedsOwned = {};
      try { seedsOwned = progress?.seeds_owned ? JSON.parse(progress.seeds_owned) : {}; } catch (e) { seedsOwned = {}; }
      seedsOwned[seed_type_key] = (seedsOwned[seed_type_key] || 0) + seedType.pack_size;

      await conn.query(
        `INSERT INTO player_game_progress (player_id, seeds_owned)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE seeds_owned = ?`,
        [pid, JSON.stringify(seedsOwned), JSON.stringify(seedsOwned)]
      );

      await conn.commit();
      res.json({
        success: true,
        new_balance: balance - seedType.cost_coins,
        seeds_owned: seedsOwned,
        granted: seedType.pack_size
      });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to buy seed' });
  }
};

// Records how far the player has progressed through the onboarding
// tutorial. GREATEST() means a stale or replayed request can never move a
// player backwards through the tutorial.
const setTutorialStep = async (req, res) => {
  try {
    const pid = req.gamePlayer.player_id;
    const step = parseInt(req.body.step, 10);

    if (!Number.isInteger(step) || step < 0) {
      return res.status(400).json({ error: 'step must be a non-negative integer' });
    }

    await db.query(
      `INSERT INTO player_game_progress (player_id, tutorial_step)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE tutorial_step = GREATEST(tutorial_step, ?)`,
      [pid, step, step]
    );

    const [[row]] = await db.query(
      'SELECT tutorial_step FROM player_game_progress WHERE player_id = ?', [pid]
    );
    res.json({ tutorial_step: row.tutorial_step });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save tutorial progress' });
  }
};

const getSeedTypes = async (req, res) => {
  try {
    const [types] = await db.query(
      'SELECT seed_type_key, name, cost_coins, pack_size, leaf_value, tier FROM seed_types WHERE is_active = 1 ORDER BY tier ASC'
    );
    res.json({ seed_types: types });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch seed types' });
  }
};

module.exports = {
  gameRegister, gameLogin, gameAuth,
  getPlayerProfile, getWallet, getCoinBalance,
  getPurchaseStatus, submitPurchase,
  spendCoins, getSponsorships,
  getProgress, saveProgress, sellLeaves, waterTree,
  recordAction, checkAdEligibility, watchAd, buySeed, getSeedTypes,
  setTutorialStep
};