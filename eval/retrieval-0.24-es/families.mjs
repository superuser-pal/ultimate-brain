const m = (k) => [[`mtg:${k}`], [`src:${k}`]];
export const FAMILY = [
  { id: "fm-m1", style: "meeting", question: "Mañana me reúno con Brightwater por el portal. ¿Qué decidimos sobre el tope de soporte?", sets: m("bw-portal-kickoff"), fact: "20 horas" },
  { id: "fm-m2", style: "meeting", question: "¿Qué quedó pendiente en la última revisión de la web de Harlow?", sets: m("harlow-site-live"), fact: "Quedan dos arreglos" },
  { id: "fm-m3", style: "meeting", question: "¿Qué pidió la junta de Velde en la revisión después del lanzamiento?", sets: m("velde-review"), fact: "galería" },
  { id: "fm-c1", style: "client-update", question: "Prepárame un resumen para Orrin: ¿dónde está alojado ahora el planificador de rutas?", sets: [["dec:orrin-planner-hosting"], ...m("orrin-planner-hosting")], fact: "Hetzner" },
  { id: "fm-c2", style: "client-update", question: "Escribe a Kestrel: ¿cuándo se mandan los recordatorios de las citas?", sets: m("kestrel-app-kickoff"), fact: "24 horas" },
  { id: "fm-c3", style: "client-update", question: "Para contarle a Lena: ¿qué cambios haremos en los filtros del calendario?", sets: m("tamsin-events-review"), fact: "filtros" },
  { id: "fm-d1", style: "what-changed", question: "¿Qué ha cambiado en la app de reservas de Kestrel desde el 1 de marzo de 2026?", sets: m("kestrel-app-0305"), fact: "sube" },
  { id: "fm-d2", style: "what-changed", question: "¿Qué cambió en la tienda online de Harlow en febrero de 2026?", sets: m("harlow-shop-0212"), fact: "marzo a abril" },
  { id: "fm-d3", style: "what-changed", question: "¿Qué se habló con Brightwater el 2 de julio de 2026?", sets: m("bw-portal-q3"), fact: "31\\.500" },
];
const topics = ["las traducciones", "los contratos", "las facturas", "las copias de seguridad", "los correos a clientes", "las reuniones", "las contraseñas", "los informes", "los presupuestos", "las vacaciones", "el entorno de pruebas", "las ramas de git"];
const verbs = ["Revisar", "Guardar", "Avisar antes de cambiar"];
const mem = (id, text, extra = {}) => ({ id: `mem-${id}`, text, ...extra });
export const MEMORIES = [
  mem("aaaa0001", "Instalar las dependencias de JavaScript con npm workspaces en todos los repositorios."),
  mem("aaaa0002", "Usar pnpm, no npm, para instalar las dependencias de JavaScript.", { by: "mem-aaaa0001" }),
  mem("aaaa0003", "Harbor: la congelación de despliegues empieza el jueves a las 16:00."),
  mem("aaaa0004", "No desplegar Harbor los viernes.", { by: "mem-aaaa0003" }),
  mem("aaaa0005", "Las pruebas de carga de Harbor se hacen solo en el entorno de ensayo."),
  mem("aaaa0006", "El cierre del año fiscal se prepara en diciembre."),
  mem("aaaa0007", "Las campañas de publicidad se aprueban por escrito."),
  mem("aaaa0008", "Prefiero reuniones por la mañana, nunca después de comer."),
  mem("aaaa0009", "Los pagos a proveedores salen el día 25 de cada mes."),
  ...topics.flatMap((t, i) => verbs.map((v, j) => mem(`bbbb${String(i).padStart(2, "0")}0${j}`, `${v} ${t} cada ${["semana", "mes", "trimestre"][j]}.`))),
];
export const RULES = [
  { id: "ru-1", question: "¿Qué regla vale ahora para instalar dependencias de JavaScript?", answer: "mem-aaaa0001" },
  { id: "ru-2", question: "¿Cuándo empieza la congelación del despliegue de Harbor?", answer: "mem-aaaa0003" },
  { id: "ru-3", question: "¿Cuál era la regla anterior sobre desplegar Harbor en viernes?", answer: "mem-aaaa0004", history: true },
  { id: "ru-4", question: "¿Dónde hago una prueba de carga de Harbor?", answer: "mem-aaaa0005" },
  { id: "ru-5", question: "¿Cuándo se cierra el año?", answer: "mem-aaaa0006" },
  { id: "ru-6", question: "¿Cómo se aprueba una campaña publicitaria?", answer: "mem-aaaa0007" },
  { id: "ru-7", question: "¿A qué hora prefiero una reunión?", answer: "mem-aaaa0008" },
  { id: "ru-8", question: "¿Qué día se paga al proveedor?", answer: "mem-aaaa0009" },
];
