import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { STRUCTURE_END, STRUCTURE_START } from "./structure.ts";
import { STYLE_END, STYLE_START } from "./style.ts";

const RULES_END = "<!-- ultimate-brain:rules:end -->";

export function myRules(text: string | null): string[] {
  if (text === null) return [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const end = lines.findIndex((line) => line.trim() === RULES_END);
  if (end === -1) return [];
  const heading = lines.findIndex((line, index) => index > end && /^## My rules\s*$/.test(line));
  if (heading === -1) return [];
  const rules: string[] = [];
  let comment = false;
  let block = false;
  for (const raw of lines.slice(heading + 1)) {
    if (/^## /.test(raw)) break;
    const line = raw.trim();
    if (line === STYLE_START || line === STRUCTURE_START) { block = true; continue; }
    if (line === STYLE_END || line === STRUCTURE_END) { block = false; continue; }
    if (block) continue;
    let rest = line;
    let visible = "";
    while (rest !== "") {
      if (comment) {
        const close = rest.indexOf("-->");
        if (close === -1) { rest = ""; break; }
        comment = false;
        rest = rest.slice(close + 3);
        continue;
      }
      const open = rest.indexOf("<!--");
      if (open === -1) { visible += rest; rest = ""; break; }
      visible += rest.slice(0, open);
      comment = true;
      rest = rest.slice(open + 4);
    }
    const kept = visible.trim();
    if (kept === "" || /^#{1,6} /.test(kept)) continue;
    rules.push(kept.replace(/^[-*] /, ""));
  }
  return rules;
}

export async function readMyRules(root: string): Promise<string[]> {
  try {
    return myRules(await readFile(join(root, "AGENTS.md"), "utf8"));
  } catch {
    return [];
  }
}
