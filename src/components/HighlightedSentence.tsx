import { splitByKeyword } from '@/lib/highlightSentence';

interface Props {
  text: string | null | undefined;
  /** 需要高亮的色彩词 */
  keyword?: string | null;
  /** 色彩十六进制值，用于生成和谐的高亮底色 */
  hex?: string | null;
  className?: string;
}

/**
 * 诗句高亮组件：把诗句中提及 / 指代颜色的色彩词做柔和突出显示。
 * 采用色彩自身的低透明度底色 + 同色细下划线，确保“能看出重点且视觉和谐不突兀”。
 */
export function HighlightedSentence({ text, keyword, hex, className }: Props) {
  const segments = splitByKeyword(text, keyword);
  const tint = hex ? `${hex}24` : 'hsl(var(--primary) / 0.14)';
  const line = hex ?? 'hsl(var(--primary))';

  return (
    <span className={className}>
      {segments.map((seg, i) =>
        seg.match ? (
          <mark
            key={i}
            className="rounded-sm font-semibold text-foreground"
            style={{
              backgroundColor: tint,
              borderBottom: `2px solid ${line}`,
              padding: '0 2px',
            }}
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </span>
  );
}