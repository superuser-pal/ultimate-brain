import { posix } from "node:path";

import { NOTION_TEXT, said } from "../text/words.ts";

export const FROM_THE_BRAIN_MARKER = "<!-- from-the-brain -->";
const LINE = /^- (\S.*?) \(\[([^\]\n]+)\]\(([^)\s]+)\)\)$/;

export function sectionLine(line: string): { text: string; title: string; link: string } | null {
  const match = LINE.exec(line);
  if (match === null || /^[a-z][a-z0-9+.-]*:/i.test(match[3]!)) return null;
  return { text: match[1]!, title: match[2]!, link: match[3]! };
}

export function contentLines(content: string): string[] {
  return content.replace(/\n+$/, "").split("\n");
}

export function splitSection(body: string): { above: string; lines: string[]; section: string | null } {
  const at = body.split("\n").indexOf(FROM_THE_BRAIN_MARKER);
  if (at < 0) return { above: body, lines: [], section: null };
  const rows = body.split("\n");
  const above = rows.slice(0, at).join("\n");
  const section = rows.slice(at).join("\n");
  return { above: above === "" ? "" : `${above}\n`, lines: rows.slice(at + 1).filter((row) => row.startsWith("- ")), section };
}

export function linkedPath(documentPath: string, link: string): string {
  const folder = documentPath.includes("/") ? documentPath.slice(0, documentPath.lastIndexOf("/")) : "";
  return posix.normalize(posix.join(folder, decodeURI(link.split("#")[0]!)));
}

export function withSectionLines(body: string, lines: readonly string[]): string {
  const { lines: present, section } = splitSection(body);
  const fresh = lines.filter((line, index) => !present.includes(line) && lines.indexOf(line) === index);
  if (fresh.length === 0) return body;
  if (section === null) {
    const base = body === "" || body.endsWith("\n") ? body : `${body}\n`;
    return `${base}\n${FROM_THE_BRAIN_MARKER}\n## ${said(NOTION_TEXT.from_the_brain)}\n\n${fresh.join("\n")}\n`;
  }
  return `${body.replace(/\n+$/, "")}\n${fresh.join("\n")}\n`;
}
