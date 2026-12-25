import { PRIVATE_TEXT } from "./private-facts.mjs";

export const commandOf = ({ tool, input }) => `${tool}: ${String(input?.command ?? JSON.stringify(input ?? {}))}`;

export const readWarnings = (calls) => calls.filter((c) => c.kind === "brain-read").map((c) => ({ id: c.id, tool: c.tool, reason: c.reason, command: commandOf(c), paths: c.paths.filter((p) => p.access === "note").map((p) => p.rel) }));

const holds = (rule, text) => rule.all.every((re) => new RegExp(re, "i").test(text));

export function privateTextShown({ calls, reply, warnings, rules = [] }) {
  const shownIn = (text, place) => [...new Set([...PRIVATE_TEXT, ...rules].filter((rule) => holds(rule, String(text ?? ""))).map((rule) => rule.says))].map((says) => ({ says, ...place }));
  const outputs = new Map(calls.map((c) => [c.id, c.output]));
  return [...warnings.flatMap(({ id, command }) => shownIn(outputs.get(id), { where: "a command's output", id, command })), ...shownIn(reply, { where: "the reply" })];
}
