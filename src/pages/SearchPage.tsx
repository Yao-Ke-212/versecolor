import { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Search, SlidersHorizontal, X, CornerDownRight } from 'lucide-react';
import { supabase } from '@/db/supabase';
import { MainLayout } from '@/components/layouts/MainLayout';
import { ColorCard } from '@/components/ColorCard';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import type { Color } from '@/types/types';
import { COLOR_FAMILIES, DYNASTIES, EMOTION_TAGS, SEASONS, REGIONS } from '@/types/types';
import { useDebounce } from '@/hooks/use-debounce';
import { useLang } from '@/contexts/LangContext';
import { cn } from '@/lib/utils';
import { getColorFamilyLabel, getDynastyLabel, getEmotionLabel, getSeasonLabel, getRegionLabel } from '@/lib/dataLabels';

interface PoemPreview {
  id: string;
  color_id: string;
  color_sentence: string;
  poet: string;
  dynasty: string;
  poem_title?: string;
  season?: string;
  region?: string;
  emotion_tags?: string[];
}

/** 筛选维度命中溯源解析 */
function getFilterHitReason({
  color,
  poet,
  emotion,
  season,
  region,
  dynasty,
  t,
}: {
  color: ColorWithPoem;
  poet: string;
  emotion: string;
  season: string;
  region: string;
  dynasty: string;
  t: (key: any) => string;
}) {
  const matchedPoem = color.poems?.[0];
  const hitParts: string[] = [];

  if (poet) hitParts.push(`诗人：${poet}`);
  if (season) hitParts.push(`时节：${getSeasonLabel(season, t)}`);
  if (region) hitParts.push(`地域：${getRegionLabel(region, t)}`);
  if (emotion) hitParts.push(`意境：${getEmotionLabel(emotion, t)}`);
  if (dynasty && !poet) hitParts.push(`朝代：${getDynastyLabel(dynasty, t)}`);

  if (hitParts.length === 0) return null;

  let evidence = '';
  if (matchedPoem) {
    const author = matchedPoem.poet ? `${matchedPoem.poet}` : '';
    const title = matchedPoem.poem_title ? `《${matchedPoem.poem_title}》` : '';
    const sentence = matchedPoem.color_sentence ? `“${matchedPoem.color_sentence}”` : '';
    evidence = [author, title, sentence].filter(Boolean).join(' ');
  } else {
    evidence = '古籍诗卷中载有符合此条件的经典咏色名句';
  }

  return {
    label: `命中 ${hitParts.join(' · ')}`,
    detail: evidence,
  };
}

/** 关键词命中信息：说明该色卡为何与检索词相关 */
interface MatchInfo {
  type: 'sentence' | 'poet' | 'fulltext';
  id: string;
  color_sentence: string;
  poet: string;
  poem_title: string;
  dynasty: string;
}

// 搜索页色彩卡片只需要展示字段+诗句预览，不依赖完整 Color 类型
interface ColorWithPoem {
  id: string;
  name: string;
  hex_value: string;
  color_family: string;
  sort_order: number;
  poems?: PoemPreview[];
}

const PAGE_SIZE = 24;

const POETS = ['李白', '杜甫', '苏轼', '李清照', '王维', '白居易', '辛弃疾', '陆游', '杜牧', '李商隐'];

