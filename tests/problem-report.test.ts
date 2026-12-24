import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { appendFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { promisify } from "node:util";

import { runCli } from "../src/cli.ts";
import { reduceCommand } from "../src/commands/problem-report.ts";
import { brainTerms, MIN_NAME_CHARS, redactText, scanText, type PrivateTerms } from "../src/lib/private-scan.ts";
import { findSecrets, secretFingerprint } from "../src/lib/secret-rules.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { fixtureCopy, testPackageRoot } from "./helpers.ts";

const exec = promisify(execFile);
const NOW = "2026-12-06T10:00:00Z";

const terms = (extra: Partial<PrivateTerms> = {}): PrivateTerms => ({
  home: "/Users/someone", paths: [], ids: [], owner: ["María López"], repos: ["tools"], names: ["Acme website", "Jo"], titles: ["Acme website", "Schedule"], ...extra,
});

test("the scan finds each kind on its line and never returns the value", () => {
  const key = ["sk", "ant", "api03", "a".repeat(40)].join("-");
  const text = [
    "Ultimate Brain problem report",
    `token ${key}`,
    "mail x@example.invalid",
    "home /Users/someone/brain",
    "~/brain",
    "at /srv/data/file.json and C:\\Data\\file.txt and \\\\server\\share\\x",
    "id 0123456789abcdef0123456789abcdef",
    "maria-lopez and MARIA LOPEZ wrote",
    "about the acme website",
    "Jo said hi",
  ].join("\n");
  const hits = scanText(text, terms(), ["Ultimate Brain problem report"]);
  assert.deepEqual(hits, [
    { line: 2, kind: "key" },
    { line: 3, kind: "email" },
    { line: 4, kind: "home-path" },
    { line: 4, kind: "path" },
    { line: 5, kind: "home-path" },
    { line: 6, kind: "path" },
    { line: 7, kind: "id" },
    { line: 8, kind: "name" },
    { line: 9, kind: "name" },
  ]);
  assert.equal(JSON.stringify(hits).includes("lopez"), false);
  assert.equal(MIN_NAME_CHARS, 3);
});

test("fixed text is masked before names are matched, so a name that is a word of the template blocks nothing", () => {
  const fixed = ["Schedule:", "Brain:"];
  assert.deepEqual(scanText("Schedule: none", terms({ names: ["Schedule"] }), fixed), []);
  assert.deepEqual(scanText("Schedule: Schedule", terms({ names: ["Schedule"] }), fixed), [{ line: 1, kind: "name" }]);
  assert.equal(redactText("Schedule: none · Acme Website", terms(), fixed), "Schedule: none · <title>");
});

test("redaction runs in its order and leaves placeholders and fixed text alone", () => {
  const text = "home /Users/someone/x · mail a.b@example.invalid · https://www.notion.so/page-0123456789abcdef0123456789abcdef · María Lopez · tools · Acmé website";
  assert.equal(redactText(text, terms(), []), "home <home>/x · mail <email> · <notion-link> · <owner> · <repo> · <title>");
  assert.equal(redactText("id 01234567-89ab-cdef-0123-456789abcdef", terms(), []), "id <notion-id>");
});

test("reduceCommand keeps command words and option names, and writes every value <value>", async () => {
  assert.equal(await reduceCommand("brain sync plan --input /Users/someone/x.json --json"), "brain sync plan --input <value> --json");
  assert.equal(await reduceCommand("brain ack repo-not-found:tools --undo"), "brain ack <value> --undo");
  assert.equal(await reduceCommand("brain made-up words --nope 3"), "brain <value> <value> <value> <value>");
});

async function brain(context: TestContext) {
  const dir = await realpath(await fixtureCopy(context));
  const home = await realpath(await mkdtemp(join(tmpdir(), "problem-report-home-")));
  context.after(() => rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  await exec("git", ["init", "-q"], { cwd: dir });
  return { dir, home };
}

async function cli(home: string, args: string[]) {
  setInstalledProductRootForTests(await testPackageRoot());
  const out: string[] = [];
  const code = await runCli([...args, "--now", NOW, "--json"], {
    io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => undefined } },
    env: { PATH: "" }, homeDirectory: home, hostname: "this-host",
  });
  return { code, json: JSON.parse(out.join("")) };
}

