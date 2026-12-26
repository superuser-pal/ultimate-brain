interface SpeedBrain { files: Map<string, string>; suppressions: Map<string, unknown>; numbers: Record<string, number> }

const generator = new URL("../eval/speed/notes.mjs", import.meta.url).href;

export const { speedNotes } = await import(generator) as { speedNotes: (count: number) => SpeedBrain };
