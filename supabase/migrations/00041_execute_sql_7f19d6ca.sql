CREATE MATERIALIZED VIEW IF NOT EXISTS mv_viz_imagery_color AS SELECT
  p.color_id,
  c.name AS color_name,
  c.hex_value,
  k.kw AS imagery_word,
  CAST(count(*) AS bigint) AS cnt,
  (array_agg(p.color_sentence ORDER BY p.created_at))[1] AS sample_sentence,
  (array_agg(p.poem_title ORDER BY p.created_at))[1] AS sample_title,
  (array_agg(p.poet ORDER BY p.created_at))[1] AS sample_poet,
  (array_agg(p.dynasty ORDER BY p.created_at))[1] AS sample_dynasty
FROM poems AS p
JOIN colors AS c ON c.id = p.color_id
CROSS JOIN LATERAL ( SELECT kw
FROM unnest(CAST(ARRAY['月光', '明月', '月', '江水', '江', '江流', '江面', '河水', '河', '湖水', '湖', '溪水', '溪', '泉水', '泉', '青山', '山', '远山', '群山', '白雪', '雪', '飞雪', '霜', '流霜', '白沙', '沙', '沙堤', '翠柳', '柳', '垂柳', '柳丝', '青草', '草', '芳草', '苔', '苍苔', '苔藓', '荷花', '荷', '莲', '荷叶', '红叶', '枫叶', '叶', '花', '落花', '桃花', '杏花', '梅花', '云', '白云', '浮云', '云霞', '霞', '落霞', '晚霞', '天空', '天', '青天', '碧空', '白发', '头发', '鬓', '黄金', '金', '甲', '铠甲', '铁马', '马', '铜', '铜人', '楼', '楼台', '阁', '宫', '宫殿', '墙', '宫墙', '桥', '帆', '舟', '船'] AS text[])) AS kw
WHERE
  p.color_sentence IS NOT NULL
  AND POSITION(kw IN p.color_sentence) > 0
LIMIT 1 ) AS k
GROUP BY
  p.color_id,
  c.name,
  c.hex_value,
  k.kw
HAVING
  count(*) >= 3;