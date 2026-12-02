-- 优化：单 jsonb array_agg 聚合样本，规避匿名 record 类型注册问题
CREATE OR REPLACE FUNCTION public.viz_emotion_color_stats()
RETURNS TABLE (
  tag text,
  color_id bigint,
  color_name text,
  hex_value text,
  cnt bigint,
  sample_sentence text,
  sample_title text,
  sample_poet text,
  sample_dynasty text
)
LANGUAGE sql STABLE
AS $$
  SELECT g.tag,
         g.color_id,
         g.color_name,
         g.hex_value,
         g.cnt,
         (g.sample)->>'s' AS sample_sentence,
         (g.sample)->>'t' AS sample_title,
         (g.sample)->>'p' AS sample_poet,
         (g.sample)->>'d' AS sample_dynasty
  FROM (
    SELECT t.tag,
           p.color_id,
           c.name  AS color_name,
           c.hex_value,
           count(*)::bigint AS cnt,
           (array_agg(jsonb_build_object('s', p.color_sentence, 't', p.poem_title, 'p', p.poet, 'd', p.dynasty) ORDER BY p.created_at))[1] AS sample
    FROM poems p
    JOIN colors c ON c.id = p.color_id
    CROSS JOIN LATERAL unnest(p.emotion_tags) AS t(tag)
    WHERE p.emotion_tags IS NOT NULL AND t.tag <> '其他'
    GROUP BY t.tag, p.color_id, c.name, c.hex_value
  ) g
$$;

GRANT EXECUTE ON FUNCTION public.viz_emotion_color_stats() TO anon, authenticated;