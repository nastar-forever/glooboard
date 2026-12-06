ALTER TABLE notes DROP down_flags;
ALTER TABLE notes ADD COLUMN down_flags TEXT NOT NULL DEFAULT '[]';