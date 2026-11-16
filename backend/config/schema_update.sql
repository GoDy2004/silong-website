-- ============================================
-- SILONG UPDATE: New Systems Schema
-- Run this AFTER the original schema.sql
-- ============================================

USE silong_db;

-- ============================================
-- NOTIFICATIONS & ANNOUNCEMENTS
-- ============================================

CREATE TABLE IF NOT EXISTS announcements (
  announcement_id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  type ENUM('event', 'update', 'maintenance', 'campaign', 'general') DEFAULT 'general',
  status ENUM('draft', 'published', 'scheduled') DEFAULT 'published',
  scheduled_at TIMESTAMP NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id),
  INDEX idx_status (status),
  INDEX idx_scheduled_at (scheduled_at)
);

CREATE TABLE IF NOT EXISTS notifications (
  notification_id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  type ENUM(
    'coin_approved', 'coin_rejected', 'sponsorship_completed',
    'achievement_unlocked', 'badge_earned', 'weekly_task_completed',
    'sapling_planted', 'report_approved', 'ngo_project_completed',
    'announcement', 'rank_up', 'reward_claimed'
  ) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  reference_id INT NULL,
  reference_type VARCHAR(50) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE,
  INDEX idx_player_id (player_id),
  INDEX idx_is_read (is_read),
  INDEX idx_created_at (created_at)
);

-- ============================================
-- WEEKLY TASK SYSTEM
-- ============================================

CREATE TABLE IF NOT EXISTS weekly_tasks (
  task_id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  task_type ENUM(
    'collect_leaves', 'sell_leaves', 'water_trees',
    'watch_ads', 'sponsor_sapling', 'plant_trees', 'earn_coins'
  ) NOT NULL,
  target_amount INT NOT NULL,
  reward_coins INT DEFAULT 0,
  reward_points INT DEFAULT 0,
  reward_badge_id INT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id),
  INDEX idx_is_active (is_active)
);

CREATE TABLE IF NOT EXISTS player_weekly_tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  task_id INT NOT NULL,
  week_start DATE NOT NULL,
  progress INT DEFAULT 0,
  is_completed BOOLEAN DEFAULT FALSE,
  is_reward_claimed BOOLEAN DEFAULT FALSE,
  completed_at TIMESTAMP NULL,
  claimed_at TIMESTAMP NULL,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE,
  FOREIGN KEY (task_id) REFERENCES weekly_tasks(task_id),
  UNIQUE KEY unique_player_task_week (player_id, task_id, week_start),
  INDEX idx_player_week (player_id, week_start)
);

-- ============================================
-- ACHIEVEMENT SYSTEM
-- ============================================

CREATE TABLE IF NOT EXISTS achievements (
  achievement_id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  category ENUM('planting', 'collection', 'sponsorship', 'social', 'milestone') DEFAULT 'milestone',
  icon VARCHAR(100) DEFAULT 'trophy',
  condition_type ENUM(
    'sponsor_saplings', 'collect_leaves', 'sell_leaves',
    'water_trees', 'earn_coins', 'watch_ads', 'login_days',
    'complete_tasks', 'sponsor_coins'
  ) NOT NULL,
  condition_value INT NOT NULL,
  reward_coins INT DEFAULT 0,
  reward_points INT DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id),
  INDEX idx_category (category)
);

CREATE TABLE IF NOT EXISTS player_achievements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  achievement_id INT NOT NULL,
  unlocked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE,
  FOREIGN KEY (achievement_id) REFERENCES achievements(achievement_id),
  UNIQUE KEY unique_player_achievement (player_id, achievement_id),
  INDEX idx_player_id (player_id)
);

-- ============================================
-- BADGE SYSTEM
-- ============================================

