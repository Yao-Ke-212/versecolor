import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, X, ChevronRight, Loader2 } from 'lucide-react';
import { supabase } from '@/db/supabase';
import { useLang } from '@/contexts/LangContext';
import { getColorDisplayName } from '@/lib/dataLabels';
import { HOT_IMAGERY, IMAGERY_CATEGORY_ORDER, findImagery, matchImageryColor, getRelatedImagery } from '@/lib/hotImagery';
import type { ImageryCategory } from '@/lib/hotImagery';
import type { Color } from '@/types/types';
import { cn } from '@/lib/utils';

interface Props {
  /** 是否显示标题 */
  showTitle?: boolean;
  /** 紧凑模式 */
  compact?: boolean;
}

/** 库中含该意象词的诗句（含所属色彩） */
interface ImageryPoemRow {
  id: string;
  color_sentence: string;
  poet: string;
  poem_title: string;
  color_id: string;
}

/** 去重后的展示行：同一句诗只算一句，合并其全部关联颜色 */
interface ImageryPoemGroup {
  color_sentence: string;
  poet: string;
  poem_title: string;
  color_ids: string[];
}

const CATEGORY_ICON: Record<ImageryCategory, string> = {
  celestial: '☁',
  landscape: '⛰',
  plant: '🌿',
  animal: '🕊',
  object: '🏮',
  person: '👤',
};

/**
 * 热门意象推荐组件（按分类组织）
 * - 点击意象：展示代表色彩、代表诗句与库中含该意象词的诗句集锦
 * - 支持下钻"再联想"，继续探索相关意象
 */
