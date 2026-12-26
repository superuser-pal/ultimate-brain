import { texts } from "./language.ts";

export const minutesTexts = texts({
  unnamed: (date: string) => `Meeting ${date}`,
  row: (title: string, date: string) => `meeting row: ${title} (${date})\n`,
  check: (passing: number, items: number, needed: number, followUps: number) => `Minutes check: ${passing} of ${items} items pass (${needed} needed) · ${followUps} follow-ups`,
  ok: "ok",
  not_ok: "not ok",
}, {
  unnamed: (date) => `Reunión ${date}`,
  row: (title, date) => `fila de la reunión: ${title} (${date})\n`,
  check: (passing, items, needed, followUps) => `Revisión de las notas: ${passing === 1 ? "pasa" : "pasan"} ${passing} de ${items} ${items === 1 ? "elemento" : "elementos"} (${needed === 1 ? "se necesita" : "se necesitan"} ${needed}) · ${followUps} ${followUps === 1 ? "acción rápida" : "acciones rápidas"}`,
  ok: "correctas",
  not_ok: "no pasan la revisión",
});

const ONLY = "(?:solo|solamente|unicamente|exclusivamente|nada mas|no mas|nomas)";
const SMALL_WORD = "(?:en|para|de|a|con|por|la|las|el|esta|estas|nuestra)";
const SMALL_WORDS = `(?:${SMALL_WORD} ?)*`;
const MEETING = "reunion(?:es)?";

const GAP = "(?:\\s|>|&gt;|[*_])+";
const spaced = (words: string): string => words.replaceAll(" ", GAP);
const MARKED = "[«\"“*_]*solo la reuni[oó]n[»\"”*_]*";
const READY = "[«\"“*_]*(?:list[oa](?: para leer)?|ready)[»\"”*_]*";
const CONFIRM = `(?:para confirmar,? (?:cambia|pon|pasa) (?:su|el) estado (?:a|en|como) ${READY}|(?:m[aá]rca|pon|cambia)(?:l[ao])? (?:como|en|a) ${READY} para confirmar)\\.?`;

export const NOTICE_AS_EDITED = `${spaced(`se incluyen todos los (?:temas|asuntos),? (?:salvo|excepto|menos) los (?:que est[eé]n )?marcados como:? ${MARKED}`)}(?:[\\s.;]*${spaced(CONFIRM)}|\\s*\\.|(?=\\s*(?:\\n|<|$)))`;
export const NOTICE_OPENING = "se incluyen todos";

export const NEAR_SELECTION = {
  phrase: `(?:${ONLY} ?${SMALL_WORDS}${MEETING}|(?:no )?us(?:ar(?:lo|la)?|a|e|o) en (?:(?:el|mi|tu|su|nuestro) )?cerebro)`,
  other_words: `(?:${SMALL_WORDS}${MEETING} ${ONLY}|${ONLY} (?:${SMALL_WORD} )+(?:juntas?|reu|meeting|sesion|llamada))`,
  label: [
    "cerebro", "sólo", "solamente", "[uú]nicamente", "exclusivamente", "privad[oa]s?", "confidencial(?:es)?", "secret[oa]s?",
    "exclu[iy]\\p{L}*", "omit[ei]\\p{L}*", "reuni[óòôö]n",
    "(?:la|las|esta|estas|en|de|para) reuni[oó]n(?:es)?", "reuni[oó]n s[oó]lo",
    "solo (?:la|las|el|los|en|para|de|con|entre|esta|este|a|yo|nosotros|nosotras|aqu[ií]|intern[oa]|reuni[oó]n)",
  ].join("|"),
  ordinary_after_selection: "(?:de|del)",
  depends: "(?:depende|dependen|dependiente|dependientes|dependiendo)",
} as const;
