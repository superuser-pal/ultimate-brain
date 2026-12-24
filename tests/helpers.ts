import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, join } from "node:path";
import type { TestContext } from "node:test";

import { runCli, type CliIo } from "../src/cli.ts";
import { AGREED_PATH, baselineNotes, serializeAgreed } from "../src/lib/agreed.ts";
import { scanNotes } from "../src/lib/notes.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { computeIntegrity, serializeManifest, type Manifest } from "../src/lib/skills-snapshot.ts";
import { planStructure } from "../src/lib/structure.ts";
import { indexNotes, loadSuppressions } from "../src/lib/suppressions.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

export { disableGitAutoMaintenance };

export const FIXTURE_BRAIN = join(import.meta.dirname, "fixtures", "brain-acme");
const REPO = join(import.meta.dirname, "..");
const TOP_LEVEL = new Set(["snapshot.json", "LICENSE", "NOTICE.md", "README.md"]);
const skillFolder = (source: string) => (path: string) => !(dirname(path) === source && TOP_LEVEL.has(basename(path)));

disableGitAutoMaintenance();

const REMOVE = { recursive: true, force: true, maxRetries: 10, retryDelay: 50 } as const;

let packageRoot: string | undefined;
export async function testPackageRoot(): Promise<string> {
  if (packageRoot !== undefined) return packageRoot;
  const root = mkdtempSync(join(tmpdir(), "brain-package-"));
  process.on("exit", () => rmSync(root, REMOVE));
  cpSync(join(REPO, "package.json"), join(root, "package.json"));
  mkdirSync(join(root, "templates", "brain"), { recursive: true });
  cpSync(join(REPO, "templates", "brain", "AGENTS.md"), join(root, "templates", "brain", "AGENTS.md"));
  cpSync(join(REPO, "templates", "brain", "gitattributes"), join(root, "templates", "brain", "gitattributes"));
  cpSync(join(REPO, "templates", "brain", ".claude"), join(root, "templates", "brain", ".claude"), { recursive: true });
  cpSync(join(REPO, "templates", "brain", ".agents"), join(root, "templates", "brain", ".agents"), { recursive: true });
  cpSync(join(REPO, ".agents", "skills"), join(root, ".agents", "skills"), { recursive: true });
  packageRoot = root;
  return root;
}

let releaseRoot: string | undefined;
export async function releasePackageRoot(): Promise<string> {
  if (releaseRoot !== undefined) return releaseRoot;
  const root = mkdtempSync(join(tmpdir(), "brain-release-package-"));
  process.on("exit", () => rmSync(root, REMOVE));
  cpSync(await testPackageRoot(), root, { recursive: true });
  const path = join(root, ".agents", "skills", "snapshot.json");
  const manifest = JSON.parse(await readFile(path, "utf8")) as Manifest;
  const repository = `https://github.com/${/github\.com\/([^/]+\/[^/.]+)/.exec(JSON.parse(await readFile(join(REPO, "package.json"), "utf8")).repository.url)![1]}`;
  await writeFile(path, serializeManifest({ ...manifest, version: RELEASE_SHAPED_VERSION, source: { repository, commit: "0".repeat(40) }, integrity: computeIntegrity(manifest.skills) }));
  releaseRoot = root;
  return root;
}

export const RELEASE_SHAPED_VERSION = "99.0.0";

let preparedFixture: Promise<string> | undefined;

function prepareFixture(): Promise<string> {
  preparedFixture ??= (async () => {
    const parent = mkdtempSync(join(tmpdir(), "brain-fixture-template-"));
    process.on("exit", () => rmSync(parent, REMOVE));
    const brain = join(parent, "brain-acme");
    cpSync(FIXTURE_BRAIN, brain, { recursive: true });
    const shipped = join(REPO, ".agents", "skills");
    rmSync(join(brain, ".agents", "skills"), { recursive: true, force: true });
    cpSync(shipped, join(brain, ".agents", "skills"), { recursive: true, filter: skillFolder(shipped) });
    cpSync(shipped, join(brain, ".claude", "skills"), { recursive: true, filter: skillFolder(shipped) });
    cpSync(join(REPO, "templates", "brain", "AGENTS.md"), join(brain, "AGENTS.md"));
    cpSync(join(REPO, "templates", "brain", ".claude", "agents"), join(brain, ".claude", "agents"), { recursive: true });
    cpSync(join(REPO, "templates", "brain", ".agents"), join(brain, ".agents"), { recursive: true });
    const config = JSON.parse(await readFile(join(brain, "brain.json"), "utf8")) as Record<string, unknown>;
    const structure = await planStructure(brain, indexNotes((await scanNotes(brain)).notes, loadSuppressions(brain)), config);
    if (structure.after !== undefined) await writeFile(join(brain, "AGENTS.md"), structure.after);
    return brain;
  })();
  return preparedFixture;
}

