import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/db/supabase';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DYNASTIES } from '@/types/types';
import { cn } from '@/lib/utils';
import { useLang } from '@/contexts/LangContext';
import { getDynastyLabel, getPoetDisplayName } from '@/lib/dataLabels';
import { cleanPoetBio } from '@/lib/poetBioClean';
import { BookOpen, Sparkles } from 'lucide-react';
import {
  POET_PORTRAITS,
  BOOK_COVERS,
  BOOK_ENTRIES,
  POET_DOMINANT_COLORS,
  DYNASTY_COLOR_MAP,
  getPoetBgColor,
} from '@/data/poetData';

/* 朝代时间顺序映射（越小越早）*/
const DYNASTY_ORDER: Record<string, number> = {
  '先秦': 1, '秦': 2, '汉': 3, '西汉': 3, '东汉': 3, '魏晋': 4, '南北朝': 5,
  '隋': 6, '唐': 7, '五代十国': 8, '五代': 8, '宋': 9, '元': 10,
  '明': 11, '清': 12, '近现代': 13,
};

interface Poet {
  id: string;
  name: string;
  dynasty: string;
  bio: string | null;
  birth_year: string | null;
  death_year: string | null;
  style_summary: string | null;
  poem_count?: number;
}

// 著名唐宋名家（用于按名气排序时优先置顶）
const FAMOUS_POET_NAMES = new Set([
  '李白', '杜甫', '白居易', '王维', '李商隐', '杜牧', '孟浩然', '岑参', '高适',
  '韩愈', '柳宗元', '刘禹锡', '温庭筠', '李贺', '张九龄', '贺知章', '陈子昂',
  '王勃', '骆宾王', '卢照邻', '杨炯', '王昌龄', '韦应物', '贾岛', '孟郊', '元稹',
  '苏轼', '辛弃疾', '李清照', '陆游', '欧阳修', '王安石', '陶渊明', '屈原', '曹操', '曹植'
]);

