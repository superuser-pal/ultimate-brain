import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { byteOrder, computeIntegrity, serializeManifest, sha256, validateSnapshot } from "../src/lib/skills-snapshot.ts";
import { parseRange, parseVersion } from "../src/lib/skills-range.ts";

export const DEVELOPMENT_VERSION = "0.0.0-local";
export const SNAPSHOT_NAME = "ultimate-brain-skills";
export const COPY = ".agents/skills";
const SOURCE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKILL_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const PROVENANCE = "skills-provenance";
const ATTRIBUTION = ["LICENSE", "NOTICE.md"];
const SOURCE_PATHS = ["brain", "snapshot.config.json", PROVENANCE];
const MAX = 256 * 1024 * 1024;
const USAGE = "Usage: node --experimental-strip-types scripts/skills-snapshot.mjs build [--commit <ref>] | check [--staged | --commit <ref>]";

export class Refusal extends Error {}

function git(root, args, input) {
  return execFileSync("git", args, { cwd: root, maxBuffer: MAX, input, stdio: ["pipe", "pipe", "pipe"] });
}

function entriesOf(root, input, paths) {
  const raw = input.commit === undefined
    ? git(root, ["ls-files", "-s", "-z", "--", ...paths])
    : git(root, ["ls-tree", "-r", "-z", "--full-tree", input.commit, "--", ...paths]);
  const entries = new Map();
  for (const record of raw.toString("utf8").split("\0").filter(Boolean)) {
    const tab = record.indexOf("\t");
    const fields = record.slice(0, tab).split(" ");
    const path = record.slice(tab + 1);
    const [mode, blob] = input.commit === undefined ? [fields[0], fields[1]] : [fields[0], fields[2]];
    entries.set(path, { mode, blob });
  }
  return entries;
}

function blobs(root, ids) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const out = git(root, ["cat-file", "--batch"], `${unique.join("\n")}\n`);
  const found = new Map();
  let at = 0;
  for (const id of unique) {
    const end = out.indexOf(0x0a, at);
    const header = out.subarray(at, end).toString("utf8").split(" ");
    if (header[1] !== "blob") throw new Refusal(`unreadable blob ${id}`);
    const size = Number(header[2]);
    found.set(id, out.subarray(end + 1, end + 1 + size));
    at = end + 1 + size + 1;
  }
  return found;
}

export function resolveInput(root, { commit } = {}) {
  if (commit === undefined) return {};
  try {
    return { commit: git(root, ["rev-parse", "--verify", `${commit}^{commit}`]).toString("utf8").trim() };
  } catch {
    throw new Refusal(`no commit ${commit}`);
  }
}

function jsonOf(path, bytes) {
  if (bytes === undefined) throw new Refusal(`${path} is missing`);
  try { return JSON.parse(bytes.toString("utf8")); } catch { throw new Refusal(`${path} is not JSON`); }
}

function readConfig(bytes) {
  const config = jsonOf("snapshot.config.json", bytes);
  if (config === null || typeof config !== "object" || Array.isArray(config)) throw new Refusal("snapshot.config.json must be an object");
  const extra = Object.keys(config).filter((key) => key !== "cli" && key !== "linked_repo");
  if (extra.length > 0) throw new Refusal(`snapshot.config.json has unknown keys: ${extra.join(", ")}`);
  if (typeof config.cli !== "string" || parseRange(config.cli) === undefined) throw new Refusal(`snapshot.config.json: cli "${config.cli}" breaks the range grammar`);
  if (!Array.isArray(config.linked_repo) || config.linked_repo.some((name) => typeof name !== "string")) throw new Refusal("snapshot.config.json: linked_repo must be a list of skill names");
  return config;
}

function readPair(path, bytes) {
  const value = jsonOf(path, bytes);
  const keys = Object.keys(value ?? {}).sort().join(",");
  if (keys !== "commit,repository" || !/^https:\/\//.test(value.repository) || !/^[0-9a-f]{40}$/.test(value.commit)) {
    throw new Refusal(`${path} must be { "repository": "https://…", "commit": "<40 hex>" }`);
  }
  return { repository: value.repository, commit: value.commit };
}

export function productRepository(packageJson) {
  const field = packageJson?.repository;
  const url = typeof field === "string" ? field : field?.url;
  const match = /github\.com[/:]([^/\s]+)\/([^/\s]+?)(?:\.git)?$/.exec(url ?? "");
  if (match === null) throw new Refusal("package.json has no GitHub repository");
  return `https://github.com/${match[1]}/${match[2]}`;
}

export function developmentRange(version) {
  const parsed = parseVersion(version ?? "");
  if (parsed === undefined) throw new Refusal(`package.json version "${version}" is not SemVer`);
  return `>=${version} <${parsed.major}.${parsed.minor + 1}.0`;
}

