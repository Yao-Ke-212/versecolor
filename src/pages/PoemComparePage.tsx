import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Sparkles, ImageIcon, Loader2, X, Check, GitCompare, Palette, Download, Layers } from 'lucide-react';
import { supabase } from '@/db/supabase';
import type { Color, Poem } from '@/types/types';
import { useLang } from '@/contexts/LangContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { splitByKeyword } from '@/lib/highlightSentence';
import { getDynastyLabel, getEmotionLabel } from '@/lib/dataLabels';
import { sendStreamRequest } from '@/lib/sse';
import { useIllustrationTasks } from '@/contexts/IllustrationTaskContext';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const FREE_MAX = 10;
const SAME_MAX = 5;

/** 高亮诗句中的色彩词 */
function Highlighted({ text, keyword, hex }: { text: string; keyword: string; hex: string }) {
  return (
    <span>
      {splitByKeyword(text, keyword).map((seg, i) =>
        seg.match ? (
          <span key={i} className="font-semibold" style={{ color: hex }}>{seg.text}</span>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </span>
  );
}

/** 保存 dataURL/blobURL 为文件 */
function saveImage(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** 自由比对：聚合后的完整诗篇实体（以诗为单位，单条诗聚合所有颜色与诗句） */
interface FreePoemEntity {
  key: string;
  poem_title: string;
  poet: string;
  dynasty: string;
  full_text?: string | null;
  creation_background?: string | null;
  color_items: Array<{
    id: string;
    color_id: string;
    color_name: string;
    hex_value: string;
    color_sentence: string;
    color_meaning?: string | null;
    emotion_tags?: string[] | null;
  }>;
}

/** 自由比对单诗对比卡片（展示该诗的全文及包含的全部传统色彩系统） */
function FreePoemCompareCard({
  entity, index,
}: {
  entity: FreePoemEntity; index: number;
}) {
  const { t } = useLang();
  const navigate = useNavigate();

  // 该诗包含的独特颜色
  const uniqueColors = useMemo(() => {
    const map = new Map<string, { id: string; name: string; hex: string }>();
    entity.color_items.forEach(ci => {
      if (!map.has(ci.color_id)) {
        map.set(ci.color_id, { id: ci.color_id, name: ci.color_name, hex: ci.hex_value });
      }
    });
    return Array.from(map.values());
  }, [entity.color_items]);

  return (
    <div className="rounded-xl border border-border/60 bg-card/60 p-4 flex flex-col h-full min-w-0">
      {/* 序号 + 标题 */}
      <div className="flex items-start gap-2 mb-2">
        <span className="shrink-0 w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-bold flex items-center justify-center mt-0.5">
          {index + 1}
        </span>
        <div className="flex-1 min-w-0">
          <p className="font-kai font-semibold text-foreground text-base truncate">《{entity.poem_title}》</p>
          <p className="text-xs text-muted-foreground font-song mt-0.5">
            {getDynastyLabel(entity.dynasty, t)}·{entity.poet}
          </p>
        </div>
      </div>

      {/* 该诗所涉全部传统色彩 */}
      <div className="mb-3 pt-1">
        <p className="text-[10px] text-muted-foreground font-song mb-1.5">诗中所涉中国传统色：</p>
        <div className="flex flex-wrap gap-1.5">
          {uniqueColors.map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate(`/color/${c.id}`)}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border border-border/50 bg-background/80 hover:border-primary/50 text-[11px] font-kai transition-colors"
            >
              <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-border/60" style={{ backgroundColor: c.hex }} />
              <span className="text-foreground">{c.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 色彩诗句与解读 */}
      <div className="space-y-2 mb-3">
        <p className="text-[10px] text-muted-foreground font-song">色彩名句与意象解读：</p>
        {entity.color_items.map((ci) => (
          <div key={ci.id} className="rounded-lg bg-primary/5 border border-primary/20 p-2.5 text-xs font-song">
            <div className="flex items-center gap-1.5 mb-1">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: ci.hex_value }} />
              <span className="font-kai font-semibold text-primary">{ci.color_name}</span>
              {ci.emotion_tags && ci.emotion_tags.length > 0 && (
                <span className="text-[10px] text-muted-foreground ml-auto">
                  {ci.emotion_tags.slice(0, 2).map(tag => getEmotionLabel(tag, t)).join(' · ')}
                </span>
              )}
            </div>
            <p className="text-foreground leading-relaxed">
              <Highlighted text={ci.color_sentence} keyword={ci.color_name} hex={ci.hex_value} />
            </p>
            {ci.color_meaning && (
              <div className="mt-1.5 pt-1.5 border-t border-primary/15">
                <p className="text-[10px] text-primary/80 font-kai font-semibold mb-0.5">色彩意象</p>
                <p className="text-[11px] text-muted-foreground/90 leading-relaxed">
                  {ci.color_meaning}
                </p>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 全文 */}
      {entity.full_text && (
        <div className="rounded-lg bg-background/60 border border-border/40 p-3 mb-2">
          <p className="text-[10px] text-muted-foreground font-song mb-1">{t('compareFullText')}</p>
          <p className="text-xs font-song text-foreground/80 leading-relaxed whitespace-pre-line">{entity.full_text}</p>
        </div>
      )}

      {/* 创作背景 */}
      {entity.creation_background && (
        <div className="mt-auto rounded-lg bg-background/60 border border-border/40 p-3">
          <p className="text-[10px] text-muted-foreground font-song mb-1">{t('compareBackground')}</p>
          <p className="text-xs font-song text-foreground/70 leading-relaxed">{entity.creation_background}</p>
        </div>
      )}
    </div>
  );
}

/** 同色比对意境图卡片：各自生成 + 保存 */
function IllustrationCard({
  poem, color, imageUrl, loading, onSave,
}: {
  poem: Poem; color: Color; imageUrl: string; loading: boolean; onSave: () => void;
}) {
  const { t } = useLang();
  return (
    <div className="rounded-xl border border-border/60 bg-card/60 p-3 flex flex-col min-w-0">
      <p className="text-xs font-kai font-semibold text-foreground mb-1 truncate">{poem.poem_title}</p>
      <p className="text-[11px] font-song text-foreground/80 leading-relaxed mb-2">
        <Highlighted text={poem.color_sentence} keyword={color.name} hex={color.hex_value} />
      </p>
      <div className="rounded-lg overflow-hidden border border-border/40 bg-muted/20 aspect-square flex items-center justify-center relative">
        {loading ? (
          <div className="flex flex-col items-center gap-2">
            <Loader2 className="w-6 h-6 text-primary animate-spin" />
            <span className="text-[10px] text-muted-foreground font-song">{t('sameColorGenerating')}</span>
          </div>
        ) : imageUrl ? (
          <img src={imageUrl} alt={poem.poem_title} className="w-full h-full object-cover" />
        ) : (
          <span className="text-[10px] text-muted-foreground font-song">{t('sameColorNoImage')}</span>
        )}
      </div>
      {imageUrl && (
        <Button variant="outline" size="sm" onClick={onSave} className="mt-2 gap-1.5 h-7 text-[11px]">
          <Download className="w-3 h-3" />
          {t('sameColorSave')}
        </Button>
      )}
    </div>
  );
}

export default function PoemComparePage() {
  const { t } = useLang();
  const navigate = useNavigate();

  // ===== 自由比对（以诗为单位，支持全局比对池，上限 10 首） =====
  const [freeQuery, setFreeQuery] = useState('');
  const [freeEntities, setFreeEntities] = useState<FreePoemEntity[]>([]);
  const [freeSelectedPool, setFreeSelectedPool] = useState<Map<string, FreePoemEntity>>(new Map());
  const [freeSearching, setFreeSearching] = useState(false);
  const [showCompare, setShowCompare] = useState(false);

  // ===== 同色比对（上限 5 首） =====
  const [colors, setColors] = useState<Color[]>([]);
  const [sameColor, setSameColor] = useState<Color | null>(null);
  const [samePoems, setSamePoems] = useState<Poem[]>([]);
  const [sameSelected, setSameSelected] = useState<string[]>([]);
  const [sameKeyword, setSameKeyword] = useState('');
  const [sameDisplayCount, setSameDisplayCount] = useState(30);
  const [sameLoading, setSameLoading] = useState(false);
  const [aiText, setAiText] = useState('');
  const [aiStreaming, setAiStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // ===== 全局意境图任务（退出页面不清零） =====
  const { tasks, startIllustration } = useIllustrationTasks();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'free' | 'same'>(searchParams.get('tab') === 'same' ? 'same' : 'free');
  const [highlightTaskId, setHighlightTaskId] = useState<string | null>(searchParams.get('taskId'));
  const restoreRef = useRef(false);

  useEffect(() => {
    supabase.from('colors').select('*').order('name').then(({ data }) => {
      setColors(Array.isArray(data) ? (data as Color[]) : []);
    });
  }, []);

  // 默认初次加载一批名家咏色代表作，方便用户直接挑选加入自由比对池
  useEffect(() => {
    const loadDefaultFreePoems = async () => {
      const { data: colorList } = await supabase.from('colors').select('id, name, hex_value');
      const colorMap = new Map<string, { name: string; hex: string }>();
      (Array.isArray(colorList) ? colorList : []).forEach(c => {
        colorMap.set(String(c.id), { name: c.name, hex: c.hex_value });
      });

      const { data } = await supabase
        .from('poems')
        .select('*')
        .or('poet.eq.李白,poet.eq.杜甫,poet.eq.苏轼,poet.eq.王维,poet.eq.白居易,poet.eq.李清照')
        .order('id', { ascending: true })
        .limit(30);

      const rows = Array.isArray(data) ? (data as Poem[]) : [];
      const poemMap = new Map<string, FreePoemEntity>();

      for (const r of rows) {
        const key = `${r.poem_title || '无题'}__${r.poet || '佚名'}`;
        const cInfo = r.color_id ? colorMap.get(String(r.color_id)) : null;
        const colorName = cInfo?.name || '传统色';
        const colorHex = cInfo?.hex || '#8B7355';

        if (!poemMap.has(key)) {
          poemMap.set(key, {
            key,
            poem_title: r.poem_title,
            poet: r.poet,
            dynasty: r.dynasty,
            full_text: r.full_text,
            creation_background: r.creation_background,
            color_items: [],
          });
        }

        const entity = poemMap.get(key)!;
        if (!entity.full_text && r.full_text) entity.full_text = r.full_text;
        if (!entity.creation_background && r.creation_background) entity.creation_background = r.creation_background;

        if (!entity.color_items.some(item => item.id === r.id)) {
          entity.color_items.push({
            id: r.id,
            color_id: r.color_id,
            color_name: colorName,
            hex_value: colorHex,
            color_sentence: r.color_sentence,
            color_meaning: r.color_meaning,
            emotion_tags: r.emotion_tags,
          });
        }
      }
      setFreeEntities(Array.from(poemMap.values()));
    };

    loadDefaultFreePoems();
  }, []);

  // 自由比对：搜索诗词，并聚合成以诗为单位的实体
  const runFreeSearch = useCallback(async (q: string) => {
    const kw = q.trim();
    if (!kw) return;
    setFreeSearching(true);

    // 先确保色彩字典就绪
    const { data: colorList } = await supabase.from('colors').select('id, name, hex_value');
    const colorMap = new Map<string, { name: string; hex: string }>();
    (Array.isArray(colorList) ? colorList : []).forEach(c => {
      colorMap.set(String(c.id), { name: c.name, hex: c.hex_value });
    });

    const { data } = await supabase
      .from('poems')
      .select('*')
      .or(`poem_title.ilike.%${kw}%,poet.ilike.%${kw}%,color_sentence.ilike.%${kw}%`)
      .order('created_at', { ascending: true })
      .limit(60);

    const rows = Array.isArray(data) ? (data as Poem[]) : [];
    const poemMap = new Map<string, FreePoemEntity>();

    for (const r of rows) {
      const key = `${r.poem_title || '无题'}__${r.poet || '佚名'}`;
      const cInfo = r.color_id ? colorMap.get(String(r.color_id)) : null;
      const colorName = cInfo?.name || '未知色';
      const colorHex = cInfo?.hex || '#8B7355';

      if (!poemMap.has(key)) {
        poemMap.set(key, {
          key,
          poem_title: r.poem_title,
          poet: r.poet,
          dynasty: r.dynasty,
          full_text: r.full_text,
          creation_background: r.creation_background,
          color_items: [],
        });
      }

      const entity = poemMap.get(key)!;
      if (!entity.full_text && r.full_text) entity.full_text = r.full_text;
      if (!entity.creation_background && r.creation_background) entity.creation_background = r.creation_background;

      if (!entity.color_items.some(item => item.id === r.id)) {
        entity.color_items.push({
          id: r.id,
          color_id: r.color_id,
          color_name: colorName,
          hex_value: colorHex,
          color_sentence: r.color_sentence,
          color_meaning: r.color_meaning,
          emotion_tags: r.emotion_tags,
        });
      }
    }

    setFreeEntities(Array.from(poemMap.values()));
    setFreeSearching(false);
  }, []);

  // 勾选/反选全局自由比对池（上限 10 首）
  const toggleFree = (entity: FreePoemEntity) => {
    setFreeSelectedPool(prev => {
      const next = new Map(prev);
      if (next.has(entity.key)) {
        next.delete(entity.key);
        if (next.size < 2) setShowCompare(false);
      } else {
        if (next.size >= FREE_MAX) {
          toast.error(`自由比对上限最多为 ${FREE_MAX} 首诗词`);
          return prev;
        }
        next.set(entity.key, entity);
      }
      return next;
    });
  };

  const removeFromPool = (key: string) => {
    setFreeSelectedPool(prev => {
      const next = new Map(prev);
      next.delete(key);
      if (next.size < 2) setShowCompare(false);
      return next;
    });
  };

  const clearFreePool = () => {
    setFreeSelectedPool(new Map());
    setShowCompare(false);
  };

  const freeSelectedEntities = useMemo(
    () => Array.from(freeSelectedPool.values()),
    [freeSelectedPool]
  );

  const startCompare = () => {
    if (freeSelectedEntities.length < 2) {
      toast.error('请至少在比对池中选择 2 首诗词以开展深度比对');
      return;
    }
    setShowCompare(true);
  };

  // 同色比对：加载某颜色的诗句（全量拉取，不截断）
  const loadSamePoems = useCallback(async (color: Color) => {
    setSameColor(color);
    setSameSelected([]);
    setSameKeyword('');
    setSameDisplayCount(30);
    setAiText('');
    setSameLoading(true);
    const { data, error } = await supabase
      .from('poems')
      .select('*')
      .eq('color_id', color.id)
      .order('id', { ascending: true })
      .limit(3000);
    if (!error && data) {
      setSamePoems(Array.isArray(data) ? (data as Poem[]) : []);
    } else {
      setSamePoems([]);
    }
    setSameLoading(false);
  }, []);

  const toggleSame = (id: string) => {
    setSameSelected(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= SAME_MAX) {
        toast.error(`同色比对上限最多为 ${SAME_MAX} 首诗句`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const sameSelectedPoems = useMemo(
    () => samePoems.filter(p => sameSelected.includes(p.id)),
    [samePoems, sameSelected]
  );

  // 同色比对：二次过滤诗句列表（支持按诗句、诗人、诗名即时检索）
  const filteredSamePoems = useMemo(() => {
    if (!sameKeyword.trim()) return samePoems;
    const kw = sameKeyword.trim().toLowerCase();
    return samePoems.filter(p =>
      (p.color_sentence || '').toLowerCase().includes(kw) ||
      (p.poet || '').toLowerCase().includes(kw) ||
      (p.poem_title || '').toLowerCase().includes(kw) ||
      (p.full_text || '').toLowerCase().includes(kw) ||
      (p.dynasty || '').toLowerCase().includes(kw)
    );
  }, [samePoems, sameKeyword]);

  // 分页截取展示（默认展示 sameDisplayCount 条）
  const displayedSamePoems = useMemo(() => {
    return filteredSamePoems.slice(0, sameDisplayCount);
  }, [filteredSamePoems, sameDisplayCount]);

  // 从任务小组件跳回：按 query 参数恢复颜色与诗句选择
  useEffect(() => {
    if (restoreRef.current || colors.length === 0) return;
    const cid = searchParams.get('color');
    const pids = searchParams.get('poems');
    if (!cid) return;
    const c = colors.find(x => x.id === cid);
    if (!c) return;
    restoreRef.current = true;
    loadSamePoems(c).then(() => {
      if (pids) setSameSelected(pids.split(',').filter(Boolean));
    });
  }, [colors, searchParams, loadSamePoems]);

  // AI 文字解析（流式）— 优化 prompt
  const runAiExplain = useCallback(async () => {
    if (!sameColor || sameSelectedPoems.length < 2) {
      toast.error(t('compareMinNeeded'));
      return;
    }
    setAiText('');
    setAiStreaming(true);
    abortRef.current = new AbortController();

    const lines = sameSelectedPoems.map((p, i) =>
      `${i + 1}. ${p.poet}《${p.poem_title}》（${p.dynasty}）：${p.color_sentence}`
    ).join('\n');
    const userPrompt = `你是古典诗词色彩学研究者。传统色彩「${sameColor.name}」（色值 ${sameColor.hex_value}）在以下诗句中均有出现：\n${lines}\n\n请严格围绕「${sameColor.name}」这一颜色，从以下维度逐句对比分析这些诗句的细微差异：\n1. 该颜色在句中的具体所指（是自然物象、服饰器物还是抽象象征）；\n2. 该颜色营造的情感氛围（冷暖、明暗、浓淡）；\n3. 该颜色与整体意象、意境的关系。\n要求：先逐句简述（每句2-3句），再用一段话总结这些诗句对「${sameColor.name}」运用上的核心差异与共同审美取向。语言精炼、有学术依据，避免空泛套话，400字以内。`;

    await sendStreamRequest({
      functionUrl: `${supabaseUrl}/functions/v1/ai-color-compare`,
      requestBody: { messages: [{ role: 'user', content: userPrompt }] },
      supabaseAnonKey,
      signal: abortRef.current.signal,
      onData: (data) => {
        if (data === '[DONE]') return;
        try {
          const parsed = JSON.parse(data);
          const chunk = parsed.choices?.[0]?.delta?.content ?? '';
          if (chunk) setAiText(prev => prev + chunk);
        } catch { /* skip */ }
      },
      onComplete: () => setAiStreaming(false),
      onError: () => { setAiStreaming(false); toast.error(t('aiError')); },
    });
  }, [sameColor, sameSelectedPoems, t]);

  // AI 意境图：为每首诗各自生成（全局任务，退出页面不中断）
  const runAiImages = useCallback(() => {
    if (!sameColor || sameSelectedPoems.length < 2) {
      toast.error(t('compareMinNeeded'));
      return;
    }
    startIllustration(sameColor, sameSelectedPoems);
  }, [sameColor, sameSelectedPoems, startIllustration, t]);

  return (
    <MainLayout>
      <div className="min-h-[60vh] pb-16">
        <div className="max-w-7xl mx-auto px-4 md:px-8 pt-8 md:pt-12 pb-6">
          <h1 className="text-2xl md:text-3xl font-kai font-bold text-foreground text-balance">{t('comparePageTitle')}</h1>
          <p className="mt-2 text-sm text-muted-foreground font-song text-pretty max-w-2xl">{t('comparePageDesc')}</p>
        </div>

        <div className="max-w-7xl mx-auto px-4 md:px-8">
          <Tabs value={tab} onValueChange={v => setTab(v as 'free' | 'same')} className="w-full">
            <TabsList className="mb-6">
              <TabsTrigger value="free" className="gap-1.5">
                <GitCompare className="w-3.5 h-3.5" />
                {t('compareTabFree')}
              </TabsTrigger>
              <TabsTrigger value="same" className="gap-1.5">
                <Palette className="w-3.5 h-3.5" />
                {t('compareTabSameColor')}
              </TabsTrigger>
            </TabsList>

            {/* ===== 自由比对（以诗为单位对比） ===== */}
            <TabsContent value="free">
              {showCompare ? (
                /* 对比结果视图：按诗并排对比（自适应网格，最多10首） */
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <Layers className="w-4 h-4 text-primary" />
                    <h2 className="text-base font-kai font-semibold text-foreground">
                      {t('compareResultTitle')}（共聚合对比 {freeSelectedEntities.length} 首诗篇）
                    </h2>
                    <Button variant="ghost" size="sm" onClick={() => setShowCompare(false)} className="ml-auto h-7 text-xs text-muted-foreground hover:text-foreground">
                      {t('compareBackToSelect')}
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {freeSelectedEntities.map((entity, i) => (
                      <FreePoemCompareCard key={entity.key} entity={entity} index={i} />
                    ))}
                  </div>
                </div>
              ) : (
                /* 选择视图：全局比对池 + 自由检索/名篇精选，不限定同一检索结果集，上限10首 */
                <>
                  {/* 全局自由比对池横幅 */}
                  <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 mb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-2">
                        <GitCompare className="w-4 h-4 text-primary" />
                        <span className="font-kai text-sm font-semibold text-foreground">
                          自由比对池
                        </span>
                        <span className="text-xs font-song text-muted-foreground">
                          （已选 <strong className="text-primary">{freeSelectedPool.size}</strong> / {FREE_MAX} 首，跨检索词常驻保存，选 2 首以上即可比对）
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {freeSelectedPool.size > 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={clearFreePool}
                            className="h-7 text-xs font-song text-muted-foreground hover:text-destructive"
                          >
                            清空比对池
                          </Button>
                        )}
                        <Button
                          onClick={startCompare}
                          disabled={freeSelectedPool.size < 2}
                          size="sm"
                          className="gap-1.5 h-8 font-song text-xs"
                        >
                          <GitCompare className="w-3.5 h-3.5" />
                          开始自由比对 ({freeSelectedPool.size}首)
                        </Button>
                      </div>
                    </div>

                    {/* 已选诗词胶囊列表 */}
                    {freeSelectedPool.size === 0 ? (
                      <p className="text-xs font-song text-muted-foreground/80 py-1">
                        尚未选择诗词。您可以在下方直接勾选名家咏色诗，或在搜索框中跨多次搜索勾选不同诗词加入比对池。
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {freeSelectedEntities.map(entity => (
                          <span
                            key={entity.key}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-card border border-border text-xs font-kai text-foreground shadow-2xs"
                          >
                            <span>《{entity.poem_title}》· {entity.poet}</span>
                            <button
                              type="button"
                              onClick={() => removeFromPool(entity.key)}
                              className="text-muted-foreground hover:text-destructive rounded-full p-0.5"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 搜索框 */}
                  <div className="relative max-w-lg mb-4">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      value={freeQuery}
                      onChange={e => { setFreeQuery(e.target.value); runFreeSearch(e.target.value); }}
                      placeholder="搜索诗名、诗人或诗句（如 静夜思、李白、春风）..."
                      className="pl-9"
                    />
                  </div>

                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs text-muted-foreground font-song">
                      {freeQuery.trim() ? `搜索结果（共 ${freeEntities.length} 首诗篇）` : '名家经典咏色诗作推荐（点击即可加入全局比对池）：'}
                    </p>
                  </div>

                  <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                    {freeSearching && (
                      <div className="flex items-center justify-center py-8">
                        <Loader2 className="w-5 h-5 text-primary animate-spin" />
                      </div>
                    )}
                    {!freeSearching && freeEntities.length === 0 && freeQuery.trim() && (
                      <p className="text-sm text-muted-foreground font-song py-6 text-center">{t('noContrastData')}</p>
                    )}
                    {freeEntities.map(entity => {
                      const checked = freeSelectedPool.has(entity.key);
                      // 提取这首诗涉及的所有传统色彩
                      const colorNames = Array.from(new Set(entity.color_items.map(ci => ci.color_name)));
                      return (
                        <button
                          key={entity.key}
                          type="button"
                          onClick={() => toggleFree(entity)}
                          className={`w-full text-left rounded-lg border p-3 transition-colors flex items-start gap-2.5 ${
                            checked ? 'border-primary bg-primary/5 ring-1 ring-primary/30' : 'border-border/40 bg-card/40 hover:border-primary/40'
                          }`}
                        >
                          <span className={`shrink-0 mt-1 w-4 h-4 rounded border flex items-center justify-center ${checked ? 'bg-primary border-primary' : 'border-border'}`}>
                            {checked && <Check className="w-3 h-3 text-primary-foreground" />}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <span className="text-sm font-kai font-semibold text-foreground">《{entity.poem_title}》</span>
                              <span className="text-xs text-muted-foreground font-song">{getDynastyLabel(entity.dynasty, t)}·{entity.poet}</span>
                              <div className="flex items-center gap-1 ml-auto flex-wrap">
                                {entity.color_items.slice(0, 4).map(ci => (
                                  <span
                                    key={ci.id}
                                    className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-muted/60 border border-border/40 font-kai text-foreground/80"
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: ci.hex_value }} />
                                    {ci.color_name}
                                  </span>
                                ))}
                                {colorNames.length > 4 && (
                                  <span className="text-[10px] text-muted-foreground font-song">+{colorNames.length - 4}色</span>
                                )}
                              </div>
                            </div>
                            <p className="text-xs font-song text-muted-foreground line-clamp-2">
                              {entity.color_items[0]?.color_sentence || entity.full_text || '暂无诗句'}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </TabsContent>

            {/* ===== 同色比对 ===== */}
            <TabsContent value="same">
              {/* 选色（展示库中全部真实中国传统色） */}
              <div className="flex flex-wrap gap-2 mb-5 max-h-48 overflow-y-auto p-1 border rounded-lg bg-card/20">
                {colors.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => loadSamePoems(c)}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border transition-all ${
                      sameColor?.id === c.id ? 'border-primary bg-primary/10 shadow-sm ring-1 ring-primary' : 'border-border bg-card hover:border-primary/40'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full shrink-0 border border-border/50" style={{ backgroundColor: c.hex_value }} />
                    <span className="text-xs font-kai text-foreground">{c.name}</span>
                  </button>
                ))}
              </div>

              {sameColor && (
                <>
                  {/* AI 意境图小窗跳转比对闭环高亮横幅 */}
                  {highlightTaskId && tasks[highlightTaskId] && (
                    <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 mb-4 flex flex-col md:flex-row items-center gap-4 animate-fade-in">
                      <div className="shrink-0 w-28 h-28 md:w-32 md:h-32 rounded-lg overflow-hidden border border-border bg-muted/40 shadow-sm">
                        {tasks[highlightTaskId].url ? (
                          <img
                            src={tasks[highlightTaskId].url}
                            alt={tasks[highlightTaskId].poemTitle}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground font-song">
                            意境图绘制中...
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <Sparkles className="w-4 h-4 text-primary" />
                          <span className="font-kai text-sm font-semibold text-foreground">
                            已从AI意境图小窗载入：《{tasks[highlightTaskId].poemTitle}》· {tasks[highlightTaskId].poet}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded-full border text-primary border-primary/30 font-kai">
                            {tasks[highlightTaskId].colorName}
                          </span>
                        </div>
                        <p className="text-xs font-song text-muted-foreground leading-relaxed mb-3">
                          已完整联动该诗作意境画卷与传统色彩「{tasks[highlightTaskId].colorName}」。您可以在下方诗句列表中继续勾选最多 {SAME_MAX} 首诗，展开同色不同诗人的色彩意象对比与深度解析。
                        </p>
                        <div className="flex items-center gap-2">
                          {tasks[highlightTaskId].url && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => saveImage(tasks[highlightTaskId].url!, `${tasks[highlightTaskId].poemTitle}-${tasks[highlightTaskId].colorName}.png`)}
                              className="text-xs font-song h-8 gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              下载此意境画
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setHighlightTaskId(null)}
                            className="text-xs font-song h-8 text-muted-foreground hover:text-foreground"
                          >
                            收起提示
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 检索过滤与完全展示控制工具栏 */}
                  <div className="bg-card border border-border/70 rounded-lg p-3.5 mb-4 space-y-2.5">
                    <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          value={sameKeyword}
                          onChange={(e) => setSameKeyword(e.target.value)}
                          placeholder={`在「${sameColor.name}」全部诗句中检索诗句、诗人、诗名...`}
                          className="pl-9 bg-background text-sm font-song h-9"
                        />
                        {sameKeyword && (
                          <button
                            type="button"
                            onClick={() => setSameKeyword('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs"
                          >
                            清空
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {filteredSamePoems.length > sameDisplayCount && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSameDisplayCount(filteredSamePoems.length)}
                            className="text-xs font-song h-9"
                          >
                            完全展示全部 ({filteredSamePoems.length}首)
                          </Button>
                        )}
                        {sameDisplayCount > 30 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSameDisplayCount(30)}
                            className="text-xs font-song h-9 text-muted-foreground"
                          >
                            收起部分
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between text-xs text-muted-foreground font-song gap-2 pt-1 border-t border-border/30">
                      <span>
                        颜色「<strong className="text-foreground">{sameColor.name}</strong>」共包含 <strong className="text-primary">{samePoems.length}</strong> 首诗句
                        {sameKeyword && `（筛选出 ${filteredSamePoems.length} 首）`}
                        ，当前已展示 {displayedSamePoems.length} 首
                      </span>
                      <span>已选比对：<strong className="text-foreground">{sameSelected.length}</strong> / {SAME_MAX} 首</span>
                    </div>
                  </div>

                  {sameLoading ? (
                    <div className="text-center py-12 text-sm text-muted-foreground font-song">
                      正在加载「{sameColor.name}」全部诗词数据...
                    </div>
                  ) : filteredSamePoems.length === 0 ? (
                    <p className="text-sm text-muted-foreground font-song py-8 text-center bg-card/30 rounded-lg border border-dashed border-border">
                      {samePoems.length === 0 ? t('sameColorNoPoems') : '未找到匹配的诗句，请尝试其他关键词'}
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
                        {displayedSamePoems.map(p => {
                          const checked = sameSelected.includes(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => toggleSame(p.id)}
                              className={`text-left rounded-lg border p-3 transition-colors flex items-start gap-2 ${
                                checked ? 'border-primary bg-primary/5 ring-1 ring-primary/40' : 'border-border/40 bg-card/40 hover:border-primary/40'
                              }`}
                            >
                              <span className={`shrink-0 mt-0.5 w-4 h-4 rounded border flex items-center justify-center ${checked ? 'bg-primary border-primary' : 'border-border'}`}>
                                {checked && <Check className="w-3 h-3 text-primary-foreground" />}
                              </span>
                              <span className="flex-1 min-w-0">
                                <span className="text-sm font-song text-foreground block leading-relaxed">
                                  <Highlighted text={p.color_sentence} keyword={sameColor.name} hex={sameColor.hex_value} />
                                </span>
                                <span className="text-[11px] text-muted-foreground font-song mt-1 block">
                                  {getDynastyLabel(p.dynasty, t)}·{p.poet} 《{p.poem_title}》
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* 加载更多诗句控制 */}
                      {filteredSamePoems.length > displayedSamePoems.length && (
                        <div className="text-center mb-6">
                          <Button
                            variant="outline"
                            onClick={() => setSameDisplayCount((prev: number) => Math.min(prev + 60, filteredSamePoems.length))}
                            className="font-song text-xs"
                          >
                            加载更多诗句（还有 {filteredSamePoems.length - displayedSamePoems.length} 首，或点击上方“完全展示全部”）
                          </Button>
                        </div>
                      )}
                    </>
                  )}

                  {/* AI 操作 */}
                  {sameSelectedPoems.length >= 2 && (
                    <div className="flex flex-wrap gap-3 mb-4">
                      <Button onClick={runAiExplain} disabled={aiStreaming} variant="default" className="gap-2">
                        <Sparkles className="w-4 h-4" />
                        {aiStreaming ? t('sameColorGenerating') : t('sameColorExplain')}
                      </Button>
                      <Button onClick={runAiImages} disabled={sameSelectedPoems.some(p => tasks[p.id]?.status === 'loading')} variant="outline" className="gap-2">
                        <ImageIcon className="w-4 h-4" />
                        {sameSelectedPoems.some(p => tasks[p.id]?.status === 'loading') ? t('sameColorGenerating') : t('sameColorIllustrate')}
                      </Button>
                    </div>
                  )}

                  {/* AI 文字解析 */}
                  {aiText && (
                    <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 mb-4">
                      <p className="text-xs font-kai font-semibold text-primary mb-2 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />{t('sameColorExplainTitle')}
                      </p>
                      <p className="text-sm font-song text-foreground/85 leading-relaxed whitespace-pre-line">{aiText}</p>
                    </div>
                  )}

                  {/* 各自意境图并排比对（来自全局任务，可跨页面查看） */}
                  {sameSelectedPoems.length >= 2 && sameSelectedPoems.some(p => tasks[p.id]) && (
                    <div className="rounded-xl border border-border/60 bg-card/40 p-4 mb-4">
                      <p className="text-xs font-kai font-semibold text-foreground mb-3 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" />{t('sameColorIllustrationTitle')}
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {sameSelectedPoems.map(p => (
                          <IllustrationCard
                            key={p.id}
                            poem={p}
                            color={sameColor}
                            imageUrl={tasks[p.id]?.url || ''}
                            loading={tasks[p.id]?.status === 'loading'}
                            onSave={() => saveImage(tasks[p.id]?.url || '', `${sameColor.name}_${p.poet}_${p.poem_title}.png`)}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </MainLayout>
  );
}