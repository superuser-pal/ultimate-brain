import assert from "node:assert/strict";
import { execFile } from "node:child_process";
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
import { brain, initCopy } from "./helpers.ts";

const NOW = "2026-12-07T10:00:00Z";
const exec = promisify(execFile);
const REPO = join(import.meta.dirname, "..");

const join2 = (...parts: string[]) => parts.join("");
const FAKE: Record<string, string> = {
  "private-key": join2("-----BEGIN RSA ", "PRIVATE KEY-----"),
  "aws-access-key": join2("AK", "IA", "Q3EXAMPLE7KEY2XZ"),
  "github-token": join2("gh", "p_", "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8"),
  "gitlab-token": join2("gl", "pat-", "aB3dE5gH7jK9mN1pQ3sT"),
  "anthropic-key": join2("sk-", "ant-", "api03-", "Zx9".repeat(16)),
  "openai-key": join2("sk-", "proj-", "Qw8".repeat(16)),
  "slack-token": join2("xo", "xb-", "1234567890-0987654321-AbCdEfGhIjKl"),
  "slack-webhook": join2("https://hooks.", "slack.com/services/", "T0000ABCD/B0000EFGH/xyzXYZ123456"),
  "google-api-key": join2("AI", "za", "Sy", "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q"),
  "stripe-key": join2("sk", "_live_", "4eC39HqLyjWDarjtT1zdp7dc"),
  "sendgrid-key": join2("SG", ".", "a".repeat(22), ".", "b".repeat(43)),
  "notion-token": join2("nt", "n_", "1a2b3c4d5e".repeat(4), "xyz"),
  "npm-token": join2("np", "m_", "a1b2c3d4e5".repeat(3), "f6g7h8"),
};
const NEAR_MISSES = [
  "Paste your Notion secret (ntn_…) in its place.",
  "We used sk-learn-is-a-python-library-for-models in the pilot.",
  "AKIA is the prefix of an AWS key id.",
  "ghp_short is not a token.",
  "-----BEGIN PUBLIC KEY-----",
  "xoxb-",
  "The sk_live_ prefix marks a live Stripe key.",
];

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
  assert.match(human.stdout, /Secret scan: on in this clone\./);

  const again = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.deepEqual(again.json.data.secret_scan, { state: "unchanged", reason: null });

  await writeFile(hook, SECRET_SCAN_HOOK.replace("exit 0\n", "exit 0\n\n"));
  assert.deepEqual((await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root)).json.data.secret_scan, { state: "updated", reason: null });
  assert.equal(await readFile(hook, "utf8"), SECRET_SCAN_HOOK);

  await writeFile(hook, "#!/bin/sh\necho mine\n");
  const mine = await brain(["upgrade", "--brain", target, "--now", NOW, "--json"], root);
  assert.equal(mine.code, 0);
  assert.deepEqual(mine.json.data.secret_scan, { state: "not_installed", reason: "hook_exists" });
  assert.deepEqual(mine.json.warnings.map((warning: { code: string }) => warning.code), ["SECRET_SCAN_NOT_INSTALLED"]);
  assert.match(mine.json.warnings[0].message, /a pre-commit hook of your own is there\. Add these lines to that pre-commit hook: brain secrets scan --brain \./);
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

async function brainOnPath(root: string): Promise<NodeJS.ProcessEnv> {
  const bin = join(root, "bin");
  await mkdir(bin, { recursive: true });
  const node = process.execPath.replaceAll("\\", "/");
  const cli = join(REPO, "src", "cli.ts").replaceAll("\\", "/");
  await writeFile(join(bin, "brain"), `#!/bin/sh\nexec "${node}" --experimental-strip-types --no-warnings "${cli}" "$@"\n`);
  await chmod(join(bin, "brain"), 0o755);
  return { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ""}` };
}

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
  const spec = await readFile(join(REPO, "spec", "cli.md"), "utf8");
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
