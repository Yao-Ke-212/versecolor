CREATE MATERIALIZED VIEW IF NOT EXISTS mv_viz_poet_life AS SELECT
  p.poet,
  p.life_stage,
  jsonb_agg(DISTINCT jsonb_build_object('id', p.color_id, 'name', c.name, 'hex', c.hex_value)) AS colors
FROM poems AS p
JOIN colors AS c ON c.id = p.color_id
WHERE
  p.poet IS NOT NULL
  AND p.life_stage IS NOT NULL
GROUP BY
  p.poet,
  p.life_stage; GRANT SELECT ON mv_viz_poet_life TO anon, authenticated;