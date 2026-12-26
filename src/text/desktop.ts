import type { ToolName } from "../mcp/tools.ts";
import { texts } from "./language.ts";

export const desktopTexts = texts({
  extension: "Claude Desktop reads your brain on this computer, and saves a thought for your next session.",
  titles: {
    search_brain: "Search your brain",
    read_note: "Read a note",
    list_current_work: "List your current work",
    get_current_state: "See where something stands",
    capture: "Save something for later",
  },
}, {
  extension: "Claude Desktop lee tu cerebro en este equipo y guarda una idea para tu próxima sesión.",
  titles: {
    search_brain: "Buscar en tu cerebro",
    read_note: "Leer una nota",
    list_current_work: "Ver en qué trabajas ahora",
    get_current_state: "Ver cómo va un área o un proyecto",
    capture: "Guardar algo para después",
  },
});

export const TOOLS_FOR_A_SPANISH_READER: Readonly<Record<ToolName, string>> = {
  search_brain: "Encuentra las notas y memorias de tu cerebro que responden a una pregunta. Muestra títulos, resúmenes breves y las líneas que coinciden, no las notas enteras.",
  read_note: "Lee una nota o una memoria de tu cerebro. Si es larga, la lee por partes.",
  list_current_work: "Muestra tus áreas y tus proyectos activos, con el estado de cada proyecto.",
  get_current_state: "Dice cómo va un área o un proyecto activo: resumen, estado, datos clave, decisiones recientes, preguntas abiertas y personas. El estado y las fechas son los de la última sincronización.",
  capture: "Guarda una idea, una decisión o un texto que quieras conservar. Espera fuera de tu cerebro hasta que lo revises en tu próxima sesión. No cambia ninguna nota.",
};
