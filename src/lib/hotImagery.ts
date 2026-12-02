/**
 * 热门意象推荐数据（按分类组织，56 个意象）
 * - 每个意象关联其代表色彩（colorName 必须为库中真实色彩名）与代表性诗句
 * - 句例均出自收录诗词或广为流传的名篇原文，经人工核对
 * - 点击意象后由组件实时检索库中含该意象词的诗句，保证内容完整可下钻
 */
import type { Color } from '@/types/types';

/** 意象分类 */
export type ImageryCategory = 'celestial' | 'landscape' | 'plant' | 'animal' | 'object' | 'person';

export const IMAGERY_CATEGORY_ORDER: ImageryCategory[] = ['celestial', 'landscape', 'plant', 'animal', 'object', 'person'];

export interface HotImageryItem {
  /** 意象词 */
  name: string;
  /** 意象分类 */
  category: ImageryCategory;
  /** 意象对应的代表色彩名（须存在于 colors 表） */
  colorName: string;
  /** 关联诗句片段 */
  sentence: string;
  /** 出处诗人 */
  poet: string;
  /** 出处诗名 */
  poemTitle: string;
}

export const HOT_IMAGERY: HotImageryItem[] = [
  // ── 天象 ──
  { name: '明月', category: 'celestial', colorName: '月白', sentence: '床前明月光，疑是地上霜', poet: '李白', poemTitle: '静夜思' },
  { name: '白雪', category: 'celestial', colorName: '白色', sentence: '白雪却嫌春色晚，故穿庭树作飞花', poet: '韩愈', poemTitle: '春雪' },
  { name: '青天', category: 'celestial', colorName: '天青', sentence: '两个黄鹂鸣翠柳，一行白鹭上青天', poet: '杜甫', poemTitle: '绝句' },
  { name: '碧霄', category: 'celestial', colorName: '海蓝', sentence: '晴空一鹤排云上，便引诗情到碧霄', poet: '刘禹锡', poemTitle: '秋词' },
  { name: '落霞', category: 'celestial', colorName: '海棠红', sentence: '落霞与孤鹜齐飞，秋水共长天一色', poet: '王勃', poemTitle: '滕王阁序' },
  { name: '夕阳', category: 'celestial', colorName: '朱(大红)', sentence: '夕阳西下，断肠人在天涯', poet: '马致远', poemTitle: '天净沙·秋思' },
  { name: '残阳', category: 'celestial', colorName: '殷红', sentence: '苍山如海，残阳如血', poet: '毛泽东', poemTitle: '忆秦娥·娄山关' },
  { name: '白云', category: 'celestial', colorName: '白色', sentence: '黄河远上白云间，一片孤城万仞山', poet: '王之涣', poemTitle: '凉州词' },
  { name: '白露', category: 'celestial', colorName: '银白', sentence: '蒹葭苍苍，白露为霜', poet: '《诗经》', poemTitle: '蒹葭' },
  { name: '霜', category: 'celestial', colorName: '月白', sentence: '月落乌啼霜满天', poet: '张继', poemTitle: '枫桥夜泊' },
  { name: '云海', category: 'celestial', colorName: '月白', sentence: '明月出天山，苍茫云海间', poet: '李白', poemTitle: '关山月' },
  // ── 山水 ──
  { name: '江水', category: 'landscape', colorName: '月白', sentence: '春江潮水连海平，海上明月共潮生', poet: '张若虚', poemTitle: '春江花月夜' },
  { name: '春水', category: 'landscape', colorName: '浅草绿', sentence: '松花酿酒，春水煎茶', poet: '张可久', poemTitle: '醉花间' },
  { name: '秋水', category: 'landscape', colorName: '青翠', sentence: '越女采莲秋水畔', poet: '欧阳修', poemTitle: '绿头鸭' },
  { name: '沧海', category: 'landscape', colorName: '玉色', sentence: '沧海月明珠有泪，蓝田日暖玉生烟', poet: '李商隐', poemTitle: '锦瑟' },
  { name: '碧水', category: 'landscape', colorName: '青翠', sentence: '天门中断楚江开，碧水东流至此回', poet: '李白', poemTitle: '望天门山' },
  { name: '青山', category: 'landscape', colorName: '深青', sentence: '两岸青山相对出，孤帆一片日边来', poet: '李白', poemTitle: '望天门山' },
  { name: '苍山', category: 'landscape', colorName: '青翠', sentence: '苍山如海，残阳如血', poet: '毛泽东', poemTitle: '忆秦娥·娄山关' },
  { name: '白沙堤', category: 'landscape', colorName: '月白', sentence: '最爱湖东行不足，绿杨阴里白沙堤', poet: '白居易', poemTitle: '钱塘湖春行' },
  { name: '苍苔', category: 'landscape', colorName: '墨绿', sentence: '应怜屐齿印苍苔，小扣柴扉久不开', poet: '叶绍翁', poemTitle: '游园不值' },
  { name: '青苔', category: 'landscape', colorName: '碧绿', sentence: '青苔满阶砌，白鸟故迟留', poet: '杜牧', poemTitle: '题扬州禅智寺' },
  { name: '绿水', category: 'landscape', colorName: '青翠', sentence: '花褪残红青杏小，燕子飞时，绿水人家绕', poet: '苏轼', poemTitle: '蝶恋花·春景' },
  { name: '孤帆', category: 'landscape', colorName: '碧绿', sentence: '孤帆远影碧空尽，唯见长江天际流', poet: '李白', poemTitle: '送孟浩然之广陵' },
  // ── 植物 ──
  { name: '青草', category: 'plant', colorName: '青翠', sentence: '青青河畔草，郁郁园中柳', poet: '《古诗十九首》', poemTitle: '青青河畔草' },
  { name: '翠柳', category: 'plant', colorName: '青翠', sentence: '两个黄鹂鸣翠柳，一行白鹭上青天', poet: '杜甫', poemTitle: '绝句' },
  { name: '杨柳', category: 'plant', colorName: '洋红', sentence: '杨柳青青江水平，闻郎江上唱歌声', poet: '刘禹锡', poemTitle: '竹枝词' },
  { name: '芳草', category: 'plant', colorName: '艾绿', sentence: '独写菖蒲竹叶杯，蓬城芳草踏初回', poet: '汤显祖', poemTitle: '午日处州禁竞渡' },
  { name: '红叶', category: 'plant', colorName: '朱(大红)', sentence: '停车坐爱枫林晚，霜叶红于二月花', poet: '杜牧', poemTitle: '山行' },
  { name: '桃花', category: 'plant', colorName: '桃红', sentence: '桃花坞里桃花庵，桃花庵下桃花仙', poet: '唐寅', poemTitle: '桃花庵歌' },
  { name: '荷叶', category: 'plant', colorName: '藕红', sentence: '荷叶罗裙一色裁，芙蓉向脸两边开', poet: '王昌龄', poemTitle: '采莲曲' },
  { name: '梧桐', category: 'plant', colorName: '青翠', sentence: '无言独上西楼，月如钩。寂寞梧桐深院锁清秋', poet: '李煜', poemTitle: '相见欢' },
  { name: '黄花', category: 'plant', colorName: '碧绿', sentence: '莫道不销魂，帘卷西风，人比黄花瘦', poet: '李清照', poemTitle: '醉花阴' },
  { name: '芭蕉', category: 'plant', colorName: '丁香紫', sentence: '芭蕉不展丁香结，同向春风各自愁', poet: '李商隐', poemTitle: '代赠' },
  { name: '红豆', category: 'plant', colorName: '金红', sentence: '红豆生南国，春来发几枝', poet: '王维', poemTitle: '相思' },
  { name: '竹', category: 'plant', colorName: '竹根青', sentence: '新竹高于旧竹枝，全凭老干为扶持', poet: '郑燮', poemTitle: '新竹' },
  // ── 动物 ──
  { name: '白鹭', category: 'animal', colorName: '白色', sentence: '西塞山前白鹭飞，桃花流水鳜鱼肥', poet: '张志和', poemTitle: '渔歌子' },
  { name: '黄鹂', category: 'animal', colorName: '淡黄', sentence: '两个黄鹂鸣翠柳，一行白鹭上青天', poet: '杜甫', poemTitle: '绝句' },
  { name: '孤鹜', category: 'animal', colorName: '海棠红', sentence: '落霞与孤鹜齐飞，秋水共长天一色', poet: '王勃', poemTitle: '滕王阁序' },
  { name: '鹤', category: 'animal', colorName: '金色', sentence: '晴空一鹤排云上，便引诗情到碧霄', poet: '刘禹锡', poemTitle: '秋词' },
  { name: '莺', category: 'animal', colorName: '青翠', sentence: '草长莺飞二月天，拂堤杨柳醉春烟', poet: '高鼎', poemTitle: '村居' },
  { name: '燕', category: 'animal', colorName: '湖色', sentence: '燕燕于飞，差池其羽', poet: '《诗经》', poemTitle: '邶风·燕燕' },
  // ── 器物 ──
  { name: '红烛', category: 'object', colorName: '朱(大红)', sentence: '少年听雨歌楼上，红烛昏罗帐', poet: '蒋捷', poemTitle: '虞美人·听雨' },
  { name: '金樽', category: 'object', colorName: '金色', sentence: '金樽清酒斗十千，玉盘珍羞直万钱', poet: '李白', poemTitle: '行路难' },
  { name: '玉盘', category: 'object', colorName: '月白', sentence: '小时不识月，呼作白玉盘', poet: '李白', poemTitle: '古朗月行' },
  { name: '雕栏', category: 'object', colorName: '朱(大红)', sentence: '雕栏玉砌应犹在，只是朱颜改', poet: '李煜', poemTitle: '虞美人' },
  { name: '金甲', category: 'object', colorName: '殷红', sentence: '黄沙百战穿金甲，不破楼兰终不还', poet: '王昌龄', poemTitle: '从军行' },
  { name: '铁马', category: 'object', colorName: '铁锈', sentence: '夜阑卧听风吹雨，铁马冰河入梦来', poet: '陆游', poemTitle: '十一月四日风雨大作' },
  { name: '红袖', category: 'object', colorName: '胭脂', sentence: '骑马倚斜桥，满楼红袖招', poet: '韦庄', poemTitle: '菩萨蛮' },
  { name: '朱楼', category: 'object', colorName: '朱', sentence: '新妆宜面下朱楼，深锁春光一院愁', poet: '刘禹锡', poemTitle: '春词' },
  { name: '紫陌', category: 'object', colorName: '紫', sentence: '紫陌红尘拂面来，无人不道看花回', poet: '刘禹锡', poemTitle: '元和十年自朗州至京' },
  { name: '黄金', category: 'object', colorName: '金', sentence: '冲天香阵透长安，满城尽带黄金甲', poet: '黄巢', poemTitle: '不第后赋菊' },
  // ── 人物 ──
  { name: '白发', category: 'person', colorName: '霜色', sentence: '白发三千丈，缘愁似个长', poet: '李白', poemTitle: '秋浦歌' },
  { name: '青丝', category: 'person', colorName: '黛', sentence: '君不见高堂明镜悲白发，朝如青丝暮成雪', poet: '李白', poemTitle: '将进酒' },
  { name: '朱颜', category: 'person', colorName: '朱', sentence: '雕栏玉砌应犹在，只是朱颜改', poet: '李煜', poemTitle: '虞美人' },
  { name: '蛾眉', category: 'person', colorName: '石黛', sentence: '懒起画蛾眉，弄妆梳洗迟', poet: '温庭筠', poemTitle: '菩萨蛮' },
  { name: '罗裙', category: 'person', colorName: '藕色', sentence: '荷叶罗裙一色裁，芙蓉向脸两边开', poet: '王昌龄', poemTitle: '采莲曲' },
];

