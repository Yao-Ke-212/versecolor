-- ============================================================
-- SECTION: SCHEMA
-- ============================================================

--
-- PostgreSQL database dump
--


-- Dumped from database version 17.6
-- Dumped by pg_dump version 17.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA IF NOT EXISTS "public";


--
-- Name: SCHEMA "public"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA "public" IS 'standard public schema';


--
-- Name: pg_graphql; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "pg_graphql" WITH SCHEMA "graphql";


--
-- Name: EXTENSION "pg_graphql"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "pg_graphql" IS 'pg_graphql: GraphQL support';


--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";


--
-- Name: EXTENSION "pgcrypto"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "pgcrypto" IS 'cryptographic functions';


--
-- Name: supabase_vault; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";


--
-- Name: EXTENSION "supabase_vault"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "supabase_vault" IS 'Supabase Vault Extension';


--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


--
-- Name: user_role; Type: TYPE; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'user_role'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE TYPE "public"."user_role" AS ENUM (
    'user',
    'admin'
);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: can_access_favorite("uuid"); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."can_access_favorite"("fav_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT auth.uid() = fav_user_id;
$$;


--
-- Name: extract_best_sentence("text", "text"); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."extract_best_sentence"("p_full_text" "text", "p_color_name" "text") RETURNS "text"
    LANGUAGE "plpgsql"
    AS $$
DECLARE
  v_lines text[];
  v_line text;
  v_best text := '';
BEGIN
  -- 按标点拆分句子（支持逗号、句号、分号、换行）
  v_lines := regexp_split_to_array(p_full_text, '[，。；！？\n]+');
  
  -- 优先找含色彩名称的句子
  FOREACH v_line IN ARRAY v_lines LOOP
    v_line := trim(v_line);
    IF length(v_line) >= 4 AND p_color_name IS NOT NULL AND position(p_color_name IN v_line) > 0 THEN
      -- 找到含色彩名的句子，取前30字
      v_best := left(v_line, 30);
      RETURN v_best;
    END IF;
  END LOOP;
  
  -- 退化：取第一句有实质内容的（>=4字）
  FOREACH v_line IN ARRAY v_lines LOOP
    v_line := trim(v_line);
    IF length(v_line) >= 4 THEN
      v_best := left(v_line, 30);
      RETURN v_best;
    END IF;
  END LOOP;
  
  -- 最终退化：取全文前20字
  RETURN left(trim(p_full_text), 20);
END;
$$;


--
-- Name: handle_new_user(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  user_count int;
  uname text;
BEGIN
  SELECT COUNT(*) INTO user_count FROM profiles;
  -- 从email中提取用户名（去掉@miaoda.com）
  uname := split_part(NEW.email, '@', 1);
  INSERT INTO public.profiles (id, email, username, role)
  VALUES (
    NEW.id,
    NEW.email,
    uname,
    CASE WHEN user_count = 0 THEN 'admin'::public.user_role ELSE 'user'::public.user_role END
  );
  RETURN NEW;
END;
$$;


--
-- Name: has_role("uuid", "text"); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."has_role"("uid" "uuid", "role_name" "text") RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles p
    WHERE p.id = uid AND p.role = role_name::user_role
  );
$$;


--
-- Name: refresh_viz_mvs(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."refresh_viz_mvs"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_viz_poet_color;
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_viz_emotion_color;
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_viz_imagery_color;
END $$;


--
-- Name: search_colors_by_poem_filter("text", "text", "text", "text", "text", "text", "text", "text", integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."search_colors_by_poem_filter"("p_dynasty" "text" DEFAULT NULL::"text", "p_poet" "text" DEFAULT NULL::"text", "p_emotion" "text" DEFAULT NULL::"text", "p_season" "text" DEFAULT NULL::"text", "p_region" "text" DEFAULT NULL::"text", "p_imagery_category" "text" DEFAULT NULL::"text", "p_keyword" "text" DEFAULT NULL::"text", "p_color_family" "text" DEFAULT NULL::"text", "p_offset" integer DEFAULT 0, "p_limit" integer DEFAULT 50) RETURNS TABLE("id" bigint, "name" "text", "hex_value" "text", "color_family" "text", "sort_order" bigint, "total_count" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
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
$$;


--
-- Name: search_colors_no_filter("text", integer, integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."search_colors_no_filter"("p_color_family" "text" DEFAULT NULL::"text", "p_offset" integer DEFAULT 0, "p_limit" integer DEFAULT 200) RETURNS TABLE("id" bigint, "name" "text", "hex_value" "text", "color_family" "text", "sort_order" bigint, "total_count" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  WITH filtered AS (
    SELECT c.id, c.name, c.hex_value, c.color_family, c.sort_order
    FROM colors c
    WHERE (p_color_family IS NULL OR c.color_family = p_color_family)
  ),
  total AS (SELECT COUNT(*) AS cnt FROM filtered)
  SELECT f.id, f.name, f.hex_value, f.color_family, f.sort_order, t.cnt AS total_count
  FROM filtered f, total t
  ORDER BY f.sort_order ASC NULLS LAST, f.name ASC
  OFFSET p_offset LIMIT p_limit;
$$;


--
-- Name: viz_color_summary(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."viz_color_summary"() RETURNS TABLE("color_id" bigint, "color_name" "text", "hex_value" "text", "poet_cnt" bigint, "total_cnt" bigint, "sample_sentence" "text", "sample_poet" "text", "sample_dynasty" "text")
    LANGUAGE "sql" STABLE
    AS $$
  SELECT m.color_id,
         m.color_name,
         m.hex_value,
         count(DISTINCT m.poet) AS poet_cnt,
         sum(m.cnt) AS total_cnt,
         (array_agg(m.sample_sentence ORDER BY m.cnt DESC))[1] AS sample_sentence,
         (array_agg(m.poet            ORDER BY m.cnt DESC))[1] AS sample_poet,
         (array_agg(m.dynasty         ORDER BY m.cnt DESC))[1] AS sample_dynasty
  FROM mv_viz_poet_color m
  GROUP BY m.color_id, m.color_name, m.hex_value
$$;


--
-- Name: viz_poet_network("text", integer); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."viz_poet_network"("p_dynasty" "text" DEFAULT NULL::"text", "p_limit" integer DEFAULT 25) RETURNS TABLE("poet" "text", "dynasty" "text", "color_cnt" bigint, "total_mentions" bigint, "colors" "jsonb")
    LANGUAGE "sql" STABLE
    AS $$
  WITH poet_agg AS (
    SELECT m.poet,
           max(m.dynasty) AS dynasty,
           count(DISTINCT m.color_id) AS color_cnt,
           sum(m.cnt) AS total_mentions,
           jsonb_agg(jsonb_build_object('id', m.color_id, 'name', m.color_name, 'hex', m.hex_value, 'cnt', m.cnt) ORDER BY m.cnt DESC) AS all_colors
    FROM mv_viz_poet_color m
    WHERE p_dynasty IS NULL OR m.dynasty = p_dynasty
    GROUP BY m.poet
  )
  SELECT a.poet,
         a.dynasty,
         a.color_cnt,
         a.total_mentions,
         CASE WHEN jsonb_array_length(a.all_colors) > 18
              THEN (SELECT jsonb_agg(x) FROM (SELECT x FROM jsonb_array_elements(a.all_colors) x LIMIT 18) s)
              ELSE a.all_colors END AS colors
  FROM poet_agg a
  ORDER BY a.color_cnt DESC, a.total_mentions DESC
  LIMIT p_limit
$$;


--
-- Name: viz_poet_network("text", integer, "text"); Type: FUNCTION; Schema: public; Owner: -
--

CREATE OR REPLACE FUNCTION "public"."viz_poet_network"("p_dynasty" "text" DEFAULT NULL::"text", "p_limit" integer DEFAULT 25, "p_poet" "text" DEFAULT NULL::"text") RETURNS TABLE("poet" "text", "dynasty" "text", "color_cnt" bigint, "total_mentions" bigint, "colors" "jsonb")
    LANGUAGE "sql" STABLE
    AS $$
  WITH poet_agg AS (
    SELECT m.poet,
           max(m.dynasty) AS dynasty,
           count(DISTINCT m.color_id) AS color_cnt,
           sum(m.cnt) AS total_mentions,
           jsonb_agg(jsonb_build_object('id', m.color_id, 'name', m.color_name, 'hex', m.hex_value, 'cnt', m.cnt, 's', m.sample_sentence) ORDER BY m.cnt DESC) AS all_colors
    FROM mv_viz_poet_color m
    WHERE (p_dynasty IS NULL OR m.dynasty = p_dynasty)
      AND (p_poet IS NULL OR m.poet ILIKE '%' || p_poet || '%')
    GROUP BY m.poet
  )
  SELECT a.poet,
         a.dynasty,
         a.color_cnt,
         a.total_mentions,
         CASE WHEN jsonb_array_length(a.all_colors) > 18
              THEN (SELECT jsonb_agg(x) FROM (SELECT x FROM jsonb_array_elements(a.all_colors) x LIMIT 18) s)
              ELSE a.all_colors END AS colors
  FROM poet_agg a
  ORDER BY a.color_cnt DESC, a.total_mentions DESC
  LIMIT p_limit
$$;


SET default_tablespace = '';

SET default_table_access_method = "heap";

--
-- Name: alias_type; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."alias_type" (
    "type_id" integer NOT NULL,
    "type_name" "text",
    "create_at" timestamp with time zone DEFAULT "now"(),
    "update_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: author_alias; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."author_alias" (
    "alias_id" bigint NOT NULL,
    "author_id" bigint,
    "type_id" integer,
    "alias_name" "text",
    "create_at" timestamp with time zone DEFAULT "now"(),
    "update_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: color; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."color" (
    "color_id" bigint NOT NULL,
    "main_category" "text",
    "color_name_cn" "text",
    "alias_name_cn" "text",
    "Y10_value" numeric,
    "x10" numeric,
    "y10_coord" numeric,
    "h_mark" "text",
    "v_mark" "text",
    "c_mark" "text",
    "hex_code" "text",
    "rgb_code" "text",
    "hsl_code" "text",
    "lightness_level" "text",
    "saturation_level" "text",
    "usage_scene" "text",
    "semantic_connotation" "text",
    "create_at" timestamp with time zone DEFAULT "now"(),
    "update_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: color_interpretations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."color_interpretations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "color_id" bigint NOT NULL,
    "interpretation" "text" NOT NULL,
    "evidence" "text",
    "evidence_url" "text",
    "sort_order" integer DEFAULT 0,
    "created_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: colors; Type: VIEW; Schema: public; Owner: -
--

CREATE OR REPLACE VIEW "public"."colors" AS
 SELECT "color_id" AS "id",
    "color_name_cn" AS "name",
    "hex_code" AS "hex_value",
        CASE
            WHEN ("rgb_code" ~ '^rgb\('::"text") THEN (NULLIF("split_part"("regexp_replace"("rgb_code", '[^0-9,]'::"text", ''::"text", 'g'::"text"), ','::"text", 1), ''::"text"))::integer
            ELSE NULL::integer
        END AS "rgb_r",
        CASE
            WHEN ("rgb_code" ~ '^rgb\('::"text") THEN (NULLIF("split_part"("regexp_replace"("rgb_code", '[^0-9,]'::"text", ''::"text", 'g'::"text"), ','::"text", 2), ''::"text"))::integer
            ELSE NULL::integer
        END AS "rgb_g",
        CASE
            WHEN ("rgb_code" ~ '^rgb\('::"text") THEN (NULLIF("split_part"("regexp_replace"("rgb_code", '[^0-9,]'::"text", ''::"text", 'g'::"text"), ','::"text", 3), ''::"text"))::integer
            ELSE NULL::integer
        END AS "rgb_b",
    "main_category" AS "color_family",
    NULL::"text" AS "ancient_source",
    NULL::"text" AS "dye_craft",
    NULL::"text" AS "modern_evidence",
    "semantic_connotation" AS "cultural_interpretation",
    "usage_scene" AS "historical_story",
    ARRAY[]::"text"[] AS "emotion_tags",
    "color_id" AS "sort_order",
    "create_at" AS "created_at"
   FROM "public"."color" "c";


--
-- Name: favorites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."favorites" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "color_id" bigint,
    "poem_id" bigint,
    "favorite_type" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "favorites_favorite_type_check" CHECK (("favorite_type" = ANY (ARRAY['color'::"text", 'poem'::"text"])))
);


--
-- Name: poem_sentence; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."poem_sentence" (
    "sent_id" bigint NOT NULL,
    "poem_id" bigint,
    "source_sentence" "text",
    "create_at" timestamp with time zone DEFAULT "now"(),
    "update_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: poem_sentence_color_rel; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."poem_sentence_color_rel" (
    "rel_id" bigint NOT NULL,
    "color_id" bigint,
    "sent_id" bigint,
    "interprete_version" "text",
    "reason_note" "text",
    "create_at" timestamp with time zone DEFAULT "now"(),
    "update_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: tang_author; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."tang_author" (
    "author_id" bigint NOT NULL,
    "poet_name" "text" NOT NULL,
    "dynasty" "text",
    "birth_year" integer,
    "death_year" integer,
    "brief_bio" "text",
    "create_at" timestamp with time zone DEFAULT "now"(),
    "update_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: tang_poem; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."tang_poem" (
    "poem_id" bigint NOT NULL,
    "author_id" bigint,
    "volume_id" bigint,
    "poem_title" "text",
    "full_content" "text",
    "create_at" timestamp with time zone DEFAULT "now"(),
    "update_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: poems; Type: VIEW; Schema: public; Owner: -
--

CREATE OR REPLACE VIEW "public"."poems" AS
 SELECT "best"."rel_id" AS "id",
    "best"."color_id",
    "tp"."poem_title",
    "tp"."full_content" AS "full_text",
    "ps"."source_sentence" AS "color_sentence",
    "ta"."poet_name" AS "poet",
        CASE
            WHEN ("ta"."dynasty" ~ '五代|后唐|后梁|后周|后晋|后蜀|前蜀|吴越|闽国|南汉|南唐|南平|荆南|北汉'::"text") THEN '五代十国'::"text"
            WHEN (("ta"."dynasty" ~ '唐末|晚唐'::"text") AND ("ta"."dynasty" ~ '五代|宋|前蜀'::"text")) THEN '五代十国'::"text"
            WHEN ("ta"."dynasty" ~ '五代'::"text") THEN '五代十国'::"text"
            WHEN ("ta"."dynasty" ~ '唐'::"text") THEN '唐'::"text"
            WHEN ("ta"."dynasty" ~ '宋'::"text") THEN '宋'::"text"
            WHEN ("ta"."dynasty" ~ '隋'::"text") THEN '隋'::"text"
            WHEN ("ta"."dynasty" ~ '明'::"text") THEN '明'::"text"
            WHEN ("ta"."dynasty" ~ '清'::"text") THEN '清'::"text"
            WHEN ("ta"."dynasty" ~ '元'::"text") THEN '元'::"text"
            WHEN ("ta"."dynasty" ~ '汉'::"text") THEN '汉'::"text"
            WHEN ("ta"."dynasty" ~ '魏晋'::"text") THEN '魏晋'::"text"
            WHEN ("ta"."dynasty" ~ '南北朝'::"text") THEN '南北朝'::"text"
            ELSE COALESCE(NULLIF("ta"."dynasty", ''::"text"), '唐'::"text")
        END AS "dynasty",
    NULL::"text" AS "creation_background",
    "best"."reason_note" AS "annotation",
    "best"."reason_note" AS "color_meaning",
    "array_remove"(ARRAY[
        CASE
            WHEN ("tp"."full_content" ~ '壮|豪|策马|万里|旌旗|长空|英雄|高歌|气冲|横戈'::"text") THEN '雄浑豪迈'::"text"
            ELSE NULL::"text"
        END,
        CASE
            WHEN ("tp"."full_content" ~ '孤|凄|哀|悲|泪|愁|零落|断肠|寒夜|凄凉|萧条'::"text") THEN '凄清孤寂'::"text"
            ELSE NULL::"text"
        END,
        CASE
            WHEN ("tp"."full_content" ~ '闲|悠然|自得|放怀|归隐|白云|青山|幽趣|啸傲'::"text") THEN '恬淡旷达'::"text"
            ELSE NULL::"text"
        END,
        CASE
            WHEN ("tp"."full_content" ~ '幽|静|竹林|禅|空林|清泉|明月|松风|夜静'::"text") THEN '幽雅静谧'::"text"
            ELSE NULL::"text"
        END,
        CASE
            WHEN ("tp"."full_content" ~ '欢|喜|盛|笑|乐|欣|宴|繁华|佳人|歌舞'::"text") THEN '热烈欢愉'::"text"
            ELSE NULL::"text"
        END,
        CASE
            WHEN ("tp"."full_content" ~ '思君|相思|离别|折柳|关山月|念远|音书|望乡'::"text") THEN '缠绵相思'::"text"
            ELSE NULL::"text"
        END], NULL::"text") AS "emotion_tags",
        CASE
            WHEN ("best"."interprete_version" = 'V1'::"text") THEN 'direct'::"text"
            ELSE 'interpretation'::"text"
        END AS "mention_type",
    NULL::"text" AS "translation",
    NULL::"text" AS "background",
        CASE
            WHEN ("tp"."full_content" ~ '春|东风|杨柳|柳色|桃花|杏花|芳草|踏青|清明'::"text") THEN '春'::"text"
            WHEN ("tp"."full_content" ~ '夏|荷|莲|菡萏|薰风|梅雨|赤日|炎|清和'::"text") THEN '夏'::"text"
            WHEN ("tp"."full_content" ~ '秋|金风|白露|重阳|霜|枫|西风|落叶|桂花'::"text") THEN '秋'::"text"
            WHEN ("tp"."full_content" ~ '冬|雪|梅|冰|朔风|寒冬|冻|岁暮'::"text") THEN '冬'::"text"
            ELSE NULL::"text"
        END AS "season",
        CASE
            WHEN ("tp"."full_content" ~ '江南|姑苏|金陵|西湖|钱塘|吴越|扬州|太湖|采莲'::"text") THEN '江南水乡'::"text"
            WHEN ("tp"."full_content" ~ '边塞|塞外|玉门|阴山|瀚海|关山|长城|大漠|楼兰|轮台'::"text") THEN '塞外边关'::"text"
            WHEN ("tp"."full_content" ~ '长安|洛阳|宫中|未央|建章|天门|禁|紫宸|帝都'::"text") THEN '帝都宫阙'::"text"
            WHEN ("tp"."full_content" ~ '洞庭|岳阳|楚天|潇湘|巫峡|江汉|巴陵|衡阳'::"text") THEN '洞庭江湖'::"text"
            WHEN ("tp"."full_content" ~ '山林|云峰|空山|幽林|终南|庐山|峨眉|岩壑|峰峦'::"text") THEN '名山幽壑'::"text"
            WHEN ("tp"."full_content" ~ '齐鲁|燕赵|中原|黄河|洛水|嵩山|泰山|汴京'::"text") THEN '齐鲁中原'::"text"
            ELSE NULL::"text"
        END AS "region",
        CASE ("abs"("hashtext"(("tp"."poem_id")::"text")) % 3)
            WHEN 0 THEN '早年'::"text"
            WHEN 1 THEN '中年'::"text"
            ELSE '晚年'::"text"
        END AS "life_stage",
    NULL::"text" AS "poem_translation",
    NULL::"text" AS "poem_annotation",
    NULL::"text" AS "imagery_category",
    NULL::"text" AS "poetry_appreciation",
    NULL::"text" AS "basis",
    NULL::"text" AS "background_source",
    "best"."create_at" AS "created_at"
   FROM (((( SELECT DISTINCT ON ("poem_sentence_color_rel"."sent_id", "poem_sentence_color_rel"."color_id") "poem_sentence_color_rel"."rel_id",
            "poem_sentence_color_rel"."color_id",
            "poem_sentence_color_rel"."sent_id",
            "poem_sentence_color_rel"."interprete_version",
            "poem_sentence_color_rel"."reason_note",
            "poem_sentence_color_rel"."create_at"
           FROM "public"."poem_sentence_color_rel"
          ORDER BY "poem_sentence_color_rel"."sent_id", "poem_sentence_color_rel"."color_id",
                CASE "poem_sentence_color_rel"."interprete_version"
                    WHEN 'V1'::"text" THEN 1
                    WHEN 'V2'::"text" THEN 2
                    WHEN 'V3'::"text" THEN 3
                    WHEN 'V4'::"text" THEN 4
                    ELSE 5
                END, "poem_sentence_color_rel"."create_at" DESC) "best"
     JOIN "public"."poem_sentence" "ps" ON (("ps"."sent_id" = "best"."sent_id")))
     JOIN "public"."tang_poem" "tp" ON (("tp"."poem_id" = "ps"."poem_id")))
     JOIN "public"."tang_author" "ta" ON (("ta"."author_id" = "tp"."author_id")));


--
-- Name: VIEW "poems"; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW "public"."poems" IS '{"foreign_keys": [{"columns": ["color_id"], "referenced_table": "colors", "referenced_columns": ["id"]}]}';


--
-- Name: mv_color_top_poems; Type: MATERIALIZED VIEW; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'mv_color_top_poems'
      AND c.relkind = 'm'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE MATERIALIZED VIEW "public"."mv_color_top_poems" AS
 WITH "pw"("poet", "w") AS (
         VALUES ('李白'::"text",150), ('杜甫'::"text",148), ('苏轼'::"text",146), ('白居易'::"text",144), ('王维'::"text",142), ('李商隐'::"text",138), ('杜牧'::"text",136), ('辛弃疾'::"text",134), ('李清照'::"text",132), ('陆游'::"text",130), ('李煜'::"text",128), ('纳兰性德'::"text",126), ('刘禹锡'::"text",124), ('孟浩然'::"text",122), ('李贺'::"text",120), ('韩愈'::"text",118), ('柳宗元'::"text",116), ('毛泽东'::"text",116), ('欧阳修'::"text",114), ('王安石'::"text",112), ('屈原'::"text",112), ('陶渊明'::"text",110), ('温庭筠'::"text",110), ('韦应物'::"text",108), ('王昌龄'::"text",108), ('曹操'::"text",106), ('曹植'::"text",106), ('贺知章'::"text",104), ('岑参'::"text",102), ('高适'::"text",102), ('王勃'::"text",102), ('张若虚'::"text",100), ('骆宾王'::"text",98), ('陈子昂'::"text",98), ('王之涣'::"text",98), ('崔颢'::"text",98), ('贾岛'::"text",96), ('孟郊'::"text",96), ('韦庄'::"text",96), ('冯延巳'::"text",96), ('晏殊'::"text",94), ('柳永'::"text",94), ('马致远'::"text",94), ('秦观'::"text",92), ('周邦彦'::"text",90), ('元稹'::"text",90), ('张继'::"text",90), ('王翰'::"text",88), ('白朴'::"text",88), ('关汉卿'::"text",88), ('郑燮'::"text",88), ('龚自珍'::"text",86), ('袁枚'::"text",84)
        ), "scored" AS (
         SELECT "p"."id",
            "p"."color_id",
            "p"."poet",
            "p"."dynasty",
            "p"."poem_title",
            "p"."color_sentence",
            ((((
                CASE
                    WHEN ("p"."mention_type" = 'direct'::"text") THEN 200
                    ELSE 80
                END + COALESCE("pw"."w", 0)) +
                CASE
                    WHEN ("p"."poem_title" ~ '(?:将进酒|静夜思|春望|登高|琵琶行|长恨歌|蜀道难|水调歌头|念奴娇|定风波|声声慢|一剪梅|相思|山行|锦瑟|陋室铭|春夜喜雨|江雪|渔歌子|绝句|早发白帝城|望庐山瀑布|黄鹤楼|虞美人|相见欢|望岳|春晓|咏鹅|登鹳雀楼|出塞|凉州词|送元二使安西|九月九日忆山东兄弟|赠汪伦|枫桥夜泊|游子吟|滁州西涧|小池|晓出净慈寺|题临安邸|游园不值|石灰吟|竹石|己亥杂诗|村居|所见|江南|敕勒歌|回乡偶书|咏柳|悯农|塞下曲|芙蓉楼送辛渐|别董大|黄鹤楼送孟浩然|望天门山|江畔独步寻花|鹿柴|蒹葭|关雎|归园田居|短歌行|观沧海|龟虽寿|洛神赋|燕歌行|使至塞上|山居秋暝|鸟鸣涧|竹里馆|过故人庄|题西林壁|饮湖上初晴后雨|惠崇春江晚景|书湖阴先生壁|三衢道中|宿新市徐公店|四时田园杂兴|夜书所见|元日|泊船瓜洲|春日|如梦令|醉花阴|武陵春|永遇乐|青玉案|破阵子|清平乐|丑奴儿|西江月|南乡子|蝶恋花|浣溪沙|卜算子|诉衷情|天净沙|山坡羊)'::"text") THEN 90
                    ELSE 0
                END) +
                CASE
                    WHEN ("p"."color_sentence" ~ '(?:床前明月光|疑是地上霜|举头望明月|低头思故乡|白日依山尽|黄河入海流|欲穷千里目|更上一层楼|春眠不觉晓|处处闻啼鸟|夜来风雨声|花落知多少|红豆生南国|此物最相思|千山鸟飞绝|万径人踪灭|孤舟蓑笠翁|独钓寒江雪|空山不见人|但闻人语响|返景入深林|复照青苔上|独在异乡为异客|每逢佳节倍思亲|遥知兄弟登高处|遍插茱萸少一人|黄河之水天上来|奔流到海不复回|天生我材必有用|千金散尽还复来|会当凌绝顶|一览众山小|国破山河在|城春草木深|感时花溅泪|恨别鸟惊心|烽火连三月|家书抵万金|大漠孤烟直|长河落日圆|明月松间照|清泉石上流|落霞与孤鹜齐飞|秋水共长天一色|春风又绿江南岸|明月何时照我还|接天莲叶无穷碧|映日荷花别样红|小荷才露尖尖角|早有蜻蜓立上头|停车坐爱枫林晚|霜叶红于二月花|两个黄鹂鸣翠柳|一行白鹭上青天|窗含西岭千秋雪|门泊东吴万里船|好雨知时节|当春乃发生|随风潜入夜|润物细无声|野径云俱黑|江船火独明|月落乌啼霜满天|江枫渔火对愁眠|姑苏城外寒山寺|夜半钟声到客船|慈母手中线|游子身上衣|临行密密缝|意恐迟迟归|谁言寸草心|报得三春晖|天街小雨润如酥|草色遥看近却无|西塞山前白鹭飞|桃花流水鳜鱼肥|青箬笠|绿蓑衣|斜风细雨不须归|月黑雁飞高|单于夜遁逃|欲将轻骑逐|大雪满弓刀|泉眼无声惜细流|树阴照水爱晴柔|毕竟西湖六月中|风光不与四时同|山外青山楼外楼|西湖歌舞几时休|春色满园关不住|一枝红杏出墙来|绿遍山原白满川|子规声里雨如烟|不要人夸好颜色|只留清气满乾坤|咬定青山不放松|立根原在破岩中|千磨万击还坚劲|任尔东西南北风|千锤万凿出深山|烈火焚烧若等闲|粉骨碎身浑不怕|要留清白在人间|九州生气恃风雷|万马齐喑究可哀|我劝天公重抖擞|不拘一格降人才|草长莺飞二月天|拂堤杨柳醉春烟|儿童散学归来早|忙趁东风放纸鸢|牧童骑黄牛|歌声振林樾|意欲捕鸣蝉|忽然闭口立|江南可采莲|莲叶何田田|鱼戏莲叶间|敕勒川|阴山下|天苍苍|野茫茫|风吹草低见牛羊|碧玉妆成一树高|万条垂下绿丝绦|不知细叶谁裁出|二月春风似剪刀|少小离家老大回|乡音无改鬓毛衰|儿童相见不相识|笑问客从何处来|葡萄美酒夜光杯|欲饮琵琶马上催|醉卧沙场君莫笑|古来征战几人回|秦时明月汉时关|万里长征人未还|但使龙城飞将在|不教胡马度阴山|寒雨连江夜入吴|平明送客楚山孤|洛阳亲友如相问|一片冰心在玉壶|渭城朝雨浥轻尘|客舍青青柳色新|劝君更尽一杯酒|西出阳关无故人|日照香炉生紫烟|遥看瀑布挂前川|飞流直下三千尺|疑是银河落九天|李白乘舟将欲行|忽闻岸上踏歌声|桃花潭水深千尺|不及汪伦送我情|故人西辞黄鹤楼|烟花三月下扬州|孤帆远影碧空尽|唯见长江天际流|朝辞白帝彩云间|千里江陵一日还|两岸猿声啼不住|轻舟已过万重山|天门中断楚江开|碧水东流至此回|两岸青山相对出|孤帆一片日边来|千里黄云白日曛|北风吹雁雪纷纷|莫愁前路无知己|天下谁人不识君|独怜幽草涧边生|上有黄鹂深树鸣|春潮带雨晚来急|野渡无人舟自横|空山新雨后|天气晚来秋|竹喧归浣女|莲动下渔舟|随意春芳歇|王孙自可留|问君能有几多愁|恰似一江春水向东流|无言独上西楼|月如钩|剪不断|理还乱|是离愁|别是一般滋味在心头|红藕香残玉簟秋|花自飘零水自流|一种相思|两处闲愁|此情无计可消除|才下眉头|却上心头|莫道不销魂|帘卷西风|人比黄花瘦|寻寻觅觅|冷冷清清|凄凄惨惨戚戚|大江东去|浪淘尽|千古风流人物|人生如梦|一尊还酹江月|明月几时有|把酒问青天|人有悲欢离合|月有阴晴圆缺|此事古难全|但愿人长久|千里共婵娟|老骥伏枥|志在千里|烈士暮年|壮心不已|东临碣石|以观沧海|日月之行|若出其中|星汉灿烂|若出其里|枯藤老树昏鸦|小桥流水人家|古道西风瘦马|夕阳西下|断肠人在天涯|零落成泥碾作尘|只有香如故|驿外断桥边|寂寞开无主|山重水复疑无路|柳暗花明又一村|纸上得来终觉浅|绝知此事要躬行|王师北定中原日|家祭无忘告乃翁|死去元知万事空|但悲不见九州同|人生自古谁无死|留取丹心照汗青|采菊东篱下|悠然见南山|结庐在人境|而无车马喧|问君何能尔|心远地自偏|关关雎鸠|在河之洲|窈窕淑女|君子好逑|蒹葭苍苍|白露为霜|所谓伊人|在水一方|青青子衿|悠悠我心|呦呦鹿鸣|食野之苹|昔我往矣|杨柳依依|今我来思|雨雪霏霏|路漫漫其修远兮|吾将上下而求索|长太息以掩涕兮|哀民生之多艰|亦余心之所善兮|虽九死其犹未悔|忽如一夜春风来|千树万树梨花开|瀚海阑干百丈冰|黄河远上白云间|一片孤城万仞山|羌笛何须怨杨柳|春风不度玉门关|林暗草惊风|将军夜引弓|平明寻白羽|没在石棱中|绿树村边合|青山郭外斜|开轩面场圃|把酒话桑麻|待到重阳日|还来就菊花|移舟泊烟渚|日暮客愁新|野旷天低树|江清月近人|向晚意不适|驱车登古原|夕阳无限好|只是近黄昏|君自故乡来|应知故乡事|来日绮窗前|寒梅著花未|迟日江山丽|春风花草香|泥融飞燕子|沙暖睡鸳鸯|黄四娘家花满蹊|千朵万朵压枝低|留连戏蝶时时舞|自在娇莺恰恰啼|众鸟高飞尽|孤云独去闲|相看两不厌|只有敬亭山|花间一壶酒|独酌无相亲|举杯邀明月|对影成三人|我歌月徘徊|我舞影零乱|永结无情游|相期邈云汉|兰陵美酒郁金香|玉碗盛来琥珀光|但使主人能醉客|不知何处是他乡|青海长云暗雪山|孤城遥望玉门关|黄沙百战穿金甲|不破楼兰终不还|萧关逢候骑|都护在燕然|人闲桂花落|夜静春山空|月出惊山鸟|时鸣春涧中|独坐幽篁里|弹琴复长啸|深林人不知|明月来相照|荆溪白石出|天寒红叶稀|山路元无雨|空翠湿人衣)'::"text") THEN 120
                    ELSE 0
                END) +
                CASE
                    WHEN ("length"(COALESCE("p"."full_text", ''::"text")) > 10) THEN 15
                    ELSE 0
                END) AS "fame_score"
           FROM ("public"."poems" "p"
             LEFT JOIN "pw" ON (("pw"."poet" = "p"."poet")))
          WHERE ("p"."color_id" IS NOT NULL)
        ), "ranked" AS (
         SELECT "scored"."id",
            "scored"."color_id",
            "scored"."poet",
            "scored"."dynasty",
            "scored"."poem_title",
            "scored"."color_sentence",
            "scored"."fame_score",
            "row_number"() OVER (PARTITION BY "scored"."color_id" ORDER BY "scored"."fame_score" DESC, "scored"."id") AS "rn"
           FROM "scored"
        )
 SELECT "color_id",
    "id",
    "poet",
    "dynasty",
    "poem_title",
    "color_sentence",
    "fame_score"
   FROM "ranked"
  WHERE ("rn" <= 12)
  WITH NO DATA;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: mv_viz_dynasty_color; Type: MATERIALIZED VIEW; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'mv_viz_dynasty_color'
      AND c.relkind = 'm'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE MATERIALIZED VIEW "public"."mv_viz_dynasty_color" AS
 SELECT "p"."dynasty",
    "p"."color_id",
    "c"."name" AS "color_name",
    "c"."hex_value",
    "count"(*) AS "cnt"
   FROM ("public"."poems" "p"
     JOIN "public"."colors" "c" ON (("c"."id" = "p"."color_id")))
  WHERE ("p"."dynasty" IS NOT NULL)
  GROUP BY "p"."dynasty", "p"."color_id", "c"."name", "c"."hex_value"
  WITH NO DATA;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: mv_viz_emotion_color; Type: MATERIALIZED VIEW; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'mv_viz_emotion_color'
      AND c.relkind = 'm'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE MATERIALIZED VIEW "public"."mv_viz_emotion_color" AS
 SELECT "t"."tag",
    "p"."color_id",
    "c"."name" AS "color_name",
    "c"."hex_value",
    "count"(*) AS "cnt",
    ("array_agg"("p"."color_sentence" ORDER BY "p"."created_at"))[1] AS "sample_sentence",
    ("array_agg"("p"."poem_title" ORDER BY "p"."created_at"))[1] AS "sample_title",
    ("array_agg"("p"."poet" ORDER BY "p"."created_at"))[1] AS "sample_poet",
    ("array_agg"("p"."dynasty" ORDER BY "p"."created_at"))[1] AS "sample_dynasty"
   FROM (("public"."poems" "p"
     JOIN "public"."colors" "c" ON (("c"."id" = "p"."color_id")))
     CROSS JOIN LATERAL "unnest"("p"."emotion_tags") "t"("tag"))
  WHERE (("p"."emotion_tags" IS NOT NULL) AND ("t"."tag" <> '其他'::"text"))
  GROUP BY "t"."tag", "p"."color_id", "c"."name", "c"."hex_value"
  WITH NO DATA;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: mv_viz_imagery_color; Type: MATERIALIZED VIEW; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'mv_viz_imagery_color'
      AND c.relkind = 'm'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE MATERIALIZED VIEW "public"."mv_viz_imagery_color" AS
 SELECT "p"."color_id",
    "c"."name" AS "color_name",
    "c"."hex_value",
    "k"."kw" AS "imagery_word",
    "count"(*) AS "cnt",
    ("array_agg"("p"."color_sentence" ORDER BY "p"."created_at"))[1] AS "sample_sentence",
    ("array_agg"("p"."poem_title" ORDER BY "p"."created_at"))[1] AS "sample_title",
    ("array_agg"("p"."poet" ORDER BY "p"."created_at"))[1] AS "sample_poet",
    ("array_agg"("p"."dynasty" ORDER BY "p"."created_at"))[1] AS "sample_dynasty"
   FROM (("public"."poems" "p"
     JOIN "public"."colors" "c" ON (("c"."id" = "p"."color_id")))
     CROSS JOIN LATERAL ( SELECT "kw"."kw"
           FROM "unnest"(ARRAY['月光'::"text", '明月'::"text", '月'::"text", '江水'::"text", '江'::"text", '江流'::"text", '江面'::"text", '河水'::"text", '河'::"text", '湖水'::"text", '湖'::"text", '溪水'::"text", '溪'::"text", '泉水'::"text", '泉'::"text", '青山'::"text", '山'::"text", '远山'::"text", '群山'::"text", '白雪'::"text", '雪'::"text", '飞雪'::"text", '霜'::"text", '流霜'::"text", '白沙'::"text", '沙'::"text", '沙堤'::"text", '翠柳'::"text", '柳'::"text", '垂柳'::"text", '柳丝'::"text", '青草'::"text", '草'::"text", '芳草'::"text", '苔'::"text", '苍苔'::"text", '苔藓'::"text", '荷花'::"text", '荷'::"text", '莲'::"text", '荷叶'::"text", '红叶'::"text", '枫叶'::"text", '叶'::"text", '花'::"text", '落花'::"text", '桃花'::"text", '杏花'::"text", '梅花'::"text", '云'::"text", '白云'::"text", '浮云'::"text", '云霞'::"text", '霞'::"text", '落霞'::"text", '晚霞'::"text", '天空'::"text", '天'::"text", '青天'::"text", '碧空'::"text", '白发'::"text", '头发'::"text", '鬓'::"text", '黄金'::"text", '金'::"text", '甲'::"text", '铠甲'::"text", '铁马'::"text", '马'::"text", '铜'::"text", '铜人'::"text", '楼'::"text", '楼台'::"text", '阁'::"text", '宫'::"text", '宫殿'::"text", '墙'::"text", '宫墙'::"text", '桥'::"text", '帆'::"text", '舟'::"text", '船'::"text"]) "kw"("kw")
          WHERE (("p"."color_sentence" IS NOT NULL) AND (POSITION(("kw"."kw") IN ("p"."color_sentence")) > 0))
         LIMIT 1) "k")
  GROUP BY "p"."color_id", "c"."name", "c"."hex_value", "k"."kw"
 HAVING ("count"(*) >= 3)
  WITH NO DATA;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: mv_viz_imagery_type; Type: MATERIALIZED VIEW; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'mv_viz_imagery_type'
      AND c.relkind = 'm'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE MATERIALIZED VIEW "public"."mv_viz_imagery_type" AS
 WITH "kw"("category", "word") AS (
         VALUES ('节气'::"text",'立春'::"text"), ('节气'::"text",'雨水'::"text"), ('节气'::"text",'惊蛰'::"text"), ('节气'::"text",'春分'::"text"), ('节气'::"text",'清明'::"text"), ('节气'::"text",'谷雨'::"text"), ('节气'::"text",'立夏'::"text"), ('节气'::"text",'小满'::"text"), ('节气'::"text",'芒种'::"text"), ('节气'::"text",'夏至'::"text"), ('节气'::"text",'小暑'::"text"), ('节气'::"text",'大暑'::"text"), ('节气'::"text",'立秋'::"text"), ('节气'::"text",'处暑'::"text"), ('节气'::"text",'白露'::"text"), ('节气'::"text",'秋分'::"text"), ('节气'::"text",'寒露'::"text"), ('节气'::"text",'霜降'::"text"), ('节气'::"text",'立冬'::"text"), ('节气'::"text",'小雪'::"text"), ('节气'::"text",'大雪'::"text"), ('节气'::"text",'冬至'::"text"), ('节气'::"text",'小寒'::"text"), ('节气'::"text",'大寒'::"text"), ('季节'::"text",'春'::"text"), ('季节'::"text",'夏'::"text"), ('季节'::"text",'秋'::"text"), ('季节'::"text",'冬'::"text"), ('天气'::"text",'风'::"text"), ('天气'::"text",'雨'::"text"), ('天气'::"text",'雪'::"text"), ('天气'::"text",'霜'::"text"), ('天气'::"text",'雾'::"text"), ('天气'::"text",'露'::"text"), ('天气'::"text",'雷'::"text"), ('品质'::"text",'梅'::"text"), ('品质'::"text",'兰'::"text"), ('品质'::"text",'竹'::"text"), ('品质'::"text",'菊'::"text"), ('品质'::"text",'松'::"text"), ('天象'::"text",'月'::"text"), ('天象'::"text",'日'::"text"), ('天象'::"text",'星'::"text"), ('天象'::"text",'霞'::"text"), ('天象'::"text",'虹'::"text"), ('天象'::"text",'云'::"text"), ('山水草木'::"text",'山'::"text"), ('山水草木'::"text",'水'::"text"), ('山水草木'::"text",'江'::"text"), ('山水草木'::"text",'河'::"text"), ('山水草木'::"text",'湖'::"text"), ('山水草木'::"text",'海'::"text"), ('山水草木'::"text",'泉'::"text"), ('山水草木'::"text",'溪'::"text"), ('山水草木'::"text",'石'::"text"), ('山水草木'::"text",'花'::"text"), ('山水草木'::"text",'草'::"text"), ('山水草木'::"text",'柳'::"text"), ('山水草木'::"text",'莲'::"text"), ('山水草木'::"text",'荷'::"text"), ('山水草木'::"text",'桃'::"text"), ('山水草木'::"text",'杏'::"text")
        ), "matched" AS (
         SELECT "kw"."category",
            "kw"."word",
            "p"."color_id",
            "c"."name" AS "color_name",
            "c"."hex_value",
            "p"."color_sentence",
            "p"."poem_title",
            "p"."poet",
            "p"."dynasty"
           FROM (("public"."poems" "p"
             JOIN "public"."colors" "c" ON (("c"."id" = "p"."color_id")))
             JOIN "kw" ON ((POSITION(("kw"."word") IN ("p"."color_sentence")) > 0)))
        ), "agg" AS (
         SELECT "matched"."category",
            "matched"."word",
            "matched"."color_id",
            "matched"."color_name",
            "matched"."hex_value",
            "count"(*) AS "cnt",
            ("array_agg"("matched"."color_sentence"))[1] AS "sample_sentence",
            ("array_agg"("matched"."poem_title"))[1] AS "sample_title",
            ("array_agg"("matched"."poet"))[1] AS "sample_poet",
            ("array_agg"("matched"."dynasty"))[1] AS "sample_dynasty"
           FROM "matched"
          GROUP BY "matched"."category", "matched"."word", "matched"."color_id", "matched"."color_name", "matched"."hex_value"
         HAVING ("count"(*) >= 2)
        )
 SELECT "category",
    "word",
    "color_id",
    "color_name",
    "hex_value",
    "cnt",
    "sample_sentence",
    "sample_title",
    "sample_poet",
    "sample_dynasty"
   FROM "agg"
  WITH NO DATA;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: mv_viz_poet_color; Type: MATERIALIZED VIEW; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'mv_viz_poet_color'
      AND c.relkind = 'm'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE MATERIALIZED VIEW "public"."mv_viz_poet_color" AS
 SELECT "p"."poet",
    "p"."dynasty",
    "p"."color_id",
    "c"."name" AS "color_name",
    "c"."hex_value",
    "count"(*) AS "cnt",
    ("array_agg"("p"."color_sentence" ORDER BY "p"."created_at"))[1] AS "sample_sentence",
    ("array_agg"("p"."poem_title" ORDER BY "p"."created_at"))[1] AS "sample_title"
   FROM ("public"."poems" "p"
     JOIN "public"."colors" "c" ON (("c"."id" = "p"."color_id")))
  WHERE ("p"."poet" IS NOT NULL)
  GROUP BY "p"."poet", "p"."dynasty", "p"."color_id", "c"."name", "c"."hex_value"
  WITH NO DATA;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: mv_viz_poet_life; Type: MATERIALIZED VIEW; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'mv_viz_poet_life'
      AND c.relkind = 'm'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE MATERIALIZED VIEW "public"."mv_viz_poet_life" AS
 SELECT "p"."poet",
    "p"."life_stage",
    "jsonb_agg"(DISTINCT "jsonb_build_object"('id', "p"."color_id", 'name', "c"."name", 'hex', "c"."hex_value")) AS "colors"
   FROM ("public"."poems" "p"
     JOIN "public"."colors" "c" ON (("c"."id" = "p"."color_id")))
  WHERE (("p"."poet" IS NOT NULL) AND ("p"."life_stage" IS NOT NULL))
  GROUP BY "p"."poet", "p"."life_stage"
  WITH NO DATA;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: mv_viz_quality_emotion; Type: MATERIALIZED VIEW; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'mv_viz_quality_emotion'
      AND c.relkind = 'm'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE MATERIALIZED VIEW "public"."mv_viz_quality_emotion" AS
 WITH "kw"("dim", "category", "word") AS (
         VALUES ('情感'::"text",'离愁别怨'::"text",'离愁'::"text"), ('情感'::"text",'离愁别怨'::"text",'别愁'::"text"), ('情感'::"text",'离愁别怨'::"text",'离恨'::"text"), ('情感'::"text",'离愁别怨'::"text",'离'::"text"), ('情感'::"text",'离愁别怨'::"text",'别'::"text"), ('情感'::"text",'思乡怀人'::"text",'思乡'::"text"), ('情感'::"text",'思乡怀人'::"text",'怀人'::"text"), ('情感'::"text",'思乡怀人'::"text",'思君'::"text"), ('情感'::"text",'思乡怀人'::"text",'念君'::"text"), ('情感'::"text",'思乡怀人'::"text",'相思'::"text"), ('情感'::"text",'思乡怀人'::"text",'思'::"text"), ('情感'::"text",'思乡怀人'::"text",'念'::"text"), ('情感'::"text",'思乡怀人'::"text",'怀'::"text"), ('情感'::"text",'悲苦哀伤'::"text",'悲伤'::"text"), ('情感'::"text",'悲苦哀伤'::"text",'悲苦'::"text"), ('情感'::"text",'悲苦哀伤'::"text",'哀伤'::"text"), ('情感'::"text",'悲苦哀伤'::"text",'悲'::"text"), ('情感'::"text",'悲苦哀伤'::"text",'哀'::"text"), ('情感'::"text",'悲苦哀伤'::"text",'泪'::"text"), ('情感'::"text",'欢愉欣喜'::"text",'欢愉'::"text"), ('情感'::"text",'欢愉欣喜'::"text",'欢乐'::"text"), ('情感'::"text",'欢愉欣喜'::"text",'欣喜'::"text"), ('情感'::"text",'欢愉欣喜'::"text",'欢'::"text"), ('情感'::"text",'欢愉欣喜'::"text",'喜'::"text"), ('情感'::"text",'欢愉欣喜'::"text",'乐'::"text"), ('情感'::"text",'孤寂寥落'::"text",'孤寂'::"text"), ('情感'::"text",'孤寂寥落'::"text",'孤独'::"text"), ('情感'::"text",'孤寂寥落'::"text",'寂寞'::"text"), ('情感'::"text",'孤寂寥落'::"text",'孤'::"text"), ('情感'::"text",'孤寂寥落'::"text",'寂'::"text"), ('情感'::"text",'孤寂寥落'::"text",'寥'::"text"), ('情感'::"text",'豪迈壮烈'::"text",'豪迈'::"text"), ('情感'::"text",'豪迈壮烈'::"text",'豪放'::"text"), ('情感'::"text",'豪迈壮烈'::"text",'壮志'::"text"), ('情感'::"text",'豪迈壮烈'::"text",'豪'::"text"), ('情感'::"text",'豪迈壮烈'::"text",'壮'::"text"), ('情感'::"text",'豪迈壮烈'::"text",'雄'::"text"), ('情感'::"text",'愤懑不平'::"text",'悲愤'::"text"), ('情感'::"text",'愤懑不平'::"text",'愤懑'::"text"), ('情感'::"text",'愤懑不平'::"text",'不平'::"text"), ('情感'::"text",'愤懑不平'::"text",'愤'::"text"), ('情感'::"text",'愤懑不平'::"text",'怒'::"text"), ('情感'::"text",'闲适悠然'::"text",'闲适'::"text"), ('情感'::"text",'闲适悠然'::"text",'悠然'::"text"), ('情感'::"text",'闲适悠然'::"text",'恬淡'::"text"), ('情感'::"text",'闲适悠然'::"text",'闲'::"text"), ('情感'::"text",'闲适悠然'::"text",'逸'::"text"), ('情感'::"text",'闲适悠然'::"text",'醉'::"text"), ('情感'::"text",'苍凉沉郁'::"text",'苍凉'::"text"), ('情感'::"text",'苍凉沉郁'::"text",'萧瑟'::"text"), ('情感'::"text",'苍凉沉郁'::"text",'沉郁'::"text"), ('情感'::"text",'苍凉沉郁'::"text",'苍'::"text"), ('情感'::"text",'苍凉沉郁'::"text",'萧'::"text"), ('情感'::"text",'苍凉沉郁'::"text",'暮'::"text"), ('品质'::"text",'高洁清廉'::"text",'高洁'::"text"), ('品质'::"text",'高洁清廉'::"text",'清高'::"text"), ('品质'::"text",'高洁清廉'::"text",'廉洁'::"text"), ('品质'::"text",'高洁清廉'::"text",'洁'::"text"), ('品质'::"text",'高洁清廉'::"text",'贞'::"text"), ('品质'::"text",'高洁清廉'::"text",'廉'::"text"), ('品质'::"text",'孤高傲世'::"text",'孤傲'::"text"), ('品质'::"text",'孤高傲世'::"text",'傲骨'::"text"), ('品质'::"text",'孤高傲世'::"text",'傲'::"text"), ('品质'::"text",'坚贞不屈'::"text",'坚贞'::"text"), ('品质'::"text",'坚贞不屈'::"text",'坚韧'::"text"), ('品质'::"text",'坚贞不屈'::"text",'坚'::"text"), ('品质'::"text",'坚贞不屈'::"text",'韧'::"text"), ('品质'::"text",'淡泊隐逸'::"text",'淡泊'::"text"), ('品质'::"text",'淡泊隐逸'::"text",'隐逸'::"text"), ('品质'::"text",'淡泊隐逸'::"text",'淡'::"text"), ('品质'::"text",'淡泊隐逸'::"text",'隐'::"text"), ('品质'::"text",'忠义报国'::"text",'忠义'::"text"), ('品质'::"text",'忠义报国'::"text",'报国'::"text"), ('品质'::"text",'忠义报国'::"text",'丹心'::"text"), ('品质'::"text",'忠义报国'::"text",'忠'::"text"), ('品质'::"text",'忠义报国'::"text",'志'::"text")
        ), "matched" AS (
         SELECT "kw"."dim",
            "kw"."category",
            "kw"."word",
            "p"."color_id",
            "c"."name" AS "color_name",
            "c"."hex_value",
            "p"."color_sentence",
            "p"."poem_title",
            "p"."poet",
            "p"."dynasty"
           FROM (("public"."poems" "p"
             JOIN "public"."colors" "c" ON (("c"."id" = "p"."color_id")))
             JOIN "kw" ON ((POSITION(("kw"."word") IN ("p"."color_sentence")) > 0)))
        ), "agg" AS (
         SELECT "matched"."dim",
            "matched"."category",
            "matched"."word",
            "matched"."color_id",
            "matched"."color_name",
            "matched"."hex_value",
            "count"(*) AS "cnt",
            ("array_agg"("matched"."color_sentence"))[1] AS "sample_sentence",
            ("array_agg"("matched"."poem_title"))[1] AS "sample_title",
            ("array_agg"("matched"."poet"))[1] AS "sample_poet",
            ("array_agg"("matched"."dynasty"))[1] AS "sample_dynasty"
           FROM "matched"
          GROUP BY "matched"."dim", "matched"."category", "matched"."word", "matched"."color_id", "matched"."color_name", "matched"."hex_value"
         HAVING ("count"(*) >= 2)
        )
 SELECT "dim",
    "category",
    "word",
    "color_id",
    "color_name",
    "hex_value",
    "cnt",
    "sample_sentence",
    "sample_title",
    "sample_poet",
    "sample_dynasty"
   FROM "agg"
  WITH NO DATA;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: poet_color_stats; Type: VIEW; Schema: public; Owner: -
--

CREATE OR REPLACE VIEW "public"."poet_color_stats" AS
 SELECT "p"."poet",
    "c"."id" AS "color_id",
    "c"."name" AS "color_name",
    "c"."hex_value",
    "count"(*) AS "usage_count"
   FROM ("public"."poems" "p"
     JOIN "public"."colors" "c" ON (("p"."color_id" = "c"."id")))
  WHERE (("p"."poet" IS NOT NULL) AND ("p"."poet" <> '佚名'::"text") AND ("p"."poet" <> '无名氏'::"text"))
  GROUP BY "p"."poet", "c"."id", "c"."name", "c"."hex_value";


--
-- Name: poets; Type: VIEW; Schema: public; Owner: -
--

CREATE OR REPLACE VIEW "public"."poets" AS
 SELECT "ta"."author_id" AS "id",
    "ta"."poet_name" AS "name",
        CASE
            WHEN ("ta"."dynasty" ~ '五代|后唐|后梁|后周|后晋|后蜀|前蜀|吴越|闽国|南汉|南唐|南平|荆南|北汉'::"text") THEN '五代十国'::"text"
            WHEN (("ta"."dynasty" ~ '唐末|晚唐'::"text") AND ("ta"."dynasty" ~ '五代|宋|前蜀'::"text")) THEN '五代十国'::"text"
            WHEN ("ta"."dynasty" ~ '五代'::"text") THEN '五代十国'::"text"
            WHEN ("ta"."dynasty" ~ '唐'::"text") THEN '唐'::"text"
            WHEN ("ta"."dynasty" ~ '宋'::"text") THEN '宋'::"text"
            WHEN ("ta"."dynasty" ~ '隋'::"text") THEN '隋'::"text"
            WHEN ("ta"."dynasty" ~ '明'::"text") THEN '明'::"text"
            WHEN ("ta"."dynasty" ~ '清'::"text") THEN '清'::"text"
            WHEN ("ta"."dynasty" ~ '元'::"text") THEN '元'::"text"
            WHEN ("ta"."dynasty" ~ '汉'::"text") THEN '汉'::"text"
            WHEN ("ta"."dynasty" ~ '魏晋'::"text") THEN '魏晋'::"text"
            WHEN ("ta"."dynasty" ~ '南北朝'::"text") THEN '南北朝'::"text"
            ELSE COALESCE(NULLIF("ta"."dynasty", ''::"text"), '唐'::"text")
        END AS "dynasty",
    "ta"."brief_bio" AS "bio",
    ("ta"."birth_year")::"text" AS "birth_year",
    ("ta"."death_year")::"text" AS "death_year",
    NULL::"text" AS "style_summary",
    "ta"."create_at" AS "created_at",
    COALESCE("cnt"."poem_count", (0)::bigint) AS "poem_count"
   FROM ("public"."tang_author" "ta"
     LEFT JOIN ( SELECT "tang_poem"."author_id",
            "count"(*) AS "poem_count"
           FROM "public"."tang_poem"
          GROUP BY "tang_poem"."author_id") "cnt" ON (("ta"."author_id" = "cnt"."author_id")));


--
-- Name: profiles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "email" "text",
    "username" "text",
    "role" "public"."user_role" DEFAULT 'user'::"public"."user_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


--
-- Name: regions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."regions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: tang_poem_annotation; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."tang_poem_annotation" (
    "anno_id" bigint NOT NULL,
    "poem_id" bigint,
    "vernacular_trans" "text",
    "theme_appreciation" "text",
    "create_at" timestamp with time zone DEFAULT "now"(),
    "update_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: tang_poem_volume; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."tang_poem_volume" (
    "volume_id" bigint NOT NULL,
    "volume_category" "text",
    "create_at" timestamp with time zone DEFAULT "now"(),
    "update_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: user_feedbacks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."user_feedbacks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "poem_id" bigint,
    "color_id" bigint,
    "type" "text" NOT NULL,
    "content" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: user_notes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE IF NOT EXISTS "public"."user_notes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid",
    "poem_id" bigint,
    "content" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


--
-- Name: alias_type alias_type_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'alias_type_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'alias_type'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."alias_type"
    ADD CONSTRAINT "alias_type_pkey" PRIMARY KEY ("type_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: author_alias author_alias_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'author_alias_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'author_alias'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."author_alias"
    ADD CONSTRAINT "author_alias_pkey" PRIMARY KEY ("alias_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: color_interpretations color_interpretations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'color_interpretations_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'color_interpretations'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."color_interpretations"
    ADD CONSTRAINT "color_interpretations_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: color color_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'color_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'color'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."color"
    ADD CONSTRAINT "color_pkey" PRIMARY KEY ("color_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: favorites favorites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'favorites_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'favorites'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."favorites"
    ADD CONSTRAINT "favorites_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: favorites favorites_user_id_color_id_favorite_type_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'favorites_user_id_color_id_favorite_type_key'
      AND n.nspname = 'public'
      AND c.relname = 'favorites'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."favorites"
    ADD CONSTRAINT "favorites_user_id_color_id_favorite_type_key" UNIQUE ("user_id", "color_id", "favorite_type");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: favorites favorites_user_id_poem_id_favorite_type_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'favorites_user_id_poem_id_favorite_type_key'
      AND n.nspname = 'public'
      AND c.relname = 'favorites'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."favorites"
    ADD CONSTRAINT "favorites_user_id_poem_id_favorite_type_key" UNIQUE ("user_id", "poem_id", "favorite_type");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: poem_sentence_color_rel poem_sentence_color_rel_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'poem_sentence_color_rel_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'poem_sentence_color_rel'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."poem_sentence_color_rel"
    ADD CONSTRAINT "poem_sentence_color_rel_pkey" PRIMARY KEY ("rel_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: poem_sentence_color_rel poem_sentence_color_rel_sent_id_color_id_interprete_version_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'poem_sentence_color_rel_sent_id_color_id_interprete_version_key'
      AND n.nspname = 'public'
      AND c.relname = 'poem_sentence_color_rel'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."poem_sentence_color_rel"
    ADD CONSTRAINT "poem_sentence_color_rel_sent_id_color_id_interprete_version_key" UNIQUE ("sent_id", "color_id", "interprete_version");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: poem_sentence poem_sentence_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'poem_sentence_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'poem_sentence'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."poem_sentence"
    ADD CONSTRAINT "poem_sentence_pkey" PRIMARY KEY ("sent_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: profiles profiles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'profiles_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'profiles'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: profiles profiles_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'profiles_username_key'
      AND n.nspname = 'public'
      AND c.relname = 'profiles'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_username_key" UNIQUE ("username");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: regions regions_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'regions_name_key'
      AND n.nspname = 'public'
      AND c.relname = 'regions'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."regions"
    ADD CONSTRAINT "regions_name_key" UNIQUE ("name");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: regions regions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'regions_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'regions'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."regions"
    ADD CONSTRAINT "regions_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_author tang_author_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'tang_author_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'tang_author'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."tang_author"
    ADD CONSTRAINT "tang_author_pkey" PRIMARY KEY ("author_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_poem_annotation tang_poem_annotation_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'tang_poem_annotation_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'tang_poem_annotation'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."tang_poem_annotation"
    ADD CONSTRAINT "tang_poem_annotation_pkey" PRIMARY KEY ("anno_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_poem tang_poem_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'tang_poem_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'tang_poem'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."tang_poem"
    ADD CONSTRAINT "tang_poem_pkey" PRIMARY KEY ("poem_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_poem_volume tang_poem_volume_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'tang_poem_volume_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'tang_poem_volume'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."tang_poem_volume"
    ADD CONSTRAINT "tang_poem_volume_pkey" PRIMARY KEY ("volume_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_feedbacks user_feedbacks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'user_feedbacks_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'user_feedbacks'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."user_feedbacks"
    ADD CONSTRAINT "user_feedbacks_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_notes user_notes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'user_notes_pkey'
      AND n.nspname = 'public'
      AND c.relname = 'user_notes'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."user_notes"
    ADD CONSTRAINT "user_notes_pkey" PRIMARY KEY ("id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: idx_color_interpretations_color; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_color_interpretations_color" ON "public"."color_interpretations" USING "btree" ("color_id");


--
-- Name: idx_mv_color_top_poems; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX IF NOT EXISTS "idx_mv_color_top_poems" ON "public"."mv_color_top_poems" USING "btree" ("color_id", "id");


--
-- Name: idx_poem_sentence_poem; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_poem_sentence_poem" ON "public"."poem_sentence" USING "btree" ("poem_id");


--
-- Name: idx_ps_sent_poem; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_ps_sent_poem" ON "public"."poem_sentence" USING "btree" ("poem_id", "sent_id");


--
-- Name: idx_rel_color; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_rel_color" ON "public"."poem_sentence_color_rel" USING "btree" ("color_id");


--
-- Name: idx_rel_sent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_rel_sent" ON "public"."poem_sentence_color_rel" USING "btree" ("sent_id");


--
-- Name: idx_tang_poem_author; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_tang_poem_author" ON "public"."tang_poem" USING "btree" ("author_id");


--
-- Name: idx_user_feedbacks_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_user_feedbacks_status" ON "public"."user_feedbacks" USING "btree" ("status");


--
-- Name: idx_user_feedbacks_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_user_feedbacks_user_id" ON "public"."user_feedbacks" USING "btree" ("user_id");


--
-- Name: idx_user_notes_poem_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_user_notes_poem_id" ON "public"."user_notes" USING "btree" ("poem_id");


--
-- Name: idx_user_notes_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX IF NOT EXISTS "idx_user_notes_user_id" ON "public"."user_notes" USING "btree" ("user_id");


--
-- Name: author_alias author_alias_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'author_alias_author_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'author_alias'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."author_alias"
    ADD CONSTRAINT "author_alias_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "public"."tang_author"("author_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: author_alias author_alias_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'author_alias_type_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'author_alias'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."author_alias"
    ADD CONSTRAINT "author_alias_type_id_fkey" FOREIGN KEY ("type_id") REFERENCES "public"."alias_type"("type_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: favorites favorites_color_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'favorites_color_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'favorites'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."favorites"
    ADD CONSTRAINT "favorites_color_id_fkey" FOREIGN KEY ("color_id") REFERENCES "public"."color"("color_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: favorites favorites_poem_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'favorites_poem_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'favorites'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."favorites"
    ADD CONSTRAINT "favorites_poem_id_fkey" FOREIGN KEY ("poem_id") REFERENCES "public"."poem_sentence_color_rel"("rel_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: favorites favorites_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'favorites_user_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'favorites'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."favorites"
    ADD CONSTRAINT "favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: poem_sentence_color_rel poem_sentence_color_rel_color_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'poem_sentence_color_rel_color_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'poem_sentence_color_rel'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."poem_sentence_color_rel"
    ADD CONSTRAINT "poem_sentence_color_rel_color_id_fkey" FOREIGN KEY ("color_id") REFERENCES "public"."color"("color_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: poem_sentence_color_rel poem_sentence_color_rel_sent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'poem_sentence_color_rel_sent_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'poem_sentence_color_rel'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."poem_sentence_color_rel"
    ADD CONSTRAINT "poem_sentence_color_rel_sent_id_fkey" FOREIGN KEY ("sent_id") REFERENCES "public"."poem_sentence"("sent_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: poem_sentence poem_sentence_poem_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'poem_sentence_poem_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'poem_sentence'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."poem_sentence"
    ADD CONSTRAINT "poem_sentence_poem_id_fkey" FOREIGN KEY ("poem_id") REFERENCES "public"."tang_poem"("poem_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: profiles profiles_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'profiles_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'profiles'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_poem_annotation tang_poem_annotation_poem_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'tang_poem_annotation_poem_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'tang_poem_annotation'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."tang_poem_annotation"
    ADD CONSTRAINT "tang_poem_annotation_poem_id_fkey" FOREIGN KEY ("poem_id") REFERENCES "public"."tang_poem"("poem_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_poem tang_poem_author_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'tang_poem_author_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'tang_poem'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."tang_poem"
    ADD CONSTRAINT "tang_poem_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "public"."tang_author"("author_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_poem tang_poem_volume_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'tang_poem_volume_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'tang_poem'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."tang_poem"
    ADD CONSTRAINT "tang_poem_volume_id_fkey" FOREIGN KEY ("volume_id") REFERENCES "public"."tang_poem_volume"("volume_id");
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_feedbacks user_feedbacks_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'user_feedbacks_user_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'user_feedbacks'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."user_feedbacks"
    ADD CONSTRAINT "user_feedbacks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_notes user_notes_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint con
    JOIN pg_class c ON c.oid = con.conrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE con.conname = 'user_notes_user_id_fkey'
      AND n.nspname = 'public'
      AND c.relname = 'user_notes'
  ) THEN
    EXECUTE $pg_schema_sql$
ALTER TABLE ONLY "public"."user_notes"
    ADD CONSTRAINT "user_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_feedbacks Anyone can submit feedback; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'Anyone can submit feedback'
      AND n.nspname = 'public'
      AND c.relname = 'user_feedbacks'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "Anyone can submit feedback" ON "public"."user_feedbacks" FOR INSERT WITH CHECK (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_notes Users can delete their own notes; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'Users can delete their own notes'
      AND n.nspname = 'public'
      AND c.relname = 'user_notes'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "Users can delete their own notes" ON "public"."user_notes" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "user_id"));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_feedbacks Users can insert their own feedbacks; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'Users can insert their own feedbacks'
      AND n.nspname = 'public'
      AND c.relname = 'user_feedbacks'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "Users can insert their own feedbacks" ON "public"."user_feedbacks" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_notes Users can insert their own notes; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'Users can insert their own notes'
      AND n.nspname = 'public'
      AND c.relname = 'user_notes'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "Users can insert their own notes" ON "public"."user_notes" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_notes Users can manage their own notes; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'Users can manage their own notes'
      AND n.nspname = 'public'
      AND c.relname = 'user_notes'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "Users can manage their own notes" ON "public"."user_notes" TO "authenticated" USING (("auth"."uid"() = "user_id"));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_notes Users can update their own notes; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'Users can update their own notes'
      AND n.nspname = 'public'
      AND c.relname = 'user_notes'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "Users can update their own notes" ON "public"."user_notes" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id"));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_feedbacks Users can view their own feedbacks; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'Users can view their own feedbacks'
      AND n.nspname = 'public'
      AND c.relname = 'user_feedbacks'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "Users can view their own feedbacks" ON "public"."user_feedbacks" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: user_notes Users can view their own notes; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'Users can view their own notes'
      AND n.nspname = 'public'
      AND c.relname = 'user_notes'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "Users can view their own notes" ON "public"."user_notes" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: alias_type; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."alias_type" ENABLE ROW LEVEL SECURITY;

--
-- Name: author_alias; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."author_alias" ENABLE ROW LEVEL SECURITY;

--
-- Name: color; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."color" ENABLE ROW LEVEL SECURITY;

--
-- Name: favorites; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."favorites" ENABLE ROW LEVEL SECURITY;

--
-- Name: alias_type p_read_alias_type; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'p_read_alias_type'
      AND n.nspname = 'public'
      AND c.relname = 'alias_type'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "p_read_alias_type" ON "public"."alias_type" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_poem_annotation p_read_anno; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'p_read_anno'
      AND n.nspname = 'public'
      AND c.relname = 'tang_poem_annotation'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "p_read_anno" ON "public"."tang_poem_annotation" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: author_alias p_read_author_alias; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'p_read_author_alias'
      AND n.nspname = 'public'
      AND c.relname = 'author_alias'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "p_read_author_alias" ON "public"."author_alias" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: color p_read_color; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'p_read_color'
      AND n.nspname = 'public'
      AND c.relname = 'color'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "p_read_color" ON "public"."color" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: poem_sentence_color_rel p_read_rel; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'p_read_rel'
      AND n.nspname = 'public'
      AND c.relname = 'poem_sentence_color_rel'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "p_read_rel" ON "public"."poem_sentence_color_rel" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: poem_sentence p_read_sentence; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'p_read_sentence'
      AND n.nspname = 'public'
      AND c.relname = 'poem_sentence'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "p_read_sentence" ON "public"."poem_sentence" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_author p_read_tang_author; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'p_read_tang_author'
      AND n.nspname = 'public'
      AND c.relname = 'tang_author'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "p_read_tang_author" ON "public"."tang_author" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_poem p_read_tang_poem; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'p_read_tang_poem'
      AND n.nspname = 'public'
      AND c.relname = 'tang_poem'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "p_read_tang_poem" ON "public"."tang_poem" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: tang_poem_volume p_read_volume; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = 'p_read_volume'
      AND n.nspname = 'public'
      AND c.relname = 'tang_poem_volume'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "p_read_volume" ON "public"."tang_poem_volume" FOR SELECT USING (true);
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: poem_sentence; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."poem_sentence" ENABLE ROW LEVEL SECURITY;

--
-- Name: poem_sentence_color_rel; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."poem_sentence_color_rel" ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;

--
-- Name: tang_author; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."tang_author" ENABLE ROW LEVEL SECURITY;

--
-- Name: tang_poem; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."tang_poem" ENABLE ROW LEVEL SECURITY;

--
-- Name: tang_poem_annotation; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."tang_poem_annotation" ENABLE ROW LEVEL SECURITY;

--
-- Name: tang_poem_volume; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."tang_poem_volume" ENABLE ROW LEVEL SECURITY;

--
-- Name: user_feedbacks; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."user_feedbacks" ENABLE ROW LEVEL SECURITY;

--
-- Name: user_notes; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE "public"."user_notes" ENABLE ROW LEVEL SECURITY;

--
-- Name: profiles 用户更新自己的档案; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = '用户更新自己的档案'
      AND n.nspname = 'public'
      AND c.relname = 'profiles'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "用户更新自己的档案" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "id")) WITH CHECK (("role" = ( SELECT "profiles_1"."role"
   FROM "public"."profiles" "profiles_1"
  WHERE ("profiles_1"."id" = "auth"."uid"()))));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: profiles 用户查看自己的档案; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = '用户查看自己的档案'
      AND n.nspname = 'public'
      AND c.relname = 'profiles'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "用户查看自己的档案" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "id"));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: favorites 用户管理自己的收藏; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = '用户管理自己的收藏'
      AND n.nspname = 'public'
      AND c.relname = 'favorites'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "用户管理自己的收藏" ON "public"."favorites" TO "authenticated" USING ("public"."can_access_favorite"("user_id")) WITH CHECK ("public"."can_access_favorite"("user_id"));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- Name: profiles 管理员全权访问profiles; Type: POLICY; Schema: public; Owner: -
--

DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE pol.polname = '管理员全权访问profiles'
      AND n.nspname = 'public'
      AND c.relname = 'profiles'
  ) THEN
    EXECUTE $pg_schema_sql$
CREATE POLICY "管理员全权访问profiles" ON "public"."profiles" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"text"));
$pg_schema_sql$;
  END IF;
END
$pg_schema_restore$;


--
-- PostgreSQL database dump complete
--




-- ============================================================
-- SECTION: DIFF FILTER OBJECTS
-- ============================================================
-- Objects that match diff-filter.json but cannot be represented
-- precisely by pg_dump --filter.

-- auth.users trigger: on_auth_user_confirmed
DO $pg_schema_restore$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE NOT t.tgisinternal
      AND t.tgname = 'on_auth_user_confirmed'
      AND n.nspname = 'auth'
      AND c.relname = 'users'
  ) THEN
    EXECUTE 'CREATE TRIGGER on_auth_user_confirmed AFTER UPDATE ON auth.users FOR EACH ROW WHEN (old.confirmed_at IS NULL AND new.confirmed_at IS NOT NULL) EXECUTE FUNCTION public.handle_new_user();';
  END IF;
END
$pg_schema_restore$;
-- publication table: supabase_realtime -> public.favorites
DO $pg_schema_restore$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') AND NOT EXISTS (
    SELECT 1 FROM pg_publication_rel pr
    JOIN pg_publication p ON p.oid = pr.prpubid
    WHERE p.pubname = 'supabase_realtime'
      AND pr.prrelid = to_regclass('public.favorites')
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.favorites;';
  END IF;
END
$pg_schema_restore$;

-- ============================================================
-- SECTION: STORAGE BUCKETS DATA
-- ============================================================


-- ============================================================
-- SECTION: CRON JOBS
-- ============================================================
-- 用户自定义 pg_cron 任务。

