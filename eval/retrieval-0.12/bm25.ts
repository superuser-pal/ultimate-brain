// Adapted from claude-obsidian scripts/bm25-index.py (`build_index`, `query`) at commit 2e545563172f97f02ecaaaab376ceea1246a0583, MIT License, Copyright (c) 2026 AgriciDaniel.

export interface Doc {
  key: string;
  terms: string[];
}

export interface Index {
  docs: { key: string; len: number; tf: Map<string, number> }[];
  df: Map<string, number>;
  avg: number;
  tokenize: (text: string) => string[];
}

export function buildIndex(docs: readonly Doc[], tokenize: (text: string) => string[]): Index {
  const built = docs.map((doc) => {
    const tf = new Map<string, number>();
    for (const term of doc.terms) tf.set(term, (tf.get(term) ?? 0) + 1);
    return { key: doc.key, len: doc.terms.length, tf };
  });
  const df = new Map<string, number>();
  for (const doc of built) for (const term of doc.tf.keys()) df.set(term, (df.get(term) ?? 0) + 1);
  const avg = built.reduce((sum, doc) => sum + doc.len, 0) / (built.length || 1) || 1;
  return { docs: built, df, avg, tokenize };
}

export function score(index: Index, query: string, options: { prefix?: boolean; k1?: number; b?: number } = {}): { key: string; score: number }[] {
  const { prefix = false, k1 = 1.5, b = 0.75 } = options;
  const n = index.docs.length;
  const vocab = prefix ? [...index.df.keys()] : [];
  const terms = index.tokenize(query).map((term) => ({ term, matching: prefix ? vocab.filter((word) => word.startsWith(term)) : [term] }));
  const freq = (doc: Index["docs"][number], matching: string[]) => matching.reduce((sum, word) => sum + (doc.tf.get(word) ?? 0), 0);
  const df = new Map(terms.map(({ term, matching }) => [term, prefix ? index.docs.filter((doc) => freq(doc, matching) > 0).length : (index.df.get(term) ?? 0)]));
  const out: { key: string; score: number }[] = [];
  for (const doc of index.docs) {
    let s = 0;
    for (const { term, matching } of terms) {
      const f = freq(doc, matching);
      if (!f) continue;
      const d = df.get(term)!;
      s += (Math.log(1 + (n - d + 0.5) / (d + 0.5)) * f * (k1 + 1)) / (f + k1 * (1 - b + (b * doc.len) / index.avg));
    }
    if (s > 0) out.push({ key: doc.key, score: s });
  }
  return out.sort((x, y) => y.score - x.score || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
}
