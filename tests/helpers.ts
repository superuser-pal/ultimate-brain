import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, delimiter, dirname, join } from "node:path";
import type { TestContext } from "node:test";

import { runCli, type CliIo } from "../src/cli.ts";
import { AGREED_PATH, baselineNotes, serializeAgreed } from "../src/lib/agreed.ts";
import { scanNotes } from "../src/lib/notes.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { planStructure } from "../src/lib/structure.ts";
import { indexNotes, loadSuppressions } from "../src/lib/suppressions.ts";
import { disableGitAutoMaintenance } from "./git-env.ts";

export { disableGitAutoMaintenance };

export const FIXTURE_BRAIN = join(import.meta.dirname, "fixtures", "brain-acme");
const REPO = join(import.meta.dirname, "..");
/** A brain receives only skill folders: the snapshot's top-level files stay in the package (spec/skills-delivery.md §9.6). */
const TOP_LEVEL = new Set(["snapshot.json", "LICENSE", "NOTICE.md", "README.md"]);
const skillFolder = (source: string) => (path: string) => !(dirname(path) === source && TOP_LEVEL.has(basename(path)));

// No background git maintenance in a test that imports these helpers (CC-158).
disableGitAutoMaintenance();

/** Removal of a test's temp folder retries a busy or still-filling directory instead of failing the test (CC-158). */
const REMOVE = { recursive: true, force: true, maxRetries: 10, retryDelay: 50 } as const;

let packageRoot: string | undefined;
/**
 * The package as the published CLI sees it: package.json, the AGENTS.md template, and the vendored `.agents/skills/` as it is, its
 * manifest, LICENSE and NOTICE.md included (§9.1). Built once per test process in a temp folder.
 */
export async function testPackageRoot(): Promise<string> {
  if (packageRoot !== undefined) return packageRoot;
  const root = mkdtempSync(join(tmpdir(), "brain-package-"));
  process.on("exit", () => rmSync(root, REMOVE));
  cpSync(join(REPO, "package.json"), join(root, "package.json"));
  mkdirSync(join(root, "templates", "brain"), { recursive: true });
  cpSync(join(REPO, "templates", "brain", "AGENTS.md"), join(root, "templates", "brain", "AGENTS.md"));
  cpSync(join(REPO, "templates", "brain", "gitattributes"), join(root, "templates", "brain", "gitattributes"));
  cpSync(join(REPO, "templates", "brain", ".claude"), join(root, "templates", "brain", ".claude"), { recursive: true });
  cpSync(join(REPO, ".agents", "skills"), join(root, ".agents", "skills"), { recursive: true });
  packageRoot = root;
  return root;
}

let preparedFixture: Promise<string> | undefined;

/**
 * The fixture brain as each test receives it, built once per test process (CC-333): the fixture, the shipped skill folders, the brain
 * template's AGENTS.md and agents, and the structure block. Nothing in it depends on the folder it is built in.
 */
function prepareFixture(): Promise<string> {
  preparedFixture ??= (async () => {
    const parent = mkdtempSync(join(tmpdir(), "brain-fixture-template-"));
    process.on("exit", () => rmSync(parent, REMOVE));
    const brain = join(parent, "brain-acme");
    cpSync(FIXTURE_BRAIN, brain, { recursive: true });
    // Fixtures stay product-neutral; whole-brain lint tests receive the shipped skill folders at runtime.
    const shipped = join(REPO, ".agents", "skills");
    rmSync(join(brain, ".agents", "skills"), { recursive: true, force: true });
    cpSync(shipped, join(brain, ".agents", "skills"), { recursive: true, filter: skillFolder(shipped) });
    cpSync(shipped, join(brain, ".claude", "skills"), { recursive: true, filter: skillFolder(shipped) });
    cpSync(join(REPO, "templates", "brain", "AGENTS.md"), join(brain, "AGENTS.md"));
    cpSync(join(REPO, "templates", "brain", ".claude", "agents"), join(brain, ".claude", "agents"), { recursive: true });
    // The structure block, as `brain index` writes it after the fixture's notes (cli.md §5.8.1), so the copy is current.
    const config = JSON.parse(await readFile(join(brain, "brain.json"), "utf8")) as Record<string, unknown>;
    const structure = await planStructure(brain, indexNotes((await scanNotes(brain)).notes, loadSuppressions(brain)), config);
    if (structure.after !== undefined) await writeFile(join(brain, "AGENTS.md"), structure.after);
    return brain;
  })();
  return preparedFixture;
}

/** Copy the fixture brain, as prepareFixture builds it, to a temp dir that is removed after the test. */
export async function fixtureCopy(context: TestContext): Promise<string> {
  const prepared = await prepareFixture();
  const parent = await mkdtemp(join(tmpdir(), "brain-test-"));
  context.after(() => rm(parent, REMOVE));
  const brain = join(parent, "brain-acme");
  // cpSync: several times faster than fs.promises.cp for a tree of small files.
  cpSync(prepared, brain, { recursive: true });
  return brain;
}

export async function agreeAllNotes(root: string): Promise<void> {
  mkdirSync(join(root, dirname(AGREED_PATH)), { recursive: true });
  await writeFile(join(root, AGREED_PATH), serializeAgreed(baselineNotes((await scanNotes(root)).notes)));
}

const initTemplates = new Map<string, Promise<{ folder: string; run: CliRun }>>();

/**
 * What `brain init <target> --owner <owner> --no-git --now <now> --json` writes, without running init per test (CC-333): init runs once per
 * test process for each owner and date, into a template folder, and each call copies that folder to `target`. Nothing init writes there
 * depends on the target's path (template files, the skill trees, the lock, the index and the log), and `--no-git` writes no `.git`. A test
 * of init itself (its output, `--set-default`, the home folder, Git) runs the real command. Returns the template's run: its code and
 * output, with the template's path in `path_abs`.
 */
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
  /** Parsed stdout, for `--json` runs. */
  json: any;
}

/** Run the CLI in-process with captured output and an isolated environment. */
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

/** A brain whose Review has no Decided property yet: rows keep the old layout (Proposed with the detail, `notion.review_sections` off). */
export async function withoutReviewSections(dir: string): Promise<void> {
  const { readFile, writeFile } = await import("node:fs/promises");
  const path = join(dir, "brain.json");
  const config = JSON.parse(await readFile(path, "utf8"));
  config.notion.review_sections = false;
  await writeFile(path, `${JSON.stringify(config, null, 2)}\n`);
}

/** Makes a draft note reviewed, as approving it does: only reviewed knowledge gets a Notion page (0071). */
export async function approveNote(dir: string, path: string): Promise<void> {
  const file = join(dir, path);
  await writeFile(file, (await readFile(file, "utf8")).replace(/^lifecycle: draft$/m, "lifecycle: reviewed"));
}

/**
 * A `proposal new` input as 0.13.0 takes it (cli §5.6, eligibility.md §9.1): every item without `passages` names its whole source, and every
 * review_notes names each listed note's. For tests of other rules, whose inputs were written before the field; a test of the passages rules
 * writes its passages itself.
 */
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
