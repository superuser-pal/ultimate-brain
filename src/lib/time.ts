import { BrainError } from "./errors.ts";

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

export function normalizeTimestamp(value: unknown): string | undefined {
  if (typeof value !== "string" || !TIMESTAMP.test(value)) return undefined;
  const parsed = new Date(value);
  const seconds = `${value.slice(0, 19)}Z`;
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 19) !== seconds.slice(0, 19) ? undefined : seconds;
}

export function resolveNow(now: string | undefined): Date {
  if (now === undefined) return new Date();
  const parsed = new Date(now);
  if (normalizeTimestamp(now) === undefined || Number.isNaN(parsed.getTime())) {
    throw new BrainError("USAGE", `--now must be an ISO 8601 UTC timestamp like 2026-12-03T10:22:00Z, got "${now}"`);
  }
  return parsed;
}

export function formatTimestamp(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
