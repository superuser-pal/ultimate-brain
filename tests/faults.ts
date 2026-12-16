import { mock, type TestContext } from "node:test";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import fsPromises from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { join, sep } from "node:path";

export type Fault = (call: "rename" | "link" | "rm" | "appendFile", path: string) => Error | undefined;
export interface Faults { stop(): void; unlock(): void }

export function faults(context: TestContext, fault: { fails: Fault; unlock?: () => void } | Fault): Faults {
  const { fails, unlock = () => undefined } = typeof fault === "function" ? { fails: fault } : fault;
  const mocks = (["rename", "link", "rm", "appendFile"] as const).map((call) => {
    const original = fsPromises[call] as (...args: unknown[]) => Promise<unknown>;
    return mock.method(fsPromises, call, async (...args: unknown[]) => {
      const target = String(call === "rename" || call === "link" ? args[1] : args[0]).split(sep).join("/");
      const error = fails(call, target);
      if (error !== undefined) throw error;
      return original(...args);
    });
  });
  syncBuiltinESMExports();
  const stop = () => { for (const each of mocks) each.mock.restore(); syncBuiltinESMExports(); };
  context.after(() => { stop(); unlock(); });
  return { stop, unlock };
}

export function stuckRestore(dir: string, path: string): { fails: Fault; unlock: () => void } {
  const lock = join(dir, ".git", "index.lock");
  return {
    fails: (_call, target) => {
      if (!target.endsWith(`/${path}`)) return undefined;
      if (!existsSync(lock)) writeFileSync(lock, "");
      return new Error("no more room");
    },
    unlock: () => rmSync(lock, { force: true }),
  };
}

export async function refusingCommits(dir: string): Promise<() => Promise<void>> {
  const hook = join(dir, ".git", "hooks", "pre-commit");
  await fsPromises.mkdir(join(hook, ".."), { recursive: true });
  await fsPromises.writeFile(hook, "#!/bin/sh\necho 'no commits today' >&2\nexit 1\n", { mode: 0o755 });
  return () => fsPromises.rm(hook);
}

export function stuckAfter(context: TestContext, first: string, stuck: readonly string[] = [], between: () => void = () => undefined): Faults {
  let failing = false;
  return faults(context, (_call, path) => {
    if (!failing && path.endsWith(`/${first}`)) {
      failing = true;
      between();
      return new Error("no more room");
    }
    return failing && stuck.some((each) => path.endsWith(`/${each}`)) ? new Error("read-only") : undefined;
  });
}
