CREATE OR REPLACE FUNCTION public.viz_poet_network(
  p_dynasty text DEFAULT NULL,
  p_limit int DEFAULT 25,
  p_poet text DEFAULT NULL
) RETURNS TABLE (
  poet text,
  dynasty text,
  color_cnt bigint,
  total_mentions bigint,
  colors jsonb
) LANGUAGE sql STABLE AS $$
  WITH poet_agg AS (
    SELECT m.poet,
           max(m.dynasty) AS dynasty,
           count(DISTINCT m.color_id) AS color_cnt,
           sum(m.cnt) AS total_mentions,
           jsonb_agg(jsonb_build_object('id', m.color_id, 'name', m.color_name, 'hex', m.hex_value, 'cnt', m.cnt, 's', m.sample_sentence) ORDER BY m.cnt DESC) AS all_colors
    FROM mv_viz_poet_color m
    WHERE (p_dynasty IS NULL OR m.dynasty = p_dynasty)
      AND (p_poet IS NULL OR m.poet ILIKE '%' || p_poet || '%')
    GROUP BY m.poet
  )
  SELECT a.poet,
         a.dynasty,
         a.color_cnt,
         a.total_mentions,
         CASE WHEN jsonb_array_length(a.all_colors) > 18
              THEN (SELECT jsonb_agg(x) FROM (SELECT x FROM jsonb_array_elements(a.all_colors) x LIMIT 18) s)
              ELSE a.all_colors END AS colors
  FROM poet_agg a
  ORDER BY a.color_cnt DESC, a.total_mentions DESC
  LIMIT p_limit
$$; GRANT EXECUTE ON FUNCTION public.viz_poet_network(text, int, text) TO anon, authenticated;