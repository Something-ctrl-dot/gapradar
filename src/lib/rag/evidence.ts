
import type { RagResponse } from "./contracts";

type Source = {
  review_id: string;
  review_text: string;
  brand: string;
  language: string;
};

export function normalizeEvidence(text: string) {
  return text.normalize("NFKC").trim()
    .toLowerCase().replace(/\s+/g, " ");
}

export function duplicateGroups(sources: Source[]) {
  const groups = new Map<string, string[]>();

  for (const source of sources) {
    const key = normalizeEvidence(source.review_text);
    const ids = groups.get(key) || [];
    ids.push(source.review_id);
    groups.set(key, ids);
  }

  for (const ids of groups.values()) ids.sort();

  return groups;
}

export function verifiedRanks(
  hits: RagResponse["results"],
  sources: Source[],
  eligibleIds: Set<string>
) {
  const sourceMap = new Map(
    sources.map(r => [r.review_id, r])
  );

  const ranks = new Map<string, number>();
  const seen = new Set<string>();

  for (const hit of hits) {
    const source = sourceMap.get(hit.review_id);

    if (
      !source ||
      source.review_text !== hit.review_text ||
      source.brand !== hit.brand ||
      source.language !== hit.language
    ) {
      throw new Error("Retrieved evidence mismatch");
    }

    if (seen.has(hit.review_id)) {
      throw new Error("Repeated retrieval ID");
    }

    seen.add(hit.review_id);

    if (eligibleIds.has(hit.review_id)) {
      ranks.set(
        hit.review_id,
        Number(hit.similarity.toFixed(6))
      );
    }
  }

  return ranks;
}

export function rankEvidence<T extends { review_id: string }>(
  rows: T[],
  ranks: Map<string, number>
): T[] {
  return [...rows].sort((a, b) =>
    (ranks.get(b.review_id) ?? -2) -
    (ranks.get(a.review_id) ?? -2) ||
    a.review_id.localeCompare(b.review_id)
  );
}
