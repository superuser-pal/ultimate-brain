import { execFile, spawn } from "node:child_process";
import { join } from "node:path";

import { brainLabel } from "./weekly-state.ts";

export const TOKEN_NAME = "claude-token";
export const TOKEN_SERVICE = "eu.ultimate-brain.claude-token";
export const TOKEN_LABEL = "Ultimate Brain: scheduled Claude Code runs";
const SECURITY = "/usr/bin/security";
const NOT_FOUND = 44;

export interface StoreItem {
  service: string;
  account: string;
  target: string;
  label: string;
  secret?: SecretKind;
}

export interface SecretKind {
  name: string;
  service: string;
  label: string;
  guide: { darwin: string; win32: string };
  windowsPrompt: string;
  rules: readonly { problem: string; pattern: string }[];
}

export interface Refusal {
  reason: string;
  details?: Record<string, unknown>;
}

export type Confirm = (value: string) => Promise<Refusal | null>;

export type Presence = "saved" | "missing" | "unavailable";
export type Removal = true | false | "refused";

export type TokenProblem = "empty" | "characters" | "api-key" | "too-short";

export interface PromptResult {
  problem: string | null;
  details?: Record<string, unknown>;
  copyLeft: string | null;
}

export interface SecureStore {
  readonly available: boolean;
  prompt(item: StoreItem, confirm?: Confirm): Promise<PromptResult>;
  save?(item: StoreItem, value: string): Promise<void>;
  read(item: StoreItem): Promise<string | null>;
  presence(item: StoreItem): Promise<Presence>;
  remove(item: StoreItem): Promise<{ removed: Removal; message: string }>;
}

export function tokenItem(root: string): StoreItem {
  return secretItem(root, CLAUDE_TOKEN);
}

export function secretItem(root: string, secret: SecretKind): StoreItem {
  const account = brainLabel(root);
  return { service: secret.service, account, target: `eu.ultimate-brain/${secret.name}/${account}`, label: secret.label, secret };
}

export function systemStore(platform: "darwin" | "win32" | "other", env: NodeJS.ProcessEnv = process.env): SecureStore {
  switch (platform) {
    case "darwin": return keychain();
    case "win32": return credentialManager(env);
    default: return noStore();
  }
}

export function noStore(): SecureStore {
  return {
    available: false,
    async prompt() { throw new Error("no secure store on this system"); },
    async read() { return null; },
    async presence() { return "unavailable"; },
    async remove() { return { removed: false, message: "" }; },
  };
}

interface Ran { code: number; stdout: string; stderr: string }

export interface StoreProcess {
  say(text: string): void;
  interactive(file: string, args: readonly string[]): Promise<number>;
  run(file: string, args: readonly string[], options?: { input?: string }): Promise<Ran>;
}

const SYSTEM_PROCESS: StoreProcess = { say: (text) => { process.stderr.write(text); }, interactive, run };
const STILL_IN_USE = "A sign-in you saved before is still the one in use";
const NOTION_STILL_IN_USE = "A token you saved before is still the one in use";

const isNotion = (item?: StoreItem) => item?.secret !== undefined && item.secret.name !== TOKEN_NAME;
const commandOf = (item?: StoreItem) => isNotion(item) ? "brain notion token" : "brain schedule token";
export const stillInUse = (item?: StoreItem) => isNotion(item) ? NOTION_STILL_IN_USE : STILL_IN_USE;
const unconfirmed = (item: StoreItem, store: string) => isNotion(item)
  ? `The ${store} didn't confirm the new token, so it isn't known which one is in use. Run brain notion token set again`
  : `The ${store} didn't confirm the new sign-in, so it isn't known which one is in use. Run brain schedule token set again`;

export class SignInUnconfirmed extends Error {}

export const copyLeftMessage = (left: string, item?: StoreItem): string =>
  `A copy of what you pasted may still be in the ${left.includes("/") ? "Credential Manager" : "Keychain"}, as ${left}: the next ${commandOf(item)} set or ${commandOf(item)} remove deletes it`;

function run(file: string, args: readonly string[], options: { input?: string } = {}): Promise<Ran> {
  return new Promise((resolve) => {
    const child = execFile(file, [...args], { encoding: "utf8", windowsHide: true, maxBuffer: 1 << 20 }, (error, stdout, stderr) => {
      const code = error === null ? 0 : typeof (error as NodeJS.ErrnoException & { code?: unknown }).code === "number" ? (error as unknown as { code: number }).code : 1;
      resolve({ code, stdout: String(stdout), stderr: String(stderr) });
    });
    if (options.input !== undefined) {
      child.stdin?.on("error", () => undefined);
      child.stdin?.end(options.input);
    }
  });
}

