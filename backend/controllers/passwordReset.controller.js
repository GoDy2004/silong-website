const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../config/database');
const mail = require('../services/mail.service');
const audit = require('../services/audit.service');

// ============================================================
// FORGOT PASSWORD (game players only)
//
// The staff portal (admin/NGO) deliberately has no self-service reset.
// The 'user' account type below is kept so it can be switched on later
// by adding two routes in auth.routes.js.
//
//
//   1. POST .../forgot-password  { identifier }
//      A 6-digit code is emailed to the account. Only a bcrypt hash of
//      the code is stored, and it expires after 15 minutes.
//
//   2. POST .../reset-password   { identifier, code, new_password }
//      The code is checked (5 tries at most) and the password replaced.
//
// The reply to step 1 is the same whether or not the account exists, so
// the form cannot be used to find out who has an account.
//
// identifier: the player's username OR email.
// ============================================================

const CODE_TTL_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 60;

const GENERIC_SENT = 'If that account exists and has an email address, a 6-digit code has been sent to it. It expires in 15 minutes.';

const ACCOUNTS = {
  player: {
    table: 'game_players', idCol: 'player_id', pwCol: 'password_hash', nameCol: 'username',
    minPassword: 6, label: 'SILONG game'
  },
  user: {
    table: 'users', idCol: 'id', pwCol: 'password', nameCol: 'username',
    minPassword: 8, label: 'SILONG staff portal'
  }
};

/**
 * Finds the account an identifier names.
 * Returns { account } for one match, { shared: [...] } when several
 * players share one email, or {} for none.
 */
const findAccount = async (type, identifier) => {
  const cfg = ACCOUNTS[type];
  const id = String(identifier || '').trim();
  if (!id) return {};

  if (type === 'player') {
    const [[byName]] = await db.query(
      `SELECT player_id AS id, username, email FROM game_players WHERE username = ?`, [id]
    );
    if (byName) return { account: byName };
  }
  const [byEmail] = await db.query(
    `SELECT ${cfg.idCol} AS id, ${cfg.nameCol} AS username, email FROM ${cfg.table} WHERE LOWER(email) = LOWER(?)`, [id]
  );
  if (byEmail.length === 1) return { account: byEmail[0] };
  if (byEmail.length > 1) return { shared: byEmail };
  return {};
};

