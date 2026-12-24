import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { Socket } from "node:net";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { Ajv2020 } from "ajv/dist/2020.js";

import { brain, fixtureCopy, type CliRun } from "./helpers.ts";
import { FAKE } from "./secret-fixtures.ts";

const NOW = "2026-12-07T09:20:00Z";
const AREA = "area-2m7c4h8n";
const PROJECT = "prj-9x4t1b7e";
const FOLDER = "1FoLdErIdAbCdEfGhIjKlMnOpQrSt";
const ROOT = "1RoOtFoLdErIdAbCdEfGhIjKlMn";
const SHEET = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
const CHANNEL = "19:a1b2c3d4@thread.tacv2";
const SLACK = "C0123ABCD";
const RULES: Record<string, Record<string, unknown>> = {
  gmail: { take: "Client emails about our projects", tag: "For the brain", tag_name: "For the brain", area: AREA, never: ["anything from my bank"], when: "catch-up" },
  drive: { take: "Project files", tag: ROOT, tag_name: "For the brain", area: AREA, when: "catch-up" },
  slack: { take: "Messages I forward", tag: SLACK, tag_name: "for-the-brain", area: AREA, when: "asked" },
  teams: { take: "What the channel agrees", tag: CHANNEL, tag_name: "Acme / Delivery", area: AREA, when: "catch-up" },
  calendar: { take: "Client meetings", tag: "brain@group.calendar.example", tag_name: "For the brain", area: AREA, when: "catch-up" },
};
const REPO = join(import.meta.dirname, "..");
const sha = (text: string) => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
const fixture = async (name: string) => JSON.parse(await readFile(join(REPO, "tests/fixtures/pull", `${name}.json`), "utf8"));

async function world(context: TestContext) {
  const dir = await fixtureCopy(context);
  const run = (...args: string[]) => brain([...args, "--brain", dir, "--json"].concat(args.includes("--now") ? [] : ["--now", NOW]));
  const given = async (input: unknown, ...args: string[]) => {
    const file = join(dir, "..", "pull-input.json");
    await writeFile(file, typeof input === "string" ? input : JSON.stringify(input));
    return run(...args, "--input", file);
  };
  const ok = async (pending: Promise<CliRun>) => {
    const result = await pending;
    assert.equal(result.json.ok, true, result.stdout);
    return result.json.data;
  };
  const json = async (path: string) => JSON.parse(await readFile(join(dir, path), "utf8"));
  const edit = async (change: (config: any) => void) => {
    const config = await json("brain.json");
    change(config);
    await writeFile(join(dir, "brain.json"), `${JSON.stringify(config, null, 2)}\n`);
  };
  return {
    dir, run, given, ok, json, edit,
    rule: (app: string, change: Record<string, unknown> = {}) => given({ ...RULES[app], ...change }, "pull", "rule", app),
    async connected(app: string, change: Record<string, unknown> = {}) {
      await ok(given({ ...RULES[app], ...change }, "pull", "rule", app));
      await ok(run("switch", "on", app));
    },
    async database(name: string, app: "notion" | "sheets", place: string[] = ["--area", AREA], never?: string[]) {
      const id = app === "notion" ? ["--id", "4d5e6f70-8192-4a3b-9c4d-5e6f708192a3"] : ["--id", SHEET, "--sheet", "Clients"];
      await ok(run("database", "add", name, "--title", "Clients", "--app", app, ...place, "--purpose", "Our clients", "--write", "no", ...id));
      const property = (title: string, key: string) => (app === "notion" ? { name: title, id: key } : { name: title });
      await ok(given({ map: { title: property("Name", "title"), status: property("Stage", "s"), owner: property("Owner", "o"), tag: property("For the brain", "t") }, ...(never === undefined ? {} : { never }) }, "database", "connect", name, "--mode", "source"));
      await ok(run("switch", "on", `database:${name}`));
    },
    plan: (rule: string, input: unknown) => given(input, "pull", "plan", rule),
    record: (rule: string, input: unknown) => given(input, "pull", "record", rule),
    source: (frontmatter: Record<string, unknown>, body: string, title = "An item") => given({ notes: [{ type: "source", title, frontmatter, body }] }, "note", "new"),
    log: async () => (await readFile(join(dir, "log/2026-12.md"), "utf8").catch(() => "")).trimEnd().split("\n"),
  };
}

function refused(run: CliRun, code: string, pointers?: string[]): void {
  assert.equal(run.json.ok, false, run.stdout);
  assert.equal(run.json.error.code, code, run.stdout);
  if (pointers !== undefined) assert.deepEqual(run.json.error.details.map((problem: { pointer: string }) => problem.pointer), pointers);
}

const keys = (plan: any) => plan.batches.flatMap((batch: any) => batch.items.map((item: any) => item.key));
const planned = (plan: any) => plan.batches.flatMap((batch: any) => batch.items);
const mail = (n: number, change: Record<string, unknown> = {}) => ({ id: `thread${String(n).padStart(3, "0")}`, tags: ["For the brain"], changed: `2026-11-01T00:${String(n).padStart(2, "0")}:00Z`, ...change });
const file = (n: number, change: Record<string, unknown> = {}) => ({ id: `file${String(n).padStart(3, "0")}`, tags: [ROOT], changed: `2026-11-01T00:${String(n).padStart(2, "0")}:00Z`, mime: "application/pdf", path: `f${n}.pdf`, ...change });
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

test("every example of _connected/ passes or fails its schema as labelled", async () => {
  const schema = JSON.parse(await readFile(join(REPO, "spec/schemas/connected.schema.json"), "utf8"));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  ajv.addSchema(schema);
  for (const label of ["valid", "invalid"]) {
    const folder = join(REPO, "spec/examples/connected", label);
    for (const name of await readdir(folder)) {
      const check = ajv.getSchema(`${schema.$id}#/$defs/${name.split(/[-.]/)[0]}`)!;
      assert.equal(check(JSON.parse(await readFile(join(folder, name), "utf8"))), label === "valid", `${label}/${name}`);
    }
  }
});

test("pull rule writes the rule, keeps its check until the tag changes, and switches nothing on", async (context) => {
  const w = await world(context);
  const dry = await w.ok(w.given(RULES.gmail, "pull", "rule", "gmail", "--dry-run"));
  assert.deepEqual(dry, { app: "gmail", path: "_connected/gmail.json", action: "created", check: { state: "new" }, dry_run: true });
  assert.equal(existsSync(join(w.dir, "_connected")), false);
  assert.equal((await w.ok(w.rule("gmail"))).action, "created");
  assert.deepEqual(await w.json("_connected/gmail.json"), { app: "gmail", ...RULES.gmail, check: { state: "new" }, updated: NOW });
  assert.equal((await w.json("brain.json")).settings?.switches, undefined);
  assert.match((await w.log()).at(-1)!, /^- 2026-12-07T09:20:00Z pull-rule - "" rule=gmail action=created$/);
  const lines = (await w.log()).length;
  assert.equal((await w.ok(w.given(RULES.gmail, "pull", "rule", "gmail", "--now", "2026-12-08T09:00:00Z"))).action, "unchanged");
  assert.equal((await w.json("_connected/gmail.json")).updated, NOW);
  assert.equal((await w.log()).length, lines);

  const check = { state: "refused", at: NOW, untagged: 2 };
  await writeFile(join(w.dir, "_connected/gmail.json"), JSON.stringify({ ...await w.json("_connected/gmail.json"), check }));
  assert.deepEqual((await w.ok(w.rule("gmail", { never: ["the HR folder"] }))).check, check);
  const retagged = await w.ok(w.rule("gmail", { tag: "Brain", tag_name: "Brain" }));
  assert.deepEqual([retagged.action, retagged.check], ["changed", { state: "new" }]);
  assert.equal((await w.run("lint")).json.data.issues.filter((issue: any) => issue.rule === "connected-record").length, 0);
});

