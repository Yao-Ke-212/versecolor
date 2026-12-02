
-- RPC：通过诗词多维筛选返回 DISTINCT color_id 列表
-- 使用 POST 传参，避免 URL 长度限制
CREATE OR REPLACE FUNCTION search_color_ids_by_poem_filter(
  p_dynasty        text    DEFAULT NULL,
  p_poet           text    DEFAULT NULL,
  p_emotion        text    DEFAULT NULL,
  p_season         text    DEFAULT NULL,
  p_region         text    DEFAULT NULL,
  p_imagery_category text  DEFAULT NULL,
  p_keyword        text    DEFAULT NULL
)
RETURNS TABLE(color_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT DISTINCT p.color_id
  FROM poems p
  WHERE p.color_id IS NOT NULL
    AND (p_dynasty           IS NULL OR p.dynasty           = p_dynasty)
    AND (p_poet              IS NULL OR p.poet              = p_poet)
    AND (p_emotion           IS NULL OR p.emotion_tags      @> ARRAY[p_emotion])
    AND (p_season            IS NULL OR p.season            = p_season)
    AND (p_region            IS NULL OR p.region            = p_region)
    AND (p_imagery_category  IS NULL OR p.imagery_category  = p_imagery_category)
    AND (p_keyword           IS NULL
         OR p.full_text  ILIKE '%' || p_keyword || '%'
         OR p.poet       ILIKE '%' || p_keyword || '%')
$$;

GRANT EXECUTE ON FUNCTION search_color_ids_by_poem_filter TO anon, authenticated;
