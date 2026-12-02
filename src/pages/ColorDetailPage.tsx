import { useEffect, useState, useCallback, useTransition } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Heart, Copy, ChevronLeft, ChevronRight, ChevronUp, Layers, BookText, ChevronDown, Network, ScrollText } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/db/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useLang } from '@/contexts/LangContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { InkClickWrapper } from '@/components/InkClickWrapper';
import { HighlightedSentence } from '@/components/HighlightedSentence';
import { LoadingProgressOverlay } from '@/components/LoadingProgressOverlay';
import { poemFameScore } from '@/lib/poemFame';
import { ImageryTreeChart, buildImageryItems } from '@/components/ImageryTreeChart';
import { ContrastRadialChart } from '@/components/ContrastRadialChart';
import { getColorStories } from '@/lib/colorStories';
import { inferColorAspect, ASPECT_META, ASPECT_ORDER, buildAspectExplanation, buildInterpDetail, type AspectType } from '@/lib/colorAspect';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getColorFamilyLabel, getDynastyLabel, getEmotionLabel, getSeasonLabel, getRegionLabel, getColorDisplayName } from '@/lib/dataLabels';
import type { Color, Poem, Favorite, ColorInterpretation } from '@/types/types';
import { cn } from '@/lib/utils';

// 朝代排序权重（从古至今）
const DYNASTY_ORDER_MAP: Record<string, number> = {
  '先秦': 0, '周': 1, '春秋': 2, '战国': 3,
  '汉': 10, '西汉': 11, '东汉': 12,
  '魏晋': 20, '魏': 21, '晋': 22, '三国': 23,
  '南北朝': 30, '南朝': 31, '北朝': 32,
  '隋': 40, '唐': 50, '五代十国': 60, '五代': 60,
  '宋': 70, '北宋': 71, '南宋': 72,
  '元': 80, '金': 82,
  '明': 90, '清': 100,
  '近代': 105, '近现代': 108, '现代': 110,
};

function getDynastyOrder(dynasty: string): number {
  if (DYNASTY_ORDER_MAP[dynasty] !== undefined) return DYNASTY_ORDER_MAP[dynasty];
  for (const [key, val] of Object.entries(DYNASTY_ORDER_MAP)) {
    if (dynasty.includes(key) || key.includes(dynasty)) return val;
  }
  return 999;
}

/**
 * 判断诗句与色彩词的关联类型。
 * 优先级：
 *   1. 数据库显式字段 mention_type（'direct'/'indirect'）— 经人工严格审核
 *   2. 自动检测：仅当 color_sentence 或 full_text 原文中完整包含色彩名称才算 direct
 * 后人注解、笺释、引申解读一律归为「文化解读」。
 */
function getColorMentionType(
  colorName: string,
  colorSentence: string | null,
  fullText: string | null,
  explicitType?: string | null,
): 'direct' | 'indirect' {
  // 数据库已有人工审核结果，直接采用
  if (explicitType === 'direct') return 'direct';
  if (explicitType === 'indirect') return 'indirect';
  // 无显式覆盖时，做严格文本匹配
  const text = `${colorSentence || ''}${fullText || ''}`;
  if (!text.trim() || !colorName.trim()) return 'indirect';
  return text.includes(colorName) ? 'direct' : 'indirect';
}
const TRADITIONAL_PALETTES: Record<string, string[]> = {
  '红色系': ['黛', '墨', '月白', '金', '朱'],
  '蓝色系': ['朱砂', '金', '月白', '赭石', '竹青'],
  '绿色系': ['月白', '赭石', '金', '朱', '黛'],
  '黄色系': ['黛', '朱', '竹青', '月白', '石青'],
  '白色系': ['黛', '鸦青', '赭石', '墨', '朱砂'],
  '黑色系': ['月白', '金', '朱砂', '赭石', '竹青'],
  '青色系': ['朱砂', '金', '月白', '赭石', '胭脂'],
  '紫色系': ['金', '月白', '黛', '赭石', '墨'],
};

/**
 * 推断诗句中色彩词的语义类型（重点1：同色多义对照）
 * 依据：imagery_category（物象分类）与 emotion_tags（情感氛围）
 *   - 自然物象 / 水文意象 / 天象意象 → 实景
 *   - 人物意象 / 建筑意象 / 器物意象 → 借代
 *   - 意境 / 情感氛围 → 情感象征
 *   - 其他（如玉石、植物）→ 典故引申
 */