export function readSource(root, input = {}) {
  const entries = entriesOf(root, input, [...SOURCE_PATHS, "package.json"]);
  const contents = blobs(root, [...entries.values()].filter((entry) => entry.mode !== "160000").map((entry) => entry.blob));
  const bytesOf = (path) => { const entry = entries.get(path); return entry === undefined ? undefined : contents.get(entry.blob); };
  const config = readConfig(bytesOf("snapshot.config.json"));
  const upstream = readPair(`${PROVENANCE}/upstream.json`, bytesOf(`${PROVENANCE}/upstream.json`));
  const imported = readPair(`${PROVENANCE}/import.json`, bytesOf(`${PROVENANCE}/import.json`));
  const packageJson = jsonOf("package.json", bytesOf("package.json"));
  const attribution = new Map();
  for (const name of ATTRIBUTION) {
    const bytes = bytesOf(`${PROVENANCE}/${name}`);
    if (bytes === undefined) throw new Refusal(`${PROVENANCE}/${name} is missing`);
    attribution.set(name, bytes);
  }
  const byName = new Map();
  for (const [path, entry] of entries) {
    if (!path.startsWith("brain/")) continue;
    if (entry.mode === "160000") throw new Refusal(`${path}: a submodule can't be part of a snapshot`);
    if (entry.mode === "120000") throw new Refusal(`${path}: a symbolic link can't be part of a snapshot`);
    const rest = path.slice("brain/".length);
    if (!rest.includes("/")) throw new Refusal(`${path}: only skill folders belong directly in brain/`);
    const name = rest.slice(0, rest.indexOf("/"));
    if (!SKILL_NAME.test(name)) throw new Refusal(`brain/${name}: a skill folder name is lowercase kebab-case`);
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push({ path: rest.slice(name.length + 1), content: contents.get(entry.blob) });
  }
  if (byName.size === 0) throw new Refusal("brain/ holds no skills");
  for (const linked of config.linked_repo) if (!byName.has(linked)) throw new Refusal(`snapshot.config.json: linked_repo names ${linked}, which is not a folder in brain/`);
  const skills = [...byName.keys()].sort(byteOrder).map((name) => {
    const files = byName.get(name).sort((a, b) => byteOrder(a.path, b.path));
    if (!files.some((file) => file.path === "SKILL.md")) throw new Refusal(`brain/${name}: no SKILL.md`);
    return { name, targets: config.linked_repo.includes(name) ? ["brain", "linked_repo"] : ["brain"], files };
  });
  return { config, upstream, imported, packageJson, attribution, skills, commit: input.commit };
}

export function buildSnapshot(source, meta = {}) {
  const skills = source.skills.map((skill) => ({
    name: skill.name,
    targets: skill.targets,
    files: skill.files.map((file) => ({ path: file.path, sha256: sha256(file.content), bytes: file.content.length })),
  }));
  const manifest = {
    format: 1,
    name: SNAPSHOT_NAME,
    version: meta.version ?? DEVELOPMENT_VERSION,
    cli: meta.cli ?? developmentRange(source.packageJson.version),
    source: meta.source ?? source.imported,
    upstream: source.upstream,
    integrity: computeIntegrity(skills),
    skills,
  };
  const files = new Map([["snapshot.json", Buffer.from(serializeManifest(manifest), "utf8")]]);
  for (const [name, bytes] of source.attribution) files.set(name, bytes);
  for (const skill of source.skills) for (const file of skill.files) files.set(`${skill.name}/${file.path}`, file.content);
  return { manifest, files };
}

export function releaseMeta(source, { version, commit }) {
  if (parseVersion(version ?? "") === undefined || version === DEVELOPMENT_VERSION) throw new Refusal(`skills version "${version}" can't be released`);
  return { version, cli: source.config.cli, source: { repository: productRepository(source.packageJson), commit } };
}

