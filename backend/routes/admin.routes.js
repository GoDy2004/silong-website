const router = require('express').Router();
const { authenticate, requireAdmin } = require('../middleware/auth.middleware');
const admin = require('../controllers/admin.controller');

router.use(authenticate, requireAdmin);

router.get('/dashboard', admin.getDashboardStats);

// Payment verification
router.get('/payments', admin.getPayments);
router.patch('/payments/:id/verify', admin.verifyPayment);

// NGO management
router.get('/ngos', admin.getNGOs);
router.post('/ngos', admin.createNGO);
router.put('/ngos/:id', admin.updateNGO);
router.patch('/ngos/:id/toggle-status', admin.toggleNGOStatus);

// Report verification
router.get('/reports', admin.getReports);
router.patch('/reports/:id/verify', admin.verifyReport);

// Revenue
router.get('/revenue', admin.getRevenue);
router.post('/revenue', admin.addRevenue);
router.post('/allocations', admin.createAllocation);

// Audit logs
router.get('/audit-logs', admin.getAuditLogs);

module.exports = router;