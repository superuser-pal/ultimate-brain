import { spawn } from "node:child_process";

export const SCHEDULED_WAIT_MS = 20_000;
export const ATTENDED_WAIT_MS = 60_000;

export class NoAnswer extends Error {}

export interface Answer { code: number | null; stdout: string; stderr: string }

export function answerWait(env: NodeJS.ProcessEnv, scheduled = (env.UB_RUN_JOB ?? "") !== ""): number {
  const given = Number(env.UB_FOLDER_WAIT_MS || Number.NaN);
  if (Number.isFinite(given) && given > 0) return given;
  return scheduled ? SCHEDULED_WAIT_MS : ATTENDED_WAIT_MS;
}

export function runBounded(program: string, args: readonly string[], waitMs: number, env: NodeJS.ProcessEnv = process.env, onLines?: (text: string) => void): Promise<Answer> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(program, [...args], { env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    const read = { stdout: "", stderr: "" };
    const giveUp = () => {
      child.kill("SIGKILL");
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
      reject(new NoAnswer(program));
    };
    let timer = setTimeout(giveUp, waitMs);
    let partial = "";
    const heard = (name: "stdout" | "stderr") => (chunk: string) => {
      read[name] += chunk;
      if (name === "stdout" && onLines !== undefined) {
        partial += chunk;
        const end = partial.lastIndexOf("\n") + 1;
        onLines(partial.slice(0, end));
        partial = partial.slice(end);
      }
      clearTimeout(timer);
      timer = setTimeout(giveUp, waitMs);
    };
    child.stdout.setEncoding("utf8").on("data", heard("stdout"));
    child.stderr.setEncoding("utf8").on("data", heard("stderr"));
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolvePromise({ code, ...read });
    });
  });
}
