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
const FILE_NAME = /\.[A-Za-z][A-Za-z0-9]{0,7}$/;
const HOST = /^[\w-]+(?:\.[\w-]+)+$/;

const folded = (path: string): string => path.normalize("NFC").toLowerCase();
const inNoteFolder = (path: string): boolean => (NOTE_FOLDERS as readonly string[]).includes(folded(path.split("/")[0]!));

export function carriedText(root: string, paths: readonly string[], keptOut: readonly string[]): CarriedText {
  const known = new Set([...paths, ...keptOut].map(folded));
  const hidden = new Set(keptOut.map(folded));
  const among = (places: readonly string[], set: ReadonlySet<string>) =>
    places.map(folded).some((place) => [place, `${place}.md`, `${place}/project.md`].some((path) => set.has(path)));

  const namesFile = (word: string, fromPath: string): boolean => {
    if (WEB.test(word) && !FILE_URL.test(word)) return false;
    const path = plainPath(word);
    const segments = path.split("/");
    if (segments.length === 1 && (path.includes("@") || !MARKDOWN_FILE.test(path))) return false;
    if (segments.length > 1 && HOST.test(segments[0]!)) return false;
    const places = insideBrain(root, word, fromPath);
    if (places.length === 0) return false;
    if (MARKDOWN_FILE.test(path) || FILE_NAME.test(path) || among(places, known)) return true;
    return segments.at(-1)!.includes("-") && (path.startsWith(".") || inNoteFolder(path)) && places.some(inNoteFolder);
  };

  return (text, fromPath) => oneLine(text)
    .replace(new RegExp(`\\s*(?:${PASSAGE_REF.source})`, "g"), "")
    .replace(LINK, (link: string, label: string, inside: string) => {
      const target = inside.trim().replace(LINK_TITLE, "").replace(/^<(.*)>$/, "$1");
      if (target === "" || target.startsWith("#") || (WEB.test(target) && !FILE_URL.test(target))) return link;
      const places = insideBrain(root, target, fromPath);
      if (places.length === 0) return link;
      return among(places, hidden) ? A_NOTE : label;
    })
    .replace(WORD, (word) => {
      const bare = word.replace(/[.:!?_]+$/, "");
      return namesFile(bare, fromPath) ? `${A_NOTE}${word.slice(bare.length)}` : word;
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
    return path.startsWith("/") && (inNoteFolder(fromRoot) || !fromRoot.includes("/")) ? [fromRoot] : [];
  }
  return [posix.join(posix.dirname(fromPath), path), posix.normalize(path)].filter(isWithin);
}

const isWithin = (place: string): boolean => place !== "" && place !== "." && place !== ".." && !place.startsWith("../") && !isAbsolute(place);
