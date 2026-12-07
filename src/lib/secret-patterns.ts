export const SECRET_PATTERNS: readonly RegExp[] = [
  /\bsk-ant-[A-Za-z0-9_-]{20,}/,
  /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}/,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}/,
  /\bgithub_pat_[A-Za-z0-9_]{40,}/,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/,
  /\bAIza[A-Za-z0-9_-]{35}/,
  /\b(?:secret|ntn)_[A-Za-z0-9]{40,}/,
  /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/,
];

export function hasSecret(line: string): boolean {
  return SECRET_PATTERNS.some((pattern) => pattern.test(line));
}
