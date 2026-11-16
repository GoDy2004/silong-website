const router = require('express').Router();
const game = require('../controllers/game.controller');

// Public game endpoints
router.post('/login', game.gameLogin);
router.post('/register', game.gameRegister);

// Protected game endpoints (use game JWT)
router.get('/player-profile', game.gameAuth, game.getPlayerProfile);
router.get('/wallet', game.gameAuth, game.getWallet);
router.get('/coin-balance', game.gameAuth, game.getCoinBalance);
router.get('/purchase-status', game.gameAuth, game.getPurchaseStatus);
router.post('/purchase', game.gameAuth, game.submitPurchase);
// REMOVED: '/sponsor' (game.spendCoins) accepted both the price and the
// quantity from the client, so a modified build could claim 1000 saplings
// for 1 coin. All sponsorship now goes through POST /api/game/convert,
// which prices server-side from conversion_settings.
router.get('/sponsorships', game.gameAuth, game.getSponsorships);
router.get('/progress', game.gameAuth, game.getProgress);
router.post('/progress', game.gameAuth, game.saveProgress);
router.post('/sell-leaves', game.gameAuth, game.sellLeaves);
router.post('/water-tree', game.gameAuth, game.waterTree);
router.post('/action', game.gameAuth, game.recordAction);
router.get('/ads/eligibility', game.gameAuth, game.checkAdEligibility);
router.post('/ads/watch', game.gameAuth, game.watchAd);
// The Godot client (Api.gd) calls these two paths. Without them the game's
// ad requests return "Route not found" and nothing is recorded.
router.get('/ad-status', game.gameAuth, game.checkAdEligibility);
router.post('/ad-watched', game.gameAuth, game.watchAd);
router.get('/seed-types', game.gameAuth, game.getSeedTypes);
router.post('/tutorial-step', game.gameAuth, game.setTutorialStep);
router.post('/buy-seed', game.gameAuth, game.buySeed);

module.exports = router;