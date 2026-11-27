const router = require('express').Router();
const { authenticate, requireNGO } = require('../middleware/auth.middleware');
const upload = require('../middleware/upload.middleware');
const ngo = require('../controllers/ngo.controller');

router.use(authenticate, requireNGO);

router.get('/dashboard', ngo.getDashboardStats);
router.get('/profile', ngo.getNGOProfile);
router.get('/projects', ngo.getProjects);
router.patch('/projects/:id/acknowledge', ngo.acknowledgeProject);
router.get('/reports', ngo.getReports);
router.get('/reports/:id', ngo.getReport);
router.post('/reports', upload.array('images', 10), ngo.submitReport);

module.exports = router;
