CREATE OR REPLACE FUNCTION public.viz_color_summary() RETURNS TABLE (
  color_id bigint,
  color_name text,
  hex_value text,
  poet_cnt bigint,
  total_cnt bigint,
  sample_sentence text,
  sample_poet text,
  sample_dynasty text
) LANGUAGE sql STABLE AS $$
  SELECT m.color_id,
         m.color_name,
         m.hex_value,
         count(DISTINCT m.poet) AS poet_cnt,
         sum(m.cnt) AS total_cnt,
         (array_agg(m.sample_sentence ORDER BY m.cnt DESC))[1] AS sample_sentence,
         (array_agg(m.poet            ORDER BY m.cnt DESC))[1] AS sample_poet,
         (array_agg(m.dynasty         ORDER BY m.cnt DESC))[1] AS sample_dynasty
  FROM mv_viz_poet_color m
  GROUP BY m.color_id, m.color_name, m.hex_value
$$; GRANT EXECUTE ON FUNCTION public.viz_color_summary() TO anon, authenticated;