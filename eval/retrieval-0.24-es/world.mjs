import * as EN from "../retrieval-0.13/world.mjs";

const byKey = (list, text) => list.map((e) => {
  if (!text[e.key]) throw new Error(`no Spanish text for ${e.key}`);
  return { ...e, ...text[e.key] };
});

export const AREAS = byKey(EN.AREAS, {
  "area:retainer": { title: "Clientes con cuota mensual", summary: "Tiendas y clínicas con una cuota mensual." },
  "area:public": { title: "Clientes de vivienda y logística", summary: "Una asociación de vivienda, un transportista y un club." },
  "area:studio": { title: "Operaciones del estudio", summary: "Herramientas internas y cómo funciona el estudio." },
});

export const ORGS = byKey(EN.ORGS, {
  "org:harlow": { title: "Harlow Provisions", summary: "Una cadena familiar de cuatro charcuterías.", body: "Harlow Provisions lleva cuatro charcuterías y una cocina de catering. El estudio hizo su web en 2025 y está haciendo su tienda online." },
  "org:kestrel": { title: "Kestrel Dental", summary: "Un grupo de tres clínicas dentales.", body: "Kestrel Dental tiene tres clínicas en el centro y en las afueras." },
  "org:brightwater": { title: "Brightwater Housing", summary: "Una asociación de vivienda del norte de la ciudad.", body: "Brightwater Housing gestiona viviendas en varios barrios y tiene su propio equipo de reparaciones." },
  "org:orrin": { title: "Orrin Freight", summary: "Un transportista regional de paquetes y palés.", body: "Orrin Freight mueve furgonetas y camiones desde almacenes de toda la región." },
  "org:tamsin": { title: "Tamsin Books", summary: "Una librería independiente con café.", body: "Tamsin Books vende libros nuevos y de segunda mano y organiza lecturas." },
  "org:velde": { title: "Velde Cycling Club", summary: "Un club ciclista aficionado con secciones de carretera y gravel.", body: "Velde Cycling Club organiza salidas semanales y una sección juvenil." },
});

export const PEOPLE = byKey(EN.PEOPLE, {
  "per:ines": { title: "Inés Holloway", role: "jefa de proyecto", body: "Jefa de proyecto en el estudio. Lleva la tienda online de Harlow, el planificador de rutas de Orrin y la web de socios de Velde." },
  "per:callum": { role: "jefe de proyecto", body: "Jefe de proyecto en el estudio. Llevó la web de Harlow; lleva la app de reparaciones de Brightwater y los dos proyectos de Tamsin Books." },
  "per:sofia": { title: "Sofía Brandt", role: "jefa de proyecto", body: "Jefa de proyecto en el estudio. Lleva los dos proyectos de Kestrel Dental y el portal de inquilinos de Brightwater." },
  "per:marek": { role: "desarrollador", body: "Desarrollador en el estudio, sobre todo de tiendas y pagos." },
  "per:rafael": { role: "desarrollador principal", body: "Desarrollador principal del estudio. Dirige el trabajo de Orrin y programa en los proyectos de Kestrel." },
  "per:amara": { role: "diseñadora", body: "Diseñadora en el estudio. Trabaja en el portal de inquilinos de Brightwater." },
  "per:noor": { role: "diseñadora", body: "Diseñadora en el estudio. Trabaja en la app de reparaciones de Brightwater." },
  "per:theo": { role: "director digital", body: "Director digital de Brightwater Housing." },
  "per:maren": { role: "responsable de finanzas", body: "Responsable de finanzas de Brightwater Housing." },
  "per:jonas": { role: "director de operaciones", body: "Director de operaciones de Orrin Freight." },
  "per:lena": { role: "propietaria", body: "Propietaria de Tamsin Books." },
});

