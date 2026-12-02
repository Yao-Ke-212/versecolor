
-- 传统色彩表
CREATE TABLE public.colors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,                   -- 色彩名称（如黛、胭脂）
  hex_value text NOT NULL,                      -- 十六进制色值
  rgb_r integer NOT NULL,
  rgb_g integer NOT NULL,
  rgb_b integer NOT NULL,
  color_family text NOT NULL,                   -- 色系（红色系、蓝色系等）
  ancient_source text,                          -- 古籍出处
  dye_craft text,                               -- 染色工艺
  modern_evidence text,                         -- 现代考据
  cultural_interpretation text,                 -- 文化解读
  historical_story text,                        -- 历史故事
  emotion_tags text[] DEFAULT '{}',             -- 情感意境标签
  sort_order integer DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.colors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "所有人可读取色彩" ON colors
  FOR SELECT USING (true);

CREATE POLICY "管理员可管理色彩" ON colors
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'));

-- 诗词表
CREATE TABLE public.poems (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  color_id uuid NOT NULL REFERENCES public.colors(id) ON DELETE CASCADE,
  poem_title text NOT NULL,                     -- 诗词题目
  full_text text NOT NULL,                      -- 完整诗句（含色彩词的那首/段）
  color_sentence text NOT NULL,                 -- 含色彩词的具体诗句
  poet text NOT NULL,                           -- 诗人
  dynasty text NOT NULL,                        -- 朝代
  creation_background text,                     -- 创作背景
  annotation text,                              -- 诗句注释
  color_meaning text,                           -- 色彩在诗句中的具体含义
  region text,                                  -- 地理相关区域（用于地图）
  emotion_tags text[] DEFAULT '{}',             -- 情感意境标签
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.poems ENABLE ROW LEVEL SECURITY;

CREATE POLICY "所有人可读取诗词" ON poems
  FOR SELECT USING (true);

CREATE POLICY "管理员可管理诗词" ON poems
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'));

-- 用户收藏表
CREATE TABLE public.favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  color_id uuid REFERENCES public.colors(id) ON DELETE CASCADE,
  poem_id uuid REFERENCES public.poems(id) ON DELETE CASCADE,
  favorite_type text NOT NULL CHECK (favorite_type IN ('color', 'poem')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, color_id, favorite_type),
  UNIQUE (user_id, poem_id, favorite_type)
);

ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;

-- 辅助函数：判断是否为收藏所有者
CREATE OR REPLACE FUNCTION public.can_access_favorite(fav_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() = fav_user_id;
$$;

CREATE POLICY "用户管理自己的收藏" ON favorites
  FOR ALL TO authenticated
  USING (can_access_favorite(user_id))
  WITH CHECK (can_access_favorite(user_id));

-- 开启实时更新
ALTER PUBLICATION supabase_realtime ADD TABLE favorites;
