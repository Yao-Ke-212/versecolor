
-- 诗人表
CREATE TABLE poets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  dynasty text NOT NULL,
  bio text,
  birth_year text,
  death_year text,
  style_summary text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE poets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "公开可读诗人" ON poets
  FOR SELECT TO anon, authenticated USING (true);

-- 启用 realtime（可选）
ALTER PUBLICATION supabase_realtime ADD TABLE poets;
