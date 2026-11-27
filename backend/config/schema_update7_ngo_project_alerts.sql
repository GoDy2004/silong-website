-- ---------------------------------------------------------------------------
-- NGO PROJECT ALERTS
--
-- When an administrator allocates funds to a partner, that allocation IS the
-- project: it names the money, the date and what the planting is for. Until
-- now nothing told the NGO it had arrived -- a partner had to be told by hand,
-- or notice the figure change.
--
-- The alert is derived from fund_allocations itself rather than from a new
-- notifications table. The existing `notifications` table hangs off
-- game_players with a NOT NULL foreign key, so it cannot carry an NGO's
-- message without being reshaped, and a second copy of the allocation in a
-- notifications row would be a second place for the truth to live. One
-- nullable column is enough: an allocation the NGO has not yet acknowledged
-- is new to them, and one they have is not.
--
-- Run once. The guard makes a second run harmless rather than an error, since
-- MySQL has no ADD COLUMN IF NOT EXISTS.
-- ---------------------------------------------------------------------------

SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'fund_allocations'
    AND COLUMN_NAME = 'acknowledged_at'
);
SET @sql := IF(@col = 0,
  'ALTER TABLE fund_allocations
     ADD COLUMN acknowledged_at TIMESTAMP NULL DEFAULT NULL AFTER created_at',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- The panel's only query is "this NGO's allocations, the unacknowledged ones
-- first", so the index carries both columns.
SET @idx := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'fund_allocations'
    AND INDEX_NAME = 'idx_ngo_acknowledged'
);
SET @sql := IF(@idx = 0,
  'ALTER TABLE fund_allocations
     ADD INDEX idx_ngo_acknowledged (ngo_id, acknowledged_at)',
  'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Allocations made before this migration are treated as already seen, so the
-- panel does not greet every partner with a backlog of old news on the day it
-- ships. Comment this out if you would rather they all appear as new.
UPDATE fund_allocations
SET acknowledged_at = created_at
WHERE acknowledged_at IS NULL;
