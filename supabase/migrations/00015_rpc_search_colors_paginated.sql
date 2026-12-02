
-- 删旧 RPC，创建全合一 RPC：在服务端完成诗词过滤 + 色彩分页，彻底消除前端 .in() 大列表
DROP FUNCTION IF EXISTS public.search_color_ids_by_poem_filter(text,text,text,text,text,text,text);

CREATE OR REPLACE FUNCTION public.search_colors_by_poem_filter(
  p_dynasty           text    DEFAULT NULL,
  p_poet              text    DEFAULT NULL,
  p_emotion           text    DEFAULT NULL,
  p_season            text    DEFAULT NULL,
  p_region            text    DEFAULT NULL,
  p_imagery_category  text    DEFAULT NULL,
  p_keyword           text    DEFAULT NULL,
  p_color_family      text    DEFAULT NULL,
  p_offset            integer DEFAULT 0,
  p_limit             integer DEFAULT 50
)
RETURNS TABLE(
  id           uuid,
  name         text,
  hex_value    text,
  color_family text,
  sort_order   integer,
  total_count  bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  WITH matched_color_ids AS (
    SELECT DISTINCT p.color_id
    FROM poems p
    WHERE p.color_id IS NOT NULL
      AND (p_dynasty          IS NULL OR p.dynasty          = p_dynasty)
      AND (p_poet             IS NULL OR p.poet             = p_poet)
      AND (p_emotion          IS NULL OR p.emotion_tags     @> ARRAY[p_emotion])
      AND (p_season           IS NULL OR p.season           = p_season)
      AND (p_region           IS NULL OR p.region           = p_region)
      AND (p_imagery_category IS NULL OR p.imagery_category = p_imagery_category)
      AND (p_keyword          IS NULL
           OR p.full_text ILIKE '%' || p_keyword || '%'
           OR p.poet      ILIKE '%' || p_keyword || '%')
  ),
  keyword_color_ids AS (
    -- 关键词也能直接匹配色彩名/色系名
    SELECT c.id AS color_id
    FROM colors c
    WHERE p_keyword IS NOT NULL
      AND (c.name         ILIKE '%' || p_keyword || '%'
        OR c.color_family ILIKE '%' || p_keyword || '%')
  ),
  all_matched AS (
    SELECT color_id FROM matched_color_ids
    UNION
    SELECT color_id FROM keyword_color_ids WHERE p_keyword IS NOT NULL
  ),
  filtered AS (
    SELECT c.id, c.name, c.hex_value, c.color_family, c.sort_order
    FROM colors c
    JOIN all_matched m ON c.id = m.color_id
    WHERE (p_color_family IS NULL OR c.color_family = p_color_family)
  ),
  total AS (
    SELECT COUNT(*) AS cnt FROM filtered
  )
  SELECT
    f.id, f.name, f.hex_value, f.color_family, f.sort_order,
    t.cnt AS total_count
  FROM filtered f, total t
  ORDER BY f.sort_order ASC NULLS LAST, f.name ASC
  OFFSET p_offset
  LIMIT  p_limit;
$$;

-- 无诗词过滤时的纯色彩分页（带色系过滤）
CREATE OR REPLACE FUNCTION public.search_colors_no_filter(
  p_color_family text    DEFAULT NULL,
  p_offset       integer DEFAULT 0,
  p_limit        integer DEFAULT 200
)
RETURNS TABLE(
  id           uuid,
  name         text,
  hex_value    text,
  color_family text,
  sort_order   integer,
  total_count  bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  WITH filtered AS (
    SELECT c.id, c.name, c.hex_value, c.color_family, c.sort_order
    FROM colors c
    WHERE (p_color_family IS NULL OR c.color_family = p_color_family)
  ),
  total AS (SELECT COUNT(*) AS cnt FROM filtered)
  SELECT f.id, f.name, f.hex_value, f.color_family, f.sort_order, t.cnt
  FROM filtered f, total t
  ORDER BY f.sort_order ASC NULLS LAST, f.name ASC
  OFFSET p_offset LIMIT p_limit;
$$;
