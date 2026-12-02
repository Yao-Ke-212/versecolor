import { useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Network } from 'lucide-react';
import type { Color, Poem } from '@/types/types';
import { HighlightedSentence } from '@/components/HighlightedSentence';
import { getDynastyLabel, getColorDisplayName } from '@/lib/dataLabels';
import { extractImageryWord } from '@/lib/colorAspect';
import { useLang } from '@/contexts/LangContext';
import { cn } from '@/lib/utils';

export interface ImageryItem {
  poem: Poem;
  imagery: string;
}

interface Props {
  color: Color;
  items: ImageryItem[];
}

/**
 * 主要意象 · 树状图
 * 中间为该颜色，向外延展出不同的「具体意象」（月光/江水/青山等），
 * 每个意象分支挂载相关诗句，可展开更多，点击诗句查看其文字对照。
 */
export function ImageryTreeChart({ color, items }: Props) {
  const { t, lang } = useLang();
  const isChinese = lang === 'zh-CN' || lang === 'zh-TW';
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<ImageryItem | null>(null);

  // 按具体意象分组
  const groups = items
    .filter(i => i.imagery)
    .reduce<Record<string, ImageryItem[]>>((acc, it) => {
      (acc[it.imagery] = acc[it.imagery] || []).push(it);
      return acc;
    }, {});
  const groupList = Object.entries(groups);

  return (
    <div>
      <div className="space-y-0">
        {/* 根节点：该颜色 */}
        <div className="flex items-center gap-3 pb-4">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full ring-2 ring-border shadow-sm"
            style={{ backgroundColor: color.hex_value }}
          >
            <span
              className="font-kai text-xs font-bold text-white"
              style={{ textShadow: '0 1px 3px rgba(0,0,0,0.55)' }}
            >
              {getColorDisplayName(color.name, isChinese)}
            </span>
          </div>
          <div className="min-w-0">
            <p className="font-kai text-sm font-semibold text-foreground">{t('imageryRoot')}</p>
            <p className="text-[11px] text-muted-foreground font-song">{t('imageryHint')}</p>
          </div>
        </div>

        {/* 具体意象分支 */}
        {groupList.map(([imagery, list]) => {
          const isOpen = expanded[imagery];
          const visible = isOpen ? list : list.slice(0, 3);
          return (
            <div
              key={imagery}
              className="relative ml-6 border-l-2 border-primary/30 pl-5 pb-4"
            >
              <span className="absolute -left-[5px] top-1 h-2.5 w-2.5 rounded-full bg-primary/70" />
              <div className="mb-2 flex items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 font-kai text-xs font-medium text-primary">
                  {imagery}
                </span>
                <span className="text-[11px] text-muted-foreground font-song">
                  {list.length}{t('poemUnit')}
                </span>
              </div>
              <div className="space-y-1.5">
                {visible.map(({ poem }) => {
                  const active = selected?.poem.id === poem.id;
                  return (
                    <button
                      key={poem.id}
                      type="button"
                      onClick={() => setSelected({ poem, imagery })}
                      className={cn(
                        'w-full rounded-md border px-3 py-2 text-left transition-colors',
                        active ? 'border-primary bg-primary/5' : 'border-border/60 hover:bg-muted/40'
                      )}
                    >
                      <p className="line-clamp-1 font-kai text-xs text-foreground/90">
                        「<HighlightedSentence text={poem.color_sentence} keyword={color.name} hex={color.hex_value} />」
                      </p>
                      <p className="mt-0.5 text-[10px] font-song text-muted-foreground/70">
                        {getDynastyLabel(poem.dynasty, t)} · {poem.poet}
                      </p>
                    </button>
                  );
                })}
                {list.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setExpanded(p => ({ ...p, [imagery]: !p[imagery] }))}
                    className="inline-flex items-center gap-1 font-song text-[11px] text-primary hover:underline"
                  >
                    {isOpen ? t('collapseMore') : `${t('expandMore')}（${list.length - 3}）`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 选中诗句的文字对照详情 */}
      {selected && (
        <div className="mt-2 animate-fade-in rounded-lg border border-primary/30 bg-primary/[0.03] p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 font-kai text-xs font-medium text-primary">
                {selected.imagery}
              </span>
              <Link
                to={`/poem/${selected.poem.id}`}
                className="font-song text-[11px] text-primary hover:underline"
              >
                {t('viewFullPoem')} →
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mb-2 font-kai text-sm text-foreground/90">
            「<HighlightedSentence text={selected.poem.color_sentence} keyword={color.name} hex={color.hex_value} />」
          </p>
          {/* 色彩意象 */}
          {selected.poem.color_meaning && (
            <div className="mt-1 p-2 rounded-lg bg-primary/5 border border-primary/20">
              <p className="text-[10px] text-primary/80 font-kai font-semibold mb-1">色彩意象</p>
              <p className="font-song text-[11px] leading-relaxed text-muted-foreground/80">
                {selected.poem.color_meaning}
              </p>
            </div>
          )}
        </div>
      )}

      {groupList.length === 0 && (
        <div className="flex flex-col items-center py-8 text-center">
          <Network className="mb-3 h-8 w-8 text-muted-foreground/40" />
          <p className="font-song text-sm text-muted-foreground">{t('noImageryData')}</p>
        </div>
      )}
    </div>
  );
}

/** 从诗句列表构建意象分组数据 */
export function buildImageryItems(poems: Poem[]): ImageryItem[] {
  return poems
    .map(p => ({ poem: p, imagery: extractImageryWord(p.color_sentence || '') }))
    .filter(i => i.imagery);
}