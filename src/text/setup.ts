import { texts } from "./language.ts";
import { PHRASES } from "./words.ts";

export const setupTexts = texts({
  next: {
    git_identity: "set your Git identity",
    remote: "add a private remote",
    drop_folder: "create the drop folder",
    language: "say the language of your notes",
    "notion-mcp": "connect your agent to Notion",
    databases: "connect Notion",
    "minutes-prompt": "paste the minutes prompt",
    "brain-assistant": "set up Notion Brain Assistant",
    owner_person: "set your identities",
    seeding: "seed your work",
    "first-value": "check first value",
    schedule: "choose the schedule",
  },
  line: (done: number, total: number, next: string | undefined) => `Setup: ${done} of ${total} done · ${next === undefined ? "" : `next: ${next} · `}say "set up my brain"`,
}, {
  next: {
    git_identity: "pon tu identidad de Git",
    remote: "añade una copia de seguridad privada",
    drop_folder: "crea la carpeta para tus archivos",
    language: "di en qué idioma van tus notas",
    "notion-mcp": "conecta tu agente con Notion",
    databases: "conecta Notion",
    "minutes-prompt": "pega el prompt de las notas de reunión",
    "brain-assistant": "configura Notion Brain Assistant",
    owner_person: "di con qué nombres apareces",
    seeding: "cuéntale tu trabajo al cerebro",
    "first-value": "comprueba el primer resultado",
    schedule: "elige el horario",
  },
  line: (done, total, next) => `Configuración: ${done} de ${total} pasos · ${next === undefined ? "" : `siguiente: ${next} · `}di «${PHRASES.set_up_my_brain.es}»`,
});
