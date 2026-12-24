import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { buildSnapshot, readSource, replaceCopy } from "../scripts/skills-snapshot.mjs";
import { command, fakeCommands, source, temporaryRoot } from "./scripts-helpers.mjs";

export const VERSION = "0.23.0-rc.1";
export const HEX = (character) => character.repeat(40);
export const skill = (name, body = "Body.\n") => `---\nname: ${name}\ndescription: Use it.\n---\n\n${body}`;
export const OLD_NOTES = `Old.\n\nIntegrity: sha256-${"0".repeat(64)}\nTarball-SHA256: ${"0".repeat(64)}\nCLI: >=0.22.0-0 <0.23.0\n`;

export function write(root, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

export function gitIn(cwd, args) {
  return execFileSync("git", ["-c", "user.name=Tests", "-c", "user.email=tests@example.test", ...args], { cwd, encoding: "utf8" }).trim();
}

export function publicRepository(t, root) {
  const work = mkdtempSync(join(tmpdir(), "ub-public-"));
  const bare = `${root}-public.git`;
  t.after(() => { rmSync(work, { recursive: true, force: true }); rmSync(bare, { recursive: true, force: true }); });
  gitIn(work, ["init", "-q", "-b", "main"]);
  write(work, { "README.md": "# Skills\n", "skills/misc/tdd/SKILL.md": skill("tdd"), "brain/brain-old/SKILL.md": skill("brain-old"), "snapshot.config.json": "{}\n", "LICENSE": "Old licence\n", "upstream.json": "{}\n" });
  gitIn(work, ["add", "-A"]);
  gitIn(work, ["commit", "-q", "-m", "public main"]);
  execFileSync("git", ["init", "-q", "--bare", bare]);
  gitIn(work, ["push", "-q", bare, "main"]);
  return { bare, main: gitIn(work, ["rev-parse", "HEAD"]) };
}

export function skillsRelease(t, { edit = () => {}, gh = {}, npmFails = false, npm } = {}) {
  const root = temporaryRoot();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, {
    "package.json": '{\n  "name": "fixture",\n  "version": "0.22.0",\n  "repository": { "type": "git", "url": "git+https://github.com/example/ultimate-brain.git" }\n}\n',
    "CHANGELOG.md": `## ${VERSION} — unreleased\n`,
    "build/TASKS.md": `### CC-1 · One · \`done\` (#1)\n**Release:** ${VERSION}\n**Changelog:** One\n`,
    ".gitattributes": ".agents/skills/** -text\nbrain/** -text\n",
    "snapshot.config.json": '{\n  "cli": ">=0.23.0-0 <0.24.0",\n  "linked_repo": ["brain-query"]\n}\n',
    "skills-provenance/LICENSE": "MIT License\n",
    "skills-provenance/NOTICE.md": "# Notice\n",
    "skills-provenance/upstream.json": `{ "repository": "https://github.com/example/skills", "commit": "${HEX("a")}" }\n`,
    "skills-provenance/import.json": `{ "repository": "https://github.com/example/ultimate-brain-skills", "commit": "${HEX("b")}" }\n`,
    "brain/brain-query/SKILL.md": skill("brain-query"),
    "brain/brain-apply/SKILL.md": skill("brain-apply"),
  });
  const published = join(root, "..", `${root.split(/[\\/]/).pop()}-npm`);
  t.after(() => rmSync(published, { force: true }));
  const state = join(root, "..", `${root.split(/[\\/]/).pop()}-gh.json`);
  t.after(() => rmSync(state, { force: true }));
  writeFileSync(state, JSON.stringify({
    product: "example/ultimate-brain", public: "example/ultimate-brain-skills", ci: "CI\tpush\tmain\tcompleted\tsuccess\n", calls: [], assets: {},
    releases: [{ tag_name: "brain-v1.18.0", draft: false, prerelease: false, body: OLD_NOTES, assets: [{ name: "ultimate-brain-skills-1.18.0.tar.gz" }] }],
    trees: { "brain-v1.18.0": ["brain-apply", "brain-query"] }, general: [{ path: "skills/misc/tdd/SKILL.md", name: "tdd" }], ...gh,
  }));
  const path = fakeCommands(root, {
    gh: `exec "${process.execPath}" "${join(source, "tests", "fixtures", "fake-gh.mjs")}" "$@"`,
    npm: npm?.(published) ?? `case "$1" in
      whoami) printf tester ;;
      owner) printf "tester <t@example.test>\\n" ;;
      view) [ -f '${published}' ] && printf ${VERSION} || exit 1 ;;
      publish) ${npmFails ? "exit 1" : `touch '${published}'`} ;;
    esac`,
  });
  command(root, ["init", "-q", "-b", "main"]);
  command(root, ["config", "user.email", "tests@example.test"]);
  command(root, ["config", "user.name", "Tests"]);
  command(root, ["add", "-A"]);
  replaceCopy(root, buildSnapshot(readSource(root)).files);
  edit(root);
  command(root, ["add", "-A"]);
  command(root, ["commit", "-q", "-m", "fixture"]);
  const origin = `${root}-origin.git`;
  t.after(() => rmSync(origin, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q", "--bare", origin]);
  command(root, ["remote", "add", "origin", origin]);
  command(root, ["push", "-q", "-u", "origin", "main"]);
  const pub = publicRepository(t, root);
  const env = { PATH: path, FAKE_GH_STATE: state, UB_SKILLS_REMOTE: pub.bare };
  const read = () => JSON.parse(readFileSync(state, "utf8"));
  const setGh = (change) => writeFileSync(state, JSON.stringify({ ...read(), ...change }));
  return { root, env, gh: read, setGh, pub };
}