export const PROJECTS = byKey(EN.PROJECTS, {
  "prj:harlow-site": { title: "Web de Harlow", summary: "La web de presentación de Harlow Provisions.", body: "Web con los menús de las charcuterías, los horarios y un formulario para encargos de catering. Jefe de proyecto: Callum Frey." },
  "prj:harlow-shop": { title: "Tienda online de Harlow", summary: "Tienda en internet de los productos de Harlow Provisions.", body: "Tienda online de cestas, quesos y cajas de catering. Jefa de proyecto: Inés Holloway." },
  "prj:kestrel-app": { title: "App de reservas de Kestrel", summary: "Los pacientes piden y cambian citas desde el móvil.", body: "App de iOS y Android para pedir, cambiar y anular citas en las tres clínicas. Jefa de proyecto: Sofía Brandt." },
  "prj:kestrel-site": { title: "Web de reservas de Kestrel", summary: "Una página donde los pacientes nuevos piden su primera visita.", body: "Una página pequeña en el sitio de Kestrel para pacientes nuevos. Jefa de proyecto: Sofía Brandt." },
  "prj:bw-portal": { title: "Portal de inquilinos de Brightwater", summary: "Los inquilinos avisan de problemas, pagan el alquiler y escriben al equipo de vivienda.", body: "Portal web para los inquilinos de Brightwater: avisar de un problema, pagar el alquiler, escribir al equipo. Jefa de proyecto: Sofía Brandt." },
  "prj:bw-repairs": { title: "App de reparaciones de Brightwater", summary: "App de campo para el equipo de reparaciones de Brightwater.", body: "App de campo para el equipo de reparaciones: trabajos, fotos y firma. Jefe de proyecto: Callum Frey." },
  "prj:orrin-planner": { title: "Planificador de rutas de Orrin", summary: "Planifica las rutas de reparto diarias de las furgonetas de Orrin.", body: "Planifica las rutas de reparto diarias de las furgonetas de Orrin entre sus almacenes. Jefa de proyecto: Inés Holloway." },
  "prj:orrin-driver": { title: "App de conductores de Orrin", summary: "App para los conductores de Orrin en ruta.", body: "App para los conductores de Orrin: las paradas del día, el comprobante de entrega y los mensajes a la central." },
  "prj:tamsin-shop": { title: "Tienda online de Tamsin", summary: "Tienda en internet de libros, tarjetas regalo y vales del café.", body: "Tienda online de libros, tarjetas regalo y vales del café. Jefe de proyecto: Callum Frey." },
  "prj:tamsin-events": { title: "Calendario de eventos de Tamsin", summary: "Lecturas, firmas y actividades infantiles en la web de la librería.", body: "Calendario de lecturas, firmas y actividades infantiles en la web de la librería. Jefe de proyecto: Callum Frey." },
  "prj:velde-site": { title: "Web de socios de Velde", summary: "La web de socios de Velde Cycling Club.", body: "Web de socios: calendario de salidas, renovación de cuotas y la tienda del club. Jefa de proyecto: Inés Holloway." },
  "prj:timetracker": { title: "Registro de horas del estudio", summary: "Herramienta interna para apuntar horas en los proyectos de clientes.", body: "Herramienta interna para apuntar horas en los proyectos de clientes." },
});

