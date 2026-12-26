import { ENGLISH, queryTerms, queryWords, QUERY_STOPWORDS, type SearchLanguage } from "./query.ts";

const words = (list: string): string[] => list.split(" ");

const SPANISH_STOPWORDS: ReadonlySet<string> = new Set([
  ...QUERY_STOPWORDS,
  ...words("cual cuales cuando cuanta cuantas cuanto cuantos donde quien quienes adonde"),
  ...words("ante cada desde entre hacia hasta segun sin sobre tras"),
  ...words("le les me mi mis nos nuestra nuestras nuestro nuestros sus te tu tus yo ya si no ni pero mas muy tan asi"),
  ...words("esa esas ese eso esos esta estas este esto estos unas unos algo alguien"),
  ...words("ser son era eran fue fueron sera seran estan estaba estara ha han he hemos hay haber habia hubo tiene tienen tenemos tenia tener"),
]);

const SPANISH_MARKS: ReadonlySet<string> = new Set(words("el la los las un una del al de que cual cuales cuando cuanto cuanta cuantos cuantas donde quien quienes como por para con en y se su sus nos nuestro nuestra nuestros nuestras es son fue fueron eran esta estan hay ha han hemos tiene tienen tenemos sobre desde hasta entre segun sin le lo este esto ese esa"));
const AMBIGUOUS_MARKS: ReadonlySet<string> = new Set(words("sin hay ha han son lo es y se le nos ese"));
const ENGLISH_MARKS: ReadonlySet<string> = new Set(words("the a an and are as at be been by can could did do does for from has have how if in into is it its my of on or our should that their then there these they this to until us was we were what when where which who why will with would you your about after any before not s"));
const ENGLISH_PHRASES = /(?<!\p{L})(?:en route|en masse|en suite|per se|de facto|de luxe|al fresco|a la carte|a la mode)(?!\p{L})/giu;
const ALSO_ENGLISH: ReadonlySet<string> = new Set(words("mayo julio reunion opinion clave claves personas mover grave graves inversion suspender registrar responder interlocutor pimiento pimientos scion suspicion coercion asuncion concepcion"));

type Bilingual = readonly [spanish: readonly string[], english: readonly string[]];

const GROUPS: readonly Bilingual[] = ([
  ["presupuesto dinero gasto plata importe inversion", "budget money spend"],
  ["lanzamiento estrenar publicar inaugurar", "launch live"],
  ["aprobar autorizar firmar validar", "approve sign"],
  ["factura recibo", "invoice bill"],
  ["despliegue", "version release deployment deploy"],
  ["copia respaldo", "backup copies"],
  ["conferencia charla ponencia", "conference talk"],
  ["mensaje", "sms text"],
  ["aplazar retrasar posponer mover demorar atrasar", "postpone move delay"],
  ["diseño", "designer design"],
  ["respuesta contestar responder atender", "reply answer response"],
  ["plazo limite vencimiento", "deadline"],
  ["alojamiento hospedaje servidor nube infraestructura", "hosting server cloud"],
  ["equipo personas gente", "team people"],
  ["coste costo precio tarifa", "cost price rate"],
  ["reunion", "meeting"],
  ["contraseña clave sesion autenticacion", "password login authentication"],
  ["correo", "email mail"],
  ["contrato convenio", "contract agreement"],
  ["garantia", "warranty guarantee"],
  ["idioma lengua", "language"],
  ["traduccion", "translation"],
  ["contacto interlocutor", "contact"],
  ["entrega reparto envio", "delivery shipping"],
  ["descartar cancelar anular suspender", "cancel drop"],
  ["movil telefono celular", "mobile phone"],
  ["pago abonar cobrar", "payment charge"],
  ["decidir acordar acuerdo pactar elegir escoger", "decision decide agree choose"],
  ["riesgo", "risk"],
  ["descuento rebaja", "discount"],
  ["guardar almacenar conservar", "store keep"],
  ["opinar opinion comentario gustar parecer", "feedback"],
  ["recordatorio aviso alerta notificacion", "reminder notification"],
  ["sitio pagina", "web website site portal"],
  ["aplicacion", "app application"],
  ["tienda comercio", "shop ecommerce commerce"],
  ["desarrollador programador", "developer programmer"],
  ["registrar inscribir apuntar", "register signup"],
  ["urgente grave emergencia", "urgent emergency"],
  ["soporte ayuda mantenimiento asistencia", "support maintenance"],
] as const).map(([spanish, english]) => [words(spanish), words(english)]);

