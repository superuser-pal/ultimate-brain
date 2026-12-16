import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { findSecrets, SECRET_RULES, secretFingerprint } from "../src/lib/secret-rules.ts";
import { openBrain } from "../src/lib/brain.ts";
import { BrainError } from "../src/lib/errors.ts";
import { commitJournaled } from "../src/lib/journal.ts";
import { parseAddedLines, SECRET_SCAN_HOOK } from "../src/lib/secret-scan.ts";
import { Workspace } from "../src/lib/workspace.ts";
import { brain, brainOnPath, initCopy } from "./helpers.ts";
import { FAKE, NEAR_MISSES } from "./secret-fixtures.ts";

const NOW = "2026-12-07T10:00:00Z";
const exec = promisify(execFile);
const REPO = join(import.meta.dirname, "..");

const WARNING_HOOK = [
  "#!/bin/sh",
  "ultimate_brain_hook=secret-scan",
  "if ! command -v brain >/dev/null 2>&1; then",
  "  echo \"The brain's secret scan didn't run: the brain command isn't on PATH here. Run brain upgrade in a terminal where it is.\" >&2",
  "  exit 0",
  "fi",
  "brain secrets scan --brain .",
  "code=$?",
  "if [ \"$code\" -eq 5 ]; then exit 1; fi",
  "if [ \"$code\" -ne 0 ]; then",
  "  echo \"The brain's secret scan couldn't run (exit $code), so this commit wasn't checked. Run brain upgrade.\" >&2",
  "fi",
  "exit 0",
  "",
].join("\n");

async function scratch(context: TestContext): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "brain-secrets-"));
  context.after(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return root;
}

async function git(root: string, args: string[], env?: NodeJS.ProcessEnv): Promise<{ stdout: string; stderr: string }> {
  return exec("git", args, { cwd: root, env: env ?? process.env });
}

async function gitBrain(context: TestContext): Promise<{ root: string; target: string }> {
  const root = await scratch(context);
  const target = join(root, "brain");
  const init = await initCopy(target, { now: NOW });
  assert.equal(init.code, 0, init.stderr);
  await git(target, ["init"]);
  await git(target, ["config", "user.name", "Test"]);
  await git(target, ["config", "user.email", "test@example.test"]);
  await git(target, ["add", "."]);
  await git(target, ["commit", "-q", "-m", "init"]);
  return { root, target };
}

async function stageNote(target: string, path: string, text: string): Promise<void> {
  await mkdir(join(target, path, ".."), { recursive: true });
  await writeFile(join(target, path), text);
  await git(target, ["add", "--", path]);
}

test("every rule matches a made-up key of its format, and no near miss matches (cli.md §5.45.1)", () => {
  assert.deepEqual(SECRET_RULES.map((rule) => rule.id).sort(), Object.keys(FAKE).sort());
  for (const [rule, key] of Object.entries(FAKE)) {
    const found = findSecrets(`Here it is: ${key} (pasted from the mail)`);
    assert.deepEqual(found.map((match) => match.rule), [rule], `${rule}: ${JSON.stringify(found.map((match) => match.rule))}`);
    assert.equal(found[0]!.value, key);
  }
  for (const line of NEAR_MISSES) assert.deepEqual(findSecrets(line), [], line);
});

test("a fingerprint is the SHA-256 of rule, path and value, and changes with the file (cli.md §5.45.2)", () => {
  const key = FAKE["slack-token"]!;
  const one = secretFingerprint("slack-token", "sources/text/mail.md", key);
  assert.match(one, /^sha256:[0-9a-f]{64}$/);
  assert.equal(one, secretFingerprint("slack-token", "sources/text/mail.md", key));
  assert.notEqual(one, secretFingerprint("slack-token", "knowledge/people/maria.md", key));
  assert.ok(!one.includes(key));
});

