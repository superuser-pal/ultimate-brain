import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { parseFrontmatter } from "./skills-style.mjs";
import { buildSnapshot, checkCopy, readSource, releaseMeta, Refusal, writeFolder } from "./skills-snapshot.mjs";
import { comparePrecedence, parseVersion, satisfies } from "../src/lib/skills-range.ts";
import { validateSnapshot } from "../src/lib/skills-snapshot.ts";

export const PUBLIC_NAME = "ultimate-brain-skills";
const TAG = /^brain-v(.+)$/;
const NOTE_LINES = { integrity: /^Integrity: (sha256-[0-9a-f]{64})$/m, tarball: /^Tarball-SHA256: ([0-9a-f]{64})$/m, cli: /^CLI: (.+)$/m };

const core = (version) => version.split("-")[0];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const highest = (versions) => [...versions].sort(comparePrecedence).at(-1);

function bump(version, kind) {
  const parsed = parseVersion(version);
  if (kind === "major") return `${parsed.major + 1}.0.0`;
  if (kind === "minor") return `${parsed.major}.${parsed.minor + 1}.0`;
  return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
}

export function changeKind(base, built) {
  if (base.names.some((name) => !built.names.includes(name))) return "major";
  if (built.names.some((name) => !base.names.includes(name)) || base.cli !== built.cli) return "minor";
  return "patch";
}

export function chooseVersion({ productVersion, releases, base, built }) {
  const published = releases.map((release) => release.version);
  const bumped = base === null ? "1.0.0" : bump(base.version, changeKind(base, built));
  const target = highest([bumped, ...releases.filter((release) => release.prerelease).map((release) => core(release.version))]);
  let version = target;
  if (productVersion.includes("-")) {
    const numbers = published.map((value) => new RegExp(`^${target.replaceAll(".", "\\.")}-rc\\.(\\d+)$`).exec(value)?.[1]).filter(Boolean).map(Number);
    version = `${target}-rc.${Math.max(0, ...numbers) + 1}`;
  }
  const above = published.filter((value) => comparePrecedence(value, version) >= 0).sort(comparePrecedence).at(-1);
  if (above !== undefined) throw new Refusal(`skills version ${version} is not above brain-v${above}`);
  return version;
}

export function nameClashes(operational, general) {
  const names = new Set(operational);
  const clashes = [];
  for (const skill of [...general].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const folder = skill.path.split("/").at(-2);
    for (const name of new Set([folder, skill.name].filter(Boolean))) {
      if (names.has(name)) clashes.push(`general skill ${skill.path} takes the operational name ${name}`);
    }
  }
  return clashes;
}

export function releaseNotes({ productVersion, sourceCommit, manifest, tarballSha }) {
  return [
    `Ultimate Brain's operational skills, published by the product release ${productVersion}.`,
    "",
    `Product: ultimate-brain ${productVersion} at ${sourceCommit}`,
    `Integrity: ${manifest.integrity}`,
    `Tarball-SHA256: ${tarballSha}`,
    `CLI: ${manifest.cli}`,
    "",
  ].join("\n");
}

function noteValues(body) {
  return Object.fromEntries(Object.entries(NOTE_LINES).map(([key, pattern]) => [key, pattern.exec((body ?? "").replace(/\r\n?/g, "\n"))?.[1]]));
}

export function publicReleases(list) {
  return list.flatMap((release) => {
    const version = TAG.exec(release.tag_name ?? "")?.[1];
    if (version === undefined || parseVersion(version) === undefined || release.draft) return [];
    return [{ version, prerelease: version.includes("-"), body: release.body ?? "", assets: (release.assets ?? []).map((asset) => asset.name) }];
  });
}

export function recordDir(gitDir, productVersion) {
  return join(gitDir, "ub-release", productVersion);
}

function git(cwd, args, options = {}) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"], ...options }).trim();
}

function publicCommit({ dir, remote, files, identity, timestamp, tag, message }) {
  const repo = join(dir, "public.git");
  rmSync(repo, { recursive: true, force: true });
  git(dir, ["init", "--quiet", "--bare", repo]);
  git(repo, ["fetch", "--quiet", "--depth", "1", remote, "+refs/heads/main:refs/remotes/public/main"]);
  const parent = git(repo, ["rev-parse", "refs/remotes/public/main"]);
  const env = { ...process.env, GIT_INDEX_FILE: join(dir, "public.index") };
  rmSync(env.GIT_INDEX_FILE, { force: true });
  git(repo, ["read-tree", parent], { env });
  git(repo, ["rm", "-r", "--cached", "--quiet", "--ignore-unmatch", "--", "brain"], { env });
  for (const [path, bytes] of files) {
    const blob = git(repo, ["hash-object", "-w", "--stdin"], { input: bytes });
    git(repo, ["update-index", "--add", "--cacheinfo", `100644,${blob},${path}`], { env });
  }
  const tree = git(repo, ["write-tree"], { env });
  const who = { GIT_AUTHOR_NAME: identity.name, GIT_AUTHOR_EMAIL: identity.email, GIT_AUTHOR_DATE: timestamp, GIT_COMMITTER_NAME: identity.name, GIT_COMMITTER_EMAIL: identity.email, GIT_COMMITTER_DATE: timestamp };
  const commit = git(repo, ["commit-tree", tree, "-p", parent, "-m", message], { env: { ...process.env, ...who } });
  git(repo, ["tag", "-a", "-f", tag, commit, "-m", message], { env: { ...process.env, ...who } });
  return { parent, commit };
}

