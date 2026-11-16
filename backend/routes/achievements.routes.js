const router = require('express').Router();
const { authenticate, requireAdmin } = require('../middleware/auth.middleware');
const { gameAuth } = require('../controllers/game.controller');
const achCtrl = require('../controllers/achievements.controller');
const lbCtrl = require('../controllers/leaderboard.controller');

// ---- Admin: Achievements ----
router.get('/admin/achievements', authenticate, requireAdmin, achCtrl.adminGetAchievements);
router.post('/admin/achievements', authenticate, requireAdmin, achCtrl.adminCreateAchievement);
router.put('/admin/achievements/:id', authenticate, requireAdmin, achCtrl.adminUpdateAchievement);

// ---- Admin: Badges ----
router.get('/admin/badges', authenticate, requireAdmin, achCtrl.adminGetBadges);
router.post('/admin/badges', authenticate, requireAdmin, achCtrl.adminCreateBadge);
router.put('/admin/badges/:id', authenticate, requireAdmin, achCtrl.adminUpdateBadge);

// ---- Admin: Ranks ----
router.get('/admin/ranks', authenticate, requireAdmin, achCtrl.adminGetRanks);
router.put('/admin/ranks/:id', authenticate, requireAdmin, achCtrl.adminUpdateRank);

// ---- Admin: Leaderboard ----
router.get('/admin/leaderboard', authenticate, requireAdmin, lbCtrl.adminGetLeaderboardOverview);

// ---- Game ----
router.get('/game/achievements', gameAuth, achCtrl.getPlayerAchievements);
router.post('/game/achievements/:id/claim', gameAuth, achCtrl.claimAchievementReward);
router.get('/game/badges', gameAuth, achCtrl.getPlayerBadges);
router.get('/game/rank', gameAuth, achCtrl.getPlayerRank);
router.get('/game/leaderboard', gameAuth, lbCtrl.getLeaderboard);
router.get('/game/leaderboard/my-position', gameAuth, lbCtrl.getPlayerLeaderboardPosition);

// ---- Public leaderboard ----
router.get('/leaderboard', lbCtrl.getLeaderboard);

module.exports = router;