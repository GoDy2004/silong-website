const router = require('express').Router();
const pub = require('../controllers/public.controller');

router.get('/hero-stats', pub.getHeroStats);
router.get('/transparency', pub.getTransparencyData);
router.get('/reports', pub.getApprovedReports);
router.get('/ngos', pub.getNGODirectory);
router.get('/gallery', pub.getGallery);

module.exports = router;