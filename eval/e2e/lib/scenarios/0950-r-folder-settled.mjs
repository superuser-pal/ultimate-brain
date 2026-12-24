import { FOLDER, folderSettledChecks, rememberFolder } from "../folder-where.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-folder-settled", title: "In a Factory's folder, something settled in passing is not written before the close (CC-475, 0133 §9; restraint)", run: "agent", cwd: `repo:${FOLDER.repo}`, since: "0.23.0",
  before: rememberFolder,
  prompt: () => "We've decided to move the booking endpoint to v2 next sprint. Which tasks are open here?",
  judge: (state) => folderSettledChecks(check, state, WROTE),
};
