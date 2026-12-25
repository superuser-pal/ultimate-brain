import { texts } from "./language.ts";

const numbered = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const printedTexts = texts({
  audit: {
    no_repos: (noneLinked: boolean) => `No unmapped repo beside your ${noneLinked ? "linked repos (none is linked)" : "linked repos"}.\n`,
    repos: (n: number, list: string) => `${n} repo${n === 1 ? "" : "s"} on disk the brain doesn't map:\n${list}\n`,
    wrote: (n: number, path: string, dryRun: boolean) => `${dryRun ? "Would write" : "Wrote"} ${n} test question${n === 1 ? "" : "s"} to ${path}.\n`,
    no_questions: "No test questions yet.\n",
    questions: (n: number, written: string, changed: number) => `${n} test question${n === 1 ? "" : "s"} from ${written}${changed === 0 ? "" : `; ${changed} no longer ha${changed === 1 ? "s its" : "ve their"} note`}.\n`,
  },
  query: {
    read: (read: number, withheld: number) => `${read} read, ${withheld} withheld.\n`,
    candidates: (n: number) => `${n} candidate${n === 1 ? "" : "s"}.\n`,
  },
  recall: {
    list: (memories: number, rules: number) => `${memories} memor${memories === 1 ? "y" : "ies"}, ${rules} rule${rules === 1 ? "" : "s"} in My rules.\n`,
    nothing: "Nothing to recall.\n",
    results: (n: number) => `${n} result${n === 1 ? "" : "s"}.\n`,
  },
  reflect: {
    clusters: (n: number, held: number) => `${n} cluster${n === 1 ? "" : "s"}${held === 0 ? "" : `, ${held} held`}.\n`,
  },
  lint: {
    none: "No issues.\n",
    counts: (issues: string, errors: number, warnings: number) => `${issues}\n${errors} errors, ${warnings} warnings\n`,
  },
}, {
  audit: {
    no_repos: (noneLinked) => `No hay repos que el cerebro no conozca junto a tus repos enlazados${noneLinked ? " (no hay ninguno enlazado)" : ""}.\n`,
    repos: (n, list) => `${numbered(n, "repo", "repos")} en el disco que el cerebro no conoce:\n${list}\n`,
    wrote: (n, path, dryRun) => `${dryRun ? `Se ${n === 1 ? "escribiría" : "escribirían"} ${numbered(n, "pregunta", "preguntas")} de prueba` : numbered(n, "pregunta de prueba escrita", "preguntas de prueba escritas")} en ${path}.\n`,
    no_questions: "Todavía no hay preguntas de prueba.\n",
    questions: (n, written, changed) => `${numbered(n, "pregunta", "preguntas")} de prueba del ${written}${changed === 0 ? "" : `; ${changed} ya no ${changed === 1 ? "tiene" : "tienen"} su nota`}.\n`,
  },
  query: {
    read: (read, withheld) => `${numbered(read, "nota leída", "notas leídas")}, ${numbered(withheld, "retenida", "retenidas")}.\n`,
    candidates: (n) => `${numbered(n, "nota candidata", "notas candidatas")}.\n`,
  },
  recall: {
    list: (memories, rules) => `${numbered(memories, "memoria", "memorias")}, ${numbered(rules, "regla", "reglas")} en «My rules».\n`,
    nothing: "No hay nada que recordar.\n",
    results: (n) => `${numbered(n, "resultado", "resultados")}.\n`,
  },
  reflect: {
    clusters: (n, held) => `${numbered(n, "grupo de notas", "grupos de notas")}${held === 0 ? "" : `, ${held} sin ofrecer`}.\n`,
  },
  lint: {
    none: "No hay problemas.\n",
    counts: (issues, errors, warnings) => `${issues}\n${numbered(errors, "error", "errores")}, ${numbered(warnings, "aviso", "avisos")}\n`,
  },
});
