import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { test } from "node:test";

import { parseFrontmatter, serializeFrontmatter } from "../src/lib/frontmatter.ts";
import { textHash } from "../src/lib/wording.ts";
import { approveNote, fixtureCopy } from "./helpers.ts";
import { dateText, form, NotEstablished, v1TextOfV2 } from "./notion-markdown-forms.ts";
import { brain, ignoreRuns } from "./pull-fixture.ts";

const PAGE = "c2700000-0000-4000-8000-0000000000aa";
const DOCUMENT = "c2700000-0000-4000-8000-0000000000bb";
const HARBOR = "c2700000-0000-4000-8000-0000000000c1";
const PROJECTS = "c2700000-0000-4000-8000-0000000000c2";
const NOW = "2026-12-17T10:05:00Z";
const LATER = "2026-12-17T11:05:00Z";
const USER = { object: "user", id: "c2700000-0000-4000-8000-0000000000ff" };
const PROPOSALS: Record<string, "pending_revision" | "pending_refresh"> = { "Proposed revision": "pending_revision", "Proposed refresh · based on Notion": "pending_refresh" };

type Annotations = { bold: boolean; italic: boolean; strikethrough: boolean; underline: boolean; code: boolean; color: string };
type RichText = { type: string; plain_text: string; href: string | null; annotations: Annotations; text?: { content: string; link: { url: string } | null }; mention?: Record<string, unknown> & { type: string } };
type Block = { type: string; id: string; children?: Block[] } & Record<string, unknown>;
type Reply = { object: "page_markdown"; id: string; markdown: string; truncated: boolean; unknown_block_ids: string[] };
type Unit = { text: string; list: boolean; toggle: boolean; children: Unit[] };
type Flags = { pending_revision: boolean; pending_refresh: boolean };
type Converted = { units: Unit[] } & Flags;

const PLAIN: Annotations = { bold: false, italic: false, strikethrough: false, underline: false, code: false, color: "default" };
const text = (content: string, annotations: Partial<Annotations> = {}, link: string | null = null): RichText => ({ type: "text", text: { content, link: link ? { url: link } : null }, annotations: { ...PLAIN, ...annotations }, plain_text: content, href: link });
const mention = (kind: "page" | "database", id: string, title: string): RichText => ({ type: "mention", mention: { type: kind, [kind]: { id } }, annotations: PLAIN, plain_text: title, href: `https://www.notion.so/${id.replace(/-/g, "")}` });
const dateMention = (start: string, plain: string): RichText => ({ type: "mention", mention: { type: "date", date: { start, end: null, time_zone: null } }, annotations: PLAIN, plain_text: plain, href: null });

let serial = 0;
function block(type: string, body: Record<string, unknown>, children: Block[] = []): Block {
  serial += 1;
  const stamp = "2026-12-17T09:00:00.000Z";
  return { object: "block", id: `c2700000-0000-4000-8000-${String(serial).padStart(12, "0")}`, parent: { type: "page_id", page_id: PAGE }, created_time: stamp, last_edited_time: stamp, created_by: USER, last_edited_by: USER, has_children: children.length > 0, archived: false, in_trash: false, type, [type]: body, ...(children.length > 0 ? { children } : {}) };
}
const rich = (type: string, items: RichText[], extra: Record<string, unknown> = {}, children: Block[] = []) => block(type, { rich_text: items, color: "default", ...extra }, children);
const para = (...items: RichText[]) => rich("paragraph", items);
const bullet = (words: string, children: Block[] = []) => rich("bulleted_list_item", [text(words)], {}, children);
const toggle = (title: string, children: Block[]) => rich("toggle", [text(title)], {}, children);

class Unconvertible extends Error {}

function blockText(items: RichText[]): string {
  return items.map((item) => {
    if (item.type === "mention") {
      const kind = item.mention!.type;
      if (kind === "page" || kind === "database") return `[${item.plain_text}](notion-page:${(item.mention![kind] as { id: string }).id})`;
      if (kind === "date") return item.plain_text;
      throw new Unconvertible(`a ${kind} mention`);
    }
    let out = item.plain_text;
    if (item.annotations.code) out = `\`${out}\``;
    if (item.href !== null) out = `[${out}](${item.href})`;
    if (item.annotations.strikethrough) out = `~~${out}~~`;
    if (item.annotations.italic) out = `*${out}*`;
    if (item.annotations.bold) out = `**${out}**`;
    return out;
  }).join("");
}

