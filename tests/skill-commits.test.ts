import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { ownNames } from "../src/lib/own-skills.ts";
import { SECRET_SCAN_HOOK } from "../src/lib/secret-scan.ts";
import { recordRefusals, REFUSALS_PATH, refusalsSince } from "../src/lib/skill-refusals.ts";
import { PRODUCT_FILES, SUB_AGENTS, WRITE_PATH } from "../src/lib/skills.ts";
import { isReleasedProductFile } from "../src/lib/product-files.ts";
import { comparePrecedence } from "../src/lib/skills-range.ts";
import { git, initBrain, productRoot, run, SNAPSHOTS, temp } from "./skills-fixtures.ts";

const exec = promisify(execFile);
const REPO = join(import.meta.dirname, "..");
const A = join(SNAPSHOTS, "a");
const NOW = "2026-12-16T09:00:00Z";
const TREES = [".agents/skills", ".claude/skills"] as const;
const SKILL = "brain-apply/SKILL.md";

async function commandOnPath(context: TestContext, product: string | null): Promise<NodeJS.ProcessEnv> {
  const bin = await temp(context, "hook-bin-");
  const slashes = (path: string) => path.replaceAll("\\", "/");
  const node = slashes(process.execPath);
  if (product === null) {
    await writeFile(join(bin, "brain"), "#!/bin/sh\nif [ \"$1\" = secrets ]; then exit 0; fi\necho \"error: unknown command\" >&2\nexit 2\n");
  } else {
    const url = (path: string) => JSON.stringify(pathToFileURL(join(REPO, path)).href);
    await writeFile(join(bin, "brain.mjs"), [
      `import { runCli } from ${url("src/cli.ts")};`,
      `import { setInstalledProductRootForTests } from ${url("src/lib/skills.ts")};`,
      `setInstalledProductRootForTests(${JSON.stringify(product)}, false);`,
      "process.exitCode = await runCli(process.argv.slice(2));",
      "",
    ].join("\n"));
    await writeFile(join(bin, "brain"), `#!/bin/sh\nexec "${node}" --experimental-strip-types --no-warnings "${slashes(join(bin, "brain.mjs"))}" "$@"\n`);
  }
  await chmod(join(bin, "brain"), 0o755);
  return { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` };
}

interface Commit { code: number; stderr: string }
async function commit(root: string, env: NodeJS.ProcessEnv, args: string[] = ["-m", "mine"]): Promise<Commit> {
  await git(root, ["add", "--all"]);
  try { return { code: 0, stderr: (await exec("git", ["commit", "-q", ...args], { cwd: root, env })).stderr }; }
  catch (error) { return { code: (error as { code: number }).code, stderr: (error as { stderr: string }).stderr }; }
}

async function world(context: TestContext) {
  const home = await temp(context);
  const product = await productRoot(context, A, "0.9.0");
  const next = await productRoot(context, join(SNAPSHOTS, "b"), "0.9.1");
  const root = await initBrain(context, product, home);
  const cli = (args: string[], from = product) => run([...args, "--brain", root, "--now", NOW, "--json"], { product: from, home });
  const hooked = await cli(["upgrade"]);
  assert.equal(hooked.code, 0, hooked.stdout);
  assert.equal(await readFile(join(root, ".git/hooks/pre-commit"), "utf8"), SECRET_SCAN_HOOK);
  const edit = async (path = `.agents/skills/${SKILL}`) => writeFile(join(root, path), `${await readFile(join(root, path), "utf8")}My line.\n`);
  return { root, product, next, home, cli, edit, head: async () => (await git(root, ["rev-parse", "HEAD"])).trim() };
}

test("an edit to a product skill is refused at the commit with the way to your own version, and taking that way commits (§13.11.8, cli.md §5.52.2)", async (context) => {
  const w = await world(context);
  const env = await commandOnPath(context, w.product);
  await w.edit();
  const before = await w.head();
  const refused = await commit(w.root, env);
  assert.notEqual(refused.code, 0);
  assert.equal(refused.stderr.replaceAll("\r\n", "\n"), [
    "error: The brain stopped this commit: it changes a skill Ultimate Brain ships, and an upgrade would ask you about it.",
    "  .agents/skills/brain-apply/SKILL.md",
    "To keep the change as your own version, which no upgrade overwrites: brain skills own brain-apply, then commit again.",
    "To drop it: git restore --staged --worktree .agents/skills/brain-apply",
    'If the product is wrong, say "report this problem".',
    "",
  ].join("\n"));
  assert.equal(await w.head(), before);
  assert.ok((await readFile(join(w.root, `.agents/skills/${SKILL}`), "utf8")).endsWith("My line.\n"), "the edit stays on disk");
  const lines = (await readFile(join(w.root, REFUSALS_PATH), "utf8")).trim().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(lines.map((line) => Object.keys(line)), [["at", "skill"]]);
  assert.equal(lines[0].skill, "brain-apply");
  assert.ok(!(await git(w.root, ["ls-files"])).includes(REFUSALS_PATH), "the log never reaches Git");

  assert.equal((await w.cli(["skills", "own", "brain-apply"])).code, 0);
  const kept = await commit(w.root, env);
  assert.equal(kept.code, 0, kept.stderr);
  await w.edit();
  assert.equal((await commit(w.root, env)).code, 0, "an edit to your own version passes");
  assert.equal((await w.cli(["skills", "product", "brain-apply"])).code, 0);
  assert.equal((await commit(w.root, env)).code, 0, "so does taking the product's back");

  await w.edit();
  await git(w.root, ["add", "--all"]);
  await git(w.root, ["restore", "--staged", "--worktree", ".agents/skills/brain-apply"]);
  assert.equal(await git(w.root, ["status", "--porcelain"]), "");
});

test("an edit, an added file, a deletion and a sub-agent's edit are each refused; line endings, noise and other files pass", async (context) => {
  const w = await world(context);
  const check = async () => { await git(w.root, ["add", "--all", "--force", "--", ".agents", ".claude", "knowledge"]); return w.cli(["skills", "check"]); };
  const back = () => git(w.root, ["reset", "-q", "--hard"]);
  const refusedOn = async (details: unknown) => { const result = await check(); assert.deepEqual([result.code, result.json.error?.code, result.json.error?.details], [5, "SKILL_EDITED", details], result.stdout); await back(); return result; };
  await w.edit(`.claude/skills/${SKILL}`);
  await refusedOn([{ path: `.claude/skills/${SKILL}`, skill: "brain-apply" }]);
  await writeFile(join(w.root, ".agents/skills/brain-query/mine.md"), "mine\n");
  await refusedOn([{ path: ".agents/skills/brain-query/mine.md", skill: "brain-query" }]);
  await rm(join(w.root, ".agents/skills/brain-query/references/report.md"));
  await refusedOn([{ path: ".agents/skills/brain-query/references/report.md", skill: "brain-query" }]);
  await w.edit(SUB_AGENTS[0]);
  const agent = await refusedOn([{ path: SUB_AGENTS[0], skill: null }]);
  assert.equal(agent.json.error.message, "The brain stopped this commit: it changes a skill Ultimate Brain ships, and an upgrade would ask you about it.");
  await w.edit(WRITE_PATH);
  const rules = await refusedOn([{ path: WRITE_PATH, skill: null }]);
  assert.equal(rules.json.error.message, "The brain stopped this commit: it changes the writing rules Ultimate Brain ships, and an upgrade would ask you about it.");
  await w.edit(WRITE_PATH);
  await w.edit(SUB_AGENTS[0]);
  const both = await refusedOn([{ path: WRITE_PATH, skill: null }, { path: SUB_AGENTS[0], skill: null }]);
  assert.match(both.json.error.message, /it changes a skill Ultimate Brain ships/);

  await writeFile(join(w.root, ".agents/skills/brain-query/.DS_Store"), "finder\n");
  await mkdir(join(w.root, "knowledge"), { recursive: true });
  await writeFile(join(w.root, "knowledge/mine.md"), "mine\n");
  for (const tree of TREES) { await mkdir(join(w.root, tree, "my-skill"), { recursive: true }); await writeFile(join(w.root, tree, "my-skill/SKILL.md"), "---\nname: my-skill\n---\n"); }
  await git(w.root, ["config", "core.autocrlf", "false"]);
  await rm(join(w.root, ".gitattributes"));
  await writeFile(join(w.root, `.agents/skills/${SKILL}`), (await readFile(join(w.root, `.agents/skills/${SKILL}`), "utf8")).replaceAll("\n", "\r\n"));
  await rm(join(w.root, SUB_AGENTS[1]));
  const passes = await check();
  assert.equal(passes.code, 0, passes.stdout);
  assert.deepEqual(passes.json.data, { refused: [] });
});

test("a skill you edited and staged doesn't stop a pack's commit, which holds the pack alone (cli.md §5.48.4)", async (context) => {
  const w = await world(context);
  const env = await commandOnPath(context, w.product);
  await mkdir(join(w.root, "areas"), { recursive: true });
  await writeFile(join(w.root, "areas/clients.md"), await readFile(join(REPO, "tests/fixtures/brain-acme/areas/clients.md"), "utf8"));
  assert.equal((await commit(w.root, env)).code, 0);
  await w.edit();
  await git(w.root, ["add", "--all"]);
  const saved = process.env.PATH;
  context.after(() => { process.env.PATH = saved; });
  process.env.PATH = env.PATH;
  const pack = await w.cli(["pack", "claude"]);
  process.env.PATH = saved;
  assert.equal(pack.code, 0, pack.stdout);
  assert.equal((await git(w.root, ["show", "--format=", "--name-only", "HEAD"])).trim(), "packs/claude.md");
  assert.equal((await git(w.root, ["diff", "--cached", "--name-only"])).trim(), `.agents/skills/${SKILL}`);
  assert.notEqual((await commit(w.root, env)).code, 0, "the edit itself is still refused");
});

test("the upgrade's own commit and its revert pass, and so does a brain with no valid lock (§13.11.8)", async (context) => {
  const w = await world(context);
  const env = await commandOnPath(context, w.next);
  const saved = process.env.PATH;
  context.after(() => { process.env.PATH = saved; });
  process.env.PATH = env.PATH;
  const upgrade = await w.cli(["upgrade"], w.next);
  process.env.PATH = saved;
  assert.equal(upgrade.code, 0, upgrade.stdout);
  assert.equal(await w.head().then((head) => head.startsWith(upgrade.json.data.commit)), true);
  const reverted = await exec("git", ["revert", "--no-edit", "HEAD"], { cwd: w.root, env });
  assert.ok(!reverted.stderr.includes("The brain stopped"), reverted.stderr);
  assert.equal(await readFile(join(w.root, `.agents/skills/${SKILL}`), "utf8"), await readFile(join(A, SKILL), "utf8"));

  await writeFile(join(w.root, "skills.lock.json"), "{}\n");
  await w.edit();
  const unpinned = await commit(w.root, env);
  assert.equal(unpinned.code, 0, unpinned.stderr);
});

test("a CLI without the command, or one that fails, stops no commit (§13.11.8)", async (context) => {
  const w = await world(context);
  await w.edit();
  const old = await commit(w.root, await commandOnPath(context, null));
  assert.deepEqual([old.code, old.stderr], [0, ""]);
});

test("the hook reaches an existing brain through brain upgrade, and leaves a hook of yours and your own lines as they are", async (context) => {
  const home = await temp(context);
  const product = await productRoot(context, A, "0.9.0");
  const root = await initBrain(context, product, home);
  const upgrade = () => run(["upgrade", "--brain", root, "--now", NOW, "--json"], { product, home });
  const hook = join(root, ".git/hooks/pre-commit");
  await mkdir(join(hook, ".."), { recursive: true });
  let released: string | null = null;
  try { released = (await exec("git", ["show", "v0.20.0:src/lib/secret-scan.ts"], { cwd: REPO })).stdout; } catch { released = null; }
  if (released !== null) {
    const source = /export const SECRET_SCAN_HOOK = (\[[\s\S]*?\]\.join\("\\n"\));/.exec(released)![1]!;
    const earlier = new Function("HOOK_MARKER", `return ${source};`)("ultimate_brain_hook=secret-scan") as string;
    assert.notEqual(earlier, SECRET_SCAN_HOOK);
    await writeFile(hook, earlier);
    assert.equal((await upgrade()).json.data.secret_scan.state, "updated");
    assert.equal(await readFile(hook, "utf8"), SECRET_SCAN_HOOK, "0.20.0's hook becomes this one");
  }
  const mine = `${SECRET_SCAN_HOOK}echo mine\n`;
  await writeFile(hook, mine);
  const agents = join(root, "AGENTS.md");
  await writeFile(agents, `${await readFile(agents, "utf8")}\nMy own rule.\n`);
  await git(root, ["add", "AGENTS.md"]);
  await git(root, ["commit", "-q", "--no-verify", "-m", "my rule"]);
  const kept = await upgrade();
  assert.ok(!["installed", "updated"].includes(kept.json.data.secret_scan.state));
  assert.equal(await readFile(hook, "utf8"), mine);
  assert.ok((await readFile(agents, "utf8")).endsWith("\nMy own rule.\n"));
});

test("every released sub-agent file and writing-rules file is known by its hash, and so is the one this release ships (cli.md §5.15.1)", async (context) => {
  const sha = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");
  for (const path of PRODUCT_FILES) {
    const shipped = await readFile(join(REPO, "templates/brain", path));
    assert.ok(isReleasedProductFile(path, shipped), `${path} ${sha(shipped)} isn't in RELEASED_PRODUCT_FILES`);
    assert.ok(isReleasedProductFile(path, Buffer.from(shipped.toString("utf8").replaceAll("\r\n", "\n").replaceAll("\n", "\r\n"))), "line endings don't count");
    assert.ok(!isReleasedProductFile(path, Buffer.from(`${shipped}x`)));
  }
  const tags = (await exec("git", ["tag", "--list", "v*"], { cwd: REPO })).stdout.split("\n").filter((tag) => /^v\d+\.\d+\.\d+$/.test(tag)).sort((a, b) => comparePrecedence(a.slice(1), b.slice(1)));
  if (tags.length === 0) { context.skip("no released tag is fetched here; CI fetches them"); return; }
  const unknown: string[] = [];
  for (const path of PRODUCT_FILES) {
    for (const tag of tags) {
      let bytes: Buffer;
      try { bytes = (await exec("git", ["show", `${tag}:templates/brain/${path}`], { cwd: REPO, encoding: "buffer" })).stdout; } catch { continue; }
      if (!isReleasedProductFile(path, bytes)) unknown.push(`${tag} ${path} ${sha(bytes)}`);
    }
  }
  assert.deepEqual(unknown, []);
});

