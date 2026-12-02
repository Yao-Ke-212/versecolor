-- 1. 更新 colors 视图，color_family 完全以导入的 main_category 为准
CREATE OR REPLACE VIEW colors AS
SELECT
  c.color_id AS id,
  c.color_name_cn AS name,
  c.hex_code AS hex_value,
  CASE WHEN c.rgb_code ~ '^rgb\(' THEN NULLIF(split_part(regexp_replace(c.rgb_code, '[^0-9,]', '', 'g'), ',', 1), '')::int END AS rgb_r,
  CASE WHEN c.rgb_code ~ '^rgb\(' THEN NULLIF(split_part(regexp_replace(c.rgb_code, '[^0-9,]', '', 'g'), ',', 2), '')::int END AS rgb_g,
  CASE WHEN c.rgb_code ~ '^rgb\(' THEN NULLIF(split_part(regexp_replace(c.rgb_code, '[^0-9,]', '', 'g'), ',', 3), '')::int END AS rgb_b,
  c.main_category AS color_family,
  NULL::text AS ancient_source,
  NULL::text AS dye_craft,
  NULL::text AS modern_evidence,
  c.semantic_connotation AS cultural_interpretation,
  c.usage_scene AS historical_story,
  ARRAY[]::text[] AS emotion_tags,
  c.color_id AS sort_order,
  c.create_at AS created_at
FROM color c;

-- 2. 重建 search_colors_no_filter，返回 bigint id
DROP FUNCTION IF EXISTS search_colors_no_filter(text, integer, integer);
CREATE OR REPLACE FUNCTION search_colors_no_filter(
  p_color_family text DEFAULT NULL::text,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 200
)
RETURNS TABLE(id bigint, name text, hex_value text, color_family text, sort_order bigint, total_count bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
AS $$
  WITH filtered AS (
    SELECT c.id, c.name, c.hex_value, c.color_family, c.sort_order
    FROM colors c
    WHERE (p_color_family IS NULL OR c.color_family = p_color_family)
  ),
  total AS (SELECT COUNT(*) AS cnt FROM filtered)
  SELECT f.id, f.name, f.hex_value, f.color_family, f.sort_order, t.cnt AS total_count
  FROM filtered f, total t
  ORDER BY f.sort_order ASC NULLS LAST, f.name ASC
  OFFSET p_offset LIMIT p_limit;
$$;

-- 3. 重建 search_colors_by_poem_filter，确保返回 bigint sort_order
DROP FUNCTION IF EXISTS search_colors_by_poem_filter(text,text,text,text,text,text,text,text,integer,integer);
CREATE OR REPLACE FUNCTION search_colors_by_poem_filter(
  p_dynasty text DEFAULT NULL, p_poet text DEFAULT NULL, p_emotion text DEFAULT NULL,
  p_season text DEFAULT NULL, p_region text DEFAULT NULL, p_imagery_category text DEFAULT NULL,
  p_keyword text DEFAULT NULL, p_color_family text DEFAULT NULL, p_offset integer DEFAULT 0, p_limit integer DEFAULT 50
) RETURNS TABLE(id bigint, name text, hex_value text, color_family text, sort_order bigint, total_count bigint)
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