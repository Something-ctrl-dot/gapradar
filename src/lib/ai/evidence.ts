export function validExcerpt(text: string, quote: string) {
  const q = quote.trim();
  if (!q || !text.includes(q)) return false;
  if (q === text.trim()) return true;
  if (q.length < Math.min(15, text.trim().length)) return false;
  let start = text.indexOf(q);
  while (start >= 0) {
    const before = text[start - 1] || " ";
    const after = text[start + q.length] || " ";
    if (!/[\p{L}\p{N}\p{M}]/u.test(before) && !/[\p{L}\p{N}\p{M}]/u.test(after)) return true;
    start = text.indexOf(q, start + 1);
  }
  return false;
}