test("the log of refusals keeps the newest 200, counts since a date, leaves out what is yours, and a log that can't be written stops nothing", async (context) => {
  const w = await world(context);
  const early = new Date("2026-12-01T00:00:00Z");
  const late = new Date("2026-12-10T00:00:00Z");
  await recordRefusals(w.root, Array.from({ length: 199 }, () => "brain-old"), early);
  await recordRefusals(w.root, ["brain-query", "brain-apply", "brain-query", "brain-reader.md"], late);
  assert.equal((await readFile(join(w.root, REFUSALS_PATH), "utf8")).trim().split("\n").length, 200);
  assert.deepEqual(await refusalsSince(w.root, "2026-12-05T00:00:00Z"), [{ skill: "brain-query", count: 2 }, { skill: "brain-apply", count: 1 }, { skill: "brain-reader.md", count: 1 }]);
  assert.equal((await w.cli(["skills", "own", "brain-query"])).code, 0);
  assert.deepEqual([...ownNames(w.root)], ["brain-query"]);
  assert.deepEqual((await refusalsSince(w.root, "2026-12-05T00:00:00Z")).map((entry) => entry.skill), ["brain-apply", "brain-reader.md"]);
  await rm(join(w.root, "_runs"), { recursive: true });
  await writeFile(join(w.root, "_runs"), "in the way\n");
  await recordRefusals(w.root, ["brain-apply"], late);
  assert.ok(!existsSync(join(w.root, REFUSALS_PATH)));
});
