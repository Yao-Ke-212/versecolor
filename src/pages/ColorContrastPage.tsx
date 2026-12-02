import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Palette, Sparkles } from 'lucide-react';
import { supabase } from '@/db/supabase';
import type { Color, Poem } from '@/types/types';
import { useLang } from '@/contexts/LangContext';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { splitByKeyword } from '@/lib/highlightSentence';
import { getDynastyLabel } from '@/lib/dataLabels';
import { ContrastRadialChart } from '@/components/ContrastRadialChart';
import { MainLayout } from '@/components/layouts/MainLayout';

/**
 * 色彩对照主页面（无需登录）
 * 选择一个颜色 → 查看可旋转的放射圆环对照 + 诗句列表
 */
export default function ColorContrastPage() {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const [colors, setColors] = useState<Color[]>([]);
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState<Color | null>(null);
  const [poems, setPoems] = useState<Poem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.from('colors').select('*').order('name').then(({ data }) => {
      const list = Array.isArray(data) ? (data as Color[]) : [];
      setColors(list);
      if (list.length > 0) setSelected(list[0]);
    });
  }, []);

  const loadPoems = useCallback(async (color: Color) => {
    setLoading(true);
    const { data } = await supabase
      .from('poems')
      .select('*')
      .eq('color_id', color.id)
      .order('created_at', { ascending: true })
      .limit(60);
    setPoems(Array.isArray(data) ? (data as Poem[]) : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (selected) loadPoems(selected);
  }, [selected, loadPoems]);

  const filtered = useMemo(() => {
    const q = keyword.trim();
    if (!q) return colors;
    return colors.filter(c => c.name.includes(q));
  }, [colors, keyword]);

  const sortedPoems = useMemo(() => {
    const direct = poems.filter(p => p.mention_type === 'direct');
    const others = poems.filter(p => p.mention_type !== 'direct');
    return [...direct, ...others];
  }, [poems]);

  return (
    <MainLayout>
    <div className="min-h-[60vh] pb-16">
      {/* 页面标题 */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 pt-8 md:pt-12 pb-6">
        <h1 className="text-2xl md:text-3xl font-kai font-bold text-foreground text-balance">{t('contrastPageTitle')}</h1>
        <p className="mt-2 text-sm text-muted-foreground font-song text-pretty max-w-2xl">{t('contrastPageDesc')}</p>
      </div>

      <div className="max-w-7xl mx-auto px-4 md:px-8">
        {/* 选色区 */}
        <div className="mb-6">
          <div className="relative max-w-md mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              placeholder={t('contrastPickColor')}
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {filtered.slice(0, 60).map(c => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelected(c)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border transition-all ${
                  selected?.id === c.id
                    ? 'border-primary bg-primary/10 shadow-sm'
                    : 'border-border bg-card hover:border-primary/40'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full shrink-0 border border-border/50" style={{ backgroundColor: c.hex_value }} />
                <span className="text-xs font-kai text-foreground">{c.name}</span>
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="text-sm text-muted-foreground font-song py-2">{t('noContrastData')}</p>
            )}
          </div>
        </div>

        {selected && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* 放射圆环 */}
            <div className="lg:col-span-3 rounded-xl border border-border/60 bg-card/40 p-4 md:p-6">
              <div className="flex items-center gap-2 mb-3">
                <Palette className="w-4 h-4 text-primary" />
                <h2 className="text-base font-kai font-semibold text-foreground">
                  {selected.name}
                  <span className="ml-2 text-xs text-muted-foreground font-song">{selected.hex_value}</span>
                </h2>
              </div>
              {loading ? (
                <div className="flex items-center justify-center py-20">
                  <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
                </div>
              ) : poems.length > 0 ? (
                <ContrastRadialChart color={selected} poems={poems} onPoemClick={p => navigate(`/poem/${p.id}`)} />
              ) : (
                <p className="text-sm text-muted-foreground font-song text-center py-12">{t('noContrastData')}</p>
              )}
            </div>

            {/* 诗句列表 */}
            <div className="lg:col-span-2 rounded-xl border border-border/60 bg-card/40 p-4 md:p-6">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4 text-primary" />
                <h2 className="text-base font-kai font-semibold text-foreground">{t('contrastPoemList')}</h2>
              </div>
              <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
                {sortedPoems.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => navigate(`/poem/${p.id}`)}
                    className="w-full text-left rounded-lg border border-border/40 bg-background/60 p-3 hover:border-primary/40 hover:bg-muted/40 transition-colors"
                  >
                    <p className="text-sm font-song text-foreground leading-relaxed">
                      {splitByKeyword(p.color_sentence, selected.name).map((seg, i) =>
                        seg.match ? (
                          <span key={i} className="font-semibold" style={{ color: selected.hex_value }}>{seg.text}</span>
                        ) : (
                          <span key={i}>{seg.text}</span>
                        )
                      )}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground font-song">
                      {getDynastyLabel(p.dynasty, t)}·{p.poet}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    </MainLayout>
  );
}