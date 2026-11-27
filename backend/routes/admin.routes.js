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
// POST /revenue removed: revenue is written by the system when a GCash
// purchase is approved or a rewarded advertisement completes. A hand-entry
// endpoint here would raise the sponsorship and allocation ceilings without
// any money arriving.
router.post('/allocations', admin.createAllocation);

// Audit logs
router.get('/audit-logs', admin.getAuditLogs);

module.exports = router;