function interactive(file: string, args: readonly string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, [...args], { stdio: "inherit", windowsHide: false });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

export function keychainArgs(item: StoreItem): { prompt: string[]; read: string[]; presence: string[]; remove: string[] } {
  const who = ["-s", item.service, "-a", item.account];
  return {
    prompt: ["add-generic-password", "-U", ...who, "-l", item.label, "-w"],
    read: ["find-generic-password", ...who, "-w"],
    presence: ["find-generic-password", ...who],
    remove: ["delete-generic-password", ...who],
  };
}

export function checkedItem(item: StoreItem): StoreItem {
  const name = item.secret?.name ?? TOKEN_NAME;
  return { ...item, service: `${item.service}.new`, target: item.target.replace(`/${name}/`, `/${name}.new/`), label: `${item.label} (being checked)` };
}

const WHAT_TO_PASTE = "Paste the token that claude setup-token printed: all of it, on one line. It is not your computer's password.\n";
const WINDOWS_PROMPT = "Paste the token from claude setup-token";

export const PASTE_GUIDE = {
  darwin: `${WHAT_TO_PASTE}macOS asks for it twice and calls it a password: first "password data for new item", then "retype password for new item".\nNothing shows while you paste. Paste it and press Enter, then paste it again and press Enter.\n`,
  win32: `${WHAT_TO_PASTE}Windows asks for it once: "${WINDOWS_PROMPT}".\nOnly asterisks show while you paste. Paste it and press Enter.\n`,
} as const;

const NOT_A_TOKEN: readonly { problem: TokenProblem; pattern: string }[] = [
  { problem: "empty", pattern: "^$" },
  { problem: "characters", pattern: "[^A-Za-z0-9._~+/=-]|=[^=]" },
  { problem: "api-key", pattern: "^sk-(ant-(api|admin)|(?!ant-))" },
  { problem: "too-short", pattern: "^.{1,39}$" },
  { problem: "characters", pattern: "^[0-9a-fA-F]+$" },
];
const FIRST_PROBLEM_EXIT = 20;

export const CLAUDE_TOKEN: SecretKind = { name: TOKEN_NAME, service: TOKEN_SERVICE, label: TOKEN_LABEL, guide: PASTE_GUIDE, windowsPrompt: WINDOWS_PROMPT, rules: NOT_A_TOKEN };

const rulesOf = (item: StoreItem) => item.secret?.rules ?? NOT_A_TOKEN;

export function tokenProblem(value: string): TokenProblem | null {
  return shapeProblem(NOT_A_TOKEN, value) as TokenProblem | null;
}

export function shapeProblem(rules: SecretKind["rules"], value: string): string | null {
  return rules.find(({ pattern }) => new RegExp(pattern).test(value))?.problem ?? null;
}

