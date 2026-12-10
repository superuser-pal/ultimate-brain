import assert from "node:assert/strict";
import { readFile, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { ANSWERS, answersWorld, recordedAnswer } from "./answers-world.ts";
import { area, snapshot, world } from "./assistant-world.ts";
import { brain } from "./helpers.ts";
import { configure, withDatabases } from "./weekly-world.ts";

const BROKEN_PATH = "knowledge/decisions/2026-12-01-salary-is-zebra95k.md";
const BROKEN_NOTE = "---\nid: dec-brkn0001\ntype: decision\ntitle: Salary is ZEBRA95k: from May\nlifecycle: reviewed\n---\nThe zebra95k salary starts in May.\n";

async function bothOutputs(args: readonly string[], home?: string): Promise<{ normal: string; json: string; warnings: unknown[] }> {
  const normal = await brain(args, home);
  const json = await brain([...args, "--json"], home);
  assert.ok(json.json.ok, json.stdout);
  return { normal: normal.stdout + normal.stderr, json: json.stdout + json.stderr, warnings: json.json.warnings };
}

test("each mode of query and recall answers as recorded before the answer module (CC-502)", async (context) => {
  const { dir, repo } = await answersWorld(context);
  const recorded = JSON.parse(await readFile(join(import.meta.dirname, "fixtures/answers/recorded.json"), "utf8"));
  assert.deepEqual(recorded.map((answer: { args: string[] }) => answer.args), ANSWERS);
  for (const answer of recorded) assert.deepEqual(await recordedAnswer(answer.args, dir, repo), answer, answer.args.join(" "));
});

test("an answer shows nothing of a note it can't parse, only how many files it left out (eligibility.md §3)", async (context) => {
  const { dir, repo } = await answersWorld(context);
  await writeFile(join(dir, BROKEN_PATH), BROKEN_NOTE);
  const left = [{ code: "UNPARSEABLE", message: "1 file left out: frontmatter that can't be parsed. Run brain lint to see which." }];
  for (const args of [...ANSWERS, ["reflect", "--candidates"]]) {
    const output = await bothOutputs([...args, ...(args[0] === "reflect" ? [] : ["--repo", repo]), "--brain", dir]);
    assert.doesNotMatch(output.normal, /zebra|salary/i, args.join(" "));
    assert.doesNotMatch(output.json, /zebra|salary/i, args.join(" "));
    assert.deepEqual(output.warnings, args.includes("--list") ? [] : left, args.join(" "));
  }
});

test("weekly plan shows nothing of a note it can't parse either", async (context) => {
  const now = "2026-11-09T08:00:00Z";
  const dir = await world(context, [area("area-2m7c4h8n", "Health")]);
  await configure(dir, withDatabases);
  await writeFile(join(dir, "knowledge/salary-is-zebra95k.md"), BROKEN_NOTE);
  const input = join(dirname(dir), "snapshot.json");
  await writeFile(input, JSON.stringify(snapshot({ as_of: now })));
  const output = await bothOutputs(["weekly", "plan", "--snapshot", input, "--now", now, "--brain", dir], dirname(dir));
  assert.doesNotMatch(output.normal + output.json, /zebra|salary/i);
  assert.deepEqual(output.warnings.map((warning) => (warning as { code: string }).code), ["UNPARSEABLE"]);
});

test("index names the file without its text, and lint keeps the parser's full detail", async (context) => {
  const { dir } = await answersWorld(context);
  await writeFile(join(dir, BROKEN_PATH), BROKEN_NOTE);
  const index = await bothOutputs(["index", "--check", "--brain", dir]);
  assert.deepEqual(index.warnings, [{ code: "UNPARSEABLE", message: `${BROKEN_PATH}: frontmatter that can't be parsed`, path: BROKEN_PATH }]);
  assert.doesNotMatch(index.normal + index.json, /ZEBRA95k|from May/);

  const lint = await brain(["lint", "--brain", dir, "--json"]);
  const issue = lint.json.data.issues.find((found: { path: string }) => found.path === BROKEN_PATH);
  assert.equal(issue.rule, "unparseable");
  assert.match(issue.message, /title: Salary is ZEBRA95k: from May/);
});

test("the files left out are counted by kind, none of them named", async (context) => {
  const { dir, repo } = await answersWorld(context);
  await writeFile(join(dir, BROKEN_PATH), BROKEN_NOTE);
  await writeFile(join(dir, "knowledge/decisions/zebra-plain.md"), "# Zebra\n");
  await writeFile(join(dir, "knowledge/decisions/zebra-no-id.md"), "---\ntitle: Zebra\n---\n");
  const linked = await symlink(join(dir, BROKEN_PATH), join(dir, "knowledge/decisions/zebra-link.md")).then(() => true, () => false);
  const output = await bothOutputs(["query", "--candidates", "zebra", "--repo", repo, "--brain", dir]);
  assert.deepEqual(output.warnings, [
    { code: "UNPARSEABLE", message: "1 file left out: frontmatter that can't be parsed. Run brain lint to see which." },
    { code: "NOT_A_NOTE", message: "2 files left out: no frontmatter, or no id in it. Run brain lint to see which." },
    ...(linked ? [{ code: "SKIPPED_SYMLINK", message: "1 file left out: symbolic links are not followed. Run brain index --check to see which." }] : []),
  ]);
});

test("query doesn't search proposals: --types proposal is USAGE, alone or in a list (eligibility.md §2)", async (context) => {
  const { dir } = await answersWorld(context);
  for (const types of ["proposal", "decision,proposal"]) {
    const run = await brain(["query", "--candidates", "supabase auth", "--types", types, "--brain", dir, "--json"]);
    assert.equal(run.code, 2, run.stdout);
    assert.equal(run.json.error.code, "USAGE");
    assert.equal(run.json.error.message, "--types must contain only: area, goal, project, person, org, meeting, decision, question, concept, reference, source, view, memory");
  }
});
