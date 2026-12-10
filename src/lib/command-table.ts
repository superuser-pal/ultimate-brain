import type { Command } from "./command.ts";

let table: ReadonlyArray<Pick<Command, "name" | "options">> = [];

export function setCommandTable(commands: ReadonlyArray<Pick<Command, "name" | "options">>): void {
  table = commands;
}

export function commandTable(): ReadonlyArray<Pick<Command, "name" | "options">> {
  return table;
}
