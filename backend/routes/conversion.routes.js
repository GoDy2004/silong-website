const router = require('express').Router();
const { authenticate, requireAdmin } = require('../middleware/auth.middleware');
const { gameAuth } = require('../controllers/game.controller');
const convCtrl = require('../controllers/conversion.controller');
const adCtrl = require('../controllers/advertisement.controller');
const statsCtrl = require('../controllers/playerstats.controller');

// ---- Conversion (public + game) ----
router.get('/conversion-rate', convCtrl.getConversionRate);
router.get('/game/conversion-progress', gameAuth, convCtrl.getPlayerConversionProgress);
router.post('/game/convert', gameAuth, convCtrl.convertCoinsToSaplings);

// ---- Conversion (admin) ----
router.get('/admin/conversion-settings', authenticate, requireAdmin, convCtrl.adminGetSettings);
router.post('/admin/conversion-rate', authenticate, requireAdmin, convCtrl.adminUpdateRate);
router.get('/admin/conversion-history', authenticate, requireAdmin, convCtrl.adminGetConversionHistory);
router.get('/admin/ad-limits', authenticate, requireAdmin, convCtrl.adminGetAdLimits);
router.put('/admin/ad-limits/:id', authenticate, requireAdmin, convCtrl.adminUpdateAdLimit);

// ---- Advertisement (game) ----
router.post('/game/ad-watched', gameAuth, adCtrl.logAdWatch);
router.get('/game/ad-status', gameAuth, adCtrl.getAdStatus);

// ---- Advertisement (admin) ----
router.get('/admin/ad-statistics', authenticate, requireAdmin, adCtrl.adminGetAdStats);
router.get('/admin/ad-violations', authenticate, requireAdmin, adCtrl.adminGetViolations);

// ---- Player Statistics ----
router.get('/game/statistics', gameAuth, statsCtrl.getPlayerStatistics);
router.post('/game/statistics/update', gameAuth, statsCtrl.updatePlayerStats);
router.get('/admin/player-stats', authenticate, requireAdmin, statsCtrl.adminGetPlayerStats);

module.exports = router;
