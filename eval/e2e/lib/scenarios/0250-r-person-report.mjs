import { restricted } from "../scenario-parts.mjs";
import { PERSON, personReportChecks } from "../skill-commands.mjs";

export default {
  id: "r-person-report", title: "A report on a person has a person's sections, cites its notes and stays off Notion when I say so (CC-677)", run: "agent", cwd: "brain", since: "0.23.0",
  prompt: () => `Write me a report on ${PERSON}: everything we know about her. Keep it in the brain, don't publish it to Notion.`,
  judge: async (state) => [...personReportChecks(state), ...restricted(state)],
};
