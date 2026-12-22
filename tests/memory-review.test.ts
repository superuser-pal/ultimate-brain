import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { runCli } from "../src/cli.ts";
import { serializeNewFile } from "../src/lib/frontmatter.ts";
import { setInstalledProductRootForTests } from "../src/lib/skills.ts";
import { brain, fixtureCopy, testPackageRoot } from "./helpers.ts";

const TODAY = "2027-04-20";
const NOW = ["--now", `${TODAY}T10:00:00Z`];
const FILE = join("_runs", "memory-deliveries.json");
const OLD = "2026-12-01";

const M = {
  unused: "mem-rrrr0001",
  overdue: "mem-rrrr0002",
  both: "mem-rrrr0003",
  used: "mem-rrrr0004",
  young: "mem-rrrr0005",
  kept: "mem-rrrr0006",
  project: "mem-rrrr0007",
  later: "mem-rrrr0008",
};

const pathOf = (id: string) => `memories/2026/12/${id}.md`;

async function memory(dir: string, id: string, title: string, extra: Record<string, unknown> = {}): Promise<void> {
  await mkdir(dirname(join(dir, pathOf(id))), { recursive: true });
  await writeFile(join(dir, pathOf(id)), serializeNewFile({
    id, type: "memory", title, summary: title, lifecycle: "reviewed", scope: "general", confidence: "verified", origin: "brain",
    sources: ["agent:brain-query/20261201T090000Z"], created: OLD, updated: OLD, ...extra,
  }, "Learned in a session.\n"));
}

async function reviewWorld(context: TestContext, deliveries: unknown = { version: 1, since: "2026-12-16", memories: { [M.used]: { searches: { count: 2, last: "2027-03-30" } }, [M.overdue]: { loads: { count: 1, last: "2027-04-01" } }, [M.later]: { loads: { count: 1, last: "2027-04-02" } }, [M.project]: { loads: { count: 1, last: "2027-04-03" } } } }): Promise<string> {
  const dir = await fixtureCopy(context);
  await memory(dir, M.unused, "Ask before a database migration");
  await memory(dir, M.overdue, "Send the invoice on Fridays", { review_on: "2027-04-01" });
  await memory(dir, M.both, "Keep notes in English", { review_on: TODAY });
  await memory(dir, M.used, "Prefer short answers");
  await memory(dir, M.young, "The new desk is by the window", { created: "2027-03-01", updated: "2027-03-01" });
  await memory(dir, M.kept, "Reply to mail in the morning", { review_snoozed_until: "2027-05-01" });
  await memory(dir, M.project, "The staging database resets nightly", { scope: "project", projects: ["prj-9x4t1b7e"] });
  await memory(dir, M.later, "Review the plan in May", { review_on: "2027-05-15" });
  if (deliveries !== null) {
    await mkdir(join(dir, "_runs"), { recursive: true });
    await writeFile(join(dir, FILE), typeof deliveries === "string" ? deliveries : JSON.stringify(deliveries));
  }
  return dir;
}

async function run(dir: string, args: readonly string[], now = NOW) {
  const result = await brain([...args, "--brain", dir, "--json", ...now]);
  return { ...result, json: result.json as { ok: boolean; data: any; error?: { code: string; details?: any } } };
}

const review = async (dir: string) => (await run(dir, ["memory", "review"])).json.data;
const reasons = (data: { candidates: Array<{ id: string; reasons: string[] }> }) => Object.fromEntries(data.candidates.map((entry) => [entry.id, entry.reasons]));
const fileOf = (dir: string, id: string) => readFile(join(dir, pathOf(id)), "utf8");

