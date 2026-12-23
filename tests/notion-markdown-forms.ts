export class NotEstablished extends Error {}

const ZONES: Record<string, string> = { UTC: "+00:00", "Etc/GMT-1": "+01:00", "Etc/GMT+5": "-05:00" };
export function dateText(tag: string): string {
  const attributes = Object.fromEntries([...tag.matchAll(/([A-Za-z-]+)="([^"]*)"/g)].map((match) => [match[1]!.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), match[2]!]));
  const { start, startTime, end, endTime, timeZone, ...other } = attributes;
  if (Object.keys(other).length > 0 || start === undefined) throw new NotEstablished(tag);
  const side = (date: string, time: string | undefined) => {
    if (time === undefined) return date;
    const offset = ZONES[timeZone ?? ""];
    if (offset === undefined) throw new NotEstablished(`a named zone is read from the block: ${tag}`);
    return `${date}T${time}:00.000${offset}`;
  };
  return end === undefined ? side(start, startTime) : `${side(start, startTime)} → ${side(end, endTime)}`;
}
export const datesWritten = (text: string) => text.replace(/<mention-date [^>]*\/>|<date [^>]*\/>/g, dateText);

const V1_FORM = /<callout[^>]*>\n\t|<details|<summary>|<mention-[a-z]+[ >]|\{toggle=|\{color=|readOnlyViewMeetingNoteUrl|<empty-block\/>|<span underline=/;
const V2_FORM = /<callout[^>]*>\n(?!\t)|(?:^|\n) {2,}(?:[-*+]|\d+\.) |<toggle[ >]|<\/?(?:b|i|s|u|code)>|<mention [^>]*>|<date [^>]*\/>|<meeting-notes-section-|view-url=|<(?:p|h[1-4]|todo|quote)[ >]|<p \/>|<br \/>|\n[ \t]*\n/;
export function form(markdown: string): "v1" | "v2" | "either" | null {
  const [one, two] = [V1_FORM.test(markdown), V2_FORM.test(markdown)];
  return one && two ? null : one ? "v1" : two ? "v2" : "either";
}

const V1_ESCAPED = /[\\*~`$[\]>{}|^]/g;
function inlineV1(text: string): string {
  const parts = text.split(/(\\<|<[^>]+>)/);
  let code = false;
  let mention = "";
  return parts.map((part) => {
    if (part === "\\<") return part;
    if (part.startsWith("<")) {
      const tag = /^<(\/?)([a-z0-9-]+)((?:\s[^>]*)?)\s*(\/?)>$/.exec(part);
      if (tag === null) throw new NotEstablished(part);
      const [, close, name, attributes] = tag;
      if (name === "code") { code = close === ""; return "`"; }
      if (name === "b") return "**";
      if (name === "i") return "*";
      if (name === "s") return "~~";
      if (name === "u") return close ? "</span>" : '<span underline="true">';
      if (name === "span") return part;
      if (name === "br") return "<br>";
      if (name === "date") return part;
      if (name === "mention") {
        if (close) return `</${mention}>`;
        if (/url="user:\/\/|url="(?:agent|group|collection):\/\//.test(attributes!) || /type="(?!database")/.test(attributes!)) throw new NotEstablished(part);
        mention = /type="database"/.test(attributes!) ? "mention-database" : "mention-page";
        return `<${mention}${attributes!.replace(/\s+type="database"/, "").trimEnd()}>`;
      }
      throw new NotEstablished(part);
    }
    return code ? part : part.replace(V1_ESCAPED, (character) => `\\${character}`);
  }).join("");
}

function textV1(line: string): string {
  const box = /^(\s*(?:- \[[ x]\] |- |\d+\. |#{1,3} |> ))(.*)$/.exec(line);
  return box ? box[1] + inlineV1(box[2]!) : inlineV1(line);
}

const CONTAINER = /^<(toggle|callout|meeting-notes|meeting-notes-section-(?:summary|notes|transcript)|p|h[1-3])((?:\s[^>]*)?)>$/;
function closing(lines: string[], from: number, name: string): number {
  let depth = 0;
  for (let index = from; index < lines.length; index += 1) {
    if (new RegExp(`^<${name}(?:\\s[^>]*)?>$`).test(lines[index]!)) depth += 1;
    else if (lines[index] === `</${name}>` && (depth -= 1) === 0) return index;
  }
  throw new NotEstablished(`<${name}> is not closed`);
}

export function blocksV1(lines: string[], depth: number): string[] {
  const out: string[] = [];
  const tabs = (extra = 0) => "\t".repeat(depth + extra);
  const sections: Record<string, string> = { "meeting-notes-section-summary": "summary", "meeting-notes-section-notes": "notes", "meeting-notes-section-transcript": "transcript" };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (line.trim() === "") continue;
    if (/^```[^`]*$/.test(line)) {
      const end = lines.indexOf("```", index + 1);
      if (end === -1) throw new NotEstablished("a code fence is not closed");
      out.push(...lines.slice(index, end + 1).map((code) => `${tabs()}${code}`));
      index = end;
      continue;
    }
    if (line === "<p />") { out.push(`${tabs()}<empty-block/>`); continue; }
    const open = CONTAINER.exec(line);
    if (open === null) {
      if (/^<[a-z]/.test(line) && !/^<(?:b|i|s|u|code|mention|date|span)[ >]/.test(line)) throw new NotEstablished(line);
      const list = /^( *)(.*)$/.exec(line)!;
      if (list[1]!.length % 2 !== 0) throw new NotEstablished(`a list nested by ${list[1]!.length} spaces`);
      out.push(`${tabs(list[1]!.length / 2)}${textV1(list[2]!)}`);
      continue;
    }
    const [, name, attributes] = open as unknown as [string, string, string];
    const end = closing(lines, index, name);
    const inner = lines.slice(index + 1, end);
    index = end;
    if (name === "meeting-notes") {
      const url = /^ view-url="([^"]+)"$/.exec(attributes);
      if (url === null) throw new NotEstablished(line);
      out.push(`${tabs()}<meeting-notes readOnlyViewMeetingNoteUrl="${url[1]}">`, ...blocksV1(inner, depth + 1), `${tabs()}</meeting-notes>`);
    } else if (name in sections) {
      if (attributes !== "") throw new NotEstablished(line);
      out.push(`${tabs()}<${sections[name]}>`, ...blocksV1(inner, depth + 1), `${tabs()}</${sections[name]}>`);
    } else if (name === "callout") {
      out.push(`${tabs()}<callout${attributes}>`, ...blocksV1(inner, depth + 1), `${tabs()}</callout>`);
    } else if (name === "toggle") {
      const [title, ...children] = inner;
      const heading = /^ heading="h([1-3])"$/.exec(attributes);
      if (heading) out.push(`${tabs()}${"#".repeat(Number(heading[1]))} ${inlineV1(title!)} {toggle="true"}`);
      else if (attributes === "") out.push(`${tabs()}<details>`, `${tabs()}<summary>${inlineV1(title!)}</summary>`);
      else throw new NotEstablished(line);
      out.push(...blocksV1(children, depth + 1));
      if (!heading) out.push(`${tabs()}</details>`);
    } else {
      const color = /^ color="([a-z_]+)"$/.exec(attributes);
      if (color === null || inner.length !== 1) throw new NotEstablished(line);
      const prefix = name === "p" ? "" : `${"#".repeat(Number(name.slice(1)))} `;
      out.push(`${tabs()}${prefix}${inlineV1(inner[0]!)} {color="${color[1]}"}`);
    }
  }
  return out;
}