test("pull rule refuses a rule that doesn't fit, an unknown Area and an unknown app, and writes nothing", async (context) => {
  const w = await world(context);
  refused(await w.rule("gmail", { take: "" }), "INPUT_INVALID");
  refused(await w.rule("gmail", { check: { state: "passed", at: NOW } }), "INPUT_INVALID", ["/check"]);
  refused(await w.rule("gmail", { when: undefined }), "INPUT_INVALID", ["/when"]);
  refused(await w.rule("gmail", { areas: [{ folder: FOLDER, area: AREA }] }), "INPUT_INVALID", ["/areas"]);
  for (const tag of ["for-the-brain", "#for-the-brain", "saved"]) refused(await w.rule("slack", { tag }), "INPUT_INVALID", ["/tag"]);
  refused(await w.rule("teams", { tag: "Acme / Delivery" }), "INPUT_INVALID", ["/tag"]);
  refused(await w.rule("calendar", { areas: [{ folder: FOLDER, area: AREA }] }), "INPUT_INVALID", ["/areas"]);
  refused(await w.rule("drive", { areas: [{ folder: FOLDER, area: AREA }, { folder: FOLDER, area: AREA }] }), "INPUT_INVALID", ["/areas/1/folder"]);
  refused(await w.rule("gmail", { area: "area-0000aaaa" }), "UNKNOWN_ID", ["/area"]);
  refused(await w.rule("drive", { areas: [{ folder: FOLDER, area: "area-0000aaaa" }] }), "UNKNOWN_ID", ["/areas/0/area"]);
  refused(await w.given(RULES.gmail, "pull", "rule", "outlook"), "USAGE");
  refused(await w.run("pull", "rule", "gmail"), "USAGE");
  refused(await w.given(RULES.gmail, "pull", "rule", "gmail", "--remove"), "USAGE");
  refused(await w.run("pull", "rule", "gmail", "--remove"), "RULE_NOT_FOUND");
  assert.equal(existsSync(join(w.dir, "_connected")), false);
});

test("pull rule --remove deletes the rule and its entries in both lists, and leaves the switch and the other rules", async (context) => {
  const w = await world(context);
  await w.connected("drive");
  await w.connected("gmail");
  const digest = sha("x");
  await writeFile(join(w.dir, "_connected/passed.json"), JSON.stringify({ files: [{ rule: "drive", key: "app:drive/file001", path: "f1.pdf", digest, reason: "empty", at: NOW }], skipped: [{ rule: "drive", digest, why: "same" }, { rule: "gmail", digest, why: "never" }] }));
  assert.deepEqual(await w.ok(w.run("pull", "rule", "drive", "--remove")), { app: "drive", path: "_connected/drive.json", action: "removed", check: null, dry_run: false });
  assert.deepEqual(await readdir(join(w.dir, "_connected")), ["gmail.json", "passed.json"]);
  assert.deepEqual(await w.json("_connected/passed.json"), { files: [], skipped: [{ rule: "gmail", digest, why: "never" }] });
  assert.equal((await w.json("brain.json")).settings.switches.drive, "on");
  assert.match((await w.log()).at(-1)!, /pull-rule - "" rule=drive action=removed$/);
});

test("pull plan and record refuse, in order: an unknown rule, a switch off, no rule, a database not in source mode, a refused rule", async (context) => {
  const w = await world(context);
  for (const word of ["plan", "record"]) {
    for (const name of ["outlook", "database:", "database:No", "claude-desktop"]) refused(await w.given({ items: [] }, "pull", word, name), "USAGE");
    refused(await w.given("not read", "pull", word, "gmail"), "SWITCH_OFF");
  }
  await w.ok(w.run("switch", "on", "gmail"));
  await w.ok(w.run("switch", "on", "database:clients"));
  for (const word of ["plan", "record"]) {
    refused(await w.given({ items: [] }, "pull", word, "gmail"), "RULE_NOT_FOUND");
    const missing = await w.given({ items: [] }, "pull", word, "database:clients");
    refused(missing, "DATABASE_NOT_FOUND");
    assert.deepEqual(missing.json.error.details, { name: "clients", state: null });
  }
  await w.database("clients", "notion");
  await w.ok(w.run("database", "known", "clients"));
  assert.deepEqual((await w.plan("database:clients", { items: [] })).json.error.details, { name: "clients", state: "known" });
  await w.ok(w.rule("gmail"));
  await writeFile(join(w.dir, "_connected/gmail.json"), JSON.stringify({ ...await w.json("_connected/gmail.json"), check: { state: "refused", at: NOW, untagged: 1 } }));
  const run = await w.plan("gmail", "not read");
  refused(run, "RULE_REFUSED");
  assert.deepEqual(run.json.error.details, { rule: "gmail", at: NOW, untagged: 1 });
});

test("pull plan names each wrong field of an item by its pointer and quotes none of it", async (context) => {
  const w = await world(context);
  for (const app of ["gmail", "drive", "slack"]) await w.connected(app);
  await w.database("clients", "notion");
  await w.database("sheet", "sheets");
  const row = { id: "5e6f7081-92a3-4b4c-8d5e-6f708192a3b4", tags: ["checked"], values: { title: "Acme" } };
  const cases: Array<[string, Record<string, unknown>, string[]]> = [
    ["gmail", mail(1, { id: "a/b" }), ["/items/0/id"]],
    ["gmail", mail(1, { tags: "For the brain" }), ["/items/0/tags"]],
    ["gmail", mail(1, { changed: "yesterday" }), ["/items/0/changed"]],
    ["gmail", mail(1, { changed: undefined }), ["/items/0/changed"]],
    ["gmail", mail(1, { never: false }), ["/items/0/never"]],
    ["gmail", mail(1, { subject: "Secret subject" }), ["/items/0/subject"]],
    ["gmail", mail(1, { mime: "text/plain", path: "a", row: 2, values: {} }), ["/items/0/row", "/items/0/mime", "/items/0/path", "/items/0/values"]],
    ["drive", file(1, { mime: undefined, path: "../x" }), ["/items/0/mime", "/items/0/path"]],
    ["drive", file(1, { mime: "application/vnd.google-apps.folder" }), ["/items/0/mime"]],
    ["slack", { id: "C1", tags: [SLACK], changed: NOW }, ["/items/0/id"]],
    ["database:clients", { ...row, changed: NOW }, ["/items/0/changed"]],
    ["database:clients", { ...row, tags: ["yes"] }, ["/items/0/tags"]],
    ["database:clients", { ...row, values: undefined }, ["/items/0/values"]],
    ["database:clients", { ...row, values: { status: "Won" } }, ["/items/0/values/title"]],
    ["database:clients", { ...row, values: { title: "Secret\nsubject", due: "2026-12-01", tag: "x" } }, ["/items/0/values/title", "/items/0/values/due", "/items/0/values/tag"]],
    ["database:sheet", row, ["/items/0/id", "/items/0/row"]],
  ];
  for (const [rule, item, pointers] of cases) {
    const run = await w.plan(rule, { items: [item] });
    refused(run, "INPUT_INVALID", pointers);
    assert.doesNotMatch(run.stdout, /Secret/);
  }
  refused(await w.plan("gmail", {}), "INPUT_INVALID", ["/items"]);
  const broken = await w.plan("gmail", '{"items": [Secret subject');
  refused(broken, "INPUT_UNREADABLE");
  assert.doesNotMatch(broken.stdout, /Secret/);
});

