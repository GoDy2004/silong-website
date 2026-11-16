const router = require('express').Router();
const { authenticate, requireAdmin } = require('../middleware/auth.middleware');
const { gameAuth } = require('../controllers/game.controller');
const ctrl = require('../controllers/tasks.controller');

// Admin
router.get('/admin/weekly-tasks', authenticate, requireAdmin, ctrl.adminGetTasks);
router.post('/admin/weekly-tasks', authenticate, requireAdmin, ctrl.adminCreateTask);
router.put('/admin/weekly-tasks/:id', authenticate, requireAdmin, ctrl.adminUpdateTask);
router.delete('/admin/weekly-tasks/:id', authenticate, requireAdmin, ctrl.adminDeleteTask);

// Game
router.get('/game/weekly-tasks', gameAuth, ctrl.getPlayerWeeklyTasks);
router.post('/game/weekly-tasks/progress', gameAuth, ctrl.updateProgress);
router.post('/game/weekly-tasks/:task_id/claim', gameAuth, ctrl.claimTaskReward);

module.exports = router;