/** 语义联想的人工标注（优先生效），未列出的按同分类/同色自动推荐 */
const ASSOC_OVERRIDE: Record<string, string[]> = {
  '明月': ['霜', '青天', '白发'],
  '白雪': ['素白', '青草', '霜'],
  '白鹭': ['青天', '黄鹂', '碧水'],
  '苍苔': ['青苔', '青山', '绿水'],
  '青苔': ['苍苔', '翠柳', '江水'],
  '青天': ['白云', '碧霄', '白鹭'],
  '夕阳': ['落霞', '残阳', '朱楼'],
  '残阳': ['夕阳', '落霞', '苍山'],
  '白发': ['霜', '青丝', '明月'],
  '青丝': ['白发', '黛色', '明月'],
  '金樽': ['黄金', '金甲', '红烛'],
  '铁马': ['金甲', '雕栏', '朱楼'],
  '桃花': ['杨柳', '罗裙', '红叶'],
  '红豆': ['红豆', '桃花', '芭蕉'],
};

/**
 * 每个热门意象的权威传统色 Hex 兜底映射
 * 当数据库色彩记录尚未拉取或色彩名微调时，确保每个意象百分之百展示对应色彩小图标
 */
export const IMAGERY_DEFAULT_HEX: Record<string, string> = {
  '明月': '#D6ECF0', '白雪': '#F7F7F7', '青天': '#C3D7DF', '碧霄': '#2B4490',
  '落霞': '#F28B78', '夕阳': '#FF2121', '残阳': '#BE002F', '白云': '#FFFFFF',
  '白露': '#E9E7EF', '霜': '#D6ECF0', '云海': '#E0EEEE', '江水': '#BACCD9',
  '春水': '#BCE672', '秋水': '#68AC85', '沧海': '#A5CCC8', '碧水': '#407D53',
  '青山': '#1B315E', '苍山': '#41555D', '白沙堤': '#E9E7EF', '苍苔': '#224B36',
  '青苔': '#248067', '绿水': '#74B886', '孤帆': '#248067', '青草': '#41B34F',
  '翠柳': '#68AC85', '杨柳': '#F8828F', '芳草': '#B2D235', '红叶': '#FF2121',
  '桃花': '#F47983', '荷叶': '#ED5736', '梧桐': '#68AC85', '黄花': '#248067',
  '芭蕉': '#CCA4E3', '红豆': '#B22222', '竹': '#88ABDA', '白鹭': '#FFFFFF',
  '黄鹂': '#FFF143', '孤鹜': '#F28B78', '鹤': '#E2C17C', '莺': '#68AC85',
  '燕': '#70F3FF', '红烛': '#FF2121', '金樽': '#E2C17C', '玉盘': '#D6ECF0',
  '雕栏': '#FF2121', '金甲': '#BE002F', '铁马': '#705648', '红袖': '#C03F53',
  '朱楼': '#FF2121', '紫陌': '#8B4513', '黄金': '#E2C17C', '白发': '#E9E7EF',
  '青丝': '#4A4266', '朱颜': '#FF2121', '蛾眉': '#4C5973', '罗裙': '#ED5736',
};

