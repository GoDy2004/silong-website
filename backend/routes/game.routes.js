const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const game = require('../controllers/game.controller');
const projects = require('../controllers/projects.controller');
const receipts = require('../controllers/receipt.controller');
const reset = require('../controllers/passwordReset.controller');

// OCR is CPU-heavy and reset codes are guessable only by brute force, so
// these get their own, much tighter limits than the global one.
const scanLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 15, message: { error: 'Too many uploads. Please wait a few minutes.' } });
const forgotLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, message: { error: 'Too many reset requests. Please wait 15 minutes.' } });
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 15, message: { error: 'Too many attempts. Please wait 15 minutes.' } });

// Public game endpoints
router.post('/login', game.gameLogin);
router.post('/register', game.gameRegister);
router.post('/forgot-password', forgotLimiter, reset.playerForgotPassword);
router.post('/reset-password', resetLimiter, reset.playerResetPassword);

// Protected game endpoints (use game JWT)
router.get('/player-profile', game.gameAuth, game.getPlayerProfile);
router.get('/wallet', game.gameAuth, game.getWallet);
router.get('/coin-balance', game.gameAuth, game.getCoinBalance);
router.get('/purchase-status', game.gameAuth, game.getPurchaseStatus);
router.post('/receipts/scan', game.gameAuth, scanLimiter, receipts.scanReceipt);
router.post('/purchase', game.gameAuth, game.submitPurchase);
// Admin-created reforestation projects the player can sponsor
router.get('/projects', game.gameAuth, projects.listOpenProjects);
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