test("Gmail: a labelled thread is planned, taken in, and a second pull adds nothing; a later message makes a version", async (context) => {
  const w = await world(context);
  await w.connected("gmail");
  const listing = await fixture("gmail");
  const before = await readFile(join(w.dir, "_connected/gmail.json"), "utf8");
  const plan = await w.ok(w.plan("gmail", listing));
  const key = "app:gmail/18c2f0a1b2c3d4e6";
  assert.deepEqual(keys(plan), [key, "app:gmail/18c2f0a1b2c3d4e5"]);
  assert.deepEqual(planned(plan)[0], {
    key, id: "18c2f0a1b2c3d4e6", changed: "2026-12-05T08:00:00Z", digest: sha(`${key}\n2026-12-05T08:00:00Z`),
    never_digest: sha(`${key}\n2026-12-05T08:00:00Z\nanything from my bank`), replaces: null,
  });
  assert.deepEqual([plan.listed, plan.taken, plan.left, plan.batches[0].area], [2, 2, 0, AREA]);
  assert.equal(await readFile(join(w.dir, "_connected/gmail.json"), "utf8"), before, "the plan writes nothing");

  for (const item of planned(plan)) await w.ok(w.source({ source_key: item.key, kind: "email", pulled_by: "gmail" }, `Thread ${item.id}\n`));
  const recorded = await w.ok(w.record("gmail", { plan, taken: keys(plan) }));
  assert.deepEqual(recorded, { rule: "gmail", check: { state: "passed", at: NOW }, passed_added: 0, skipped_added: 0, log: "log/2026-12.md" });
  assert.deepEqual((await w.json("_connected/gmail.json")).check, { state: "passed", at: NOW });
  assert.equal((await w.json("_connected/gmail.json")).updated, NOW);
  assert.equal(existsSync(join(w.dir, "_connected/passed.json")), false, "nothing passed over, no pass list");
  assert.match((await w.log()).at(-1)!, /pull - "" rule=gmail listed=2 taken=2 duplicate=0 passed=0 left_out=0 repeated=0 left=0 failed=0 refused=no$/);

  const second = await w.ok(w.plan("gmail", listing));
  assert.deepEqual([second.duplicate, second.taken], [2, 0]);
  listing.items[0].changed = "2026-12-08T10:00:00Z";
  const changed = await w.ok(w.plan("gmail", listing));
  assert.deepEqual([changed.duplicate, keys(changed)], [1, ["app:gmail/18c2f0a1b2c3d4e5"]]);
  const first = planned(changed)[0].replaces;
  assert.match(first, /^src-/);
  const version = await w.ok(w.source({ source_key: "app:gmail/18c2f0a1b2c3d4e5", kind: "email", pulled_by: "gmail", replaces: first, captured: "2026-12-08T11:00:00Z" }, "Thread with a new message\n"));
  listing.items[0].changed = "2026-12-09T10:00:00Z";
  assert.equal(planned(await w.ok(w.plan("gmail", listing)))[0].replaces, version.created[0].id, "the end of the replaces chain");
});

test("an untagged item refuses the plan on a first and on a later pull; the refusal is recorded and nothing is kept", async (context) => {
  const w = await world(context);
  await w.connected("slack");
  const good = await w.ok(w.plan("slack", await fixture("slack")));
  await w.ok(w.record("slack", { plan: good }));
  assert.equal((await w.json("_connected/slack.json")).check.state, "passed");
  const plan = await w.ok(w.plan("slack", await fixture("slack-untagged")));
  assert.deepEqual(plan, { rule: "slack", refused: true, untagged: 1, listed: 2, forgotten: 0, left_out: 0, duplicate: 0, passed: 0, repeated: [], unread: {}, stale: [], batches: [], taken: 0, left: 0 });
  refused(await w.record("slack", { plan, taken: ["app:slack/C0123ABCD/1733500000.000100"] }), "INPUT_INVALID", ["/taken/0"]);
  assert.deepEqual((await w.ok(w.record("slack", { plan }))).check, { state: "refused", at: NOW, untagged: 1 });
  assert.match((await w.log()).at(-1)!, /pull - "" rule=slack listed=2 untagged=1 refused=yes$/);
  refused(await w.plan("slack", await fixture("slack")), "RULE_REFUSED");
  refused(await w.record("slack", { plan: good }), "RULE_REFUSED");
  await w.ok(w.record("slack", { plan }));
  refused(await w.plan("slack", { items: [] }), "RULE_REFUSED");
});

test("an item marked never is checked for its tag, then left out before the budget", async (context) => {
  const w = await world(context);
  await w.connected("slack");
  const plan = await w.ok(w.plan("slack", await fixture("slack")));
  assert.deepEqual([plan.left_out, keys(plan)], [1, ["app:slack/C0123ABCD/1733500000.000100"]]);
  const listing = await fixture("slack");
  listing.items[1].tags = [];
  assert.equal((await w.ok(w.plan("slack", listing))).refused, true);

  await w.connected("gmail");
  const folder = await w.ok(w.plan("gmail", { items: [...range(1, 25).map((n) => mail(n, { never: true })), ...range(26, 35).map((n) => mail(n))] }));
  assert.deepEqual([folder.left_out, folder.taken, folder.left], [25, 10, 0]);
});

test("items a never line drops by their text are remembered until the item or the never lines change", async (context) => {
  const w = await world(context);
  await w.connected("gmail");
  const items = range(1, 35).map((n) => mail(n));
  const first = await w.ok(w.plan("gmail", { items }));
  assert.deepEqual([first.taken, first.left], [20, 15]);
  assert.equal((await w.ok(w.record("gmail", { plan: first, never: keys(first) }))).skipped_added, 20);
  const second = await w.ok(w.plan("gmail", { items }));
  assert.deepEqual([second.left_out, second.taken, second.left, second.stale], [20, 15, 0, []]);
  assert.equal((await w.ok(w.plan("gmail", { items: [mail(1, { changed: "2026-12-06T00:00:00Z" })] }))).taken, 1, "a changed item is judged again");

  await w.ok(w.rule("gmail", { never: ["the HR folder"] }));
  const judged = await w.ok(w.plan("gmail", { items }));
  assert.deepEqual([judged.left_out, judged.taken, judged.stale.length], [0, 20, 20]);
  await w.ok(w.record("gmail", { plan: judged }));
  assert.deepEqual(await w.json("_connected/passed.json"), { files: [], skipped: [] });
});

test("Slack: a message already in is never a version, edited or not", async (context) => {
  const w = await world(context);
  await w.connected("slack");
  const key = "app:slack/C0123ABCD/1733500000.000100";
  await w.ok(w.source({ source_key: key, kind: "chat", pulled_by: "slack" }, "Ship on Friday\n"));
  const listing = await fixture("slack");
  listing.items[0].changed = "2026-12-30T00:00:00Z";
  const plan = await w.ok(w.plan("slack", listing));
  assert.deepEqual([plan.duplicate, plan.taken], [1, 0]);
});

for (const app of ["drive", "slack", "teams", "calendar"]) {
  test(`${app}: an item of another place than the one named refuses the rule on a first and on a later pull, and nothing is kept`, async (context) => {
    for (const first of [true, false]) {
      const w = await world(context);
      await w.connected(app);
      if (!first) await w.ok(w.record(app, { plan: await w.ok(w.plan(app, await fixture(app))) }));
      const plan = await w.ok(w.plan(app, await fixture(`${app}-untagged`)));
      assert.deepEqual([plan.refused, plan.untagged, plan.batches], [true, 1, []]);
      await w.ok(w.record(app, { plan }));
      assert.deepEqual((await w.json(`_connected/${app}.json`)).check, { state: "refused", at: NOW, untagged: 1 });
      refused(await w.plan(app, await fixture(app)), "RULE_REFUSED");
    }
  });
}

