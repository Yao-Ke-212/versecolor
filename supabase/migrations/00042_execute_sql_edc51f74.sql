ALTER TABLE mv_viz_poet_color 
  ENABLE ROW LEVEL SECURITY; ALTER TABLE mv_viz_emotion_color 
  ENABLE ROW LEVEL SECURITY; ALTER TABLE mv_viz_imagery_color 
  ENABLE ROW LEVEL SECURITY; CREATE POLICY "anon read mv_viz_poet_color"
  ON mv_viz_poet_color
  AS PERMISSIVE
  FOR SELECT
  TO anon, authenticated
  USING (
    true
  ); CREATE POLICY "anon read mv_viz_emotion_color"
  ON mv_viz_emotion_color
  AS PERMISSIVE
  FOR SELECT
  TO anon, authenticated
  USING (
    true
  ); CREATE POLICY "anon read mv_viz_imagery_color"
  ON mv_viz_imagery_color
  AS PERMISSIVE
  FOR SELECT
  TO anon, authenticated
  USING (
    true
  ); GRANT SELECT ON mv_viz_poet_color, mv_viz_emotion_color, mv_viz_imagery_color TO anon, authenticated;