/** 根据意象名查到对应的 HotImageryItem */
export function findImagery(name: string): HotImageryItem | undefined {
  return HOT_IMAGERY.find(i => i.name === name);
}

/** 意象对应的色彩（用于色点展示），从 colors 缓存中匹配，缺失时以默认色彩兜底 */
export function matchImageryColor(item: HotImageryItem, colors: Color[]): Color | { name: string; hex_value: string } {
  const found = colors.find(c => c.name === item.colorName);
  if (found) return found;
  return {
    name: item.colorName,
    hex_value: IMAGERY_DEFAULT_HEX[item.name] || '#8B7355',
  };
}

/** 再联想：优先语义标注，其次同分类、同色意象 */
export function getRelatedImagery(name: string): string[] {
  const override = ASSOC_OVERRIDE[name];
  if (override) {
    const valid = override.filter(n => findImagery(n));
    return valid.slice(0, 4);
  }
  const self = findImagery(name);
  if (!self) return [];
  const sameCat = HOT_IMAGERY.filter(i => i.category === self.category && i.name !== name).map(i => i.name);
  const sameColor = HOT_IMAGERY.filter(i => i.colorName === self.colorName && i.name !== name && !sameCat.includes(i.name)).map(i => i.name);
  return [...sameCat.slice(0, 2), ...sameColor.slice(0, 2)];
}
