import { useMemo, useRef, useState, useCallback } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import type { Color } from '@/types/types';
import { inferColorAspect, ASPECT_META } from '@/lib/colorAspect';
import type { AspectType } from '@/lib/colorAspect';
import { getDynastyLabel } from '@/lib/dataLabels';
import { useLang } from '@/contexts/LangContext';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import type { Poem } from '@/types/types';
import { poemFameScore, pickDiverse } from '@/lib/poemFame';

export interface RadialNode {
  aspect: string;
  poems: Poem[];
}

interface Props {
  color: Color;
  poems: Poem[];
  /** 点击诗句回调（查看文字对照） */
  onPoemClick?: (poem: Poem) => void;
}

/**
 * 对照图谱 · 放射状（Radial）
 * 由中心色彩节点向四周扩散：先按表意方向扇区分组，
 * 每个扇区内沿放射线排布相关诗句节点，可逐扇区展开更多。
 * 支持鼠标/触摸拖拽旋转整个圆环。
 */
export function ContrastRadialChart({ color, poems, onPoemClick }: Props) {
  const { t, lang } = useLang();
  const isChinese = lang === 'zh-CN' || lang === 'zh-TW';
  const svgRef = useRef<SVGSVGElement>(null);
  const [rotation, setRotation] = useState(0);
  const dragRef = useRef({ active: false, startAngle: 0, startRotation: 0, moved: false });

  // 按表意方向分组，组内按知名度排序（优先展示知名代表句）
  const groups = useMemo(() => {
    const map = new Map<string, Poem[]>();
    poems.forEach(p => {
      const aspect = inferColorAspect(p);
      if (!aspect) return;
      const list = map.get(aspect) || [];
      list.push(p);
      map.set(aspect, list);
    });
    map.forEach(list => list.sort((a, b) => poemFameScore(b) - poemFameScore(a)));
    return Array.from(map.entries());
  }, [poems, color?.name]);

  // 计算指针相对圆心的角度
  const pointerAngle = useCallback((e: React.PointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return 0;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return 0;
    const p = pt.matrixTransform(ctm.inverse());
    return (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI;
  }, []);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startAngle: pointerAngle(e),
      startRotation: rotation,
      moved: false,
    };
  }, [pointerAngle, rotation]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragRef.current.active) return;
    const cur = pointerAngle(e);
    let delta = cur - dragRef.current.startAngle;
    // 归一化到 [-180,180]
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    if (Math.abs(delta) > 1) dragRef.current.moved = true;
    setRotation(dragRef.current.startRotation + delta);
  }, [pointerAngle]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    dragRef.current.active = false;
    try { (e.currentTarget as SVGSVGElement).releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  }, []);

  // 节点点击：若本次发生过拖拽则忽略
  const handleNodeClick = useCallback((p: Poem) => {
    if (dragRef.current.moved) return;
    onPoemClick?.(p);
  }, [onPoemClick]);

  if (groups.length === 0) {
    return <p className="text-sm text-muted-foreground font-song text-center py-8">{t('noContrastData')}</p>;
  }

  const size = 760;
  const cx = size / 2;
  const cy = size / 2;
  const ringR = 300;      // 表意方向扇区标题所在半径
  const sectorDeg = 360 / groups.length;

  return (
    <div className="w-full overflow-x-auto">
      <div className="min-w-max mx-auto relative" style={{ width: size, maxWidth: '100%' }}>
        {/* 操作提示 + 复位 */}
        <div className="flex items-center justify-center gap-3 mb-2">
          <span className="text-[11px] text-muted-foreground font-song">{t('radialDragHint')}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setRotation(0)}
            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="w-3 h-3 mr-1" />
            {t('radialReset')}
          </Button>
        </div>

        <svg
          ref={svgRef}
          viewBox={`0 0 ${size} ${size}`}
          className="w-full h-auto select-none cursor-grab active:cursor-grabbing touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <g transform={`rotate(${rotation} ${cx} ${cy})`}>
            {/* 放射引导线 */}
            {groups.map(([, list], gi) => {
              const mid = (gi + 0.5) * sectorDeg - 90;
              const rad = (mid * Math.PI) / 180;
              const x2 = cx + Math.cos(rad) * ringR;
              const y2 = cy + Math.sin(rad) * ringR;
              return (
                <line
                  key={`line-${gi}`}
                  x1={cx}
                  y1={cy}
                  x2={x2}
                  y2={y2}
                  stroke="currentColor"
                  className="text-border"
                  strokeWidth={1.2}
                  strokeDasharray="3 5"
                />
              );
            })}

            {/* 中心色彩节点 */}
            <g>
              <circle cx={cx} cy={cy} r={64} fill={color.hex_value} opacity={0.14} />
              <circle
                cx={cx}
                cy={cy}
                r={44}
                fill={color.hex_value}
                stroke="currentColor"
                className="stroke-border"
                strokeWidth={1.5}
              />
              <text x={cx} y={cy - 6} textAnchor="middle" className="fill-foreground font-kai" fontSize={16} fontWeight={700}>
                {color.name}
              </text>
              <text x={cx} y={cy + 14} textAnchor="middle" className="fill-muted-foreground font-song" fontSize={10}>
                {t('contrastCenter')}
              </text>
            </g>

            {/* 表意方向扇区（弧形标题 + 诗句节点） */}
            {groups.map(([aspect, list], gi) => {
              const start = gi * sectorDeg - 90;
              const midRad = ((start + sectorDeg / 2) * Math.PI) / 180;

              // 弧形路径（沿环带写表意方向名）
              const arcPath = describeArc(cx, cy, ringR, start, start + sectorDeg);

              return (
                <g key={`sector-${aspect}`}>
                  {/* 环带弧 */}
                  <path
                    d={arcPath}
                    fill="none"
                    stroke="currentColor"
                    className="text-primary/50"
                    strokeWidth={26}
                    strokeLinecap="butt"
                    opacity={0.16}
                  />
                  <text
                    fontSize={13}
                    fontWeight={600}
                    className="fill-foreground font-kai"
                  >
                    <textPath href={`#radial-arc-${gi}`} startOffset="50%" textAnchor="middle">
                      {t(ASPECT_META[aspect as AspectType].i18nKey)}（{list.length}）
                    </textPath>
                  </text>
                  <path id={`radial-arc-${gi}`} d={arcPath} fill="none" stroke="none" />

                  {/* 扇区内诗句节点：沿半径向外排布（保证作者多样性） */}
                  {pickDiverse(list, 3).map((p, pi, picked) => {
                    const pickedCount = picked.length;
                    const nodeR = ringR - 110 - pi * 55;
                    const ang = start + sectorDeg * ((pi + 1) / (pickedCount + 1));
                    const rad = (ang * Math.PI) / 180;
                    const x = cx + Math.cos(rad) * nodeR;
                    const y = cy + Math.sin(rad) * nodeR;
                    // 与外环弧形标题（textPath）完全一致的切向角度：
                    // 文字沿弧切线方向排布、字头朝外，旋转到扇区朝上时诗句与外环标题一同正向可读
                    const textAngle = ang + 90;
                    const sentence = truncateSentence(p.color_sentence || '', 12);
                    const meta = `${getDynastyLabel(p.dynasty, t)}·${p.poet}`;
                    const w = Math.max(sentence.length * 12.5, meta.length * 10) + 10;
                    return (
                      <g key={p.id} className="cursor-pointer" onClick={() => handleNodeClick(p)}>
                        <line x1={cx + Math.cos(rad) * 46} y1={cy + Math.sin(rad) * 46} x2={x} y2={y} stroke="currentColor" className="text-primary/40" strokeWidth={1} />
                        <g transform={`rotate(${textAngle} ${x} ${y})`}>
                          {/* 文字背景：遮挡穿过的引导线，并与外环环带保持间距不互相遮盖 */}
                          <rect
                            x={x + 8}
                            y={y - 12}
                            width={w}
                            height={30}
                            rx={4}
                            fill="hsl(var(--background))"
                            opacity={0.85}
                            className="pointer-events-none"
                          />
                          <text
                            x={x + 14}
                            y={y + 2}
                            fontSize={13}
                            fontWeight={600}
                            className="fill-foreground font-song"
                          >
                            {sentence}
                          </text>
                          <text
                            x={x + 14}
                            y={y + 16}
                            fontSize={10}
                            className="fill-muted-foreground font-song"
                          >
                            {meta}
                          </text>
                        </g>
                        {/* 色点置于文字之后绘制，始终可见 */}
                        <circle cx={x} cy={y} r={5} fill={color.hex_value} stroke="white" strokeWidth={1.5} />
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* SVG 下方诗句图例（点击可查看对照） */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-2 max-w-3xl mx-auto">
        {groups.map(([aspect, list]) => (
          <div key={`legend-${aspect}`} className="rounded-lg border border-border/60 bg-card/60 p-3">
            <p className="text-xs font-kai font-semibold text-foreground mb-1.5">
              {t(ASPECT_META[aspect as AspectType].i18nKey)}
            </p>
            {list.slice(0, 3).map(p => (
              <button
                key={`lg-${p.id}`}
                type="button"
                onClick={() => onPoemClick?.(p)}
                className="w-full flex items-center gap-1.5 text-left py-1 px-1.5 rounded hover:bg-muted/60 transition-colors group"
              >
                <ChevronDown className="w-3 h-3 text-muted-foreground group-hover:text-primary shrink-0" />
                <span className="text-[11px] font-song text-foreground/75 group-hover:text-foreground truncate">
                  {p.color_sentence}
                </span>
                <span className="ml-auto shrink-0 text-[10px] text-muted-foreground font-song">
                  {p.poet}
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** 计算弧线路径 */
function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, startAngle + sectorAngleAdjust(endAngle - startAngle));
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

function sectorAngleAdjust(deg: number) {
  // 将扇区略收窄，使环带之间留出缝隙
  return deg * 0.08;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + Math.cos(rad) * r, y: cy + Math.sin(rad) * r };
}

function truncateSentence(s: string, max: number) {
  return s.length > max ? `${s.slice(0, max)}…` : s;
}
