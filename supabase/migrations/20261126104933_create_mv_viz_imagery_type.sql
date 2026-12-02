CREATE MATERIALIZED VIEW mv_viz_imagery_type AS
WITH kw(category, word) AS (VALUES
  ('节气','立春'),
  ('节气','雨水'),
  ('节气','惊蛰'),
  ('节气','春分'),
  ('节气','清明'),
  ('节气','谷雨'),
  ('节气','立夏'),
  ('节气','小满'),
  ('节气','芒种'),
  ('节气','夏至'),
  ('节气','小暑'),
  ('节气','大暑'),
  ('节气','立秋'),
  ('节气','处暑'),
  ('节气','白露'),
  ('节气','秋分'),
  ('节气','寒露'),
  ('节气','霜降'),
  ('节气','立冬'),
  ('节气','小雪'),
  ('节气','大雪'),
  ('节气','冬至'),
  ('节气','小寒'),
  ('节气','大寒'),
  ('季节','春'),
  ('季节','夏'),
  ('季节','秋'),
  ('季节','冬'),
  ('天气','风'),
  ('天气','雨'),
  ('天气','雪'),
  ('天气','霜'),
  ('天气','雾'),
  ('天气','露'),
  ('天气','雷'),
  ('品质','梅'),
  ('品质','兰'),
  ('品质','竹'),
  ('品质','菊'),
  ('品质','松'),
  ('天象','月'),
  ('天象','日'),
  ('天象','星'),
  ('天象','霞'),
  ('天象','虹'),
  ('天象','云'),
  ('山水草木','山'),
  ('山水草木','水'),
  ('山水草木','江'),
  ('山水草木','河'),
  ('山水草木','湖'),
  ('山水草木','海'),
  ('山水草木','泉'),
  ('山水草木','溪'),
  ('山水草木','石'),
  ('山水草木','花'),
  ('山水草木','草'),
  ('山水草木','柳'),
  ('山水草木','莲'),
  ('山水草木','荷'),
  ('山水草木','桃'),
  ('山水草木','杏')
),
matched AS (
  SELECT kw.category, kw.word, p.color_id, c.name AS color_name, c.hex_value,
         p.color_sentence, p.poem_title, p.poet, p.dynasty
  FROM poems p
  JOIN colors c ON c.id = p.color_id
  JOIN kw ON position(kw.word IN p.color_sentence) > 0
),
agg AS (
  SELECT category, word, color_id, color_name, hex_value, count(*) AS cnt,
         (array_agg(color_sentence))[1] AS sample_sentence,
         (array_agg(poem_title))[1] AS sample_title,
         (array_agg(poet))[1] AS sample_poet,
         (array_agg(dynasty))[1] AS sample_dynasty
  FROM matched
  GROUP BY category, word, color_id, color_name, hex_value
  HAVING count(*) >= 2
)
SELECT * FROM agg;

GRANT SELECT ON mv_viz_imagery_type TO anon, authenticated;
