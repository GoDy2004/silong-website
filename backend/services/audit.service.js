const db = require('../config/database');

const log = async (action, userId = null, details = null, ipAddress = null) => {
  try {
    await db.query(
      'INSERT INTO audit_logs (action, user_id, details, ip_address) VALUES (?, ?, ?, ?)',
      [action, userId, details ? JSON.stringify(details) : null, ipAddress]
    );
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
};

module.exports = { log };