function fromBlocks(blocks: Block[]): Converted {
  const flags: Flags = { pending_revision: false, pending_refresh: false };
  const units = (list: Block[]): Unit[] => list.flatMap((one): Unit[] => {
    const body = one[one.type] as { rich_text?: RichText[]; checked?: boolean; language?: string; icon?: { type: string; emoji?: string } };
    const words = body.rich_text ? blockText(body.rich_text) : "";
    const children = one.children ?? [];
    const own = (line: string, list = false): Unit[] => {
      if (children.length > 0 && !list) throw new Unconvertible(`a ${one.type} with children`);
      return [{ text: line, list, toggle: false, children: units(children) }];
    };
    switch (one.type) {
      case "paragraph": return own(words);
      case "heading_1": case "heading_2": case "heading_3": return own(`${"#".repeat(Number(one.type.slice(-1)))} ${words}`);
      case "bulleted_list_item": return own(`- ${words}`, true);
      case "numbered_list_item": return own(`1. ${words}`, true);
      case "to_do": return own(`- [${body.checked ? "x" : " "}] ${words}`, true);
      case "quote": return own(`> ${words}`);
      case "callout": return own(`> ${body.icon?.type === "emoji" ? `${body.icon.emoji} ` : ""}${words}`);
      case "code": return own(`\`\`\`${body.language}\n${body.rich_text!.map((item) => item.plain_text).join("")}\n\`\`\``);
      case "divider": return own("---");
      case "toggle": {
        const title = body.rich_text!.map((item) => item.plain_text).join("");
        if (title in PROPOSALS) { flags[PROPOSALS[title]!] = true; return []; }
        return [{ text: words, list: true, toggle: true, children: units(children) }];
      }
      default: throw new Unconvertible(one.type);
    }
  });
  return { units: units(blocks), ...flags };
}

const indent = (lines: string, by: string) => lines.split("\n").map((line) => (line === "" ? line : `${by}${line}`)).join("\n");
function layout(units: Unit[], before: boolean, inToggle = false): string {
  const kept = before ? units : units.filter((unit) => unit.text !== "" || unit.list || unit.children.length > 0);
  return kept.map((unit, index) => {
    const previous = kept[index - 1];
    const join = index === 0 ? "" : !before && (inToggle || (previous!.list && unit.list)) ? "\n" : "\n\n";
    if (unit.toggle) {
      const inside = layout(unit.children, before, true);
      const shown = before ? [`<details><summary>${unit.text}</summary>`, inside, "</details>"].join("\n\n") : ["<details>", `<summary>${unit.text}</summary>`, inside, "</details>"].join("\n");
      return join + shown;
    }
    if (unit.children.length === 0) return join + unit.text;
    const first = unit.children[0]!;
    const under = before || !(first.list) ? "\n\n" : "\n";
    return `${join}${unit.text}${under}${indent(layout(unit.children, before), "  ")}`;
  }).join("");
}
const page = (converted: Converted, before = false) => {
  const body = layout(converted.units, before);
  return body === "" ? "" : `${body}\n`;
};

class ReadBlocks extends Error {}
const V1_ESCAPABLE = new Set([..."\\*~`$[]<>{}|^"]);
const dashed = (hex: string) => `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;

function inline(source: string): string {
  let out = "";
  for (let index = 0; index < source.length;) {
    const character = source[index]!;
    if (character === "\\" && V1_ESCAPABLE.has(source[index + 1] ?? "")) { out += source[index + 1]; index += 2; continue; }
    if (character === "`") {
      const end = source.indexOf("`", index + 1);
      if (end === -1) throw new ReadBlocks("an open code span");
      out += source.slice(index, end + 1);
      index = end + 1;
      continue;
    }
    if (character === "$") throw new ReadBlocks("inline math");
    if (source.startsWith("[^", index)) throw new ReadBlocks("a citation");
    if (character === "<") {
      const tag = /^<(\/?)([a-z-]+)((?:\s[^>]*?)?)\s*(\/?)>/.exec(source.slice(index));
      if (tag === null) throw new ReadBlocks("an unescaped <");
      const [whole, , name, attributes] = tag as unknown as [string, string, string, string];
      index += whole.length;
      if (name === "span" && (whole.startsWith("</") || /^\s+(?:color="[a-z_]+"|underline="true")$/.test(attributes))) continue;
      if (name === "br") { out += "\n"; continue; }
      if (name === "mention-date" || name === "date") {
        try { out += dateText(whole); } catch (error) { if (error instanceof NotEstablished) throw new ReadBlocks(whole); throw error; }
        continue;
      }
      if (name === "mention-page" || name === "mention-database") {
        const close = source.indexOf(`</${name}>`, index);
        const id = /^\s+url="https:\/\/[^"]*?([0-9a-f]{32})(?:[?#][^"]*)?"$/.exec(attributes)?.[1];
        if (close === -1 || id === undefined) throw new ReadBlocks(whole);
        out += `[${inline(source.slice(index, close))}](notion-page:${dashed(id)})`;
        index = close + `</${name}>`.length;
        continue;
      }
      throw new ReadBlocks(whole);
    }
    out += character;
    index += 1;
  }
  return out;
}