export const MEETINGS = byKey(EN.MEETINGS, {
  "harlow-site-kickoff": { title: "Arranque de la web de Harlow", minutes: [
    "Callum Frey explicó a Harlow el plan de la web nueva: menús, horarios de las cuatro charcuterías y un formulario para encargos de catering.",
    "El presupuesto de la web es de 18.000 €, precio cerrado.",
    "Harlow Provisions tiene un 10 % de descuento en la web por pagar todo por adelantado.",
    "Las fotografías quedan fuera del alcance; Harlow mandará las suyas.",
    "Nos volvemos a ver en tres semanas.",
  ] },
  "harlow-site-live": { title: "Lanzamiento de la web de Harlow", minutes: [
    "La web de Harlow se publicó esta mañana, 4 de noviembre de 2025, tras una última revisión del formulario de catering.",
    "Callum entregó las claves del editor a los encargados de las charcuterías.",
    "Quedan dos arreglos pequeños en la página de menús.",
  ] },
  "harlow-shop-kickoff": { title: "Arranque de la tienda online de Harlow", minutes: [
    "Inés Holloway abrió el arranque de la tienda online de Harlow con el dueño de Harlow y Marek Doyle.",
    "El presupuesto de la tienda online de Harlow es de 42.000 €, con el primer año de mantenimiento incluido.",
    "Los pedidos se prepararán y enviarán desde las cuatro charcuterías de Harlow, no desde un almacén central.",
    "La fecha prevista de lanzamiento es marzo de 2026.",
    "Los pagos con tarjeta van por Stripe, que las charcuterías ya usan en sus cajas.",
    "El trabajo fuera del alcance acordado se cobra a 90 € la hora.",
    "Harlow paga cada factura en los 30 días siguientes a recibirla.",
  ] },
  "harlow-shop-0212": { title: "Seguimiento de la tienda online de Harlow", minutes: [
    "Marek contó que el alta con el proveedor de pagos tardó más de lo previsto, así que el lanzamiento se mueve de marzo a abril de 2026.",
    "Inés aprueba cada despliegue en la tienda; nadie más puede publicar cambios.",
    "Las fotos de producto de las cestas están hechas.",
    "El equipo repasó los tickets abiertos y acordó mantener el ritmo semanal.",
  ] },
  "kestrel-app-kickoff": { title: "Arranque de la app de reservas de Kestrel", minutes: [
    "Sofía Brandt llevó el arranque de la app de reservas de Kestrel con la gerente de las clínicas.",
    "El gasto aprobado para el desarrollo es de 58.000 €.",
    "Trabajarán en ella cinco personas: Sofía, Marek, Rafael, una diseñadora y un tester.",
    "La app tiene que estar en las tiendas antes del 30 de junio de 2026, antes de la campaña de revisiones de verano.",
    "Los pacientes reciben un recordatorio por SMS 24 horas antes de cada cita.",
    "Kestrel aceptó que presentemos la app como caso de éxito en charlas cuando esté publicada.",
    "Las señales se pagan con tarjeta a través de Stripe.",
  ] },
  "kestrel-app-0305": { title: "Seguimiento de la app de reservas de Kestrel", minutes: [
    "Kestrel añadió cuentas familiares al alcance, así que el gasto aprobado para el desarrollo sube de 58.000 € a 65.000 €.",
    "La fecha límite del 30 de junio se mantiene.",
    "Las pruebas en teléfonos antiguos encontraron dos fallos de maquetación, los dos pequeños.",
  ] },
  "kestrel-site-kickoff": { title: "Arranque de la web de reservas de Kestrel", minutes: [
    "Sofía acordó el alcance de la web de reservas de Kestrel: una página donde los pacientes nuevos eligen clínica y hora para la primera visita.",
    "El gasto aprobado es de 12.000 €.",
    "La web tiene que estar publicada antes del 15 de febrero de 2026.",
    "La harán dos personas, Rafael y un diseñador.",
    "Las señales se cobran con Mollie, que la web de Kestrel ya usa.",
  ] },
  "bw-portal-kickoff": { title: "Arranque del portal de inquilinos de Brightwater", minutes: [
    "Theo Lindqvist es nuestro contacto del día a día para el portal de inquilinos y viene a cada revisión quincenal.",
    "El presupuesto del portal es de 90.000 € en dos años.",
    "El lanzamiento está previsto para septiembre de 2026, después del piloto en dos barrios.",
    "Amara Okafor dirige el diseño visual y la revisión de accesibilidad.",
    "El soporte tiene un tope de 20 horas al mes después del lanzamiento, y los defectos se arreglan gratis durante seis meses.",
    "Los inquilinos reciben respuesta a un mensaje en dos días laborables.",
    "Maren Holt, de finanzas, aprueba las facturas del portal.",
  ] },
  "bw-portal-q3": { title: "Revisión del gasto del portal de inquilinos de Brightwater", minutes: [
    "Maren repasó lo gastado hasta ahora en el portal de inquilinos.",
    "Después de las facturas del tercer trimestre, quedan 31.500 € para lo que resta de 2026.",
    "Si el portal no está disponible, los inquilinos llaman a la línea de reparaciones y se avisa al desarrollador de guardia.",
    "Acordamos mover la retrospectiva a final de mes.",
  ] },
  "bw-repairs-kickoff": { title: "Arranque de la app de reparaciones de Brightwater", minutes: [
    "Callum Frey empezó la app de reparaciones con Theo y dos supervisores de reparaciones de Brightwater.",
    "El presupuesto es de 38.000 € para la primera versión.",
    "La app sale en enero de 2026.",
    "Noor Eskildsen diseña las pantallas para el equipo de reparaciones.",
    "Theo da el visto bueno a cada factura de la app de reparaciones antes de pagarla.",
    "El soporte después del lanzamiento es de 10 horas al mes.",
  ] },
  "bw-repairs-signoff": { title: "Cierre de la app de reparaciones de Brightwater", minutes: [
    "La sesión de cierre repasó la app entera: la lista de trabajos de cada operario, la subida de fotos que ya funciona sin conexión en sótanos y escaleras, el formulario de piezas que llega directo al almacén, el resumen de la tarde por correo para los supervisores y, por último, el periodo de garantía de la app de reparaciones, que se acordó en 18 meses desde la publicación.",
    "Brightwater volvió a repasar los niveles de servicio de las reparaciones por contrato, con las salidas de emergencia, los trabajos corrientes pedidos por el portal, las inspecciones de humedades y moho, la luz de las zonas comunes, los porteros automáticos y los ascensores, y las reparaciones urgentes deben tener respuesta en las 4 horas siguientes al aviso.",
    "Noor cambiará los iconos antes de la próxima versión.",
  ] },
  "orrin-planner-kickoff": { title: "Arranque del planificador de rutas de Orrin", minutes: [
    "Jonas Pike abrió el arranque del planificador de rutas con los jefes de tráfico de Orrin.",
    "El presupuesto es de 120.000 € para la primera fase.",
    "Trabajarán en él seis desarrolladores, dirigidos por Rafael Quint.",
    "La primera fase cubre siete almacenes; el resto llega en 2027.",
    "Orrin planifica unas 1.800 entregas al día entre esos almacenes.",
    "El lanzamiento está previsto para octubre de 2026.",
  ] },
  "orrin-planner-hosting": { title: "Revisión de infraestructura del planificador de rutas de Orrin", minutes: [
    "Rafael presentó las opciones de infraestructura para el planificador de rutas, comparando una plataforma de contenedores gestionada, dos proveedores de servidores dedicados y el centro de datos del propio cliente en coste, soporte, ubicación de los datos y rapidez para crecer en el pico de Navidad, y después de compararlas el equipo eligió un montaje dedicado en Hetzner cuyo alojamiento cuesta 640 € al mes.",
    "Jonas pidió un resumen por escrito de las opciones.",
  ] },
  "orrin-driver-kickoff": { title: "Arranque de la app de conductores de Orrin", minutes: [
    "Jonas y Rafael definieron la app de conductores: las paradas del día, fotos del comprobante de entrega y mensajes a la central.",
    "La harán tres personas.",
    "Sale en enero de 2027, después del planificador de rutas.",
    "La app funciona en Fly.io por 210 € al mes.",
    "Las copias nocturnas de los datos de la app de conductores se guardan en Fráncfort durante 30 días.",
  ] },
  "tamsin-shop-kickoff": { title: "Arranque de la tienda online de Tamsin", minutes: [
    "Lena Marsh acordó con Callum el alcance de la tienda online: libros, tarjetas regalo y vales del café.",
    "El presupuesto es de 26.000 €.",
    "La tienda abre en mayo de 2026, a tiempo para la feria del libro de primavera.",
    "Acordamos 85 € la hora para las peticiones de cambio en la tienda online.",
    "Los pagos con tarjeta van por Mollie.",
  ] },
  "tamsin-events-kickoff": { title: "Arranque del calendario de eventos de Tamsin", minutes: [
    "Callum y Lena planificaron el calendario de eventos con lecturas, firmas y actividades infantiles.",
    "El presupuesto es de 9.000 €.",
    "Tiene que estar listo antes del 20 de marzo de 2026 para el programa de primavera.",
  ] },
  "tamsin-events-review": { title: "Revisión del calendario de eventos de Tamsin", minutes: [
    "A Lena le gustó la vista mensual, pero los filtros le parecieron confusos; Callum los dejará en tres.",
    "Las actividades infantiles tendrán su propio color.",
  ] },
  "velde-kickoff": { title: "Arranque de la web de socios de Velde", minutes: [
    "Inés repasó la web de socios con la junta del club: el calendario de salidas de las secciones de carretera y gravel, la renovación de cuotas por domiciliación, la tienda de equipación, la descarga de rutas, una página por patrocinador, las normas de seguridad y la sección juvenil, y después de unir varias peticiones de la junta el mapa del sitio se queda en 23 páginas.",
    "La web está en inglés y neerlandés.",
    "El club descartó la app móvil aparte: la web funciona bien en el teléfono y una app habría doblado el coste.",
    "El lanzamiento está previsto para marzo de 2026.",
  ] },
  "velde-review": { title: "Revisión de la web de socios de Velde", minutes: [
    "412 socios se registraron en la web nueva en las cuatro primeras semanas después del lanzamiento.",
    "La junta quiere una galería de fotos de carreras para la próxima temporada.",
  ] },
  "timetracker-kickoff": { title: "Arranque del registro de horas del estudio", minutes: [
    "El estudio fijó una asignación interna de 6.000 € para el registro de horas este año.",
    "Los apuntes de una persona que causa baja se guardan 12 meses y después se borran.",
    "Las horas se apuntan en bloques de 15 minutos.",
  ] },
});