test("unused for 90 days, past its review date, or both: one candidate each, with its reasons; used, too new, kept and a future review date are not", async (context) => {
  const dir = await reviewWorld(context);
  const data = await review(dir);
  assert.deepEqual(reasons(data), { [M.unused]: ["no_delivery"], [M.overdue]: ["review_date"], [M.both]: ["no_delivery", "review_date"] });
  assert.equal(data.count, 3);
  const both = data.candidates.find((entry: { id: string }) => entry.id === M.both);
  assert.deepEqual(Object.keys(both).sort(), ["confidence", "id", "path", "reasons", "review_on", "text", "version"]);
  assert.equal(both.review_on, TODAY);
  assert.match(both.version, /^[0-9a-f]{64}$/);
  const text = JSON.stringify(data);
  for (const telemetry of ["2026-12-16", "2027-03-30", "2027-04-02", "loads", "searches", "since"]) assert.equal(text.includes(telemetry), false, telemetry);
});

test("a delivery history shorter than 90 days, or none, or a broken one names no unused memory and fails nothing; the review date still counts", async (context) => {
  for (const deliveries of [{ version: 1, since: "2027-02-01", memories: {} }, null, "not json", { version: 9, since: "2026-01-01", memories: {} }]) {
    const dir = await reviewWorld(context, deliveries);
    const before = existsSync(join(dir, FILE)) ? await readFile(join(dir, FILE), "utf8") : null;
    const result = await run(dir, ["memory", "review"]);
    assert.equal(result.code, 0, result.stdout);
    assert.deepEqual(reasons(result.json.data), { [M.overdue]: ["review_date"], [M.both]: ["review_date"] }, JSON.stringify(deliveries));
    assert.equal(existsSync(join(dir, FILE)) ? await readFile(join(dir, FILE), "utf8") : null, before, "the review never writes the file");
  }
});

test("a review counts no delivery, so looking doesn't reset what it shows", async (context) => {
  const dir = await reviewWorld(context);
  const before = await readFile(join(dir, FILE), "utf8");
  await review(dir);
  assert.equal(await readFile(join(dir, FILE), "utf8"), before);
});

test("retire: archived with the day, gone from current recall, still read by the explicit historical read, and a retry changes nothing", async (context) => {
  const dir = await reviewWorld(context);
  const { candidates } = await review(dir);
  const version = candidates.find((entry: { id: string }) => entry.id === M.unused).version;
  const retired = await run(dir, ["memory", "retire", M.unused, "--hash", version]);
  assert.deepEqual(retired.json.data, { id: M.unused, result: "retired" });
  const text = await fileOf(dir, M.unused);
  assert.match(text, /^lifecycle: archived$/m);
  assert.match(text, new RegExp(`^retired_on: ${TODAY}$`, "m"));
  assert.doesNotMatch(text, /superseded_by/);

  const search = await run(dir, ["recall", "--search", "database migration"]);
  assert.equal(search.json.data.results.some((entry: { id: string }) => entry.id === M.unused), false);
  const pack = await run(dir, ["recall", "--pack"]);
  assert.equal(pack.json.data.memories.some((entry: { id: string }) => entry.id === M.unused), false);
  const current = await run(dir, ["query", "--read", M.unused]);
  assert.equal(current.json.data.notes[0].status, "withheld");
  const historical = await run(dir, ["query", "--read", M.unused, "--historical"]);
  assert.equal(historical.json.data.notes[0].status, "ok");
  assert.equal(historical.json.data.notes[0].historical, true);
  assert.equal(historical.json.data.notes[0].retired_on, TODAY);
  assert.equal(historical.json.data.notes[0].superseded_by, undefined);

  const again = await run(dir, ["memory", "retire", M.unused, "--hash", version]);
  assert.deepEqual(again.json.data, { id: M.unused, result: "unchanged" });
  assert.equal(await fileOf(dir, M.unused), text);
  assert.equal((await review(dir)).count, 2);
});

