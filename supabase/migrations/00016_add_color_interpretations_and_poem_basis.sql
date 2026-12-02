-- 重点2：多释义并列展示表
CREATE TABLE color_interpretations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  color_id uuid NOT NULL REFERENCES colors(id) ON DELETE CASCADE,
  interpretation text NOT NULL,
  evidence text,
  evidence_url text,
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);
CREATE INDEX idx_color_interpretations_color ON color_interpretations(color_id);

-- 重点4：为 poems 补充 basis 字段（文化解读类条目的归入依据）
ALTER TABLE poems ADD COLUMN basis text;