export function HotImagery({ showTitle = true, compact = false }: Props) {
  const navigate = useNavigate();
  const { t, lang } = useLang();
  const isChinese = lang === 'zh-CN' || lang === 'zh-TW';
  const [colors, setColors] = useState<Color[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [rows, setRows] = useState<ImageryPoemGroup[] | null>(null);
  const [rowsLoading, setRowsLoading] = useState(false);

  useEffect(() => {
    const names = HOT_IMAGERY.map(i => i.colorName);
    supabase.from('colors').select('*').in('name', names).then(({ data }) => {
      if (Array.isArray(data)) setColors(data);
    });
  }, []);

  // 点击意象时实时检索库中含该意象词的诗句
  const handleSelect = useCallback((name: string) => {
    setActive(prev => {
      const next = prev === name ? null : name;
      if (!next) {
        setRows(null);
        return null;
      }
      setRowsLoading(true);
      setRows(null);
      supabase
        .from('poems')
        .select('id, color_sentence, poet, poem_title, color_id')
        .ilike('color_sentence', `%${next}%`)
        .limit(18)
        .then(({ data }) => {
          const all = Array.isArray(data) ? (data as ImageryPoemRow[]) : [];
          // 同一句诗只算一句：按 color_sentence 去重，合并该句的全部关联颜色
          const map = new Map<string, ImageryPoemGroup>();
          all.forEach(r => {
            const g = map.get(r.color_sentence);
            if (g) {
              if (!g.color_ids.includes(r.color_id)) g.color_ids.push(r.color_id);
            } else {
              map.set(r.color_sentence, {
                color_sentence: r.color_sentence,
                poet: r.poet,
                poem_title: r.poem_title,
                color_ids: [r.color_id],
              });
            }
          });
          setRows(Array.from(map.values()).slice(0, 6));
          setRowsLoading(false);
        });
      return next;
    });
  }, []);

  const activeItem = active ? findImagery(active) : undefined;
  const activeColor = activeItem ? matchImageryColor(activeItem, colors) : undefined;
  const related = active ? getRelatedImagery(active) : [];

  const colorById = useCallback((id: string) => colors.find(c => c.id === id), [colors]);

  return (
    <div className={cn('rounded-lg', compact ? '' : 'card-rice-paper p-5 md:p-6')}>
      {showTitle && (
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="w-4 h-4 text-zheshi" />
          <h3 className="font-kai text-base font-semibold text-foreground">{t('hotImageryTitle')}</h3>
          <span className="text-xs text-muted-foreground font-song ml-1">{t('hotImageryHint')}</span>
        </div>
      )}

      {/* 分类组织的意象标签 */}
      <div className="space-y-3">
        {IMAGERY_CATEGORY_ORDER.map(cat => {
          const items = HOT_IMAGERY.filter(i => i.category === cat);
          if (items.length === 0) return null;
          return (
            <div key={cat} className="flex items-start gap-3">
              <span className="w-16 shrink-0 pt-1.5 text-[11px] font-kai text-muted-foreground tracking-wider">
                {t(`imageryCat_${cat}` as Parameters<typeof t>[0])}
              </span>
              <div className="flex flex-wrap gap-1.5 min-w-0">
                {items.map(item => {
                  const c = matchImageryColor(item, colors);
                  const isActive = active === item.name;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => handleSelect(item.name)}
                      className={cn(
                        'group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all font-kai text-[13px]',
                        isActive
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border/70 text-muted-foreground hover:text-foreground hover:border-primary/50 hover:bg-primary/4',
                      )}
                    >
                      {c && (
                        <span
                          className="w-2 h-2 rounded-full ring-1 ring-border/60 shrink-0"
                          style={{ backgroundColor: c.hex_value }}
                        />
                      )}
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* 下钻面板 */}
      {activeItem && (
        <div className="mt-4 p-4 rounded-lg bg-muted/40 border border-border/60 animate-fade-in">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-5 h-5 rounded-md ring-1 ring-border/60 shrink-0"
                style={{ backgroundColor: activeColor?.hex_value || '#8B7355' }}
              />
              <div className="min-w-0">
                <p className="font-kai text-sm font-semibold text-foreground">
                  {activeItem.name}
                  {activeColor && (
                    <>
                      <span className="text-muted-foreground font-normal mx-1">→</span>
                      {getColorDisplayName(activeColor.name, isChinese)}
                    </>
                  )}
                </p>
              </div>
            </div>
            <button type="button" onClick={() => { setActive(null); setRows(null); }} className="text-muted-foreground hover:text-foreground shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-muted-foreground font-kai leading-relaxed mb-3 italic">
            「{activeItem.sentence}」
            <span className="text-muted-foreground/70 ml-1">— {activeItem.poet}《{activeItem.poemTitle}》</span>
          </p>

          {/* 库中含该意象词的诗句集锦 */}
          {rowsLoading ? (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-song py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {t('imagerySearching')}
            </div>
          ) : rows && rows.length > 0 ? (
            <div className="mb-3">
              <p className="text-[11px] text-muted-foreground font-song mb-1.5">
                {t('imageryPoemsTitle')}（{rows.length}{t('poemUnit')}）
              </p>
              <div className="space-y-1">
                {rows.map(r => {
                  const rcs = r.color_ids.map(id => colorById(id)).filter(Boolean) as Color[];
                  return (
                    <button
                      key={r.color_sentence}
                      type="button"
                      onClick={() => rcs[0] && navigate(`/color/${rcs[0].id}`)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted/60 text-left transition-colors group"
                    >
                      <span className="flex shrink-0 items-center">
                        {rcs.map(c => (
                          <span key={c.id} className="w-2.5 h-2.5 rounded-full ring-1 ring-border/50 -ml-1 first:ml-0" style={{ backgroundColor: c.hex_value }} />
                        ))}
                      </span>
                      <span className="flex-1 min-w-0 truncate text-xs font-song text-foreground/80 group-hover:text-foreground">
                        「{r.color_sentence}」
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground font-song">
                        {r.poet}《{r.poem_title}》
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : rows !== null && (
            <p className="text-[11px] text-muted-foreground font-song mb-3">{t('imageryNoPoems')}</p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {activeColor && (
              <button
                type="button"
                onClick={() => navigate(`/color/${'id' in activeColor ? activeColor.id : activeColor.name}`)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-primary/10 text-primary text-xs font-song hover:bg-primary/20 transition-colors"
              >
                {t('viewColorDetailImagery')}
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
            {related.length > 0 && (
              <>
                <span className="text-xs text-muted-foreground font-song">{t('rethink')}：</span>
                {related.map(name => {
                  const ri = findImagery(name);
                  const rc = ri ? matchImageryColor(ri, colors) : undefined;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => handleSelect(name)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-border/70 text-xs font-kai text-muted-foreground hover:text-foreground hover:border-primary/50 transition-all"
                    >
                      {rc && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: rc.hex_value }} />}
                      {name}
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
