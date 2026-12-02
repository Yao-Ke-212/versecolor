/**
 * 诗人简介清洗工具函数
 * 确保诗人简介文本通顺完整，剔除末尾不成句的残断缺漏
 */
export function cleanPoetBio(bio: string | null | undefined): string {
  if (!bio) return '';
  const text = bio.trim();
  if (!text) return '';

  // 极短生平补充句号
  if (text === '生平不详') return '生平不详。';
  if (
    text.endsWith('存诗4首') ||
    text.endsWith('存诗四首') ||
    text.endsWith('仅录此诗') ||
    text.endsWith('有集')
  ) {
    return `${text}。`;
  }

  // 若已以句末完整标点结尾
  if (
    text.endsWith('。') ||
    text.endsWith('！') ||
    text.endsWith('？') ||
    text.endsWith('”') ||
    text.endsWith('』') ||
    text.endsWith('」')
  ) {
    return text;
  }

  // 寻找最后一个句末标点位置
  let lastPeriod = -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '。' || ch === '！' || ch === '？') {
      lastPeriod = i;
    }
  }

  if (lastPeriod > 0) {
    return text.slice(0, lastPeriod + 1).trim();
  }

  return `${text}。`;
}