test("problem-report names a check that didn't pass beside the outcome, never its paths (CC-589)", async (context) => {
  const { dir, home } = await brain(context);
  await mkdir(join(dir, "_runs"), { recursive: true });
  const run = { id: "run-7k2m9q4x", slot: "2026-12-06T06:30:00Z", started: "2026-12-06T06:31:00Z", ended: "2026-12-06T08:31:00Z", outcome: "failed", reason: "timeout", check: "outside", paths: ["private-plan.txt"] };
  await writeFile(join(dir, "_runs", "catch-up.json"), JSON.stringify({ version: 1, job: "catch-up", bound: null, dismissed_to: null, runs: [run] }));
  const text: string = (await cli(home, ["problem-report", "--agent", "claude", "--brain", dir])).json.data.text;
  assert.match(text.split("\n").find((line) => line.startsWith("Runs: "))!, /^Runs: catch-up failed \d+ Dec \d\d:\d\d \(timeout\) check outside · weekly-review none · missed 0$/);
  assert.equal(text.includes("private-plan"), false);
});

test("problem-report keeps the setup report's answer on the finished line, and drops a value outside its list (CC-594)", async (context) => {
  const { dir, home } = await brain(context);
  await appendFile(join(dir, "log", "2026-12.md"), [
    '- 2026-12-06T07:00:00Z setup - "" step=finished result=done report=declined',
    '- 2026-12-06T07:05:00Z setup - "" step=finished result=done report=maybe',
    "",
  ].join("\n"));
  const text: string = (await cli(home, ["problem-report", "--agent", "claude", "--brain", dir])).json.data.text;
  const log = text.split("\n").filter((line) => line.startsWith("- 2026-12-06T07:"));
  assert.deepEqual(log, ["- 2026-12-06T07:00:00Z setup step=finished result=done report=declined", "- 2026-12-06T07:05:00Z setup step=finished result=done"]);
});

test("problem-report builds the fields from status, keeps only fixed-grammar log pairs, and gives a link without a label", async (context) => {
  const { dir, home } = await brain(context);
  await appendFile(join(dir, "log", "2026-12.md"), [
    '- 2026-12-06T06:31:12Z catch-up run-a1b2c3d4 "A private title" mode=unattended inputs=2 left=0 open=1 failures="Acme website" complete=no slot=2026-12-06T06:30:00Z report=no seconds=210',
    "- 2026-12-06T06:40:00Z madeup-op - \"\" inputs=1",
    "",
  ].join("\n"));
  const report = await cli(home, ["problem-report", "--agent", "claude", "--failed", `brain sync plan --input ${join(home, "x.json")} --json`, "--code", "INPUT_INVALID", "--brain", dir]);
  assert.equal(report.code, 0, JSON.stringify(report.json));
  const data = report.json.data;
  const lines: string[] = data.text.split("\n");
  assert.equal(lines[0], "Ultimate Brain problem report");
  assert.match(lines[1]!, /^CLI \S+ · skills (?:unpinned|\S+ \S+) · agent Claude Code · platform \S+$/);
  assert.equal(lines[2], "Failed: brain sync plan --input <value> --json · INPUT_INVALID");
  assert.match(lines.find((line) => line.startsWith("Brain: "))!, /^Brain: notes \d+ · proposals pending \d+ · decisions waiting \d+ · /);
  assert.ok(lines.includes("Schedule: none"), data.text);
  assert.match(lines.find((line) => line.startsWith("Runs: "))!, /^Runs: catch-up complete \d+ Dec \d\d:\d\d · weekly-review none · missed 0$/);
  assert.ok(lines.some((line) => line.startsWith("Warnings: ")));
  const log = lines.slice(lines.indexOf("Log:") + 1).filter((line) => line !== "");
  assert.ok(log.length <= 20);
  assert.equal(log.at(-1), "- 2026-12-06T06:31:12Z catch-up mode=unattended inputs=2 left=0 open=1 complete=no report=no seconds=210");
  assert.equal(data.text.includes("madeup-op"), false);
  assert.ok(log.includes("- 2026-12-05T08:31:00Z apply result=applied"), data.text);
  assert.equal(data.text.includes("private title"), false);
  assert.equal(data.title, `Problem report: ${lines[1]!.split(" ")[1]}, Claude Code, INPUT_INVALID`);
  assert.equal(data.label, "problem-report");
  assert.match(data.repository, /^[\w.-]+\/[\w.-]+$/);
  assert.equal(data.issue_url, `https://github.com/${data.repository}/issues/new?title=${encodeURIComponent(data.title)}&body=${encodeURIComponent(data.text)}`);
  assert.equal(data.issue_url.includes("labels="), false);
  assert.equal(data.url_fits, data.issue_url.length <= 8000);

  const codeOnly = await cli(home, ["problem-report", "--agent", "codex", "--code", "USAGE", "--brain", dir]);
  assert.ok(codeOnly.json.data.text.split("\n").includes("Failed: USAGE"));
  assert.match(codeOnly.json.data.text, /agent Codex/);
  const bad = await cli(home, ["problem-report", "--agent", "claude", "--code", "NOT_A_CODE", "--brain", dir]);
  assert.equal(bad.json.error.code, "USAGE");
  const noAgent = await cli(home, ["problem-report", "--brain", dir]);
  assert.equal(noAgent.json.error.code, "USAGE");
});

