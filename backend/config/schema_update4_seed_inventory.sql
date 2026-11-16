-- ============================================
-- SILONG UPDATE 4: Multi-type seed inventory
-- Adds seeds_owned (JSON dict of seed_type -> count) and selected_seed
-- to player_game_progress. New players start with {"starter_seed": 5}.
-- Version-safe (works on older MySQL/MariaDB too).
-- ============================================

USE silong_db;

DELIMITER $$

DROP PROCEDURE IF EXISTS silong_add_column_if_missing $$
CREATE PROCEDURE silong_add_column_if_missing(
  IN tbl VARCHAR(64), IN col VARCHAR(64), IN col_def VARCHAR(255)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE ', tbl, ' ADD COLUMN ', col, ' ', col_def);
    PREPARE stmt FROM @ddl;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END $$

DELIMITER ;

CALL silong_add_column_if_missing('player_game_progress', 'seeds_owned', 'JSON NULL AFTER leaf_count');
CALL silong_add_column_if_missing('player_game_progress', 'selected_seed', "VARCHAR(50) NOT NULL DEFAULT 'starter_seed' AFTER seeds_owned");

DROP PROCEDURE IF EXISTS silong_add_column_if_missing;

-- Give the starter pack to any existing progress rows that don't have one yet
UPDATE player_game_progress
SET seeds_owned = JSON_OBJECT('starter_seed', 5)
WHERE seeds_owned IS NULL;
