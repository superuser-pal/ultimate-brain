import { language } from "./language.ts";
import { MONTHS, readPattern, said, WEEKDAYS, wordRead } from "./words.ts";

export interface Moment { readonly year: number; readonly month: number; readonly day: number; readonly weekday: number; readonly hour: number; readonly minute: number }
export type When = string | Date | Moment;

const MONTH_WORDS = Object.values(MONTHS);
const WEEKDAY_WORDS = Object.values(WEEKDAYS);
const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function utc(date: Date): Moment {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), weekday: date.getUTCDay(), hour: date.getUTCHours(), minute: date.getUTCMinutes() };
}

function momentOf(when: When): Moment {
  if (when instanceof Date) return { year: when.getFullYear(), month: when.getMonth() + 1, day: when.getDate(), weekday: when.getDay(), hour: when.getHours(), minute: when.getMinutes() };
  if (typeof when !== "string") return when;
  if (!CALENDAR_DATE.test(when)) throw new Error(`not a YYYY-MM-DD date: ${when}`);
  return utc(new Date(`${when}T00:00:00Z`));
}

const two = (value: number): string => String(value).padStart(2, "0");

export function dayMonth(when: When): string {
  const { day, month } = momentOf(when);
  return `${day} ${said(MONTH_WORDS[month - 1]!)}`;
}

export const dayMonthYear = (when: When): string => `${dayMonth(when)} ${momentOf(when).year}`;

export function dayRange(from: When, to: When): string {
  const [first, last] = [momentOf(from), momentOf(to)];
  if (first.year !== last.year) return `${dayMonthYear(first)}–${dayMonthYear(last)}`;
  return `${first.month === last.month ? first.day : dayMonth(first)}–${dayMonthYear(last)}`;
}

export const weekdayDay = (when: When): string => `${said(WEEKDAY_WORDS[momentOf(when).weekday]!)} ${dayMonth(when)}`;

export function clock(when: Date | Moment): string {
  const { hour, minute } = momentOf(when);
  return `${two(hour)}:${two(minute)}`;
}

export function atClock(when: Date | Moment): string {
  const at = language() === "es" ? (momentOf(when).hour === 1 ? "a la" : "a las") : "at";
  return `${at} ${clock(when)}`;
}

export function monthRead(name: string): number | undefined {
  const key = wordRead(MONTHS, name);
  return key === undefined ? undefined : Object.keys(MONTHS).indexOf(key) + 1;
}

export const DAY_MONTH = `\\d{1,2} ${readPattern(...MONTH_WORDS)}`;
