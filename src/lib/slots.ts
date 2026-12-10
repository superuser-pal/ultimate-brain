import { DAYS, type Slot } from "./schedule.ts";
import { formatTimestamp } from "./time.ts";

export const LOOKBACK_DAYS = 7;
export const MISSED_AFTER_MINUTES = 30;
const DAY_MS = 86_400_000;

export interface Pause {
  since: string;
  until: string | null;
}

export interface SlotFacts {
  slot: Slot | null;
  boundSince: string | null;
  dismissedTo: string | null;
  pauses: readonly Pause[];
  counted: readonly string[];
}

export function slotTimes(slot: Slot, from: Date, to: Date): Date[] {
  const out: Date[] = [];
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  while (cursor.getTime() <= to.getTime()) {
    const day = DAYS[cursor.getDay()]!;
    if (slot.days === null || slot.days.includes(day)) {
      for (const time of slot.at) {
        const [hour, minute] = time.split(":").map(Number);
        const at = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), hour!, minute!);
        if (at.getTime() >= from.getTime() && at.getTime() <= to.getTime()) out.push(at);
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}

export function inPause(time: Date, pauses: readonly Pause[]): boolean {
  return pauses.some((pause) => Date.parse(pause.since) <= time.getTime() && (pause.until === null || time.getTime() < Date.parse(pause.until)));
}

export function pauseNow(pauses: readonly Pause[], now: Date): Pause | null {
  return [...pauses].reverse().find((pause) => Date.parse(pause.since) <= now.getTime() && (pause.until === null || now.getTime() < Date.parse(pause.until))) ?? null;
}

export function dueSlots(facts: SlotFacts, now: Date): Date[] {
  if (facts.slot === null || facts.boundSince === null) return [];
  const bound = Date.parse(facts.boundSince);
  const dismissed = facts.dismissedTo === null ? -Infinity : Date.parse(facts.dismissedTo);
  const latestCounted = facts.counted.reduce((latest, slot) => Math.max(latest, Date.parse(slot)), -Infinity);
  const from = new Date(Math.max(now.getTime() - LOOKBACK_DAYS * DAY_MS, bound));
  return slotTimes(facts.slot, from, now)
    .filter((time) => time.getTime() > dismissed && time.getTime() > latestCounted && !inPause(time, facts.pauses))
    .reverse();
}

export function missedSlots(facts: SlotFacts, now: Date): Date[] {
  return dueSlots(facts, now).filter((time) => now.getTime() - time.getTime() >= MISSED_AFTER_MINUTES * 60_000);
}

export function latestSlotTime(slot: Slot, from: Date, now: Date): Date | null {
  return slotTimes(slot, from, now).at(-1) ?? null;
}

export const slotStamp = (time: Date): string => formatTimestamp(time);

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (value: number) => String(value).padStart(2, "0");

export function whenOf(stamp: string): string {
  const time = new Date(stamp);
  return `${WEEKDAYS[time.getDay()]} ${time.getDate()} ${MONTHS[time.getMonth()]} at ${two(time.getHours())}:${two(time.getMinutes())}`;
}

export function shortDay(stamp: string): string {
  const time = new Date(stamp);
  return `${time.getDate()} ${MONTHS[time.getMonth()]} ${two(time.getHours())}:${two(time.getMinutes())}`;
}

export function dayMonth(stamp: string): string {
  const time = new Date(stamp);
  return `${WEEKDAYS[time.getDay()]} ${time.getDate()} ${MONTHS[time.getMonth()]}`;
}