export function v1TextOfV2(markdown: string): string {
  if (form(markdown) === null || form(markdown) === "v1") throw new NotEstablished("not a v2 reply");
  return blocksV1(markdown.split("\n"), 0).join("\n");
}

export function fromV2(markdown: string): string {
  return `${datesWritten(v1TextOfV2(markdown))}\n`;
}
export function fromV1(markdown: string): string {
  if (form(markdown) === null || form(markdown) === "v2") throw new NotEstablished("not a v1 reply");
  return `${datesWritten(markdown)}\n`;
}

const SHOWN_DROPPED = /^(?:<details>|<\/details>|<callout[^>]*>|<\/callout>|<meeting-notes[^>]*>|<\/meeting-notes>|<summary>|<\/summary>|<notes>|<\/notes>|<transcript>|<\/transcript>)$/;
const LIST_ITEM = /^(?: {2})*(?:- \[[ x]\] |- |\d+\. )/;
function inlineShown(text: string): string {
  if (/<mention-(?:user|agent|group|data-source)[ >]/.test(text)) throw new NotEstablished(text);
  return text.split(/(`[^`]*`)/).map((part, index) => index % 2 === 1 ? part : part
    .replace(/\s*\{(?:toggle="true"|color="[a-z_]+")\}\s*$/, "")
    .replace(/<mention-(?:page|database) [^>]*>([\s\S]*?)<\/mention-(?:page|database)>/g, "$1")
    .replace(/<span [^>]*>([\s\S]*?)<\/span>/g, "$1")
    .replace(/<br>/g, "\n")
    .replace(/<empty-block\/>/g, "")
    .replace(/\\([\\*~`$[\]<>{}|^])/g, "$1")).join("");
}

export function shownText(v1: string): string {
  const blocks: string[] = [];
  const containers: number[] = [];
  const lines = v1.replace(/\n+$/, "").split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    const depth = /^\t*/.exec(line)![0].length;
    while (containers.length > 0 && depth <= containers[containers.length - 1]! && !/^\t*(?:<\/(?:details|callout|meeting-notes|summary|notes|transcript)>|<summary>.*<\/summary>)$/.test(line)) containers.pop();
    const bare = line.slice(depth);
    if (/^```/.test(bare)) {
      const end = lines.findIndex((other, at) => at > index && other.slice(depth) === "```");
      if (end === -1) throw new NotEstablished("a code fence is not closed");
      blocks.push(lines.slice(index, end + 1).map((code) => code.slice(depth)).join("\n"));
      index = end;
      continue;
    }
    if (SHOWN_DROPPED.test(bare)) {
      if (bare.startsWith("</")) containers.pop();
      else containers.push(depth);
      continue;
    }
    const title = /^<summary>(.*)<\/summary>$/.exec(bare);
    if (title) { blocks.push(inlineShown(title[1]!)); continue; }
    if (/^<[a-z]/.test(bare) && !/^<(?:mention-(?:page|database)|span|br|empty-block)[ />]/.test(bare)) throw new NotEstablished(bare);
    const level = depth - containers.length;
    const text = inlineShown(bare);
    if (/\{toggle="true"\}\s*$/.test(bare)) containers.push(depth);
    blocks.push(`${"  ".repeat(Math.max(level, 0))}${text}`);
  }
  return `${blocks.reduce((out, block, at) => at === 0 ? block : out + (LIST_ITEM.test(block) && LIST_ITEM.test(blocks[at - 1]!) ? "\n" : "\n\n") + block, "")}\n`;
}