test("a note titled like a label leaves the label as it is", async (context) => {
  const { dir, home } = await brain(context);
  await mkdir(join(dir, "knowledge", "references"), { recursive: true });
  await writeFile(join(dir, "knowledge", "references", "schedule.md"), [
    "---", "id: con-7k2m9q4x", "type: reference", "title: Schedule", "lifecycle: draft", "origin: learned", "created: 2026-12-01", "updated: 2026-12-01", "---", "", "A synthetic note.", "",
  ].join("\n"));
  assert.ok((await brainTerms(dir, JSON.parse(await readFile(join(dir, "brain.json"), "utf8")), home)).titles.includes("Schedule"));
  const report = await cli(home, ["problem-report", "--agent", "claude", "--brain", dir]);
  assert.equal(report.code, 0, JSON.stringify(report.json));
  assert.ok(report.json.data.text.split("\n").includes("Schedule: none"), report.json.data.text);
  assert.equal(report.json.data.text.includes("<title>:"), false);
});

test("--check refuses a text with something private, naming only lines and kinds", async (context) => {
  const { dir, home } = await brain(context);
  const file = join(home, "report.txt");
  await writeFile(file, `Setup report\nall good\nwritten by Alex Example\nsee ${join(home, "notes")}\nmail x@example.invalid\n`);
  const refused = await cli(home, ["problem-report", "--check", file, "--brain", dir]);
  assert.equal(refused.code, 5);
  assert.equal(refused.json.error.code, "REPORT_NOT_SAFE");
  assert.deepEqual(refused.json.error.details, [{ line: 3, kind: "name" }, { line: 4, kind: "home-path" }, { line: 4, kind: "path" }, { line: 5, kind: "email" }]);
  const said = JSON.stringify(refused.json);
  for (const value of ["Alex Example", "x@example.invalid", home]) assert.equal(said.includes(value), false, value);

  const clean = join(home, "clean.txt");
  await writeFile(clean, "Setup report\nstep prerequisites: done\n");
  assert.deepEqual((await cli(home, ["problem-report", "--check", clean, "--brain", dir])).json.data, { safe: true });
  const mixed = await cli(home, ["problem-report", "--check", clean, "--agent", "claude", "--brain", dir]);
  assert.equal(mixed.json.error.code, "USAGE");
  const missing = await cli(home, ["problem-report", "--check", join(home, "none.txt"), "--brain", dir]);
  assert.equal(missing.json.error.code, "INPUT_UNREADABLE");
  assert.equal(await readFile(join(dir, "brain.json"), "utf8").then((text) => text.includes("acknowledged")), false);
});

test("the refusing pass fails closed on each kind of private string the brain holds", async (context) => {
  const { dir, home } = await brain(context);
  const file = join(home, "one.txt");
  const cases: Array<[string, string, string]> = [
    ["owner", "written by Alex Example", "name"],
    ["person", "met maria-lopez today", "name"],
    ["organisation", "for ACME", "name"],
    ["project", "the acme website again", "name"],
    ["Area", "under Clients", "name"],
    ["path", "kept at /srv/shared/brain", "path"],
    ["home", `kept at ${join(home, "brain")}`, "home-path"],
    ["Notion id", "row a1000000-0000-4000-8000-000000000004", "id"],
    ["Notion id without dashes", "row a1000000000040008000000000000004", "id"],
    ["Notion id after a title in a link", "see https://www.notion.so/Orchard-plan-0123456789abcdef0123456789abcdef", "id"],
    ["email", "from someone@example.invalid", "email"],
    ["key", ["github", "pat", "A".repeat(50)].join("_"), "key"],
  ];
  for (const [what, line, kind] of cases) {
    await writeFile(file, `Setup report\n${line}\n`);
    const refused = await cli(home, ["problem-report", "--check", file, "--brain", dir]);
    assert.equal(refused.code, 5, `${what}: ${JSON.stringify(refused.json)}`);
    assert.equal(refused.json.error.code, "REPORT_NOT_SAFE", what);
    assert.ok(refused.json.error.details.some((hit: { line: number; kind: string }) => hit.line === 2 && hit.kind === kind), `${what}: ${JSON.stringify(refused.json.error.details)}`);
    assert.equal(JSON.stringify(refused.json).includes(line), false, `${what}: the value is never printed`);
  }
  await writeFile(file, "Setup report\nstep prerequisites: done\n");
  assert.deepEqual((await cli(home, ["problem-report", "--check", file, "--brain", dir])).json.data, { safe: true }, "the same file without them is safe");
});

