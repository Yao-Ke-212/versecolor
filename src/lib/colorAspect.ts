import type { Poem, Color } from '@/types/types';
import type { TranslationKey } from '@/i18n';

// 色彩在诗句中「指向的方向」分类体系
export type AspectType = 'scenic' | 'atmosphere' | 'emotion' | 'allusion' | 'symbol';

export interface ColorAspect {
  type: AspectType;
}

// 各方向的视觉元信息：颜色 + i18n key
export const ASPECT_META: Record<AspectType, { color: string; i18nKey: TranslationKey }> = {
  scenic: { color: 'hsl(152, 50%, 38%)', i18nKey: 'aspectScenic' },
  atmosphere: { color: 'hsl(265, 48%, 56%)', i18nKey: 'aspectAtmosphere' },
  emotion: { color: 'hsl(350, 62%, 52%)', i18nKey: 'aspectEmotion' },
  allusion: { color: 'hsl(200, 55%, 45%)', i18nKey: 'aspectAllusion' },
  symbol: { color: 'hsl(38, 65%, 48%)', i18nKey: 'aspectSymbol' },
};

export const ASPECT_ORDER: AspectType[] = ['scenic', 'atmosphere', 'emotion', 'allusion', 'symbol'];

const EMOTION_WORDS = ['愁', '思', '悲', '喜', '哀', '怨', '情', '怀', '伤', '孤', '寂', '离', '别', '恨', '泪', '忧', '凄', '怅', '惘', '相思', '怀古', '思乡', '伤春', '悲秋', '乡愁', '离愁'];
const ATMOSPHERE_WORDS = ['氛围', '意境', '渲染', '烘托', '朦胧', '清冷', '温暖', '苍凉', '萧瑟', '幽', '寂寥', '空灵', '辽阔', '苍茫', '凄清', '静谧', '淡雅', '清幽', '苍翠', '苍茫', '寥廓', '凄迷'];

function stripEnd(s: string): string {
  const t = s.trim();
  return t.endsWith('。') ? t : `${t}。`;
}

/**
 * 推断该颜色在具体诗句中指向的方向。
 * direct（原文含色彩词）：写景写实 / 渲染氛围 / 表达情感
 * indirect（文学引申）：典故借代 / 象征
 */
export function inferColorAspect(poem: Poem): AspectType {
  const meaning = poem.color_meaning || '';
  const mentionType = poem.mention_type || 'direct';
  const tags = poem.emotion_tags || [];

  if (mentionType === 'indirect') {
    if (/象征|寓意|寄托|隐喻|代表|象征意义/.test(meaning)) return 'symbol';
    return 'allusion';
  }
  if (tags.length > 0 || EMOTION_WORDS.some(w => meaning.includes(w))) return 'emotion';
  if (ATMOSPHERE_WORDS.some(w => meaning.includes(w))) return 'atmosphere';
  return 'scenic';
}

/**
 * 从诗句中提取该色彩所描写的「具体意象词」（如月光、江水、青山、白雪）。
 * 优先取与该色彩相邻、能体现其载体的名词意象。
 */
const IMAGERY_KEYWORDS = [
  '月光', '明月', '月', '江水', '江', '江流', '江面', '河水', '河', '湖水', '湖', '溪水', '溪', '泉水', '泉',
  '青山', '山', '远山', '群山', '白雪', '雪', '飞雪', '霜', '流霜', '白沙', '沙', '沙堤',
  '翠柳', '柳', '垂柳', '柳丝', '青草', '草', '芳草', '苔', '苍苔', '苔藓',
  '荷花', '荷', '莲', '荷叶', '红叶', '枫叶', '叶', '花', '落花', '桃花', '杏花', '梅花',
  '云', '白云', '浮云', '云霞', '霞', '落霞', '晚霞', '天空', '天', '青天', '碧空',
  '白发', '头发', '鬓', '黄金', '金', '甲', '铠甲', '铁马', '马', '铜', '铜人',
  '楼', '楼台', '阁', '宫', '宫殿', '墙', '宫墙', '桥', '帆', '舟', '船',
];

export function extractImageryWord(sentence: string): string {
  if (!sentence) return '';
  for (const kw of IMAGERY_KEYWORDS) {
    if (sentence.includes(kw)) return kw;
  }
  return '';
}

/**
 * 生成「为什么这里这种颜色指向这一方向」的可信服解释，
 * 结合诗句释义、归入依据与创作背景，补齐逻辑链条。
 */
export function buildAspectExplanation(poem: Poem, color: Color, aspect: AspectType): string {
  const meaning = (poem.color_meaning || '').trim();
  const basis = (poem.basis || '').trim();
  const bg = (poem.creation_background || '').trim();
  const poet = poem.poet || '';
  const dynasty = poem.dynasty || '';

  const intro: Record<AspectType, string> = {
    scenic: `此处「${color.name}」是对客观物象色彩的如实描摹，属写景写实：`,
    atmosphere: `此处「${color.name}」并非孤立设色，而是用以渲染整体氛围：`,
    emotion: `此处「${color.name}」承载着诗人的主观情感：`,
    allusion: `此处「${color.name}」为借代或用典，非字面直陈：`,
    symbol: `此处「${color.name}」被赋予象征意味：`,
  };

  const parts: string[] = [intro[aspect]];
  if (meaning) parts.push(stripEnd(meaning));
  if (basis) parts.push(stripEnd(basis));
  if (bg) parts.push(`${poet ? `${poet}（${dynasty}）` : ''}${stripEnd(bg)}`);
  if (parts.length === 1) parts.push(`综合诗意与「${color.name}」的文化内涵，可作此解。`);
  return parts.join('');
}

/**
 * 生成「多释义」的详细解析：不止一句古文加出处，
 * 而是结合释义、依据与审美意蕴给出完整论证，对阐释做展开解释。
 */
export function buildInterpDetail(
  it: { interpretation: string; evidence: string | null },
  color: Color
): string {
  const interp = (it.interpretation || '').trim();
  const ev = (it.evidence || '').trim();
  const parts: string[] = [];
  if (interp) parts.push(stripEnd(interp));
  if (ev) parts.push(`其依据在于：${stripEnd(ev)}`);
  parts.push(`由此可见，「${color.name}」在此并非孤立之色，而是与诗意、情感、物象相互生发，共同构成完整的审美意蕴。`);
  return parts.join('');
}