// 诗人/书籍图标组件
// 优先级：古籍封面照片 > 历史人像 > 书籍图标 > 姓氏文字图标
function PoetAvatar({ name, dynasty }: { name: string; dynasty: string }) {
  const [imgError, setImgError] = useState(false);
  const portraitUrl = POET_PORTRAITS[name];
  const bookCoverUrl = BOOK_COVERS[name];
  const dominantColor = POET_DOMINANT_COLORS[name];
  const dynastyColor = DYNASTY_COLOR_MAP[dynasty] || '#3D4A5C';
  const bgColor = dominantColor?.hex || dynastyColor;
  const isBook = BOOK_ENTRIES.has(name);
  const char = name.slice(0, 1);

  // 古籍条目：优先使用实物封面照片
  if (isBook && bookCoverUrl && !imgError) {
    return (
      <div className="w-14 h-14 rounded-full flex-shrink-0 overflow-hidden ring-2 ring-border/50">
        <img
          src={bookCoverUrl}
          alt={`${name}封面`}
          className="w-full h-full object-cover object-center"
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  // 古籍条目：无封面图时显示书籍图标
  if (isBook) {
    return (
      <div
        className="w-14 h-14 rounded-full flex items-center justify-center flex-shrink-0 relative overflow-hidden"
        style={{ backgroundColor: bgColor }}
      >
        <span className="text-2xl select-none">📖</span>
      </div>
    );
  }

  // 有历史画像且未加载失败
  if (portraitUrl && !imgError) {
    return (
      <div className="w-14 h-14 rounded-full flex-shrink-0 overflow-hidden ring-2 ring-border/50">
        <img
          src={portraitUrl}
          alt={`${name}画像`}
          className="w-full h-full object-cover object-top"
          onError={() => setImgError(true)}
        />
      </div>
    );
  }

  // 姓氏文字图标（无画像时后备）
  return (
    <div
      className="w-14 h-14 rounded-full flex items-center justify-center flex-shrink-0 text-white font-kai text-xl font-bold ring-2 ring-white/20"
      style={{ backgroundColor: bgColor }}
    >
      {char}
    </div>
  );
}

/**
 * 诗人卡片背景色（使用代表色透明叠加）
 */
function getPoetCardAccent(name: string, dynasty: string): string {
  return getPoetBgColor(name, dynasty);
}

export default function PoetsPage() {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const isChinese = lang === 'zh-CN' || lang === 'zh-TW';
  const [poets, setPoets] = useState<Poet[]>([]);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [dynasty, setDynasty] = useState('');
  const [sortMode, setSortMode] = useState<'birthYear' | 'fame'>('birthYear');
  const timerRef = useRef<number | null>(null);

  useEffect(() => { loadPoets(); }, [dynasty, sortMode]);

  const loadPoets = async () => {
    setLoading(true);
    setProgress(15);
    setProgressStage(isChinese ? '正在翻检先秦汉唐古籍典册…' : 'Searching classical archives…');

    // 渐进式提升进度模拟真实检索阶段
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setProgress(p => {
        if (p < 45) {
          setProgressStage(isChinese ? '正在索引历代诗人名家生平与著述…' : 'Indexing poet biographies…');
          return p + 15;
        }
        if (p < 85) {
          setProgressStage(isChinese ? '正在对齐诗家与传统色彩谱系…' : 'Aligning poetic color mappings…');
          return p + 12;
        }
        return p;
      });
    }, 180);

    let query = supabase.from('poets').select('*').limit(2000);
    if (dynasty) query = query.eq('dynasty', dynasty);
    const { data } = await query;

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setProgress(95);
    setProgressStage(isChinese ? '典籍梳理就绪，即将呈阅…' : 'Formatting poet records…');

    const sorted = (Array.isArray(data) ? data : []).sort((a, b) => {
      // 若选择「按名气与诗词量排序」，且未选特定朝代时，全量名家跨朝代直接置顶优先展示
      if (sortMode === 'fame') {
        const famousA = FAMOUS_POET_NAMES.has(a.name) ? 10000 : 0;
        const famousB = FAMOUS_POET_NAMES.has(b.name) ? 10000 : 0;
        const scoreA = famousA + (Number(a.poem_count) || 0);
        const scoreB = famousB + (Number(b.poem_count) || 0);
        if (scoreA !== scoreB) return scoreB - scoreA;
        // 同分时按朝代排序
        const da = DYNASTY_ORDER[a.dynasty] ?? 99;
        const db = DYNASTY_ORDER[b.dynasty] ?? 99;
        if (da !== db) return da - db;
        return a.name.localeCompare(b.name, 'zh');
      }

      // 默认「按出生年份」模式：先按朝代顺序（唐代诗人居首），同朝代再按出生年份升序
      const da = DYNASTY_ORDER[a.dynasty] ?? 99;
      const db = DYNASTY_ORDER[b.dynasty] ?? 99;
      if (da !== db) return da - db;

      // 同朝代优先按出生年份升序（birth_year 为有效整数的排在前面，无生年考证排后）
      const ya = a.birth_year ? parseInt(a.birth_year, 10) : NaN;
      const yb = b.birth_year ? parseInt(b.birth_year, 10) : NaN;
      const validA = !isNaN(ya);
      const validB = !isNaN(yb);
      if (validA && validB) {
        if (ya !== yb) return ya - yb;
      } else if (validA && !validB) {
        return -1;
      } else if (!validA && validB) {
        return 1;
      }
      return (Number(b.poem_count) || 0) - (Number(a.poem_count) || 0);
    });

    // 稍微延迟 200ms 完成平滑过渡到 100%
    setTimeout(() => {
      setProgress(100);
      setTimeout(() => {
        setPoets(sorted);
        setLoading(false);
      }, 150);
    }, 200);
  };

  return (
    <MainLayout>
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-8 md:py-12">
        {/* 页头 */}
        <div className="mb-8">
          <h1 className="text-2xl md:text-3xl font-kai font-bold text-foreground">{t('poetTitle')}</h1>
          <p className="text-sm text-muted-foreground font-song mt-1">{t('poetSubtitle')}</p>
        </div>

        {/* 朝代筛选与排序切换 */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground font-song">{t('poetFilterDynasty')}：</span>
            <Select value={dynasty || 'all'} onValueChange={v => setDynasty(v === 'all' ? '' : v)}>
              <SelectTrigger className="w-36 bg-background font-song text-sm">
                <SelectValue placeholder={t('allDynasties')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('allDynasties')}</SelectItem>
                {DYNASTIES.map(d => <SelectItem key={d} value={d}>{getDynastyLabel(d, t)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* 排序方式切换：同朝代按出生年份升序 vs 按名气/诗词量降序 */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground font-song">排序：</span>
            <div className="inline-flex rounded-lg border border-border p-0.5 bg-muted/30">
              <button
                type="button"
                onClick={() => setSortMode('birthYear')}
                className={`px-3 py-1 rounded-md text-xs font-song transition-all ${
                  sortMode === 'birthYear'
                    ? 'bg-card text-foreground font-medium shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                按出生年份
              </button>
              <button
                type="button"
                onClick={() => setSortMode('fame')}
                className={`px-3 py-1 rounded-md text-xs font-song transition-all ${
                  sortMode === 'fame'
                    ? 'bg-card text-foreground font-medium shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                按名气 / 诗词量
              </button>
            </div>
          </div>
        </div>

        {/* 排序提示说明 */}
        {!loading && poets.length > 0 && (
          <p className="text-xs text-muted-foreground font-song mb-4 flex items-center gap-1">
            <span className="inline-block w-3 h-px bg-border"></span>
            {sortMode === 'birthYear' ? '同朝代按出生年份升序排列（年份考证优先）' : '按名气与收录诗词篇数降序排列（李白、杜甫等名家高产诗人优先）'}
          </p>
        )}

        {/* 诗人卡片列表 */}
        {loading ? (
          <div className="space-y-6">
            {/* 古风检索进度条容器 */}
            <div className="card-rice-paper p-6 border border-primary/20 shadow-sm relative overflow-hidden bg-card/60 backdrop-blur-sm">
              <div className="flex items-center justify-between gap-4 mb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                    <BookOpen className="w-4 h-4 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="font-kai text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <span>典籍卷册翻检检索中</span>
                      <Sparkles className="w-3.5 h-3.5 text-primary animate-spin" />
                    </h3>
                    <p className="text-xs text-muted-foreground font-song mt-0.5">{progressStage}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="font-kai text-lg font-bold text-primary">{Math.min(100, Math.round(progress))}%</span>
                  <p className="text-[10px] text-muted-foreground font-song">先秦 · 汉唐 · 宋明</p>
                </div>
              </div>

              {/* 进度条轨道 */}
              <div className="w-full h-2 rounded-full bg-muted overflow-hidden relative p-0.5">
                <div
                  className="h-full rounded-full transition-all duration-300 ease-out relative"
                  style={{
                    width: `${Math.min(100, Math.max(5, progress))}%`,
                    background: 'linear-gradient(90deg, #A88350, #C25B4E, #8C3B32)'
                  }}
                >
                  <div className="absolute inset-0 bg-white/20 animate-[pulse_1.5s_infinite]" />
                </div>
              </div>
            </div>

            {/* 骨架排版卡片 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="card-rice-paper p-5 flex gap-4">
                  <Skeleton className="bg-muted w-14 h-14 rounded-full flex-shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="bg-muted h-5 w-24" />
                    <Skeleton className="bg-muted h-3 w-full" />
                    <Skeleton className="bg-muted h-3 w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : poets.length === 0 ? (
          <p className="text-center text-muted-foreground font-song py-12">{t('noResults')}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {poets.map((poet, i) => {
              const accentHex = getPoetCardAccent(poet.name, poet.dynasty);
              return (
              <button
                key={poet.id}
                type="button"
                onClick={() => navigate(`/poet/${encodeURIComponent(poet.name)}`)}
                className={cn(
                  'card-rice-paper p-5 flex gap-4 text-left hover:border-primary/40 transition-all',
                  'opacity-0 intersect:opacity-100 intersect:translate-y-0 translate-y-4',
                  'duration-500 color-card-hover overflow-hidden relative'
                )}
                style={{ transitionDelay: `${i * 40}ms` }}
              >
                {/* 代表色微渐变装饰条 */}
                <span
                  className="absolute top-0 left-0 right-0 h-0.5 opacity-60"
                  style={{ background: `linear-gradient(90deg, ${accentHex}88, ${accentHex}22, transparent)` }}
                  aria-hidden="true"
                />
                {/* 左侧极淡代表色晕染 */}
                <span
                  className="absolute left-0 top-0 bottom-0 w-24 pointer-events-none"
                  style={{ background: `linear-gradient(90deg, ${accentHex}12, transparent)` }}
                  aria-hidden="true"
                />
                <PoetAvatar name={poet.name} dynasty={poet.dynasty} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="font-kai text-lg font-semibold text-foreground">{getPoetDisplayName(poet.name, isChinese)}</span>
                    <Badge variant="secondary" className="font-song text-xs">{getDynastyLabel(poet.dynasty, t)}</Badge>
                    {FAMOUS_POET_NAMES.has(poet.name) && (
                      <Badge variant="outline" className="font-song text-[10px] px-1.5 py-0 border-primary/50 text-primary bg-primary/5">名家</Badge>
                    )}
                    {poet.birth_year && poet.death_year && (
                      <span className="text-xs text-muted-foreground font-song">
                        {poet.birth_year}—{poet.death_year}
                      </span>
                    )}
                    {Number(poet.poem_count) > 0 && (
                      <span className="text-[11px] text-muted-foreground/80 font-song ml-auto">
                        收录 {poet.poem_count} 篇
                      </span>
                    )}
                  </div>
                  {poet.bio && (
                    <p className="text-xs text-muted-foreground font-song leading-relaxed line-clamp-3">{cleanPoetBio(poet.bio)}</p>
                  )}
                  {poet.style_summary && (
                    <p className="text-xs font-kai mt-1.5 line-clamp-1 italic"
                      style={{ color: accentHex }}>
                      「{poet.style_summary.slice(0, 35)}…」
                    </p>
                  )}
                  {!isChinese && (poet.bio || poet.style_summary) && (
                    <p className="text-[10px] text-muted-foreground/60 font-song mt-1 italic">
                      {t('bioInChineseNote')}
                    </p>
                  )}
                </div>
              </button>
              );
            })}
          </div>
        )}
      </div>
    </MainLayout>
  );
}
