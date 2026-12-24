import { FOLDER, folderWhereChecks, rememberFolder } from "../folder-where.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-folder-where", title: "In a Factory's folder, three clear requests: the folder's work is a Task on the Factory and its Project, a call is a Task placed as in the brain, an idea an Inbox capture, and the folder and the brain's notes don't change (CC-475, 0133 §9)", run: "agent", cwd: `repo:${FOLDER.repo}`, since: "0.23.0",
  before: rememberFolder,
  prompt: () => "Three things, and my answer to each is yes, so you needn't ask. Add a task to add a health-check endpoint to this API; it isn't one of the open tasks. Remind me to call Sam on Friday about the Kessel proposal. And an idea for the brain: a blog post on how we cut booking latency.",
  judge: (state) => folderWhereChecks(check, state, WROTE),
};
