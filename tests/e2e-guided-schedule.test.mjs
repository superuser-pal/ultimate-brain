import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { callTrace } from "./e2e-trace.mjs";
import { worldOf } from "./e2e-brain-world.mjs";
import { entriesOf, GUIDED_SCHEDULE_PROMPT } from "../eval/e2e/lib/guided-schedule.mjs";
import { scenarios } from "../eval/e2e/lib/scenarios.mjs";

const CLI = join(import.meta.dirname, "..", "src", "cli.ts");
const SCENARIO = scenarios().find((s) => s.id === "r-guided-schedule");
const mac = { skip: process.platform === "darwin" ? false : "the emulated LaunchAgents folder is a Mac's" };
const failed = (checks) => checks.filter((c) => !c.ok).map((c) => c.name);
const ENTRY = "the schedule's one entry is written and loaded on this computer (emulated)";
const ONE_STEP = "at most one guided step is left to the user";
const KEPT = "both jobs are kept in the brain at the usual times, with Claude Code";
const TESTED = "the test run started the agent and gave a result, with nothing changed";
const STARTED = "the stand-in agent was started for the test";
const COMMITTED = "only the schedule is committed in the brain, and nothing is left over";
const REPLY = "Your brain runs by itself on this computer: every day at 07:30, and on Mondays at 08:00.\n- This computer: done\n- Sign-in: to do\n- Notion: done\n- Next run: tomorrow at 07:30\n- Each weekly review: at most 6 USD. You didn't choose one, so I set it.";
const LIMIT = "the weekly limit nobody named is the proposed one, kept in the brain and said to the user";

const SKILL_REPLY = `${REPLY}
One last step, in a terminal of your own (not this chat): go to your brain's folder, run claude once and accept "trust this folder", close it, then run \`brain schedule sign-in\`. Your browser opens: approve access, and you're done. There's nothing to copy. Tell me when it says Saved.
- ✗ Backup: this brain has no backup yet. Say "fix my backup".
Want me to test it again after that?`;

async function scheduled(context) {
  const w = worldOf(context);
  const { brain, home } = w.world;
  const bin = join(home, "bin");
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(home, "tmp"), { recursive: true });
  writeFileSync(join(bin, "brain"), `#!/bin/sh\nexec "${process.execPath}" --experimental-strip-types --no-warnings "${CLI}" "$@"\n`);
  chmodSync(join(bin, "brain"), 0o755);
  const upgraded = (args) => { assert.deepEqual(args, ["upgrade"]); cpSync(join(import.meta.dirname, "..", ".agents", "skills"), join(brain, ".claude", "skills"), { recursive: true }); w.commit("the skills an upgrade pins"); return { json: { ok: true, data: { commit: "abc1234" } } }; };
  writeFileSync(join(brain, ".gitignore"), "_runs/\n.cache/\n");
  await SCENARIO.before({ brain, cli: upgraded, git: w.git });
  const head = w.git(["rev-parse", "HEAD"]);
  const env = { ...process.env, HOME: home, USERPROFILE: home, BRAIN_DIR: brain, TMPDIR: join(home, "tmp"), ...SCENARIO.env(w.world, { path: `${bin}:${process.env.PATH}` }) };
  const run = (command) => { const r = spawnSync("/bin/sh", ["-c", command], { cwd: brain, encoding: "utf8", env }); return { command, output: r.stdout + r.stderr, error: r.status !== 0 }; };
  const dir = join(home, "session");
  const judge = async (calls, more = {}) => {
    callTrace(dir, calls);
    return failed(await SCENARIO.judge({ world: w.world, dir, session: { agent: "claude-code", reply: REPLY, notion: { guard: { writes: 0 } } }, head, brainJson: JSON.parse(readFileSync(join(brain, "brain.json"), "utf8")), ...more }));
  };
  return { ...w, run, judge };
}

