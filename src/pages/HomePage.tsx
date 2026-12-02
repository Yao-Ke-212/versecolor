import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ChevronRight, BookOpen, BarChart2, Sparkles } from 'lucide-react';
import { supabase } from '@/db/supabase';
import { MainLayout } from '@/components/layouts/MainLayout';
import { ColorCard } from '@/components/ColorCard';
import { InkClickWrapper } from '@/components/InkClickWrapper';
import { SiteLogo } from '@/components/SiteLogo';
import { HotImagery } from '@/components/HotImagery';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { Color, Poem } from '@/types/types';
import { COLOR_FAMILIES, DYNASTIES } from '@/types/types';
import { useLang } from '@/contexts/LangContext';
import { getColorFamilyLabel, getDynastyLabel, getColorDisplayName } from '@/lib/dataLabels';

interface ColorWithPoem extends Color {
  poems?: Poem[];
}



export default function HomePage() {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const isChinese = lang === 'zh-CN' || lang === 'zh-TW';
  const [keyword, setKeyword] = useState('');
  const [featuredColors, setFeaturedColors] = useState<ColorWithPoem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadFeaturedColors();
  }, []);

  const loadFeaturedColors = async () => {
    setLoading(true);
    // 从 colors 表选取代表性中国传统色（覆盖红、绿、黄、紫、蓝、褐、青、橙、无彩色系）
    const FEATURED_NAMES = ['月白', '草绿', '青翠', '金色', '银白', '粉红', '碧绿', '天青', '赭石', '紫檀', '杏黄', '海蓝'];
    const { data: colorList, error } = await supabase
      .from('colors')
      .select('*')
      .in('name', FEATURED_NAMES);

    if (!error && Array.isArray(colorList) && colorList.length > 0) {
      // 批量查询各色彩的代表诗句（独立查询杜绝 PostgREST 关系歧义）
      const colorIds = colorList.map(c => c.id);
      // 名句优先：读取预评分物化视图（每色 top12，与色彩详情页 poemFameScore 同源），替代 id 序最前 2 条
      const { data: poemList } = await supabase
        .from('mv_color_top_poems')
        .select('id, poet, dynasty, color_sentence, color_id')
        .in('color_id', colorIds)
        .order('fame_score', { ascending: false });

      const poemMap: Record<string, { id: string; poet: string; dynasty: string; color_sentence: string }[]> = {};
      if (Array.isArray(poemList)) {
        for (const p of poemList) {
          const cid = String(p.color_id);
          if (!poemMap[cid]) poemMap[cid] = [];
          if (poemMap[cid].length < 2) poemMap[cid].push(p);
        }
      }

      const withPoems = colorList.map(c => ({
        ...c,
        poems: poemMap[String(c.id)] || [],
      }));

      // 按预定名单顺序排列
      withPoems.sort((a, b) => {
        const ia = FEATURED_NAMES.indexOf(a.name);
        const ib = FEATURED_NAMES.indexOf(b.name);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });

      setFeaturedColors(withPoems);
    }
    setLoading(false);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (keyword.trim()) {
      navigate(`/search?keyword=${encodeURIComponent(keyword.trim())}`);
    } else {
      navigate('/search');
    }
  };

  return (
    <MainLayout>
      {/* Hero 区域 */}
      <section className="relative overflow-hidden hero-ink-decor">
        {/* 竖排装饰文字 */}
        <div className="absolute right-4 top-1/2 -translate-y-1/2 hidden lg:flex flex-col gap-2 items-end pointer-events-none select-none z-0">
          <span className="text-vertical-decor opacity-30">詩　色</span>
          <span className="text-vertical-decor opacity-20">中華傳統色彩</span>
        </div>
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-16 md:py-24 relative">
          <div className="max-w-2xl">
            {/* 标题 */}
            <div className="mb-6 opacity-0 intersect:opacity-100 transition-all duration-700 intersect:translate-y-0 translate-y-4">
              <div className="flex items-center gap-2 mb-3">
                <div className="h-px w-8 bg-gradient-to-r from-primary/60 to-zheshi/40" />
                <span className="text-xs text-muted-foreground font-song tracking-[0.2em] uppercase">
                  {t('siteTagline')}
                </span>
              </div>
              <h1 className="text-4xl md:text-5xl font-kai font-bold text-primary leading-tight">
                <SiteLogo size={56} />
              </h1>
            </div>

            <p className="text-sm md:text-base text-muted-foreground font-song leading-relaxed mb-8 opacity-0 intersect:opacity-100 transition-all duration-700 delay-100 intersect:translate-y-0 translate-y-4">{t('siteDesc')}</p>

            {/* 检索框 */}
            <form onSubmit={handleSearch} className="flex gap-2 max-w-lg opacity-0 intersect:opacity-100 transition-all duration-700 delay-200">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder={t('heroSearchPlaceholder')}
                  className="pl-9 bg-background border-border font-song"
                />
              </div>
              <Button type="submit" className="font-song">{t('heroSearchBtn')}</Button>
            </form>

            {/* 快速标签（全部来自新数据库真实中国传统色） */}
            <div className="flex flex-wrap gap-2 mt-4 opacity-0 intersect:opacity-100 transition-all duration-700 delay-300 items-center">
              <span className="text-xs text-muted-foreground font-song mr-1">{t('quickSearch')}：</span>
              {['月白', '天青', '赭石', '草绿', '金色', '粉红', '青翠', '紫檀'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => navigate(`/search?keyword=${encodeURIComponent(tag)}`)}
                  className="text-xs md:text-sm px-2.5 py-1 rounded-full border border-border/80 text-muted-foreground hover:text-foreground hover:border-primary/50 hover:bg-primary/4 transition-all font-kai"
                >
                  {getColorDisplayName(tag, isChinese)}
                </button>
              ))}
            </div>
          </div>

          {/* 装饰性色条（使用库中真实传统色色值：赭石、天青、草绿、金色、紫檀、青翠、月白） */}
          <div className="absolute right-0 top-0 bottom-0 w-1/3 hidden lg:flex items-center justify-end pr-8 gap-2 opacity-25">
            {['#862617', '#93b5cf', '#6a8f56', '#e2af57', '#4c221b', '#009854', '#eef7f2'].map((hex, i) => (
              <div
                key={hex}
                className="w-4 rounded-full transition-all"
                style={{
                  backgroundColor: hex,
                  height: `${60 + i * 20}%`,
                  opacity: 0.5 + i * 0.06
                }}
              />
            ))}
          </div>
        </div>

        {/* 底部淡彩分隔线 */}
        <div className="divider-wash mx-4 md:mx-8" />
      </section>
      {/* 快速导航 */}
      <section className="border-y border-border/60 bg-muted/10">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => navigate('/search')}
              className="flex items-center gap-4 p-4 rounded-lg bg-card/70 border border-border/70 hover:border-primary/45 hover:bg-card transition-all group text-left ink-glow-hover"
            >
              <div className="w-10 h-10 rounded-lg bg-primary/8 flex items-center justify-center group-hover:bg-primary/16 transition-colors">
                <Search className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="font-kai font-semibold text-foreground">{t('searchTitle')}</p>
                <p className="text-xs text-muted-foreground font-song mt-0.5">{t('searchDesc')}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground ml-auto group-hover:text-primary transition-colors" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/visualization')}
              className="flex items-center gap-4 p-4 rounded-lg bg-card/70 border border-border/70 hover:border-primary/45 hover:bg-card transition-all group text-left ink-glow-hover"
            >
              <div className="w-10 h-10 rounded-lg bg-primary/8 flex items-center justify-center group-hover:bg-primary/16 transition-colors">
                <BarChart2 className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="font-kai font-semibold text-foreground">{t('navVisualization')}</p>
                <p className="text-xs text-muted-foreground font-song mt-0.5">{t('vizSubtitle')}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground ml-auto group-hover:text-primary transition-colors" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/my-collection')}
              className="flex items-center gap-4 p-4 rounded-lg bg-card/70 border border-border/70 hover:border-primary/45 hover:bg-card transition-all group text-left ink-glow-hover"
            >
              <div className="w-10 h-10 rounded-lg bg-primary/8 flex items-center justify-center group-hover:bg-primary/16 transition-colors">
                <BookOpen className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="font-kai font-semibold text-foreground">{t('myCollectionTitle')}</p>
                <p className="text-xs text-muted-foreground font-song mt-0.5">{t('myCollectionDesc')}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground ml-auto group-hover:text-primary transition-colors" />
            </button>
          </div>
        </div>
      </section>
      {/* 精选色彩展示 */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-12 md:py-16">
        <div className="flex items-end justify-between mb-8">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="w-4 h-4 text-zheshi" />
              <span className="text-xs text-muted-foreground font-song tracking-widest">{t('featuredColorsLabel')}</span>
            </div>
            <h2 className="text-2xl md:text-3xl font-kai font-bold text-foreground section-title-decor">{t('featuredColors')}</h2>
            <p className="text-sm text-muted-foreground font-song mt-2">{t('featuredColorHint')}</p>
          </div>
          <Button
            variant="ghost"
            onClick={() => navigate('/search')}
            className="hidden md:flex items-center gap-1 text-muted-foreground hover:text-foreground font-song"
          >
            {t('viewAll')} <ChevronRight className="w-4 h-4" />
          </Button>
        </div>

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
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {featuredColors.map((color, i) => (
              <div
                key={color.id}
                className="h-full opacity-0 intersect:opacity-100 transition-all duration-500 intersect:translate-y-0 translate-y-4"
                style={{ transitionDelay: `${i * 50}ms` }}
              >
                <ColorCard
                  color={color}
                  firstPoem={color.poems?.[0]}
                />
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 flex justify-center md:hidden">
          <Button
            variant="outline"
            onClick={() => navigate('/search')}
            className="font-song"
          >
            {t('viewAllColors')} <ChevronRight className="w-4 h-4 ml-1" />
          </Button>
        </div>

        {/* 热门意象推荐：置于精选颜色下方 */}
        <div className="mt-14 md:mt-20 pt-10 md:pt-14 border-t border-border/40">
          <HotImagery />
        </div>
      </section>
      {/* 按色系快速导航 */}
      <section className="bg-muted/15 border-t border-border/50 py-12 md:py-16">
        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <h2 className="text-xl md:text-2xl font-kai font-bold text-foreground mb-6 section-title-decor">{t('exploreByFamily')}</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {COLOR_FAMILIES.map((family) => (
              <button
                key={family}
                type="button"
                onClick={() => navigate(`/search?colorFamily=${encodeURIComponent(family)}`)}
                className="p-4 text-center rounded-lg bg-card/60 border border-border/60 hover:border-primary/45 hover:bg-card/90 transition-all font-kai text-sm text-foreground ink-glow-hover"
              >
                {getColorFamilyLabel(family, t)}
              </button>
            ))}
          </div>

          {/* 水墨分隔线 */}
          <div className="divider-wash my-10 mx-auto max-w-xs" />

          <h2 className="text-xl md:text-2xl font-kai font-bold text-foreground mt-4 mb-6 section-title-decor">{t('exploreByDynasty')}</h2>
          <div className="flex flex-wrap gap-2">
            {DYNASTIES.map((dynasty) => (
              <button
                key={dynasty}
                type="button"
                onClick={() => navigate(`/search?dynasty=${encodeURIComponent(dynasty)}`)}
                className="px-4 py-2 rounded-full border border-border/70 text-sm text-muted-foreground hover:text-foreground hover:border-primary/50 hover:bg-primary/4 transition-all font-kai"
              >
                {getDynastyLabel(dynasty, t)}
              </button>
            ))}
          </div>
        </div>
      </section>
      {/* 学术说明 */}
      <section className="max-w-7xl mx-auto px-4 md:px-8 py-12 md:py-16">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-xl md:text-2xl font-kai font-bold text-foreground mb-4">{t('academicTitle')}</h2>
          <p className="text-sm text-muted-foreground font-song leading-relaxed">
            {t('academicDesc')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-6 mt-8 text-xs text-muted-foreground">
            {['《说文解字》', '《释名》', '《天工开物》', '《本草纲目》', '《芥子园画谱》'].map((book) => (
              <span key={book} className="font-kai">{book}</span>
            ))}
          </div>
        </div>
      </section>
    </MainLayout>
  );
}
