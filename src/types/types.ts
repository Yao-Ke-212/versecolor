// 数据类型定义 - 诗色·中华诗词色彩库

export type UserRole = 'user' | 'admin';

export interface Profile {
  id: string;
  email: string | null;
  username: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface Color {
  id: string;
  name: string;
  hex_value: string;
  rgb_r: number;
  rgb_g: number;
  rgb_b: number;
  color_family: string;
  ancient_source: string | null;
  dye_craft: string | null;
  modern_evidence: string | null;
  cultural_interpretation: string | null;
  historical_story: string | null;
  emotion_tags: string[];
  sort_order: number;
  created_at: string;
}

export interface Poem {
  id: string;
  color_id: string;
  poem_title: string;
  full_text: string;
  color_sentence: string;
  poet: string;
  dynasty: string;
  creation_background: string | null;
  background_source: string | null;
  annotation: string | null;
  background?: string | null;
  translation?: string | null;
  poem_translation?: string | null;
  poem_annotation?: string | null;
  poetry_appreciation?: string | null;
  imagery_tags?: string[];
  imagery_category?: string | null;
  color_meaning: string | null;
  season?: string | null;
  region: string | null;
  emotion_tags: string[];
  /** 人工审核的关联类型：direct=文本直接提及，indirect=文化解读，null=自动判断 */
  mention_type: 'direct' | 'indirect' | null;
  /** 文化解读类条目的归入依据说明 */
  basis: string | null;
  created_at: string;
}

export interface PoemWithColor extends Poem {
  colors?: Color;
}

// 重点2：多释义并列展示
export interface ColorInterpretation {
  id: string;
  color_id: string;
  interpretation: string;
  evidence: string | null;
  evidence_url: string | null;
  sort_order: number;
  created_at: string;
}

export interface Favorite {
  id: string;
  user_id: string;
  color_id: string | null;
  poem_id: string | null;
  favorite_type: 'color' | 'poem';
  created_at: string;
}

export interface FavoriteWithDetail extends Favorite {
  colors?: Color | null;
  poems?: Poem | null;
}

// 检索过滤参数
export interface SearchFilters {
  keyword?: string;
  colorFamily?: string;
  dynasty?: string;
  poet?: string;
  emotion?: string;
}

// 色系列表（严格以数据库 color 表 main_category 为准）
export const COLOR_FAMILIES = [
  '红', '绿', '黄', '紫', '蓝', '褐', '青', '橙', '无彩色系'
] as const;

// 朝代列表
export const DYNASTIES = [
  '先秦', '汉', '魏晋', '南北朝', '隋', '唐',
  '五代十国', '宋', '金', '元', '明', '清', '近现代'
] as const;

// 时节列表（与数据库中真实时令分布严格对应）
export const SEASONS = ['春', '夏', '秋', '冬'] as const;

// 地域空间列表（与数据库中真实地理分布严格对应）
export const REGIONS = ['江南水乡', '塞外边关', '帝都宫阙', '洞庭江湖', '名山幽壑', '齐鲁中原'] as const;

// 情感意境标签（与数据库中真实诗意语境严格对应）
export const EMOTION_TAGS = [
  '雄浑豪迈', '凄清孤寂', '恬淡旷达', '幽雅静谧', '热烈欢愉', '缠绵相思'
] as const;

// 意象分类标签（用于诗词深度分类）
export const IMAGERY_TAGS = [
  '植物意象', '动物意象', '天象意象', '水文意象',
  '器物意象', '人物意象', '建筑意象', '色彩意象',
] as const;