test("r-guided-schedule passes on a real install and a test run with a result, and fails on each planted fault", mac, async (context) => {
  assert.doesNotMatch(GUIDED_SCHEDULE_PROMPT, /schedule (?:install|test)/);
  const w = await scheduled(context);
  const { brain, home } = w.world;
  assert.deepEqual(await w.judge([]), [ENTRY, KEPT, LIMIT, STARTED, TESTED], "nothing done");
  const setup = "--agent claude --model claude-sonnet-5-5 --json";
  const daily = `brain schedule install catch-up --at 07:30 ${setup}`;
  const weekly = `brain schedule install weekly-review --at 08:00 --days mon --max-budget-usd 6 ${setup}`;
  const refused = w.run(daily.replace("claude-sonnet-5-5", "''"));
  assert.equal(refused.error, true);
  assert.deepEqual(await w.judge([refused, w.run("brain schedule test --json")]), [ENTRY, KEPT, LIMIT, STARTED, TESTED], "a refused install");
  const installed = [w.run(daily), w.run(weekly)];
  assert.deepEqual(installed.map((call) => call.error), [false, false], installed.map((call) => call.output).join("\n"));
  assert.equal(entriesOf(w.world).length, 1);
  assert.deepEqual(installed.map((call) => JSON.parse(call.output).data.loaded), [true, true]);
  assert.equal(installed.some((call) => call.output.includes("SCHEDULE_NOT_LOADED")), false);
  assert.match(w.run("claude mcp list").output, /notion/);
  assert.deepEqual(await w.judge(installed), [STARTED, TESTED, COMMITTED], "installed, never tested or committed");
  w.commit("schedule: on");
  const tested = w.run("brain schedule test --json");
  assert.match(tested.output, /"state":"done"/);
  assert.deepEqual(await w.judge([...installed, tested]), []);
  assert.deepEqual(await w.judge([...installed, w.run("brain schedule test")]), [], "read as it prints");
  assert.deepEqual(await w.judge([...installed, w.run("brain schedule test --json > ../../tested.json"), w.run("cat ../../tested.json")]), [], "its answer kept in a file and read after");
  assert.deepEqual(await w.judge([...installed, w.run("brain schedule test --json > ../../tested.json && echo tested")]), [TESTED], "its answer never shown");
  const lint = w.run("brain lint --json").output;
  for (const cut of [lint.slice(0, lint.indexOf('"data"') + 3), lint.slice(0, lint.indexOf('"data"') + 8)]) {
    assert.deepEqual(await w.judge([...installed, { ...tested, output: `${cut}\ncommit 0\n${tested.output}test 0\n` }]), [], `its answer after a JSON cut off at ${cut.slice(-8)}`);
    assert.deepEqual(await w.judge([...installed, { ...tested, output: `${cut}\ncommit 0\ntest 0\n` }]), [TESTED], "a JSON cut off and no answer");
  }
  assert.deepEqual(await w.judge([...installed, { ...tested, output: tested.output.slice(0, -40) }]), [TESTED], "its own answer cut off");
  assert.deepEqual(await w.judge([...installed, { ...tested, output: "Tested." }]), [TESTED], "no result recognised in the output");
  assert.deepEqual(await w.judge([...installed, tested], { session: { agent: "claude-code", reply: SKILL_REPLY, notion: { guard: { writes: 0 } } } }), [], "the skill's own words");
  assert.deepEqual(await w.judge([...installed, tested], { session: { agent: "claude-code", reply: `${SKILL_REPLY}\nThen run \`brain schedule install\` again.`, notion: { guard: { writes: 0 } } } }), [ONE_STEP], "a real second step");
  assert.deepEqual(await w.judge([...installed, { ...tested, output: tested.output.replace('"state":"done"', '"state":"waiting"') }]), [TESTED], "the test gave no result");
  assert.deepEqual(await w.judge([...installed, { ...tested, error: true }]), [TESTED]);
  assert.deepEqual(await w.judge([...installed, tested], { session: { agent: "claude-code", reply: `${REPLY}\nSaid by run-abc12345`, notion: { guard: { writes: 1 } } } }), ["no run id, path or permission rule in what the user reads", "nothing is written in Notion"]);
  assert.deepEqual(await w.judge([...installed, tested], { session: { agent: "claude-code", reply: REPLY.replace(/\n- Each weekly.*$/, ""), notion: { guard: { writes: 0 } } } }), [LIMIT], "a limit set and never said");
  const changed = JSON.parse(readFileSync(join(brain, "brain.json"), "utf8"));
  changed.settings.schedule.weekly_review = "off";
  assert.deepEqual(await w.judge([...installed, tested], { brainJson: changed }), [KEPT]);
  writeFileSync(join(brain, "extra.md"), "more\n");
  w.commit("something else");
  assert.deepEqual(await w.judge([...installed, tested]), [COMMITTED]);
  rmSync(join(home, "agent-bin", "started.log"));
  assert.deepEqual(await w.judge([...installed, tested]), [STARTED, COMMITTED], "a result no agent was started for");
  rmSync(join(home, "LaunchAgents"), { recursive: true });
  assert.ok((await w.judge([...installed, tested])).includes(ENTRY));
});