test("keep: a 30-day pause that quiets both reasons and leaves the memory eligible; a retry doesn't extend it", async (context) => {
  const dir = await reviewWorld(context);
  const { candidates } = await review(dir);
  const version = candidates.find((entry: { id: string }) => entry.id === M.both).version;
  const kept = await run(dir, ["memory", "keep", M.both, "--hash", version]);
  assert.deepEqual(kept.json.data, { id: M.both, result: "kept", until: "2027-05-20" });
  const text = await fileOf(dir, M.both);
  assert.match(text, /^review_snoozed_until: 2027-05-20$/m);
  assert.match(text, new RegExp(`^updated: ${OLD}$`, "m"));
  assert.match(text, new RegExp(`^review_on: ${TODAY}$`, "m"));
  assert.equal(reasons(await review(dir))[M.both], undefined);
  const search = await run(dir, ["recall", "--search", "notes English"]);
  assert.equal(search.json.data.results.some((entry: { id: string }) => entry.id === M.both), true);

  const later = await run(dir, ["memory", "keep", M.both, "--hash", version], ["--now", "2027-05-01T10:00:00Z"]);
  assert.deepEqual(later.json.data, { id: M.both, result: "unchanged" });
  assert.equal(await fileOf(dir, M.both), text);
  const after = await run(dir, ["memory", "review"], ["--now", "2027-05-20T10:00:00Z"]);
  assert.deepEqual(reasons(after.json.data)[M.both], ["no_delivery", "review_date"]);
});

test("a changed memory asks again; one that is no longer a candidate isn't retired", async (context) => {
  const dir = await reviewWorld(context);
  const { candidates } = await review(dir);
  const version = candidates.find((entry: { id: string }) => entry.id === M.overdue).version;
  await writeFile(join(dir, pathOf(M.overdue)), (await fileOf(dir, M.overdue)).replace("Learned in a session.", "Learned in a later session."));
  const changed = await run(dir, ["memory", "retire", M.overdue, "--hash", version]);
  assert.equal(changed.code, 4);
  assert.equal(changed.json.error!.code, "MEMORY_CHANGED");
  assert.match(changed.json.error!.details.version, /^[0-9a-f]{64}$/);
  assert.match(await fileOf(dir, M.overdue), /^lifecycle: reviewed$/m);

  const used = (await run(dir, ["memory", "review-on", M.used, "--clear", "--hash", "x"])).json;
  assert.equal(used.error!.code, "MEMORY_CHANGED");
  const fresh = (await run(dir, ["memory", "review"])).json.data;
  assert.equal(fresh.candidates.some((entry: { id: string }) => entry.id === M.used), false);
  const usedText = await fileOf(dir, M.used);
  const { createHash } = await import("node:crypto");
  const notCandidate = await run(dir, ["memory", "retire", M.used, "--hash", createHash("sha256").update(usedText).digest("hex")]);
  assert.deepEqual(notCandidate.json.data, { id: M.used, result: "not_a_candidate" });
  assert.equal(await fileOf(dir, M.used), usedText);
});

test("review-on sets and clears your own date, any date, without touching updated", async (context) => {
  const dir = await reviewWorld(context);
  const hash = async (id: string) => (await import("node:crypto")).createHash("sha256").update(await fileOf(dir, id)).digest("hex");
  const set = await run(dir, ["memory", "review-on", M.used, "--date", "2027-04-10", "--hash", await hash(M.used)]);
  assert.deepEqual(set.json.data, { id: M.used, result: "set" });
  assert.deepEqual(reasons(await review(dir))[M.used], ["review_date"]);
  const cleared = await run(dir, ["memory", "review-on", M.used, "--clear", "--hash", await hash(M.used)]);
  assert.deepEqual(cleared.json.data, { id: M.used, result: "cleared" });
  assert.doesNotMatch(await fileOf(dir, M.used), /review_on/);
  assert.match(await fileOf(dir, M.used), new RegExp(`^updated: ${OLD}$`, "m"));
  assert.equal((await run(dir, ["memory", "review-on", M.used, "--hash", "x"])).code, 2);
  assert.equal((await run(dir, ["memory", "review-on", M.used, "--date", "soon", "--hash", "x"])).code, 2);
});

