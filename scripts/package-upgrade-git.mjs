import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, cp, lstat, mkdir, readdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const WORK = "my notes.txt";
const COMMITTED = "committed\n";
const STAGED = "committed\nstaged\n";
const UNSTAGED = "committed\nstaged\nnot staged\n";

const noChmod = process.platform === "win32" ? "chmod can't take reading away on Windows" : process.getuid() === 0 ? "root reads every file" : null;

const REFUSALS = [
  { name: "unreadable repository metadata: the .git file names a folder that is gone", damage: (brain) => rename(join(brain, ".git"), join(brain, "..", "moved away")).then(() => writeFile(join(brain, ".git"), "gitdir: ../gone\n")) },
  { name: "unreadable repository metadata: a damaged index", damage: (brain) => writeFile(join(brain, ".git", "index"), "broken") },
  { name: "unreadable repository metadata: no permission to read .git", cantHave: noChmod, locked: ".git" },
  { name: "Git not installed", noGit: true },
  { name: "a damaged HEAD: not a reference", damage: (brain) => writeFile(join(brain, ".git", "HEAD"), "damaged\n") },
  { name: "a damaged HEAD: its branch names a commit that is gone", damage: (brain) => writeFile(join(brain, ".git", "refs", "heads", "main"), `${"1".repeat(40)}\n`) },
  { name: "unreadable settings: a file Git can't parse", damage: (brain) => writeFile(join(brain, ".git", "config"), "[core\n") },
  { name: "unreadable settings: a value Git can't use", damage: (brain, git) => git(brain, "config", "core.ignorecase", "neither") },
  { name: "unreadable settings: core.bare beside a checkout", damage: (brain, git) => git(brain, "config", "core.bare", "true") },
];

async function filesOf(folder, below = "", files = {}) {
  for (const name of (await readdir(join(folder, below))).sort()) {
    const path = below === "" ? name : `${below}/${name}`;
    if ((await lstat(join(folder, path))).isDirectory()) await filesOf(folder, path, files);
    else files[path] = (await readFile(join(folder, path))).toString("base64");
  }
  return files;
}

const changedPaths = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((path) => before[path] !== after[path]).sort();
const outsideGit = (files) => Object.fromEntries(Object.entries(files).filter(([path]) => path !== ".git" && !path.startsWith(".git/")));

export async function checkUpgradeGit(installed, folder) {
  const home = join(folder, "home");
  const empty = join(folder, "no programs");
  await mkdir(home, { recursive: true });
  await mkdir(empty);
  await writeFile(join(home, ".gitconfig"), "[user]\n\tname = Test\n\temail = test@brain.example\n[init]\n\tdefaultBranch = main\n");
  const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_.*|PATH)$/i.test(name)));
  const packedPrograms = join(installed, "..", ".bin");
  const env = { ...inherited, HOME: home, USERPROFILE: home, PATH: `${packedPrograms}${delimiter}${process.env.PATH}` };
  const withoutGit = { ...env, PATH: empty };
  const git = async (cwd, ...args) => (await run("git", args, { cwd, env })).stdout;
  const brain = async (environment, ...args) => {
    const { code = 0, stdout } = await run(process.execPath, [join(installed, "bin", "brain.js"), ...args, "--json"], { cwd: folder, env: environment }).catch((error) => error);
    return { code, ...JSON.parse(stdout) };
  };
  const unfinishedWork = async (root) => {
    await writeFile(join(root, WORK), STAGED);
    await git(root, "add", WORK);
    await writeFile(join(root, WORK), UNSTAGED);
    await writeFile(join(root, "untracked.txt"), "untracked\n");
  };
  const upgraded = async (root, { commit }) => {
    const before = outsideGit(await filesOf(root));
    const result = await brain(env, "upgrade", "--brain", root);
    assert.equal(result.code, 0, JSON.stringify(result));
    assert.ok(result.data.files.some(({ path, action }) => path === "CLAUDE.md" && action === "created"), JSON.stringify(result.data.files));
    assert.equal(result.data.commit !== null, commit);
    const written = changedPaths(before, outsideGit(await filesOf(root)));
    assert.deepEqual(written.filter((path) => !/^log\/\d{4}-\d{2}\.md$/.test(path)), result.data.files.map(({ path }) => path).sort());
    return result.data;
  };

  const source = join(folder, "source");
  const init = await brain(env, "init", source);
  assert.equal(init.ok, true, JSON.stringify(init));
  await git(source, "rm", "--quiet", "CLAUDE.md");
  await writeFile(join(source, WORK), COMMITTED);
  await git(source, "add", WORK);
  await git(source, "commit", "--quiet", "-m", "a brain from before CLAUDE.md");

  const lines = [];
  for (const [index, { name, cantHave, damage, locked, noGit }] of REFUSALS.entries()) {
    if (typeof cantHave === "string") {
      lines.push(`Not checked here, ${name}: ${cantHave}.`);
      continue;
    }
    const root = join(folder, `refusal ${index}`, "brain");
    await cp(source, root, { recursive: true });
    await unfinishedWork(root);
    await damage?.(root, git);
    const before = await filesOf(root);
    for (const options of [["--dry-run"], []]) {
      if (locked !== undefined) await chmod(join(root, locked), 0);
      const refused = await brain(noGit === true ? withoutGit : env, "upgrade", "--brain", root, ...options).finally(() => (locked === undefined ? undefined : chmod(join(root, locked), 0o755)));
      assert.deepEqual([refused.code, refused.error?.code], [5, "GIT_UNREADABLE"], `${name}: ${JSON.stringify(refused)}`);
      const { path, reason } = refused.error.details;
      assert.equal(await realpath(path), await realpath(root), name);
      assert.ok(reason !== "" && refused.error.message.includes(path) && refused.error.message.includes(reason), `${name}: ${refused.error.message}`);
      assert.deepEqual(changedPaths(before, await filesOf(root)), [], name);
    }
    lines.push(`Upgrade refuses and changes nothing, ${name}.`);
  }

  const linked = join(folder, "linked worktree");
  await git(source, "worktree", "add", "--quiet", "-b", "linked", linked);
  await unfinishedWork(linked);
  const clone = outsideGit(await filesOf(source));
  const { uncommitted } = await upgraded(linked, { commit: true });
  assert.deepEqual(uncommitted.unrelated, [WORK, "untracked.txt"]);
  assert.match(await git(linked, "log", "-1", "--format=%s"), /^upgrade: ultimate brain /);
  assert.deepEqual((await git(linked, "show", "--name-only", "--format=", "HEAD")).trim().split("\n").filter((path) => !path.startsWith("log/")), ["CLAUDE.md"]);
  assert.equal(await git(linked, "show", `:${WORK}`), STAGED);
  assert.equal(await readFile(join(linked, WORK), "utf8"), UNSTAGED);
  assert.deepEqual(outsideGit(await filesOf(source)), clone);
  assert.equal((await git(source, "log", "-1", "--format=%s")).trim(), "a brain from before CLAUDE.md");
  lines.push("Upgrade commits its own files only, a linked worktree.");

  const plain = join(folder, "plain folder");
  await cp(source, plain, { recursive: true });
  await rm(join(plain, ".git"), { recursive: true, force: true });
  assert.equal((await upgraded(plain, { commit: false })).uncommitted, null);
  assert.ok(!(await readdir(plain)).includes(".git"));
  lines.push("Upgrade writes its files and makes no repository, a folder without Git.");
  return lines;
}
