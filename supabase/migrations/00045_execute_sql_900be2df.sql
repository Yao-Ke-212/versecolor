CREATE MATERIALIZED VIEW IF NOT EXISTS mv_viz_dynasty_color AS SELECT
  p.dynasty,
  p.color_id,
  c.name AS color_name,
  c.hex_value,
  CAST(count(*) AS bigint) AS cnt
FROM poems AS p
JOIN colors AS c ON c.id = p.color_id
WHERE
  p.dynasty IS NOT NULL
GROUP BY
  p.dynasty,
  p.color_id,
  c.name,
  c.hex_value; GRANT SELECT ON mv_viz_dynasty_color TO anon, authenticated;