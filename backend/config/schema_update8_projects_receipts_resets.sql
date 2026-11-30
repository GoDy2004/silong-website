-- ============================================
-- SILONG UPDATE 8: reforestation projects, GCash receipt OCR, password reset
--
-- Pairs with:
--   controllers/projects.controller.js      (admin creates projects; game lists them)
--   controllers/conversion.controller.js    (a sponsorship now names its project)
--   controllers/receipt.controller.js       (player uploads a receipt; OCR reads the reference)
--   controllers/passwordReset.controller.js (forgot password for players, admins and NGOs)
--
-- Safe to run more than once.
-- ============================================

USE silong_db;

DELIMITER $$
DROP PROCEDURE IF EXISTS silong_add_column_if_missing $$
CREATE PROCEDURE silong_add_column_if_missing(
  IN tbl VARCHAR(64), IN col VARCHAR(64), IN col_def VARCHAR(500)
)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = tbl AND COLUMN_NAME = col
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE ', tbl, ' ADD COLUMN ', col, ' ', col_def);
    PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;
END $$
DELIMITER ;

-- --------------------------------------------
-- 1. Reforestation projects
--
-- An admin creates a project (where, what species, how many saplings, which
-- NGO plants it). Players pick one when they press Sponsor Sapling in the
-- game, and each sponsorship row records which project it went to.
--
-- status:
--   active     shown in the game, accepting sponsorships
--   completed  target reached (set automatically when the last sapling is sponsored)
--   closed     hidden from the game by an admin, keeps its history
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS reforestation_projects (
  project_id       INT AUTO_INCREMENT PRIMARY KEY,
  title            VARCHAR(150) NOT NULL,
  description      TEXT NULL,
  ngo_id           INT NULL,
  tree_species     VARCHAR(255) NULL,
  province         VARCHAR(100) NULL,
  municipality     VARCHAR(100) NULL,
  barangay         VARCHAR(100) NULL,
  target_saplings  INT NOT NULL,
  image_url        VARCHAR(500) NULL,
  start_date       DATE NULL,
  end_date         DATE NULL,
  status           ENUM('active', 'completed', 'closed') NOT NULL DEFAULT 'active',
  created_by       INT NULL,
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (ngo_id) REFERENCES ngos(ngo_id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_status (status)
);

CALL silong_add_column_if_missing('sponsorships', 'project_id', 'INT NULL AFTER ngo_id');

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sponsorships'
               AND INDEX_NAME = 'idx_project_id');
SET @sql := IF(@idx = 0,
  'ALTER TABLE sponsorships ADD INDEX idx_project_id (project_id)', 'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fk := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sponsorships'
              AND CONSTRAINT_NAME = 'fk_sponsorships_project');
SET @sql := IF(@fk = 0,
  'ALTER TABLE sponsorships ADD CONSTRAINT fk_sponsorships_project
     FOREIGN KEY (project_id) REFERENCES reforestation_projects(project_id) ON DELETE SET NULL',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- --------------------------------------------
-- 2. GCash receipts (OCR)
--
-- The player uploads a screenshot of the GCash receipt. The server stores
-- the image, reads it with OCR and returns the reference number so the game
-- can fill it in. The purchase request then points at this receipt, so the
-- admin sees the actual screenshot beside what the player submitted.
--
-- image_sha256 stops the same screenshot being reused for a second purchase.
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS gcash_receipts (
  receipt_id         INT AUTO_INCREMENT PRIMARY KEY,
  player_id          INT NOT NULL,
  image_url          VARCHAR(500) NOT NULL,
  image_sha256       CHAR(64) NOT NULL,
  ocr_reference      VARCHAR(50) NULL,
  ocr_amount         DECIMAL(10,2) NULL,
  ocr_text           TEXT NULL,
  ocr_confidence     DECIMAL(5,2) NULL,
  purchase_id        INT NULL,
  created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE,
  UNIQUE KEY uq_image_sha256 (image_sha256),
  INDEX idx_player (player_id)
);

CALL silong_add_column_if_missing('coin_purchase_requests', 'receipt_id', 'INT NULL AFTER gcash_reference_number');
CALL silong_add_column_if_missing('coin_purchase_requests', 'reference_edited', 'TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''1 = player changed the OCR reference before submitting'' AFTER receipt_id');

-- --------------------------------------------
-- 3. Password reset codes
--
-- One table for both kinds of account. account_type says which table
-- account_id points at: 'player' -> game_players, 'user' -> users
-- (admins and NGOs). Only a bcrypt hash of the 6-digit code is stored.
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS password_resets (
  reset_id      INT AUTO_INCREMENT PRIMARY KEY,
  account_type  ENUM('player', 'user') NOT NULL,
  account_id    INT NOT NULL,
  code_hash     VARCHAR(255) NOT NULL,
  attempts      INT NOT NULL DEFAULT 0,
  expires_at    DATETIME NOT NULL,
  used_at       DATETIME NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_account (account_type, account_id)
);

DROP PROCEDURE IF EXISTS silong_add_column_if_missing;

-- ============================================
-- VERIFICATION
-- ============================================
SELECT TABLE_NAME FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('reforestation_projects', 'gcash_receipts', 'password_resets');

SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND ((TABLE_NAME = 'sponsorships' AND COLUMN_NAME = 'project_id')
    OR (TABLE_NAME = 'coin_purchase_requests' AND COLUMN_NAME IN ('receipt_id', 'reference_edited')));
