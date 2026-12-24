import type { Command } from "../lib/command.ts";
import { BrainError } from "../lib/errors.ts";
import { atomicWriteFile } from "../lib/fs-safe.ts";
import { isRecord } from "../lib/input.ts";
import { describeErrors, loadSchemas } from "../lib/schemas.ts";
import { allowedFingerprints, isGitWorkTree, scanAddedLines, secretFoundError, stagedAddedLines } from "../lib/secret-scan.ts";
import { secretScanTexts } from "../text/access.ts";

const FINGERPRINT = /^sha256:[0-9a-f]{64}$/;

const scanCommand: Command = {
  name: "secrets scan",
  usage: "brain secrets scan [--json]",
  summary: "Refuse a commit whose staged changes add a key or token.",
  options: {},
  maxPositionals: 0,
  needsBrain: true,
  allowInvalidBrainConfig: true,
  async run({ brain }) {
    const root = brain!.root;
    if (!(await isGitWorkTree(root))) throw new BrainError("BRAIN_NOT_GIT", secretScanTexts().notGit);
    const result = scanAddedLines(await stagedAddedLines(root), allowedFingerprints(brain!.config));
    if (result.findings.length > 0) throw secretFoundError(result.findings);
    return { data: result, human: "" };
  },
};

const allowCommand: Command = {
  name: "secrets allow",
  usage: "brain secrets allow <fingerprint> --reason \"<why>\" [--json]",
  summary: "Allow a finding of the secret scan that isn't a key, by its fingerprint, with a reason.",
  options: { reason: "string" },
  maxPositionals: 1,
  needsBrain: true,
  async run({ args, brain, now }) {
    const [fingerprint] = args.positionals;
    const reason = typeof args.options.reason === "string" ? args.options.reason.trim() : "";
    if (fingerprint === undefined || !FINGERPRINT.test(fingerprint)) throw new BrainError("USAGE", "brain secrets allow needs a finding's fingerprint: sha256: and 64 lowercase hex digits");
    if (reason.length === 0 || reason.length > 200) throw new BrainError("USAGE", "brain secrets allow needs --reason, 1 to 200 characters: why it isn't a key");
    const at = `${now.toISOString().slice(0, 19)}Z`;
    const config = brain!.config;
    const scan = isRecord(config.secret_scan) ? config.secret_scan : {};
    const kept = Array.isArray(scan.allowed) ? scan.allowed.filter((entry) => !(isRecord(entry) && entry.fingerprint === fingerprint)) : [];
    const next = { ...config, secret_scan: { ...scan, allowed: [...kept, { fingerprint, reason, at }] } };
    const schemas = loadSchemas();
    if (!schemas.brain(next)) throw new BrainError("BRAIN_CONFIG_INVALID", `brain.json would be invalid: ${describeErrors(schemas.brain.errors).join("; ")}`);
    await atomicWriteFile(brain!.root, "brain.json", `${JSON.stringify(next, null, 2)}\n`);
    return { data: { fingerprint, reason, at }, human: secretScanTexts().allowed(fingerprint) };
  },
};

export const SECRETS_COMMANDS: readonly Command[] = [scanCommand, allowCommand];
