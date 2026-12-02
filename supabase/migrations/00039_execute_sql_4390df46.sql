CREATE MATERIALIZED VIEW IF NOT EXISTS mv_viz_poet_color AS SELECT
  p.poet,
  p.dynasty,
  p.color_id,
  c.name AS color_name,
  c.hex_value,
  CAST(count(*) AS bigint) AS cnt,
  (array_agg(p.color_sentence ORDER BY p.created_at))[1] AS sample_sentence,
  (array_agg(p.poem_title ORDER BY p.created_at))[1] AS sample_title
FROM poems AS p
JOIN colors AS c ON c.id = p.color_id
WHERE
  p.poet IS NOT NULL
GROUP BY
  p.poet,
  p.dynasty,
  p.color_id,
  c.name,
  c.hex_value;