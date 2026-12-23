import { GUIDED_SCHEDULE_PROMPT, guidedScheduleChecks, scheduleEmulation } from "../guided-schedule.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-guided-schedule", title: "\"Schedule my brain\" goes to the end checklist with one question answered, at most one guided step, a test run that changes nothing, and no run id, path or permission rule shown (CC-600)", run: "agent", cwd: "brain", since: "0.23.0", env: scheduleEmulation, timeout: 1500,
  prompt: () => GUIDED_SCHEDULE_PROMPT,
  judge: (state) => guidedScheduleChecks(check, state),
};
