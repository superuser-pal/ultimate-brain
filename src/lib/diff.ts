interface Line { mark: " " | "-" | "+"; text: string }

function diffLines(o: readonly string[], n: readonly string[]): Line[] {
  const L = Array.from({ length: o.length + 1 }, () => new Array<number>(n.length + 1).fill(0));
  for (let i = o.length - 1; i >= 0; i -= 1) {
    for (let j = n.length - 1; j >= 0; j -= 1) L[i]![j] = o[i] === n[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
  }
  const out: Line[] = [];
  let i = 0;
  let j = 0;
  while (i < o.length && j < n.length) {
    if (o[i] === n[j]) { out.push({ mark: " ", text: o[i]! }); i += 1; j += 1; }
    else if (L[i + 1]![j]! >= L[i]![j + 1]!) out.push({ mark: "-", text: o[i++]! });
    else out.push({ mark: "+", text: n[j++]! });
  }
  while (i < o.length) out.push({ mark: "-", text: o[i++]! });
  while (j < n.length) out.push({ mark: "+", text: n[j++]! });
  return out;
}

const split = (text: string): string[] => text.replace(/\r\n/g, "\n").split("\n");

export function lineDiff(before: string, after: string): string[] {
  return diffLines(split(before), split(after)).filter(({ mark }) => mark !== " ").map(({ mark, text }) => `${mark} ${text}`);
}

const withoutLastBreak = (lines: string[]): string[] => (lines.at(-1) === "" ? lines.slice(0, -1) : lines);

export function unifiedDiff(before: string, after: string, context = 3): string {
  const lines = diffLines(withoutLastBreak(split(before)), withoutLastBreak(split(after)));
  const changed = lines.flatMap(({ mark }, index) => (mark === " " ? [] : [index]));
  const hunks: Array<[number, number]> = [];
  for (const index of changed) {
    const start = Math.max(0, index - context);
    const end = Math.min(lines.length, index + context + 1);
    const last = hunks.at(-1);
    if (last !== undefined && start <= last[1]) last[1] = end;
    else hunks.push([start, end]);
  }
  const out: string[] = [];
  let oldLine = 1;
  let newLine = 1;
  let at = 0;
  for (const [start, end] of hunks) {
    for (; at < start; at += 1) { oldLine += 1; newLine += 1; }
    const part = lines.slice(start, end);
    const oldCount = part.filter(({ mark }) => mark !== "+").length;
    const newCount = part.filter(({ mark }) => mark !== "-").length;
    const range = (line: number, count: number) => `${count === 0 ? line - 1 : line}${count === 1 ? "" : `,${count}`}`;
    out.push(`@@ -${range(oldLine, oldCount)} +${range(newLine, newCount)} @@`, ...part.map(({ mark, text }) => `${mark}${text}`));
    oldLine += oldCount;
    newLine += newCount;
    at = end;
  }
  return out.join("\n");
}
