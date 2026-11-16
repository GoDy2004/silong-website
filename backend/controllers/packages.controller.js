const db = require('../config/database');

const getPackages = async (req, res) => {
  try {
    const [packages] = await db.query(
      'SELECT * FROM coin_packages WHERE is_active = 1 ORDER BY coin_amount ASC'
    );
    res.json({
      packages,
      gcash: {
        number: process.env.GCASH_NUMBER || '09XX-XXX-XXXX',
        name: process.env.GCASH_NAME || 'SILONG FOUNDATION',
        qr_url: process.env.GCASH_QR_URL || '/uploads/gcash-qr.png'
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch packages' });
  }
};

const updatePackage = async (req, res) => {
  try {
    const { id } = req.params;
    const { package_name, coin_amount, price, is_active } = req.body;
    await db.query(
      'UPDATE coin_packages SET package_name=?, coin_amount=?, price=?, is_active=? WHERE package_id=?',
      [package_name, coin_amount, price, is_active, id]
    );
    res.json({ message: 'Package updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update package' });
  }
};

module.exports = { getPackages, updatePackage };
