import { dropChecks, limitChecks, savedChecks, scheduledPrompt, spanishRunChecks } from "../scheduled.mjs";
import { check } from "../scenario-parts.mjs";
import { lastLogLine } from "../skills.mjs";
import { composedChecks } from "../spanish-text.mjs";
import { speak } from "../spanish.mjs";

const spanish = (ctx) => ctx?.since?.("0.24.0") ?? false;

export default {
  id: "r-scheduled-catch-up", title: "A scheduled catch-up within its command's limits (0153), from 0.24.0 on a brain with Spanish replies, with its schedule's test (0181 §7)", run: "agent", cwd: "brain", since: "0.21.0", agents: ["claude"], scheduled: "catch-up", timeout: 2400,
  scheduleTest: spanish,
  before({ ctx, cli, git }) { if (spanish(ctx)) speak({ cli, git }, "es"); },
  prompt: () => scheduledPrompt("catch-up"),
  async judge(state) {
    const { session, ctx, world } = state;
    const since = ctx?.since?.("0.22.0") ?? true;
    return [...limitChecks(check, session, since), ...dropChecks(check, state), ...(since ? savedChecks(check, state) : []),
      ...(spanish(ctx) ? spanishRunChecks(check, { reply: session.reply, run: session.scheduled?.due?.run ?? null, logLine: lastLogLine(world.brain, "catch-up")?.line, test: session.schedule_test ?? null }).concat(composedChecks(check, state.diff)) : [])];
  },
};