function publicFiles(source, root) {
  const files = new Map();
  for (const skill of source.skills) for (const file of skill.files) files.set(`brain/${skill.name}/${file.path}`, file.content);
  files.set("snapshot.config.json", readFileSync(join(root, "snapshot.config.json")));
  for (const [name, bytes] of source.attribution) files.set(name, bytes);
  return files;
}

export async function prepareSkills({ root, gitDir, productVersion, head, io, identity, timestamp }) {
  const copy = checkCopy(root, { commit: head });
  if (copy.reason !== null) return { problems: [`skills copy: ${copy.reason}`] };
  const source = readSource(root, { commit: head });
  if (!satisfies(productVersion, source.config.cli)) return { problems: [`skills range ${source.config.cli} excludes ${productVersion}: set snapshot.config.json`] };
  let releases;
  let general;
  let base = null;
  try {
    releases = publicReleases(await io.releases());
    const stable = highest(releases.filter((release) => !release.prerelease).map((release) => release.version));
    if (stable !== undefined) {
      const notes = noteValues(releases.find((release) => release.version === stable).body);
      base = { version: stable, names: await io.skillNames(`brain-v${stable}`), cli: notes.cli };
    }
    general = await io.generalSkills();
  } catch (error) {
    if (error instanceof Refusal) return { problems: [error.message] };
    return { problems: [`public skills releases unreadable (${error.message.split("\n")[0]})`] };
  }
  const names = source.skills.map((skill) => skill.name);
  let version;
  try {
    version = chooseVersion({ productVersion, releases, base, built: { names, cli: source.config.cli } });
  } catch (error) {
    if (error instanceof Refusal) return { problems: [error.message] };
    throw error;
  }
  const clashes = nameClashes(names, general);
  if (clashes.length > 0) return { problems: clashes };
  const built = buildSnapshot(source, releaseMeta(source, { version, commit: head }));
  const dir = recordDir(gitDir, productVersion);
  rmSync(dir, { recursive: true, force: true });
  const snapshot = join(dir, "snapshot");
  writeFolder(snapshot, built.files);
  const invalid = validateSnapshot(snapshot).reason;
  if (invalid !== null) return { problems: [`the release copy is invalid (${invalid})`] };
  const tarball = join(dir, `${PUBLIC_NAME}-${version}.tar.gz`);
  execFileSync("tar", ["-czf", tarball, "-C", snapshot, ...readdirSync(snapshot).sort()]);
  const tarballSha = sha256(readFileSync(tarball));
  const tag = `brain-v${version}`;
  const message = `ultimate-brain ${productVersion}: the skills of ${head}`;
  let target;
  try {
    target = publicCommit({ dir, remote: io.remote, files: publicFiles(source, root), identity, timestamp, tag, message });
  } catch (error) {
    return { problems: [`public skills repository unreadable (${String(error.stderr || error.message).trim().split("\n")[0]})`] };
  }
  const record = {
    product: productVersion, source: head, skills: version, integrity: built.manifest.integrity, cli: built.manifest.cli,
    tarball: { name: `${PUBLIC_NAME}-${version}.tar.gz`, sha256: tarballSha }, tag, target: target.commit, parent: target.parent, timestamp, identity,
    notes: releaseNotes({ productVersion, sourceCommit: head, manifest: built.manifest, tarballSha }),
  };
  writeFileSync(join(dir, "record.json"), `${JSON.stringify(record, null, 2)}\n`);
  return { problems: [], record, dir, files: built.files, line: `Skills: ${PUBLIC_NAME} ${version} (${built.manifest.integrity})` };
}

export function readRecord(dir) {
  const path = join(dir, "record.json");
  if (!existsSync(path)) throw new Refusal(`no prepared skills release at ${path}`);
  const record = JSON.parse(readFileSync(path, "utf8"));
  const tarball = join(dir, record.tarball.name);
  if (!existsSync(tarball) || sha256(readFileSync(tarball)) !== record.tarball.sha256) throw new Refusal(`the prepared tarball ${record.tarball.name} is missing or changed`);
  return { record, tarball };
}

