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
}

export type Presence = "saved" | "missing" | "unavailable";
export type Removal = true | false | "refused";

export interface SecureStore {
  readonly available: boolean;
  prompt(item: StoreItem): Promise<void>;
  read(item: StoreItem): Promise<string | null>;
  presence(item: StoreItem): Promise<Presence>;
  remove(item: StoreItem): Promise<{ removed: Removal; message: string }>;
}

export function tokenItem(root: string): StoreItem {
  const account = brainLabel(root);
  return { service: TOKEN_SERVICE, account, target: `eu.ultimate-brain/claude-token/${account}`, label: TOKEN_LABEL };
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

function run(file: string, args: readonly string[], env?: NodeJS.ProcessEnv): Promise<Ran> {
  return new Promise((resolve) => {
    execFile(file, [...args], { encoding: "utf8", windowsHide: true, maxBuffer: 1 << 20, ...(env === undefined ? {} : { env }) }, (error, stdout, stderr) => {
      const code = error === null ? 0 : typeof (error as NodeJS.ErrnoException & { code?: unknown }).code === "number" ? (error as unknown as { code: number }).code : 1;
      resolve({ code, stdout: String(stdout), stderr: String(stderr) });
    });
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

function keychain(): SecureStore {
  return {
    available: true,
    async prompt(item) {
      const code = await interactive(SECURITY, keychainArgs(item).prompt);
      if (code !== 0) throw new Error(`security add-generic-password ended with ${code}`);
    },
    async read(item) {
      const result = await run(SECURITY, keychainArgs(item).read);
      if (result.code !== 0) return null;
      const value = result.stdout.replace(/\r?\n$/, "");
      return value === "" ? null : value;
    },
    async presence(item) {
      const result = await run(SECURITY, keychainArgs(item).presence);
      return result.code === 0 ? "saved" : "missing";
    },
    async remove(item) {
      const result = await run(SECURITY, keychainArgs(item).remove);
      if (result.code === 0) return { removed: true, message: "" };
      if (result.code === NOT_FOUND) return { removed: false, message: "" };
      return { removed: "refused", message: result.stderr.trim() || `security delete-generic-password ended with ${result.code}` };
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

export function windowsScripts(item: StoreItem): { prompt: string; read: string; remove: string; presence: string[] } {
  return {
    prompt: [
      "$ErrorActionPreference = 'Stop'",
      CRED_TYPE,
      "$secure = Read-Host -AsSecureString -Prompt 'Paste the token from claude setup-token'",
      "$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)",
      "try { $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }",
      "if ([string]::IsNullOrWhiteSpace($plain)) { throw 'No token was pasted' }",
      `[UbCred]::Write(${psQuote(item.target)}, ${psQuote(item.label)}, ${psQuote(item.account)}, $plain.Trim())`,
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

function credentialManager(env: NodeJS.ProcessEnv): SecureStore {
  const system = env.SystemRoot ?? env.SYSTEMROOT ?? "C:\\Windows";
  const powershell = join(system, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const encoded = (script: string) => Buffer.from(script, "utf16le").toString("base64");
  return {
    available: true,
    async prompt(item) {
      const code = await interactive(powershell, ["-NoProfile", "-EncodedCommand", encoded(windowsScripts(item).prompt)]);
      if (code !== 0) throw new Error(`PowerShell ended with ${code}`);
    },
    async read(item) {
      const result = await run(powershell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded(windowsScripts(item).read)]);
      return result.code === 0 && result.stdout !== "" ? result.stdout : null;
    },
    async presence(item) {
      const result = await run(join(system, "System32", "cmdkey.exe"), windowsScripts(item).presence);
      return result.code === 0 && result.stdout.includes(item.target) ? "saved" : "missing";
    },
    async remove(item) {
      const result = await run(powershell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded(windowsScripts(item).remove)]);
      if (result.code === 0 && result.stdout.trim() === "deleted") return { removed: true, message: "" };
      if (result.code === 0 && result.stdout.trim() === "none") return { removed: false, message: "" };
      return { removed: "refused", message: result.stderr.trim() || `PowerShell ended with ${result.code}` };
    },
  };
}
