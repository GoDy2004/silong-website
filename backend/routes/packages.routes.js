const router = require('express').Router();
const { authenticate, requireAdmin } = require('../middleware/auth.middleware');
const { getPackages, updatePackage } = require('../controllers/packages.controller');

router.get('/', getPackages);
router.put('/:id', authenticate, requireAdmin, updatePackage);

module.exports = router;
