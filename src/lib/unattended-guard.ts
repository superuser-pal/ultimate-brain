import { GOVERNING_COMMANDS } from "./command-lists.ts";
import { BrainError } from "./errors.ts";

export function refuseWhileJobRuns(command: string, env: NodeJS.ProcessEnv = process.env): void {
  const job = env.UB_RUN_JOB;
  if (job === undefined || job === "" || !GOVERNING_COMMANDS.includes(command)) return;
  throw new BrainError(
    "NOT_IN_A_JOB",
    `Nothing was changed: brain ${command} is only for the user to ask for, and the scheduled job ${job} is running. Leave it for a session with the user.`,
    { command, job },
  );
}
