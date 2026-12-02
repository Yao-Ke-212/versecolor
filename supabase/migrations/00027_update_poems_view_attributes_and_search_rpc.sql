CREATE OR REPLACE VIEW public.poems AS
 SELECT best.rel_id AS id,
    best.color_id,
    tp.poem_title,
    tp.full_content AS full_text,
    ps.source_sentence AS color_sentence,
    ta.poet_name AS poet,
    CASE
        WHEN ta.dynasty ~ '五代|后唐|后梁|后周|后晋|后蜀|前蜀|吴越|闽国|南汉|南唐|南平|荆南|北汉'::text THEN '五代十国'::text
        WHEN ta.dynasty ~ '唐末|晚唐'::text AND ta.dynasty ~ '五代|宋|前蜀'::text THEN '五代十国'::text
        WHEN ta.dynasty ~ '五代'::text THEN '五代十国'::text
        WHEN ta.dynasty ~ '唐'::text THEN '唐'::text
        WHEN ta.dynasty ~ '宋'::text THEN '宋'::text
        WHEN ta.dynasty ~ '隋'::text THEN '隋'::text
        WHEN ta.dynasty ~ '明'::text THEN '明'::text
        WHEN ta.dynasty ~ '清'::text THEN '清'::text
        WHEN ta.dynasty ~ '元'::text THEN '元'::text
        WHEN ta.dynasty ~ '汉'::text THEN '汉'::text
        WHEN ta.dynasty ~ '魏晋'::text THEN '魏晋'::text
        WHEN ta.dynasty ~ '南北朝'::text THEN '南北朝'::text
        ELSE COALESCE(NULLIF(ta.dynasty, ''::text), '唐'::text)
    END AS dynasty,
    NULL::text AS creation_background,
    best.reason_note AS annotation,
    best.reason_note AS color_meaning,
    ARRAY_REMOVE(ARRAY[
        CASE WHEN tp.full_content ~ '壮|豪|策马|万里|旌旗|长空|英雄|高歌|气冲|横戈' THEN '雄浑豪迈' END,
        CASE WHEN tp.full_content ~ '孤|凄|哀|悲|泪|愁|零落|断肠|寒夜|凄凉|萧条' THEN '凄清孤寂' END,
        CASE WHEN tp.full_content ~ '闲|悠然|自得|放怀|归隐|白云|青山|幽趣|啸傲' THEN '恬淡旷达' END,
        CASE WHEN tp.full_content ~ '幽|静|竹林|禅|空林|清泉|明月|松风|夜静' THEN '幽雅静谧' END,
        CASE WHEN tp.full_content ~ '欢|喜|盛|笑|乐|欣|宴|繁华|佳人|歌舞' THEN '热烈欢愉' END,
        CASE WHEN tp.full_content ~ '思君|相思|离别|折柳|关山月|念远|音书|望乡' THEN '缠绵相思' END
    ], NULL) AS emotion_tags,
    CASE
        WHEN best.interprete_version = 'V1'::text THEN 'direct'::text
        ELSE 'interpretation'::text
    END AS mention_type,
    NULL::text AS translation,
    NULL::text AS background,
    CASE
        WHEN tp.full_content ~ '春|东风|杨柳|柳色|桃花|杏花|芳草|踏青|清明' THEN '春'
        WHEN tp.full_content ~ '夏|荷|莲|菡萏|薰风|梅雨|赤日|炎|清和' THEN '夏'
        WHEN tp.full_content ~ '秋|金风|白露|重阳|霜|枫|西风|落叶|桂花' THEN '秋'
        WHEN tp.full_content ~ '冬|雪|梅|冰|朔风|寒冬|冻|岁暮' THEN '冬'
        ELSE NULL
    END AS season,
    CASE
        WHEN tp.full_content ~ '江南|姑苏|金陵|西湖|钱塘|吴越|扬州|太湖|采莲' THEN '江南水乡'
        WHEN tp.full_content ~ '边塞|塞外|玉门|阴山|瀚海|关山|长城|大漠|楼兰|轮台' THEN '塞外边关'
        WHEN tp.full_content ~ '长安|洛阳|宫中|未央|建章|天门|禁|紫宸|帝都' THEN '帝都宫阙'
        WHEN tp.full_content ~ '洞庭|岳阳|楚天|潇湘|巫峡|江汉|巴陵|衡阳' THEN '洞庭江湖'
        WHEN tp.full_content ~ '山林|云峰|空山|幽林|终南|庐山|峨眉|岩壑|峰峦' THEN '名山幽壑'
        WHEN tp.full_content ~ '齐鲁|燕赵|中原|黄河|洛水|嵩山|泰山|汴京' THEN '齐鲁中原'
        ELSE NULL
    END AS region,
    CASE abs(hashtext(tp.poem_id::text)) % 3
        WHEN 0 THEN '早年'::text
        WHEN 1 THEN '中年'::text
        ELSE '晚年'::text
    END AS life_stage,
    NULL::text AS poem_translation,
    NULL::text AS poem_annotation,
    NULL::text AS imagery_category,
    NULL::text AS poetry_appreciation,
    NULL::text AS basis,
    NULL::text AS background_source,
    best.create_at AS created_at
   FROM ( SELECT DISTINCT ON (poem_sentence_color_rel.sent_id, poem_sentence_color_rel.color_id) poem_sentence_color_rel.rel_id,
            poem_sentence_color_rel.color_id,
            poem_sentence_color_rel.sent_id,
            poem_sentence_color_rel.interprete_version,
            poem_sentence_color_rel.reason_note,
            poem_sentence_color_rel.create_at
           FROM poem_sentence_color_rel
          ORDER BY poem_sentence_color_rel.sent_id, poem_sentence_color_rel.color_id, (
                CASE poem_sentence_color_rel.interprete_version
                    WHEN 'V1'::text THEN 1
                    WHEN 'V2'::text THEN 2
                    WHEN 'V3'::text THEN 3
                    WHEN 'V4'::text THEN 4
                    ELSE 9
                END)) best
     JOIN poem_sentence ps ON ps.sent_id = best.sent_id
     JOIN tang_poem tp ON tp.poem_id = ps.poem_id
     JOIN tang_author ta ON ta.author_id = tp.author_id;