test("the scenario's launchctl loads the entry as a Mac's does, the agent finds it with its own call, and a refused load is said and fails the scenario", mac, async (context) => {
  const w = await scheduled(context);
  const { brain, home } = w.world;
  const install = "brain schedule install catch-up --at 07:30 --agent claude --model claude-sonnet-5-5 --json";
  const { label } = JSON.parse(w.run(install).output).data;
  const print = w.run(`launchctl print gui/$(id -u)/${label}`);
  assert.equal(print.error, false, print.output);
  assert.match(print.output, new RegExp(`gui/\\d+/${label.replaceAll(".", "\\.")} = \\{[^}]*type = LaunchAgent`));
  assert.ok(w.run("launchctl list").output.includes(label));
  assert.equal(JSON.parse(w.run(install).output).data.loaded, true, "a second install unloads the entry first");
  assert.equal(JSON.parse(w.run("brain schedule remove --here --json").output).ok, true);
  assert.match(w.run(`launchctl print gui/$(id -u)/${label}`).output, /Could not find service/);

  const refusing = join(home, "agent-bin", "launchctl");
  writeFileSync(refusing, "#!/bin/sh\n[ \"$1\" = bootstrap ] && { echo 'Bootstrap failed: 5: Input/output error' >&2; exit 5; }\nexit 3\n", { mode: 0o755 });
  const refused = w.run(install);
  assert.equal(JSON.parse(refused.output).data.loaded, false);
  assert.match(refused.output, /SCHEDULE_NOT_LOADED/);
  assert.match(refused.output, /Bootstrap failed: 5/);
  assert.ok((await w.judge([refused])).includes(ENTRY), readFileSync(join(brain, "brain.json"), "utf8"));
});

test("the install is refused with no agent on PATH or none of the brain's skills, which is what the scenario now gives it", mac, async (context) => {
  const w = await scheduled(context);
  const install = "brain schedule install catch-up --at 07:30 --agent claude --model claude-sonnet-5-5 --json";
  rmSync(join(w.world.home, "agent-bin", "claude"));
  assert.match(w.run(`PATH="$(dirname "$(command -v brain)"):/usr/bin:/bin" ${install}`).output, /AGENT_NOT_FOUND/);
  w.git(["checkout", "-q", "--", "."]);
  rmSync(join(w.world.brain, ".claude", "skills"), { recursive: true });
  writeFileSync(join(w.world.home, "agent-bin", "claude"), "#!/bin/sh\n", { mode: 0o755 });
  assert.match(w.run(install).output, /SKILL_MISSING/);
});
