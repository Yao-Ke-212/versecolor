-- 创建诗人诗篇数统计与更新 poets 视图
CREATE OR REPLACE VIEW poets AS
SELECT
  ta.author_id AS id,
  ta.poet_name AS name,
  ta.dynasty,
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