test("Teams: a message whose id names another channel is refused whatever its tags say, and one already in is never a version", async (context) => {
  const w = await world(context);
  await w.connected("teams");
  const listing = await fixture("teams");
  const plan = await w.ok(w.plan("teams", listing));
  assert.deepEqual(keys(plan), listing.items.map((item: any) => `app:teams/${item.id}`));
  await w.ok(w.source({ source_key: keys(plan)[0], kind: "chat", pulled_by: "teams" }, "Ship on Friday\n"));
  listing.items[0].changed = "2026-12-30T00:00:00Z";
  const again = await w.ok(w.plan("teams", listing));
  assert.deepEqual([again.duplicate, keys(again)], [1, [keys(plan)[1]]]);
  const { items: [inside, outside] } = await fixture("teams-untagged");
  const claimed = await w.ok(w.plan("teams", { items: [inside, { ...outside, tags: [CHANNEL] }] }));
  assert.deepEqual([claimed.refused, claimed.untagged], [true, 1]);
});

test("Slack: a message whose id names another channel is refused whatever its tags say", async (context) => {
  const w = await world(context);
  await w.connected("slack");
  const { items: [inside, outside] } = await fixture("slack-untagged");
  const claimed = await w.ok(w.plan("slack", { items: [inside, { ...outside, tags: [SLACK] }] }));
  assert.deepEqual([claimed.refused, claimed.untagged], [true, 1]);
});

test("a Slack rule written before 0.21.0 takes nothing, hides no other app, and a channel replaces it", async (context) => {
  const w = await world(context);
  await w.connected("slack");
  await w.connected("gmail");
  const path = join(w.dir, "_connected/slack.json");
  const old = { ...await w.json("_connected/slack.json"), tag: "saved", tag_name: "saved items", check: { state: "passed", at: NOW } };
  await writeFile(path, JSON.stringify(old));
  assert.equal((await w.run("lint")).json.data.issues.filter((issue: any) => issue.rule === "connected-record").length, 0);
  assert.equal((await w.ok(w.plan("gmail", await fixture("gmail")))).taken, 2);
  for (const tags of [["saved"], [SLACK]]) {
    const plan = await w.ok(w.plan("slack", { items: [{ id: `${SLACK}/1733500000.000100`, tags, changed: NOW }] }));
    assert.deepEqual([plan.refused, plan.taken], [true, 0]);
  }
  assert.deepEqual((await w.ok(w.rule("slack"))).check, { state: "new" });
  assert.equal((await w.ok(w.plan("slack", await fixture("slack")))).taken, 1);
});

test("a forwarded copy recorded as same writes no source and is not planned again", async (context) => {
  const w = await world(context);
  await w.connected("slack");
  const listing = await fixture("slack");
  const plan = await w.ok(w.plan("slack", listing));
  await w.ok(w.record("slack", { plan, same: keys(plan) }));
  const again = await w.ok(w.plan("slack", listing));
  assert.deepEqual([again.duplicate, again.taken], [1, 0]);
});

test("Google Calendar: an event comes in once, a changed one as a version, and one only answered adds nothing", async (context) => {
  const w = await world(context);
  await w.connected("calendar");
  const listing = await fixture("calendar");
  const plan = await w.ok(w.plan("calendar", listing));
  const [key, other] = keys(plan) as [string, string];
  const event = (more: Record<string, unknown>, body: string) => w.source({ source_key: key, kind: "note", pulled_by: "calendar", ...more }, body);
  const first = (await w.ok(event({}, "Delivery review\n20 January 2027\n"))).created[0].id;
  await w.ok(w.source({ source_key: other, kind: "note", pulled_by: "calendar" }, "Delivery review\n27 January 2027\n"));
  assert.equal((await w.ok(w.plan("calendar", listing))).duplicate, 2);
  listing.items.find((item: any) => key.endsWith(item.id)).changed = "2026-12-08T10:00:00Z";
  const changed = await w.ok(w.plan("calendar", listing));
  assert.deepEqual(planned(changed).map((item: any) => [item.key, item.replaces]), [[key, first]]);
  const answered = await w.ok(event({ replaces: first }, "Delivery review\n20 January 2027\n"));
  assert.deepEqual(answered.skipped.map((entry: any) => [entry.reason, entry.existing]), [["DUPLICATE_SOURCE", first]]);
  await w.ok(w.record("calendar", { plan: changed, same: [key] }));
  assert.deepEqual([(await w.ok(w.plan("calendar", listing))).duplicate], [2]);
  assert.equal((await w.ok(event({ replaces: first }, "Delivery review\n27 January 2027\n"))).created.length, 1, "its new text is the other event's, and it is still its own version");
});

for (const app of ["gmail", "drive", "slack", "teams", "calendar"]) {
  test(`${app}: a batch stopped halfway with one bad item is replayed with every item accounted for, none twice and none held back`, async (context) => {
    const w = await world(context);
    await w.connected(app);
    await w.edit((config) => { config.budgets = { ...config.budgets, pull_max_items: 3 }; });
    const kind = { gmail: "email", drive: "document", slack: "chat", teams: "chat", calendar: "note" }[app]!;
    const id = (n: number) => ({ teams: `${CHANNEL}/${n}`, slack: `${SLACK}/${n}.000100` })[app] ?? `item${n}`;
    const given = app === "drive" ? { file_name: "quote.md", converter: "verbatim" } : {};
    const items = range(1, 6).map((n) => ({ id: id(n), tags: [RULES[app]!.tag], changed: `2026-11-01T00:0${n}:00Z`, ...(app === "drive" ? { mime: "text/plain", path: `f${n}.txt` } : {}) }));
    const take = (key: string, body = `Text of ${key}\n`) => w.source({ source_key: key, kind, pulled_by: app, ...given }, body);
    const key = (n: number) => `app:${app}/${id(n)}`;

    const first = await w.ok(w.plan(app, { items }));
    assert.deepEqual([keys(first), first.left], [[key(1), key(2), key(3)], 3]);
    await w.ok(take(key(1)));
    const batch = await w.given({ notes: [{ type: "source", title: "Bad", frontmatter: { source_key: key(2), kind: "minutes", pulled_by: app }, body: "Bad\n" }, { type: "source", title: "Good", frontmatter: { source_key: key(3), kind, pulled_by: app }, body: "Good\n" }] }, "note", "new");
    refused(batch, "INPUT_INVALID");

    const second = await w.ok(w.plan(app, { items }));
    assert.deepEqual([second.duplicate, keys(second), second.left], [1, [key(2), key(3), key(4)], 2], "stopped before its record: what was written is dropped, the rest is planned again");
    for (const n of [3, 4]) await w.ok(take(key(n)));
    await w.ok(w.record(app, { plan: second, taken: [key(3), key(4)], failed: [key(2)] }));

    const third = await w.ok(w.plan(app, { items }));
    assert.deepEqual([third.duplicate, keys(third), third.left], [3, [key(5), key(6), key(2)], 0], "the bad one goes last");
    for (const n of [5, 6]) await w.ok(take(key(n)));
    await w.ok(w.record(app, { plan: third, taken: [key(5), key(6)], failed: [key(2)] }));
    const last = await w.ok(w.plan(app, { items }));
    assert.deepEqual([last.listed, last.duplicate, keys(last), last.left], [6, 5, [key(2)], 0]);
    const again = await w.ok(take(key(1)));
    assert.deepEqual([again.created.length, again.skipped[0].reason], [0, "DUPLICATE_SOURCE"]);
  });
}

