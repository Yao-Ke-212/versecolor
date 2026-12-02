-- 可视化模块全量聚合 RPC：消除前端 .limit(3000) 截断导致的体量偏误
-- 全库 224,630 行诗句聚合，保证结论基于完整数据

-- 1) 诗人 × 色彩 聚合（诗人色彩关联网络 + 朝代流行度共用）
--    返回每位诗人使用每种色彩的次数与代表诗句
CREATE OR REPLACE FUNCTION public.viz_poet_color_stats()
RETURNS TABLE (
  poet text,
  dynasty text,
  color_id bigint,
  color_name text,
  hex_value text,
  cnt bigint,
  sample_sentence text,
  sample_title text
)
LANGUAGE sql STABLE
AS $$
  SELECT p.poet,
         p.dynasty,
         p.color_id,
         c.name  AS color_name,
         c.hex_value,
         count(*)::bigint AS cnt,
         (array_agg(p.color_sentence ORDER BY p.created_at))[1] AS sample_sentence,
         (array_agg(p.poem_title   ORDER BY p.created_at))[1] AS sample_title
  FROM poems p
  JOIN colors c ON c.id = p.color_id
  WHERE p.poet IS NOT NULL
  GROUP BY p.poet, p.dynasty, p.color_id, c.name, c.hex_value
$$;

-- 2) 情感标签 × 色彩 聚合（情感意象气泡图，含代表诗句样本）
CREATE OR REPLACE FUNCTION public.viz_emotion_color_stats()
RETURNS TABLE (
  tag text,
  color_id bigint,
  color_name text,
  hex_value text,
  cnt bigint,
  sample_sentences text[],
  sample_titles text[],
  sample_poets text[],
  sample_dynasties text[]
)
LANGUAGE sql STABLE
AS $$
  SELECT t.tag,
         p.color_id,
         c.name AS color_name,
         c.hex_value,
         count(*)::bigint AS cnt,
         (array_agg(p.color_sentence ORDER BY p.created_at))[1:3] AS sample_sentences,
         (array_agg(p.poem_title    ORDER BY p.created_at))[1:3] AS sample_titles,
         (array_agg(p.poet          ORDER BY p.created_at))[1:3] AS sample_poets,
         (array_agg(p.dynasty       ORDER BY p.created_at))[1:3] AS sample_dynasties
  FROM poems p
  JOIN colors c ON c.id = p.color_id
  CROSS JOIN LATERAL unnest(p.emotion_tags) AS t(tag)
  WHERE p.emotion_tags IS NOT NULL AND t.tag <> '其他'
  GROUP BY t.tag, p.color_id, c.name, c.hex_value
$$;

-- 3) 色彩 × 意象词 关联聚合（色彩意象关联图）
--    意象词列表与前端 extractImageryWord 一致，取每句第一个命中的关键词（顺序敏感）
CREATE OR REPLACE FUNCTION public.viz_imagery_color_links()
RETURNS TABLE (
  color_id bigint,
  color_name text,
  hex_value text,
  imagery_word text,
  cnt bigint,
  sample_sentence text,
  sample_title text,
  sample_poet text,
  sample_dynasty text
)
LANGUAGE sql STABLE
AS $$
  SELECT p.color_id,
         c.name AS color_name,
         c.hex_value,
         k.kw AS imagery_word,
         count(*)::bigint AS cnt,
         (array_agg(p.color_sentence ORDER BY p.created_at))[1] AS sample_sentence,
         (array_agg(p.poem_title    ORDER BY p.created_at))[1] AS sample_title,
         (array_agg(p.poet          ORDER BY p.created_at))[1] AS sample_poet,
         (array_agg(p.dynasty       ORDER BY p.created_at))[1] AS sample_dynasty
  FROM poems p
  JOIN colors c ON c.id = p.color_id
  CROSS JOIN LATERAL (
    SELECT kw FROM unnest(ARRAY[
      '月光','明月','月','江水','江','江流','江面','河水','河','湖水','湖','溪水','溪','泉水','泉',
      '青山','山','远山','群山','白雪','雪','飞雪','霜','流霜','白沙','沙','沙堤',
      '翠柳','柳','垂柳','柳丝','青草','草','芳草','苔','苍苔','苔藓',
      '荷花','荷','莲','荷叶','红叶','枫叶','叶','花','落花','桃花','杏花','梅花',
      '云','白云','浮云','云霞','霞','落霞','晚霞','天空','天','青天','碧空',
      '白发','头发','鬓','黄金','金','甲','铠甲','铁马','马','铜','铜人',
      '楼','楼台','阁','宫','宫殿','墙','宫墙','桥','帆','舟','船'
    ]::text[]) AS kw
    WHERE p.color_sentence IS NOT NULL AND position(kw IN p.color_sentence) > 0
    LIMIT 1
  ) AS k
  GROUP BY p.color_id, c.name, c.hex_value, k.kw
  HAVING count(*) >= 3
$$;

-- 授予匿名角色执行权限（前端 anon key 调用）
GRANT EXECUTE ON FUNCTION public.viz_poet_color_stats() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.viz_emotion_color_stats() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.viz_imagery_color_links() TO anon, authenticated;