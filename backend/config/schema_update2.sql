-- ============================================
-- SILONG UPDATE 2: Conversion, Ads, Stats
-- Run this AFTER schema_update.sql
-- ============================================

USE silong_db;

-- ============================================
-- COIN-TO-SAPLING CONVERSION SYSTEM
-- ============================================

CREATE TABLE IF NOT EXISTS conversion_settings (
  setting_id INT AUTO_INCREMENT PRIMARY KEY,
  coins_per_sapling INT NOT NULL DEFAULT 12000,
  is_active BOOLEAN DEFAULT TRUE,
  description VARCHAR(255),
  updated_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (updated_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS coin_conversion_logs (
  log_id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  coins_used INT NOT NULL,
  saplings_converted INT NOT NULL,
  conversion_rate INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE,
  INDEX idx_player_id (player_id),
  INDEX idx_created_at (created_at)
);

-- ============================================
-- ADVERTISEMENT SYSTEM
-- ============================================

CREATE TABLE IF NOT EXISTS advertisement_logs (
  ad_log_id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  ad_type VARCHAR(50) DEFAULT 'rewarded',
  watched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  cooldown_violation BOOLEAN DEFAULT FALSE,
  rate_limit_violation BOOLEAN DEFAULT FALSE,
  ip_address VARCHAR(50) NULL,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE,
  INDEX idx_player_id (player_id),
  INDEX idx_watched_at (watched_at),
  INDEX idx_violations (cooldown_violation, rate_limit_violation)
);

CREATE TABLE IF NOT EXISTS advertisement_limits (
  limit_id INT AUTO_INCREMENT PRIMARY KEY,
  limit_name VARCHAR(100) NOT NULL,
  limit_type ENUM('cooldown_seconds', 'hourly_max', 'daily_max') NOT NULL,
  limit_value INT NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  updated_by INT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (updated_by) REFERENCES users(id)
);

-- ============================================
-- PLAYER STATISTICS (aggregate cache)
-- ============================================

CREATE TABLE IF NOT EXISTS player_statistics (
  stat_id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL UNIQUE,
  total_leaves_collected BIGINT DEFAULT 0,
  total_leaves_sold BIGINT DEFAULT 0,
  total_trees_watered INT DEFAULT 0,
  total_ads_watched INT DEFAULT 0,
  total_coins_earned BIGINT DEFAULT 0,
  total_coins_spent BIGINT DEFAULT 0,
  total_coins_converted BIGINT DEFAULT 0,
  total_saplings_sponsored INT DEFAULT 0,
  total_trees_planted INT DEFAULT 0,
  login_streak INT DEFAULT 0,
  last_login DATE NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE
);

-- ============================================
-- SEED DEFAULT CONVERSION RATE
-- ============================================

INSERT IGNORE INTO conversion_settings (coins_per_sapling, is_active, description)
VALUES (12000, TRUE, 'Default: 12,000 coins = 1 real sapling');

-- Default ad limits
INSERT IGNORE INTO advertisement_limits (limit_name, limit_type, limit_value) VALUES
('Ad Cooldown',   'cooldown_seconds', 120),
('Hourly Max Ads','hourly_max',       5),
('Daily Max Ads', 'daily_max',        20);
