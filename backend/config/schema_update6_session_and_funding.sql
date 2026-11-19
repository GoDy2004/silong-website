-- ============================================
-- SILONG UPDATE 6: one device per account, and a funding gate
--
-- Pairs with the changes in:
--   controllers/game.controller.js       (session id on login, checked in gameAuth)
--   controllers/conversion.controller.js (sponsorship capped by real revenue)
--   controllers/public.controller.js     (two missing transparency fields)
--
-- Safe to run more than once.
-- ============================================

USE silong_db;

-- --------------------------------------------
-- 1. One device per account
--
-- Every login mints a session id, stores it here, and puts it inside the
-- token. gameAuth refuses any token whose session id is not this one, so
-- signing in on a second device signs the first one out.
--
-- The problem this fixes: the game autosaves every five seconds. With the
-- same account open on two devices, each one overwrites the other's world
-- and whichever saved last wins, so trees, leaves and coins disappear with
-- no error shown to anyone.
--
-- Uses the helper added in schema_update3, so re-running changes nothing.
-- --------------------------------------------
CALL silong_add_column_if_missing(
  'game_players',
  'active_session_id',
  'VARCHAR(64) NULL COMMENT ''Current login session; tokens carrying any other value are rejected'''
);

-- Tokens issued before this update carry no session id and are refused by
-- gameAuth. Clearing the column makes that explicit: everyone signs in once
-- more, and from then on one device at a time.
UPDATE game_players SET active_session_id = NULL;

-- ============================================
-- VERIFICATION
-- ============================================

-- The column exists and is the right type.
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'game_players'
  AND COLUMN_NAME = 'active_session_id';

-- The funding gate's arithmetic, exactly as conversion.controller.js runs
-- it. saplings_available is how many more trees players may sponsor right
-- now. If it reads 0, sponsorship is closed until revenue comes in -- that
-- is the gate working, not a fault.
SELECT
  (SELECT COALESCE(SUM(amount), 0) FROM revenue_records)            AS total_revenue_php,
  COALESCE((SELECT setting_value FROM revenue_settings
            WHERE setting_key = 'operating_percent'), 10)           AS operating_percent,
  COALESCE((SELECT setting_value FROM revenue_settings
            WHERE setting_key = 'sapling_cost_php'), 25)            AS sapling_cost_php,
  FLOOR(
    (SELECT COALESCE(SUM(amount), 0) FROM revenue_records)
    * (1 - COALESCE((SELECT setting_value FROM revenue_settings
                     WHERE setting_key = 'operating_percent'), 10) / 100)
    / COALESCE((SELECT setting_value FROM revenue_settings
                WHERE setting_key = 'sapling_cost_php'), 25)
  )                                                                  AS saplings_funded,
  (SELECT COALESCE(SUM(tree_quantity), 0) FROM sponsorships)         AS saplings_sponsored,
  GREATEST(0,
    FLOOR(
      (SELECT COALESCE(SUM(amount), 0) FROM revenue_records)
      * (1 - COALESCE((SELECT setting_value FROM revenue_settings
                       WHERE setting_key = 'operating_percent'), 10) / 100)
      / COALESCE((SELECT setting_value FROM revenue_settings
                  WHERE setting_key = 'sapling_cost_php'), 25)
    )
    - (SELECT COALESCE(SUM(tree_quantity), 0) FROM sponsorships)
  )                                                                  AS saplings_available;
