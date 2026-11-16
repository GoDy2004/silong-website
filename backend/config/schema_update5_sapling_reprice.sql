-- ============================================
-- SILONG UPDATE 5: Reprice a sapling so the 90% allocation covers it
--
-- WHY
-- Every coin package sells at the same rate: PHP 1 = 400 coins
-- (10,000/25, 40,000/100, 100,000/250, 200,000/500).
-- A sapling cost 10,000 coins, so a player paid PHP 25.00 for one.
-- revenue_settings.allocation_percent is 90, so only PHP 22.50 of that
-- was set aside for saplings, while revenue_settings.sapling_cost_php
-- is PHP 25.00. Every sponsored sapling was PHP 2.50 short, and the
-- shortfall grew with every sponsorship.
--
-- THE FIX
-- Raise the sapling to 12,000 coins and restate all four packages as
-- whole multiples of it, keeping the PHP 1 = 400 coin rate identical
-- across every package.
--
--   minimum workable rate = 25.00 * 400 / 0.90 = 11,111.11 coins
--   chosen                = 12,000 coins
--   player pays           = 12,000 / 400      = PHP 30.00
--   90% to saplings       = 30.00 * 0.90      = PHP 27.00
--   sapling cost          =                     PHP 25.00
--   margin per sapling    =                     PHP  2.00
--   10% to operations     = 30.00 * 0.10      = PHP  3.00
--
-- The packages become, all at 400 coins per peso:
--
--   Starter    12,000 coins   PHP  30    1 sapling
--   Explorer   36,000 coins   PHP  90    3 saplings
--   Guardian   96,000 coins   PHP 240    8 saplings
--   Champion  192,000 coins   PHP 480   16 saplings
--
-- Buying coins therefore always buys a whole number of trees, with no
-- package offering a better rate than another.
--
-- Nothing else needed changing. The sponsor_saplings achievements,
-- both weekly sponsorship tasks and every rank in rank_definitions
-- count saplings, not coins, so they are unaffected. The one exception
-- is the Big Spender achievement, whose 10,000 was "one sapling's
-- worth of coins"; it is moved to 12,000 below so it still means that.
--
-- Safe to run more than once.
-- ============================================

USE silong_db;

-- --------------------------------------------
-- 1. The conversion rate
--
-- conversion_settings is a history table: the app inserts a new active
-- row rather than editing the old one, and reads take the newest active
-- row (ORDER BY setting_id DESC LIMIT 1). This does the same, so the
-- change shows up in the admin Conversion History page alongside the
-- rates set by hand. The guard stops a repeat run adding a second row.
-- --------------------------------------------
INSERT INTO conversion_settings (coins_per_sapling, is_active, description, updated_by)
SELECT 12000, TRUE,
       'Repriced: 12,000 coins = 1 real sapling. At PHP 1 = 400 coins a player pays PHP 30, and the 90% allocation sets aside PHP 27 against a PHP 25 sapling.',
       NULL
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (
    SELECT coins_per_sapling
    FROM conversion_settings
    WHERE is_active = 1
    ORDER BY setting_id DESC
    LIMIT 1
  ) AS newest
  WHERE newest.coins_per_sapling = 12000
);

-- --------------------------------------------
-- 2. The coin packages
--
-- Every package is restated as a whole number of saplings at the same
-- 400 coins per peso. There is no admin page for coin packages --
-- updatePackage exists in packages.controller.js but no screen calls
-- it -- so this is the place the prices are set.
-- --------------------------------------------
-- is_active = 1 so that a package somebody retired earlier is left
-- retired rather than quietly given a new price.
UPDATE coin_packages SET coin_amount =  12000, price =  30.00 WHERE package_name = 'Starter Pack'  AND is_active = 1;
UPDATE coin_packages SET coin_amount =  36000, price =  90.00 WHERE package_name = 'Explorer Pack' AND is_active = 1;
UPDATE coin_packages SET coin_amount =  96000, price = 240.00 WHERE package_name = 'Guardian Pack' AND is_active = 1;
UPDATE coin_packages SET coin_amount = 192000, price = 480.00 WHERE package_name = 'Champion Pack' AND is_active = 1;

-- --------------------------------------------
-- 3. The Big Spender achievement
--
-- Its target was one sapling's worth of sponsorship coins. Moved with
-- the rate so the wording and the threshold still agree.
-- --------------------------------------------
UPDATE achievements
SET condition_value = 12000,
    description     = 'Contribute 12,000 coins to sponsorships'
WHERE title = 'Big Spender'
  AND condition_type = 'sponsor_coins';

-- ============================================
-- VERIFICATION — run this after the migration.
--   funding_gap_php    should be 0.00 or negative (negative = margin)
--   coins_per_php      should read 400.00 on every row
--   saplings_per_pack  should be a whole number on every row
-- ============================================
SELECT
  cs.coins_per_sapling,
  cp.package_name,
  cp.coin_amount,
  cp.price                                              AS price_php,
  ROUND(cp.coin_amount / cp.price, 2)                   AS coins_per_php,
  ROUND(cp.coin_amount / cs.coins_per_sapling, 4)       AS saplings_per_pack,
  ROUND(cs.coins_per_sapling / (cp.coin_amount / cp.price), 2)
                                                        AS player_pays_per_sapling_php,
  alloc.setting_value                                   AS allocation_percent,
  ROUND(cs.coins_per_sapling / (cp.coin_amount / cp.price)
        * alloc.setting_value / 100, 2)                 AS set_aside_php,
  cost.setting_value                                    AS sapling_cost_php,
  ROUND(cost.setting_value
        - cs.coins_per_sapling / (cp.coin_amount / cp.price)
          * alloc.setting_value / 100, 2)               AS funding_gap_php
FROM (
  SELECT coins_per_sapling FROM conversion_settings
  WHERE is_active = 1 ORDER BY setting_id DESC LIMIT 1
) AS cs
CROSS JOIN coin_packages cp
CROSS JOIN (SELECT setting_value FROM revenue_settings WHERE setting_key = 'allocation_percent') AS alloc
CROSS JOIN (SELECT setting_value FROM revenue_settings WHERE setting_key = 'sapling_cost_php')   AS cost
WHERE cp.is_active = 1
ORDER BY cp.price;

SELECT title, description, condition_type, condition_value
FROM achievements
WHERE condition_type = 'sponsor_coins';
