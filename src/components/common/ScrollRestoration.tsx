import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * 页面浏览位置记忆
 * - 离开页面时记录滚动位置（按 location.key 存入 sessionStorage）
 * - 返回（浏览器后退/面包屑返回）时恢复到先前浏览位置
 * - 前进到新页面时回到顶部
 */
const STORAGE_KEY = 'shise-scroll-positions';

function readMap(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, number>) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // 存储不可用时静默降级为不记忆
  }
}

function keyOf(pathname: string, key: string) {
  // POP 恢复时 location.key 与离开时一致，可直接匹配
  return `${key}|${pathname}`;
}

export function ScrollRestoration() {
  const location = useLocation();

  // 记录滚动位置（rAF 节流，避免高频写入）
  useEffect(() => {
    let raf = 0;
    let pending = 0;
    const save = () => {
      raf = 0;
      const y = window.scrollY;
      if (Math.abs(y - pending) < 4) return;
      pending = y;
      const map = readMap();
      map[keyOf(location.pathname, location.key)] = y;
      writeMap(map);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(save);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
      if (pending > 0) {
        const map = readMap();
        map[keyOf(location.pathname, location.key)] = pending;
        writeMap(map);
      }
    };
  }, [location.pathname, location.key]);

  // 进入页面：恢复位置或回到顶部
  useEffect(() => {
    const saved = readMap()[keyOf(location.pathname, location.key)];
    if (!saved) {
      window.scrollTo(0, 0);
      return;
    }
    // 页面数据为异步加载，高度会逐步变化，阶梯重试确保恢复到位
    const delays = [0, 60, 160, 320, 640, 1000];
    const timers = delays.map(d =>
      window.setTimeout(() => {
        const current = window.scrollY;
        if (Math.abs(current - saved) > 4) {
          window.scrollTo({ top: saved, behavior: 'instant' as ScrollBehavior });
        }
      }, d)
    );
    return () => timers.forEach(clearTimeout);
  }, [location.pathname, location.key]);

  return null;
}