const MONTHS: readonly Bilingual[] = ([
  ["enero", "january 01"], ["febrero", "february 02"], ["marzo", "march 03"], ["abril", "april 04"], ["mayo", "may 05"], ["junio", "june 06"],
  ["julio", "july 07"], ["agosto", "august 08"], ["septiembre setiembre", "september 09"], ["octubre", "october 10"], ["noviembre", "november 11"], ["diciembre", "december 12"],
] as const).map(([spanish, english]) => [words(spanish), words(english)]);

export const SPANISH_GROUPS = { groups: GROUPS, months: MONTHS };

const ENDINGS = words("amiento imiento acion icion adora ador ieron iendo arian erian irian ando aron aban aran eran iran aba ada ado ida ido ara era ero ira ian ia io ar er ir an en");

const fold = (text: string): string => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

function singular(word: string): string {
  if (word.endsWith("ces")) return `${word.slice(0, -3)}z`;
  if (word.endsWith("eses") && word.length > 6) return word.slice(0, -4);
  if (word.endsWith("ais")) return word;
  if (/[^aeiou]es$/.test(word) && word.length > 5) return word.slice(0, -2);
  return /[^s]s$/.test(word) ? word.slice(0, -1) : word;
}

const leastLeft = (ending: string): number => (ending.length > 3 || /^[aei]r$/.test(ending) ? 3 : 4);

export function spanishStem(word: string): string {
  if (!/^[a-z]+$/.test(word) || word.length < 4) return word;
  const one = singular(word);
  const ending = ENDINGS.find((suffix) => one.endsWith(suffix) && one.length - suffix.length >= leastLeft(suffix));
  const root = ending !== undefined ? one.slice(0, -ending.length) : one.length >= 4 ? one.replace(/[aeo]$/, "") : one;
  return root.replace(/qu$/, "c").replace(/gu$/, "g").replace(/ue(?=[^aeiou]+$)/, "o").replace(/ie(?=[^aeiou]+$)/, "e");
}

const asked = (word: string): boolean => !SPANISH_STOPWORDS.has(word);

export const SPANISH: SearchLanguage = {
  terms: (question) => queryTerms(question).filter(asked),
  nameWords: (name) => queryWords(name).filter(asked),
  stem: spanishStem,
  groups: [...GROUPS, ...MONTHS].map(([spanish, english]) => [...spanish, ...english].map(fold)),
  whole: (term) => term.length < 5,
};

const SPANISH_WORDS: ReadonlySet<string> = new Set([...GROUPS, ...MONTHS].flatMap(([spanish]) => spanish.map(fold))
  .flatMap((word) => [word, /[aeiou]$/.test(word) ? `${word}s` : `${word}es`]));
const MONTH_NAMES: ReadonlySet<string> = new Set(MONTHS.flatMap(([spanish]) => spanish));

const capitalised = (word: string | undefined): boolean => word !== undefined && /^\p{Lu}/u.test(word);

const onlySpanish = (written: string, shouted: boolean): boolean => {
  const word = fold(written);
  if (MONTH_NAMES.has(word) && capitalised(written) && !shouted) return false;
  if (word === written.toLowerCase() && ALSO_ENGLISH.has(word)) return false;
  return SPANISH_WORDS.has(word) || /(?:cion(?:es)?|mientos?)$/.test(word);
};

function partOfName(written: readonly string[], at: number, shouted: boolean): boolean {
  const word = written[at]!;
  if (!shouted && word.length > 1 && word === word.toUpperCase()) return true;
  if (capitalised(word)) return at > 0 || capitalised(written[at + 1]);
  const before = written.slice(0, at).filter((other) => !SPANISH_MARKS.has(other)).at(-1);
  const after = written.slice(at + 1).find((other) => !SPANISH_MARKS.has(other));
  return SPANISH_MARKS.has(fold(word)) && capitalised(before) && capitalised(after);
}

export function languageOf(question: string): SearchLanguage {
  const written = question.normalize("NFC").replace(ENGLISH_PHRASES, " ").split(/[^\p{L}\p{N}]+/u).filter((word) => word !== "");
  const shouted = question === question.toUpperCase();
  const counted = written.filter((_, at) => !partOfName(written, at, shouted)).map(fold);
  const marks = counted.filter((word) => SPANISH_MARKS.has(word));
  const alone = marks.length === 1 && AMBIGUOUS_MARKS.has(marks[0]!);
  const spanish = (alone ? 0 : marks.length) + (/[¿¡]/.test(question) ? 2 : 0);
  const english = counted.filter((word) => ENGLISH_MARKS.has(word)).length;
  if (spanish !== english) return spanish > english ? SPANISH : ENGLISH;
  return spanish === 0 && written.some((word) => onlySpanish(word, shouted)) ? SPANISH : ENGLISH;
}
