-- ============ 1. 解除用户/系统表对旧 poems/colors 的外键 ============
ALTER TABLE favorites DROP CONSTRAINT favorites_color_id_fkey;
ALTER TABLE favorites DROP CONSTRAINT favorites_poem_id_fkey;
ALTER TABLE user_notes DROP CONSTRAINT user_notes_poem_id_fkey;
ALTER TABLE user_feedbacks DROP CONSTRAINT user_feedbacks_poem_id_fkey;
ALTER TABLE user_feedbacks DROP CONSTRAINT user_feedbacks_color_id_fkey;
ALTER TABLE color_interpretations DROP CONSTRAINT color_interpretations_color_id_fkey;

-- ============ 2. 清空并改造 id 列类型 uuid -> bigint ============
TRUNCATE favorites, user_notes, user_feedbacks, color_interpretations;
ALTER TABLE favorites ALTER COLUMN poem_id TYPE bigint USING (NULL);
ALTER TABLE favorites ALTER COLUMN color_id TYPE bigint USING (NULL);
ALTER TABLE user_notes ALTER COLUMN poem_id TYPE bigint USING (NULL);
ALTER TABLE user_feedbacks ALTER COLUMN poem_id TYPE bigint USING (NULL);
ALTER TABLE user_feedbacks ALTER COLUMN color_id TYPE bigint USING (NULL);
ALTER TABLE color_interpretations ALTER COLUMN color_id TYPE bigint USING (NULL);

-- ============ 3. 删除依赖旧表的视图与旧表 ============
DROP VIEW IF EXISTS poet_color_stats;
DROP TABLE poems;
DROP TABLE colors;
DROP TABLE poets;

