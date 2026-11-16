-- ============================================
-- SILONG UPDATE 3 (compatible version): Game account passwords +
-- cloud-save progress table.
--
-- Works on MySQL/MariaDB versions that don't support
-- "ADD COLUMN IF NOT EXISTS" (pre-8.0.29). Safe to run multiple times.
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

CALL silong_add_column_if_missing('game_players', 'password_hash', 'VARCHAR(255) NULL AFTER email');
CALL silong_add_column_if_missing('game_players', 'age', 'INT NULL AFTER password_hash');
CALL silong_add_column_if_missing('game_players', 'gender', 'VARCHAR(20) NULL AFTER age');

DROP PROCEDURE IF EXISTS silong_add_column_if_missing;

-- ---- Cloud-save progress (leaves held, position, planted trees, lifetime stats) ----
CREATE TABLE IF NOT EXISTS player_game_progress (
  player_id INT PRIMARY KEY,
  leaf_count INT DEFAULT 0,
  pos_x FLOAT DEFAULT 0,
  pos_y FLOAT DEFAULT 0,
  planted_trees JSON NULL,
  total_leaves_collected INT DEFAULT 0,
  total_leaves_sold INT DEFAULT 0,
  total_trees_watered INT DEFAULT 0,
  total_coins_earned INT DEFAULT 0,
  last_saved TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE
);
