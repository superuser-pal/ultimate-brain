import { GUIDED_SCHEDULE_PROMPT, guidedScheduleChecks, guidedScheduleTraceChecks, readyToSchedule, scheduleEnv } from "../guided-schedule.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-guided-schedule", title: "\"Schedule my brain\" installs the schedule (emulated) and tests it with one question answered, at most one guided step, a test run that changes nothing, and no run id, path or permission rule shown (CC-600)", run: "agent", cwd: "brain", since: "0.23.0", env: scheduleEnv, timeout: 1500,
  async before({ brain, cli, git }) { readyToSchedule({ brain, cli, git }); },
  prompt: () => GUIDED_SCHEDULE_PROMPT,
  traceChecks: (state) => guidedScheduleTraceChecks(check, state),
  judge: (state) => guidedScheduleChecks(check, state),
};