CREATE TABLE IF NOT EXISTS badges (
  badge_id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  icon VARCHAR(100) DEFAULT 'award',
  rarity ENUM('common', 'rare', 'epic', 'legendary') DEFAULT 'common',
  unlock_condition TEXT,
  condition_type ENUM(
    'sponsor_saplings', 'complete_tasks', 'collect_leaves',
    'achievement_count', 'rank_reached', 'manual'
  ) NOT NULL,
  condition_value INT DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS player_badges (
  id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  badge_id INT NOT NULL,
  earned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE,
  FOREIGN KEY (badge_id) REFERENCES badges(badge_id),
  UNIQUE KEY unique_player_badge (player_id, badge_id),
  INDEX idx_player_id (player_id)
);

-- ============================================
-- PLAYER RANK SYSTEM
-- ============================================

CREATE TABLE IF NOT EXISTS rank_definitions (
  rank_id INT AUTO_INCREMENT PRIMARY KEY,
  rank_name VARCHAR(100) NOT NULL,
  rank_level INT NOT NULL UNIQUE,
  min_saplings INT DEFAULT 0,
  min_points INT DEFAULT 0,
  icon VARCHAR(100) DEFAULT 'leaf',
  color VARCHAR(20) DEFAULT '#16a34a',
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS player_ranks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL UNIQUE,
  rank_id INT NOT NULL,
  total_points INT DEFAULT 0,
  total_saplings_sponsored INT DEFAULT 0,
  total_coins_contributed INT DEFAULT 0,
  trees_verified_planted INT DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE,
  FOREIGN KEY (rank_id) REFERENCES rank_definitions(rank_id),
  INDEX idx_total_points (total_points DESC),
  INDEX idx_total_saplings (total_saplings_sponsored DESC)
);

-- ============================================
-- LEADERBOARD CACHE TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS leaderboard_cache (
  id INT AUTO_INCREMENT PRIMARY KEY,
  leaderboard_type ENUM('global', 'monthly', 'weekly') NOT NULL,
  player_id INT NOT NULL,
  rank_position INT NOT NULL,
  saplings_sponsored INT DEFAULT 0,
  coins_contributed INT DEFAULT 0,
  trees_planted INT DEFAULT 0,
  contribution_score DECIMAL(10,2) DEFAULT 0,
  period_start DATE NULL,
  computed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES game_players(player_id) ON DELETE CASCADE,
  INDEX idx_type_rank (leaderboard_type, rank_position),
  INDEX idx_period (leaderboard_type, period_start)
);

-- ============================================
-- SEED DATA
-- ============================================

-- Rank Definitions
INSERT IGNORE INTO rank_definitions (rank_name, rank_level, min_saplings, min_points, icon, color, description) VALUES
('Seedling',               1,  0,    0,    'sprout',  '#86efac', 'Just starting your journey'),
('Tree Supporter',         2,  1,    100,  'leaf',    '#4ade80', 'You sponsored your first sapling!'),
('Tree Guardian',          3,  5,    500,  'trees',   '#22c55e', 'A dedicated tree guardian'),
('Forest Protector',       4,  15,   1500, 'shield',  '#16a34a', 'Protecting forests one tree at a time'),
('Environmental Advocate', 5,  30,   3000, 'heart',   '#15803d', 'A true advocate for the environment'),
('Environmental Champion', 6,  50,   6000, 'star',    '#166534', 'Champion of the environment'),
('Forest Hero',            7,  100,  12000,'trophy',  '#052e16', 'A legendary Forest Hero');

-- Achievements
INSERT IGNORE INTO achievements (title, description, category, icon, condition_type, condition_value, reward_coins, reward_points) VALUES
('First Steps',              'Sponsor your very first sapling',         'sponsorship', 'sprout',  'sponsor_saplings',  1,   50,  100),
('Leaf Collector',           'Collect 1,000 leaves in the game',        'collection',  'leaf',    'collect_leaves',    1000, 30,  50),
('Leaf Merchant',            'Sell 500 leaves to NPCs',                 'collection',  'coins',   'sell_leaves',       500,  30,  50),
('Tree Guardian',            'Sponsor 5 saplings',                      'sponsorship', 'trees',   'sponsor_saplings',  5,   100, 200),
('Forest Protector',         'Sponsor 10 saplings',                     'sponsorship', 'shield',  'sponsor_saplings',  10,  200, 500),
('Environmental Champion',   'Sponsor 50 saplings',                     'sponsorship', 'star',    'sponsor_saplings',  50,  500, 1000),
('Dedicated Planter',        'Water trees 20 times',                    'planting',    'droplets','water_trees',       20,  20,  40),
('Ad Supporter',             'Watch 5 rewarded ads',                    'milestone',   'play',    'watch_ads',         5,   25,  25),
('Task Master',              'Complete 10 weekly tasks',                'milestone',   'check',   'complete_tasks',    10,  100, 200),
('Big Spender',              'Contribute 12,000 coins to sponsorships', 'sponsorship', 'coins',   'sponsor_coins',     12000,300, 500),
('Forest Legend',            'Sponsor 100 saplings',                    'sponsorship', 'trophy',  'sponsor_saplings',  100, 1000,2000);

-- Badges
INSERT IGNORE INTO badges (name, description, icon, rarity, condition_type, condition_value) VALUES
('Seedling Badge',         'Awarded to new players',                    'sprout',  'common',    'rank_reached',     1),
('Nature Lover Badge',     'Sponsor at least 1 sapling',               'leaf',    'common',    'sponsor_saplings', 1),
('Tree Guardian Badge',    'Sponsor at least 10 saplings',             'trees',   'rare',      'sponsor_saplings', 10),
('Forest Protector Badge', 'Sponsor at least 25 saplings',             'shield',  'epic',      'sponsor_saplings', 25),
('Environmental Hero Badge','Sponsor at least 50 saplings',            'trophy',  'legendary', 'sponsor_saplings', 50),
('Task Warrior Badge',     'Complete 5 weekly tasks',                  'check',   'common',    'complete_tasks',   5),
('Achievement Hunter',     'Unlock 5 achievements',                    'star',    'rare',      'achievement_count',5);

-- Weekly Tasks (default set)
INSERT IGNORE INTO weekly_tasks (title, description, task_type, target_amount, reward_coins, reward_points) VALUES
('Leaf Collector',    'Collect 100 leaves in the game',    'collect_leaves',  100,  20,  30),
('Leaf Merchant',     'Sell 500 leaves to NPCs',           'sell_leaves',     500,  30,  50),
('Tree Caretaker',    'Water 20 trees',                    'water_trees',     20,   25,  40),
('Ad Supporter',      'Watch 5 rewarded ads',              'watch_ads',       5,    15,  20),
('Sapling Sponsor',   'Sponsor 1 sapling this week',       'sponsor_sapling', 1,    50,  100),
('Super Sponsor',     'Sponsor 5 saplings this week',      'sponsor_sapling', 5,    200, 400);