export function keychain(system: StoreProcess = SYSTEM_PROCESS): SecureStore {
  const read = async (item: StoreItem): Promise<string | null> => {
    const result = await system.run(SECURITY, keychainArgs(item).read);
    return result.code === 0 ? result.stdout.replace(/\r?\n$/, "") : null;
  };
  const remove = async (item: StoreItem): Promise<{ removed: Removal; message: string }> => {
    const result = await system.run(SECURITY, keychainArgs(item).remove);
    if (result.code === 0) return { removed: true, message: "" };
    if (result.code === NOT_FOUND) return { removed: false, message: "" };
    return { removed: "refused", message: result.stderr.trim() || `security delete-generic-password ended with ${result.code}` };
  };
  const save = async (item: StoreItem, value: string): Promise<void> => {
    await system.run(SECURITY, ["-i"], { input: `${keychainArgs(item).prompt.map((arg) => `"${arg}"`).join(" ")} "${value}"\n` });
    if (await read(item) !== value) throw new SignInUnconfirmed(unconfirmed(item, "Keychain"));
  };
  const checkAndSave = async (item: StoreItem, confirm?: Confirm): Promise<Refusal | null> => {
    const checked = checkedItem(item);
    const code = await system.interactive(SECURITY, keychainArgs(checked).prompt);
    if (code !== 0) throw new Error(`the two pastes were different, or the Keychain refused it (security ended with ${code}). ${stillInUse(item)}`);
    const pasted = await read(checked);
    if (pasted === null) throw new Error(`the Keychain didn't give back what was pasted, so it couldn't be checked. ${stillInUse(item)}`);
    const value = pasted.trim();
    const problem = shapeProblem(rulesOf(item), value);
    if (problem !== null) return { reason: problem };
    const refused = confirm === undefined ? null : await confirm(value);
    if (refused !== null) return refused;
    await save(item, value);
    return null;
  };
  return {
    available: true,
    async prompt(item, confirm) {
      system.say((item.secret?.guide ?? PASTE_GUIDE).darwin);
      const checked = checkedItem(item);
      const copyLeft = async () => (await remove(checked)).removed === "refused" ? checked.service : null;
      let refused: Refusal | null;
      try {
        refused = await checkAndSave(item, confirm);
      } catch (error) {
        const left = await copyLeft();
        if (left !== null && error instanceof Error) error.message += `. ${copyLeftMessage(left, item)}`;
        throw error;
      }
      return { problem: refused?.reason ?? null, ...(refused?.details === undefined ? {} : { details: refused.details }), copyLeft: await copyLeft() };
    },
    save,
    async read(item) {
      return (await read(item)) || null;
    },
    async presence(item) {
      const result = await system.run(SECURITY, keychainArgs(item).presence);
      return result.code === 0 ? "saved" : "missing";
    },
    async remove(item) {
      const copy = await remove(checkedItem(item));
      return copy.removed === "refused" ? copy : remove(item);
    },
  };
}

const CRED_TYPE = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class UbCred {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct CREDENTIAL {
    public int Flags; public int Type; public string TargetName; public string Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
    public int CredentialBlobSize; public IntPtr CredentialBlob; public int Persist;
    public int AttributeCount; public IntPtr Attributes; public string TargetAlias; public string UserName;
  }
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredWriteW(ref CREDENTIAL credential, int flags);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredReadW(string target, int type, int flags, out IntPtr credential);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredDeleteW(string target, int type, int flags);
  [DllImport("advapi32.dll")]
  static extern void CredFree(IntPtr buffer);
  public static void Write(string target, string comment, string user, string secret) {
    var blob = Marshal.StringToCoTaskMemUni(secret);
    try {
      var credential = new CREDENTIAL { Type = 1, TargetName = target, Comment = comment, UserName = user, CredentialBlob = blob, CredentialBlobSize = secret.Length * 2, Persist = 2 };
      if (!CredWriteW(ref credential, 0)) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
    } finally { Marshal.ZeroFreeCoTaskMemUnicode(blob); }
  }
  public static string Read(string target) {
    IntPtr pointer;
    if (!CredReadW(target, 1, 0, out pointer)) return null;
    try {
      var credential = (CREDENTIAL)Marshal.PtrToStructure(pointer, typeof(CREDENTIAL));
      return Marshal.PtrToStringUni(credential.CredentialBlob, credential.CredentialBlobSize / 2);
    } finally { CredFree(pointer); }
  }
  public static string Delete(string target) {
    if (CredDeleteW(target, 1, 0)) return "deleted";
    var error = Marshal.GetLastWin32Error();
    if (error == 1168) return "none";
    throw new System.ComponentModel.Win32Exception(error);
  }
}
"@
`;

const psQuote = (value: string) => `'${value.replaceAll("'", "''")}'`;

export function windowsScripts(item: StoreItem): { prompt: string; read: string; remove: string; presence: string[]; write: string } {
  return {
    prompt: [
      "$ErrorActionPreference = 'Stop'",
      CRED_TYPE,
      `$secure = Read-Host -AsSecureString -Prompt ${psQuote(item.secret?.windowsPrompt ?? WINDOWS_PROMPT)}`,
      "$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)",
      "try { $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }",
      "$plain = ([string]$plain).Trim()",
      ...rulesOf(item).map(({ pattern }, index) => `if ($plain -cmatch ${psQuote(pattern)}) { exit ${FIRST_PROBLEM_EXIT + index} }`),
      `[UbCred]::Write(${psQuote(item.target)}, ${psQuote(item.label)}, ${psQuote(item.account)}, $plain)`,
      "$plain = $null",
    ].join("\n"),
    write: [
      "$ErrorActionPreference = 'Stop'",
      CRED_TYPE,
      "$plain = ([Console]::In.ReadToEnd()).Trim()",
      `[UbCred]::Write(${psQuote(item.target)}, ${psQuote(item.label)}, ${psQuote(item.account)}, $plain)`,
      "$plain = $null",
    ].join("\n"),
    read: [
      "$ErrorActionPreference = 'Stop'",
      CRED_TYPE,
      `$value = [UbCred]::Read(${psQuote(item.target)})`,
      "if ($null -eq $value) { exit 3 }",
      "[Console]::Out.Write($value)",
    ].join("\n"),
    remove: [
      "$ErrorActionPreference = 'Stop'",
      CRED_TYPE,
      `[Console]::Out.Write([UbCred]::Delete(${psQuote(item.target)}))`,
    ].join("\n"),
    presence: [`/list:${item.target}`],
  };
}

