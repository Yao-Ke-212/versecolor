EXPLAIN (ANALYZE) SELECT count(*)
FROM poems AS p
CROSS JOIN LATERAL unnest(p.emotion_tags) AS t(tag)
WHERE
  p.emotion_tags IS NOT NULL
  AND t.tag <> '其他';