function closingLine(lines: string[], from: number, name: string): number {
  const end = lines.indexOf(`</${name}>`, from + 1);
  if (end === -1) throw new ReadBlocks(`<${name}> is not closed`);
  return end;
}

function unitsOf(lines: string[], flags: Flags): Unit[] {
  const units: Unit[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    let line = lines[index]!;
    if (line.trim() === "") continue;
    if (line.startsWith("\t")) {
      const parent = units.at(-1);
      if (parent === undefined || !parent.list || parent.toggle) throw new ReadBlocks("children of a block that isn't a list item");
      const children: string[] = [];
      for (; index < lines.length && lines[index]!.startsWith("\t"); index += 1) children.push(lines[index]!.slice(1));
      index -= 1;
      parent.children.push(...unitsOf(children, flags));
      continue;
    }
    if (/^```[^`]*$/.test(line)) {
      const end = lines.indexOf("```", index + 1);
      if (end === -1) throw new ReadBlocks("a code fence is not closed");
      units.push({ text: lines.slice(index, end + 1).join("\n"), list: false, toggle: false, children: [] });
      index = end;
      continue;
    }
    if (/^<details(?: color="[a-z_]+")?>$/.test(line)) {
      const end = closingLine(lines, index, "details");
      const title = /^<summary>(.*)<\/summary>$/.exec(lines[index + 1] ?? "")?.[1];
      if (title === undefined) throw new ReadBlocks("a toggle without its summary");
      const inside = lines.slice(index + 2, end);
      index = end;
      if (inside.some((child) => !child.startsWith("\t"))) throw new ReadBlocks("a toggle's child not indented");
      const children = unitsOf(inside.map((child) => child.slice(1)), flags);
      const plain = inline(title);
      if (plain in PROPOSALS) { flags[PROPOSALS[plain]!] = true; continue; }
      units.push({ text: plain, list: true, toggle: true, children });
      continue;
    }
    if (/^<callout(?:\s[^>]*)?>$/.test(line)) {
      const end = closingLine(lines, index, "callout");
      const inside = lines.slice(index + 1, end);
      const icon = /\sicon="([^"]*)"/.exec(line)?.[1];
      index = end;
      if (inside.length !== 1 || !inside[0]!.startsWith("\t") || inside[0]!.startsWith("\t\t")) throw new ReadBlocks("a callout of more than one line");
      if (icon !== undefined && !/^\p{Extended_Pictographic}\uFE0F?$/u.test(icon)) throw new ReadBlocks(`a callout icon that isn't one emoji: ${icon}`);
      units.push({ text: `> ${icon === undefined ? "" : `${icon} `}${inline(inside[0]!.slice(1))}`, list: false, toggle: false, children: [] });
      continue;
    }
    if (line === "<empty-block/>") { units.push({ text: "", list: false, toggle: false, children: [] }); continue; }
    if (/^<[a-z]/.test(line) && !/^<(?:mention-[a-z]+|span|date)[ >]/.test(line)) throw new ReadBlocks(line);
    if (/^(?:!\[|\$\$|````|#### )/.test(line)) throw new ReadBlocks(line);
    line = line.replace(/ \{color="[a-z_]+"\}$/, "");
    if (/ \{[a-z]+="[^"]*"(?: [a-z]+="[^"]*")*\}$/.test(line)) throw new ReadBlocks(line);
    const heading = /^(#{1,3}) (.*)$/.exec(line);
    const todo = /^- \[( |x)\] (.*)$/.exec(line);
    const item = /^(?:[-*+]|\d+\.) (.*)$/.exec(line);
    if (heading) units.push({ text: `${heading[1]} ${inline(heading[2]!)}`, list: false, toggle: false, children: [] });
    else if (todo) units.push({ text: `- [${todo[1]}] ${inline(todo[2]!)}`, list: true, toggle: false, children: [] });
    else if (item) units.push({ text: `${/^\d/.test(line) ? "1." : "-"} ${inline(item[1]!)}`, list: true, toggle: false, children: [] });
    else if (line.startsWith("> ")) units.push({ text: `> ${inline(line.slice(2))}`, list: false, toggle: false, children: [] });
    else if (line === "---") units.push({ text: "---", list: false, toggle: false, children: [] });
    else units.push({ text: inline(line), list: false, toggle: false, children: [] });
  }
  return units;
}

function fromMarkdown(reply: Reply): Converted | { read: "blocks"; why: string } {
  if (reply.truncated || reply.unknown_block_ids.length > 0) return { read: "blocks", why: "truncated, or blocks Notion couldn't give" };
  try {
    const shape = form(reply.markdown);
    if (shape === null) return { read: "blocks", why: "neither form" };
    const v1 = shape === "v2" ? v1TextOfV2(reply.markdown) : reply.markdown;
    const flags: Flags = { pending_revision: false, pending_refresh: false };
    const units = unitsOf(v1.split("\n"), flags);
    return { units, ...flags };
  } catch (error) {
    if (error instanceof ReadBlocks || error instanceof NotEstablished) return { read: "blocks", why: error.message };
    throw error;
  }
}

type Page = { markdown: Reply; blocks: Block[] };
type Read = { body_markdown: string | null; unconvertible: boolean; read: "markdown" | "blocks" } & Flags;
function readBody(one: Page, compareWith: string | null | "read-back", count: { blocks: number }): Read {
  const reply = fromMarkdown(one.markdown);
  if (!("read" in reply)) {
    const texts = [page(reply), page(reply, true)];
    const match = compareWith === "read-back" ? texts[0] : texts.find((candidate) => textHash(candidate) === compareWith);
    if (match !== undefined) return { body_markdown: match, unconvertible: false, read: "markdown", pending_revision: reply.pending_revision, pending_refresh: reply.pending_refresh };
  }
  count.blocks += 1;
  try {
    const converted = fromBlocks(one.blocks);
    const texts = [page(converted), page(converted, true)];
    const match = texts.find((candidate) => textHash(candidate) === compareWith) ?? texts[0]!;
    return { body_markdown: match, unconvertible: false, read: "blocks", pending_revision: converted.pending_revision, pending_refresh: converted.pending_refresh };
  } catch (error) {
    if (!(error instanceof Unconvertible)) throw error;
    return { body_markdown: null, unconvertible: true, read: "blocks", pending_revision: false, pending_refresh: false };
  }
}

const reply = (markdown: string, extra: Partial<Reply> = {}): Reply => ({ object: "page_markdown", id: PAGE, markdown, truncated: false, unknown_block_ids: [], ...extra });
const hex = (id: string) => id.replace(/-/g, "");

const CASES: { name: string; blocks: () => Block[]; v1: string; v2: string; text: string; before?: string; flags?: Partial<Flags> }[] = [
  { name: "paragraph, with every character v1 escapes", blocks: () => [para(text("Plain [s1], a < b, 2 * 3, {x} | y ^ z ~ w and C:\\temp `ok`."))],
    v1: "Plain \\[s1\\], a \\< b, 2 \\* 3, \\{x\\} \\| y \\^ z \\~ w and C:\\\\temp \\`ok\\`.",
    v2: "Plain [s1], a \\< b, 2 * 3, {x} | y ^ z ~ w and C:\\temp `ok`.",
    text: "Plain [s1], a < b, 2 * 3, {x} | y ^ z ~ w and C:\\temp `ok`.\n" },
  { name: "bold, italic, strikethrough, inline code and a link", blocks: () => [para(text("Bold", { bold: true }), text(" and "), text("italic", { italic: true }), text(", "), text("struck", { strikethrough: true }), text(", "), text("code", { code: true }), text(" and "), text("a link", {}, "https://example.com/a"))],
    v1: "**Bold** and *italic*, ~~struck~~, `code` and [a link](https://example.com/a)",
    v2: "<b>Bold</b> and <i>italic</i>, <s>struck</s>, <code>code</code> and [a link](https://example.com/a)",
    text: "**Bold** and *italic*, ~~struck~~, `code` and [a link](https://example.com/a)\n" },
  { name: "underline and color, which the text doesn't keep", blocks: () => [para(text("under", { underline: true }), text(" and "), text("red", { color: "red" }))],
    v1: '<span underline="true">under</span> and <span color="red">red</span>',
    v2: '<u>under</u> and <span color="red">red</span>',
    text: "under and red\n" },
  { name: "headings, one with a color", blocks: () => [rich("heading_1", [text("One")]), rich("heading_2", [text("Two")], { color: "blue" }), rich("heading_3", [text("Three")])],
    v1: '# One\n## Two {color="blue"}\n### Three',
    v2: '# One\n\n<h2 color="blue">\nTwo\n</h2>\n\n### Three',
    text: "# One\n\n## Two\n\n### Three\n" },
  { name: "bulleted items, one nested", blocks: () => [bullet("Apples", [bullet("Green")]), bullet("Pears")],
    v1: "- Apples\n\t- Green\n- Pears",
    v2: "- Apples\n  - Green\n- Pears",
    text: "- Apples\n  - Green\n- Pears\n", before: "- Apples\n\n  - Green\n\n- Pears\n" },
  { name: "numbered items", blocks: () => [rich("numbered_list_item", [text("First")]), rich("numbered_list_item", [text("Second")])],
    v1: "1. First\n2. Second",
    v2: "1. First\n2. Second",
    text: "1. First\n1. Second\n" },
  { name: "to-dos", blocks: () => [rich("to_do", [text("Open")], { checked: false }), rich("to_do", [text("Done")], { checked: true })],
    v1: "- [ ] Open\n- [x] Done",
    v2: "- [ ] Open\n- [x] Done",
    text: "- [ ] Open\n- [x] Done\n" },
  { name: "a quote with a line break", blocks: () => [rich("quote", [text("Line one\nLine two")])],
    v1: "> Line one<br>Line two",
    v2: "> Line one<br />Line two",
    text: "> Line one\nLine two\n" },
  { name: "a callout with its icon", blocks: () => [rich("callout", [text("Check the date")], { icon: { type: "emoji", emoji: "💡" }, color: "gray_background" })],
    v1: '<callout icon="💡" color="gray_bg">\n\tCheck the date\n</callout>',
    v2: '<callout icon="💡" color="gray_bg">\nCheck the date\n</callout>',
    text: "> 💡 Check the date\n" },
  { name: "a toggle with its children", blocks: () => [toggle("More", [para(text("Inside.")), bullet("Point")])],
    v1: "<details>\n<summary>More</summary>\n\tInside.\n\t- Point\n</details>",
    v2: "<toggle>\nMore\n\nInside.\n\n- Point\n</toggle>",
    text: "<details>\n<summary>More</summary>\nInside.\n- Point\n</details>\n", before: "<details><summary>More</summary>\n\nInside.\n\n- Point\n\n</details>\n" },
  { name: "a list item and a toggle next to each other", blocks: () => [bullet("One"), toggle("More", [para(text("x"))]), para(text("After."))],
    v1: "- One\n<details>\n<summary>More</summary>\n\tx\n</details>\nAfter.",
    v2: "- One\n\n<toggle>\nMore\n\nx\n</toggle>\n\nAfter.",
    text: "- One\n<details>\n<summary>More</summary>\nx\n</details>\n\nAfter.\n" },
  { name: "code with its language", blocks: () => [rich("code", [text("const a = [1];\nlet b = a * 2;")], { language: "javascript" })],
    v1: "```javascript\nconst a = [1];\nlet b = a * 2;\n```",
    v2: "```javascript\nconst a = [1];\nlet b = a * 2;\n```",
    text: "```javascript\nconst a = [1];\nlet b = a * 2;\n```\n" },
  { name: "a divider", blocks: () => [para(text("Above")), block("divider", {}), para(text("Below"))],
    v1: "Above\n---\nBelow",
    v2: "Above\n\n---\n\nBelow",
    text: "Above\n\n---\n\nBelow\n" },
  { name: "a page and a database mention", blocks: () => [para(text("See "), mention("page", HARBOR, "Harbor"), text(" in "), mention("database", PROJECTS, "Projects"), text("."))],
    v1: `See <mention-page url="https://www.notion.so/${hex(HARBOR)}">Harbor</mention-page> in <mention-database url="https://www.notion.so/${hex(PROJECTS)}">Projects</mention-database>.`,
    v2: `See <mention url="https://www.notion.so/${hex(HARBOR)}">Harbor</mention> in <mention url="https://www.notion.so/${hex(PROJECTS)}" type="database">Projects</mention>.`,
    text: `See [Harbor](notion-page:${HARBOR}) in [Projects](notion-page:${PROJECTS}).\n` },
  { name: "date mentions", blocks: () => [para(text("Due "), dateMention("2027-04-10", "2027-04-10"), text(", call at "), dateMention("2027-03-15", "2027-03-15T17:00:00.000+01:00"))],
    v1: 'Due <mention-date start="2027-04-10"/>, call at <mention-date start="2027-03-15" startTime="17:00" timeZone="Etc/GMT-1"/>',
    v2: 'Due <date start="2027-04-10" />, call at <date start="2027-03-15" start-time="17:00" time-zone="Etc/GMT-1" />',
    text: "Due 2027-04-10, call at 2027-03-15T17:00:00.000+01:00\n" },
  { name: "an empty paragraph", blocks: () => [para(text("A")), para(), para(text("B"))],
    v1: "A\n<empty-block/>\nB",
    v2: "A\n\n<p />\n\nB",
    text: "A\n\nB\n", before: "A\n\n\n\nB\n" },
  { name: "a Proposed revision toggle, left out", blocks: () => [para(text("Body.")), toggle("Proposed revision", [para(text("New text."))])],
    v1: "Body.\n<details>\n<summary>Proposed revision</summary>\n\tNew text.\n</details>",
    v2: "Body.\n\n<toggle>\nProposed revision\n\nNew text.\n</toggle>",
    text: "Body.\n", flags: { pending_revision: true } },
  { name: "a Proposed refresh toggle, left out", blocks: () => [para(text("Body.")), toggle("Proposed refresh · based on Notion", [para(text("Later."))])],
    v1: "Body.\n<details>\n<summary>Proposed refresh · based on Notion</summary>\n\tLater.\n</details>",
    v2: "Body.\n\n<toggle>\nProposed refresh · based on Notion\n\nLater.\n</toggle>",
    text: "Body.\n", flags: { pending_refresh: true } },
];

const converted = (result: ReturnType<typeof fromMarkdown>): Converted => {
  assert.ok(!("read" in result), "read" in result ? result.why : "");
  return result as Converted;
};

for (const one of CASES) {
  test(`${one.name}: the block read and both Markdown replies give one text and one fingerprint (cli §5.14.14)`, () => {
    const fromTheBlocks = fromBlocks(one.blocks());
    const [v1, v2] = [converted(fromMarkdown(reply(one.v1))), converted(fromMarkdown(reply(one.v2)))];
    assert.equal(page(fromTheBlocks), one.text);
    assert.equal(page(v1), one.text);
    assert.equal(page(v2), one.text);
    assert.equal(textHash(page(v1)), textHash(page(fromTheBlocks)));
    assert.equal(textHash(page(v2)), textHash(page(fromTheBlocks)));
    for (const flag of ["pending_revision", "pending_refresh"] as const) {
      const want = one.flags?.[flag] ?? false;
      assert.deepEqual([fromTheBlocks[flag], v1[flag], v2[flag]], [want, want, want], flag);
    }
    if (one.before !== undefined) for (const read of [fromTheBlocks, v1, v2]) assert.equal(page(read, true), one.before);
  });
}

const wholeBlocks = () => CASES.filter((one) => one.flags === undefined).flatMap((one) => one.blocks());
const WHOLE_V1 = CASES.filter((one) => one.flags === undefined).map((one) => one.v1).join("\n");
const WHOLE_V2 = CASES.filter((one) => one.flags === undefined).map((one) => one.v2).join("\n\n");

test("a whole page reads as one text from the blocks and from either reply, and its Markdown is a fraction of its blocks' size", () => {
  const blocks = wholeBlocks();
  const want = page(fromBlocks(blocks));
  assert.equal(page(converted(fromMarkdown(reply(WHOLE_V1)))), want);
  assert.equal(page(converted(fromMarkdown(reply(WHOLE_V2)))), want);
  const blockReply = JSON.stringify({ object: "list", results: blocks, next_cursor: null, has_more: false, type: "block", block: {} });
  const markdownReply = JSON.stringify(reply(WHOLE_V1));
  assert.ok(markdownReply.length * 5 < blockReply.length, `${markdownReply.length} characters of Markdown, ${blockReply.length} of blocks`);
});

test("an unchanged page, and one recorded in the layout before 0.22.0, are decided by the Markdown read alone", () => {
  const blocks = wholeBlocks();
  const now = page(fromBlocks(blocks));
  const before = page(fromBlocks(blocks), true);
  assert.notEqual(now, before);
  for (const markdown of [WHOLE_V1, WHOLE_V2]) for (const recorded of [now, before]) {
    const count = { blocks: 0 };
    const read = readBody({ markdown: reply(markdown), blocks }, textHash(recorded), count);
    assert.deepEqual([read.read, count.blocks, read.body_markdown], ["markdown", 0, recorded]);
  }
  const count = { blocks: 0 };
  assert.deepEqual([readBody({ markdown: reply(WHOLE_V1), blocks }, "read-back", count).body_markdown, count.blocks], [now, 0]);
});

test("a changed page, a page with no baseline, and a reply the table can't take are read as blocks, never guessed", () => {
  const original = wholeBlocks();
  const baseline = textHash(page(fromBlocks(original)));
  const edited = [...original, para(text("A line the user added."))];
  const editedV1 = `${WHOLE_V1}\nA line the user added.`;
  const count = { blocks: 0 };
  const changed = readBody({ markdown: reply(editedV1), blocks: edited }, baseline, count);
  assert.deepEqual([changed.read, count.blocks, changed.body_markdown], ["blocks", 1, page(fromBlocks(edited))]);
  assert.notEqual(textHash(changed.body_markdown!), baseline);
  assert.equal(readBody({ markdown: reply(WHOLE_V1), blocks: original }, null, count).read, "blocks");
  const callout = [rich("callout", [text("Two")], { icon: { type: "emoji", emoji: "💡" } }, [para(text("lines"))])];
  for (const [why, markdown] of [
    ["a callout of two lines", '<callout icon="💡">\n\tTwo\n\tlines\n</callout>'],
    ["a callout with an icon that isn't an emoji", '<callout icon="https://example.com/i.png">\n\tTwo\n</callout>'],
    ["a toggle heading", '## Notes {toggle="true"}\n\tInside'],
    ["a heading 4", "#### Four"],
    ["a paragraph's children", "Parent\n\tChild"],
    ["a user mention", 'Ask <mention-user url="user://c2700000-0000-4000-8000-0000000000ff">Ana</mention-user>'],
    ["a named zone", 'At <mention-date start="2027-03-15" startTime="17:00" timeZone="Europe/Madrid"/>'],
    ["a mention URL without its id", '<mention-page url="https://example.com/harbor">Harbor</mention-page>'],
    ["inline math", "Energy is $E = mc^2$"],
    ["a table", '<table header-row="true">\n\t<tr>\n\t\t<td>a</td>\n\t</tr>\n</table>'],
    ["an image", "![Plan](https://example.com/plan.png)"],
    ["both forms in one reply", "<details>\n<summary>More</summary>\n\tx\n</details>\n\n<b>Bold</b>"],
    ["a dollar sign a v2 reply doesn't escape", "Costs $5"],
  ] as const) assert.ok("read" in fromMarkdown(reply(markdown)), why);
  assert.ok("read" in fromMarkdown(reply(WHOLE_V1, { truncated: true })), "a truncated reply");
  assert.ok("read" in fromMarkdown(reply(WHOLE_V1, { unknown_block_ids: [HARBOR] })), "a reply with blocks Notion couldn't give");
  assert.throws(() => fromBlocks(callout), Unconvertible);
});

test("an unconvertible block is still refused: the Markdown reply sends the page to the block read, which refuses it", () => {
  const blocks = [para(text("Before")), block("table", { table_width: 1, has_column_header: true, has_row_header: false }), para(text("After"))];
  const count = { blocks: 0 };
  const read = readBody({ markdown: reply('Before\n<table header-row="true">\n\t<tr>\n\t\t<td>a</td>\n\t</tr>\n</table>\nAfter'), blocks }, textHash("Before\n\nAfter\n"), count);
  assert.deepEqual([read.read, count.blocks, read.unconvertible, read.body_markdown], ["blocks", 1, true, null]);
});

async function tree(dir: string): Promise<Record<string, string>> {
  const files: Record<string, string> = {};
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    if (entry.isFile() && !/^(\.git|_runs)[\\/]/.test(relative(dir, path))) files[relative(dir, path)] = createHash("sha256").update(await readFile(path)).digest("hex");
  }
  return files;
}
async function run(dir: string, args: string[], input: unknown, now = NOW) {
  const file = join(dir, "..", `input-${Math.random().toString(36).slice(2)}.json`);
  await writeFile(file, JSON.stringify(input));
  return brain([...args, "--input", file, "--brain", dir, "--now", now, "--json"]);
}
async function publishedDocument(dir: string, body: string, notionBody: string): Promise<void> {
  await approveNote(dir, "knowledge/decisions/2026-12-03-use-supabase-for-auth.md");
  const created = await run(dir, ["note", "new"], { notes: [{ type: "reference", title: "Harbor write-up", frontmatter: { summary: "The harbor write-up.", origin: "promoted", promoted_from: "dec-7k2m9q4x" }, body }] });
  assert.equal(created.code, 0, created.stdout);
  const file = join(dir, created.json.data.created[0].path);
  const document = parseFrontmatter(await readFile(file, "utf8"));
  document.attributes.notion = DOCUMENT;
  document.attributes.notion_published = { "@content": textHash(body), "@notion_body": notionBody, "@git_body": textHash(body) };
  await writeFile(file, serializeFrontmatter(document));
  await ignoreRuns(dir);
}
const planOf = (dir: string, wording: Record<string, unknown>) => run(dir, ["sync", "plan"], { as_of: NOW, rows: [{ database: "documents", page_id: DOCUMENT, last_edited: "2026-12-17T10:00:00Z", properties: {}, wording: { page_edited_at: "2026-12-17T10:00:00Z", pending_revision: false, pending_refresh: false, ...wording } }] });

