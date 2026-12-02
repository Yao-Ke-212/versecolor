// 诗句色彩词 / 意象高亮工具：将文本按关键词切分为片段，便于在诗句中突出显示色彩词。

export interface Segment {
  text: string;
  match: boolean;
}

/**
 * 按关键词（色彩词）将文本切分为片段。
 * 命中的片段 match=true，可用于高亮渲染。
 */
export function splitByKeyword(text: string | null | undefined, keyword: string | null | undefined): Segment[] {
  if (!text) return [];
  if (!keyword || keyword.length === 0) return [{ text, match: false }];

  const result: Segment[] = [];
  let rest = text;
  let idx = rest.indexOf(keyword);

  if (idx === -1) return [{ text, match: false }];

  while (idx !== -1) {
    if (idx > 0) result.push({ text: rest.slice(0, idx), match: false });
    result.push({ text: keyword, match: true });
    rest = rest.slice(idx + keyword.length);
    idx = rest.indexOf(keyword);
  }
  if (rest.length > 0) result.push({ text: rest, match: false });
  return result;
}