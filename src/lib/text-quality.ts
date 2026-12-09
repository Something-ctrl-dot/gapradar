export function canonicalReviewText(text: string) {
  return text.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

export function textQuality<T extends { review_id: string; review_text: string }>(rows: T[]) {
  const groups = new Map<string, string[]>();
  for (const row of rows) {
    const key = canonicalReviewText(row.review_text);
    const ids = groups.get(key) ?? [];
    ids.push(row.review_id);
    groups.set(key, ids);
  }
  const repeatedIds = new Set<string>();
  for (const ids of groups.values()) {
    if (ids.length > 1) ids.forEach(id => repeatedIds.add(id));
  }
  return { uniqueTexts: groups.size, excessRepeatedTexts: rows.length - groups.size, repeatedIds };
}
