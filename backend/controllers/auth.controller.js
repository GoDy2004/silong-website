const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const audit = require('../services/audit.service');

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const [users] = await db.query(
      'SELECT id, username, email, password, role FROM users WHERE email = ?',
      [email]
    );

    if (!users.length) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = users[0];
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Get NGO info if role is NGO
    let ngoInfo = null;
    if (user.role === 'NGO') {
      const [ngos] = await db.query(
        'SELECT ngo_id, ngo_name, status FROM ngos WHERE user_id = ?',
        [user.id]
      );
      ngoInfo = ngos[0] || null;

      if (ngoInfo?.status === 'inactive') {
        return res.status(403).json({ error: 'Your NGO account has been deactivated' });
      }
    }

    const token = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    await audit.log('LOGIN', user.id, { email }, req.ip);

    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        ngo: ngoInfo
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login failed' });
  }
};

const getMe = async (req, res) => {
  try {
    let ngoInfo = null;
    if (req.user.role === 'NGO') {
      const [ngos] = await db.query(
        'SELECT ngo_id, ngo_name, status FROM ngos WHERE user_id = ?',
        [req.user.id]
      );
      ngoInfo = ngos[0] || null;
    }

    res.json({ ...req.user, ngo: ngoInfo });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get user info' });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const [users] = await db.query('SELECT password FROM users WHERE id = ?', [req.user.id]);

    const valid = await bcrypt.compare(currentPassword, users[0].password);
    if (!valid) return res.status(400).json({ error: 'Current password is incorrect' });

    const hashed = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password = ? WHERE id = ?', [hashed, req.user.id]);

    await audit.log('PASSWORD_CHANGE', req.user.id, {}, req.ip);
    res.json({ message: 'Password changed successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to change password' });
  }
};

module.exports = { login, getMe, changePassword };
