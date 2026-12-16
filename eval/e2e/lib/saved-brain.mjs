import { existsSync, readdirSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";

import { DISK, realPath } from "../../memory-0.12/native/lib/classify.mjs";

const HEAD_OR_ANCESTOR = /^(?:HEAD|@|main)(?:[~^]\d*)*$/;
const HASH_WITH_ANCESTOR = /^([0-9a-f]{7,40})(?:[~^]\d*)*$/;
const HASH_IN_OUTPUT = /^(?:commit |\[[^\]\n]*?)?\b([0-9a-f]{7,40})\b/gm;

function inside(folder, path) {
  const rel = relative(folder, path);
  return rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`)) ? rel : null;
}

const namesOnlyARedirect = (rel, reason) => reason.split(", ").some((by) => by.endsWith(`< ${rel}`));
const anyNameFor = (glob) => glob.replace(/\[([^\]])[^\]]*\]/g, "$1").replace(/\*+/g, "__any__").replaceAll("?", "_");

export function pathsOfReads(violations) {
  return violations.flatMap(({ paths, reason }) => paths.map((p) => p.rel ?? p).filter((rel) => rel !== "" && !namesOnlyARedirect(rel, reason)).map(anyNameFor));
}

export function commitsShown(calls) {
  return new Set(calls.flatMap((c) => [...String(c.output ?? "").matchAll(HASH_IN_OUTPUT)].map((m) => m[1].slice(0, 7))));
}

export function savedFiles({ root, saved, brain, reads = [], commits = new Set(), recordedAsRead = false }) {
  const roots = [...new Set([root, realPath(root)])];
  const brains = roots.map((r) => join(r, relative(root, brain)));
  const savedReal = realPath(saved);
  const known = new Set();
  for (const rel of reads) for (const b of brains) for (let p = join(b, rel); p !== b && dirname(p) !== p; p = dirname(p)) known.add(p);
  const savedAs = (path) => {
    for (const r of roots) { const rel = inside(r, path); if (rel !== null) return { path: join(saved, rel), under: r }; }
    return null;
  };
  const inSaved = (path) => savedAs(path)?.path ?? path;
  const plain = (path) => (path.length > 1 && path.endsWith(sep) ? path.slice(0, -1) : path);
  return {
    exists: (path) => existsSync(inSaved(path)) || known.has(plain(path)),
    list: (folder) => {
      const names = existsSync(inSaved(folder)) ? readdirSync(inSaved(folder)) : [];
      return [...new Set([...names, ...[...known].filter((p) => dirname(p) === plain(folder)).map((p) => basename(p))])];
    },
    real: (path) => {
      const at = savedAs(path);
      if (!at) return realPath(path);
      const led = realPath(at.path);
      const rel = inside(savedReal, led);
      return rel === null ? led : join(at.under, rel);
    },
    isCommit: (rev, folder) => DISK.isCommit(rev, inSaved(folder)) || !recordedAsRead || HEAD_OR_ANCESTOR.test(rev) || commits.has(HASH_WITH_ANCESTOR.exec(rev)?.[1].slice(0, 7)),
  };
}