export const DECISIONS = byKey(EN.DECISIONS, {
  "dec:harlow-payments": { title: "Usar Stripe para los pagos de la tienda online de Harlow", decision: "Usar Stripe para los pagos con tarjeta de la tienda online de Harlow.", context: "Las charcuterías ya usan Stripe en sus cajas." },
  "dec:kestrel-app-payments": { title: "Usar Stripe para las señales en la app de reservas de Kestrel", decision: "Cobrar las señales con tarjeta por Stripe en la app de reservas de Kestrel.", context: "Los desarrolladores ya lo conocían de trabajos anteriores." },
  "dec:kestrel-site-payments": { title: "Usar Mollie para las señales en la web de reservas de Kestrel", decision: "Cobrar las señales con Mollie en la web de reservas de Kestrel.", context: "La web de Kestrel ya usa Mollie." },
  "dec:orrin-planner-hosting": { title: "Usar Hetzner para alojar el planificador de rutas de Orrin", decision: "Alojar el planificador de rutas de Orrin en un montaje dedicado en Hetzner.", context: "Era la opción más barata que podía crecer en el pico de Navidad." },
  "dec:orrin-driver-hosting": { title: "Usar Fly.io para alojar la app de conductores de Orrin", decision: "Alojar la app de conductores de Orrin en Fly.io.", context: "Es lo que menos mantenimiento pide a un equipo pequeño." },
  "dec:orrin-driver-backups": { title: "Guardar en Fráncfort las copias nocturnas de la app de conductores de Orrin", decision: "Guardar en Fráncfort las copias nocturnas de los datos de la app de conductores durante 30 días.", context: "Así los datos se quedan en la UE." },
  "dec:tamsin-payments": { title: "Usar Mollie para los pagos de la tienda online de Tamsin", decision: "Cobrar los pagos con tarjeta de la tienda online de Tamsin con Mollie.", context: "Era la opción más barata para el volumen de la tienda." },
  "dec:velde-app-dropped": { title: "Descartar la app móvil de socios de Velde", decision: "El club descartó la app móvil aparte.", context: "La web de socios funciona bien en el teléfono, y una app habría doblado el coste." },
});
export const CALLERS = EN.CALLERS;