test("the staged diff's added lines carry their path and new line number, quoted and spaced paths included", () => {
  const diff = [
    "diff --git a/notes/a.md b/notes/a.md",
    "index 1111111..2222222 100644",
    "--- a/notes/a.md",
    "+++ b/notes/a.md",
    "@@ -2,0 +3,2 @@ heading",
    "+first added",
    "++plus at the start",
    "@@ -9 +11 @@",
    "-old",
    "+replaced",
    "diff --git a/my note.md b/my note.md",
    "new file mode 100644",
    "--- /dev/null",
    "+++ b/my note.md\t",
    "@@ -0,0 +1 @@",
    "+spaced",
    "diff --git \"a/tab\\there.md\" \"b/tab\\there.md\"",
    "--- /dev/null",
    "+++ \"b/tab\\there.md\"",
    "@@ -0,0 +1 @@",
    "+quoted",
    "diff --git a/gone.md b/gone.md",
    "deleted file mode 100644",
    "--- a/gone.md",
    "+++ /dev/null",
    "@@ -1 +0,0 @@",
    "-removed",
    "diff --git a/image.png b/image.png",
    "Binary files a/image.png and b/image.png differ",
    "",
  ].join("\n");
  assert.deepEqual(parseAddedLines(diff), [
    { path: "notes/a.md", line: 3, text: "first added" },
    { path: "notes/a.md", line: 4, text: "+plus at the start" },
    { path: "notes/a.md", line: 11, text: "replaced" },
    { path: "my note.md", line: 1, text: "spaced" },
    { path: "tab\there.md", line: 1, text: "quoted" },
  ]);
});

test("a key in a staged note is refused, and its value is printed nowhere (cli.md §5.45.2)", async (context) => {
  const { root, target } = await gitBrain(context);
  const key = FAKE["slack-token"]!;
  await stageNote(target, "sources/text/2026-12-07-mail.md", `# Mail\n\nHi,\nthe bot token is ${key} for now.\n`);

  const run = await brain(["secrets", "scan", "--brain", target, "--json"], root);
  assert.equal(run.code, 5, run.stdout);
  assert.equal(run.json.error.code, "SECRET_FOUND");
  const fingerprint = secretFingerprint("slack-token", "sources/text/2026-12-07-mail.md", key);
  assert.deepEqual(run.json.error.details, [{ path: "sources/text/2026-12-07-mail.md", line: 4, rule: "slack-token", fingerprint }]);
  assert.ok(!run.stdout.includes(key) && !run.stderr.includes(key));

  const human = await brain(["secrets", "scan", "--brain", target], root);
  assert.equal(human.code, 5);
  assert.match(human.stderr, /The brain's secret scan stopped this commit: 1 key or token in what you're committing\./);
  assert.match(human.stderr, /sources\/text\/2026-12-07-mail\.md:4 {2}slack-token {2}sha256:[0-9a-f]{64}/);
  assert.match(human.stderr, /brain secrets allow <fingerprint> --reason/);
  assert.ok(!human.stdout.includes(key) && !human.stderr.includes(key));
});

