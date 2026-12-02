GRANT SELECT ON mv_viz_poet_color, mv_viz_emotion_color, mv_viz_imagery_color TO anon, authenticated; CREATE OR REPLACE FUNCTION public.refresh_viz_mvs() RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_viz_poet_color;
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_viz_emotion_color;
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_viz_imagery_color;
END $$; GRANT EXECUTE ON FUNCTION public.refresh_viz_mvs() TO service_role;