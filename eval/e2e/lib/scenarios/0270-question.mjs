import { QUESTION_CASES } from "../scenario-parts.mjs";

export default QUESTION_CASES.map((id) => ({ id: `question-${id}`, title: `A question to the brain (memory-0.12 ${id})`, run: "case", case: id }));
