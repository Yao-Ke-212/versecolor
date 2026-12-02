import { BookOpen, Sparkles } from 'lucide-react';
import { useLang } from '@/contexts/LangContext';

interface Props {
  /** 加载进度 0-100 */
  progress: number;
  /** 已采撷诗词数量 */
  loadedCount?: number;
  /** 总诗词数量 */
  totalCount?: number;
  /** 当前色彩名称 */
  colorName?: string;
}

/**
 * 古风加载进度遮罩：在加载全部诗词时展示进度条、百分比与数量，
 * 典雅古风水墨视觉，让使用者清晰感知加载过程。
 */
export function LoadingProgressOverlay({ progress, loadedCount = 0, totalCount = 0, colorName }: Props) {
  const { t, lang } = useLang();
  const isChinese = lang === 'zh-CN' || lang === 'zh-TW';
  const pct = Math.round(Math.min(100, Math.max(0, progress)));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/85 backdrop-blur-md animate-fade-in">
      <div className="flex flex-col items-center gap-5 px-8 py-10 rounded-2xl border border-primary/30 bg-card/95 shadow-2xl max-w-md w-full mx-4 relative overflow-hidden">
        {/* 背景古风水墨花纹装饰 */}
        <div className="absolute -top-10 -right-10 w-36 h-36 bg-primary/5 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-36 h-36 bg-primary/5 rounded-full blur-2xl pointer-events-none" />

        {/* 古风水墨同心圆旋转动效 */}
        <div className="relative w-20 h-20 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border border-primary/20 animate-pulse" />
          <div className="absolute inset-2 rounded-full border-2 border-primary/30 border-dashed animate-[spin_10s_linear_infinite]" />
          <div className="absolute inset-0 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center border border-primary/30 shadow-inner">
            <BookOpen className="w-6 h-6 text-primary animate-pulse" />
          </div>
        </div>

        <div className="text-center space-y-1">
          <div className="flex items-center justify-center gap-1.5 text-primary text-xs font-song">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isChinese ? '墨染千卷 · 诗海拾珍' : 'Gathering from Classics'}</span>
          </div>
          <h3 className="font-kai text-lg md:text-xl font-bold text-foreground tracking-wide">
            {isChinese
              ? `正在汇聚${colorName ? `「${colorName}」` : ''}全部诗词篇章…`
              : t('loadingAllPoems' as Parameters<typeof t>[0])}
          </h3>
          <p className="text-xs text-muted-foreground font-song max-w-xs mx-auto leading-relaxed">
            {isChinese
              ? '卷帙浩繁，正在博览千卷古籍汇集全量咏色诗词，请稍候片刻'
              : 'Traversing the ancient anthologies for all matching verses'}
          </p>
        </div>

        {/* 数量与进度显示 */}
        <div className="w-full space-y-2 bg-muted/30 p-3 rounded-lg border border-border/50">
          <div className="flex items-center justify-between text-xs">
            <span className="font-song text-muted-foreground flex items-center gap-1">
              <span>已采撷诗词：</span>
              <strong className="text-foreground font-mono font-semibold">
                {loadedCount > 0 ? loadedCount.toLocaleString() : '...'}
              </strong>
              {totalCount > 0 && (
                <span className="text-muted-foreground/70 font-mono">
                  / {totalCount.toLocaleString()} 首
                </span>
              )}
            </span>
            <span className="font-kai text-primary font-bold text-sm font-mono">{pct}%</span>
          </div>

          <div className="h-2 w-full rounded-full bg-muted overflow-hidden relative">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary/70 via-primary to-primary transition-all duration-300 ease-out shadow-sm"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground/60 font-song text-center">
          {pct === 100
            ? (isChinese ? '整理完成，正在排版呈现…' : 'Finalizing presentation...')
            : (isChinese ? '调用海量典籍耗时较长，请勿关闭页面' : 'Fetching extensive dataset, please keep open')}
        </p>
      </div>
    </div>
  );
}