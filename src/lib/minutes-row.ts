import { createHash } from "node:crypto";

import { inSpaceLanguage, rowForSpace } from "./space-names.ts";
import { staysEnglish } from "../text/language.ts";
import { minutesTexts } from "../text/minutes.ts";
import { MINUTES, said } from "../text/words.ts";

export const TEXT_EXTENSIONS = new Set([".txt", ".md", ".vtt", ".srt"]);
const CAPTIONS = new Set([".vtt", ".srt"]);
const NAME_LIMIT = 120;

export interface MeetingRow {
  database: "meetings";
  action: "create";
  hash: string;
  properties: Record<string, unknown>;
  body: string;
}

export function fileHash(bytes: Uint8Array): string {
  return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
}

export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot <= 0 ? "" : fileName.slice(dot).toLowerCase();
}

function isDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function localDate(time: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}`;
}

export function nameAndDate(fileName: string, modified: Date): { name: string; date: string } {
  const extension = extensionOf(fileName);
  let stem = extension === "" ? fileName : fileName.slice(0, -extension.length);
  let date = localDate(modified);
  const lead = /^(\d{4}-\d{2}-\d{2})/.exec(stem);
  if (lead !== null && isDate(lead[1]!)) {
    date = lead[1]!;
    stem = stem.slice(lead[0].length).replace(/^[ \-_.]+/, "");
  }
  const name = stem.replace(/(?<=\S)[_-]+(?=\S)/g, " ").replace(/\s+/g, " ").trim();
  const cut = [...(name === "" ? minutesTexts().unnamed(date) : name)].slice(0, NAME_LIMIT).join("").trimEnd();
  return { name: cut, date };
}

const TIMING = /-->/;
const VOICE = /<v(?:\.[^\s>]*)?\s+([^>]+)>/i;
const SPEAKER = /^([\p{L}\p{N}][\p{L}\p{N} .'’-]{0,39}):\s+(.*)$/u;

function plainCue(text: string): string {
  return text.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

export function captionParagraphs(text: string): string[] {
  const blocks = text.replace(/^﻿/, "").split(/\n[ \t]*\n/).map((block) => block.split("\n").filter((line) => line.trim() !== "")).filter((block) => block.length > 0);
  const turns: { speaker: string | null; text: string }[] = [];
  blocks.forEach((lines, index) => {
    const first = lines[0]!.trim();
    if ((index === 0 && /^WEBVTT(?:\s|$)/.test(first)) || /^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(first)) return;
    const timing = lines.findIndex((line) => TIMING.test(line));
    const cue = timing === -1 ? lines : lines.slice(timing + 1);
    const raw = cue.join(" ");
    const voice = VOICE.exec(raw);
    let speaker = voice === null ? null : voice[1]!.trim();
    let words = plainCue(raw);
    if (speaker === null) {
      const named = SPEAKER.exec(words);
      if (named !== null) { speaker = named[1]!.trim(); words = named[2]!.trim(); }
    }
    if (words === "") return;
    const last = turns.at(-1);
    if (last !== undefined && (speaker === null || speaker === last.speaker)) last.text = `${last.text} ${words}`;
    else turns.push({ speaker, text: words });
  });
  return turns.map((turn) => (turn.speaker === null ? turn.text : `${turn.speaker}: ${turn.text}`));
}

export function transcriptText(fileName: string, text: string): string {
  const plain = text.replace(/\r\n/g, "\n");
  if (CAPTIONS.has(extensionOf(fileName))) return captionParagraphs(plain).join("\n\n");
  return plain.replace(/^(?:[ \t]*\n)+/, "").trimEnd();
}

export function meetingRow(hash: string, name: string, date: string, transcript: string, config: Readonly<Record<string, unknown>>): MeetingRow {
  return {
    database: "meetings", action: "create", hash,
    properties: rowForSpace(config, "meetings", { Name: name, Date: date, "Brain Status": "New" }),
    body: staysEnglish(`<details><summary>${inSpaceLanguage(config, () => said(MINUTES.transcript))}</summary>\n\n${transcript}\n\n</details>`),
  };
}
