-- 重建 poets 视图，修正朝代归属：五代十国诗人（含后唐/南唐/后梁/后周/后晋/后蜀/前蜀/吴越/闽国/南汉等及唐末五代过渡期）正确归类为「五代十国」
CREATE OR REPLACE VIEW poets AS
SELECT
  ta.author_id AS id,
  ta.poet_name AS name,
  CASE
    WHEN ta.dynasty ~ '五代|后唐|后梁|后周|后晋|后蜀|前蜀|吴越|闽国|南汉|南唐|南平|荆南|北汉' THEN '五代十国'
    WHEN ta.dynasty ~ '唐末|晚唐' AND ta.dynasty ~ '五代|宋|前蜀' THEN '五代十国'
    WHEN ta.dynasty ~ '五代' THEN '五代十国'
    WHEN ta.dynasty ~ '唐' THEN '唐'
    WHEN ta.dynasty ~ '宋' THEN '宋'
    WHEN ta.dynasty ~ '隋' THEN '隋'
    WHEN ta.dynasty ~ '明' THEN '明'
    WHEN ta.dynasty ~ '清' THEN '清'
    WHEN ta.dynasty ~ '元' THEN '元'
    WHEN ta.dynasty ~ '汉' THEN '汉'
    WHEN ta.dynasty ~ '魏晋' THEN '魏晋'
    WHEN ta.dynasty ~ '南北朝' THEN '南北朝'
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
  SELECT author_id, count(*) AS poem_count FROM tang_poem GROUP BY author_id
) cnt ON ta.author_id = cnt.author_id;