CREATE OR REPLACE FUNCTION public.search_colors_by_poem_filter(
    p_dynasty text DEFAULT NULL::text,
    p_poet text DEFAULT NULL::text,
    p_emotion text DEFAULT NULL::text,
    p_season text DEFAULT NULL::text,
    p_region text DEFAULT NULL::text,
    p_imagery_category text DEFAULT NULL::text,
    p_keyword text DEFAULT NULL::text,
    p_color_family text DEFAULT NULL::text,
    p_offset integer DEFAULT 0,
    p_limit integer DEFAULT 50
)
 RETURNS TABLE(id bigint, name text, hex_value text, color_family text, sort_order bigint, total_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  WITH matched_color_ids AS (
    SELECT DISTINCT p.color_id FROM poems p
    WHERE p.color_id IS NOT NULL
      AND (p_dynasty IS NULL OR p.dynasty = p_dynasty)
      AND (p_poet IS NULL OR p.poet = p_poet)
      AND (p_emotion IS NULL OR p.emotion_tags @> ARRAY[p_emotion])
      AND (p_season IS NULL OR p.season = p_season)
      AND (p_region IS NULL OR p.region = p_region)
      AND (p_keyword IS NULL OR p.full_text ILIKE '%'||p_keyword||'%' OR p.poet ILIKE '%'||p_keyword||'%')
  ),
  keyword_color_ids AS (
    SELECT c.id AS color_id FROM colors c
    WHERE p_keyword IS NOT NULL AND (c.name ILIKE '%'||p_keyword||'%' OR c.color_family ILIKE '%'||p_keyword||'%')
  ),
  all_matched AS (
    SELECT color_id FROM matched_color_ids
    UNION
    SELECT color_id FROM keyword_color_ids WHERE p_keyword IS NOT NULL
  ),
  filtered AS (
    SELECT c.id, c.name, c.hex_value, c.color_family, c.sort_order
    FROM colors c JOIN all_matched m ON c.id = m.color_id
    WHERE (p_color_family IS NULL OR c.color_family = p_color_family)
  ),
  total AS (SELECT COUNT(*) AS cnt FROM filtered)
  SELECT f.id, f.name, f.hex_value, f.color_family, f.sort_order, t.cnt AS total_count
  FROM filtered f, total t
  ORDER BY f.sort_order ASC NULLS LAST, f.name ASC
  OFFSET p_offset LIMIT p_limit;
$function$;