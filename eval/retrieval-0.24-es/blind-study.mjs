const M = (k) => [[`mtg:${k}`], [`src:${k}`]];
const S = (...ids) => ids.map((i) => [i]);
let n = 0;
const q = (style, question, sets, fact) => ({ id: `bl-${String(++n).padStart(2, "0")}`, style, question, sets, fact });

export const BLIND = [
  q("forms", "¿Quién tiene que dar la aprobación para que publiquemos cambios en la tienda de Harlow?", M("harlow-shop-0212"), "Inés aprueba cada despliegue"),
  q("forms", "Si Harlow nos pide trabajos que se salgan de lo acordado para la tienda, ¿a cuánto les cobraremos la hora?", M("harlow-shop-kickoff"), "90 €"),
  q("forms", "¿En qué plazo quedaron los de Harlow en pagarnos las facturas de la tienda online?", M("harlow-shop-kickoff"), "30 días siguientes"),
  q("forms", "Las facturaciones del portal de Brightwater, ¿quién las aprobará?", M("bw-portal-kickoff"), "Maren Holt.*aprueba las facturas"),
  q("forms", "¿Cuántos íbamos a ser trabajando en la app de Kestrel?", [...M("kestrel-app-kickoff"), ...S("prj:kestrel-app")], "cinco personas|team_size: 5"),
  q("forms", "¿Le habíamos descontado algo a Harlow por adelantarnos todo el pago de la web?", M("harlow-site-kickoff"), "10 ?% de descuento"),
  q("forms", "¿Dónde guardaremos las copias de los datos de los conductores de Orrin?", [...M("orrin-driver-kickoff"), ...S("dec:orrin-driver-backups")], "Fráncfort"),
  q("forms", "¿Cuántos socios se habían registrado en la web de Velde al mes de lanzarla?", M("velde-review"), "412 socios"),

  q("synonyms", "¿Cuánta plata tiene apartada el estudio este año para la herramienta de fichar horas?", [...M("timetracker-kickoff"), ...S("prj:timetracker")], "6\\.000 €|6000 EUR"),
  q("synonyms", "¿Con qué pasarela cogemos las fianzas en la página de Kestrel para las primeras visitas?", [...M("kestrel-site-kickoff"), ...S("dec:kestrel-site-payments")], "Mollie"),
  q("synonyms", "¿Cuánto nos comprometimos a tardar como mucho en contestarles a los arrendatarios de Brightwater?", M("bw-portal-kickoff"), "dos días laborables"),
  q("synonyms", "En sótanos sin cobertura, ¿los operarios de Brightwater pueden mandar imágenes de las averías desde el móvil?", M("bw-repairs-signoff"), "sin conexión"),
  q("synonyms", "¿Por qué el equipo ciclista renunció a tener su propia aplicación?", [...M("velde-kickoff"), ...S("dec:velde-app-dropped")], "doblado el coste"),
  q("synonyms", "¿Qué empresa nos va a hospedar el organizador de recorridos de reparto de Orrin?", [...M("orrin-planner-hosting"), ...S("dec:orrin-planner-hosting")], "Hetzner"),
  q("synonyms", "¿Qué pega le puso la dueña de la librería a la agenda de actos?", M("tamsin-events-review"), "filtros"),
  q("synonyms", "¿Cuánto les cubrimos gratis los fallos a los de Brightwater en el programa de arreglos que usan sus técnicos en la calle?", M("bw-repairs-signoff"), "18 meses"),

  q("accents", "cuanto es el presupuesto de la tienda online de harlow", [...M("harlow-shop-kickoff"), ...S("prj:harlow-shop")], "42\\.000 €|42000 EUR"),
  q("accents", "quien es la disenadora del portal de inquilinos", [...M("bw-portal-kickoff"), ...S("per:amara")], "Amara|Diseñadora en el estudio\\. Trabaja en el portal"),
  q("accents", "en que mes y ano sale la app de conductores de orrin", [...M("orrin-driver-kickoff"), ...S("prj:orrin-driver")], "enero de 2027|2027-01"),
  q("accents", "con cuanta antelacion les llega el sms de la cita a los pacientes de kestrel", M("kestrel-app-kickoff"), "24 horas antes"),
  q("accents", "en que idiomas esta la web del club velde", M("velde-kickoff"), "neerland"),
  q("accents", "quien es el director de operaciones de orrin", S("per:jonas"), "director de operaciones"),
  q("accents", "cuantos almacenes entran en la primera fase del planificador", [...M("orrin-planner-kickoff"), ...S("prj:orrin-planner")], "siete almacenes|depots_at_launch: 7"),
  q("accents", "las senales de la app de reservas de kestrel por donde se cobran", [...M("kestrel-app-kickoff"), ...S("dec:kestrel-app-payments")], "Stripe"),

  q("dates", "¿Qué día de noviembre de 2025 salió al aire la web de Harlow?", M("harlow-site-live"), "4 de noviembre de 2025"),
  q("dates", "Desde febrero de 2026, ¿para qué mes quedó la salida de la tienda de Harlow?", [...M("harlow-shop-0212"), ...S("prj:harlow-shop")], "abril de 2026|2026-04"),
  q("dates", "Tras el tercer trimestre, ¿cuánto nos quedaba del portal de Brightwater para el resto de 2026?", M("bw-portal-q3"), "31\\.500 €"),
  q("dates", "¿Cuál es la fecha tope de este año 2026 para tener la app de Kestrel en las tiendas?", [...M("kestrel-app-kickoff"), ...M("kestrel-app-0305"), ...S("prj:kestrel-app")], "30 de junio|2026-06-30"),
  q("dates", "¿En cuánto quedó el gasto de la app de Kestrel a partir de marzo de 2026?", [...M("kestrel-app-0305"), ...S("prj:kestrel-app")], "65\\.000 €|65000 EUR"),
  q("dates", "¿Qué proyecto teníamos previsto lanzar en septiembre de 2026?", [...M("bw-portal-kickoff"), ...S("prj:bw-portal")], "septiembre de 2026|2026-09"),
  q("dates", "¿Antes de qué día de marzo de 2026 tenía que estar listo el calendario de la librería?", [...M("tamsin-events-kickoff"), ...S("prj:tamsin-events")], "20 de marzo|2026-03-20"),
  q("dates", "¿En qué mes de 2026 abre la tienda online de Tamsin?", [...M("tamsin-shop-kickoff"), ...S("prj:tamsin-shop")], "mayo de 2026|2026-05"),

  q("short", "presupuesto web presentación Harlow", [...M("harlow-site-kickoff"), ...S("prj:harlow-site")], "18\\.000 €|18000 EUR"),
  q("short", "tarifa hora cambios Tamsin", M("tamsin-shop-kickoff"), "85 €"),
  q("short", "coste mensual hosting planificador Orrin", [...M("orrin-planner-hosting"), ...S("prj:orrin-planner")], "640 €|640 EUR"),
  q("short", "horas soporte mensual portal Brightwater", [...M("bw-portal-kickoff"), ...S("prj:bw-portal")], "20 horas|support_hours_per_month: 20"),
  q("short", "plazo respuesta reparaciones urgentes", M("bw-repairs-signoff"), "4 horas"),
  q("short", "conservación horas empleado que marcha", M("timetracker-kickoff"), "12 meses"),
  q("short", "alojamiento app conductores precio", [...M("orrin-driver-kickoff"), ...S("prj:orrin-driver")], "210 €|210 EUR"),
  q("short", "jefe proyecto calendario eventos librería", S("prj:tamsin-events", "per:callum"), "Callum"),
];