export default function ColorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, lang } = useLang();
  const isChineseLang = lang === 'zh-CN' || lang === 'zh-TW';

  const [color, setColor] = useState<Color | null>(null);
  const [poems, setPoems] = useState<Poem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'all' | 'direct' | 'indirect'>('all');
  const [mentionFilter, setMentionFilter] = useState<'direct' | 'indirect' | null>(null);
  const [poemSortMode, setPoemSortMode] = useState<'famous' | 'dynasty'>('famous');
  const [hasLoadedAll, setHasLoadedAll] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadedCount, setLoadedCount] = useState(0);
  const [totalPoemCount, setTotalPoemCount] = useState<number>(0);
  const [displayCount, setDisplayCount] = useState<number>(12);
  const [fullPage, setFullPage] = useState<number>(1);
  const [isFavorited, setIsFavorited] = useState(false);
  const [favoriteId, setFavoriteId] = useState<string | null>(null);
  const [paletteColors, setPaletteColors] = useState<Color[]>([]);
  const [interpretations, setInterpretations] = useState<ColorInterpretation[]>([]);
  const [showContrast, setShowContrast] = useState(false);
  const [contrastView, setContrastView] = useState<'text' | 'radial'>('text');
  const [contrastGroupMode, setContrastGroupMode] = useState<'aspect' | 'dynasty'>('aspect');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [expandedEvidence, setExpandedEvidence] = useState<Record<string, boolean>>({});
  const [expandedStories, setExpandedStories] = useState<Record<string, boolean>>({});

  // 展开更多诗词时的过渡加载状态（配合古风加载界面，避免渲染卡顿）
  const [isExpanding, startExpand] = useTransition();

  // 点击「加载全部诗词」：批量分批拉取该色彩在库中的全部诗词（例如碧绿6688首），并展示古风进度条
  const loadAll = useCallback(async () => {
    if (!color?.id || loadingAll) return;
    setLoadingAll(true);
    setLoadProgress(0);
    setLoadedCount(0);
    try {
      const targetTotal = totalPoemCount > 0 ? totalPoemCount : 1000;
      const BATCH_SIZE = 1000;
      let allRows: Poem[] = [];
      let from = 0;

      while (true) {
        const { data, error } = await supabase
          .from('poems')
          .select('*')
          .eq('color_id', color.id)
          .range(from, from + BATCH_SIZE - 1);

        if (error || !data || data.length === 0) break;
        allRows = allRows.concat(data as Poem[]);
        setLoadedCount(allRows.length);
        const progress = Math.min(99, Math.round((allRows.length / targetTotal) * 100));
        setLoadProgress(progress);
        if (data.length < BATCH_SIZE) break;
        from += BATCH_SIZE;
      }

      setLoadProgress(100);
      const all = allRows;
      const colorName = color?.name || '';
      const direct = all.filter(p => getColorMentionType(colorName, p.color_sentence as string | null, p.full_text as string | null, p.mention_type as string | null) === 'direct');
      const indirect = all.filter(p => getColorMentionType(colorName, p.color_sentence as string | null, p.full_text as string | null, p.mention_type as string | null) === 'indirect');
      
      // 调取海量诗卷完毕后，在加载遮罩停留 1.6 秒（展示 100% 进度与典籍整理就绪动效），给主线程充足缓冲时间，避免展开后卡顿
      window.setTimeout(() => {
        setPoems([...direct, ...indirect]);
        setHasLoadedAll(true);
        setFullPage(1);
        setDisplayCount(24);
        setLoadingAll(false);
      }, 1600);
    } catch (e) {
      console.error('Failed to load all poems:', e);
      setLoadingAll(false);
    }
  }, [color, loadingAll, totalPoemCount]);

  // 收起为精选模式
  const collapseToCurated = useCallback(() => {
    setHasLoadedAll(false);
    setFullPage(1);
  }, []);

  const loadColor = useCallback(async () => {
    if (!id) return;
    setLoading(true);

    // 解码 URL 参数（支持数字 ID 如 /color/103、UUID 或中文名称如 /color/月白）
    const decoded = decodeURIComponent(id).trim();
    const isNumeric = /^\d+$/.test(decoded);
    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded);

    // 先通过数字 id、UUID 或 name 查到色彩记录
    let query = supabase.from('colors').select('*');
    if (isNumeric || isUUID) {
      query = query.eq('id', decoded);
    } else {
      query = query.eq('name', decoded);
    }
    const { data: colorData } = await query.maybeSingle();

    // 如果通过名称或别名未查到，尝试模糊匹配色彩名称
    let finalColor = colorData;
    if (!finalColor && !isNumeric && !isUUID) {
      const { data: fuzzy } = await supabase.from('colors').select('*').ilike('name', `%${decoded}%`).limit(1);
      if (fuzzy && fuzzy.length > 0) finalColor = fuzzy[0];
    }

    // 用实际色彩 id 加载关联诗词（准确统计真实诗词总量，首屏取 120 首高知名度经典名句，点击「加载全部诗词」再取全量）
    const colorId = finalColor?.id;
    let exactPoemCount = 0;
    if (colorId) {
      const { count } = await supabase
        .from('poems')
        .select('*', { count: 'exact', head: true })
        .eq('color_id', colorId);
      exactPoemCount = count ?? 0;
      setTotalPoemCount(exactPoemCount);
    }

    const { data: poemData } = colorId
      ? await supabase.from('poems').select('*').eq('color_id', colorId).order('created_at', { ascending: true }).limit(60)
      : { data: null };

    if (finalColor) {
      setColor(finalColor);
      // 加载推荐配色（排除自身）
      const palette = TRADITIONAL_PALETTES[finalColor.color_family] || [];
      if (palette.length > 0) {
        const { data: paletteData } = await supabase
          .from('colors')
          .select('*')
          .in('name', palette)
          .neq('id', finalColor.id)
          .limit(5);
        setPaletteColors(Array.isArray(paletteData) ? paletteData : []);
      }
      // 重点2：加载多释义并列数据
      const { data: interpData } = await supabase
        .from('color_interpretations')
        .select('*')
        .eq('color_id', finalColor.id)
        .order('sort_order', { ascending: true });
      setInterpretations(Array.isArray(interpData) ? interpData : []);
    }

    if (poemData) {
      const allPoems = Array.isArray(poemData) ? poemData : [];
      const colorName = finalColor?.name || '';
      // 区分直接提及与文化解读
      const direct = allPoems.filter(p => getColorMentionType(colorName, p.color_sentence as string | null, p.full_text as string | null, p.mention_type as string | null) === 'direct');
      const indirect = allPoems.filter(p => getColorMentionType(colorName, p.color_sentence as string | null, p.full_text as string | null, p.mention_type as string | null) === 'indirect');
      
      // 合并并存储预览列表（首屏展示精选经典名句）
      setPoems([...direct, ...indirect]);
      setHasLoadedAll(false);
      setFullPage(1);
      setDisplayCount(12);
    }

    // 检查收藏状态（使用实际 colorId）
    if (user && colorId) {
      const { data: favData } = await supabase
        .from('favorites')
        .select('id')
        .eq('user_id', user.id)
        .eq('color_id', colorId)
        .eq('favorite_type', 'color')
        .maybeSingle();
      if (favData) {
        setIsFavorited(true);
        setFavoriteId(favData.id);
      }
    }

    setLoading(false);
  }, [id, user]);

  useEffect(() => {
    loadColor();
  }, [loadColor]);

  const toggleFavorite = async () => {
    if (!user) {
      toast.error(t('loginRequired'), {
        action: { label: t('navLogin'), onClick: () => navigate('/login') }
      });
      return;
    }
    if (!color) return;

    if (isFavorited && favoriteId) {
      const { error } = await supabase.from('favorites').delete().eq('id', favoriteId);
      if (!error) {
        setIsFavorited(false);
        setFavoriteId(null);
        toast.success(t('removeBtn'));
      }
    } else {
      const { data, error } = await supabase
        .from('favorites')
        .insert({ user_id: user.id, color_id: color.id, favorite_type: 'color' })
        .select('id')
        .maybeSingle();
      if (!error && data) {
        setIsFavorited(true);
        setFavoriteId(data.id);
        toast.success(t('favoriteSuccess'));
      }
    }
  };

  const copyHex = () => {
    if (color && color.hex_value) {
      const hex = color.hex_value.toUpperCase();
      navigator.clipboard.writeText(hex);
      toast.success(`${t('copyBtn')} ${hex}`);
    }
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="max-w-5xl mx-auto px-4 md:px-8 py-8 md:py-12">
          <Skeleton className="bg-muted h-6 w-24 mb-8" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <Skeleton className="bg-muted h-64 rounded-xl" />
            <div className="space-y-4">
              <Skeleton className="bg-muted h-8 w-32" />
              <Skeleton className="bg-muted h-4 w-full" />
              <Skeleton className="bg-muted h-4 w-full" />
              <Skeleton className="bg-muted h-4 w-3/4" />
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (!color) {
    return (
      <MainLayout>
        <div className="max-w-5xl mx-auto px-4 md:px-8 py-16 text-center">
          <p className="text-muted-foreground font-song">{t('colorNotFound')}</p>
          <Button variant="outline" onClick={() => navigate('/search')} className="mt-4 font-song">
            {t('backToSearch')}
          </Button>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-8 md:py-12">
        {/* 返回按钮 */}
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6 font-song"
        >
          <ChevronLeft className="w-4 h-4" />
          {t('back')}
        </button>

        {/* 色彩主信息 */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-8 mb-10">
          {/* 色块 */}
          <div className="md:col-span-2">
            <InkClickWrapper className="rounded-xl overflow-hidden shadow-ink">
              <div
                className="w-full aspect-square"
                style={{ backgroundColor: color.hex_value }}
              />
            </InkClickWrapper>
          </div>

          {/* 色彩信息 */}
          <div className="md:col-span-3 flex flex-col">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h1 className="text-4xl md:text-5xl font-kai font-bold text-foreground">{getColorDisplayName(color.name, isChineseLang)}</h1>
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="secondary" className="font-song text-xs">{getColorFamilyLabel(color.color_family, t)}</Badge>
                  {color.emotion_tags.slice(0, 3).map(tag => (
                    <Badge key={tag} variant="outline" className="font-song text-xs">{getEmotionLabel(tag, t)}</Badge>
                  ))}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={toggleFavorite}
                className={cn('gap-2 font-song flex-shrink-0', isFavorited && 'border-zheshi text-zheshi')}
              >
                <Heart className={cn('w-4 h-4', isFavorited && 'fill-zheshi')} />
                {isFavorited ? t('favorited') : t('favorite')}
              </Button>
            </div>

            {/* RGB & HEX */}
            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="p-3 rounded-lg bg-muted/40 border border-border">
                <p className="text-xs text-muted-foreground font-song mb-1">{t('hexLabel')}</p>
                <div className="flex items-center gap-2">
                  <code className="text-sm font-mono text-foreground font-semibold">
                    {color.hex_value ? color.hex_value.toUpperCase() : ''}
                  </code>
                  <button type="button" onClick={copyHex}>
                    <Copy className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground transition-colors" />
                  </button>
                </div>
              </div>
              <div className="p-3 rounded-lg bg-muted/40 border border-border">
                <p className="text-xs text-muted-foreground font-song mb-1">RGB</p>
                <code className="text-sm font-mono text-foreground font-semibold">
                  {color.rgb_r}, {color.rgb_g}, {color.rgb_b}
                </code>
              </div>
            </div>

            {/* 文化解读摘要 */}
            {color.cultural_interpretation && (
              <p className="text-sm text-muted-foreground font-song leading-relaxed line-clamp-4">
                {color.cultural_interpretation}
              </p>
            )}
          </div>
        </div>

        {/* 详细信息标签页 */}
        <Tabs defaultValue="poems" className="mt-8">
          <TabsList className="bg-muted/40 mb-6 flex-wrap h-auto">
            <TabsTrigger value="poems" className="font-song">
              {t('poemsCollection')} ({totalPoemCount > 0 ? totalPoemCount.toLocaleString() : poems.length})
            </TabsTrigger>
            <TabsTrigger value="imagery" className="font-song">
              {t('imageryTab')}
            </TabsTrigger>
            <TabsTrigger value="contrast" className="font-song">
              {t('contrastTab')}
            </TabsTrigger>
            <TabsTrigger value="interp" className="font-song">
              {t('interpTab')}
            </TabsTrigger>
            <TabsTrigger value="academic" className="font-song">{t('academicTab')}</TabsTrigger>
            <TabsTrigger value="culture" className="font-song">{t('cultureTab')}</TabsTrigger>
            <TabsTrigger value="palette" className="font-song">{t('paletteTab')}</TabsTrigger>
          </TabsList>

          {/* 诗词集锦 */}
          <TabsContent value="poems" className="space-y-5 relative">
            {loadingAll && (
              <LoadingProgressOverlay
                progress={loadProgress}
                loadedCount={loadedCount}
                totalCount={totalPoemCount}
                colorName={color.name}
              />
            )}
            {poems.length === 0 ? (
              <p className="text-muted-foreground font-song text-sm py-8 text-center">{t('noPoems')}</p>
            ) : (
              <>
                {/* 模式切换 + 排序切换 + 提及类型筛选 */}
                <div id="poems-control-panel" className="flex flex-col gap-3 border border-primary/20 bg-primary/[0.03] rounded-lg p-4">
                  {/* 第一行：精选/全量模式提示 + 顶部调取全量/收起精选操作 + 排序切换 */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/40">
                    <div className="text-xs font-song text-muted-foreground flex items-center gap-2 flex-wrap">
                      <span className="text-base">📜</span>
                      {!hasLoadedAll ? (
                        <span>
                          {isChineseLang
                            ? `【精选名篇模式】当前完整呈现 ${poems.length} 首高知名度名篇 · 典籍收录总量 ${totalPoemCount > 0 ? totalPoemCount.toLocaleString() : poems.length} 首`
                            : `Curated Selection: Showing ${poems.length} verses · Total in classics: ${totalPoemCount.toLocaleString()}`}
                        </span>
                      ) : (
                        <span>
                          {isChineseLang
                            ? `【全量典籍模式】已调取全量 ${poems.length.toLocaleString()} 首咏色诗词 · 顺畅分页浏览`
                            : `Full Archive: ${poems.length.toLocaleString()} verses loaded · Smooth pagination`}
                        </span>
                      )}
                    </div>

                    {/* 顶部核心交互区：就地调取全量 / 就地收起精选 + 排序切换 */}
                    <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                      {!hasLoadedAll ? (
                        <Button
                          disabled={loadingAll}
                          onClick={loadAll}
                          size="sm"
                          className="font-song text-xs gap-1.5 h-8 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
                        >
                          <BookText className="w-3.5 h-3.5" />
                          {isChineseLang
                            ? `调取完整诗词数据（${totalPoemCount > 0 ? totalPoemCount.toLocaleString() : '全部'}首）`
                            : `Load Complete (${totalPoemCount.toLocaleString()})`}
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          onClick={collapseToCurated}
                          size="sm"
                          className="font-song text-xs gap-1.5 h-8 border-primary/40 text-primary hover:bg-primary/10"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                          {isChineseLang ? '收起为精选模式' : 'Collapse to Curated'}
                        </Button>
                      )}

                      {/* 朝代 / 热度 排序切换 */}
                      <div className="flex items-center gap-1 bg-background/80 p-0.5 rounded-lg border border-border/60">
                        <button
                          type="button"
                          onClick={() => setPoemSortMode('famous')}
                          className={cn(
                            'px-2.5 py-1 rounded text-xs font-song transition-all',
                            poemSortMode === 'famous'
                              ? 'bg-primary text-primary-foreground font-medium shadow-sm'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {isChineseLang ? '热度排序' : 'By Fame'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPoemSortMode('dynasty')}
                          className={cn(
                            'px-2.5 py-1 rounded text-xs font-song transition-all',
                            poemSortMode === 'dynasty'
                              ? 'bg-primary text-primary-foreground font-medium shadow-sm'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {isChineseLang ? '朝代排序' : 'Chronological'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 第二行：提及类型说明 + 互斥筛选 */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div className="text-xs font-song text-muted-foreground leading-relaxed flex items-center gap-2 flex-wrap">
                      <span className="text-base shrink-0">📜</span>
                      <span>{t('mentionTypeDesc')}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <label className="flex items-center gap-1.5 cursor-pointer group">
                        <input
                          type="checkbox"
                          className="w-3.5 h-3.5 accent-emerald-600 cursor-pointer"
                          checked={filterType === 'direct'}
                          onChange={(e) => { if (e.target.checked) setFilterType('direct'); else setFilterType('all'); }}
                        />
                        <span className="text-xs font-song text-foreground group-hover:text-emerald-600 transition-colors">
                          <span className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 px-1.5 rounded text-[10px] font-kai mr-1">{t('directMention')}</span>
                          {t('directMention')}
                        </span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer group">
                        <input
                          type="checkbox"
                          className="w-3.5 h-3.5 accent-amber-600 cursor-pointer"
                          checked={filterType === 'indirect'}
                          onChange={(e) => { if (e.target.checked) setFilterType('indirect'); else setFilterType('all'); }}
                        />
                        <span className="text-xs font-song text-foreground group-hover:text-amber-600 transition-colors">
                          <span className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 px-1.5 rounded text-[10px] font-kai mr-1">{t('culturalInterp')}</span>
                          {t('culturalInterp')}
                        </span>
                      </label>
                    </div>
                  </div>
                </div>

                {(() => {
                  const filteredList = poems.filter(poem => {
                    const mt = getColorMentionType(color.name, poem.color_sentence as string | null, poem.full_text as string | null, poem.mention_type as string | null);
                    return filterType === 'all' || filterType === mt;
                  });
                  const sortedList = [...filteredList].sort((a, b) => {
                    const aDirect = getColorMentionType(color.name, a.color_sentence as string | null, a.full_text as string | null, a.mention_type as string | null) === 'direct';
                    const bDirect = getColorMentionType(color.name, b.color_sentence as string | null, b.full_text as string | null, b.mention_type as string | null) === 'direct';
                    if (poemSortMode === 'famous') {
                      const d = poemFameScore(b, bDirect) - poemFameScore(a, aDirect);
                      if (d !== 0) return d;
                      return getDynastyOrder(a.dynasty) - getDynastyOrder(b.dynasty);
                    }
                    if (aDirect !== bDirect) return aDirect ? -1 : 1;
                    return getDynastyOrder(a.dynasty) - getDynastyOrder(b.dynasty);
                  });

                  const FULL_PAGE_SIZE = 30;
                  const totalCount = sortedList.length;
                  const totalPages = Math.max(1, Math.ceil(totalCount / FULL_PAGE_SIZE));
                  // 精选模式完整展示精选名篇，卡片实际数量与标注文案严格 100% 对齐！
                  // 全量模式采用顺畅古风分页（每页30首），从根本上避免数千条 DOM 导致浏览器卡死
                  const visibleList = hasLoadedAll
                    ? sortedList.slice((fullPage - 1) * FULL_PAGE_SIZE, fullPage * FULL_PAGE_SIZE)
                    : sortedList;

                  const renderPagination = () => {
                    if (!hasLoadedAll || totalPages <= 1) return null;
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-muted/20 border border-border/60 text-xs font-song my-2">
                        <div className="text-muted-foreground">
                          {isChineseLang ? (
                            <span>
                              已调取全部 <strong className="text-foreground font-mono font-medium">{totalCount.toLocaleString()}</strong> 首诗词 · 每页 {FULL_PAGE_SIZE} 首 · 第 <strong className="text-primary font-mono font-medium">{fullPage}</strong> / {totalPages} 页
                            </span>
                          ) : (
                            <span>Total {totalCount.toLocaleString()} poems · Page {fullPage} of {totalPages}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={fullPage <= 1}
                            onClick={() => {
                              setFullPage(1);
                              document.getElementById('poems-control-panel')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className="h-7 px-2 text-xs font-song"
                          >
                            {isChineseLang ? '首页' : 'First'}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={fullPage <= 1}
                            onClick={() => {
                              setFullPage(p => Math.max(1, p - 1));
                              document.getElementById('poems-control-panel')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className="h-7 px-2 text-xs font-song"
                          >
                            <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
                            {isChineseLang ? '上一页' : 'Prev'}
                          </Button>
                          <span className="px-2 py-0.5 bg-background rounded border text-xs font-mono font-medium">
                            {fullPage} / {totalPages}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={fullPage >= totalPages}
                            onClick={() => {
                              setFullPage(p => Math.min(totalPages, p + 1));
                              document.getElementById('poems-control-panel')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className="h-7 px-2 text-xs font-song"
                          >
                            {isChineseLang ? '下一页' : 'Next'}
                            <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={fullPage >= totalPages}
                            onClick={() => {
                              setFullPage(totalPages);
                              document.getElementById('poems-control-panel')?.scrollIntoView({ behavior: 'smooth' });
                            }}
                            className="h-7 px-2 text-xs font-song"
                          >
                            {isChineseLang ? '末页' : 'Last'}
                          </Button>
                        </div>
                      </div>
                    );
                  };

                  return (
                    <>
                    {/* 顶部翻页控制器（全量模式可见） */}
                    {renderPagination()}
                    {visibleList.map((poem) => {
                  const mentionType = getColorMentionType(
                    color.name,
                    poem.color_sentence as string | null,
                    poem.full_text as string | null,
                    poem.mention_type as string | null,
                  );
                  return (
                <div key={poem.id} className="card-rice-paper p-5 md:p-6 animate-fade-in relative overflow-hidden bg-seal-text" data-seal={poem.dynasty}>
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div>
                      <Link
                        to={`/poem/${poem.id}`}
                        className="font-kai text-base md:text-lg font-semibold text-primary hover:underline"
                      >
                        《{poem.poem_title}》
                      </Link>
                      <p className="text-sm text-muted-foreground font-song mt-0.5">
                        {getDynastyLabel(poem.dynasty, t)} ·{' '}
                        <Link
                          to={`/poet/${encodeURIComponent(poem.poet)}`}
                          className="hover:text-primary hover:underline transition-colors"
                        >
                          {poem.poet}
                        </Link>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0 flex-wrap justify-end">
                      {/* 色彩关联类型标注 */}
                      {mentionType === 'direct' ? (
                        <span className="bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 px-2 py-0.5 rounded text-[10px] font-kai whitespace-nowrap">
                          {t('directMention')}
                        </span>
                      ) : (
                        <span className="bg-amber-500/12 text-amber-700 dark:text-amber-400 border border-amber-500/25 px-2 py-0.5 rounded text-[10px] font-kai whitespace-nowrap">
                          {t('culturalInterp')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 含色彩的单句 — 可点击进入诗词详情 */}
                  <Link
                    to={`/poem/${poem.id}`}
                    className="flex items-start gap-2 mb-3 group"
                  >
                    <div
                      className="w-3 h-3 rounded-full flex-shrink-0 mt-1 ring-1 ring-border/80 shrink-0"
                      style={{ backgroundColor: color.hex_value }}
                    />
                    <p className="text-sm md:text-base font-kai text-primary font-medium leading-relaxed group-hover:underline underline-offset-2">
                      「<HighlightedSentence text={poem.color_sentence} keyword={color.name} hex={color.hex_value} />」
                    </p>
                  </Link>
                  <p className="text-[10px] text-muted-foreground/60 font-song mb-2 ml-5">
                    {isChineseLang ? '点击诗句查看全诗注释与赏析 →' : 'Click to read full poem & analysis →'}
                  </p>
                  {/* 文化解读免责说明 */}
                  {mentionType === 'indirect' && (
                    <div className="ml-5 mb-2 p-2 rounded bg-amber-500/8 border border-amber-500/20">
                      <p className="text-[10px] text-amber-700/80 dark:text-amber-400/80 font-song italic">
                        {t('culturalWarning')}
                      </p>
                      {poem.basis && (
                        <p className="text-[10px] text-amber-700/70 dark:text-amber-400/70 font-song mt-1 leading-relaxed">
                          <span className="font-semibold">{t('basisLabel')}：</span>{poem.basis}
                        </p>
                      )}
                    </div>
                  )}

                  {/* 详细信息 */}
                  <div className="space-y-2 mt-4 pt-4 border-t border-border/60">
                    {/* 色彩意象：统一合并注释与色彩含义为一组学术解读（去重） */}
                    {(() => {
                      const ann = poem.annotation?.trim();
                      const meaning = poem.color_meaning?.trim();
                      // 若两者内容实质相同（去除首尾空白与常见标点后），仅保留一次，避免重复展示
                      const normalize = (s: string) => s.replace(/[\s，。；：、,.;:]/g, '');
                      const isDuplicate = !!ann && !!meaning && normalize(ann) === normalize(meaning);
                      const displayText = ann || meaning;
                      if (!displayText) return null;
                      return (
                        <div className="p-3 rounded-lg bg-primary/5 border border-primary/20">
                          <p className="text-xs font-kai font-semibold text-primary mb-2 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                            {isChineseLang ? '色彩意象' : t('colorMeaning')}
                          </p>
                          <div className="space-y-1.5">
                            <p className="text-xs text-muted-foreground font-song leading-relaxed">{displayText}</p>
                            {!isDuplicate && meaning && (
                              <p className="text-xs text-muted-foreground font-song leading-relaxed">{meaning}</p>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                    {poem.creation_background && (
                      <div>
                        <p className="mb-1 flex items-center gap-1.5 font-song text-xs font-semibold text-muted-foreground">
                          {t('creationBackground')}
                          {poem.background_source && (
                            <span className="rounded bg-muted px-1.5 py-px text-[10px] font-normal text-muted-foreground/70">
                              {isChineseLang ? '来源：' : 'Source: '}{poem.background_source}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted-foreground font-song leading-relaxed">{poem.creation_background}</p>
                      </div>
                    )}
                    {poem.season && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <span className="text-xs text-muted-foreground font-song">{isChineseLang ? '时节：' : 'Season: '}</span>
                        <Badge variant="outline" className="text-xs font-song py-0 bg-primary/5 text-primary">{getSeasonLabel(poem.season, t)}</Badge>
                      </div>
                    )}
                    {poem.region && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <span className="text-xs text-muted-foreground font-song">{isChineseLang ? '地域：' : 'Region: '}</span>
                        <Badge variant="outline" className="text-xs font-song py-0 bg-muted/50">{getRegionLabel(poem.region, t)}</Badge>
                      </div>
                    )}
                    {poem.emotion_tags && poem.emotion_tags.length > 0 && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <span className="text-xs text-muted-foreground font-song">{t('emotion')}：</span>
                        {poem.emotion_tags.map(tag => (
                          <Badge key={tag} variant="outline" className="text-xs font-song py-0">{getEmotionLabel(tag, t)}</Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                  );
                    })}

                    {/* 底部翻页控制器（全量模式可见） */}
                    {renderPagination()}

                    {/* 底部辅助操作区：未调取时显示调取按键，已调取时显示收起按键 */}
                    {!hasLoadedAll ? (
                      <div className="flex flex-col items-center gap-3 pt-6 pb-3 border-t border-border/40 mt-4 bg-muted/20 p-5 rounded-xl border border-dashed border-primary/30">
                        <div className="text-center space-y-1">
                          <p className="text-sm font-kai font-semibold text-foreground">
                            {isChineseLang
                              ? `典籍共收录 ${totalPoemCount > 0 ? totalPoemCount.toLocaleString() : '数千'} 首咏「${color.name}」诗词`
                              : `Total ${totalPoemCount > 0 ? totalPoemCount.toLocaleString() : 'thousands'} poems for "${color.name}" in classics`}
                          </p>
                          <p className="text-xs text-muted-foreground font-song">
                            {isChineseLang
                              ? `当前精选呈现 ${visibleList.length} 首名家代表作。亦可在上方控制栏或此处一键调取历史文献全量篇目`
                              : 'Curated selection shown. You can also load the entire collection above or below.'}
                          </p>
                        </div>
                        <Button
                          disabled={loadingAll}
                          onClick={loadAll}
                          className="font-song text-xs gap-2 h-10 px-6 shadow-sm hover:shadow transition-all"
                        >
                          <BookText className="w-4 h-4" />
                          {isChineseLang
                            ? `调取完整诗词数据（全部 ${totalPoemCount > 0 ? totalPoemCount.toLocaleString() : ''} 首）`
                            : `Load Complete Collection (${totalPoemCount > 0 ? totalPoemCount.toLocaleString() : ''} Poems)`}
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center pt-4 pb-2">
                        <Button
                          variant="outline"
                          onClick={collapseToCurated}
                          className="font-song text-xs gap-1.5 h-9 border-primary/40 text-primary hover:bg-primary/10"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                          {isChineseLang ? '收起为精选模式' : 'Collapse to Curated'}
                        </Button>
                      </div>
                    )}

                    {/* 筛选后无结果提示 */}
                    {filterType !== 'all' && totalCount === 0 && (
                      <div className="py-8 text-center">
                        <p className="text-muted-foreground font-song text-sm">
                          {t('noFilterResult')}「{filterType === 'direct' ? t('directMention') : t('culturalInterp')}」
                        </p>
                        <button type="button" onClick={() => setFilterType('all')}
                          className="mt-2 text-xs text-primary font-song underline">
                          {t('showAll')}
                        </button>
                      </div>
                    )}
                    </>
                  );
                })()}
              </>
            )}
          </TabsContent>

          {/* 主要意象 · 树状图 */}
          <TabsContent value="imagery" className="space-y-5">
            {(() => {
              const items = buildImageryItems(poems);
              return (
                <div className="card-rice-paper p-5 md:p-6">
                  <h3 className="font-kai text-base font-semibold text-foreground mb-1 flex items-center gap-2">
                    <Network className="w-4 h-4 text-primary" />
                    {t('imageryTitle')}
                  </h3>
                  <p className="text-xs text-muted-foreground font-song mb-4 leading-relaxed">
                    {t('imageryDesc')}
                  </p>
                  <ImageryTreeChart color={color} items={items} />
                </div>
              );
            })()}
          </TabsContent>

          {/* 多句对照：文字对照与放射图谱两种方式并列同一模块，初始收起 */}
          <TabsContent value="contrast" className="space-y-5">
            {(() => {
              // 扩充多句对照收录池：最多聚合 24 首经典名句，保证诗人多样性（同一诗人最多2首）
              const seenAuthors = new Map<string, number>();
              const sortedByQuality = [...poems].sort((a, b) => {
                const hasMeaningA = a.color_meaning ? 1 : 0;
                const hasMeaningB = b.color_meaning ? 1 : 0;
                if (hasMeaningA !== hasMeaningB) return hasMeaningB - hasMeaningA;
                return poemFameScore(b) - poemFameScore(a);
              });

              const contrastCandidates: Array<{ poem: Poem; aspect: AspectType }> = [];
              for (const p of sortedByQuality) {
                if (!p.color_sentence) continue;
                const authorCount = seenAuthors.get(p.poet) || 0;
                if (authorCount >= 2) continue;
                seenAuthors.set(p.poet, authorCount + 1);
                contrastCandidates.push({ poem: p, aspect: inferColorAspect(p) });
                if (contrastCandidates.length >= 24) break;
              }

              if (contrastCandidates.length < 2) {
                return (
                  <div className="card-rice-paper p-8 text-center">
                    <Layers className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
                    <p className="text-muted-foreground font-song text-sm">{t('noContrastData')}</p>
                  </div>
                );
              }

              // 结构化分组整理（按表意意向 或 朝代时序）
              type GroupItem = { key: string; label: string; count: number; items: typeof contrastCandidates };
              const groupedData: GroupItem[] = [];

              if (contrastGroupMode === 'aspect') {
                const aspectBuckets: Record<string, typeof contrastCandidates> = {};
                contrastCandidates.forEach(c => {
                  if (!aspectBuckets[c.aspect]) aspectBuckets[c.aspect] = [];
                  aspectBuckets[c.aspect].push(c);
                });
                ASPECT_ORDER.forEach(asp => {
                  const items = aspectBuckets[asp] || [];
                  if (items.length > 0) {
                    const meta = ASPECT_META[asp];
                    groupedData.push({
                      key: asp,
                      label: `${t(meta.i18nKey)}`,
                      count: items.length,
                      items,
                    });
                  }
                });
              } else {
                // 按朝代粗粒度归组
                const DYNASTY_GROUPS = [
                  { key: 'tang', label: '唐代 · 盛唐气象', match: ['唐', '五代'] },
                  { key: 'song', label: '宋代 · 词境雅韵', match: ['宋', '南宋', '北宋'] },
                  { key: 'early', label: '先秦两汉魏晋 · 古朴溯源', match: ['先秦', '汉', '魏晋', '三国', '南北朝', '隋'] },
                  { key: 'late', label: '元明清 · 承继流变', match: ['元', '明', '清'] },
                ];
                DYNASTY_GROUPS.forEach(grp => {
                  const items = contrastCandidates.filter(c =>
                    grp.match.some(m => (c.poem.dynasty || '').includes(m))
                  );
                  if (items.length > 0) {
                    groupedData.push({
                      key: grp.key,
                      label: grp.label,
                      count: items.length,
                      items,
                    });
                  }
                });
                // 未归入上述朝代的归为其他
                const remaining = contrastCandidates.filter(c =>
                  !DYNASTY_GROUPS.some(g => g.match.some(m => (c.poem.dynasty || '').includes(m)))
                );
                if (remaining.length > 0) {
                  groupedData.push({
                    key: 'other',
                    label: '其他历代名作',
                    count: remaining.length,
                    items: remaining,
                  });
                }
              }

              return (
                <div className="card-rice-paper p-5 md:p-6">
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                    <div className="min-w-0">
                      <h3 className="font-kai text-base font-semibold text-foreground mb-1 flex items-center gap-2">
                        <Layers className="w-4 h-4 text-primary" />
                        {t('contrastTitle')}
                        <Badge variant="outline" className="font-song text-xs text-primary border-primary/40 bg-primary/5">
                          收录精选 {contrastCandidates.length} 篇名句
                        </Badge>
                      </h3>
                      <p className="text-xs text-muted-foreground font-song leading-relaxed">
                        {t('contrastDesc')} 支持按意象语义或朝代流变进行结构化分层审阅。
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowContrast(!showContrast)}
                      className="font-song flex-shrink-0"
                    >
                      {showContrast ? t('collapse') : t('expand')}
                      <ChevronDown className={cn('w-3.5 h-3.5 ml-1 transition-transform', showContrast && 'rotate-180')} />
                    </Button>
                  </div>

                  {showContrast && (
                    <div className="mt-4 space-y-4 animate-fade-in">
                      {/* 顶栏控制：展示形态切换 + 结构化分组模式切换 */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-border/40">
                        {/* 视图切换 */}
                        <div className="inline-flex items-center rounded-lg border border-border bg-muted/30 p-0.5">
                          <button
                            type="button"
                            onClick={() => setContrastView('text')}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-song transition-all',
                              contrastView === 'text'
                                ? 'bg-card text-foreground shadow-sm border border-border/60 font-medium'
                                : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            <ScrollText className="w-3.5 h-3.5" />
                            {t('contrastTextView')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setContrastView('radial')}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-song transition-all',
                              contrastView === 'radial'
                                ? 'bg-card text-foreground shadow-sm border border-border/60 font-medium'
                                : 'text-muted-foreground hover:text-foreground',
                            )}
                          >
                            <Network className="w-3.5 h-3.5" />
                            {t('contrastRadialView')}
                          </button>
                        </div>

                        {/* 分组整理模式切换（仅文字对照模式下） */}
                        {contrastView === 'text' && (
                          <div className="flex items-center gap-1.5 text-xs font-song">
                            <span className="text-muted-foreground">整理维度：</span>
                            <button
                              type="button"
                              onClick={() => setContrastGroupMode('aspect')}
                              className={cn(
                                'px-2.5 py-1 rounded-md transition-all border',
                                contrastGroupMode === 'aspect'
                                  ? 'bg-primary text-primary-foreground border-primary font-medium shadow-sm'
                                  : 'border-border text-muted-foreground hover:text-foreground'
                              )}
                            >
                              按表意意向
                            </button>
                            <button
                              type="button"
                              onClick={() => setContrastGroupMode('dynasty')}
                              className={cn(
                                'px-2.5 py-1 rounded-md transition-all border',
                                contrastGroupMode === 'dynasty'
                                  ? 'bg-primary text-primary-foreground border-primary font-medium shadow-sm'
                                  : 'border-border text-muted-foreground hover:text-foreground'
                              )}
                            >
                              按朝代时序
                            </button>
                          </div>
                        )}
                      </div>

                      {contrastView === 'text' ? (
                        /* ── 文字对照：结构化分组折叠组织 ── */
                        <div className="space-y-4">
                          {groupedData.map((group, gIdx) => {
                            // 默认展开前2组
                            const isExpanded = expandedGroups[group.key] ?? (gIdx < 2);
                            return (
                              <div key={group.key} className="rounded-xl border border-border/70 overflow-hidden bg-card/40">
                                {/* 分组标题栏 */}
                                <button
                                  type="button"
                                  onClick={() => setExpandedGroups(prev => ({ ...prev, [group.key]: !isExpanded }))}
                                  className="w-full flex items-center justify-between p-3.5 bg-muted/25 hover:bg-muted/40 transition-colors text-left"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="font-kai text-sm font-semibold text-foreground">
                                      {group.label}
                                    </span>
                                    <Badge variant="secondary" className="font-song text-[11px] px-1.5 py-0 h-5">
                                      {group.count} 句
                                    </Badge>
                                  </div>
                                  <div className="flex items-center gap-1 text-xs text-muted-foreground font-song">
                                    <span>{isExpanded ? '收起' : '展开'}</span>
                                    <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', isExpanded && 'rotate-180')} />
                                  </div>
                                </button>

                                {/* 分组下诗句列表 */}
                                {isExpanded && (
                                  <div className="p-3 md:p-4 space-y-3 bg-card/60 animate-fade-in border-t border-border/40">
                                    {group.items.map(({ poem, aspect }) => {
                                      const meta = ASPECT_META[aspect];
                                      return (
                                        <div
                                          key={poem.id}
                                          className="rounded-lg border border-border/50 bg-background/80 p-3.5 transition-all hover:border-primary/40 hover:shadow-xs"
                                        >
                                          <div className="flex items-start justify-between gap-2 mb-2">
                                            <Link
                                              to={`/poem/${poem.id}`}
                                              className="font-kai text-sm font-semibold text-primary hover:underline flex-1 min-w-0"
                                            >
                                              「<HighlightedSentence text={poem.color_sentence} keyword={color.name} hex={color.hex_value} />」
                                            </Link>
                                            <span
                                              className="inline-flex items-center rounded-full px-2 py-0.5 font-kai text-[10px] font-medium text-white whitespace-nowrap shrink-0"
                                              style={{ backgroundColor: meta.color }}
                                            >
                                              {t(meta.i18nKey)}
                                            </span>
                                          </div>
                                          <p
                                            className="border-l-2 pl-2 font-song text-[11px] leading-relaxed text-muted-foreground/85"
                                            style={{ borderColor: `${meta.color}66` }}
                                          >
                                            {buildAspectExplanation(poem, color, aspect)}
                                          </p>
                                          <div className="mt-2 flex items-center gap-2 flex-wrap font-song text-[10px] text-muted-foreground/70">
                                            <span>{getDynastyLabel(poem.dynasty, t)} · {poem.poet}</span>
                                            <span>·</span>
                                            <Link to={`/poem/${poem.id}`} className="hover:text-primary underline underline-offset-2">
                                              《{poem.poem_title}》
                                            </Link>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        /* ── 放射状图谱视图：精选前 10 首最具代表性的对照，保持圆环舒朗美观 ── */
                        <ContrastRadialChart
                          color={color}
                          poems={contrastCandidates.slice(0, 10).map(c => c.poem)}
                          onPoemClick={(p) => navigate(`/poem/${p.id}`)}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </TabsContent>

          {/* 多释义并列展示 */}
          <TabsContent value="interp" className="space-y-5">
            {interpretations.length === 0 ? (
              <div className="card-rice-paper p-8 text-center">
                <BookText className="w-8 h-8 text-muted-foreground/40 mx-auto mb-3" />
                <p className="text-muted-foreground font-song text-sm">{t('noInterpData')}</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="card-rice-paper p-5 md:p-6">
                  <h3 className="font-kai text-base font-semibold text-foreground mb-1 flex items-center gap-2">
                    <BookText className="w-4 h-4 text-primary" />
                    {t('interpTitle')}
                  </h3>
                  <p className="text-xs text-muted-foreground font-song leading-relaxed">
                    {t('interpDesc')}
                  </p>
                </div>
                {interpretations.map((it, idx) => {
                  const open = !!expandedEvidence[it.id];
                  return (
                    <div key={it.id} className="card-rice-paper p-5 md:p-6 relative">
                      <div className="flex items-start gap-3">
                        <span className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 text-primary font-kai text-sm font-semibold flex items-center justify-center">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <div className="flex-1 min-w-0">
                          {/* 简要指出 */}
                          <p className="text-sm text-foreground/90 font-song leading-relaxed">
                            {it.interpretation}
                          </p>
                          {it.evidence && (
                            <>
                              <button
                                type="button"
                                onClick={() => setExpandedEvidence(prev => ({ ...prev, [it.id]: !prev[it.id] }))}
                                className="mt-2 inline-flex items-center gap-1 text-xs text-primary font-song hover:underline"
                              >
                                <ChevronDown className={cn('w-3 h-3 transition-transform', open && 'rotate-180')} />
                                {open ? t('hideEvidence') : t('viewEvidence')}
                              </button>
                              {open && (
                                <div className="mt-2 p-2.5 rounded bg-muted/50 border border-border/60 animate-fade-in">
                                  <p className="text-xs font-song leading-relaxed text-muted-foreground">
                                    {buildInterpDetail(it, color)}
                                  </p>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          {/* 学术考据 */}
          <TabsContent value="academic" className="space-y-5">
            {color.ancient_source && (
              <div className="card-rice-paper p-5 md:p-6">
                <h3 className="font-kai text-base font-semibold text-foreground mb-3 flex items-center gap-2">
                  <span className="w-1 h-4 bg-primary rounded-full inline-block" />
                  {t('ancientSource')}
                </h3>
                <p className="text-sm text-foreground/80 font-song leading-relaxed">{color.ancient_source}</p>
              </div>
            )}

            {color.dye_craft && (
              <div className="card-rice-paper p-5 md:p-6">
                <h3 className="font-kai text-base font-semibold text-foreground mb-3 flex items-center gap-2">
                  <span className="w-1 h-4 bg-zheshi rounded-full inline-block" />
                  {t('dyeCraft')}
                </h3>
                <p className="text-sm text-foreground/80 font-song leading-relaxed">{color.dye_craft}</p>
              </div>
            )}

            {color.modern_evidence && (
              <div className="card-rice-paper p-5 md:p-6">
                <h3 className="font-kai text-base font-semibold text-foreground mb-3 flex items-center gap-2">
                  <span className="w-1 h-4 bg-chart-2 rounded-full inline-block" />
                  {t('modernEvidence')}
                </h3>
                <p className="text-sm text-foreground/80 font-song leading-relaxed">{color.modern_evidence}</p>
              </div>
            )}

            {!color.ancient_source && !color.dye_craft && !color.modern_evidence && (
              <p className="text-muted-foreground font-song text-sm py-8 text-center">{t('noAcademicData')}</p>
            )}
          </TabsContent>

          {/* 文化解读 */}
          <TabsContent value="culture" className="space-y-5">
            {color.cultural_interpretation && (
              <div className="card-rice-paper p-5 md:p-6">
                <h3 className="font-kai text-base font-semibold text-foreground mb-3">{t('cultureTab')}</h3>
                <p className="text-sm text-foreground/80 font-song leading-relaxed">{color.cultural_interpretation}</p>
              </div>
            )}

            {(() => {
              const stories = getColorStories(color.name);
              const hasStory = !!color.historical_story || stories.length > 0;
              if (!hasStory) return null;
              const allStories: { title: string; content: string }[] = [];
              if (color.historical_story) {
                // 以典故原文首句作为条目标题，不再使用「历史故事」总标题
                const raw = color.historical_story;
                const cut = raw.search(/[，。；！？]/);
                const head = cut > 0 ? raw.slice(0, cut) : raw.slice(0, 12);
                allStories.push({ title: head.length >= 4 ? head : `${color.name}典故`, content: raw });
              }
              allStories.push(...stories);
              return (
                <div className="card-rice-paper p-5 md:p-6">
                  <div className="space-y-2">
                    {allStories.map((s, i) => {
                      const key = `${i}-${s.title}`;
                      const open = !!expandedStories[key];
                      return (
                        <div key={key} className="rounded-lg border border-border/60 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setExpandedStories(prev => ({ ...prev, [key]: !prev[key] }))}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-muted/40 transition-colors"
                          >
                            <span className="text-sm font-kai font-medium text-foreground min-w-0 truncate">{s.title}</span>
                            <ChevronDown className={cn('w-4 h-4 text-muted-foreground shrink-0 transition-transform', open && 'rotate-180')} />
                          </button>
                          {open && (
                            <div className="px-3 pb-3 animate-fade-in">
                              <p className="text-xs font-song text-muted-foreground leading-relaxed">{s.content}</p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {!color.cultural_interpretation && !color.historical_story && getColorStories(color.name).length === 0 && (
              <p className="text-muted-foreground font-song text-sm py-8 text-center">{t('noCultureData')}</p>
            )}
          </TabsContent>

          {/* 配色推荐 */}
          <TabsContent value="palette" className="space-y-5">
            <div className="card-rice-paper p-5 md:p-6">
              <h3 className="font-kai text-base font-semibold text-foreground mb-4">
                {t('paletteRecommend')}
                <span className="text-sm font-normal text-muted-foreground font-song ml-2">
                  {t('paletteDesc')}
                </span>
              </h3>

              {/* 主色 + 配色 */}
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex flex-col items-center gap-1.5">
                  <InkClickWrapper>
                    <div
                      className="w-16 h-16 rounded-lg ring-2 ring-primary/30 ring-offset-2"
                      style={{ backgroundColor: color.hex_value }}
                    />
                  </InkClickWrapper>
                  <span className="text-xs font-kai text-foreground font-medium">{getColorDisplayName(color.name, isChineseLang)}</span>
                  <span className="text-[10px] font-mono text-muted-foreground">{color.hex_value}</span>
                </div>

                <div className="text-muted-foreground text-lg font-song">+</div>

                {paletteColors.map((pc) => (
                  <button
                    key={pc.id}
                    type="button"
                    onClick={() => navigate(`/color/${pc.id}`)}
                    className="flex flex-col items-center gap-1.5 group"
                  >
                    <InkClickWrapper>
                      <div
                        className="w-16 h-16 rounded-lg ring-1 ring-border group-hover:ring-primary/50 transition-all"
                        style={{ backgroundColor: pc.hex_value }}
                      />
                    </InkClickWrapper>
                    <span className="text-xs font-kai text-muted-foreground group-hover:text-foreground transition-colors">{getColorDisplayName(pc.name, isChineseLang)}</span>
                    <span className="text-[10px] font-mono text-muted-foreground/70">{pc.hex_value}</span>
                  </button>
                ))}
              </div>

              {paletteColors.length === 0 && (
                <p className="text-muted-foreground font-song text-sm">{t('noPaletteData')}</p>
              )}
            </div>

            {/* 完整配色条 */}
            {paletteColors.length > 0 && (
              <div className="card-rice-paper p-5 md:p-6">
                <h4 className="font-kai text-sm font-semibold text-foreground mb-3">{t('palettePreview')}</h4>
                <div className="h-12 rounded-lg overflow-hidden flex">
                  <div
                    className="flex-[2]"
                    style={{ backgroundColor: color.hex_value }}
                  />
                  {paletteColors.map((pc) => (
                    <div
                      key={pc.id}
                      className="flex-1"
                      style={{ backgroundColor: pc.hex_value }}
                    />
                  ))}
                </div>
                <div className="flex gap-1 mt-2">
                  <span className="flex-[2] text-center text-xs font-kai text-muted-foreground truncate">{getColorDisplayName(color.name, isChineseLang)}</span>
                  {paletteColors.map((pc) => (
                    <span key={pc.id} className="flex-1 text-center text-xs font-kai text-muted-foreground truncate">{getColorDisplayName(pc.name, isChineseLang)}</span>
                  ))}
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
