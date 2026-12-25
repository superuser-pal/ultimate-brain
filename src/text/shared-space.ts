import { texts } from "./language.ts";

export const sharedSpaceTexts = texts({
  ask_space: "Can anyone else edit your Notion space?",
  change: (label: string, title: string, fact: string, before: string, after: string) => `${label} was ticked: change ${title}'s ${fact} from ${before} to ${after}?`,
  set: (label: string, title: string, fact: string, after: string) => `${label} was ticked: set ${title}'s ${fact} to ${after}?`,
  waits: {
    shared: (labels: string) => `${labels}: waiting for your session. Other people can edit your Notion space, so a tick alone doesn't change a fact.`,
    unknown: (labels: string) => `${labels}: waiting for your session. You haven't said whether anyone else can edit your Notion space.`,
  },
}, {
  ask_space: "¿Alguien más puede editar tu espacio de Notion?",
  change: (label, title, fact, before, after) => `${label} está marcado: ¿cambio «${fact}» de ${title} de ${before} a ${after}?`,
  set: (label, title, fact, after) => `${label} está marcado: ¿pongo ${after} en «${fact}» de ${title}?`,
  waits: {
    shared: (labels) => `${labels}: te espera en la sesión. Otras personas pueden editar tu espacio de Notion, así que una marca sola no cambia un dato.`,
    unknown: (labels) => `${labels}: te espera en la sesión. Aún no has dicho si alguien más puede editar tu espacio de Notion.`,
  },
});
