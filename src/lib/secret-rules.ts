import { createHash } from "node:crypto";

export interface SecretRule {
  readonly id: string;
  readonly pattern: RegExp;
}

export const SECRET_RULES: readonly SecretRule[] = [
  { id: "private-key", pattern: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/g },
  { id: "aws-access-key", pattern: /\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}\b/g },
  { id: "github-token", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})/g },
  { id: "gitlab-token", pattern: /\bglpat-[A-Za-z0-9_-]{20}(?![A-Za-z0-9_-])/g },
  { id: "anthropic-key", pattern: /\bsk-ant-[a-z]+[0-9]{2}-[A-Za-z0-9_-]{40,}/g },
  { id: "openai-key", pattern: /\bsk-(?:(?:proj|svcacct|admin)-[A-Za-z0-9_-]{40,}|[A-Za-z0-9]{48}\b)/g },
  { id: "slack-token", pattern: /\bxox[bpaors]-[A-Za-z0-9-]{10,}/g },
  { id: "slack-webhook", pattern: /https:\/\/hooks\.slack\.com\/(?:services|workflows|triggers)\/[A-Za-z0-9/+]{20,}/g },
  { id: "google-api-key", pattern: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/g },
  { id: "stripe-key", pattern: /\b[rs]k_(?:live|test)_[0-9A-Za-z]{20,}/g },
  { id: "sendgrid-key", pattern: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/g },
  { id: "notion-token", pattern: /\b(?:ntn_[0-9A-Za-z]{40,}|secret_[0-9A-Za-z]{43}\b)/g },
  { id: "npm-token", pattern: /\bnpm_[A-Za-z0-9]{36}\b/g },
];

export interface SecretMatch {
  readonly rule: string;
  readonly value: string;
}

export function findSecrets(line: string): SecretMatch[] {
  const matches: SecretMatch[] = [];
  for (const { id, pattern } of SECRET_RULES) {
    for (const match of line.matchAll(pattern)) matches.push({ rule: id, value: match[0] });
  }
  return matches;
}

export function secretFingerprint(rule: string, path: string, value: string): string {
  return `sha256:${createHash("sha256").update(`${rule}\n${path}\n${value}`, "utf8").digest("hex")}`;
}
