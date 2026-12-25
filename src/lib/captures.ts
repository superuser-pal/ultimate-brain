import { createHash, randomBytes } from "node:crypto";
import { access, link, open, readdir, readFile, realpath, rename, rm, stat } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";

import { stringify } from "yaml";

import { captureTexts } from "../text/access.ts";
import { staysEnglish } from "../text/language.ts";
import { BrainError } from "./errors.ts";
import { parseFrontmatter } from "./frontmatter.ts";
import { ensureDirectory } from "./fs-safe.ts";
import { dropFolder } from "./setup.ts";
import { formatTimestamp } from "./time.ts";

export const CAPTURES_FOLDER = "claude-desktop";
const MOVED_TO = ["processed", "skipped"];
const CAPTURE_FILE = /^capture-.+\.md$/;
const NO_HARD_LINKS = new Set(["ENOTSUP", "EOPNOTSUPP", "EPERM", "ENOSYS", "EXDEV", "EISDIR", "EINVAL"]);
const ABANDONED_CLAIM_MS = 60_000;

export interface Capture { key: string; title: string; text: string }
export interface SavedCapture { alreadySaved: boolean; waits: boolean; sameWordsWaiting: boolean }
export interface FileSystem { link: typeof link; rename: typeof rename }

const nameFor = (key: string): string => staysEnglish(`capture-${createHash("sha256").update(key).digest("hex").slice(0, 16)}.md`);
const bodyOf = (text: string): string => `${text.replace(/\r\n?/g, "\n").replace(/\n$/, "")}\n`;
const codeOf = (error: unknown): string => String((error as NodeJS.ErrnoException).code ?? "");
const sameWords = (left: Omit<Capture, "key">, right: Omit<Capture, "key">): boolean => left.title === right.title && bodyOf(left.text) === bodyOf(right.text);

export async function saveCapture(root: string, capture: Capture, now: Date, home?: string, files: FileSystem = { link, rename }): Promise<SavedCapture> {
  const folder = await captureRoot(root, home);
  const name = nameFor(capture.key);
  try {
    return await savedBefore(folder, name, capture) ?? await savedNow(folder, name, capture, now, files);
  } finally {
    await removeLeftovers(join(folder, CAPTURES_FOLDER), name);
  }
}

async function savedNow(folder: string, name: string, capture: Capture, now: Date, files: FileSystem): Promise<SavedCapture> {
  try {
    await ensureDirectory(folder, CAPTURES_FOLDER);
    const same = await wordsWaiting(join(folder, CAPTURES_FOLDER), name, capture);
    await putInPlace(join(folder, CAPTURES_FOLDER), name, rendered(capture, now), files);
    return { alreadySaved: false, waits: true, sameWordsWaiting: same };
  } catch (error) {
    const landed = await savedBefore(folder, name, capture);
    if (landed !== null) return landed;
    throw new BrainError("CAPTURE_NOT_SAVED", `The capture couldn't be written (${codeOf(error) || "unexpected error"})`);
  }
}

export async function waitingCaptures(root: string, home?: string): Promise<string[] | null> {
  const folder = await dropFolder(root, home);
  if (folder === null) return [];
  try {
    return (await readdir(join(folder, CAPTURES_FOLDER))).filter((name) => CAPTURE_FILE.test(name)).sort();
  } catch (error) {
    return codeOf(error) === "ENOENT" ? [] : null;
  }
}

async function captureRoot(root: string, home?: string): Promise<string> {
  const folder = await dropFolder(root, home);
  const metadata = folder === null ? null : await stat(folder).catch(() => null);
  if (folder === null || metadata === null || !metadata.isDirectory()) throw new BrainError("DROP_FOLDER_NOT_SET", captureTexts().noFolder);
  const real = await realpath(folder);
  const place = relative(await realpath(root), real);
  if (!(place === ".." || place.startsWith(`..${sep}`) || isAbsolute(place))) throw new BrainError("DROP_FOLDER_NOT_SET", captureTexts().insideBrain);
  return real;
}

function rendered({ key, title, text }: Capture, now: Date): string {
  return `---\n${stringify({ captured_by: "claude-desktop", captured: formatTimestamp(now), capture_key: key, title }, { lineWidth: 0 })}---\n${bodyOf(text)}`;
}

async function savedBefore(folder: string, name: string, capture: Capture): Promise<SavedCapture | null> {
  for (const place of [CAPTURES_FOLDER, ...MOVED_TO]) {
    const found = await captureIn(join(folder, place, name)).catch((error: unknown) => {
      throw new BrainError("CAPTURE_NOT_SAVED", `An earlier capture of this key can't be read (${codeOf(error) || "not a capture"})`);
    });
    if (found === null) continue;
    if (!sameWords(found, capture)) throw new BrainError("CAPTURE_KEY_USED", "This capture_key was used for something else");
    return { alreadySaved: true, waits: place === CAPTURES_FOLDER, sameWordsWaiting: false };
  }
  return null;
}

async function captureIn(path: string): Promise<Omit<Capture, "key"> | null> {
  let source: string;
  try {
    source = await readFile(path, "utf8");
  } catch (error) {
    if (codeOf(error) === "ENOENT" || codeOf(error) === "ENOTDIR") return null;
    throw error;
  }
  const { attributes, body } = parseFrontmatter(source);
  return { title: String(attributes.title), text: body };
}

async function wordsWaiting(folder: string, own: string, capture: Capture): Promise<boolean> {
  for (const name of await readdir(folder)) {
    if (name === own || !CAPTURE_FILE.test(name)) continue;
    const other = await captureIn(join(folder, name)).catch(() => null);
    if (other !== null && sameWords(other, capture)) return true;
  }
  return false;
}

async function putInPlace(folder: string, name: string, content: string, files: FileSystem): Promise<void> {
  const target = join(folder, name);
  const temporary = join(folder, `.${name}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`);
  const handle = await open(temporary, "wx", 0o600);
  try {
    await handle.writeFile(content);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await files.link(temporary, target);
  } catch (error) {
    if (!NO_HARD_LINKS.has(codeOf(error))) throw error;
    await renameUnderClaim(temporary, target, join(folder, `.${name}.claim`), files);
  }
}

async function renameUnderClaim(temporary: string, target: string, claim: string, files: FileSystem): Promise<void> {
  const age = await stat(claim).then(({ mtimeMs }) => Date.now() - mtimeMs, () => 0);
  if (age > ABANDONED_CLAIM_MS) await rm(claim, { force: true });
  await (await open(claim, "wx", 0o600)).close();
  try {
    if (await access(target).then(() => true, () => false)) throw Object.assign(new Error("the name is taken"), { code: "EEXIST" });
    await files.rename(temporary, target);
  } finally {
    await rm(claim, { force: true });
  }
}

async function removeLeftovers(folder: string, name: string): Promise<void> {
  const names = await readdir(folder).catch((): string[] => []);
  for (const entry of names) if (entry.startsWith(`.${name}.`) && entry.endsWith(".tmp")) await rm(join(folder, entry), { force: true }).catch(() => undefined);
}
