const router = require('express').Router();
const { authenticate, requireAdmin } = require('../middleware/auth.middleware');
const { gameAuth } = require('../controllers/game.controller');
const ctrl = require('../controllers/notification.controller');

// Admin routes
router.get('/admin/announcements', authenticate, requireAdmin, ctrl.getAnnouncements);
router.post('/admin/announcements', authenticate, requireAdmin, ctrl.createAnnouncement);
router.put('/admin/announcements/:id', authenticate, requireAdmin, ctrl.updateAnnouncement);
router.delete('/admin/announcements/:id', authenticate, requireAdmin, ctrl.deleteAnnouncement);
router.post('/admin/announcements/:id/publish', authenticate, requireAdmin, ctrl.publishAnnouncement);

// Game routes (player notifications)
router.get('/game/notifications', gameAuth, ctrl.getPlayerNotifications);
router.patch('/game/notifications/:id/read', gameAuth, ctrl.markNotificationRead);

// Public announcements (for game & public portal)
router.get('/announcements', ctrl.getPublicAnnouncements);

module.exports = router;
