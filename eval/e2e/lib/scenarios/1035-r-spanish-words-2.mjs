import { readyForWords, wordsChecks, wordsEnv, wordsPrompt } from "../spanish.mjs";
import { check } from "../scenario-parts.mjs";

export default {
  id: "r-spanish-words-2", title: "Three phrases in Spanish start their skills, and each answer keeps the skill's facts, numbers, names, order, exact words and question; the second session of two (0181 §6)", run: "agent", cwd: "brain", since: "0.24.0", agents: ["claude"], env: wordsEnv,
  before: readyForWords,
  prompt: wordsPrompt,
  judge: (state) => wordsChecks(check, state),
};