test("an allowed fingerprint passes, and the same text in another file is a new finding (cli.md §5.45.4)", async (context) => {
  const { root, target } = await gitBrain(context);
  const example = FAKE["aws-access-key"]!;
  await stageNote(target, "knowledge/references/aws-setup.md", `The docs' example key id is ${example}.\n`);
  const first = await brain(["secrets", "scan", "--brain", target, "--json"], root);
  assert.equal(first.code, 5);
  const fingerprint = first.json.error.details[0].fingerprint as string;

  assert.equal((await brain(["secrets", "allow", fingerprint, "--brain", target, "--json"], root)).json.error.code, "USAGE");
  assert.equal((await brain(["secrets", "allow", "sha256:abc", "--reason", "x", "--brain", target, "--json"], root)).json.error.code, "USAGE");
  const allow = await brain(["secrets", "allow", fingerprint, "--reason", "the AWS docs' example id", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(allow.code, 0, allow.stdout);
  assert.deepEqual(allow.json.data, { fingerprint, reason: "the AWS docs' example id", at: NOW });
  const config = JSON.parse(await readFile(join(target, "brain.json"), "utf8"));
  assert.deepEqual(config.secret_scan, { allowed: [{ fingerprint, reason: "the AWS docs' example id", at: NOW }] });
  await brain(["secrets", "allow", fingerprint, "--reason", "still the example", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(JSON.parse(await readFile(join(target, "brain.json"), "utf8")).secret_scan.allowed.length, 1);

  const passed = await brain(["secrets", "scan", "--brain", target, "--json"], root);
  assert.equal(passed.code, 0, passed.stdout);
  assert.equal(passed.json.data.allowed, 1);
  assert.deepEqual(passed.json.data.findings, []);

  await stageNote(target, "knowledge/references/other.md", `Again: ${example}\n`);
  const again = await brain(["secrets", "scan", "--brain", target, "--json"], root);
  assert.equal(again.code, 5);
  assert.deepEqual(again.json.error.details.map((finding: { path: string }) => finding.path), ["knowledge/references/other.md"]);
});

test("only the lines a commit adds are scanned: a key already in the history doesn't stop an edit elsewhere in its file", async (context) => {
  const { root, target } = await gitBrain(context);
  await writeFile(join(target, "knowledge/old.md"), `line one\n${FAKE["npm-token"]}\nline three\n`);
  await git(target, ["add", "knowledge/old.md"]);
  await git(target, ["commit", "-q", "--no-verify", "-m", "before the scan"]);
  await writeFile(join(target, "knowledge/old.md"), `line one, edited\n${FAKE["npm-token"]}\nline three\n`);
  await git(target, ["add", "knowledge/old.md"]);
  const run = await brain(["secrets", "scan", "--brain", target, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data, { files: 1, findings: [], allowed: 0 });
});

test("the scan runs while a journal waits for recover, and refuses a brain outside Git", async (context) => {
  const { root, target } = await gitBrain(context);
  await mkdir(join(target, "_journal"), { recursive: true });
  await writeFile(join(target, "_journal", "apply.json"), "{}\n");
  const status = await brain(["status", "--brain", target, "--json"], root);
  assert.equal(status.json.error?.code, "RECOVERY_NEEDED");
  const run = await brain(["secrets", "scan", "--brain", target, "--json"], root);
  assert.equal(run.code, 0, run.stdout);

  const plain = join(root, "plain");
  assert.equal((await initCopy(plain, { now: NOW })).code, 0);
  const refused = await brain(["secrets", "scan", "--brain", plain, "--json"], root);
  assert.equal(refused.code, 3);
  assert.equal(refused.json.error.code, "BRAIN_NOT_GIT");
});

test("an existing brain gets the scan through brain upgrade, which never writes over a hook of the user's (cli.md §5.15 step 8a)", async (context) => {
  const { root, target } = await gitBrain(context);
  const hook = join(target, ".git", "hooks", "pre-commit");
  const dry = await brain(["upgrade", "--brain", target, "--dry-run", "--now", NOW, "--json"], root);
  assert.deepEqual(dry.json.data.secret_scan, { state: "installed", reason: null });
  await assert.rejects(readFile(hook));

  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.secret_scan, { state: "installed", reason: null });
  assert.equal(await readFile(hook, "utf8"), SECRET_SCAN_HOOK);
  if (process.platform !== "win32") assert.equal((await stat(hook)).mode & 0o777, 0o755);
  assert.equal((await git(target, ["status", "--porcelain"])).stdout, "");
  const human = await brain(["upgrade", "--brain", target, "--now", NOW], root);
  assert.match(human.stdout, /^Secret scan: on in this clone\.$/m);

  const again = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.deepEqual(again.json.data.secret_scan, { state: "unchanged", reason: null });

  await writeFile(hook, WARNING_HOOK);
  assert.deepEqual((await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root)).json.data.secret_scan, { state: "updated", reason: null });
  assert.equal(await readFile(hook, "utf8"), SECRET_SCAN_HOOK);
  await writeFile(hook, WARNING_HOOK);
  const changed = /^Secret scan: on in this clone\. From now on a commit also stops when the scan can't run; the message says how to fix it or pass that one commit\.$/m;
  assert.match((await brain(["upgrade", "--brain", target, "--now", NOW], root)).stdout, changed);
  assert.doesNotMatch((await brain(["upgrade", "--brain", target, "--now", NOW], root)).stdout, /From now on/);

  await writeFile(hook, "#!/bin/sh\necho mine\n");
  const mine = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(mine.code, 0);
  assert.deepEqual(mine.json.data.secret_scan, { state: "not_installed", reason: "hook_exists" });
  assert.deepEqual(mine.json.warnings.map((warning: { code: string }) => warning.code), ["SECRET_SCAN_NOT_INSTALLED"]);
  assert.match(mine.json.warnings[0].message, /a pre-commit hook of your own is there\. Add this line to that repository's pre-commit hook: brain secrets scan --brain "\." \|\| exit 1$/);
  assert.equal(await readFile(hook, "utf8"), "#!/bin/sh\necho mine\n");

  await rm(hook);
  await git(target, ["config", "core.hooksPath", ".myhooks"]);
  const path = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.deepEqual(path.json.data.secret_scan, { state: "not_installed", reason: "hooks_path" });
  await assert.rejects(readFile(hook));
  await assert.rejects(readFile(join(target, ".myhooks", "pre-commit")));
});

test("upgrade outside Git and init with Git report the hook's state (cli.md §5.1 step 6a)", async (context) => {
  const root = await scratch(context);
  const plain = join(root, "plain");
  assert.equal((await initCopy(plain, { now: NOW })).code, 0);
  const upgrade = await brain(["upgrade", "--brain", plain, "--now", NOW, "--json"], root);
  assert.deepEqual(upgrade.json.data.secret_scan, { state: "not_git", reason: null });

  const noGit = await brain(["init", join(root, "no-git"), "--owner", "Test", "--no-git", "--now", NOW, "--json"], root);
  assert.deepEqual(noGit.json.data.secret_scan, { state: "not_git", reason: null });

  const saved = { ...process.env };
  context.after(() => { for (const key of ["GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL"]) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } });
  Object.assign(process.env, { GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.test", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.test" });
  const target = join(root, "with-git");
  const init = await brain(["init", target, "--owner", "Test", "--now", NOW, "--json"], root);
  assert.equal(init.code, 0, init.stdout);
  assert.deepEqual(init.json.data.secret_scan, { state: "installed", reason: null });
  assert.equal(await readFile(join(target, ".git", "hooks", "pre-commit"), "utf8"), SECRET_SCAN_HOOK);
});

test("a hook the user changed is left as it is, and brain status names it until it is acknowledged or changes again (cli.md §5.45.3, §5.2)", async (context) => {
  const { root, target } = await gitBrain(context);
  const hook = join(target, ".git", "hooks", "pre-commit");
  const named = async () => {
    const { attention } = (await brain(["status", "--brain", target, "--now", NOW, "--json"], root)).json.data;
    return attention.warnings.find((warning: { key: string }) => warning.key === "secret-scan-hook") ?? null;
  };
  assert.equal(await named(), null);
  await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(await named(), null);
  await writeFile(hook, WARNING_HOOK);
  assert.equal(await named(), null);

  const mine = `${SECRET_SCAN_HOOK}echo mine\n`;
  await writeFile(hook, mine);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.secret_scan, { state: "not_installed", reason: "hook_changed" });
  assert.deepEqual(run.json.warnings.filter((warning: { code: string }) => warning.code === "SECRET_SCAN_NOT_INSTALLED").map((warning: { message: string }) => warning.message), [
    "The brain's secret scan hook was changed in this clone, so it was left as it is: .git/hooks/pre-commit. To get this version's hook, delete that file and run brain upgrade.",
  ]);
  assert.equal(await readFile(hook, "utf8"), mine);
  const warning = await named();
  assert.equal(warning.message, "The brain's secret scan hook was changed in this clone, so brain upgrade leaves it as it is: .git/hooks/pre-commit.");
  assert.equal(warning.acknowledgeable, true);

  assert.equal((await brain(["ack", "secret-scan-hook", "--brain", target, "--now", NOW, "--json"], root)).code, 0);
  assert.equal(await named(), null);
  await writeFile(hook, `${mine}echo again\n`);
  assert.notEqual(await named(), null);
});

test("a brain inside a larger repository gets no hook, and the line it is told to add checks that brain (cli.md §5.45.3)", async (context) => {
  const root = await scratch(context);
  const outer = join(root, "repo");
  const target = join(outer, "my brain");
  assert.equal((await initCopy(target, { now: NOW })).code, 0);
  await git(outer, ["init", "-q"]);
  await git(outer, ["config", "user.name", "Test"]);
  await git(outer, ["config", "user.email", "test@example.test"]);
  await git(outer, ["add", "."]);
  await git(outer, ["commit", "-q", "-m", "init"]);
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.code, 0, run.stdout);
  assert.deepEqual(run.json.data.secret_scan, { state: "not_installed", reason: "outer_repo" });
  const hook = join(outer, ".git", "hooks", "pre-commit");
  assert.equal(existsSync(hook), false);
  const { message } = run.json.warnings.find((warning: { code: string }) => warning.code === "SECRET_SCAN_NOT_INSTALLED");
  assert.match(message, /the brain is a folder inside another Git repository/);

  const line = message.slice(message.indexOf("brain secrets scan"));
  await writeFile(hook, `#!/bin/sh\n${line}\n`);
  await chmod(hook, 0o755);
  const env = await brainOnPath(root);
  await stageNote(target, "knowledge/ana.md", `Ana sent ${FAKE["github-token"]}.\n`);
  assert.match((await commit(outer, env)).stderr, /knowledge\/ana\.md:1 {2}github-token/);
  await stageNote(target, "knowledge/ana.md", "Ana sent a key.\n");
  assert.equal((await commit(outer, env)).code, 0);
});

async function commit(root: string, env: NodeJS.ProcessEnv): Promise<{ code: number; stdout: string; stderr: string }> {
  return git(root, ["commit", "-m", "a note"], env).then((run) => ({ code: 0, ...run }), (error: { code: number; stdout: string; stderr: string }) => error);
}

function withPath(path: string): NodeJS.ProcessEnv {
  return { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PATH")), PATH: path };
}

function noBrainOnPath(): NodeJS.ProcessEnv {
  return withPath((process.env.PATH ?? "").split(delimiter).filter((folder) => folder !== "" && !["brain", "brain.exe", "brain.cmd"].some((name) => existsSync(join(folder, name)))).join(delimiter));
}

async function failingBrainOnPath(root: string): Promise<NodeJS.ProcessEnv> {
  const bin = join(root, "failing-bin");
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, "brain"), "#!/bin/sh\nexit 2\n");
  await chmod(join(bin, "brain"), 0o755);
  return withPath(`${bin}${delimiter}${process.env.PATH ?? ""}`);
}

