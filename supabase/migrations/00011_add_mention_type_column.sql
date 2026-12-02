
ALTER TABLE poems ADD COLUMN mention_type TEXT CHECK (mention_type IN ('direct', 'indirect'));
