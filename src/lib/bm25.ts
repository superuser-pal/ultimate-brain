// Adapted from claude-obsidian scripts/bm25-index.py (`build_index`, `query`) at commit 2e545563172f97f02ecaaaab376ceea1246a0583, MIT License, Copyright (c) 2026 AgriciDaniel.

const K1 = 1.5;
const B = 0.75;

export function bm25Scores(docs: readonly (readonly string[])[], query: readonly string[], exact: (term: string) => boolean): number[] {
  const tfs = docs.map((terms) => {
    const tf = new Map<string, number>();
    for (const term of terms) tf.set(term, (tf.get(term) ?? 0) + 1);
    return tf;
  });
  const n = docs.length;
  const avg = docs.reduce((sum, terms) => sum + terms.length, 0) / (n || 1) || 1;
  const vocab = new Set(tfs.flatMap((tf) => [...tf.keys()]));

  const perTerm = new Map<string, { freq: number[]; idf: number }>();
  for (const term of new Set(query)) {
    const matching = exact(term) ? (vocab.has(term) ? [term] : []) : [...vocab].filter((word) => word.startsWith(term));
    const freq = tfs.map((tf) => matching.reduce((sum, word) => sum + (tf.get(word) ?? 0), 0));
    const df = freq.filter((f) => f > 0).length;
    perTerm.set(term, { freq, idf: Math.log(1 + (n - df + 0.5) / (df + 0.5)) });
  }

  return docs.map((terms, i) => {
    let score = 0;
    for (const term of query) {
      const { freq, idf } = perTerm.get(term)!;
      const f = freq[i]!;
      if (f === 0) continue;
      score += (idf * f * (K1 + 1)) / (f + K1 * (1 - B + (B * terms.length) / avg));
    }
    return score;
  });
}