export async function publishSkills({ dir, io }) {
  const { record, tarball } = readRecord(dir);
  const steps = [];
  const conflict = (message) => ({ complete: false, steps, conflict: message, missing: [] });
  const tagged = await io.publicTag(record.tag);
  if (tagged === null) {
    await io.pushTag({ repo: join(dir, "public.git"), tag: record.tag });
    steps.push(`pushed ${record.tag}`);
  } else if (tagged !== record.target) return conflict(`public tag ${record.tag} points to ${tagged}, not ${record.target}`);
  const release = await io.release(record.tag);
  if (release === null) {
    await io.createRelease({ tag: record.tag, notes: record.notes, prerelease: record.skills.includes("-"), asset: tarball });
    steps.push(`released ${record.tag}`);
  } else {
    const seen = noteValues(release.body);
    for (const [key, wanted] of [["integrity", record.integrity], ["tarball", record.tarball.sha256], ["cli", record.cli]]) {
      if (seen[key] !== wanted) return conflict(`public release ${record.tag} has another ${{ integrity: "Integrity:", tarball: "Tarball-SHA256:", cli: "CLI:" }[key]} line`);
    }
    if (!release.assets.includes(record.tarball.name)) {
      await io.uploadAsset({ tag: record.tag, asset: tarball });
      steps.push(`uploaded ${record.tarball.name}`);
    }
  }
  const missing = [];
  if (!(await io.npmHas(record.product))) missing.push(`npm ${io.packageName}@${record.product}`);
  if (!(await io.productTag(`v${record.product}`))) missing.push(`product tag v${record.product} on origin`);
  if ((await io.publicTag(record.tag)) !== record.target) missing.push(`public tag ${record.tag}`);
  const after = await io.release(record.tag);
  if (after === null || !after.assets.includes(record.tarball.name)) missing.push(`public release ${record.tag} with ${record.tarball.name}`);
  return { complete: missing.length === 0, steps, missing, record };
}

export function ghIo({ product, packageName, run, remote }) {
  const owner = product.split("/")[0];
  const repo = `${owner}/${PUBLIC_NAME}`;
  const api = (path) => {
    const result = run("gh", ["api", path]);
    if (!result.ok) {
      if (/HTTP 404|Not Found/.test(result.message)) return null;
      throw new Error(result.message);
    }
    return JSON.parse(result.stdout);
  };
  const decode = (content) => Buffer.from(content ?? "", "base64").toString("utf8");
  return {
    packageName,
    remote: remote ?? `https://github.com/${repo}.git`,
    async releases() {
      const result = run("gh", ["api", "--paginate", "--slurp", `repos/${repo}/releases?per_page=100`]);
      if (!result.ok) throw new Error(result.message);
      return JSON.parse(result.stdout).flat();
    },
    async skillNames(tag) {
      const listing = api(`repos/${repo}/contents/brain?ref=${encodeURIComponent(tag)}`);
      if (listing === null) throw new Error(`no brain/ at ${tag}`);
      return listing.filter((entry) => entry.type === "dir").map((entry) => entry.name).sort();
    },
    async generalSkills() {
      const tree = api(`repos/${repo}/git/trees/main?recursive=1`);
      if (tree === null) throw new Error(`no main in ${repo}`);
      if (tree.truncated) throw new Error(`the tree of ${repo} is truncated`);
      const skills = [];
      for (const entry of tree.tree.filter((item) => item.type === "blob" && item.path.endsWith("/SKILL.md") && !item.path.startsWith("brain/"))) {
        let name;
        try { name = parseFrontmatter(decode(api(`repos/${repo}/git/blobs/${entry.sha}`)?.content)).attributes.name; } catch {}
        if (typeof name !== "string" || name === "") throw new Refusal(`general skill ${entry.path} has no readable name`);
        skills.push({ path: entry.path, name });
      }
      return skills;
    },
    async publicTag(tag) {
      const result = run("git", ["ls-remote", this.remote, `refs/tags/${tag}^{}`, `refs/tags/${tag}`]);
      if (!result.ok) throw new Error(result.message);
      const lines = result.stdout.split("\n").filter(Boolean).map((line) => line.split("\t"));
      return (lines.find(([, ref]) => ref.endsWith("^{}")) ?? lines[0])?.[0] ?? null;
    },
    async pushTag({ repo: local, tag }) {
      const result = run("git", ["-C", local, "push", "--quiet", this.remote, `refs/tags/${tag}:refs/tags/${tag}`]);
      if (!result.ok) throw new Error(result.message);
    },
    async release(tag) {
      const value = api(`repos/${repo}/releases/tags/${encodeURIComponent(tag)}`);
      return value === null ? null : { body: value.body ?? "", assets: (value.assets ?? []).map((asset) => asset.name) };
    },
    async createRelease({ tag, notes, prerelease, asset }) {
      const result = run("gh", ["release", "create", tag, asset, "--repo", repo, "--verify-tag", "--title", tag, "--notes", notes, ...(prerelease ? ["--prerelease"] : [])]);
      if (!result.ok) throw new Error(result.message);
    },
    async uploadAsset({ tag, asset }) {
      const result = run("gh", ["release", "upload", tag, asset, "--repo", repo]);
      if (!result.ok) throw new Error(result.message);
    },
    async npmHas(version) {
      return run("npm", ["view", `${packageName}@${version}`, "version"]).stdout === version;
    },
    async productTag(tag) {
      const result = run("git", ["ls-remote", "--tags", "origin", `refs/tags/${tag}`]);
      return result.ok && result.stdout !== "";
    },
  };
}
