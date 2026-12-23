import { execFile } from "node:child_process";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { access, cp, mkdir, readdir, readFile, realpath, rm, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { checkSetupPath } from "./package-setup-path.mjs";
import { checkUpgradeGit } from "./package-upgrade-git.mjs";

const run = promisify(execFile);
const exec = (command, args, options = {}) => run(command, args, process.platform === "win32" ? { ...options, shell: true } : options);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const published = process.argv[2];
if (process.argv.length > 3 || (published !== undefined && !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(published))) {
  process.stderr.write("usage: node scripts/test-package.mjs [published version, such as 0.21.0-rc.1]\n");
  process.exit(2);
}
const temp = await mkdtemp(join(tmpdir(), "ultimate-brain-package-"));
let tarball;

async function checkSkillsPages(productPath) {
  const script = join(productPath, "scripts", "skills-pages-check.mjs");
  const { parseSkills } = await import(pathToFileURL(script).href);
  const read = (file) => readFileSync(join(productPath, "notion", file), "utf8");
  const pages = parseSkills(read("brain-assistant.md"), read).map(({ name, line, text, inBody }) => ({ name, description: inBody ? line : text, body: inBody ? text : "" }));
  const pagesFile = join(temp, "pages.json");
  const check = async (content) => {
    await writeFile(pagesFile, JSON.stringify(content));
    return run(process.execPath, [script, pagesFile], { cwd: temp });
  };
  const same = await check(pages);
  assert.ok(same.stdout.endsWith(`\n${pages.length} same · 0 differs · 0 missing · 0 extra\n`), same.stdout);
  const changed = [{ name: pages[0].name, description: "Goal: a synthetic text.", body: "" }, { name: "Synthetic skill", description: "Goal: synthetic.", body: "" }];
  await assert.rejects(check(changed), (error) => error.code === 1 && error.stdout.endsWith(`\n0 same · 1 differs · ${pages.length - 1} missing · 1 extra\n`));
}

try {
  if (published === undefined) {
    await rm(join(root, "dist"), { recursive: true, force: true });
    const dryRun = await exec("npm", ["pack", "--dry-run"], { cwd: root, env: { ...process.env, npm_config_loglevel: "warn" } });
    assert.doesNotMatch(`${dryRun.stdout}\n${dryRun.stderr}`, /No bin file found|invalid and removed/);
  }
  const { stdout } = await exec("npm", ["pack", "--json", ...(published === undefined ? [] : [`ultimate-brain@${published}`])], { cwd: root });
  const [packed] = JSON.parse(stdout);
  tarball = join(root, packed.filename);
  const notionFiles = ["notion/CHECKLIST.md", "docs/notion-space-design.md"];
  for (const folder of ["prompts", "modules", "migrations"]) {
    for (const entry of await readdir(join(root, "notion", folder))) if (entry.endsWith(".md")) notionFiles.push(`notion/${folder}/${entry}`);
  }
  const packedPaths = new Set(packed.files.map((file) => file.path));
  for (const file of notionFiles) assert.ok(packedPaths.has(file), `npm pack does not list ${file}`);
  assert.ok(packedPaths.has("docs/setup.md"), "npm pack does not list docs/setup.md");
  for (const file of ["docs/meetings-from-other-tools.md", "docs/chatgpt.md"]) assert.ok(packedPaths.has(file), `npm pack does not list ${file}`);
  await exec("npm", ["install", "--ignore-scripts", tarball], { cwd: temp });
  const home = join(temp, "home");
  await mkdir(home);
  const env = { ...process.env, HOME: home };
  const installed = join(temp, "node_modules", "ultimate-brain");
  const { validateSnapshot } = await import(pathToFileURL(join(installed, "dist", "lib", "skills-snapshot.js")).href);
  const { satisfies } = await import(pathToFileURL(join(installed, "dist", "lib", "skills-range.js")).href);
  const packedManifest = JSON.parse(await readFile(join(installed, "package.json"), "utf8"));
  const packedVersion = packedManifest.version;
  const repository = typeof packedManifest.repository === "string" ? packedManifest.repository : packedManifest.repository?.url;
  assert.match(repository ?? "", /github\.com[/:][^/\s]+\/ultimate-brain(\.git)?$/, `packed package.json repository: ${repository}`);
  const shipped = validateSnapshot(join(installed, ".agents", "skills"));
  assert.equal(shipped.reason, null, `packed snapshot: ${shipped.reason}`);
  assert.ok(satisfies(packedVersion, shipped.manifest.cli), `packed snapshot range ${shipped.manifest.cli} excludes ${packedVersion}`);
  assert.equal(shipped.manifest.name, "ultimate-brain-skills");
  if (published !== undefined) assert.notEqual(shipped.manifest.version, "0.0.0-local", "the published package ships a development copy of the skills");
  assert.deepEqual((await readdir(join(installed, ".agents", "skills"))).sort(), [...shipped.manifest.skills.map((skill) => skill.name), "LICENSE", "NOTICE.md", "snapshot.json"].sort());
  const help = await exec("npx", ["--no-install", "ultimate-brain", "--help"], { cwd: temp, env });
  assert.match(help.stdout, /^Usage: brain /);
  const init = await exec("npx", ["--no-install", "ultimate-brain", "init", "brain", "--no-git", "--json"], { cwd: temp, env });
  assert.equal(JSON.parse(init.stdout).ok, true);
  const lock = JSON.parse(await readFile(join(temp, "brain", "skills.lock.json"), "utf8"));
  assert.deepEqual(lock.snapshot, shipped.manifest);
  assert.equal(lock.snapshot.name, "ultimate-brain-skills");
  const status = await exec("npx", ["--no-install", "ultimate-brain", "status", "--brain", "brain", "--json"], { cwd: temp, env });
  assert.equal(JSON.parse(status.stdout).data.skills.state, "pinned");
  const productPath = JSON.parse(status.stdout).data.product.path;
  assert.equal(productPath, await realpath(installed));
  for (const file of notionFiles) await access(join(productPath, file));
  assert.deepEqual([...packedPaths].filter((path) => path.startsWith("scripts/")), ["scripts/skills-pages-check.mjs"]);
  await checkSkillsPages(productPath);
  await access(join(temp, "brain", "brain.json"));
  await access(join(temp, "brain", ".gitignore"));
  await access(join(temp, "brain", ".claude", "agents", "ultimate-assistant.md"));
  await access(join(temp, "brain", ".claude", "agents", "brain-reader.md"));
  await access(join(temp, "brain", ".agents", "write-path.md"));
  for (const skill of ["brain-ingest", "brain-apply", "brain-query", "brain-connect-notion", "brain-sync", "brain-notion-change"]) {
    await access(join(temp, "brain", ".agents", "skills", skill, "SKILL.md"));
  }
  const lint = await exec("npx", ["--no-install", "ultimate-brain", "lint", "--brain", "brain", "--json"], { cwd: temp, env });
  assert.equal(JSON.parse(lint.stdout).ok, true);
  const upgrade = await exec("npx", ["--no-install", "ultimate-brain", "upgrade", "--brain", "brain", "--json"], { cwd: temp, env });
  assert.deepEqual(JSON.parse(upgrade.stdout).data.files, []);
  const told = (await exec("npx", ["--no-install", "ultimate-brain", "init", "told-brain", "--no-git"], { cwd: temp, env })).stdout;
  assert.match(told, /^Next: open Claude Code or Codex in .+told-brain and say "set up my brain"$/m);
  assert.ok(!told.includes(productPath), told);
  const toldConfig = JSON.parse(await readFile(join(temp, "told-brain", "brain.json"), "utf8"));
  toldConfig.notion.template_version = "0001";
  await writeFile(join(temp, "told-brain", "brain.json"), `${JSON.stringify(toldConfig, null, 2)}\n`);
  const migrated = JSON.parse((await exec("npx", ["--no-install", "ultimate-brain", "upgrade", "--brain", "told-brain", "--dry-run", "--json"], { cwd: temp, env })).stdout);
  const newer = migrated.data.notion_migrations.newer;
  assert.ok(newer.length > 0 && !newer.some((file) => file.startsWith("0001-")), JSON.stringify(newer));
  for (const file of newer) await access(join(productPath, "notion", "migrations", file));
  await exec("npx", ["--no-install", "ultimate-brain", "init", "reports-brain", "--no-git", "--json"], { cwd: temp, env });
  const reportsConfig = JSON.parse(await readFile(join(temp, "reports-brain", "brain.json"), "utf8"));
  reportsConfig.modules = { ...reportsConfig.modules, documents: false, reports: true };
  await writeFile(join(temp, "reports-brain", "brain.json"), `${JSON.stringify(reportsConfig, null, 2)}\n`);
  const turnedOn = JSON.parse((await exec("npx", ["--no-install", "ultimate-brain", "upgrade", "--brain", "reports-brain", "--json"], { cwd: temp, env })).stdout);
  const documentsWarning = turnedOn.warnings.find((warning) => warning.code === "DOCUMENTS_TURNED_ON");
  assert.ok(documentsWarning !== undefined, JSON.stringify(turnedOn.warnings));
  const named = documentsWarning.message.slice(documentsWarning.message.lastIndexOf(": ") + 2);
  assert.equal(named, join(productPath, "notion", "migrations", "0019-reports-move-to-documents.md"));
  await access(named);
  for (const command of ["status", "index"]) {
    const result = await exec("npx", ["--no-install", "ultimate-brain", command, "--brain", "brain", "--json"], { cwd: temp, env });
    assert.equal(JSON.parse(result.stdout).ok, true);
  }
  await mkdir(join(temp, "brain", "areas"), { recursive: true });
  await cp(join(root, "tests", "fixtures", "brain-acme", "areas", "clients.md"), join(temp, "brain", "areas", "clients.md"));
  const kit = { kit_version: 1, name: "starter-check", placement: { area: "area-2m7c4h8n" }, knowledge: { patterns: ["decisions/**", "docs/**", "README.md"], never_read: [".env*", "secrets/**"] }, tasks: { mode: "tracked-in-repo", source: { kind: "markdown", path: "TASKS.md", format: "checklist" } }, methodology: { summary: "Record decisions in decisions/ before acting on them; plans in docs/; tasks in TASKS.md." } };
  const written = `${JSON.stringify({ ...kit, starter: { name: "generic", version: packedVersion } }, null, 2)}\n`;
  await writeFile(join(temp, "kit.json"), JSON.stringify(kit));
  const confirm = `sha256:${createHash("sha256").update(written).digest("hex")}`;
  const started = await exec("npx", ["--no-install", "ultimate-brain", "repo", "new", "--brain", "brain", "--path", join(temp, "starter"), "--starter", "generic", "--input", "kit.json", "--confirm", confirm, "--json"], { cwd: temp, env });
  assert.deepEqual(JSON.parse(started.stdout).data.files, [".gitignore", "AGENTS.md", "CLAUDE.md", "README.md", "TASKS.md", "brain-kit.json", "decisions/_template.md", "docs/README.md"]);
  assert.equal(await readFile(join(temp, "starter", "brain-kit.json"), "utf8"), written);
  const factoryKit = { ...kit, name: "factory-check", tasks: { mode: "tracked-in-repo", source: { kind: "markdown", path: "TASKS.md", format: "pattern", pattern: "^### (?<id>[A-Z]+-\\d+) · (?<title>.+) · `(?<status>[^`]+)`$" }, status_map: { todo: "todo", "in progress": "in_progress", review: "review", done: "done", dropped: "dropped" } } };
  await writeFile(join(temp, "factory-kit.json"), JSON.stringify(factoryKit));
  await writeFile(join(temp, "factory-proposed.json"), JSON.stringify({ ...factoryKit, starter: { name: "factory", version: packedVersion } }));
  const factoryCheck = JSON.parse((await exec("npx", ["--no-install", "ultimate-brain", "repo", "kit", "check", "--brain", "brain", "--input", "factory-proposed.json", "--json"], { cwd: temp, env })).stdout).data;
  assert.deepEqual(factoryCheck.problems, []);
  const factory = await exec("npx", ["--no-install", "ultimate-brain", "repo", "new", "--brain", "brain", "--path", join(temp, "factory"), "--starter", "factory", "--input", "factory-kit.json", "--confirm", factoryCheck.confirm_sha256, "--json"], { cwd: temp, env });
  assert.deepEqual(JSON.parse(factory.stdout).data.files, [".github/pull_request_template.md", ".gitignore", "AGENTS.md", "CLAUDE.md", "README.md", "TASKS.md", "brain-kit.json", "decisions/_template.md", "docs/README.md"]);
  assert.match(await readFile(join(temp, "factory", "TASKS.md"), "utf8"), /^### FT-1 · Deliver the first change · `todo`$/m);
  for (const line of await checkUpgradeGit(installed, join(temp, "upgrade-git"))) process.stdout.write(`${line}\n`);
  for (const line of await checkSetupPath(installed, join(temp, "setup-path"), packedVersion)) process.stdout.write(`${line}\n`);
  process.stdout.write("Packed CLI initializes, pins, lints and upgrades a brain successfully.\n");
  process.stdout.write(`Checked ${published === undefined ? "this checkout's" : "the published"} ultimate-brain@${packedVersion} on ${process.platform} (${packed.integrity}).\n`);
} finally {
  if (tarball !== undefined) await rm(tarball, { force: true });
  await rm(temp, { recursive: true, force: true });
}