const codeEmail = (type, username, code) => {
  const label = ACCOUNTS[type].label;
  const text = `Hi ${username},\n\nYour ${label} password reset code is: ${code}\n\n`
    + `It expires in ${CODE_TTL_MINUTES} minutes. If you did not ask to reset your password, you can ignore this email.\n\n- SILONG`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
      <h2 style="color:#166534;margin:0 0 12px">SILONG password reset</h2>
      <p>Hi <b>${username}</b>,</p>
      <p>Use this code to reset your ${label} password:</p>
      <p style="font-size:32px;letter-spacing:8px;font-weight:bold;color:#166534;text-align:center;margin:24px 0">${code}</p>
      <p style="color:#6b7280;font-size:13px">It expires in ${CODE_TTL_MINUTES} minutes. If you did not ask to reset your password, you can ignore this email.</p>
    </div>`;
  return { subject: 'Your SILONG password reset code', text, html };
};

const requestReset = (type) => async (req, res) => {
  try {
    const { account, shared } = await findAccount(type, req.body.identifier);

    // Several game accounts on one email: the code has to belong to one of
    // them, so tell the owner their usernames and ask them to pick.
    if (shared) {
      const names = shared.map(a => a.username).join(', ');
      await mail.send({
        to: shared[0].email,
        subject: 'Your SILONG accounts',
        text: `More than one SILONG account uses this email: ${names}.\n\nTo reset a password, enter the USERNAME of the account instead of the email.`,
        html: `<p>More than one SILONG account uses this email: <b>${names}</b>.</p><p>To reset a password, enter the <b>username</b> of the account instead of the email.</p>`
      }).catch(e => console.error('Reset mail failed:', e.message));
      return res.json({ message: GENERIC_SENT });
    }

    if (!account || !account.email) return res.json({ message: GENERIC_SENT });

    // Don't let the button be used to flood someone's inbox.
    const [[recent]] = await db.query(
      `SELECT reset_id FROM password_resets
       WHERE account_type = ? AND account_id = ? AND created_at > NOW() - INTERVAL ? SECOND`,
      [type, account.id, RESEND_COOLDOWN_SECONDS]
    );
    if (recent) return res.json({ message: GENERIC_SENT });

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const codeHash = await bcrypt.hash(code, 10);

    // Only the newest code works.
    await db.query(
      'UPDATE password_resets SET used_at = NOW() WHERE account_type = ? AND account_id = ? AND used_at IS NULL',
      [type, account.id]
    );
    await db.query(
      `INSERT INTO password_resets (account_type, account_id, code_hash, expires_at)
       VALUES (?, ?, ?, NOW() + INTERVAL ? MINUTE)`,
      [type, account.id, codeHash, CODE_TTL_MINUTES]
    );

    try {
      await mail.send({ to: account.email, ...codeEmail(type, account.username, code) });
    } catch (e) {
      console.error('Reset mail failed:', e.message);
      return res.status(502).json({ error: 'We could not send the email right now. Please try again in a few minutes.' });
    }

    if (type === 'user') await audit.log('PASSWORD_RESET_REQUESTED', account.id, {}, req.ip);
    res.json({ message: GENERIC_SENT });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not start the password reset' });
  }
};

const resetPassword = (type) => async (req, res) => {
  try {
    const cfg = ACCOUNTS[type];
    const code = String(req.body.code || '').replace(/\D/g, '');
    const newPassword = String(req.body.new_password || '');

    if (code.length !== 6) return res.status(400).json({ error: 'Enter the 6-digit code from the email.' });
    if (newPassword.length < cfg.minPassword) {
      return res.status(400).json({ error: `Password must be at least ${cfg.minPassword} characters.` });
    }

    const { account } = await findAccount(type, req.body.identifier);
    const invalid = () => res.status(400).json({ error: 'That code is invalid or has expired. Request a new one.' });
    if (!account) return invalid();

    const [[reset]] = await db.query(
      `SELECT * FROM password_resets
       WHERE account_type = ? AND account_id = ? AND used_at IS NULL AND expires_at > NOW()
       ORDER BY reset_id DESC LIMIT 1`,
      [type, account.id]
    );
    if (!reset) return invalid();
    if (reset.attempts >= MAX_ATTEMPTS) {
      return res.status(429).json({ error: 'Too many wrong codes. Request a new code.' });
    }

    const ok = await bcrypt.compare(code, reset.code_hash);
    if (!ok) {
      await db.query('UPDATE password_resets SET attempts = attempts + 1 WHERE reset_id = ?', [reset.reset_id]);
      const left = MAX_ATTEMPTS - reset.attempts - 1;
      return res.status(400).json({
        error: left > 0 ? `Wrong code. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong codes. Request a new code.'
      });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      const [used] = await conn.query(
        'UPDATE password_resets SET used_at = NOW() WHERE reset_id = ? AND used_at IS NULL', [reset.reset_id]
      );
      if (used.affectedRows !== 1) { await conn.rollback(); return invalid(); }

      if (type === 'player') {
        // A reset signs out every device that was using the old password.
        await conn.query(
          'UPDATE game_players SET password_hash = ?, active_session_id = NULL WHERE player_id = ?',
          [hash, account.id]
        );
      } else {
        await conn.query(`UPDATE users SET password = ? WHERE id = ?`, [hash, account.id]);
      }
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    if (type === 'user') await audit.log('PASSWORD_RESET', account.id, {}, req.ip);
    res.json({ message: 'Password updated. You can now sign in with your new password.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not reset the password' });
  }
};

module.exports = {
  playerForgotPassword: requestReset('player'),
  playerResetPassword: resetPassword('player')
};