for (const { name, environment, cause, fix } of [
  { name: "brain isn't on PATH", environment: async () => noBrainOnPath(), cause: "the brain command isn't on PATH here", fix: "commit from a terminal where brain --version works, or add the folder brain is in to this app's PATH" },
  { name: "the scan fails", environment: failingBrainOnPath, cause: "brain secrets scan failed with exit 2", fix: "run npm install -g ultimate-brain, then brain upgrade" },
]) {
  test(`when ${name}, the commit stops with the cause and two ways on, and the pass lets one commit through and is recorded (cli.md §5.45.3)`, async (context) => {
    const { root, target } = await gitBrain(context);
    await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
    const env = await environment(root);
    const log = join(target, ".git", "ultimate-brain-scan-passes.log");
    const head = async () => (await git(target, ["rev-parse", "--short", "HEAD"])).stdout.trim();
    const before = await head();

    await stageNote(target, "knowledge/one.md", "One.\n");
    const stopped = await commit(target, env);
    assert.equal(stopped.code, 1);
    assert.equal(stopped.stderr.replaceAll("\r", ""), [
      `The brain's secret scan couldn't run, so it stopped this commit: ${cause}.`,
      `Fix it: ${fix}. Then commit again.`,
      "Or pass this one commit unchecked: run git config brain.secretScan pass-once in the brain's folder, then commit again. The pass is recorded in .git/ultimate-brain-scan-passes.log.",
      "",
    ].join("\n"));
    assert.equal(await head(), before);
    assert.equal((await git(target, ["diff", "--cached", "--name-only"])).stdout.trim(), "knowledge/one.md");
    assert.equal(existsSync(log), false);

    await git(target, ["config", "brain.secretScan", "pass-once"]);
    const passed = await commit(target, env);
    assert.equal(passed.code, 0, passed.stderr);
    assert.match(passed.stderr, /You passed this one commit, so it wasn't checked; recorded in \.git\/ultimate-brain-scan-passes\.log\./);
    assert.notEqual(await head(), before);
    const recorded = await readFile(log, "utf8");
    assert.match(recorded, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ /);
    assert.equal(recorded.slice(recorded.indexOf(" ") + 1), `after=${before} cause="${cause}"\n`);

    await stageNote(target, "knowledge/two.md", "Two.\n");
    assert.equal((await commit(target, env)).code, 1);
    await git(target, ["config", "brain.secretScan", "always"]);
    assert.equal((await commit(target, env)).code, 1);
    assert.equal(await readFile(log, "utf8"), recorded);
  });
}

test("an upgrade whose own commit the hook stops keeps nothing, and its error holds the cause and both ways on (cli.md §5.45.3)", async (context) => {
  const { root, target } = await gitBrain(context);
  await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  const agents = join(target, "AGENTS.md");
  const older = (await readFile(agents, "utf8")).replace(/(<!-- ultimate-brain:rules:start[^\n]*-->\n)/, "$1An older line.\n");
  await writeFile(agents, older);
  await git(target, ["add", "."]);
  await git(target, ["commit", "-q", "-m", "older rules"], await brainOnPath(root));
  const saved = process.env.PATH;
  context.after(() => { process.env.PATH = saved; });
  process.env.PATH = (await failingBrainOnPath(root)).PATH;
  const run = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(run.json.error?.code, "UPGRADE_NOT_COMMITTED", run.stdout);
  for (const part of ["brain secrets scan failed with exit 2", "Fix it: run npm install -g ultimate-brain", "git config brain.secretScan pass-once"]) assert.ok(run.json.error.message.includes(part), run.json.error.message);
  assert.equal(await readFile(agents, "utf8"), older);
});

test("a pass never lets a finding through, is used up by a commit the scan checked, and isn't given when it can't be recorded (cli.md §5.45.3)", async (context) => {
  const { root, target } = await gitBrain(context);
  await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  const env = await brainOnPath(root);
  const log = join(target, ".git", "ultimate-brain-scan-passes.log");
  await git(target, ["config", "brain.secretScan", "pass-once"]);
  await stageNote(target, "knowledge/ana.md", `Ana sent ${FAKE["github-token"]}.\n`);
  assert.match((await commit(target, env)).stderr, /github-token/);
  await git(target, ["config", "brain.secretScan", "pass-once"]);
  await stageNote(target, "knowledge/ana.md", "Ana sent a key.\n");
  assert.equal((await commit(target, env)).code, 0);
  assert.equal(existsSync(log), false);

  await stageNote(target, "knowledge/two.md", "Two.\n");
  assert.equal((await commit(target, noBrainOnPath())).code, 1);
  await mkdir(log);
  await git(target, ["config", "brain.secretScan", "pass-once"]);
  assert.equal((await commit(target, noBrainOnPath())).code, 1);
});

test("Git runs the hook: a commit adding a key is stopped without printing it, a clean one goes through", async (context) => {
  const { root, target } = await gitBrain(context);
  assert.equal((await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root)).json.data.secret_scan.state, "installed");
  const env = await brainOnPath(root);
  const key = FAKE["github-token"]!;
  const commits = async () => (await git(target, ["rev-list", "--count", "HEAD"])).stdout.trim();
  const before = await commits();

  await stageNote(target, "knowledge/people/ana.md", `Ana sent ${key} by mistake.\n`);
  const refused = await git(target, ["commit", "-m", "ana"], env).then(() => null, (error: { code: number; stderr: string; stdout: string }) => error);
  assert.ok(refused !== null, "the commit went through");
  assert.match(refused.stderr, /knowledge\/people\/ana\.md:1 {2}github-token {2}sha256:[0-9a-f]{64}/);
  assert.ok(!refused.stderr.includes(key) && !refused.stdout.includes(key));
  assert.equal(await commits(), before);
  assert.match(await readFile(join(target, "knowledge/people/ana.md"), "utf8"), /Ana sent/);

  await stageNote(target, "knowledge/people/ana.md", "Ana sent a key by mistake; it was taken out.\n");
  await git(target, ["commit", "-q", "-m", "ana"], env);
  assert.equal(Number(await commits()), Number(before) + 1);

});

