import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ImageIcon, Loader2, CheckCircle2, AlertCircle, X, Download, ExternalLink } from 'lucide-react';
import { useIllustrationTasks } from '@/contexts/IllustrationTaskContext';
import { useLang } from '@/contexts/LangContext';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import type { IllustrationTask } from '@/contexts/IllustrationTaskContext';

/**
 * 全局意境图任务浮动小组件
 * 生成期间持续显示进度（含缩略图），完成后可点击缩略图或查看结果弹出高清大图预览。
 * 位置避开右下角回到顶部按钮（bottom-8 right-6），置于其上方。
 */
export function IllustrationTaskWidget() {
  const { t } = useLang();
  const navigate = useNavigate();
  const { tasks, lastRun, clearTasks } = useIllustrationTasks();
  const [collapsed, setCollapsed] = useState(false);
  const [previewTask, setPreviewTask] = useState<IllustrationTask | null>(null);

  const list = Object.values(tasks).sort((a, b) => a.startedAt - b.startedAt);
  if (list.length === 0) return null;

  const total = list.length;
  const done = list.filter(x => x.status === 'done').length;
  const failed = list.filter(x => x.status === 'error').length;
  const active = total - done - failed;
  const finished = active === 0;

  const handleOpenResult = () => {
    // 优先打开第一个已完成的任务大图预览
    const firstDone = list.find(x => x.status === 'done');
    if (firstDone) {
      setPreviewTask(firstDone);
    } else if (lastRun) {
      navigate(`/poem-compare?tab=same&color=${lastRun.colorId}&poems=${lastRun.poemIds.join(',')}`);
    }
  };

  const handleDownload = (url: string, title: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = `诗色意境图_${title}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <>
      <div className="fixed bottom-20 right-6 z-50 w-64 pointer-events-none max-w-[calc(100vw-3rem)]">
        <div className="pointer-events-auto rounded-xl border border-border/70 bg-card/95 backdrop-blur shadow-lg overflow-hidden">
          {/* 头部：状态 + 折叠/清除 */}
          <div className="flex items-center gap-2 px-3 py-2 border-b border-border/50">
            {finished ? (
              failed > 0
                ? <AlertCircle className="w-3.5 h-3.5 text-foreground shrink-0" />
                : <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
            ) : (
              <Loader2 className="w-3.5 h-3.5 text-primary animate-spin shrink-0" />
            )}
            <button
              type="button"
              onClick={() => setCollapsed(c => !c)}
              className="flex-1 min-w-0 text-left"
            >
              <p className="text-xs font-kai font-semibold text-foreground truncate">{t('illusTaskTitle')}</p>
              <p className="text-[10px] text-muted-foreground font-song">
                {finished
                  ? (failed > 0 ? t('illusTaskFailed') : t('illusTaskDone'))
                  : t('illusTaskRunning').replace('{done}', String(done + failed)).replace('{total}', String(total))}
              </p>
            </button>
            {finished && (
              <button
                type="button"
                onClick={clearTasks}
                aria-label={t('illusTaskClear')}
                className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!collapsed && (
            <div className="px-3 py-2">
              <p className="text-[10px] text-muted-foreground font-song mb-1.5">{t('illusTaskHint')}</p>
              {/* 各任务缩略图，点击可直接呼出大图弹窗 */}
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {list.map(task => (
                  <button
                    key={task.poemId}
                    type="button"
                    onClick={() => task.status === 'done' && setPreviewTask(task)}
                    title={`${task.poemTitle}（点击查看大图）`}
                    className="w-12 h-12 rounded-md overflow-hidden border border-border/50 bg-muted/30 flex items-center justify-center shrink-0 cursor-pointer hover:border-primary transition-colors"
                  >
                    {task.status === 'done' && task.url ? (
                      <img src={task.url} alt={task.poemTitle} className="w-full h-full object-cover" />
                    ) : task.status === 'error' ? (
                      <AlertCircle className="w-4 h-4 text-foreground" />
                    ) : (
                      <Loader2 className="w-4 h-4 text-primary animate-spin" />
                    )}
                  </button>
                ))}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={handleOpenResult}
                disabled={!lastRun && done === 0}
                className="w-full h-7 mt-1 text-[11px] gap-1.5"
              >
                <ImageIcon className="w-3 h-3" />
                {t('illusTaskView')}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* 高清意境图大图查看弹窗 */}
      <Dialog open={!!previewTask} onOpenChange={(open) => !open && setPreviewTask(null)}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-xl p-4 sm:p-6 bg-card">
          {previewTask && (
            <div>
              <DialogHeader className="mb-3 text-left">
                <DialogTitle className="font-kai text-lg flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full border border-border/50 inline-block shrink-0"
                    style={{ backgroundColor: previewTask.colorHex }}
                  />
                  《{previewTask.poemTitle}》{t('sameColorIllustrationTitle')}
                </DialogTitle>
                <DialogDescription className="text-xs font-song text-muted-foreground">
                  传统色彩：{previewTask.colorName}（{previewTask.colorHex}）
                </DialogDescription>
              </DialogHeader>

              {/* 意境大图展示区 */}
              <div className="rounded-xl overflow-hidden border border-border/60 bg-muted/20 aspect-square w-full max-h-[50vh] flex items-center justify-center mb-3">
                {previewTask.url ? (
                  <img
                    src={previewTask.url}
                    alt={previewTask.poemTitle}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-xs text-muted-foreground font-song">暂无图片内容</div>
                )}
              </div>

              {/* 意境诗句与作者 */}
              <div className="rounded-lg bg-muted/30 border border-border/40 p-3 mb-4">
                <p className="font-kai text-sm text-foreground/90 leading-relaxed text-center">
                  《{previewTask.poemTitle}》· {previewTask.poet}
                </p>
              </div>

              {/* 操作按钮 */}
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const task = previewTask;
                    setPreviewTask(null);
                    const colorParam = task.colorId || lastRun?.colorId;
                    const poemsParam = lastRun?.poemIds?.length ? lastRun.poemIds.join(',') : task.poemId;
                    const query = new URLSearchParams();
                    query.set('tab', 'same');
                    if (colorParam) query.set('color', colorParam);
                    if (poemsParam) query.set('poems', poemsParam);
                    query.set('taskId', task.poemId);
                    navigate(`/poem-compare?${query.toString()}`);
                  }}
                  className="text-xs font-song gap-1.5 text-primary hover:text-primary hover:bg-primary/5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  前往比对页完整查看
                </Button>
                <div className="flex items-center gap-2 ml-auto">
                  {previewTask.url && (
                    <Button
                      size="sm"
                      onClick={() => handleDownload(previewTask.url!, previewTask.poemTitle)}
                      className="text-xs font-song gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      下载保存图片
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPreviewTask(null)}
                    className="text-xs font-song"
                  >
                    关闭
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
