import { existsSync, readFileSync } from "node:fs";
import { rmdir, unlink } from "node:fs/promises";
import { join, posix } from "node:path";

import { AGREED_PATH, agreedUnreadable, entryAfterUndo, entryAfterWrite, isKnowledge, readAgreed, serializeAgreed, serializeEntry, type AgreedEntry, type AgreedFile, type AgreedNotes } from "./agreed.ts";
import type { Brain } from "./brain.ts";
import { BrainError } from "./errors.ts";
import { parseFrontmatter, serializeFrontmatter, type FrontmatterDocument } from "./frontmatter.ts";
import { atomicCreateFile, atomicWriteFile, ensureDirectory } from "./fs-safe.ts";
import { lintBrain, type Issue } from "./lint.ts";
import { appendLog, type LogEntry } from "./log.ts";
import { compareCodePoints, parseNote, scanNotes, type Note, type ScanProblem } from "./notes.ts";

interface Staged {
  content: string;
  original: string | null;
}

export interface Checkpoint {
  staged: Map<string, Staged>;
  notes: Map<string, Note>;
  agreed: Map<string, AgreedEntry | undefined>;
}

export interface CommitResult {
  created: string[];
  changed: string[];
}

export class Workspace {
  readonly root: string;
  readonly config: Record<string, unknown>;
  private readonly problems: readonly ScanProblem[];
  private notesByPath: Map<string, Note>;
  private staged = new Map<string, Staged>();
  private baseline: Set<string> | undefined;
  private agreedFile: AgreedFile | undefined;
  private agreedChanges = new Map<string, AgreedEntry | undefined>();

  private constructor(brain: Brain, notes: readonly Note[], problems: readonly ScanProblem[]) {
    this.root = brain.root;
    this.config = brain.config;
    this.problems = problems;
    this.notesByPath = new Map(notes.map((note) => [note.path, note]));
  }

  static async open(brain: Brain): Promise<Workspace> {
    const { notes, problems } = await scanNotes(brain.root);
    return new Workspace(brain, notes, problems);
  }

  get notes(): Note[] {
    return [...this.notesByPath.values()].sort((a, b) => compareCodePoints(a.path, b.path));
  }

  get(id: string): Note | undefined {
    return this.notes.find((note) => note.id === id);
  }

  ids(): Set<string> {
    return new Set(this.notes.map((note) => note.id));
  }

  exists(path: string): boolean {
    if (this.staged.has(path)) return true;
    for (const staged of this.staged.keys()) if (staged.startsWith(`${path}/`)) return true;
    return existsSync(join(this.root, path));
  }

  edit(note: Note): FrontmatterDocument {
    return parseFrontmatter(note.raw);
  }

  save(path: string, document: FrontmatterDocument, decided: readonly string[] = []): void {
    this.write(path, serializeFrontmatter(document), decided);
  }

  write(path: string, content: string, decided: readonly string[] = []): void {
    const parsed = parseNote(path, content);
    if ("code" in parsed) throw new Error(`Refusing to stage ${path}: ${parsed.message}`);
    const previous = this.staged.get(path);
    const original = previous !== undefined ? previous.original : this.notesByPath.get(path)?.raw ?? null;
    if (original === content) this.staged.delete(path);
    else this.staged.set(path, { content, original });
    const before = this.notesByPath.get(path);
    if ((isKnowledge(before) || isKnowledge(parsed)) && this.tracksAgreed()) {
      this.setAgreed(parsed.id, entryAfterWrite(this.agreedEntry(parsed.id), before, parsed, decided));
    }
    this.notesByPath.set(path, parsed);
  }

  tracksAgreed(): boolean {
    this.agreedFile ??= readAgreed(this.root);
    return this.agreedFile.kind === "ready";
  }

  refuseUnreadableAgreed(): void {
    if (this.agreedFile?.kind === "unreadable") throw agreedUnreadable(this.agreedFile.reason);
  }

  agreedEntry(id: string): AgreedEntry | undefined {
    return this.agreedChanges.has(id) ? this.agreedChanges.get(id) : this.storedAgreed()[id];
  }

  setAgreed(id: string, entry: AgreedEntry | undefined): void {
    if (serializeEntry(entry) === serializeEntry(this.storedAgreed()[id])) this.agreedChanges.delete(id);
    else this.agreedChanges.set(id, entry);
  }

  undoAgreed(before: Note, after: Note, earlier: AgreedNotes | null): void {
    if (!isKnowledge(after) || !this.tracksAgreed()) return;
    const entry = this.agreedEntry(after.id);
    this.setAgreed(after.id, earlier === null ? entryAfterWrite(entry, before, after) : entryAfterUndo(entry, earlier[after.id], before, after));
  }

  private storedAgreed(): AgreedNotes {
    return this.agreedFile?.kind === "ready" ? this.agreedFile.notes : {};
  }

  private agreedWrite(): Array<[string, Staged]> {
    if (this.agreedFile?.kind !== "ready" || this.agreedChanges.size === 0) return [];
    const notes = { ...this.agreedFile.notes };
    for (const [id, entry] of this.agreedChanges) if (entry === undefined) delete notes[id]; else notes[id] = entry;
    return [[AGREED_PATH, { content: serializeAgreed(notes), original: this.agreedFile.text }]];
  }

