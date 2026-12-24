#!/usr/bin/env node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { createGuard } from "../guard/guard.mjs";
import { copyWorld, installPackage } from "../memory-0.12/native/lib/world.mjs";
import { madeUpNotion } from "../notion-trial/lib/made-up.mjs";
import { build } from "../reference-brain/build.mjs";
import { placeholderPage } from "../reference-brain/ids.mjs";
import { placeholderDatabases } from "../reference-brain/link.mjs";
import { CORE, expectedText, expectedTime, nameOf, sessionsIn, wholeTime } from "./lib/core.mjs";
import { scenarios } from "./lib/scenarios.mjs";
import { latestMigration } from "./lib/space.mjs";
import { buildReferenceWorld, contextOf, prepareSession } from "./run.mjs";

const FROM_MIGRATIONS = { tasks: { Agent: { type: "select", options: ["Brain"] } } };

export async function rehearseSession({ s, agent, out, ctx, records, prepare = prepareSession }) {
  const dir = join(out, agent, s.id, "run-1");
  const started = Date.now();
  const notion = madeUpNotion({ records, databases: ctx.state.databases, edited: new Date(started - 86_400_000).toISOString(), root: ctx.state.root, added: FROM_MIGRATIONS });
  const newGuard = () => createGuard({ root: ctx.state.root, token: "made-up", fetchImpl: notion.fetchImpl, base: "https://notion.test/v1", pause: 0 });
  let error = null;
  try { await prepare({ s, w: copyWorld(out, dir), out, dir, folder: join(dir, "connectors"), ctx, records, guard: newGuard(), newGuard }); }
  catch (e) { error = String(e?.message ?? e); }
  rmSync(dir, { recursive: true, force: true });
  return { name: nameOf({ scenario: s.id, agent }), error, seconds: Math.round((Date.now() - started) / 1000), calls: notion.sent.length };
}

export async function rehearse({ out, pkg, sessions, anchor = new Date().toLocaleDateString("en-CA"), say = () => {} }) {
  const { records, expected } = build(anchor);
  const { world } = buildReferenceWorld({ out, pkg, anchor });
  const state = { map: Object.fromEntries(records.rows.map((r) => [r.key, { page: placeholderPage(r.key), brain_id: r.brain_id }])), databases: placeholderDatabases(), root: placeholderPage("root") };
  const ctx = contextOf({ world, anchor, records, expected, state, spaceVersion: latestMigration(pkg.installed), version: pkg.package.version });
  const all = scenarios();
  const results = [];
  for (const { scenario, agent } of sessions) {
    const s = all.find((one) => one.id === scenario);
    const result = s.run === "case" ? { name: nameOf({ scenario, agent }), error: null, seconds: 0, calls: 0 } : await rehearseSession({ s, agent, out, ctx, records });
    say(result.error ? `FAIL  ${result.name}: ${result.error}` : `ok    ${result.name}: ready in ${result.seconds} s, ${result.calls} calls to the made-up Notion`);
    results.push(result);
  }
  return results;
}

export function parseArgs(argv) {
  const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
  if (!opt("--package")) throw new Error("usage: rehearse.mjs --package <file.tgz | version> [--pairs <scenario>/<agent>,…]");
  return { package: opt("--package"), sessions: argv.includes("--pairs") ? sessionsIn(opt("--pairs")) : CORE.sessions };
}

async function main() {
  const a = parseArgs(process.argv.slice(2));
  const out = mkdtempSync(join(tmpdir(), "ub-rehearse-"));
  try {
    const failed = (await rehearse({ out, pkg: installPackage(out, a.package), sessions: a.sessions, say: console.log })).filter((r) => r.error);
    console.log(`${a.sessions.length - failed.length} of ${a.sessions.length} preparations work. The live test takes ${expectedText(expectedTime(a.sessions))}, and it stops by itself at ${CORE.limit_minutes}.${a.sessions === CORE.sessions ? ` With ${wholeTime().what}, ${wholeTime().beside} minutes run by hand, the whole is ${wholeTime().minutes}.` : ""}`);
    return failed.length ? 1 : 0;
  } finally { rmSync(out, { recursive: true, force: true }); }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main().then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 2; });
