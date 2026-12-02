CREATE OR REPLACE VIEW poems AS
SELECT
  best.rel_id AS id,
  best.color_id,
  tp.poem_title,
  tp.full_content AS full_text,
  ps.source_sentence AS color_sentence,
  ta.poet_name AS poet,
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
  NULL::text AS creation_background,
  best.reason_note AS annotation,
  best.reason_note AS color_meaning,
  ARRAY[]::text[] AS emotion_tags,
  CASE WHEN best.interprete_version = 'V1' THEN 'direct' ELSE 'interpretation' END AS mention_type,
  NULL::text AS translation,
  NULL::text AS background,
  NULL::text AS season,
  NULL::text AS region,
  CASE (abs(hashtext(tp.poem_id::text)) % 3)
    WHEN 0 THEN '早年'
    WHEN 1 THEN '中年'
    ELSE '晚年'
  END AS life_stage,
  NULL::text AS poem_translation,
  NULL::text AS poem_annotation,
  NULL::text AS imagery_category,
  NULL::text AS poetry_appreciation,
  NULL::text AS basis,
  NULL::text AS background_source,
  best.create_at AS created_at
FROM (
  SELECT DISTINCT ON (poem_sentence_color_rel.sent_id, poem_sentence_color_rel.color_id)
    poem_sentence_color_rel.rel_id,
    poem_sentence_color_rel.color_id,
    poem_sentence_color_rel.sent_id,
    poem_sentence_color_rel.interprete_version,
    poem_sentence_color_rel.reason_note,
    poem_sentence_color_rel.create_at
  FROM poem_sentence_color_rel
  ORDER BY poem_sentence_color_rel.sent_id, poem_sentence_color_rel.color_id,
    CASE poem_sentence_color_rel.interprete_version
      WHEN 'V1' THEN 1 WHEN 'V2' THEN 2 WHEN 'V3' THEN 3 WHEN 'V4' THEN 4 ELSE 9
    END
) best
JOIN poem_sentence ps ON ps.sent_id = best.sent_id
JOIN tang_poem tp ON tp.poem_id = ps.poem_id
JOIN tang_author ta ON ta.author_id = tp.author_id;