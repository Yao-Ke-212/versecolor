
-- 根据诗词内容中的季节性关键词，更新 season 字段
-- 优先级：冬 > 秋 > 春 > 夏（梅花冬春两宜，优先归冬）
UPDATE poems SET season =
  CASE
    -- 冬季关键词
    WHEN (full_text ILIKE '%冬%' OR full_text ILIKE '%雪%' OR full_text ILIKE '%冰%'
      OR full_text ILIKE '%寒梅%' OR full_text ILIKE '%腊梅%' OR full_text ILIKE '%霰%'
      OR full_text ILIKE '%冻%' OR full_text ILIKE '%朔风%' OR full_text ILIKE '%北风%'
      OR full_text ILIKE '%岁末%' OR full_text ILIKE '%除夕%' OR full_text ILIKE '%岁寒%')
      AND season = '其他'
    THEN '冬'
    -- 秋季关键词
    WHEN (full_text ILIKE '%秋%' OR full_text ILIKE '%菊%' OR full_text ILIKE '%霜%'
      OR full_text ILIKE '%落叶%' OR full_text ILIKE '%枫%' OR full_text ILIKE '%雁%'
      OR full_text ILIKE '%橘%' OR full_text ILIKE '%蟋蟀%' OR full_text ILIKE '%秋风%'
      OR full_text ILIKE '%秋水%' OR full_text ILIKE '%秋色%' OR full_text ILIKE '%重阳%')
      AND season = '其他'
    THEN '秋'
    -- 春季关键词
    WHEN (full_text ILIKE '%春%' OR full_text ILIKE '%梅花%' OR full_text ILIKE '%桃花%'
      OR full_text ILIKE '%杨柳%' OR full_text ILIKE '%燕%' OR full_text ILIKE '%莺%'
      OR full_text ILIKE '%杏花%' OR full_text ILIKE '%东风%' OR full_text ILIKE '%春风%'
      OR full_text ILIKE '%春色%' OR full_text ILIKE '%春水%' OR full_text ILIKE '%春草%'
      OR full_text ILIKE '%春山%' OR full_text ILIKE '%春夜%' OR full_text ILIKE '%春日%'
      OR full_text ILIKE '%春晓%' OR full_text ILIKE '%花开%' OR full_text ILIKE '%百花%')
      AND season = '其他'
    THEN '春'
    -- 夏季关键词
    WHEN (full_text ILIKE '%夏%' OR full_text ILIKE '%荷%' OR full_text ILIKE '%蝉%'
      OR full_text ILIKE '%暑%' OR full_text ILIKE '%炎%' OR full_text ILIKE '%石榴%'
      OR full_text ILIKE '%梅雨%' OR full_text ILIKE '%蛙%' OR full_text ILIKE '%萤火%')
      AND season = '其他'
    THEN '夏'
    ELSE season
  END;

-- 统计更新结果
SELECT season, COUNT(*) FROM poems GROUP BY season ORDER BY season;
