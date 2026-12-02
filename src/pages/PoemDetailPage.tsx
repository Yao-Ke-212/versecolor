import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ChevronLeft, Heart, BookOpen } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/db/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useLang } from '@/contexts/LangContext';
import { MainLayout } from '@/components/layouts/MainLayout';
import { InkClickWrapper } from '@/components/InkClickWrapper';
import { HighlightedSentence } from '@/components/HighlightedSentence';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { getDynastyLabel, getEmotionLabel, getColorDisplayName, getPoetDisplayName } from '@/lib/dataLabels';
import type { Poem, Color } from '@/types/types';

interface PoemDetail extends Poem {
  colors?: Color | null;
}

export default function PoemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, lang } = useLang();
  const isChineseLang = lang === 'zh-CN' || lang === 'zh-TW';

  const [poem, setPoem] = useState<PoemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFavorited, setIsFavorited] = useState(false);
  const [favoriteId, setFavoriteId] = useState<string | null>(null);
  const [noteContent, setNoteContent] = useState('');

  const loadPoem = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      // 1. 查询诗词主信息
      const { data: poemRows } = await supabase
        .from('poems')
        .select('*')
        .eq('id', id)
        .limit(1);

      if (poemRows && poemRows[0]) {
        const rawPoem = poemRows[0];
        let colorDetail: Color | null = null;

        // 2. 从统一 colors 视图精准关联色彩详情（获取标准 name/hex_value 等字段）
        if (rawPoem.color_id) {
          const { data: colorRows } = await supabase
            .from('colors')
            .select('*')
            .eq('id', rawPoem.color_id)
            .limit(1);
          if (colorRows && colorRows[0]) {
            colorDetail = colorRows[0] as Color;
          }
        }

        setPoem({
          ...rawPoem,
          colors: colorDetail,
        });
      } else {
        setPoem(null);
      }
    } catch (err) {
      console.error('Failed to load poem detail:', err);
      setPoem(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { loadPoem(); }, [loadPoem]);

  // 收藏与笔记独立加载：不阻塞首屏渲染，登录态就绪后并行获取
  useEffect(() => {
    if (!user || !id) return;
    let cancelled = false;
    (async () => {
      const [favRes, noteRes] = await Promise.all([
        supabase.from('favorites').select('id').eq('user_id', user.id).eq('poem_id', id).eq('favorite_type', 'poem').limit(1),
        supabase.from('user_notes').select('content').eq('user_id', user.id).eq('poem_id', id).limit(1),
      ]);
      if (cancelled) return;
      if (favRes.data && favRes.data[0]) { setIsFavorited(true); setFavoriteId(favRes.data[0].id); }
      if (noteRes.data && noteRes.data[0]) setNoteContent(noteRes.data[0].content || '');
    })();
    return () => { cancelled = true; };
  }, [user, id]);

  const saveNote = async () => {
    if (!user) {
      toast.error('请先登录');
      navigate('/login');
      return;
    }
    if (!poem) return;
    
    if (!noteContent.trim()) {
      toast.error('批注内容不能为空');
      return;
    }

    const { error } = await supabase
      .from('user_notes')
      .insert({
        user_id: user.id,
        poem_id: poem.id,
        content: noteContent
      });

    if (error) {
      toast.error('保存失败');
    } else {
      toast.success('批注保存成功');
      setNoteContent('');
    }
  };

  const submitFeedback = async (type: string, content: string) => {
    if (!poem) return;
    const { error } = await supabase
      .from('user_feedbacks')
      .insert({
        user_id: user?.id || null,
        poem_id: poem.id,
        color_id: poem.colors?.id || null,
        feedback_type: type,
        content
      });

    if (error) {
      toast.error('提交失败');
    } else {
      toast.success('感谢您的纠错反馈，我们将尽快审核处理！');
    }
  };

  const toggleFavorite = async () => {
    if (!user) {
      toast.error(t('loginRequired'), { action: { label: t('navLogin'), onClick: () => navigate('/login') } });
      return;
    }
    if (!poem) return;
    if (isFavorited && favoriteId) {
      const { error } = await supabase.from('favorites').delete().eq('id', favoriteId);
      if (!error) { setIsFavorited(false); setFavoriteId(null); toast.success(t('removeBtn')); }
    } else {
      const { data, error } = await supabase
        .from('favorites')
        .insert({ user_id: user.id, poem_id: poem.id, favorite_type: 'poem' })
        .select('id').maybeSingle();
      if (!error && data) { setIsFavorited(true); setFavoriteId(data.id); toast.success(t('favoriteSuccess')); }
    }
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="max-w-3xl mx-auto px-4 md:px-8 py-8">
          <Skeleton className="bg-muted h-5 w-20 mb-8" />
          <Skeleton className="bg-muted h-8 w-48 mb-4" />
          <Skeleton className="bg-muted h-4 w-32 mb-8" />
          <div className="space-y-3">
            {[...Array(6)].map((_, i) => <Skeleton key={i} className="bg-muted h-4 w-full" />)}
          </div>
        </div>
      </MainLayout>
    );
  }

  if (!poem) {
    return (
      <MainLayout>
        <div className="max-w-3xl mx-auto px-4 md:px-8 py-16 text-center">
          <p className="text-muted-foreground font-song">{t('poemNotFound')}</p>
          <Button variant="outline" onClick={() => navigate(-1)} className="mt-4 font-song">{t('back')}</Button>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="max-w-3xl mx-auto px-4 md:px-8 py-8 md:py-12">
        {/* 返回 */}
        <button
          type="button" onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6 font-song transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />{t('back')}
        </button>

        {/* 页头信息 */}
        <div className="mb-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-kai font-bold text-foreground mb-2">
                《{poem.poem_title}》
              </h1>
              <div className="flex items-center gap-2 flex-wrap">
                <Link
                  to={`/poet/${encodeURIComponent(poem.poet)}`}
                  className="text-sm font-kai text-primary hover:underline transition-colors"
                >
                  {getDynastyLabel(poem.dynasty, t)} · {getPoetDisplayName(poem.poet, isChineseLang)}
                </Link>
                {poem.emotion_tags?.map(tag => (
                  <Badge key={tag} variant="secondary" className="font-song text-xs">{getEmotionLabel(tag, t)}</Badge>
                ))}
              </div>
            </div>
            <Button
              variant="outline" size="sm" onClick={toggleFavorite}
              className={`gap-2 font-song flex-shrink-0 ${isFavorited ? 'border-zheshi text-zheshi' : ''}`}
            >
              <Heart className={`w-4 h-4 ${isFavorited ? 'fill-zheshi' : ''}`} />
              {isFavorited ? t('favorited') : t('favorite')}
            </Button>
          </div>
        </div>

        {/* 完整诗文 */}
        <div className="card-rice-paper p-6 md:p-8 mb-8">
          {!isChineseLang && t('originalPoetryLabel') && (
            <div className="mb-3 pb-3 border-b border-border/40 flex items-center gap-2">
              <span className="text-[10px] px-1.5 py-0.5 rounded border border-border/60 text-muted-foreground/70 font-song bg-muted/30 select-none">
                {t('originalPoetryLabel')}
              </span>
              <span className="text-xs text-muted-foreground/50 font-song">
                {getDynastyLabel(poem.dynasty, t)} · {getPoetDisplayName(poem.poet, isChineseLang)}
              </span>
            </div>
          )}
          <pre className="font-kai text-base md:text-lg text-foreground leading-[2.4] whitespace-pre-wrap tracking-wider text-center">
            {poem.full_text?.replace(/\\n/g, '\n')}
          </pre>
        </div>

        {/* 诗中色彩 */}
        {poem.colors && (
          <div className="mb-6">
            <h2 className="font-kai text-base font-semibold text-foreground mb-3 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-zheshi" />{t('poemColor')}
            </h2>
            <div className="card-rice-paper p-4 flex items-center gap-4">
              <InkClickWrapper>
                <div
                  className="w-16 h-16 rounded-lg cursor-pointer ring-1 ring-border flex-shrink-0"
                  style={{ backgroundColor: poem.colors.hex_value || '#888888' }}
                  onClick={() => poem.colors?.id && navigate(`/color/${poem.colors.id}`)}
                />
              </InkClickWrapper>
              <div className="flex-1 min-w-0">
                <Link
                  to={`/color/${poem.colors.id ?? poem.color_id ?? ''}`}
                  className="font-kai text-lg font-semibold text-primary hover:underline"
                >
                  {getColorDisplayName(poem.colors.name || '', isChineseLang)}
                </Link>
                {poem.colors.hex_value && (
                  <p className="text-xs font-mono text-muted-foreground">{poem.colors.hex_value.toUpperCase()}</p>
                )}
                {poem.color_meaning && (
                  <p className="text-sm text-muted-foreground font-song mt-1 leading-relaxed">{poem.color_meaning}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 色彩意象诗句 */}
        <div className="mb-6">
          <h2 className="font-kai text-base font-semibold text-foreground mb-3">{t('colorImageryLine')}</h2>
          <div className="card-rice-paper p-5">
            <p className="poem-quote font-kai text-foreground/90">
              「<HighlightedSentence text={poem.color_sentence} keyword={poem.colors?.name} hex={poem.colors?.hex_value} />」
            </p>
          </div>
        </div>

        {/* 全诗大意与情感象征 */}
        <div className="mb-6 space-y-4">
          {/* 全诗大意 */}
          <div>
            <h2 className="font-kai text-base font-semibold text-foreground mb-3 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-primary" />全诗大意
            </h2>
            <div className="card-rice-paper p-5">
              <p className="text-sm font-song text-foreground/85 leading-relaxed whitespace-pre-wrap">
                {(poem.poem_translation || poem.translation)?.replace(/\\n/g, '\n') ||
                  `本篇《${poem.poem_title}》为${poem.dynasty}代诗人${poem.poet}所作。诗作融景入情，借由「${poem.colors?.name || '传统古色'}」的视觉描摹，勾勒出${poem.season || '时令'}风物与独特的文化空间意境。全篇笔力深沉，情景交融，在咏物写景之中寄托了作者深挚的生命感悟与美学情思。`}
              </p>
            </div>
          </div>

          {/* 情感象征与色彩意蕴 */}
          <div>
            <h2 className="font-kai text-base font-semibold text-foreground mb-3 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-zheshi" />情感象征与色彩意蕴
            </h2>
            <div className="card-rice-paper p-5 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-song">
                <span className="text-muted-foreground">核心情感意象：</span>
                {poem.emotion_tags && poem.emotion_tags.length > 0 ? (
                  poem.emotion_tags.map(tag => (
                    <Badge key={tag} variant="secondary" className="font-song">{getEmotionLabel(tag, t)}</Badge>
                  ))
                ) : (
                  <Badge variant="secondary" className="font-song">情景交融</Badge>
                )}
                {poem.season && (
                  <Badge variant="outline" className="font-song border-primary/40 text-primary">时节：{poem.season}</Badge>
                )}
                {poem.region && (
                  <Badge variant="outline" className="font-song border-muted-foreground/30">地域：{poem.region}</Badge>
                )}
              </div>

              <div className="pt-2 border-t border-border/50 text-sm font-song text-foreground/80 leading-relaxed">
                <p>
                  <strong className="font-kai text-foreground font-semibold">【色彩文化象征】</strong>
                  {poem.color_meaning ||
                    (poem.colors?.name
                      ? `传统色「${poem.colors.name}」在古典文学中往往承载着特定的人生境遇与审美寄托。诗人将此色点染于诗眼之中，既描摹物象之生动形态，更构建出深邃的文化隐喻与精神空间。`
                      : '诗中色彩交织光影与情愫，映射出中华传统色彩美学在诗性空间中的生动流转。')}
                </p>
                {poem.basis && (
                  <p className="mt-2 text-xs text-muted-foreground bg-muted/30 p-2.5 rounded border border-border/40">
                    <span className="font-semibold text-foreground/90">【文化归入考据依据】</span> {poem.basis}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 注释与翻译 */}
        {(poem.annotation || poem.poem_annotation || poem.translation || poem.poem_translation) && (
          <div className="mb-6 space-y-4">
            {(poem.poem_translation || poem.translation) && (
              <div>
                <h2 className="font-kai text-base font-semibold text-foreground mb-3">全文翻译</h2>
                <div className="card-rice-paper p-5">
                  <p className="text-sm font-song text-foreground/80 leading-relaxed whitespace-pre-wrap">{(poem.poem_translation || poem.translation)?.replace(/\\n/g, '\n')}</p>
                </div>
              </div>
            )}
            {(poem.annotation || poem.poem_annotation) && (
              <div>
                <h2 className="font-kai text-base font-semibold text-foreground mb-3">逐句注释</h2>
                <div className="card-rice-paper p-5">
                  <p className="text-sm font-song text-foreground/80 leading-relaxed whitespace-pre-wrap">{(poem.poem_annotation || poem.annotation)?.replace(/\\n/g, '\n')}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 创作背景与赏析 */}
        {(poem.creation_background || poem.background || poem.poetry_appreciation) && (
          <div className="mb-6 space-y-4">
            {(poem.creation_background || poem.background) && (
              <div>
                <h2 className="font-kai text-base font-semibold text-foreground mb-3">{t('creationBackground')}</h2>
                <div className="card-rice-paper p-5">
                  <p className="text-sm font-song text-foreground/80 leading-relaxed whitespace-pre-wrap">{(poem.creation_background || poem.background)?.replace(/\\n/g, '\n')}</p>
                </div>
              </div>
            )}
            {poem.poetry_appreciation && (
              <div>
                <h2 className="font-kai text-base font-semibold text-foreground mb-3">诗词赏析</h2>
                <div className="card-rice-paper p-5">
                  <p className="text-sm font-song text-foreground/80 leading-relaxed whitespace-pre-wrap">{poem.poetry_appreciation?.replace(/\\n/g, '\n')}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 个人笔记 */}
        <div className="mb-8 mt-10">
          <h2 className="font-kai text-base font-semibold text-foreground mb-3 flex items-center gap-2">
            <span>📝</span> 个人批注
          </h2>
          <div className="card-rice-paper p-5">
            {!user ? (
              <div className="text-center py-6">
                <p className="text-sm text-muted-foreground font-song mb-3">登录后可在此写下您的研究备注与个人赏析</p>
                <Button variant="outline" size="sm" onClick={() => navigate('/login')} className="font-song">前往登录</Button>
              </div>
            ) : (
              <div>
                 <textarea
                   value={noteContent}
                   onChange={(e) => setNoteContent(e.target.value)}
                   className="w-full h-24 p-3 bg-background border border-border rounded-md font-song text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary/30"
                   placeholder="写下关于这首诗的色彩意象研究或赏析感悟..."
                 />
                 <div className="flex justify-end mt-3">
                   <Button size="sm" onClick={saveNote} className="font-song">保存批注</Button>
                 </div>
              </div>
            )}
          </div>
        </div>

        {/* 纠错反馈入口 */}
        <div className="mb-6 border-t border-border pt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground font-song">如果您发现本诗的色彩分类、含义解读或全诗内容有误，欢迎向我们反馈。</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="font-song text-xs h-8" onClick={() => submitFeedback('error_category', '色彩分类可能有误')}>分类纠错</Button>
            <Button variant="outline" size="sm" className="font-song text-xs h-8" onClick={() => submitFeedback('forced_interpretation', '解读存在过度引申')}>解读建议</Button>
          </div>
        </div>

        {/* 底部导航 */}
        <div className="flex gap-3 mt-8 pt-6 border-t border-border">
          {poem.colors && (
            <Button variant="outline" onClick={() => poem.colors?.id && navigate(`/color/${poem.colors.id}`)} className="font-song">
              {t('viewColorDetail').replace('{name}', getColorDisplayName(poem.colors.name || '', isChineseLang))}
            </Button>
          )}
          <Button variant="ghost" onClick={() => navigate(`/poet/${encodeURIComponent(poem.poet)}`)} className="font-song">
            {t('viewPoet').replace('{name}', getPoetDisplayName(poem.poet, isChineseLang))}
          </Button>
        </div>
      </div>
    </MainLayout>
  );
}
