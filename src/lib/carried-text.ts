import { fileURLToPath } from "node:url";
import { isAbsolute, posix, relative } from "node:path";

import { NOTE_FOLDERS } from "./notes.ts";
import { PASSAGE_REF } from "./selection.ts";
import { oneLine } from "./structure.ts";

export type CarriedText = (text: string, fromPath: string) => string;

const A_NOTE = "a note";
const LINK = /!?\[((?:\\.|[^[\]\\]|\[[^[\]]*\])*)\]\(([^()\n]*(?:\([^()\n]*\)[^()\n]*)*)\)/g;
const LINK_TITLE = /\s+(?:"[^"]*"|'[^']*'|\([^()]*\))$/;
const WORD = /[^\s"'`<>()[\]{}|,;*“”‘’«»—–…]+/g;
const WEB = /^(?:[a-z][a-z0-9+.-]*:\/\/|mailto:|www\.)/i;
const FILE_URL = /^file:\/\//i;
const DRIVE_OR_SERVER = /^(?:[A-Za-z]:[\\/]|\\\\)/;
const MARKDOWN_FILE = /\.md(?![a-z0-9])/i;
const FROM_HERE = /^\.\.?\//;
const HOST = /^[\w-]+(?:\.[\w-]+)+$/;

const folded = (path: string): string => path.normalize("NFC").toLowerCase();
const OWN_FOLDERS = new Set<string>([...NOTE_FOLDERS, "log", "packs", "_connected", "_assistant", "_weekly", "_runs", ".claude"]);
const FOLDER_NAMES = new Set<string>([...OWN_FOLDERS, "briefs", "people", "orgs", "meetings", "decisions", "questions", "references", "notion", "files", "text", "apps", "agents"]);

function inOwnFolder(path: string): boolean {
  const segments = folded(path).split("/");
  return segments.length > 1 && OWN_FOLDERS.has(segments[0]!) && !segments.every((segment) => FOLDER_NAMES.has(segment));
}

export function carriedText(root: string, paths: readonly string[], keptOut: readonly string[]): CarriedText {
  const known = new Set([...paths, ...keptOut].map(folded));
  const hidden = new Set(keptOut.map(folded));
  const among = (places: readonly string[], set: ReadonlySet<string>) =>
    places.map(folded).some((place) => [place, `${place}.md`, `${place}/project.md`].some((path) => set.has(path)));

  const isFileOfBrain = (target: string, fromPath: string): boolean => {
    if (WEB.test(target) && !FILE_URL.test(target)) return false;
    const path = plainPath(target);
    const segments = path.split("/");
    if (segments.length === 1 ? path.includes("@") : HOST.test(segments[0]!)) return false;
    const places = insideBrain(root, target, fromPath);
    if (places.length === 0) return false;
    if (MARKDOWN_FILE.test(path)) return true;
    if (segments.length === 1) return false;
    if (among(places, known)) return true;
    return (isAbsolute(path) || FROM_HERE.test(path) ? places : [posix.normalize(path)]).some(inOwnFolder);
  };

  return (text, fromPath) => oneLine(text)
    .replace(new RegExp(`\\s*(?:${PASSAGE_REF.source})`, "g"), "")
    .replace(LINK, (link: string, label: string, inside: string) => {
      const target = inside.trim().replace(LINK_TITLE, "").replace(/^<(.*)>$/, "$1");
      if (!isFileOfBrain(target, fromPath)) return link;
      return among(insideBrain(root, target, fromPath), hidden) ? A_NOTE : label;
    })
    .replace(WORD, (word) => {
      const bare = word.replace(/[.:!?_]+$/, "");
      return isFileOfBrain(bare, fromPath) ? `${A_NOTE}${word.slice(bare.length)}` : word;
    });
}

function plainPath(target: string): string {
  let path = target.split(/[?#]/)[0]!.replace(/(?::\d+)+$/, "");
  try {
    path = FILE_URL.test(path) ? fileURLToPath(path) : decodeURIComponent(path);
  } catch {
    return path.replaceAll("\\", "/").replace(/\/+$/, "");
  }
  return path.replaceAll("\\", "/").replace(/\/+$/, "");
}

function insideBrain(root: string, target: string, fromPath: string): string[] {
  const path = plainPath(target);
  if (path === "" || path.startsWith("~")) return [];
  if (DRIVE_OR_SERVER.test(target) && process.platform !== "win32") return [];
  if (isAbsolute(path)) {
    const place = relative(root, path).replaceAll("\\", "/");
    if (isWithin(place)) return [place];
    const fromRoot = path.replace(/^\/+/, "");
    return path.startsWith("/") && (inOwnFolder(fromRoot) || !fromRoot.includes("/")) ? [fromRoot] : [];
  }
  return [posix.join(posix.dirname(fromPath), path), posix.normalize(path)].filter(isWithin);
}

const isWithin = (place: string): boolean => place !== "" && place !== "." && place !== ".." && !place.startsWith("../") && !isAbsolute(place);