export function credentialManager(env: NodeJS.ProcessEnv, system: StoreProcess = SYSTEM_PROCESS): SecureStore {
  const windows = env.SystemRoot ?? env.SYSTEMROOT ?? "C:\\Windows";
  const powershell = join(windows, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const encoded = (script: string) => Buffer.from(script, "utf16le").toString("base64");
  const read = async (item: StoreItem): Promise<string | null> => {
    const result = await system.run(powershell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded(windowsScripts(item).read)]);
    return result.code === 0 && result.stdout !== "" ? result.stdout : null;
  };
  const remove = async (item: StoreItem): Promise<{ removed: Removal; message: string }> => {
    const result = await system.run(powershell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded(windowsScripts(item).remove)]);
    if (result.code === 0 && result.stdout.trim() === "deleted") return { removed: true, message: "" };
    if (result.code === 0 && result.stdout.trim() === "none") return { removed: false, message: "" };
    return { removed: "refused", message: result.stderr.trim() || `PowerShell ended with ${result.code}` };
  };
  const promptInto = async (item: StoreItem, target: StoreItem): Promise<string | null> => {
    const code = await system.interactive(powershell, ["-NoProfile", "-EncodedCommand", encoded(windowsScripts(target).prompt)]);
    const problem = rulesOf(item)[code - FIRST_PROBLEM_EXIT]?.problem ?? null;
    if (code !== 0 && problem === null) throw new Error(`the Credential Manager didn't save it (PowerShell ended with ${code}). ${stillInUse(item)}`);
    return problem;
  };
  const checkAndSave = async (item: StoreItem, confirm: Confirm): Promise<Refusal | null> => {
    const checked = checkedItem(item);
    const problem = await promptInto(item, checked);
    if (problem !== null) return { reason: problem };
    const value = (await read(checked))?.trim() ?? null;
    if (value === null) throw new Error(`the Credential Manager didn't give back what was pasted, so it couldn't be checked. ${stillInUse(item)}`);
    const refused = await confirm(value);
    if (refused !== null) return refused;
    await save(item, value);
    return null;
  };
  async function save(item: StoreItem, value: string): Promise<void> {
    await system.run(powershell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded(windowsScripts(item).write)], { input: value });
    if (await read(item) !== value) throw new SignInUnconfirmed(unconfirmed(item, "Credential Manager"));
  }
  return {
    available: true,
    async prompt(item, confirm) {
      system.say((item.secret?.guide ?? PASTE_GUIDE).win32);
      if (confirm === undefined) return { problem: await promptInto(item, item), copyLeft: null };
      const checked = checkedItem(item);
      const copyLeft = async () => (await remove(checked)).removed === "refused" ? checked.target : null;
      let refused: Refusal | null;
      try {
        refused = await checkAndSave(item, confirm);
      } catch (error) {
        const left = await copyLeft();
        if (left !== null && error instanceof Error) error.message += `. ${copyLeftMessage(left, item)}`;
        throw error;
      }
      return { problem: refused?.reason ?? null, ...(refused?.details === undefined ? {} : { details: refused.details }), copyLeft: await copyLeft() };
    },
    read,
    save,
    async presence(item) {
      const result = await system.run(join(windows, "System32", "cmdkey.exe"), windowsScripts(item).presence);
      return result.code === 0 && result.stdout.includes(item.target) ? "saved" : "missing";
    },
    async remove(item) {
      if (!isNotion(item)) return remove(item);
      const copy = await remove(checkedItem(item));
      return copy.removed === "refused" ? copy : remove(item);
    },
  };
}
