import { AsyncLocalStorage } from "node:async_hooks";

export const LANGUAGES = ["en", "es"] as const;
export type Language = (typeof LANGUAGES)[number];

type Entry = string | readonly string[] | ((...given: never[]) => string) | { readonly [key: string]: Entry };
export type InOtherWords<T> = T extends string ? string
  : T extends (...given: infer Given) => string ? (...given: Given) => string
  : T extends readonly string[] ? { readonly [Index in keyof T]: string }
  : { readonly [Key in keyof T]: InOtherWords<T[Key]> };

export interface Texts<T> { (): InOtherWords<T>; readonly all: Readonly<Record<Language, InOtherWords<T>>> }

const running = new AsyncLocalStorage<Language>();

export function languageOf(config: Readonly<Record<string, unknown>>): Language {
  const settings = config.settings as { language?: unknown } | null | undefined;
  return settings?.language === "es" ? "es" : "en";
}

export const language = (): Language => running.getStore() ?? "en";

export function inLanguage<T>(chosen: Language, run: () => T): T {
  return running.run(chosen, run);
}

export function texts<const T extends { readonly [key: string]: Entry }>(en: T, es: InOtherWords<NoInfer<T>>): Texts<T> {
  const all = { en: en as unknown as InOtherWords<T>, es: es as InOtherWords<T> };
  return Object.assign(() => all[language()], { all });
}

export const staysEnglish = (text: string): string => text;
