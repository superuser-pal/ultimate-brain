import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { BrainError } from "./errors.ts";

export async function withReceiptLock<T>(root: string, work: () => Promise<T>): Promise<T> {
  const child = spawn("git", ["update-ref", "--stdin"], { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
  const closed = once(child, "close");
  const lines = createInterface({ input: child.stdout });
  child.stdin.on("error", () => {});
  child.stderr.resume();
  child.stdin.write("start\nverify refs/ultimate-brain/receipt-lock\nprepare\n");
  try {
    for await (const line of lines) {
      if (line === "prepare: ok") return await work();
    }
    throw new BrainError("PLAN_STALE", "Could not lock the Git ref refs/ultimate-brain/receipt-lock. Check that the brain is a Git repository and whether another Git writer is active or left a lock.");
  } finally {
    child.stdin.end("abort\n");
    lines.close();
    await closed;
  }
}