for (const recordedIn of ["today's layout", "the layout before 0.22.0"]) {
  test(`a Document recorded from its blocks in ${recordedIn} plans nothing when read as Markdown, accepted or not, and no file changes`, async (context) => {
    const blocks = wholeBlocks();
    const body = page(fromBlocks(blocks));
    const recorded = page(fromBlocks(blocks), recordedIn !== "today's layout");
    for (const accepted of [false, true]) {
      const dir = await fixtureCopy(context);
      await publishedDocument(dir, body, textHash(recorded));
      const before = await tree(dir);
      const count = { blocks: 0 };
      const read = readBody({ markdown: reply(WHOLE_V2), blocks }, textHash(recorded), count);
      assert.deepEqual([read.read, count.blocks], ["markdown", 0]);
      const planned = await planOf(dir, { accepted, accepted_at: accepted ? "2026-12-17T10:00:00Z" : null, body_markdown: read.body_markdown, unconvertible: read.unconvertible });
      assert.equal(planned.code, 0, planned.stdout);
      const data = planned.json.data;
      assert.deepEqual([data.accepted_wording, data.wording_held, data.wording_waiting, data.updates, data.conflicts], [[], [], [], [], []]);
      assert.equal(data.clear_accepted.length, accepted ? 1 : 0);
      const applied = await run(dir, ["sync", "apply"], data, LATER);
      assert.equal(applied.code, 0, applied.stdout);
      assert.deepEqual(await tree(dir), before);
    }
  });
}

