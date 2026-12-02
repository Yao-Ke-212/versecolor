import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { supabase } from '@/db/supabase';
import type { Color, Poem } from '@/types/types';

/** 单条意境图生成任务 */
export interface IllustrationTask {
  poemId: string;
  poemTitle: string;
  poet: string;
  colorId: string;
  colorName: string;
  colorHex: string;
  status: 'loading' | 'done' | 'error';
  url: string | null;
  startedAt: number;
}

interface LastRunInfo {
  colorId: string;
  poemIds: string[];
}

interface IllustrationTaskContextValue {
  tasks: Record<string, IllustrationTask>;
  lastRun: LastRunInfo | null;
  startIllustration: (color: Color, poems: Poem[]) => void;
  clearTasks: () => void;
  hasActive: boolean;
}

const IllustrationTaskContext = createContext<IllustrationTaskContextValue | null>(null);

/**
 * 全局意境图任务上下文
 * 挂载在路由外层：用户离开比对页任务不中断，
 * 浮动小组件可持续显示进度并跳转回结果。
 */
export function IllustrationTaskProvider({ children }: { children: ReactNode }) {
  const [tasks, setTasks] = useState<Record<string, IllustrationTask>>({});
  const [lastRun, setLastRun] = useState<LastRunInfo | null>(null);
  const urlRegistry = useRef<string[]>([]);

  const startIllustration = useCallback((color: Color, poems: Poem[]) => {
    const started = Date.now();
    setLastRun({ colorId: color.id, poemIds: poems.map(p => p.id) });
    setTasks(prev => {
      const next = { ...prev };
      poems.forEach(p => {
        // 已在进行中的不重复发起
        if (next[p.id]?.status === 'loading') return;
        next[p.id] = {
          poemId: p.id,
          poemTitle: p.poem_title,
          poet: p.poet,
          colorId: color.id,
          colorName: color.name,
          colorHex: color.hex_value,
          status: 'loading',
          url: null,
          startedAt: started,
        };
      });
      return next;
    });

    poems.forEach(async (p) => {
      // 尊重客观事实：仅将句中与该颜色对应的意象用准确的颜色描绘，
      // 其余景物保持自然真实色彩；整体淡彩水墨、柔和和谐、不单一色调
      const prompt = `Serene traditional Chinese ink-and-light-color painting (淡彩水墨) illustrating the classical poem line: "${p.color_sentence}". Depict the poetic scene faithfully and realistically: ONLY the imagery that corresponds to the color "${color.name}" (hex ${color.hex_value}) is rendered in that exact accurate hue as a gentle accent, while all other objects keep their natural, objectively correct colors (sky blue, grass green, moon white-silver, water blue-grey, natural skin tones). The overall palette is harmonious and well-balanced, with soft natural transitions between ink washes and muted low-saturation tones; the named color appears as an elegant point of emphasis woven naturally into the scene rather than dominating the picture. Elegant brushwork, generous breathing whitespace, peaceful poetic mood, high quality, detailed, vertical composition.`;
      try {
        const { data, error } = await supabase.functions.invoke('ai-color-illustration', {
          body: { prompt, size: '1024x1024' },
        });
        if (error) throw error;
        const b64 = data?.data?.[0]?.b64_json;
        if (!b64) throw new Error('no image');
        const byteChars = atob(b64);
        const bytes = new Uint8Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
        const blob = new Blob([bytes], { type: 'image/png' });
        const url = URL.createObjectURL(blob);
        urlRegistry.current.push(url);
        setTasks(prev => (prev[p.id]
          ? { ...prev, [p.id]: { ...prev[p.id], status: 'done', url } }
          : prev));
      } catch {
        setTasks(prev => (prev[p.id]
          ? { ...prev, [p.id]: { ...prev[p.id], status: 'error', url: null } }
          : prev));
      }
    });
  }, []);

  const clearTasks = useCallback(() => {
    urlRegistry.current.forEach(u => { try { URL.revokeObjectURL(u); } catch { /* ignore */ } });
    urlRegistry.current = [];
    setTasks({});
    setLastRun(null);
  }, []);

  const hasActive = useMemo(
    () => Object.values(tasks).some(x => x.status === 'loading'),
    [tasks]
  );

  const value = useMemo(
    () => ({ tasks, lastRun, startIllustration, clearTasks, hasActive }),
    [tasks, lastRun, startIllustration, clearTasks, hasActive]
  );

  return (
    <IllustrationTaskContext.Provider value={value}>
      {children}
    </IllustrationTaskContext.Provider>
  );
}

export function useIllustrationTasks() {
  const ctx = useContext(IllustrationTaskContext);
  if (!ctx) throw new Error('useIllustrationTasks must be used within IllustrationTaskProvider');
  return ctx;
}