-- ============ 4. 新规范表 ============
CREATE TABLE tang_author (
  author_id BIGINT PRIMARY KEY,
  poet_name TEXT NOT NULL,
  dynasty TEXT,
  birth_year INT,
  death_year INT,
  brief_bio TEXT,
  create_at TIMESTAMPTZ DEFAULT now(),
  update_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE color (
  color_id BIGINT PRIMARY KEY,
  main_category TEXT,
  color_name_cn TEXT,
  alias_name_cn TEXT,
  Y10_value NUMERIC,
  x10 NUMERIC,
  y10_coord NUMERIC,
  h_mark TEXT,
  v_mark TEXT,
  c_mark TEXT,
  hex_code TEXT,
  rgb_code TEXT,
  hsl_code TEXT,
  lightness_level TEXT,
  saturation_level TEXT,
  usage_scene TEXT,
  semantic_connotation TEXT,
  create_at TIMESTAMPTZ DEFAULT now(),
  update_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE tang_poem_volume (
  volume_id BIGINT PRIMARY KEY,
  volume_category TEXT,
  create_at TIMESTAMPTZ DEFAULT now(),
  update_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE alias_type (
  type_id INT PRIMARY KEY,
  type_name TEXT,
  create_at TIMESTAMPTZ DEFAULT now(),
  update_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE author_alias (
  alias_id BIGINT PRIMARY KEY,
  author_id BIGINT REFERENCES tang_author(author_id),
  type_id INT REFERENCES alias_type(type_id),
  alias_name TEXT,
  create_at TIMESTAMPTZ DEFAULT now(),
  update_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE tang_poem (
  poem_id BIGINT PRIMARY KEY,
  author_id BIGINT REFERENCES tang_author(author_id),
  volume_id BIGINT REFERENCES tang_poem_volume(volume_id),
  poem_title TEXT,
  full_content TEXT,
  create_at TIMESTAMPTZ DEFAULT now(),
  update_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE tang_poem_annotation (
  anno_id BIGINT PRIMARY KEY,
  poem_id BIGINT REFERENCES tang_poem(poem_id),
  vernacular_trans TEXT,
  theme_appreciation TEXT,
  create_at TIMESTAMPTZ DEFAULT now(),
  update_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE poem_sentence (
  sent_id BIGINT PRIMARY KEY,
  poem_id BIGINT REFERENCES tang_poem(poem_id),
  source_sentence TEXT,
  create_at TIMESTAMPTZ DEFAULT now(),
  update_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE poem_sentence_color_rel (
  rel_id BIGINT PRIMARY KEY,
  color_id BIGINT REFERENCES color(color_id),
  sent_id BIGINT REFERENCES poem_sentence(sent_id),
  interprete_version TEXT,
  reason_note TEXT,
  create_at TIMESTAMPTZ DEFAULT now(),
  update_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (sent_id, color_id, interprete_version)
);

CREATE INDEX idx_tang_poem_author ON tang_poem(author_id);
CREATE INDEX idx_poem_sentence_poem ON poem_sentence(poem_id);
CREATE INDEX idx_rel_sent ON poem_sentence_color_rel(sent_id);
CREATE INDEX idx_rel_color ON poem_sentence_color_rel(color_id);

-- ============ 5. RLS 公开读 ============
ALTER TABLE tang_author ENABLE ROW LEVEL SECURITY;
ALTER TABLE color ENABLE ROW LEVEL SECURITY;
ALTER TABLE tang_poem_volume ENABLE ROW LEVEL SECURITY;
ALTER TABLE alias_type ENABLE ROW LEVEL SECURITY;
ALTER TABLE author_alias ENABLE ROW LEVEL SECURITY;
ALTER TABLE tang_poem ENABLE ROW LEVEL SECURITY;
ALTER TABLE tang_poem_annotation ENABLE ROW LEVEL SECURITY;
ALTER TABLE poem_sentence ENABLE ROW LEVEL SECURITY;
ALTER TABLE poem_sentence_color_rel ENABLE ROW LEVEL SECURITY;

CREATE POLICY p_read_tang_author ON tang_author FOR SELECT USING (true);
CREATE POLICY p_read_color ON color FOR SELECT USING (true);
CREATE POLICY p_read_volume ON tang_poem_volume FOR SELECT USING (true);
CREATE POLICY p_read_alias_type ON alias_type FOR SELECT USING (true);
CREATE POLICY p_read_author_alias ON author_alias FOR SELECT USING (true);
CREATE POLICY p_read_tang_poem ON tang_poem FOR SELECT USING (true);
CREATE POLICY p_read_anno ON tang_poem_annotation FOR SELECT USING (true);
CREATE POLICY p_read_sentence ON poem_sentence FOR SELECT USING (true);
CREATE POLICY p_read_rel ON poem_sentence_color_rel FOR SELECT USING (true);

-- ============ 6. 兼容视图 ============
CREATE VIEW poems AS
SELECT
  best.rel_id AS id,
  best.color_id,
  tp.poem_title,
  tp.full_content AS full_text,
  ps.source_sentence AS color_sentence,
  ta.poet_name AS poet,
  ta.dynasty,
  NULL::text AS creation_background,
  best.reason_note AS annotation,
  best.reason_note AS color_meaning,
  ARRAY[]::text[] AS emotion_tags,
  CASE WHEN best.interprete_version = 'V1' THEN 'direct' ELSE 'interpretation' END AS mention_type,
  NULL::text AS translation,
  NULL::text AS background,
  NULL::text AS season,
  NULL::text AS region,
  NULL::text AS life_stage,
  NULL::text AS poem_translation,
  NULL::text AS poem_annotation,
  NULL::text AS imagery_category,
  NULL::text AS poetry_appreciation,
  NULL::text AS basis,
  NULL::text AS background_source,
  best.create_at AS created_at
FROM (
  SELECT DISTINCT ON (sent_id, color_id)
    rel_id, color_id, sent_id, interprete_version, reason_note, create_at
  FROM poem_sentence_color_rel
  ORDER BY sent_id, color_id,
    CASE interprete_version WHEN 'V1' THEN 1 WHEN 'V2' THEN 2 WHEN 'V3' THEN 3 WHEN 'V4' THEN 4 ELSE 9 END
) best
JOIN poem_sentence ps ON ps.sent_id = best.sent_id
JOIN tang_poem tp ON tp.poem_id = ps.poem_id
JOIN tang_author ta ON ta.author_id = tp.author_id;

CREATE VIEW colors AS
SELECT
  c.color_id AS id,
  c.color_name_cn AS name,
  c.hex_code AS hex_value,
  CASE WHEN c.rgb_code ~ '^rgb\(' THEN NULLIF(split_part(regexp_replace(c.rgb_code, '[^0-9,]', '', 'g'), ',', 1), '')::int END AS rgb_r,
  CASE WHEN c.rgb_code ~ '^rgb\(' THEN NULLIF(split_part(regexp_replace(c.rgb_code, '[^0-9,]', '', 'g'), ',', 2), '')::int END AS rgb_g,
  CASE WHEN c.rgb_code ~ '^rgb\(' THEN NULLIF(split_part(regexp_replace(c.rgb_code, '[^0-9,]', '', 'g'), ',', 3), '')::int END AS rgb_b,
  CASE c.main_category
    WHEN '红' THEN '红色系' WHEN '橙' THEN '橙黄系' WHEN '黄' THEN '橙黄系'
    WHEN '绿' THEN '绿色系' WHEN '青' THEN '青蓝系' WHEN '蓝' THEN '青蓝系'
    WHEN '紫' THEN '紫色系' WHEN '褐' THEN '中性系' WHEN '无彩色系' THEN '中性系'
    ELSE c.main_category END AS color_family,
  NULL::text AS ancient_source,
  NULL::text AS dye_craft,
  NULL::text AS modern_evidence,
  c.semantic_connotation AS cultural_interpretation,
  NULL::text AS historical_story,
  ARRAY[]::text[] AS emotion_tags,
  c.color_id AS sort_order,
  c.create_at AS created_at
FROM color c;

CREATE VIEW poets AS
SELECT
  author_id AS id,
  poet_name AS name,
  dynasty,
  brief_bio AS bio,
  birth_year::text AS birth_year,
  death_year::text AS death_year,
  NULL::text AS style_summary,
  create_at AS created_at
FROM tang_author;

-- ============ 7. 重建聚合视图与 RPC ============
CREATE VIEW poet_color_stats AS
SELECT p.poet, c.id AS color_id, c.name AS color_name, c.hex_value, count(*) AS usage_count
FROM poems p JOIN colors c ON p.color_id = c.id
WHERE p.poet IS NOT NULL AND p.poet <> '佚名' AND p.poet <> '无名氏'
GROUP BY p.poet, c.id, c.name, c.hex_value;

DROP FUNCTION IF EXISTS search_colors_by_poem_filter(text,text,text,text,text,text,text,text,integer,integer);
CREATE FUNCTION search_colors_by_poem_filter(
  p_dynasty text DEFAULT NULL, p_poet text DEFAULT NULL, p_emotion text DEFAULT NULL,
  p_season text DEFAULT NULL, p_region text DEFAULT NULL, p_imagery_category text DEFAULT NULL,
  p_keyword text DEFAULT NULL, p_color_family text DEFAULT NULL, p_offset integer DEFAULT 0, p_limit integer DEFAULT 50
) RETURNS TABLE(id bigint, name text, hex_value text, color_family text, sort_order integer, total_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER AS $$
  WITH matched_color_ids AS (
    SELECT DISTINCT p.color_id FROM poems p
    WHERE p.color_id IS NOT NULL
      AND (p_dynasty IS NULL OR p.dynasty = p_dynasty)
      AND (p_poet IS NULL OR p.poet = p_poet)
      AND (p_emotion IS NULL OR p.emotion_tags @> ARRAY[p_emotion])
      AND (p_season IS NULL OR p.season = p_season)
      AND (p_region IS NULL OR p.region = p_region)
      AND (p_imagery_category IS NULL OR p.imagery_category = p_imagery_category)
      AND (p_keyword IS NULL OR p.full_text ILIKE '%'||p_keyword||'%' OR p.poet ILIKE '%'||p_keyword||'%')
  ),
  keyword_color_ids AS (
    SELECT c.id AS color_id FROM colors c
    WHERE p_keyword IS NOT NULL AND (c.name ILIKE '%'||p_keyword||'%' OR c.color_family ILIKE '%'||p_keyword||'%')
  ),
  all_matched AS (
    SELECT color_id FROM matched_color_ids
    UNION
    SELECT color_id FROM keyword_color_ids WHERE p_keyword IS NOT NULL
  ),
  filtered AS (
    SELECT c.id, c.name, c.hex_value, c.color_family, c.sort_order
    FROM colors c JOIN all_matched m ON c.id = m.color_id
    WHERE (p_color_family IS NULL OR c.color_family = p_color_family)
  ),
  total AS (SELECT COUNT(*) AS cnt FROM filtered)
  SELECT f.id, f.name, f.hex_value, f.color_family, f.sort_order, t.cnt AS total_count
  FROM filtered f, total t
  ORDER BY f.sort_order ASC NULLS LAST, f.name ASC
  OFFSET p_offset LIMIT p_limit;
$$;