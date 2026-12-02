CREATE MATERIALIZED VIEW IF NOT EXISTS mv_viz_emotion_color AS SELECT
  t.tag,
  p.color_id,
  c.name AS color_name,
  c.hex_value,
  CAST(count(*) AS bigint) AS cnt,
  (array_agg(p.color_sentence ORDER BY p.created_at))[1] AS sample_sentence,
  (array_agg(p.poem_title ORDER BY p.created_at))[1] AS sample_title,
  (array_agg(p.poet ORDER BY p.created_at))[1] AS sample_poet,
  (array_agg(p.dynasty ORDER BY p.created_at))[1] AS sample_dynasty
FROM poems AS p
JOIN colors AS c ON c.id = p.color_id
CROSS JOIN LATERAL unnest(p.emotion_tags) AS t(tag)
WHERE
  p.emotion_tags IS NOT NULL
  AND t.tag <> '其他'
GROUP BY
  t.tag,
  p.color_id,
  c.name,
  c.hex_value;