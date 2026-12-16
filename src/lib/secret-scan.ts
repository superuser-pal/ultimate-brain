import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { chmod, lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { promisify } from "node:util";

import type { Warning } from "./command.ts";
import { BrainError } from "./errors.ts";
import { isRecord } from "./input.ts";
import { findSecrets, secretFingerprint } from "./secret-rules.ts";

const exec = promisify(execFile);
const HASH = /^sha256:[0-9a-f]{64}$/;
const HOOK_MARKER = "ultimate_brain_hook=secret-scan";

export const SECRET_SCAN_HOOK = [
  "#!/bin/sh",
  HOOK_MARKER,
  "pass=$(git config --local --get brain.secretScan)",
  "if [ -n \"$pass\" ] && ! git config --local --unset-all brain.secretScan; then pass=; fi",
  "if command -v brain >/dev/null 2>&1; then",
  "  brain secrets scan --brain .",
  "  code=$?",
  "  if [ \"$code\" -eq 0 ]; then",
  "    edited=$(brain skills check --brain . 2>&1 >/dev/null)",
  "    if [ \"$?\" -eq 5 ]; then",
  "      printf '%s\\n' \"$edited\" >&2",
  "      exit 1",
  "    fi",
  "    exit 0",
  "  fi",
  "  if [ \"$code\" -eq 5 ]; then exit 1; fi",
  "  cause=\"brain secrets scan failed with exit $code\"",
  "  fix=\"run npm install -g ultimate-brain, then brain upgrade\"",
  "else",
  "  cause=\"the brain command isn't on PATH here\"",
  "  fix=\"commit from a terminal where brain --version works, or add the folder brain is in to this app's PATH\"",
  "fi",
  "log=\"$(git rev-parse --git-common-dir)/ultimate-brain-scan-passes.log\"",
  "if [ \"$pass\" = pass-once ]; then",
  "  after=$(git rev-parse --verify --quiet --short HEAD || echo none)",
  "  if echo \"$(date -u +%Y-%m-%dT%H:%M:%SZ) after=$after cause=\\\"$cause\\\"\" >>\"$log\"; then",
  "    echo \"The brain's secret scan couldn't run: $cause. You passed this one commit, so it wasn't checked; recorded in $log.\" >&2",
  "    exit 0",
  "  fi",
  "fi",
  "echo \"The brain's secret scan couldn't run, so it stopped this commit: $cause.\" >&2",
  "echo \"Fix it: $fix. Then commit again.\" >&2",
  "echo \"Or pass this one commit unchecked: run git config brain.secretScan pass-once in the brain's folder, then commit again. The pass is recorded in $log.\" >&2",
  "exit 1",
  "",
].join("\n");

const EARLIER_HOOKS = new Set([
  "sha256:5d31ce765969e4ed671a1ae9a7c95bdd9297aacc6daffff086845abe27adf941",
  "sha256:8764251a6c57af181be519249c35a6b9532f28ffbe39911ca597744bee177622",
]);

export interface AddedLine {
  path: string;
  line: number;
  text: string;
}

export interface SecretFinding {
  path: string;
  line: number;
  rule: string;
  fingerprint: string;
}

export interface ScanResult {
  files: number;
  findings: SecretFinding[];
  allowed: number;
}

export async function isGitWorkTree(root: string): Promise<boolean> {
  try {
    return (await exec("git", ["rev-parse", "--is-inside-work-tree"], { cwd: root })).stdout.trim() === "true";
  } catch {
    return false;
  }
}

export async function stagedAddedLines(root: string): Promise<AddedLine[]> {
  const { stdout } = await exec("git", [
    "-c", "core.quotePath=false", "diff", "--cached", "--relative", "-M", "-U0", "--no-color", "--no-ext-diff", "--no-textconv",
    "--src-prefix=a/", "--dst-prefix=b/",
  ], { cwd: root, maxBuffer: 1024 * 1024 * 1024, encoding: "utf8" });
  return parseAddedLines(stdout);
}

export function parseAddedLines(diff: string): AddedLine[] {
  const added: AddedLine[] = [];
  let path: string | null = null;
  let header = false;
  let line = 0;
  for (const raw of diff.split("\n")) {
    if (raw.startsWith("diff --git ")) {
      path = null;
      header = true;
      continue;
    }
    if (header) {
      if (raw.startsWith("+++ ")) {
        const target = raw.slice(4).replace(/\t$/, "");
        path = target === "/dev/null" ? null : withoutPrefix(unquote(target));
        continue;
      }
      if (!raw.startsWith("@@")) continue;
      header = false;
    }
    if (raw.startsWith("@@")) {
      const hunk = /^@@ -\S+ \+(\d+)(?:,\d+)? @@/.exec(raw);
      line = hunk === null ? 0 : Number(hunk[1]);
      continue;
    }
    if (raw.startsWith("+") && path !== null) {
      added.push({ path, line, text: raw.slice(1) });
      line += 1;
    }
  }
  return added;
}

function withoutPrefix(target: string): string {
  return target.startsWith("b/") ? target.slice(2) : target;
}

function unquote(target: string): string {
  if (!target.startsWith("\"") || !target.endsWith("\"") || target.length < 2) return target;
  const bytes: number[] = [];
  const body = target.slice(1, -1);
  const escapes: Record<string, number> = { a: 7, b: 8, t: 9, n: 10, v: 11, f: 12, r: 13, "\"": 34, "\\": 92 };
  for (let index = 0; index < body.length; index += 1) {
    const character = body[index]!;
    if (character !== "\\") {
      bytes.push(...Buffer.from(character, "utf8"));
      continue;
    }
    const next = body[index + 1] ?? "";
    if (/[0-7]/.test(next)) {
      bytes.push(Number.parseInt(body.slice(index + 1, index + 4), 8));
      index += 3;
    } else {
      bytes.push(escapes[next] ?? next.charCodeAt(0));
      index += 1;
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

export function allowedFingerprints(config: Record<string, unknown>): Set<string> {
  const scan = config.secret_scan;
  if (!isRecord(scan) || !Array.isArray(scan.allowed)) return new Set();
  const fingerprints = scan.allowed.map((entry) => (isRecord(entry) && typeof entry.fingerprint === "string" && HASH.test(entry.fingerprint) ? entry.fingerprint : null));
  return fingerprints.includes(null) ? new Set() : new Set(fingerprints as string[]);
}

export function scanAddedLines(lines: readonly AddedLine[], allowed: ReadonlySet<string>): ScanResult {
  const findings: SecretFinding[] = [];
  let passed = 0;
  for (const { path, line, text } of lines) {
    for (const { rule, value } of findSecrets(text)) {
      const fingerprint = secretFingerprint(rule, path, value);
      if (allowed.has(fingerprint)) passed += 1;
      else findings.push({ path, line, rule, fingerprint });
    }
  }
  findings.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line));
  return { files: new Set(lines.map((entry) => entry.path)).size, findings, allowed: passed };
}

export function secretFoundError(findings: readonly SecretFinding[]): BrainError {
  const count = findings.length === 1 ? "1 key or token" : `${findings.length} keys or tokens`;
  const head = `The brain's secret scan stopped this commit: ${count} in what you're committing.`;
  const human = [
    head,
    ...findings.map((finding) => `  ${finding.path}:${finding.line}  ${finding.rule}  ${finding.fingerprint}`),
    "Take the key out of the file, then commit again. A source the brain wrote can't be edited: delete it and capture the message again without the key. If a brain command was making this commit, it has put its files back as they were, so nothing is left to delete: run it again once the key is out of what it read.",
    "If it isn't a key, allow it: brain secrets allow <fingerprint> --reason \"<why>\"",
  ].join("\n");
  return new BrainError("SECRET_FOUND", head, findings, human);
}

const SCAN_STOPPED = "The brain's secret scan couldn't run, so it stopped this commit:";

export function scanStoppedMessage(stderr: string): string | null {
  const start = stderr.indexOf(SCAN_STOPPED);
  return start === -1 ? null : stderr.slice(start).trim().split(/\r?\n/).join(" ");
}

export type HookState = "installed" | "updated" | "unchanged" | "not_installed" | "not_git";
export type HookReason = "hooks_path" | "outer_repo" | "hook_changed" | "hook_exists" | null;

export interface HookResult {
  state: HookState;
  reason: HookReason;
}

export interface HookInstall {
  result: HookResult;
  path: string;
  folder: string;
}

export interface ChangedHook {
  path: string;
  digest: string;
}

type HookFile = "absent" | "current" | "earlier" | "changed" | "other";

const digestOf = (text: string): string => `sha256:${createHash("sha256").update(text).digest("hex")}`;

async function readHook(path: string): Promise<{ file: HookFile; digest: string }> {
  try {
    if (!(await lstat(path)).isFile()) return { file: "other", digest: "" };
    const text = await readFile(path, "utf8");
    const digest = digestOf(text);
    if (text === SECRET_SCAN_HOOK) return { file: "current", digest };
    if (EARLIER_HOOKS.has(digest)) return { file: "earlier", digest };
    return { file: text.split(/\r?\n/).includes(HOOK_MARKER) ? "changed" : "other", digest };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { file: "absent", digest: "" };
  }
}

async function hookPlace(root: string): Promise<{ path: string; folder: string }> {
  const [prefix, path] = (await exec("git", ["rev-parse", "--show-prefix", "--git-path", "hooks/pre-commit"], { cwd: root })).stdout.split(/\r?\n/);
  return { path: path!, folder: prefix === "" ? "." : prefix!.replace(/\/$/, "") };
}

export async function installSecretScanHook(root: string, dryRun: boolean): Promise<HookInstall> {
  if (!(await isGitWorkTree(root))) return { result: { state: "not_git", reason: null }, path: "", folder: "." };
  const { path, folder } = await hookPlace(root);
  const refuse = (reason: HookReason): HookInstall => ({ result: { state: "not_installed", reason }, path, folder });
  if (await hooksPathSet(root)) return refuse("hooks_path");
  if (folder !== ".") return refuse("outer_repo");
  const target = resolve(root, path);
  const { file } = await readHook(target);
  if (file === "changed") return refuse("hook_changed");
  if (file === "other") return refuse("hook_exists");
  if (file === "current") return { result: { state: "unchanged", reason: null }, path, folder };
  if (!dryRun) {
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, SECRET_SCAN_HOOK, { mode: 0o755 });
    await chmod(target, 0o755);
  }
  return { result: { state: file === "earlier" ? "updated" : "installed", reason: null }, path, folder };
}

export async function changedSecretScanHook(root: string): Promise<ChangedHook | null> {
  try {
    const { path, folder } = await hookPlace(root);
    if (folder !== ".") return null;
    const { file, digest } = await readHook(resolve(root, path));
    return file === "changed" && !(await hooksPathSet(root)) ? { path, digest } : null;
  } catch {
    return null;
  }
}

async function hooksPathSet(root: string): Promise<boolean> {
  try {
    return (await exec("git", ["config", "--get", "core.hooksPath"], { cwd: root })).stdout.trim() !== "";
  } catch {
    return false;
  }
}

export function hookWarnings({ result, path, folder }: HookInstall): Warning[] {
  if (result.state !== "not_installed") return [];
  const code = "SECRET_SCAN_NOT_INSTALLED";
  if (result.reason === "hook_changed") return [{ code, message: `The brain's secret scan hook was changed in this clone, so it was left as it is: ${path}. To get this version's hook, delete that file and run brain upgrade.` }];
  const why = result.reason === "hooks_path" ? "Git reads hooks from core.hooksPath"
    : result.reason === "outer_repo" ? "the brain is a folder inside another Git repository"
    : "a pre-commit hook of your own is there";
  return [{ code, message: `The brain's secret scan isn't on in this clone: ${why}. Add this line to that repository's pre-commit hook: brain secrets scan --brain "${folder}" || exit 1` }];
}

export function hookLine({ state }: HookResult): string | null {
  if (state === "unchanged") return "Secret scan: on in this clone.";
  if (state === "installed" || state === "updated") return "Secret scan: on in this clone. From now on a commit also stops when the scan can't run; the message says how to fix it or pass that one commit.";
  return null;
}
