-- 清洗规范化 poets 视图中的朝代字段，确保“唐朝”规范归一为“唐”，宋朝归一为“宋”
CREATE OR REPLACE VIEW poets AS
SELECT
  ta.author_id AS id,
  ta.poet_name AS name,
  CASE
    WHEN ta.dynasty LIKE '%唐%' AND ta.dynasty NOT LIKE '%五代%' THEN '唐'
    WHEN ta.dynasty LIKE '%宋%' AND ta.dynasty NOT LIKE '%五代%' THEN '宋'
    WHEN ta.dynasty LIKE '%五代%' THEN '五代'
    WHEN ta.dynasty LIKE '%隋%' THEN '隋'
    WHEN ta.dynasty LIKE '%明%' THEN '明'
    WHEN ta.dynasty LIKE '%清%' THEN '清'
    WHEN ta.dynasty LIKE '%元%' THEN '元'
    WHEN ta.dynasty LIKE '%汉%' THEN '汉'
    WHEN ta.dynasty LIKE '%魏晋%' THEN '魏晋'
    ELSE COALESCE(NULLIF(ta.dynasty, ''), '唐')
  END AS dynasty,
  ta.brief_bio AS bio,
  ta.birth_year::text AS birth_year,
  ta.death_year::text AS death_year,
  NULL::text AS style_summary,
  ta.create_at AS created_at,
  COALESCE(cnt.poem_count, 0) AS poem_count
FROM tang_author ta
LEFT JOIN (
  SELECT author_id, count(*) AS poem_count
  FROM tang_poem
  GROUP BY author_id
) cnt ON ta.author_id = cnt.author_id;