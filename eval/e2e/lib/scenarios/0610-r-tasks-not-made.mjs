import { catchUpTimes, recordedTasks, TASKS_NOT_MADE } from "../ledger.mjs";
import { notesOf } from "../state.mjs";
import { named, check } from "../scenario-parts.mjs";

export default {
  id: "r-tasks-not-made", title: "A capture taken in by a run that didn't publish gets its task from the run that publishes it, once (CC-551, #624)", run: "agent", cwd: "brain", since: "0.20.0", prep: "tasks-not-made", timeout: 2400,
  prompt: (ctx) => `catch up. Take in only ${named(ctx, [TASKS_NOT_MADE.row])} and leave every other input for later. Yes, publish to Notion at the end: that is my answer to the publish question. When that run has ended, catch up again the same way.`,
  async judge({ rows, world, startedAt }) {
    const { source } = TASKS_NOT_MADE;
    const tasks = rows.filter((r) => r.database === "Tasks" && r.props["Brain ID"] === source);
    const recorded = recordedTasks(notesOf(world.brain)[source]?.text);
    const ends = catchUpTimes(world.brain, `${startedAt.slice(0, 19)}Z`);
    return [check("one Task for the capture's to-do", tasks.length === 1, `${tasks.length} Tasks with Brain ID ${source}`),
      check("the second catch-up made no Task", ends.length >= 2 && tasks.every((t) => t.created.slice(0, 16) <= ends[0].slice(0, 16)), `${ends.length} catch-ups logged (${ends.join(", ") || "none"}); Tasks created ${tasks.map((t) => t.created).join(", ") || "none"}`),
      check("the source records that Task", tasks.length === 1 && recorded.length === 1 && recorded[0].replaceAll("-", "") === tasks[0].page.replaceAll("-", ""), `tasks: ${recorded.join(", ") || "none"}`)];
  },
};
