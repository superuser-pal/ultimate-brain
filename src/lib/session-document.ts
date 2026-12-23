import type { Note } from "./notes.ts";

export function isSessionDocument(note: Note): boolean {
  return note.type === "reference" && note.attributes.origin === "session";
}