export async function fixtureCopy(context: TestContext): Promise<string> {
  const prepared = await prepareFixture();
  const parent = await mkdtemp(join(tmpdir(), "brain-test-"));
  context.after(() => rm(parent, REMOVE));
  const brain = join(parent, "brain-acme");
  cpSync(prepared, brain, { recursive: true });
  return brain;
}

export async function agreeAllNotes(root: string): Promise<void> {
  mkdirSync(join(root, dirname(AGREED_PATH)), { recursive: true });
  await writeFile(join(root, AGREED_PATH), serializeAgreed(baselineNotes((await scanNotes(root)).notes)));
}

const initTemplates = new Map<string, Promise<{ folder: string; run: CliRun }>>();

export async function initCopy(target: string, { owner = "Test Owner", now }: { owner?: string; now: string }): Promise<CliRun> {
  const key = JSON.stringify([owner, now]);
  let template = initTemplates.get(key);
  if (template === undefined) {
    template = (async () => {
      const root = mkdtempSync(join(tmpdir(), "brain-init-template-"));
      process.on("exit", () => rmSync(root, REMOVE));
      const folder = join(root, "brain");
      const run = await brain(["init", folder, "--owner", owner, "--no-git", "--now", now, "--json"], root);
      return { folder, run };
    })();
    initTemplates.set(key, template);
  }
  const { folder, run } = await template;
  if (run.code === 0) cpSync(folder, target, { recursive: true, errorOnExist: true, force: false });
  return run;
}

export interface CliRun {
  code: number;
  stdout: string;
  stderr: string;
  json: any;
}

export async function brain(
  args: readonly string[],
  home = tmpdir(),
  productRoot?: string,
  productSource = false,
): Promise<CliRun> {
  setInstalledProductRootForTests(productRoot ?? await testPackageRoot(), productSource);
  const stdout: string[] = [];
  const stderr: string[] = [];
  const io: CliIo = {
    stdout: { write: (value) => stdout.push(String(value)) },
    stderr: { write: (value) => stderr.push(String(value)) },
  };
  const code = await runCli(args, { io, env: {}, homeDirectory: home });
  const out = stdout.join("");
  let json: unknown;
  try {
    json = JSON.parse(out);
  } catch {
    json = undefined;
  }
  return { code, stdout: out, stderr: stderr.join(""), json };
}

export async function withoutReviewSections(dir: string): Promise<void> {
  const { readFile, writeFile } = await import("node:fs/promises");
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  config.notion.review_sections = false;
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
}

export async function approveNote(dir: string, path: string): Promise<void> {
  const file = join(dir, path);
  await writeFile(file, (await readFile(file, "utf8")).replace(/^lifecycle: draft$/m, "lifecycle: reviewed"));
}

export function withPassages<T>(input: T): T {
  if (input === null || typeof input !== "object" || !Array.isArray((input as { proposals?: unknown }).proposals)) return input;
  const proposals = ((input as unknown as { proposals: unknown[] }).proposals).map((item) => {
    if (item === null || typeof item !== "object") return item;
    const record = item as Record<string, unknown>;
    if (record.kind === "notion_change") return record;
    if (record.kind === "review_notes") {
      if (record.note_passages !== undefined || !Array.isArray(record.notes) || typeof record.source !== "string") return record;
      return { ...record, note_passages: Object.fromEntries(record.notes.map((id) => [String(id), [record.source]])) };
    }
    if (record.passages !== undefined || typeof record.source !== "string") return record;
    const cited = [record.content, record.answer, (record.note as { body?: unknown } | undefined)?.body]
      .filter((text): text is string => typeof text === "string")
      .flatMap((text) => [...text.matchAll(/\^\[(src-[0-9a-z]{8}#¶\d+:[0-9a-f]{8})\]/g)].map((match) => match[1]!));
    return { ...record, passages: cited.length > 0 ? [...new Set(cited)] : [record.source] };
  });
  return { ...(input as object), proposals } as T;
}

export async function brainOnPath(root: string): Promise<NodeJS.ProcessEnv> {
  const bin = join(root, "bin");
  await mkdir(bin, { recursive: true });
  const node = process.execPath.replaceAll("\\", "/");
  const cli = join(REPO, "src", "cli.ts").replaceAll("\\", "/");
  await writeFile(join(bin, "brain"), `#!/bin/sh\nexec "${node}" --experimental-strip-types --no-warnings "${cli}" "$@"\n`);
  await chmod(join(bin, "brain"), 0o755);
  return { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` };
}