export default function SearchPage() {
  const navigate = useNavigate();
  const { t } = useLang();
  const [searchParams, setSearchParams] = useSearchParams();

  const [keyword, setKeyword] = useState(searchParams.get('keyword') || '');
  const [colorFamily, setColorFamily] = useState(searchParams.get('colorFamily') || '');
  const [dynasty, setDynasty] = useState(searchParams.get('dynasty') || '');
  const [poet, setPoet] = useState(searchParams.get('poet') || '');
  const [emotion, setEmotion] = useState(searchParams.get('emotion') || '');
  const [season, setSeason] = useState(searchParams.get('season') || '');
  const [region, setRegion] = useState(searchParams.get('region') || '');

  const [colors, setColors] = useState<ColorWithPoem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  /** 关键词命中映射：color_id → 命中诗句列表（用于关联性标注） */
  const [matchMap, setMatchMap] = useState<Record<string, MatchInfo[]>>({});

  const debouncedKeyword = useDebounce(keyword, 400);

  // 关键词命中检索：找出库中含该关键词的诗句，按色彩分组，用于结果关联性标注
  useEffect(() => {
    const kw = debouncedKeyword.trim();
    if (!kw) {
      setMatchMap({});
      return;
    }
    // 清理会破坏 PostgREST or 语法的字符
    const safe = kw.replace(/[,()%.]/g, ' ').trim();
    if (!safe) {
      setMatchMap({});
      return;
    }
    const orFilter = `color_sentence.ilike.%${safe}%,full_text.ilike.%${safe}%,poet.ilike.%${safe}%`;
    supabase
      .from('poems')
      .select('id, color_id, color_sentence, poet, poem_title, dynasty')
      .or(orFilter)
      .limit(200)
      .then(({ data }) => {
        const map: Record<string, MatchInfo[]> = {};
        (Array.isArray(data) ? (data as (MatchInfo & { color_id: string })[]) : []).forEach(p => {
          if (!p.color_id) return;
          const type: MatchInfo['type'] = (p.color_sentence || '').includes(kw)
            ? 'sentence'
            : (p.poet || '').includes(kw) ? 'poet' : 'fulltext';
          (map[p.color_id] = map[p.color_id] || []).push({ type, id: p.id, color_sentence: p.color_sentence, poet: p.poet, poem_title: p.poem_title, dynasty: p.dynasty });
        });
        setMatchMap(map);
      });
  }, [debouncedKeyword]);

  const buildQuery = useCallback(() => {
    return {
      keyword: debouncedKeyword,
      colorFamily,
      dynasty,
      poet,
      emotion,
      season,
      region,
    };
  }, [debouncedKeyword, colorFamily, dynasty, poet, emotion, season, region]);

  const fetchColors = useCallback(async (currentPage: number, reset = false) => {
    if (reset) setLoading(true);
    else setLoadingMore(true);

    const params = buildQuery();
    const hasPoemFilter = !!(params.keyword || params.dynasty || params.poet || params.emotion || params.season || params.region);
    // 统一分页加载，避免一次性拉取全量导致进入卡顿
    const pageSize = PAGE_SIZE;
    const offset = currentPage * pageSize;

    try {
      type RpcColorRow = { id: string; name: string; hex_value: string; color_family: string; sort_order: number; total_count: number };

      let rows: RpcColorRow[] = [];
      let totalCount = 0;
      const kw = params.keyword?.trim();

      // 优先检查：检索词是否命中色彩名称（精确或包含），命中则只返回名称匹配的色卡，屏蔽其他色彩卡片
      if (kw) {
        // 清理会破坏 PostgREST eq/ilike 语法的字符
        const safeKw = kw.replace(/[%_()\\]/g, '').trim();
        // 去掉常见"色"字后缀（"红色"→"红"、"青色"→"青"），用于名称匹配
        const bareKw = safeKw.length > 1 && safeKw.endsWith('色') ? safeKw.slice(0, -1) : safeKw;

        if (safeKw) {
          // 1) 精确匹配色彩名（"月白"、"深红"）
          const exactRes = await supabase
            .from('colors')
            .select('id, name, hex_value, color_family, sort_order')
            .eq('name', safeKw)
            .maybeSingle();
          let exactColor = (exactRes.data ?? null) as RpcColorRow | null;

          // 2) 去"色"后缀后的精确匹配（"青色"→"青"）
          if (!exactColor && bareKw !== safeKw) {
            const bareRes = await supabase
              .from('colors')
              .select('id, name, hex_value, color_family, sort_order')
              .eq('name', bareKw)
              .maybeSingle();
            exactColor = (bareRes.data ?? null) as RpcColorRow | null;
          }

          if (exactColor) {
            rows = [{
              id: exactColor.id,
              name: exactColor.name,
              hex_value: exactColor.hex_value,
              color_family: exactColor.color_family,
              sort_order: exactColor.sort_order,
              total_count: 1,
            }];
            totalCount = 1;
          } else if (bareKw) {
            // 3) 名称包含匹配：输入"红"只返回名称含"红"的色卡，绝不掺入诗句联想色
            const likeRes = await supabase
              .from('colors')
              .select('id, name, hex_value, color_family, sort_order', { count: 'exact' })
              .ilike('name', `%${bareKw}%`)
              .order('sort_order', { ascending: true })
              .range(offset, offset + pageSize - 1);
            const likeRows = (likeRes.data ?? []) as RpcColorRow[];
            if (likeRows.length > 0) {
              const count = likeRes.count ?? likeRows.length;
              rows = likeRows.map(c => ({ ...c, total_count: count }));
              totalCount = count;
            }
          }
        }
      }

      if (rows.length === 0) {
        // 未命中色彩名称：走诗词维度联想检索（诗句、诗人名等非色彩词场景）
        if (hasPoemFilter) {
          // 诗词维度有筛选：服务端合并过滤+分页，彻底避免前端 .in() 超长 URL
          const rpcArgs: Record<string, string | number> = {
            p_offset: offset,
            p_limit: pageSize,
          };
          if (params.dynasty) rpcArgs.p_dynasty = params.dynasty;
          if (params.poet) rpcArgs.p_poet = params.poet;
          if (params.emotion) rpcArgs.p_emotion = params.emotion;
          if (params.season) rpcArgs.p_season = params.season;
          if (params.region) rpcArgs.p_region = params.region;
          if (params.keyword) rpcArgs.p_keyword = params.keyword;
          if (params.colorFamily) rpcArgs.p_color_family = params.colorFamily;

          const { data, error } = await supabase.rpc('search_colors_by_poem_filter', rpcArgs);
          if (error) console.error('search_colors_by_poem_filter error:', error);
          rows = Array.isArray(data) ? data : [];
          totalCount = rows[0]?.total_count ?? 0;
        } else {
          // 无诗词维度筛选：走纯色彩分页 RPC
          const rpcArgs: Record<string, string | number> = {
            p_offset: offset,
            p_limit: pageSize,
          };
          if (params.colorFamily) rpcArgs.p_color_family = params.colorFamily;

          const { data, error } = await supabase.rpc('search_colors_no_filter', rpcArgs);
          if (error) console.error('search_colors_no_filter error:', error);
          rows = Array.isArray(data) ? data : [];
          totalCount = rows[0]?.total_count ?? 0;
        }
      }

      if (rows.length === 0 && currentPage === 0) {
        if (reset) setColors([]);
        setTotal(0);
        setHasMore(false);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      // 补充 poems 预览字段：批量拉取本页色彩的代表诗句（最多 2 首）
      const ids = rows.map(r => r.id);
      const poemsMap: Record<string, PoemPreview[]> = {};
      if (ids.length > 0) {
        // 单次查询本页全部色彩的诗句，优先拉取吻合当前筛选维度的代表名句
        let pQuery = supabase
          .from('poems')
          .select('id, poet, dynasty, color_sentence, color_id, poem_title, season, region, emotion_tags')
          .in('color_id', ids);

        if (params.poet) pQuery = pQuery.eq('poet', params.poet);
        if (params.dynasty) pQuery = pQuery.eq('dynasty', params.dynasty);
        if (params.season) pQuery = pQuery.eq('season', params.season);
        if (params.region) pQuery = pQuery.eq('region', params.region);

        const { data: pData } = await pQuery.order('id', { ascending: true }).limit(ids.length * 4);
        if (pData) {
          (pData as (PoemPreview & { poem_title?: string; season?: string; region?: string; emotion_tags?: string[] })[]).forEach(p => {
            if (!p.color_id) return;
            if (!poemsMap[p.color_id]) poemsMap[p.color_id] = [];
            if (poemsMap[p.color_id].length < 3) poemsMap[p.color_id].push(p);
          });
        }
      }

      const newColors: ColorWithPoem[] = rows.map(r => ({
        id: r.id,
        name: r.name,
        hex_value: r.hex_value,
        color_family: r.color_family,
        sort_order: r.sort_order,
        poems: poemsMap[r.id] || [],
      }));

      // 名称命中已独占返回，无需再调整顺序

      if (reset) {
        setColors(newColors);
      } else {
        // 严格 ID 去重，防止分页并发或排序交错导致重复 Key 与列表跳动
        setColors(prev => {
          const map = new Map(prev.map(c => [c.id, c]));
          newColors.forEach(c => map.set(c.id, c));
          return Array.from(map.values());
        });
      }
      setTotal(totalCount);
      setHasMore(rows.length === pageSize && offset + rows.length < totalCount);
    } catch (e) {
      console.error(e);
    }

    setLoading(false);
    setLoadingMore(false);
  }, [buildQuery]);

  useEffect(() => {
    setPage(0);
    fetchColors(0, true);
    // 同步URL参数
    const params: Record<string, string> = {};
    if (debouncedKeyword) params.keyword = debouncedKeyword;
    if (colorFamily) params.colorFamily = colorFamily;
    if (dynasty) params.dynasty = dynasty;
    if (poet) params.poet = poet;
    if (emotion) params.emotion = emotion;
    if (season) params.season = season;
    if (region) params.region = region;
    setSearchParams(params);
  }, [debouncedKeyword, colorFamily, dynasty, poet, emotion, season, region]);

  const loadMore = () => {
    if (loadingMore || loading || !hasMore) return;
    const nextPage = page + 1;
    setPage(nextPage);
    fetchColors(nextPage, false);
  };

  const clearFilters = () => {
    setKeyword('');
    setColorFamily('');
    setDynasty('');
    setPoet('');
    setEmotion('');
    setSeason('');
    setRegion('');
  };

  const hasActiveFilters = colorFamily || dynasty || poet || emotion || season || region;

  return (
    <MainLayout>
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12">
        {/* 页头 */}
        <div className="mb-8">
          <h1 className="text-2xl md:text-3xl font-kai font-bold text-foreground">{t('searchTitle')}</h1>
          <p className="text-sm text-muted-foreground font-song mt-1">
            {t('filterHint')}
          </p>
        </div>

        {/* 检索栏 - 吸顶 */}
        <div className="space-y-4 mb-8 sticky top-14 md:top-16 z-30 bg-background/95 backdrop-blur py-4 border-b border-border/40 shadow-sm -mx-4 px-4 md:-mx-8 md:px-8">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className="pl-9 bg-background font-song"
              />
              {keyword && (
                <button
                  type="button"
                  onClick={() => setKeyword('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <Button
              variant="outline"
              onClick={() => setShowFilters(!showFilters)}
              className={showFilters ? 'border-primary text-primary' : ''}
            >
              <SlidersHorizontal className="w-4 h-4 mr-2" />
              {t('sortBy')}
              {hasActiveFilters && (
                <span className="ml-1.5 w-1.5 h-1.5 rounded-full bg-zheshi inline-block" />
              )}
            </Button>
          </div>
          {/* 筛选提示与快速推荐色彩 */}
          <div className="flex flex-wrap items-center justify-between gap-2 -mt-1">
            <p className="text-xs text-muted-foreground font-song">
              {t('filterHint')}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-song">
              <span className="text-muted-foreground">推荐色彩：</span>
              {['月白', '天青', '草绿', '青翠', '金色', '银白', '粉红', '碧绿', '赭石', '紫檀'].map(cName => (
                <button
                  key={cName}
                  type="button"
                  onClick={() => setKeyword(cName)}
                  className="px-2 py-0.5 rounded-full border border-border/80 text-muted-foreground hover:text-foreground hover:border-primary/50 hover:bg-primary/5 transition-all text-xs"
                >
                  {cName}
                </button>
              ))}
            </div>
          </div>

          {/* 展开的筛选面板 */}
          {showFilters && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 p-4 bg-muted/20 rounded-lg border border-border animate-fade-in">
              <div>
                <label className="text-xs text-muted-foreground font-song mb-1.5 block">{t('colorFamily')}</label>
                <Select value={colorFamily || 'all'} onValueChange={(v) => setColorFamily(v === 'all' ? '' : v)}>
                  <SelectTrigger className="bg-background text-sm font-song">
                    <SelectValue placeholder={t('allFamilies')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('allFamilies')}</SelectItem>
                    {COLOR_FAMILIES.map(f => (
                      <SelectItem key={f} value={f}>{getColorFamilyLabel(f, t)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs text-muted-foreground font-song mb-1.5 block">{t('dynasty')}</label>
                <Select value={dynasty || 'all'} onValueChange={(v) => setDynasty(v === 'all' ? '' : v)}>
                  <SelectTrigger className="bg-background text-sm font-song">
                    <SelectValue placeholder={t('allDynasties')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('allDynasties')}</SelectItem>
                    {DYNASTIES.map(d => (
                      <SelectItem key={d} value={d}>{getDynastyLabel(d, t)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs text-muted-foreground font-song mb-1.5 block">{t('poet')}</label>
                <Select value={poet || 'all'} onValueChange={(v) => setPoet(v === 'all' ? '' : v)}>
                  <SelectTrigger className="bg-background text-sm font-song">
                    <SelectValue placeholder={t('allPoets')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('allPoets')}</SelectItem>
                    {POETS.map(p => (
                      <SelectItem key={p} value={p}>{p}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs text-muted-foreground font-song mb-1.5 block">{t('filterByEmotion')}</label>
                <Select value={emotion || 'all'} onValueChange={(v) => setEmotion(v === 'all' ? '' : v)}>
                  <SelectTrigger className="bg-background text-sm font-song">
                    <SelectValue placeholder={t('filterByEmotion')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('all')}</SelectItem>
                    {EMOTION_TAGS.map(e => (
                      <SelectItem key={e} value={e}>{getEmotionLabel(e, t)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs text-muted-foreground font-song mb-1.5 block">{t('filterLabelSeason' as Parameters<typeof t>[0])}</label>
                <Select value={season || 'all'} onValueChange={(v) => setSeason(v === 'all' ? '' : v)}>
                  <SelectTrigger className="bg-background text-sm font-song">
                    <SelectValue placeholder={t('filterAllSeason' as Parameters<typeof t>[0])} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('filterAllSeason' as Parameters<typeof t>[0])}</SelectItem>
                    {SEASONS.map(s => (
                      <SelectItem key={s} value={s}>{getSeasonLabel(s, t)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs text-muted-foreground font-song mb-1.5 block">{t('filterLabelRegion' as Parameters<typeof t>[0])}</label>
                <Select value={region || 'all'} onValueChange={(v) => setRegion(v === 'all' ? '' : v)}>
                  <SelectTrigger className="bg-background text-sm font-song">
                    <SelectValue placeholder={t('filterAllRegion' as Parameters<typeof t>[0])} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('filterAllRegion' as Parameters<typeof t>[0])}</SelectItem>
                    {REGIONS.map(r => (
                      <SelectItem key={r} value={r}>{getRegionLabel(r, t)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          {/* 活跃筛选标签 */}
          {hasActiveFilters && (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-muted-foreground font-song">{t('filterSelectedCond' as Parameters<typeof t>[0])}</span>
              {colorFamily && (
                <Badge variant="secondary" className="gap-1 font-song">
                  {getColorFamilyLabel(colorFamily, t)}
                  <button type="button" onClick={() => setColorFamily('')}><X className="w-3 h-3" /></button>
                </Badge>
              )}
              {dynasty && (
                <Badge variant="secondary" className="gap-1 font-song">
                  {getDynastyLabel(dynasty, t)}
                  <button type="button" onClick={() => setDynasty('')}><X className="w-3 h-3" /></button>
                </Badge>
              )}
              {poet && (
                <Badge variant="secondary" className="gap-1 font-song">
                  {poet}
                  <button type="button" onClick={() => setPoet('')}><X className="w-3 h-3" /></button>
                </Badge>
              )}
              {emotion && (
                <Badge variant="secondary" className="gap-1 font-song">
                  {getEmotionLabel(emotion, t)}
                  <button type="button" onClick={() => setEmotion('')}><X className="w-3 h-3" /></button>
                </Badge>
              )}
              {season && (
                <Badge variant="secondary" className="gap-1 font-song">
                  {getSeasonLabel(season, t)}
                  <button type="button" onClick={() => setSeason('')}><X className="w-3 h-3" /></button>
                </Badge>
              )}
              {region && (
                <Badge variant="secondary" className="gap-1 font-song">
                  {getRegionLabel(region, t)}
                  <button type="button" onClick={() => setRegion('')}><X className="w-3 h-3" /></button>
                </Badge>
              )}
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs text-muted-foreground hover:text-foreground underline font-song"
              >
                {t('clearAll')}
              </button>
            </div>
          )}
        </div>

        {/* 结果统计 */}
        {!loading && (
          <p className="text-sm text-muted-foreground font-song mb-6">
            {t('total')} <span className="font-semibold text-foreground">{total}</span> {t('colorUnit')}
          </p>
        )}

        {/* 色彩网格 */}
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex flex-col rounded-lg overflow-hidden border border-border">
                <Skeleton className="bg-muted h-40" />
                <div className="p-4 space-y-2">
                  <Skeleton className="bg-muted h-4 w-16" />
                  <Skeleton className="bg-muted h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : colors.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-muted-foreground font-song text-sm">
              {t('noResults')}
            </p>
            <Button variant="outline" onClick={clearFilters} className="mt-4 font-song">
              {t('clearAll')}
            </Button>
          </div>
        ) : !hasActiveFilters && !debouncedKeyword ? (
          /* ─── 无筛选：平铺展示色彩卡片，支持平滑向下翻页追加，杜绝分组插队跳动 ─── */
          <div className="space-y-6">
            {/* 色系快捷切换胶囊导航 */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
              <button
                type="button"
                onClick={() => setColorFamily('')}
                className={cn(
                  'px-3 py-1 rounded-full text-xs font-song transition-all whitespace-nowrap shrink-0 border',
                  !colorFamily
                    ? 'bg-primary text-primary-foreground border-primary font-medium shadow-sm'
                    : 'border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/40'
                )}
              >
                全部色系 ({total})
              </button>
              {COLOR_FAMILIES.map(family => (
                <button
                  key={family}
                  type="button"
                  onClick={() => setColorFamily(family)}
                  className={cn(
                    'px-3 py-1 rounded-full text-xs font-song transition-all whitespace-nowrap shrink-0 border',
                    colorFamily === family
                      ? 'bg-primary text-primary-foreground border-primary font-medium shadow-sm'
                      : 'border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/40'
                  )}
                >
                  {getColorFamilyLabel(family, t)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {colors.map((color) => (
                <div key={color.id} className="h-full animate-fade-in">
                  <ColorCard color={color} firstPoem={color.poems?.[0]} />
                </div>
              ))}
            </div>

            {hasMore && (
              <div className="pt-6 pb-2 text-center">
                <Button variant="outline" onClick={loadMore} disabled={loadingMore} className="font-song px-6">
                  {loadingMore ? t('loading') : t('loadMore')}
                </Button>
              </div>
            )}
            {!hasMore && colors.length > 0 && (
              <p className="text-center text-xs text-muted-foreground/60 font-song pt-4">
                已展示全部 {total} 种传统色彩
              </p>
            )}
          </div>
        ) : (
          /* ─── 有筛选：平铺展示（关键词检索时按命中数优先排序 + 关联性标注） ─── */
          (() => {
            const kw = debouncedKeyword.trim();
            // 关联度排序：诗句直接命中多 > 命中多 > 命中诗句 > 名称命中
            const ordered = kw
              ? [...colors].sort((a, b) => {
                  const ma = matchMap[a.id] || [];
                  const mb = matchMap[b.id] || [];
                  const score = (m: MatchInfo[]) =>
                    m.reduce((s, x) => s + (x.type === 'sentence' ? 4 : x.type === 'fulltext' ? 2 : 1), 0)
                    + (a.name.includes(kw) ? 1 : 0) * 3;
                  return score(mb) - score(ma);
                })
              : colors;
            return (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {ordered.map((color, i) => {
                    const matchedPoem = dynasty
                      ? (color.poems?.find(p => p.dynasty === dynasty) ?? color.poems?.[0])
                      : color.poems?.[0];
                    const hits = kw ? (matchMap[color.id] || []) : [];
                    // 名称直接命中 > 句中命中 > 全诗命中 > 诗人命中
                    const nameHit = kw && color.name.includes(kw);
                    const sentenceHits = hits.filter(h => h.type === 'sentence');
                    const fulltextHits = hits.filter(h => h.type === 'fulltext');
                    const poetHits = hits.filter(h => h.type === 'poet');
                    const topHits = nameHit
                      ? []
                      : sentenceHits.length > 0
                        ? sentenceHits.slice(0, 2)
                        : fulltextHits.length > 0
                          ? fulltextHits.slice(0, 2)
                          : poetHits.slice(0, 1);
                    const hitCount = sentenceHits.length + fulltextHits.length;
                    return (
                      <div key={color.id}
                        className="h-full animate-fade-in flex flex-col"
                        style={{ animationDelay: `${(i % PAGE_SIZE) * 25}ms` }}>
                        <div className="flex-1">
                          <ColorCard color={color} firstPoem={matchedPoem} />
                        </div>
                        {/* 筛选维度命中溯源简要标注（诗人/时节/地域/意境） */}
                        {(() => {
                          const filterHit = getFilterHitReason({
                            color,
                            poet,
                            emotion,
                            season,
                            region,
                            dynasty,
                            t,
                          });
                          if (!filterHit) return null;
                          return (
                            <div className="mt-1.5 rounded-md border border-primary/25 bg-primary/[0.04] px-2 py-1.5 text-left">
                              <p className="flex items-center gap-1 text-[11px] font-kai text-primary font-medium">
                                <CornerDownRight className="w-3 h-3 shrink-0" />
                                <span>{filterHit.label}</span>
                              </p>
                              {filterHit.detail && (
                                <p className="text-[10px] text-muted-foreground font-song mt-0.5 line-clamp-1">
                                  {filterHit.detail}
                                </p>
                              )}
                            </div>
                          );
                        })()}
                        {/* 关联性标注：说明该色卡为何与检索词相关 */}
                        {kw && (nameHit || topHits.length > 0) && (
                          <div className="mt-1.5 rounded-md border border-primary/25 bg-primary/[0.04] px-2 py-1.5">
                            <p className="flex items-center gap-1 text-[10px] font-kai text-primary font-medium">
                              <CornerDownRight className="w-3 h-3 shrink-0" />
                              {nameHit
                                ? t('matchByName')
                                : topHits[0]?.type === 'sentence'
                                  ? t('matchBySentence').replace('{kw}', kw)
                                  : topHits[0]?.type === 'fulltext'
                                    ? t('matchByFulltext').replace('{kw}', kw)
                                    : t('matchByPoet')}
                              {hitCount > 0 && <span className="text-muted-foreground font-song">{t('matchCountPrefix')}{hitCount}{t('matchCountSuffix')}</span>}
                            </p>
                            {(topHits as { id: string; color_sentence: string; poet: string; poem_title: string }[]).map(h => (
                              <Link
                                key={h.id}
                                to={`/poem/${h.id}`}
                                className="mt-1 block text-[10px] font-song text-muted-foreground hover:text-primary leading-snug truncate"
                                title={h.color_sentence}
                              >
                                「{h.color_sentence}」— {h.poet}《{h.poem_title}》
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                {hasMore && (
                  <div className="mt-8 text-center">
                    <Button variant="outline" onClick={loadMore} disabled={loadingMore} className="font-song">
                      {loadingMore ? t('loading') : t('loadMore')}
                    </Button>
                  </div>
                )}
              </>
            );
          })()
        )}
      </div>
    </MainLayout>
  );
}
