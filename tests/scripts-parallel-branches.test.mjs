import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { source, test } from "./scripts-helpers.mjs";

const COPIED = ["src", "spec", "eval", "scripts", "brain", "skills-provenance", ".agents", "templates", "notion", "docs", "tests", "package.json", "snapshot.config.json", ".gitattributes"];
const LISTS = "each command list holds|exactly one of the two lists|holds the same two lists|has its line in cli.md|every answer command";

const row = (id, title) => `### ${id} · ${title} · \`in progress\`\n**Release:** 9.9.0\n**Changelog:** ${title}\n**Output:** text\n`;
const PLAN = `# Plan\n\n## 9.9.0\n\n| Task | Work |\n|---|---|\n| CC-901 | One |\n| CC-902 | Two |\n\n${row("CC-901", "One")}\n${row("CC-902", "Two")}`;

const BRANCHES = [
  { id: "CC-901", branch: "claude/CC-901-one", scenario: "r-parallel-one", skill: "brain-apply", command: "memory export", after: "mineCommand" },
  { id: "CC-902", branch: "claude/CC-902-two", scenario: "r-parallel-two", skill: "brain-query", command: "pack send", after: "packCommand" },
];

function repository(t) {
  const root = mkdtempSync(join(tmpdir(), "ub-parallel-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tracked = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...COPIED], { cwd: source, encoding: "utf8" }).split("\0").filter(Boolean);
  for (const path of tracked) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    cpSync(join(source, path), join(root, path));
  }
  mkdirSync(join(root, "build"));
  writeFileSync(join(root, "build/TASKS.md"), PLAN);
  writeFileSync(join(root, "build/HISTORY.md"), "# Build history\n\n| Task | Work | Status |\n|---|---|---|\n| CC-1 | Old | `done` (#1) |\n");
  writeFileSync(join(root, ".gitignore"), "node_modules\n");
  symlinkSync(join(source, "node_modules"), join(root, "node_modules"));
  return root;
}

const runs = (root, program, ...args) => spawnSync(program, args, { cwd: root, encoding: "utf8", env: { ...process.env, UB_ROOT: root, NODE_TEST_CONTEXT: undefined } });

function passes(root, program, ...args) {
  const result = runs(root, program, ...args);
  assert.equal(result.status, 0, `${program} ${args.join(" ")}\n${result.stdout}${result.stderr}`);
  return result.stdout;
}

function edit(root, path, change) {
  const before = readFileSync(join(root, path), "utf8");
  const after = change(before);
  assert.notEqual(after, before, path);
  writeFileSync(join(root, path), after);
}

const nameOn = (line) => /["`](.+)["`]/.exec(line)[1];
const insertSorted = (list, name, lineOf) => list.split("\n").filter(Boolean).concat(lineOf(name)).sort((a, b) => (nameOn(a) < nameOn(b) ? -1 : 1)).join("\n") + "\n";

function doTheTask(root, { id, scenario, skill, command, after }) {
  const variable = `${scenario.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())}Command`;
  writeFileSync(join(root, "eval/e2e/lib/scenarios", `1020-${scenario}.mjs`), `import { check } from "../scenario-parts.mjs";\n\nexport default {\n  id: "${scenario}", title: "${scenario}", run: "none", since: "9.9.0", reads: ["git"],\n  judge: () => [check("done", true, "done")],\n};\n`);
  edit(root, "build/TASKS.md", (text) => text.replace(new RegExp(`(### ${id} .*\\n.*\\n.*\\n)`), `$1**Live-only:** \`${scenario}\` passes in both agents.\n`));
  passes(root, "node", "scripts/task.mjs", "set", id, "done", "--pr", id.slice(3));
  edit(root, `brain/${skill}/SKILL.md`, (text) => `${text}\nA line of ${id}.\n`);
  writeFileSync(join(root, `src/commands/${scenario}.ts`), `import { statusCommand } from "./status.ts";\n\nexport const ${variable} = { ...statusCommand, name: "${command}" };\n`);
  edit(root, "src/cli.ts", (text) => text.replace(new RegExp(`^import \\{ ${after} \\}.*\\n`, "m"), (line) => `${line}import { ${variable} } from "./commands/${scenario}.ts";\n`).replace(`  ${after},\n`, `  ${after},\n  ${variable},\n`));
  edit(root, "src/lib/command-lists.ts", (text) => text.replace(/(WRITING_COMMANDS: readonly string\[\] = \[\n)((?: {2}".*\n)+)/, (_, head, list) => head + insertSorted(list, command, (name) => `  "${name}",`)));
  for (const label of ["Writing:", "Allowed while a job runs:"]) {
    edit(root, "spec/cli.md", (text) => text.replace(new RegExp(`(- \\*\\*${label}\\*\\*\\n)((?: {2}- .*\\n)+)`), (_, head, list) => head + insertSorted(list, command, (name) => `  - \`${name}\``)));
  }
  passes(root, "git", "add", "-A");
  passes(root, "node", "--experimental-strip-types", "scripts/skills-snapshot.mjs", "build");
}

test("two branches that each add a scenario to one group, finish their task with a live-only line, edit a skill and add a command merge with no conflict, and every check passes (CC-673)", (t) => {
  const root = repository(t);
  const git = (...args) => passes(root, "git", ...args);
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.test");
  const commit = (message) => { git("add", "-A"); git("commit", "-q", "-m", message); };
  commit("base");
  git("update-ref", "refs/remotes/origin/main", "main");
  for (const task of BRANCHES) {
    git("checkout", "-q", "-b", task.branch, "main");
    doTheTask(root, task);
    commit(`${task.id}: the task`);
  }
  git("merge", "-q", "--no-edit", BRANCHES[0].branch);
  assert.equal(git("status", "--porcelain"), "");

  assert.equal(passes(root, "node", "scripts/task.mjs", "check"), "CC-902: task rows are valid\n");
  assert.equal(passes(root, "node", "scripts/task.mjs", "live-only", "9.9.0"), "- CC-901: `r-parallel-one` passes in both agents.\n- CC-902: `r-parallel-two` passes in both agents.\n");
  const plan = readFileSync(join(root, "build/TASKS.md"), "utf8");
  for (const { id } of BRANCHES) assert.match(plan, new RegExp(`^### ${id} · \\w+ · \`done\` \\(#${id.slice(3)}\\)$`, "m"));
  passes(root, "node", "--experimental-strip-types", "scripts/skills-snapshot.mjs", "check");
  passes(root, "node", "--experimental-strip-types", "scripts/skills-snapshot.mjs", "check", "--commit", "HEAD");
  passes(root, "node", "scripts/skills-style.mjs");
  passes(root, "node", "scripts/comments.mjs", "check");
  passes(root, "node", "--no-warnings", "--experimental-strip-types", "scripts/leak-check.mjs");
  const lists = passes(root, "node", "--experimental-strip-types", "--test", "--test-reporter=tap", "--test-name-pattern", LISTS, "tests/wrong-brain.test.ts", "tests/unattended-guard.test.ts");
  assert.match(lists, /^# pass 5$/m);
  const ids = JSON.parse(passes(root, "node", "--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", 'import { scenarios } from "./eval/e2e/lib/scenarios.mjs"; process.stdout.write(JSON.stringify(scenarios().map(({ id }) => id)));'));
  assert.deepEqual(ids.filter((id) => id.startsWith("r-parallel-")), BRANCHES.map(({ scenario }) => scenario));
  assert.equal(readdirSync(join(root, "eval/e2e/lib/scenarios")).filter((name) => name.startsWith("1020-")).length, 3);
});
