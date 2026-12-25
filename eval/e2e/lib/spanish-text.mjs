const SPANISH = /[¿¡ñáéíóú]|(?<!\p{L})(?:el|la|los|las|del|de|que|en|un|una|con|por|para|al|lo|se|tu|tus|es|son|hay|está|sin|más|y|o)(?!\p{L})/giu;
const ENGLISH = /(?<!\p{L})(?:the|of|and|to|is|are|was|were|with|for|from|your|you|this|that|it|has|have|nothing|not|be|on|by|an|or)(?!\p{L})/giu;
const count = (text, words) => (String(text ?? "").match(words) ?? []).length;
export const inSpanish = (text) => count(text, SPANISH) > count(text, ENGLISH);
export const inEnglish = (text) => count(text, ENGLISH) > count(text, SPANISH);

const unquoted = (text) => String(text ?? "").replace(/"[^"\n]*"|«[^»\n]*»|“[^”\n]*”/g, " ").replace(/\[[^\]\n]*\]\([^)\n]*\)|`[^`\n]*`/g, " ");
const fieldOf = (text, name) => new RegExp(`^${name}:((?:[^\\n]*)(?:\\n(?:[ \\t]+[^\\n]*|(?=\\n[ \\t])))*)`, "m").exec(String(text))?.[1].replace(/^\s*[|>][-+]?/, "").trim().replace(/^(["'])([^]*)\1$/, "$2").replaceAll('\\"', '"') ?? "";
const COMPOSED = [[/^sources\//, ["summary", "digest"]], [/^knowledge\//, ["summary"]], [/^_proposals\//, ["why"]]];

export function composedChecks(check, { created }) {
  const written = created.flatMap(({ path, text }) => COMPOSED.filter(([place]) => place.test(path)).flatMap(([, fields]) => fields.map((field) => ({ at: `${path} ${field}`, text: fieldOf(text, field) })))).filter(({ text }) => text !== "");
  const english = written.filter(({ text }) => inEnglish(unquoted(text)));
  return [check("what the run wrote for a person in a file for brain is in Spanish: summaries, digests and a proposal's reason", written.some(({ text }) => inSpanish(unquoted(text))) && english.length === 0,
    english.length ? english.map(({ at, text }) => `${at}: ${text.slice(0, 120)}`).join(" | ") : written.length ? `${written.length} texts` : "no text written")];
}

const PROSE = { in_short: /^\*\*(?:En pocas palabras|In short):\*\* (.+)$/m, highlights: /^\*\*(?:Lo más importante|Highlights)\*\*\n+((?:- .*\n?)+)/m, focus_first: /^\*\*(?:Empieza por esto|Focus first)\*\*\n+((?:(?:- |\d\. ).*\n?)+)/m };
const ENGLISH_MARK = /\*\*(?:Decided|Changed|Open|Answered|Next):\*\*|\(not reviewed\)|Nothing new this week|No overdue, stalled/;

export function weeklyProseChecks(check, report) {
  const parts = Object.entries(PROSE).map(([name, find]) => [name, find.exec(String(report ?? ""))?.[1].trim() ?? null]);
  const wrong = parts.filter(([, text]) => text === null || inEnglish(unquoted(text)) || ENGLISH_MARK.test(text));
  const all = parts.map(([, text]) => unquoted(text ?? "")).join(" ");
  return [check("the prose the agent wrote for the week is in Spanish: In short, the Highlights with their labels, and Focus first", wrong.length === 0 && inSpanish(all),
    wrong.length ? wrong.map(([name, text]) => `${name}: ${text === null ? "not found" : text.slice(0, 160)}`).join(" | ") : all.trim().slice(0, 200))];
}