export function writeFolder(folder, files) {
  mkdirSync(folder, { recursive: true });
  for (const [path, bytes] of files) {
    const target = join(folder, ...path.split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
}

export function replaceCopy(root, files) {
  const folder = join(root, ...COPY.split("/"));
  const fresh = `${folder}.new`;
  const old = `${folder}.old`;
  if (!existsSync(folder) && existsSync(old)) renameSync(old, folder);
  rmSync(fresh, { recursive: true, force: true });
  rmSync(old, { recursive: true, force: true });
  writeFolder(fresh, files);
  if (existsSync(folder)) renameSync(folder, old);
  renameSync(fresh, folder);
  rmSync(old, { recursive: true, force: true });
}

function unstaged(root) {
  const changed = git(root, ["diff", "--name-only", "-z", "--", ...SOURCE_PATHS]).toString("utf8").split("\0").filter(Boolean);
  const untracked = git(root, ["ls-files", "--others", "--exclude-standard", "-z", "--", ...SOURCE_PATHS]).toString("utf8").split("\0").filter(Boolean);
  const paths = [...changed, ...untracked];
  try {
    const staged = JSON.parse(git(root, ["show", ":package.json"]).toString("utf8")).version;
    const working = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
    if (staged !== working) paths.push("package.json");
  } catch {
    paths.push("package.json");
  }
  return paths.sort(byteOrder)[0];
}

function copyFromGit(root, input, work) {
  const entries = entriesOf(root, input, [COPY]);
  const contents = blobs(root, [...entries.values()].filter((entry) => entry.mode !== "160000").map((entry) => entry.blob));
  for (const [path, entry] of entries) {
    if (entry.mode === "160000" || entry.mode === "120000") return `not-a-file: ${path.slice(COPY.length + 1)}`;
    const target = join(work, ...path.slice(COPY.length + 1).split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, contents.get(entry.blob));
  }
  return null;
}

const MANIFEST_FIELDS = ["format", "name", "version", "cli", "source", "upstream", "integrity", "skills"];

function differingField(actual, expected) {
  return MANIFEST_FIELDS.find((field) => JSON.stringify(actual[field]) !== JSON.stringify(expected[field]));
}

export function expectedFor(source, actual) {
  if (actual.version === DEVELOPMENT_VERSION) return { built: buildSnapshot(source) };
  const repository = productRepository(source.packageJson);
  if (actual.cli !== source.config.cli) return { reason: "manifest differs: cli" };
  if (actual.source?.repository !== repository || !/^[0-9a-f]{40}$/.test(actual.source?.commit ?? "")) return { reason: "manifest differs: source" };
  return { built: buildSnapshot(source, { version: actual.version, cli: actual.cli, source: { repository, commit: actual.source.commit } }) };
}

export function compareCopy(source, folder) {
  const check = validateSnapshot(folder);
  if (check.reason !== null) return check.reason;
  const expected = expectedFor(source, check.manifest);
  if (expected.reason !== undefined) return expected.reason;
  const field = differingField(check.manifest, expected.built.manifest);
  if (field !== undefined) return `manifest differs: ${field}`;
  const actual = new Map();
  const visit = (relative) => {
    const full = join(folder, ...(relative === "" ? [] : relative.split("/")));
    for (const entry of readdirSync(full, { withFileTypes: true })) {
      const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
      if (entry.isDirectory()) visit(path);
      else actual.set(path, readFileSync(join(full, entry.name)));
    }
  };
  visit("");
  const wanted = expected.built.files;
  const missing = [...wanted.keys()].filter((path) => !actual.has(path)).sort(byteOrder);
  if (missing.length > 0) return `missing: ${missing[0]}`;
  const extra = [...actual.keys()].filter((path) => !wanted.has(path)).sort(byteOrder);
  if (extra.length > 0) return `extra: ${extra[0]}`;
  const changed = [...wanted.keys()].filter((path) => !wanted.get(path).equals(actual.get(path))).sort(byteOrder);
  if (changed.length > 0) return `changed: ${changed[0]}`;
  return null;
}

export function checkCopy(root, { staged = false, commit } = {}) {
  let source;
  let input;
  try {
    input = staged ? {} : resolveInput(root, { commit });
    source = readSource(root, input);
  } catch (error) {
    if (error instanceof Refusal) return { reason: error.message };
    throw error;
  }
  if (!staged && commit === undefined) {
    const path = unstaged(root);
    if (path !== undefined) return { reason: `unstaged: ${path}` };
    const folder = join(root, ...COPY.split("/"));
    return { reason: compareCopy(source, folder), version: validateSnapshot(folder).manifest?.version };
  }
  const work = mkdtempSync(join(tmpdir(), "ub-skills-copy-"));
  try {
    const listed = copyFromGit(root, input, work);
    return { reason: listed ?? compareCopy(source, work), version: validateSnapshot(work).manifest?.version };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

export const checkMessage = (reason) => `.agents/skills is not the build of brain/ (${reason}). Skills are written in brain/<name>/: stage your change, then run npm run skills`;

function parse(args) {
  const [mode, ...rest] = args;
  const options = {};
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index];
    if (arg === "--commit" && options.commit === undefined && rest[index + 1] !== undefined && !rest[index + 1].startsWith("--")) options.commit = rest[++index];
    else if (arg === "--staged" && mode === "check" && !options.staged) options.staged = true;
    else return undefined;
  }
  if (!["build", "check"].includes(mode) || (options.staged && options.commit !== undefined)) return undefined;
  return { mode, ...options };
}

function main(args) {
  const root = resolve(process.env.UB_ROOT ?? SOURCE);
  const options = parse(args);
  if (options === undefined) {
    process.stderr.write(`${USAGE}\n`);
    process.exitCode = 2;
    return;
  }
  if (options.mode === "check") {
    const { reason, version } = checkCopy(root, options);
    if (reason !== null) {
      process.stderr.write(`${checkMessage(reason)}\n`);
      process.exitCode = 1;
      return;
    }
    process.stderr.write(`skills OK: ${SNAPSHOT_NAME} ${version}\n`);
    return;
  }
  try {
    const source = readSource(root, resolveInput(root, { commit: options.commit }));
    const built = buildSnapshot(source);
    replaceCopy(root, built.files);
    process.stdout.write(`built ${SNAPSHOT_NAME} ${DEVELOPMENT_VERSION} (${built.manifest.integrity}): ${built.manifest.skills.length} skills\n`);
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    process.stderr.write(`skills-snapshot: ${error.message}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