test("a private name that shares a word with the fixed text is refused and redacted whole", async (context) => {
  const { dir, home } = await brain(context);
  const person = join(dir, "knowledge", "people", "jan-novak.md");
  const project = join(dir, "projects", "acme-website", "project.md");
  const config = JSON.parse(await readFile(join(dir, "brain.json"), "utf8"));
  config.owner.name = "May Archer";
  await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  await writeFile(person, ["---", "id: per-7k2m9q4x", "type: person", "title: Jan Novak", "lifecycle: draft", "origin: learned", "created: 2026-12-01", "updated: 2026-12-01", "---", "", "A synthetic note.", ""].join("\n"));
  await writeFile(project, (await readFile(project, "utf8")).replace(/^title: .*$/m, "title: Brain Orchard"));

  const file = join(home, "shared-word.txt");
  for (const line of ["May Archer", "ticket from may archer about renewal", "Jan Novak", "met jan-novak", "Brain Orchard", "the brain-orchard plan"]) {
    await writeFile(file, `Setup report\n${line}\n`);
    const refused = await cli(home, ["problem-report", "--check", file, "--brain", dir]);
    assert.equal(refused.json.error?.code, "REPORT_NOT_SAFE", line);
    assert.deepEqual(refused.json.error.details, [{ line: 2, kind: "name" }], line);
  }
  await writeFile(file, "Brain: notes 3\n6 May 07:30\n4 Jan 08:00\n");
  assert.deepEqual((await cli(home, ["problem-report", "--check", file, "--brain", dir])).json.data, { safe: true }, "the template's own words stay allowed");

  const fixed = ["May", "Jan", "Brain", "Schedule", "proposals pending"];
  const names = terms({ owner: ["May Archer"], repos: [], titles: ["Jan Novak", "Brain Orchard", "Schedule", "pending"], names: ["Brain Orchard"] });
  assert.equal(redactText("Brain: May Archer · Jan Novak · Brain Orchard · Schedule: 6 May · proposals pending 3", names, fixed), "Brain: <owner> · <title> · <title> · Schedule: 6 May · proposals pending 3");
  assert.deepEqual(scanText("Brain Schedule", terms({ names: ["Brain Schedule"] }), fixed), [{ line: 1, kind: "name" }], "two fixed words side by side are not one phrase");
});

test("a key is refused by the brain's secret-scan rules, and a fingerprint the brain allows is still refused", async (context) => {
  const { dir, home } = await brain(context);
  const file = join(home, "with-key.txt");
  const keys = [["sk", "ant", "api03", "Zx9".repeat(16)].join("-"), ["sk", "live", "4eC39HqLyjWDarjtT1zdp7dc"].join("_"), ["npm", "Wx7yZ9".repeat(6)].join("_")];
  for (const key of keys) {
    const [match] = findSecrets(key);
    assert.ok(match !== undefined);
    for (const path of [file, "with-key.txt"]) {
      const allowed = await cli(home, ["secrets", "allow", secretFingerprint(match.rule, path, match.value), "--reason", "a synthetic key", "--brain", dir]);
      assert.equal(allowed.code, 0, JSON.stringify(allowed.json));
    }
    await writeFile(file, `Setup report\npasted ${key} here\n`);
    const refused = await cli(home, ["problem-report", "--check", file, "--brain", dir]);
    assert.deepEqual([refused.code, refused.json.error.code, refused.json.error.details], [5, "REPORT_NOT_SAFE", [{ line: 2, kind: "key" }]], match.rule);
    assert.equal(JSON.stringify(refused.json).includes(key), false, "the value is never printed");
  }
});
