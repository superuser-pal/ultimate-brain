import { execFile } from "node:child_process";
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
  "if ! command -v brain >/dev/null 2>&1; then",
  "  echo \"The brain's secret scan didn't run: the brain command isn't on PATH here. Run brain upgrade in a terminal where it is.\" >&2",
  "  exit 0",
  "fi",
  "brain secrets scan --brain .",
  "code=$?",
  "if [ \"$code\" -eq 5 ]; then exit 1; fi",
  "if [ \"$code\" -ne 0 ]; then",
  "  echo \"The brain's secret scan couldn't run (exit $code), so this commit wasn't checked. Run brain upgrade.\" >&2",
  "fi",
  "exit 0",
  "",
].join("\n");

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

export type HookState = "installed" | "updated" | "unchanged" | "not_installed" | "not_git";
export type HookReason = "hooks_path" | "hook_exists" | null;

export interface HookResult {
  state: HookState;
  reason: HookReason;
}

export async function installSecretScanHook(root: string, dryRun: boolean): Promise<HookResult> {
  if (!(await isGitWorkTree(root))) return { state: "not_git", reason: null };
  if (await hooksPathSet(root)) return { state: "not_installed", reason: "hooks_path" };
  const relative = (await exec("git", ["rev-parse", "--git-path", "hooks/pre-commit"], { cwd: root })).stdout.trim();
  const path = resolve(root, relative);
  let state: HookState;
  try {
    const stats = await lstat(path);
    if (!stats.isFile()) return { state: "not_installed", reason: "hook_exists" };
    const current = await readFile(path, "utf8");
    if (current === SECRET_SCAN_HOOK) return { state: "unchanged", reason: null };
    if (!current.split(/\r?\n/).includes(HOOK_MARKER)) return { state: "not_installed", reason: "hook_exists" };
    state = "updated";
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    state = "installed";
  }
  if (!dryRun) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, SECRET_SCAN_HOOK, { mode: 0o755 });
    await chmod(path, 0o755);
  }
  return { state, reason: null };
}

async function hooksPathSet(root: string): Promise<boolean> {
  try {
    return (await exec("git", ["config", "--get", "core.hooksPath"], { cwd: root })).stdout.trim() !== "";
  } catch {
    return false;
  }
}

export function hookWarnings(result: HookResult): Warning[] {
  if (result.state !== "not_installed") return [];
  const why = result.reason === "hooks_path" ? "Git reads hooks from core.hooksPath" : "a pre-commit hook of your own is there";
  return [{ code: "SECRET_SCAN_NOT_INSTALLED", message: `The brain's secret scan isn't on in this clone: ${why}. Add these lines to that pre-commit hook: brain secrets scan --brain . ; [ $? -ne 5 ] || exit 1` }];
}

export function hookLine(result: HookResult): string | null {
  if (result.state === "installed" || result.state === "updated" || result.state === "unchanged") return "Secret scan: on in this clone.";
  return null;
}