test("the hook the CLI writes is the one the contract prints (cli.md §5.45.3)", async () => {
  const spec = await readFile(join(REPO, "spec", "cli", "secrets.md"), "utf8");
  const section = spec.slice(spec.indexOf("#### 5.45.3"));
  const block = /```sh\n([\s\S]*?)```/.exec(section);
  assert.ok(block !== null);
  assert.equal(block[1], SECRET_SCAN_HOOK);
});

test("a journaled write whose commit the hook stops puts its files back: nothing is left on disk, and the caller sees INTERNAL (cli.md §5.45.2)", async (context) => {
  const { root, target } = await gitBrain(context);
  assert.equal((await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root)).json.data.secret_scan.state, "installed");
  const env = await brainOnPath(root);
  const saved = process.env.PATH;
  context.after(() => { process.env.PATH = saved; });
  process.env.PATH = env.PATH;
  const head = (await git(target, ["rev-parse", "HEAD"])).stdout.trim();
  const key = FAKE["stripe-key"]!;

  const workspace = await Workspace.open(await openBrain({ brainFlag: target }));
  workspace.writeText("reports/pricing-notes.md", `The test key is ${key}.\n`);
  const error = await commitJournaled(target, workspace, [{ op: "report-new", id: "-", title: "pricing", pairs: [] }], new Date(NOW), "report: pricing").then(() => null, (failure: unknown) => failure);
  assert.ok(error instanceof BrainError, String(error));
  assert.equal(error.code, "INTERNAL");
  assert.match(error.message, /^The write failed and was rolled back: /);
  assert.match(error.message, /reports\/pricing-notes\.md:1 {2}stripe-key {2}sha256:[0-9a-f]{64}/);
  assert.ok(!error.message.includes(key));

  await assert.rejects(readFile(join(target, "reports/pricing-notes.md")));
  assert.equal((await git(target, ["rev-parse", "HEAD"])).stdout.trim(), head);
  assert.equal((await git(target, ["status", "--porcelain"])).stdout, "");
});