  writeText(path: string, content: string): void {
    const previous = this.staged.get(path);
    let original: string | null | undefined = previous?.original;
    if (previous === undefined) { try { original = readFileSync(join(this.root, path), "utf8"); } catch { original = null; } }
    if (original === content) this.staged.delete(path);
    else this.staged.set(path, { content, original: original ?? null });
  }

  checkpoint(): Checkpoint {
    return { staged: new Map(this.staged), notes: new Map(this.notesByPath), agreed: new Map(this.agreedChanges) };
  }

  restore(checkpoint: Checkpoint): void {
    this.staged = new Map(checkpoint.staged);
    this.notesByPath = new Map(checkpoint.notes);
    this.agreedChanges = new Map(checkpoint.agreed);
  }

  changedSince(checkpoint: Checkpoint): string[] {
    const paths = [...this.notesByPath.entries()]
      .filter(([path, note]) => checkpoint.notes.get(path)?.raw !== note.raw)
      .map(([path]) => path);
    const agreedMoved = [...new Set([...this.agreedChanges.keys(), ...checkpoint.agreed.keys()])]
      .some((id) => serializeEntry(this.agreedChanges.get(id)) !== serializeEntry(checkpoint.agreed.get(id)) || this.agreedChanges.has(id) !== checkpoint.agreed.has(id));
    return (agreedMoved ? [...paths, AGREED_PATH] : paths).sort(compareCodePoints);
  }

  stagedContent(path: string): string | undefined {
    return path === AGREED_PATH ? this.agreedWrite()[0]?.[1].content : this.staged.get(path)?.content;
  }

  get changedPaths(): string[] {
    this.refuseUnreadableAgreed();
    return [...this.staged.keys(), ...(this.agreedChanges.size === 0 ? [] : [AGREED_PATH])].sort(compareCodePoints);
  }

  isNew(path: string): boolean {
    return this.staged.get(path)?.original === null;
  }

  newErrors(paths?: Iterable<string>): Issue[] {
    this.baseline ??= new Set(this.issues(this.initialNotes(), new Set()).filter((issue) => issue.severity === "error").map(issueKey));
    const wanted = paths === undefined ? undefined : new Set(paths);
    return this.issues(this.notes, new Set(this.staged.keys()))
      .filter((issue) => issue.severity === "error")
      .filter((issue) => (wanted === undefined || wanted.has(issue.path)) && !this.baseline!.has(issueKey(issue)));
  }

  warnings(paths: Iterable<string> = this.staged.keys()): Issue[] {
    const wanted = new Set(paths);
    return this.issues(this.notes, new Set(this.staged.keys()))
      .filter((issue) => issue.severity === "warning" && wanted.has(issue.path));
  }

  async commit(log: readonly LogEntry[] = [], now: Date = new Date()): Promise<CommitResult> {
    this.refuseUnreadableAgreed();
    const notesThenAgreed = [...[...this.staged].sort(([a], [b]) => compareCodePoints(a, b)), ...this.agreedWrite()];
    const done: Array<[string, Staged]> = [];
    const folders: string[] = [];
    try {
      for (const [path, staged] of notesThenAgreed) {
        folders.push(...missingFolders(this.root, posix.dirname(path)));
        await ensureDirectory(this.root, posix.dirname(path));
        if (staged.original === null) await atomicCreateFile(this.root, path, staged.content);
        else await atomicWriteFile(this.root, path, staged.content);
        done.push([path, staged]);
      }
      if (log.length > 0) await appendLog(this.root, now, log);
    } catch (error) {
      for (const [path, staged] of done.reverse()) {
        if (staged.original === null) await unlink(join(this.root, path)).catch(() => undefined);
        else await atomicWriteFile(this.root, path, staged.original).catch(() => undefined);
      }
      for (const folder of folders.reverse()) await rmdir(join(this.root, folder)).catch(() => undefined);
      if (error instanceof BrainError && error.code !== "INTERNAL") throw error;
      throw new BrainError("INTERNAL", `Write failed; restored the files already written: ${error instanceof Error ? error.message : String(error)}`);
    }
    const created = done.filter(([, staged]) => staged.original === null).map(([path]) => path);
    const changed = done.filter(([, staged]) => staged.original !== null).map(([path]) => path);
    this.staged.clear();
    this.agreedChanges.clear();
    this.agreedFile = undefined;
    return { created, changed };
  }

  private initialNotes(): Note[] {
    const notes: Note[] = [];
    for (const note of this.notesByPath.values()) {
      const staged = this.staged.get(note.path);
      if (staged === undefined) notes.push(note);
      else if (staged.original !== null) notes.push(parseNote(note.path, staged.original) as Note);
    }
    return notes.sort((a, b) => compareCodePoints(a.path, b.path));
  }

  private issues(notes: readonly Note[], pendingPaths: ReadonlySet<string>): Issue[] {
    return lintBrain({
      root: this.root,
      notes,
      problems: this.problems,
      brainConfig: this.config,
      indexMarkdown: undefined,
      pendingPaths,
    });
  }
}

function missingFolders(root: string, folder: string): string[] {
  const missing: string[] = [];
  for (let current = folder; current !== "." && current !== "" && !existsSync(join(root, current)); current = posix.dirname(current)) {
    missing.unshift(current);
  }
  return missing;
}

function issueKey(issue: Issue): string {
  return `${issue.path}\u0000${issue.rule}\u0000${issue.message}`;
}