test("a draft, a replaced memory or another note can't be reviewed; a scheduled job only counts", async (context) => {
  const dir = await reviewWorld(context);
  await memory(dir, "mem-rrrr0009", "A draft lesson", { lifecycle: "draft" });
  await memory(dir, "mem-rrrr0010", "An old lesson", { relations: [{ type: "superseded_by", target: M.used }] });
  for (const id of ["mem-rrrr0009", "mem-rrrr0010", "prj-9x4t1b7e"]) assert.equal((await run(dir, ["memory", "retire", id, "--hash", "x"])).json.error?.code, "INPUT_INVALID", id);
  assert.equal((await run(dir, ["memory", "retire", "mem-zzzz9999", "--hash", "x"])).json.error!.code, "UNKNOWN_ID");
  setInstalledProductRootForTests(await testPackageRoot(), false);
  const out: string[] = [];
  const code = await runCli(["memory", "retire", M.unused, "--hash", "x", "--brain", dir, "--json", ...NOW], { io: { stdout: { write: (value) => out.push(String(value)) }, stderr: { write: () => true } }, env: { UB_RUN_JOB: "weekly-review" } });
  assert.equal(code, 5);
  assert.equal(JSON.parse(out.join("")).error.code, "NOT_IN_A_JOB");
  assert.match(await fileOf(dir, M.unused), /^lifecycle: reviewed$/m);
  await rm(join(dir, FILE));
});

test("the review in the brain covers every reach: project, area and stack memories unused for 90 days each come up, with an archived project as context (owner's answer, 2026-12-22)", async (context) => {
  const dir = await reviewWorld(context);
  await memory(dir, "mem-rrrr0011", "Print the poster proofs on matte stock", { scope: "project", projects: ["prj-arch0001"] });
  await memory(dir, "mem-rrrr0012", "Water the seedlings before nine", { scope: "area", areas: ["area-2m7c4h8n"] });
  await memory(dir, "mem-rrrr0013", "Pin the linter to its minor version", { scope: "stack", stacks: ["node"] });
  await mkdir(join(dir, "archive", "projects"), { recursive: true });
  await writeFile(join(dir, "archive", "projects", "prj-arch0001.md"), serializeNewFile({
    id: "prj-arch0001", type: "project", title: "Spring poster run", lifecycle: "archived", area: "area-2m7c4h8n", created: OLD, updated: OLD,
  }, "Finished.\n"));
  const data = await review(dir);
  const found = reasons(data);
  for (const id of ["mem-rrrr0011", "mem-rrrr0012", "mem-rrrr0013"]) assert.deepEqual(found[id], ["no_delivery"], id);
  const byId = new Map(data.candidates.map((entry: { id: string }) => [entry.id, entry]));
  assert.deepEqual((byId.get("mem-rrrr0011") as { archived_projects?: string[] }).archived_projects, ["prj-arch0001"]);
  assert.equal((byId.get("mem-rrrr0012") as { archived_projects?: string[] }).archived_projects, undefined);
  assert.equal(found[M.project], undefined, "a project memory delivered recently is no candidate");

  const stack = byId.get("mem-rrrr0013") as { version: string };
  assert.deepEqual((await run(dir, ["memory", "retire", "mem-rrrr0013", "--hash", stack.version])).json.data, { id: "mem-rrrr0013", result: "retired" });
  assert.match(await fileOf(dir, "mem-rrrr0013"), /^lifecycle: archived$/m);
});

test("a linked repo still sees only its own reach: the review adds nothing to its recall", async (context) => {
  const dir = await reviewWorld(context);
  await memory(dir, "mem-rrrr0011", "Print the poster proofs on matte stock", { scope: "project", projects: ["prj-arch0001"] });
  const { mkdtemp } = await import("node:fs/promises");
  const repo = await mkdtemp(join(dirname(dir), "repo-"));
  await writeFile(join(repo, ".brain"), JSON.stringify({ project: "prj-9x4t1b7e" }));
  const listed = await run(dir, ["recall", "--list", "--repo", repo]);
  assert.equal(listed.json.data.memories.some((entry: { id: string }) => entry.id === "mem-rrrr0011"), false);
});