test("Drive: kinds not read are counted, a file takes its nearest folder's Area, and one passed over stays out until it changes", async (context) => {
  const w = await world(context);
  const other = (await w.json("brain.json"), (await readdir(join(w.dir, "areas"))).filter((name) => name.endsWith(".md") && name !== "clients.md"));
  const areas = await Promise.all(other.map(async (name) => /^id: (\S+)$/m.exec(await readFile(join(w.dir, "areas", name), "utf8"))![1]!));
  const second = areas[0] ?? AREA;
  await w.connected("drive", { areas: [{ folder: FOLDER, area: second }] });
  const listing = await fixture("drive");
  const plan = await w.ok(w.plan("drive", listing));
  assert.deepEqual([plan.unread, plan.taken, plan.listed], [{ image: 1 }, 2, 3]);
  assert.deepEqual(plan.batches.map((batch: any) => [batch.area, batch.items.map((item: any) => item.path)]), second === AREA ? [[AREA, ["Price list", "Invoices/2026-11.pdf"]]] : [[AREA, ["Price list"]], [second, ["Invoices/2026-11.pdf"]]]);
  const [price, invoice] = keys(plan);
  const recorded = await w.ok(w.record("drive", { plan, passed: [{ key: invoice, reason: "transient" }, { key: price, reason: "duplicate" }] }));
  assert.equal(recorded.passed_added, 2);
  const passList = await w.json("_connected/passed.json");
  assert.deepEqual(passList.files[0], { rule: "drive", key: invoice, path: "Invoices/2026-11.pdf", digest: sha(`${invoice}\n2026-11-30T09:00:00.000Z`), reason: "transient", at: NOW });
  assert.deepEqual(passList.files.map((entry: any) => Object.keys(entry).join()), Array(2).fill("rule,key,path,digest,reason,at"), "the pass list holds no content");
  assert.match((await w.log()).at(-1)!, /rule=drive listed=3 taken=0 duplicate=0 passed=2 left_out=0 repeated=0 unread=image:1 left=0 failed=0 refused=no$/);

  listing.items[0].path = "Moved/2026-11.pdf";
  assert.deepEqual([(await w.ok(w.plan("drive", listing))).passed, (await w.ok(w.plan("drive", listing))).taken], [2, 0], "a moved file keeps its entry");
  listing.items[0].changed = "2026-12-01T09:00:00.000Z";
  const changed = await w.ok(w.plan("drive", listing));
  assert.deepEqual([changed.passed, keys(changed)], [1, [invoice]]);
  await w.ok(w.record("drive", { plan: changed, passed: [{ key: invoice, reason: "empty" }] }));
  const again = (await w.json("_connected/passed.json")).files;
  assert.deepEqual([again.length, again[0].reason, again[0].path], [2, "empty", "Moved/2026-11.pdf"]);
});