test("a page edited in Notion, or holding an unconvertible block, is held from a publish as before", async (context) => {
  const dir = await fixtureCopy(context);
  const blocks = wholeBlocks();
  const body = page(fromBlocks(blocks));
  await publishedDocument(dir, body, textHash(body));
  const edited = readBody({ markdown: reply(`${WHOLE_V1}\nA line the user added.`), blocks: [...blocks, para(text("A line the user added."))] }, textHash(body), { blocks: 0 });
  const draft = await planOf(dir, { accepted: false, accepted_at: null, body_markdown: edited.body_markdown, unconvertible: false });
  assert.deepEqual(draft.json.data.wording_held.map((row: { reason: string }) => row.reason), ["UNACCEPTED_DRAFT"]);
  const table = readBody({ markdown: reply("<table>\n\t<tr>\n\t\t<td>a</td>\n\t</tr>\n</table>"), blocks: [block("table", { table_width: 1 })] }, textHash(body), { blocks: 0 });
  for (const accepted of [false, true]) {
    const planned = await planOf(dir, { accepted, accepted_at: accepted ? "2026-12-17T10:00:00Z" : null, body_markdown: table.body_markdown, unconvertible: table.unconvertible });
    const rows = accepted ? planned.json.data.wording_waiting : planned.json.data.wording_held;
    assert.deepEqual(rows.map((row: { reason: string }) => row.reason), ["UNCONVERTIBLE_BLOCK"]);
  }
});
