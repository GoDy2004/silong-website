-- SILONG Database Schema
CREATE DATABASE IF NOT EXISTS silong_db;
USE silong_db;

-- Users (Admin & NGO accounts)
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('ADMIN', 'NGO') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email),
  INDEX idx_role (role)
);

-- NGO Organizations
CREATE TABLE ngos (
  ngo_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  ngo_name VARCHAR(255) NOT NULL,
  description TEXT,
  contact_email VARCHAR(255),
  contact_phone VARCHAR(50),
  address TEXT,
  status ENUM('active', 'inactive', 'pending') DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_status (status)
);

-- Coin Packages
CREATE TABLE coin_packages (
  package_id INT AUTO_INCREMENT PRIMARY KEY,
  package_name VARCHAR(100) NOT NULL,
  coin_amount INT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Game Players (from Godot)
CREATE TABLE game_players (
  player_id INT AUTO_INCREMENT PRIMARY KEY,
  game_user_id VARCHAR(100) NOT NULL UNIQUE,
  username VARCHAR(100) NOT NULL,
  email VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_game_user_id (game_user_id)
);

-- Player Wallets
CREATE TABLE player_wallets (
  wallet_id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL UNIQUE,
  coin_balance INT DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE
);

-- Coin Purchase Requests
CREATE TABLE coin_purchase_requests (
  purchase_id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  package_id INT NOT NULL,
  amount_paid DECIMAL(10,2) NOT NULL,
  gcash_reference_number VARCHAR(100) NOT NULL,
  status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
  admin_notes TEXT,
  submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  verified_at TIMESTAMP NULL,
  verified_by INT NULL,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id),
  FOREIGN KEY (package_id) REFERENCES coin_packages(package_id),
  FOREIGN KEY (verified_by) REFERENCES users(id),
  INDEX idx_status (status),
  INDEX idx_player_id (player_id)
);

-- Wallet Transactions
CREATE TABLE wallet_transactions (
  transaction_id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  transaction_type ENUM('credit', 'debit') NOT NULL,
  amount INT NOT NULL,
  description VARCHAR(255),
  reference_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id),
  INDEX idx_player_id (player_id),
  INDEX idx_created_at (created_at)
);

-- Planting Reports
CREATE TABLE planting_reports (
  report_id INT AUTO_INCREMENT PRIMARY KEY,
  ngo_id INT NOT NULL,
  project_name VARCHAR(255) NOT NULL,
  tree_species VARCHAR(255) NOT NULL,
  tree_count INT NOT NULL,
  planting_date DATE NOT NULL,
  province VARCHAR(100) NOT NULL,
  municipality VARCHAR(100) NOT NULL,
  barangay VARCHAR(100) NOT NULL,
  notes TEXT,
  status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
  admin_remarks TEXT,
  approved_at TIMESTAMP NULL,
  reviewed_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (ngo_id) REFERENCES ngos(ngo_id),
  FOREIGN KEY (reviewed_by) REFERENCES users(id),
  INDEX idx_ngo_id (ngo_id),
  INDEX idx_status (status)
);

-- Report Images
CREATE TABLE report_images (
  image_id INT AUTO_INCREMENT PRIMARY KEY,
  report_id INT NOT NULL,
  image_url VARCHAR(500) NOT NULL,
  uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (report_id) REFERENCES planting_reports(report_id) ON DELETE CASCADE,
  INDEX idx_report_id (report_id)
);

-- Sponsorships
CREATE TABLE sponsorships (
  sponsorship_id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  tree_quantity INT NOT NULL,
  coins_spent INT NOT NULL,
  status ENUM('pending', 'allocated', 'planted') DEFAULT 'pending',
  ngo_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id),
  FOREIGN KEY (ngo_id) REFERENCES ngos(ngo_id),
  INDEX idx_player_id (player_id),
  INDEX idx_status (status)
);

-- Revenue Records
CREATE TABLE revenue_records (
  revenue_id INT AUTO_INCREMENT PRIMARY KEY,
  source ENUM('advertisement', 'coin_purchase', 'sponsorship') NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  description VARCHAR(255),
  reference_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_source (source),
  INDEX idx_created_at (created_at)
);

-- Fund Allocations
CREATE TABLE fund_allocations (
  allocation_id INT AUTO_INCREMENT PRIMARY KEY,
  ngo_id INT NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  description TEXT,
  allocation_date DATE NOT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (ngo_id) REFERENCES ngos(ngo_id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  INDEX idx_ngo_id (ngo_id)
);

-- Audit Logs
CREATE TABLE audit_logs (
  log_id INT AUTO_INCREMENT PRIMARY KEY,
  action VARCHAR(255) NOT NULL,
  user_id INT NULL,
  details JSON NULL,
  ip_address VARCHAR(50) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_action (action),
  INDEX idx_created_at (created_at)
);

-- Seed default coin packages
--
-- Every package sells at the same rate, PHP 1 = 400 coins, so no package
-- is a worse deal than another, and every package is a whole number of
-- saplings at 12,000 coins each:
--
--   Starter    12,000 coins   PHP  30    1 sapling
--   Explorer   36,000 coins   PHP  90    3 saplings
--   Guardian   96,000 coins   PHP 240    8 saplings
--   Champion  192,000 coins   PHP 480   16 saplings
--
-- One sapling costs the player PHP 30. The 90% in
-- revenue_settings.allocation_percent sets aside PHP 27 of that against
-- the PHP 25 sapling in revenue_settings.sapling_cost_php.
INSERT INTO coin_packages (package_name, coin_amount, price) VALUES
('Starter Pack',   12000,  30.00),
('Explorer Pack',  36000,  90.00),
('Guardian Pack',  96000, 240.00),
('Champion Pack', 192000, 480.00);

-- Seed admin user (password: admin123 - change in production!)
-- bcrypt hash of 'admin123'
INSERT INTO users (username, email, password, role) VALUES
('admin', 'admin@silong.ph', '$2a$10$GjBWig1pDNPPd27S.jiPReVOnDKfpxa8raI6rN5TFCn9EIUkHlcbO', 'ADMIN');