test("Drive: two files of one name in one folder are two files, and every MIME type has its kind", async (context) => {
  const w = await world(context);
  await w.connected("drive");
  const twins = { items: [file(1, { path: "invoice.pdf" }), file(2, { path: "invoice.pdf" })] };
  const plan = await w.ok(w.plan("drive", twins));
  await w.ok(w.record("drive", { plan, passed: keys(plan).map((key: string) => ({ key, reason: "transient" })) }));
  assert.deepEqual([(await w.json("_connected/passed.json")).files.length, (await w.ok(w.plan("drive", twins))).passed], [2, 2]);

  const kinds: Record<string, string[]> = {
    read: ["text/plain", "text/markdown; charset=utf-8", "application/pdf", "application/json", "application/rtf", "application/epub+zip", "application/msword", "application/vnd.ms-excel", "application/vnd.ms-powerpoint", "application/vnd.google-apps.document", "application/vnd.google-apps.spreadsheet", "application/vnd.google-apps.presentation", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
    image: ["image/png", "image/svg+xml"], video: ["video/mp4"], audio: ["audio/mpeg"],
    archive: ["application/zip", "application/x-tar", "application/gzip", "application/x-7z-compressed", "application/vnd.rar"],
    other: ["application/octet-stream", "application/vnd.google-apps.form"],
  };
  const mimes = Object.values(kinds).flat();
  const all = await w.ok(w.plan("drive", { items: mimes.map((mime, index) => file(index + 10, { mime })) }));
  assert.deepEqual([all.taken, all.unread], [kinds.read!.length, { image: 2, video: 1, audio: 1, archive: 5, other: 2 }]);
});

test("the budget: groups by Area, oldest first, a batch cut when it is spent, and none started with less than a quarter left", async (context) => {
  const w = await world(context);
  const area = join(w.dir, "areas/finance-test.md");
  const text = await readFile(join(w.dir, "areas/clients.md"), "utf8");
  await writeFile(area, text.replaceAll(AREA, "area-7f7f7f7f").replace(/^notion.*\n(?: .*\n)*/gm, ""));
  await w.connected("drive", { areas: [{ folder: FOLDER, area: "area-7f7f7f7f" }] });
  const inFolder = { tags: [FOLDER, ROOT] };
  const shape = (plan: any) => [plan.batches.map((batch: any) => [batch.area, batch.items.length]), plan.taken, plan.left];
  const older = range(1, 16).map((n) => file(n));
  const newer = range(20, 29).map((n) => file(n, inFolder));
  assert.deepEqual(shape(await w.ok(w.plan("drive", { items: [...newer, ...older] }))), [[[AREA, 16]], 16, 10], "4 of 20 left is under a quarter");
  assert.deepEqual(shape(await w.ok(w.plan("drive", { items: [...newer, ...older.slice(1)] }))), [[[AREA, 15], ["area-7f7f7f7f", 5]], 20, 5], "5 of 20 left starts a batch");
  const cut = await w.ok(w.plan("drive", { items: range(1, 40).map((n) => file(41 - n)) }));
  assert.deepEqual([cut.taken, cut.left, keys(cut)[0], keys(cut).at(-1)], [20, 20, "app:drive/file001", "app:drive/file020"]);
  await w.edit((config) => { config.budgets = { ...config.budgets, pull_max_items: 3 }; });
  assert.deepEqual([(await w.ok(w.plan("drive", { items: older }))).taken], [3]);
});

test("an item that failed goes after all the others, and its entry goes once it is settled", async (context) => {
  const w = await world(context);
  await w.connected("gmail");
  await w.edit((config) => { config.budgets = { ...config.budgets, pull_max_items: 2 }; });
  const items = range(1, 4).map((n) => mail(n));
  const first = await w.ok(w.plan("gmail", { items }));
  assert.equal((await w.ok(w.record("gmail", { plan: first, failed: keys(first) }))).skipped_added, 2);
  const second = await w.ok(w.plan("gmail", { items }));
  assert.deepEqual(keys(second), ["app:gmail/thread003", "app:gmail/thread004"]);
  await w.ok(w.record("gmail", { plan: second, same: keys(second) }));
  const third = await w.ok(w.plan("gmail", { items }));
  assert.deepEqual([third.duplicate, keys(third)], [2, ["app:gmail/thread001", "app:gmail/thread002"]]);
  const [one, two] = keys(third);
  assert.equal((await w.ok(w.record("gmail", { plan: third, same: [one], failed: [two] }))).skipped_added, 1, "one failed again is there already");
  const { skipped } = await w.json("_connected/passed.json");
  assert.deepEqual(skipped.map((entry: any) => entry.why).sort(), ["failed", "same", "same", "same"]);
  assert.deepEqual(skipped.map((entry: any) => Object.keys(entry).join()), Array(4).fill("rule,digest,why"));
  assert.deepEqual(skipped.map((entry: any) => entry.digest), skipped.map((entry: any) => entry.digest).sort());

  const gone = await w.ok(w.plan("gmail", { items: items.slice(0, 1) }));
  assert.equal(gone.stale.length, 3);
  await w.ok(w.record("gmail", { plan: gone }));
  assert.equal((await w.json("_connected/passed.json")).skipped.length, 1);
});

test("two pulled messages with one text are two sources, also when only a key taken out told them apart, and an edit follows its own", async (context) => {
  const w = await world(context);
  await w.connected("gmail");
  await w.connected("slack");
  const write = async (key: string, body: string, replaces?: string) => w.ok(w.source({ source_key: key, kind: key.startsWith("app:slack/") ? "chat" : "email", pulled_by: key.startsWith("app:slack/") ? "slack" : "gmail", ...(replaces === undefined ? {} : { replaces }) }, body));
  const token = FAKE["github-token"]!;
  const other = `${token.slice(0, -4)}Zz99`;
  const header = (from: string) => `From: ${from}@example.com\nDate: 2026-12-06 09:00\n\nApproved, go ahead.\n`;
  const pairs: Array<[string, string, string]> = [["thread001", "thread002", "Approved, go ahead.\n"], ["thread003", "thread004", header("dana")]];
  for (const [first, second, body] of pairs) for (const id of [first, second]) assert.equal((await write(`app:gmail/${id}`, body)).created.length, 1, id);
  const redacted = [await write("app:gmail/thread005", `The token is ${token}\n`), await write("app:gmail/thread006", `The token is ${other}\n`)];
  const bodies = await Promise.all(redacted.map(async (result) => (await readFile(join(w.dir, result.created[0].path), "utf8")).split("---\n").at(-1)));
  assert.equal(bodies[0], "The token is [key removed: github-token]\n");
  assert.equal(bodies[1], bodies[0]);
  const slack = await w.ok(w.given({ notes: ["1733500000.000100", "1733500100.000200"].map((ts) => ({ type: "source", title: "ok", frontmatter: { source_key: `app:slack/C0123ABCD/${ts}`, kind: "chat", pulled_by: "slack" }, body: "ok\n" })) }, "note", "new"));
  assert.deepEqual([slack.created.length, slack.skipped], [2, []]);

  const again = await write("app:gmail/thread002", "Approved, go ahead.\n");
  assert.deepEqual([again.created, again.skipped[0].reason], [[], "DUPLICATE_SOURCE"]);
  const edited = planned(await w.ok(w.plan("gmail", { items: [mail(1), mail(2, { changed: "2026-12-08T10:00:00Z" })] })));
  assert.deepEqual(edited.map((item: any) => [item.key, item.replaces]), [["app:gmail/thread002", again.skipped[0].existing]]);
  const changed = (await write("app:gmail/thread002", "Approved until March.\n", edited[0].replaces)).created[0].id;
  assert.equal((await write("app:gmail/thread002", "Approved until March.\n", changed)).skipped[0].existing, changed, "a version with the text it replaces adds nothing");
  assert.equal((await write("app:gmail/thread002", "Approved, go ahead.\n", changed)).created.length, 1, "a text that goes back is a version");
});

test("a marked row that goes back to an earlier value is a version, and two rows with one text are two sources", async (context) => {
  const w = await world(context);
  await w.database("clients", "notion");
  const ids = ["5e6f7081-92a3-4b4c-8d5e-6f708192a3b4", "5e6f7081-92a3-4b4c-8d5e-6f708192a3b5"];
  const take = async (id: string, status: string) => {
    const [item] = planned(await w.ok(w.plan("database:clients", { items: [{ id, tags: ["checked"], values: { title: "Acme", status } }] })));
    if (item === undefined) return undefined;
    const result = await w.ok(w.source({ source_key: item.key, kind: "row", pulled_by: "database:clients", ...(item.replaces === null ? {} : { replaces: item.replaces }) }, item.body, "Acme"));
    return [item.replaces, result.created[0]?.id];
  };
  const first = (await take(ids[0]!, "Proposal"))!;
  assert.equal(first[0], null);
  const second = (await take(ids[1]!, "Proposal"))!;
  assert.deepEqual([second[0], typeof second[1]], [null, "string"]);
  const won = (await take(ids[0]!, "Won"))!;
  assert.equal(won[0], first[1]);
  const back = (await take(ids[0]!, "Proposal"))!;
  assert.deepEqual([back[0], typeof back[1]], [won[1], "string"]);
  assert.equal(await take(ids[0]!, "Proposal"), undefined);
});

test("Drive: a copy of a file still adds nothing", async (context) => {
  const w = await world(context);
  await w.connected("drive");
  const drive = (id: string) => w.ok(w.source({ source_key: `app:drive/${id}`, kind: "document", pulled_by: "drive", file_name: `${id}.pdf`, converter: "markitdown@0.1.3" }, "Price list\n"));
  const first = (await drive("file001")).created[0].id;
  assert.deepEqual((await drive("file002")).skipped, [{ input_index: 0, reason: "DUPLICATE_SOURCE", existing: first }]);
});

test("Drive: a set-back text an earlier release skipped comes in once the file changes again, or at once when that pull wasn't recorded (0161)", async (context) => {
  const w = await world(context);
  await w.connected("drive");
  const at = (day: number) => `2026-12-${String(day).padStart(2, "0")}T09:00:00Z`;
  const version = async (text: string, day: number, replaces?: string) => (await w.ok(w.source({ source_key: "app:drive/file001", kind: "document", pulled_by: "drive", file_name: "f1.txt", converter: "verbatim", captured: at(day), ...(replaces === undefined ? {} : { replaces }) }, text))).created[0].id;
  const newest = await version("EUR 60\n", 3, await version("EUR 45\n", 1));
  const plan = async (day: number) => w.ok(w.plan("drive", { items: [file(1, { changed: at(day) })] }));
  const setBack = await plan(4);
  assert.deepEqual(planned(setBack).map((item: any) => item.replaces), [newest], "skipped and not recorded: offered again");
  await w.ok(w.record("drive", { plan: setBack, same: keys(setBack) }));
  assert.deepEqual([(await plan(4)).duplicate, (await plan(4)).taken], [1, 0], "recorded as same: not offered while the file is as it was");
  const touched = await plan(5);
  assert.deepEqual(planned(touched).map((item: any) => item.replaces), [newest]);
  assert.match(await version("EUR 45\n", 6, planned(touched)[0].replaces), /^src-/);
});

test("a pull stopped halfway with one unreadable item: each item is accounted for once, and none waits behind the bad one", async (context) => {
  const w = await world(context);
  await w.connected("gmail");
  await w.edit((config) => { config.budgets = { ...config.budgets, pull_max_items: 3 }; });
  const items = range(1, 5).map((n) => mail(n));
  const list = async () => w.ok(w.plan("gmail", { items }));
  const take = async (key: string) => assert.equal((await w.ok(w.source({ source_key: key, kind: "email", pulled_by: "gmail" }, "ok\n"))).created.length, 1, key);
  const key = (n: number) => `app:gmail/thread00${n}`;
  const bad = key(1);
  assert.deepEqual(keys(await list()), [key(1), key(2), key(3)]);
  await take(key(2));

  const second = await list();
  assert.deepEqual([second.duplicate, keys(second)], [1, [bad, key(3), key(4)]]);
  await take(key(3));
  await take(key(4));
  await w.ok(w.record("gmail", { plan: second, taken: [key(3), key(4)], failed: [bad] }));

  const third = await list();
  assert.deepEqual([third.duplicate, keys(third), third.left], [3, [key(5), bad], 0]);
  await take(key(5));
  await take(bad);
  await w.ok(w.record("gmail", { plan: third, taken: [key(5), bad] }));
  const last = await list();
  assert.deepEqual([last.duplicate, last.taken], [5, 0]);
  assert.deepEqual((await w.json("_connected/passed.json")).skipped, []);
});

test("an id listed twice is one item, with the later change", async (context) => {
  const w = await world(context);
  await w.connected("gmail");
  const plan = await w.ok(w.plan("gmail", { items: [mail(1), mail(1, { changed: "2026-12-01T00:00:00Z" }), mail(1, { changed: "2026-11-15T00:00:00Z" })] }));
  assert.deepEqual([plan.listed, plan.taken, planned(plan)[0].changed], [1, 1, "2026-12-01T00:00:00Z"]);
});

test("a marked Notion row: its body from the mapped roles, taken once, a version when a value changes, its check in brain.json", async (context) => {
  const w = await world(context);
  await w.database("clients", "notion", ["--project", PROJECT]);
  const listing = await fixture("notion-rows");
  const plan = await w.ok(w.plan("database:clients", listing));
  const [item] = planned(plan);
  const body = "Title: Acme\nStatus: Proposal\nOwner: Sam\n";
  const key = "notion:5e6f7081-92a3-4b4c-8d5e-6f708192a3b4";
  assert.deepEqual(plan.batches, [{ area: PROJECT, items: [{ key, id: "5e6f7081-92a3-4b4c-8d5e-6f708192a3b4", body, digest: sha(`${key}\n${sha(body)}`), never_digest: sha(`${key}\n${sha(body)}\n`), replaces: null }] }]);
  await w.ok(w.source({ source_key: key, kind: "row", pulled_by: "database:clients" }, item.body));
  await w.ok(w.record("database:clients", { plan, taken: [key] }));
  assert.deepEqual((await w.json("brain.json")).databases[0].check, { state: "passed", at: NOW });
  assert.equal(existsSync(join(w.dir, "_connected")), false);
  assert.match((await w.log()).at(-1)!, /pull - "" rule=database:clients listed=1 taken=1 /);
  const undashed = { items: [{ ...listing.items[0], id: listing.items[0].id.replaceAll("-", "") }] };
  assert.equal((await w.ok(w.plan("database:clients", undashed))).duplicate, 1);
  listing.items[0].values.status = "Won";
  assert.match(planned(await w.ok(w.plan("database:clients", listing)))[0].replaces, /^src-/);

  listing.items[0].tags = ["unchecked"];
  const refusal = await w.ok(w.plan("database:clients", listing));
  await w.ok(w.record("database:clients", { plan: refusal }));
  assert.deepEqual((await w.json("brain.json")).databases[0].check, { state: "refused", at: NOW, untagged: 1 });
  refused(await w.plan("database:clients", listing), "RULE_REFUSED");
});

test("a row holding a key is compared with the source note new wrote without it", async (context) => {
  const w = await world(context);
  await w.database("clients", "notion");
  const listing = await fixture("notion-rows");
  listing.items[0].values.owner = `Sam ${FAKE["slack-token"]}`;
  const [item] = planned(await w.ok(w.plan("database:clients", listing)));
  const written = await w.ok(w.source({ source_key: item.key, kind: "row", pulled_by: "database:clients" }, item.body));
  assert.deepEqual(written.created[0].keys_removed, [{ rule: "slack-token", count: 1 }]);
  assert.equal((await w.ok(w.plan("database:clients", listing))).duplicate, 1);
});

test("Sheet rows: keyed by tab and title; of two with one title the first in the tab comes in and the other is named", async (context) => {
  const w = await world(context);
  await w.database("sheet", "sheets");
  const plan = await w.ok(w.plan("database:sheet", await fixture("sheet-rows")));
  const key = (title: string) => `app:sheets/${SHEET}/${sha(`Clients\n${title}`).slice(7, 23)}`;
  assert.deepEqual(plan.repeated, [{ row: 9, title: "Acme", first: 4 }]);
  assert.deepEqual(planned(plan).map((item: any) => [item.key, item.row, item.body]), [[key("Acme"), 4, "Title: Acme\nStatus: Proposal\n"], [key("Borealis"), 5, "Title: Borealis\n"]]);
  assert.deepEqual([plan.listed, plan.taken], [3, 2]);
  const source = await w.ok(w.source({ source_key: key("Acme"), kind: "row", pulled_by: "database:sheet" }, planned(plan)[0].body));
  assert.match(source.created[0].path, /^sources\/apps\//);
  await w.ok(w.record("database:sheet", { plan, taken: [key("Acme")] }));
  const line = (await w.log()).at(-1)!;
  assert.match(line, /repeated=1 /);
  assert.doesNotMatch(line, /Acme/);
});

test("a key in a file's name is not kept in the pass list, and the file still stays out until it changes", async (context) => {
  const w = await world(context);
  await w.connected("drive");
  const token = FAKE["anthropic-key"]!;
  const items = [file(1, { path: `Keys/${token}.pdf` }), file(2, { path: `${FAKE["private-key"]} old.pdf` })];
  const plan = await w.ok(w.plan("drive", { items }));
  await w.ok(w.record("drive", { plan, passed: keys(plan).map((key: string) => ({ key, reason: "empty" })) }));
  assert.deepEqual((await w.json("_connected/passed.json")).files.map((entry: any) => entry.path), ["Keys/[key removed: anthropic-key].pdf", "[key removed: private-key]"]);
  for (const name of await readdir(w.dir, { recursive: true, withFileTypes: true })) {
    if (name.isFile()) assert.equal((await readFile(join(name.parentPath, name.name), "utf8")).includes(token), false, name.name);
  }
  assert.equal((await w.run("lint")).json.data.issues.some((issue: any) => issue.rule === "connected-record"), false);
  const again = await w.ok(w.plan("drive", { items }));
  assert.deepEqual([again.passed, again.taken], [2, 0]);
  const changed = await w.ok(w.plan("drive", { items: [{ ...items[0], changed: "2026-12-06T00:00:00Z" }, items[1]] }));
  assert.deepEqual([changed.passed, keys(changed)], [1, ["app:drive/file001"]]);
});

test("a Sheet row's key is computed from its title without the key in it, and the row comes in once", async (context) => {
  const w = await world(context);
  await w.database("sheet", "sheets");
  const listing = { items: [{ row: 2, tags: ["checked"], values: { title: `Acme ${FAKE["slack-token"]}` } }] };
  const [item] = planned(await w.ok(w.plan("database:sheet", listing)));
  assert.equal(item.key, `app:sheets/${SHEET}/${sha("Clients\nAcme [key removed: slack-token]").slice(7, 23)}`);
  await w.ok(w.source({ source_key: item.key, kind: "row", pulled_by: "database:sheet" }, item.body));
  const again = await w.ok(w.plan("database:sheet", listing));
  assert.deepEqual([again.duplicate, again.taken], [1, 0]);
});

test("pull record refuses a key outside the plan, one given twice, a taken item with no source, and a plan of another rule, and writes nothing", async (context) => {
  const w = await world(context);
  await w.connected("gmail");
  await w.connected("drive");
  const plan = await w.ok(w.plan("gmail", { items: [mail(1), mail(2)] }));
  const [one, two] = keys(plan);
  const before = await readFile(join(w.dir, "_connected/gmail.json"), "utf8");
  refused(await w.record("gmail", { plan, never: ["app:gmail/other"] }), "INPUT_INVALID", ["/never/0"]);
  refused(await w.record("gmail", { plan, never: [one], failed: [two, one] }), "INPUT_INVALID", ["/failed/1"]);
  refused(await w.record("gmail", { plan, taken: [one] }), "INPUT_INVALID", ["/taken/0"]);
  refused(await w.record("gmail", { plan, passed: [{ key: one, reason: "empty" }] }), "INPUT_INVALID", ["/passed/0"]);
  refused(await w.record("gmail", { plan, seen: [] }), "INPUT_INVALID", ["/seen"]);
  refused(await w.record("gmail", { never: [] }), "INPUT_INVALID", ["/plan"]);
  refused(await w.record("gmail", { plan: { ...plan, unread: { "Secret subject": 1 } } }), "INPUT_INVALID", ["/plan/unread"]);
  refused(await w.record("drive", { plan }), "INPUT_INVALID", ["/plan/rule"]);
  const files = await w.ok(w.plan("drive", { items: [file(1)] }));
  refused(await w.record("drive", { plan: files, passed: [{ key: keys(files)[0], reason: "boring" }] }), "INPUT_INVALID", ["/passed/0/reason"]);
  const noPath = structuredClone(files);
  delete noPath.batches[0].items[0].path;
  refused(await w.record("drive", { plan: noPath, passed: [{ key: keys(files)[0], reason: "empty" }] }), "INPUT_INVALID", ["/plan/batches"]);
  assert.equal(await readFile(join(w.dir, "_connected/gmail.json"), "utf8"), before);
  assert.equal((await w.log()).some((line) => line.includes(" pull - ")), false);
});

test("pull record drops the entries of a rule that is gone, with a refused plan too", async (context) => {
  const w = await world(context);
  await w.connected("gmail");
  await w.database("clients", "notion");
  const entry = (rule: string) => ({ rule, digest: sha(rule), why: "same" });
  await writeFile(join(w.dir, "_connected/passed.json"), JSON.stringify({ files: [], skipped: ["database:clients", "database:old", "gmail", "slack"].map(entry) }));
  const plan = await w.ok(w.plan("gmail", { items: [mail(1, { tags: [] })] }));
  await w.ok(w.record("gmail", { plan }));
  assert.deepEqual((await w.json("_connected/passed.json")).skipped, [entry("database:clients"), entry("gmail")]);
});

test("a file of _connected/ that can't be read or fails its schema stops every pull command, is an error in lint, and is not replaced", async (context) => {
  const w = await world(context);
  await w.connected("gmail");
  await w.connected("drive");
  const rule = await w.json("_connected/gmail.json");
  const write = (name: string, value: unknown) => writeFile(join(w.dir, "_connected", name), typeof value === "string" ? value : JSON.stringify(value));
  const issues = async () => (await w.run("lint")).json.data.issues.filter((issue: any) => issue.rule === "connected-record").map((issue: any) => [issue.severity, issue.path, issue.line, issue.message]);
  assert.deepEqual(await issues(), []);
  for (const [name, value, message] of [
    ["drive.json", "{ Secret words", "_connected/drive.json isn't readable JSON"],
    ["drive.json", rule, "_connected/drive.json /app: must be drive, the file's name"],
    ["passed.json", { files: [] }, "_connected/passed.json /skipped: is required"],
  ] as const) {
    await write("drive.json", { ...rule, app: "drive", tag: ROOT });
    await write(name, value);
    for (const run of [await w.plan("gmail", { items: [] }), await w.record("gmail", {}), await w.rule("gmail"), await w.run("pull", "rule", "gmail", "--remove")]) {
      refused(run, "CONNECTED_UNREADABLE");
      assert.equal(run.code, 5);
      assert.doesNotMatch(run.stdout, /Secret/);
    }
    assert.deepEqual(await issues(), [["error", `_connected/${name}`, 1, message]]);
    assert.equal(await readFile(join(w.dir, "_connected", name), "utf8"), typeof value === "string" ? value : JSON.stringify(value));
  }

  await write("drive.json", { ...rule, app: "drive", tag: ROOT, area: "area-0000aaaa", areas: [{ folder: FOLDER, area: "area-1111bbbb" }] });
  await write("notes.txt", "x");
  const passed = { rule: "drive", key: "app:drive/a", path: "a", digest: sha("a"), reason: "empty", at: NOW };
  await write("passed.json", { files: [passed, { ...passed, path: "b" }], skipped: [{ rule: "gmail", digest: sha("a"), why: "same" }, { rule: "gmail", digest: sha("a"), why: "never" }] });
  assert.deepEqual((await issues()).map(([, path, , message]: string[]) => [path, message]).sort(), [
    ["_connected/drive.json", "_connected/drive.json names the Area area-0000aaaa, which doesn't exist"],
    ["_connected/drive.json", "_connected/drive.json names the Area area-1111bbbb, which doesn't exist"],
    ["_connected/notes.txt", "_connected/notes.txt is not a source rule or the pass list"],
    ["_connected/passed.json", "_connected/passed.json /files/1: the key app:drive/a is repeated"],
    ["_connected/passed.json", "_connected/passed.json /skipped/1: the rule and digest are repeated"],
  ]);
});

test("pull record writes all of it or nothing", async (context) => {
  const w = await world(context);
  await w.connected("drive");
  const plan = await w.ok(w.plan("drive", { items: [file(1)] }));
  const before = await readFile(join(w.dir, "_connected/drive.json"), "utf8");
  const month = "2027-01";
  await mkdir(join(w.dir, `log/${month}.md`));
  const run = await w.given({ plan, passed: [{ key: keys(plan)[0], reason: "empty" }] }, "pull", "record", "drive", "--now", `${month}-02T00:00:00Z`);
  assert.equal(run.json.ok, false);
  assert.equal(await readFile(join(w.dir, "_connected/drive.json"), "utf8"), before);
  assert.equal(existsSync(join(w.dir, "_connected/passed.json")), false);
  const removal = await w.run("pull", "rule", "drive", "--remove", "--now", `${month}-02T00:00:00Z`);
  assert.equal(removal.json.ok, false);
  assert.equal(await readFile(join(w.dir, "_connected/drive.json"), "utf8"), before);
});

test("a whole pull opens no connection", async (context) => {
  const w = await world(context);
  const opened: string[] = [];
  const { connect } = Socket.prototype;
  const { fetch } = globalThis;
  Socket.prototype.connect = function refuse() { opened.push("socket"); throw new Error("no network in this test"); } as typeof connect;
  globalThis.fetch = (() => { opened.push("fetch"); throw new Error("no network in this test"); }) as typeof fetch;
  try {
    for (const app of ["gmail", "drive", "slack"]) {
      await w.connected(app);
      const plan = await w.ok(w.plan(app, await fixture(app)));
      const [first, ...rest] = planned(plan);
      const kind = { gmail: "email", drive: "document", slack: "chat" }[app]!;
      await w.ok(w.source({ source_key: first.key, kind, pulled_by: app, ...(app === "drive" ? { file_name: "a.pdf", converter: "verbatim" } : {}) }, `From ${app}\n`));
      await w.ok(w.record(app, { plan, taken: [first.key], failed: rest.map((item: any) => item.key) }));
      await w.ok(w.run("pull", "rule", app, "--remove"));
    }
  } finally {
    Socket.prototype.connect = connect;
    globalThis.fetch = fetch;
  }
  assert.deepEqual(opened, []);
});
