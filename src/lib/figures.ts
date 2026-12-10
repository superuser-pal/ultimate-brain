export interface Figure { values: Set<string>; units: readonly string[]; checked: boolean }
export interface Day { y: number | null; m: number | null; d: number }
export interface Figures { numbers: Figure[]; days: Day[]; inWords: Set<string> }
export interface Claimed { numbers: Figure[]; days: Day[][] }

const MONTH_NAMES = [
  ["january", "jan", "enero", "ene"], ["february", "feb", "febrero"], ["march", "mar", "marzo"], ["april", "apr", "abril", "abr"],
  ["may", "mayo"], ["june", "jun", "junio"], ["july", "jul", "julio"], ["august", "aug", "agosto", "ago"],
  ["september", "sep", "sept", "septiembre", "setiembre"], ["october", "oct", "octubre"], ["november", "nov", "noviembre"], ["december", "dec", "diciembre", "dic"],
];
const MONTHS = new Map(MONTH_NAMES.flatMap((names, index) => names.map((name) => [name, index + 1] as const)));

const DOLLARS = ["USD", "CAD", "AUD", "MXN", "ARS", "COP", "CLP"];
const UNITS: ReadonlyArray<readonly [readonly string[], readonly string[]]> = [
  [["EUR"], ["€", "eur", "euro", "euros"]],
  [DOLLARS, ["$", "dollar", "dollars", "dólar", "dólares", "dolares"]],
  [["USD"], ["us$", "usd"]],
  ...DOLLARS.slice(1).map((code) => [[code], [code.toLowerCase()]] as const),
  [["GBP"], ["£", "gbp"]],
  [["GBP", "lb"], ["pound", "pounds", "libra", "libras"]],
  [["JPY", "CNY"], ["¥"]], [["JPY"], ["jpy", "yen", "yenes"]], [["CNY"], ["cny", "yuan"]], [["CHF"], ["chf"]], [["BRL"], ["r$", "brl"]], [["INR"], ["₹", "inr"]],
  [["MXN", "ARS", "COP", "CLP"], ["peso", "pesos"]],
  [["%"], ["%", "percent", "per cent", "pct", "por ciento"]],
  [["s"], ["s", "sec", "secs", "second", "seconds", "segundo", "segundos"]],
  [["ms"], ["ms", "millisecond", "milliseconds", "milisegundos"]],
  [["min"], ["min", "mins", "minute", "minutes", "minuto", "minutos"]],
  [["h"], ["h", "hr", "hrs", "hour", "hours", "hora", "horas"]],
  [["day"], ["day", "days", "día", "días", "dia", "dias"]],
  [["week"], ["week", "weeks", "semana", "semanas"]],
  [["month"], ["month", "months", "mes", "meses"]],
  [["quarter"], ["quarter", "quarters", "trimestre", "trimestres"]],
  [["year"], ["year", "years", "yr", "yrs", "año", "años"]],
  [["km/h"], ["km/h"]], [["km"], ["km", "kilometre", "kilometres", "kilometer", "kilometers", "kilómetro", "kilómetros"]],
  [["m2"], ["m²", "m2", "sqm"]], [["m"], ["metre", "metres", "meter", "meters", "metro", "metros"]],
  [["cm"], ["cm"]], [["mm"], ["mm"]], [["mi"], ["mile", "miles", "milla", "millas"]], [["ft"], ["ft", "foot", "feet"]],
  [["kg"], ["kg", "kilo", "kilos", "kilogram", "kilograms", "kilogramo", "kilogramos"]],
  [["g"], ["g", "gram", "grams", "gramo", "gramos"]], [["mg"], ["mg"]], [["t"], ["t", "tonne", "tonnes", "ton", "tons", "tonelada", "toneladas"]], [["lb"], ["lb", "lbs"]],
  [["l"], ["l", "litre", "litres", "liter", "liters", "litro", "litros"]], [["ml"], ["ml"]],
  [["kb"], ["kb"]], [["mb"], ["mb"]], [["gb"], ["gb"]], [["tb"], ["tb"]],
  [["w"], ["w", "watt", "watts"]], [["kw"], ["kw"]], [["mw"], ["mw"]], [["kwh"], ["kwh"]], [["°c"], ["°c", "ºc"]], [["°f"], ["°f", "ºf"]],
];
const UNIT_CODES = new Map(UNITS.flatMap(([codes, names]) => names.map((name) => [name, codes] as const)));
const CURRENCY_CODES = new Set(["EUR", ...DOLLARS, "GBP", "JPY", "CNY", "CHF", "BRL", "INR"]);
const escaped = (text: string): string => text.replace(/[$/.]/g, "\\$&");
const alternatives = (names: readonly string[]): string => [...names].sort((a, b) => b.length - a.length).map(escaped).join("|");
const UNIT = `(?:${alternatives([...UNIT_CODES.keys()])})(?![\\p{L}\\p{N}])`;
const CURRENCY = alternatives([...UNIT_CODES].filter(([, codes]) => codes.every((code) => CURRENCY_CODES.has(code))).map(([name]) => name));

const ZEROS: Readonly<Record<string, number>> = { k: 3, thousand: 3, mil: 3, m: 6, mn: 6, mio: 6, million: 6, millions: 6, millón: 6, millon: 6, millones: 6, bn: 9, billion: 9 };
const SCALE = new RegExp(`^\\s?(${alternatives(Object.keys(ZEROS))})(?=${CURRENCY}|[^\\p{L}\\p{N}]|$)`, "iu");
const UNIT_AFTER = new RegExp(`^(?:\\s+(?:de|of)\\s+|[\\s-]{0,2})(${UNIT})`, "iu");
const CURRENCY_BEFORE = new RegExp(`(?<!\\p{L})(${CURRENCY})\\s?$`, "iu");
const GLUED_CURRENCY = new RegExp(`(?<!\\p{L})(${CURRENCY})(?=\\d)`, "giu");

const NUMBER_WORDS = "one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|half|couple|dozen|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciséis|diecisiete|dieciocho|diecinueve|veinte|veinti\\p{L}+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|\\p{L}+cientos|\\p{L}+cientas|quinientos|quinientas|mil|millón|millones|medio|media|docena";
const IN_WORDS = new RegExp(`(?<![\\p{L}\\p{N}]|\\p{N}[\\s-])((?:${NUMBER_WORDS})(?:[\\s-]+(?:and\\s+|y\\s+)?(?:${NUMBER_WORDS}))*)(?![\\p{L}\\p{N}])(?:(?:\\s+(?:de|of)\\s+|[\\s-]+)(${UNIT}))?`, "giu");
const LARGE_WORD = /hundred|thousand|million|billion|mil/iu;
const ONE_OF_UNIT = new RegExp(`(?<![\\p{L}\\p{N}])(?:an?|una?)\\s+(${UNIT})`, "giu");

const GAP = "[ \\u00a0\\u202f\\u2009]";
const TOKEN = `\\d+(?:(?:[.,'’]|${GAP}(?=\\d{3}(?!\\d)))\\d+)*`;
const WRITTEN = new RegExp(`(?<![\\p{L}\\p{N}_]|\\p{L}-|\\d[.,:/])${TOKEN}`, "gu");
const ANYWHERE = new RegExp(`(?<!\\d|\\d[.,])${TOKEN}`, "gu");
const GROUPED = /^\d{1,3}(?:([.,' ])\d{3})(?:\1\d{3})*$/;
const GROUPED_DECIMAL = /^(\d{1,3}(?:([.,' ])\d{3})(?:\2\d{3})*)(?!\2)[.,](\d+)$/;
const LAKHS = /^\d{1,2}(?:,\d{2})+,\d{3}$/;
const DECIMAL = /^(\d+)[.,](\d+)$/;

const ORDINAL = "(?:st|nd|rd|th|º|ª|\\.)?";
const JOIN = "\\s*(?:[-–—]|to|and|al?|y)\\s*";
const YMD = /(?<![\d.])(\d{4})([-/.])(\d{1,2})\2(\d{1,2})(?!\d|\.\d)/g;
const NUMERIC = /(?<![\d./-])(\d{1,2})([-/.])(\d{1,2})\2(\d{4})(?!\d|\.\d)|(?<![\d./-])(\d{1,2})\/(\d{1,2})\/(\d{2})(?![\d/])/g;
const DAY_FIRST = new RegExp(`(?<![\\d.,:/])(?:(\\d{1,2})${ORDINAL}${JOIN})?(\\d{1,2})${ORDINAL}\\s+(?:de\\s+|of\\s+)?(\\p{L}{3,})\\.?(?:\\s+(?:de\\s+|del\\s+|of\\s+)?(\\d{4})(?!\\d|[.,]\\d))?`, "giu");
const MONTH_FIRST = new RegExp(`(?<!\\p{L})(${alternatives([...MONTHS.keys()])})\\.?\\s+(\\d{1,2})${ORDINAL}(?:${JOIN}(\\d{1,2})${ORDINAL})?(?!\\d)(?:,?\\s+(\\d{4})(?!\\d|[.,]\\d))?`, "giu");

interface Dated { start: number; end: number; days: Day[][] }

const real = (day: Day): boolean => day.d >= 1 && day.d <= 31 && (day.m === null || (day.m >= 1 && day.m <= 12));
const whole = (day: Day): boolean => day.y !== null && day.m !== null;

function datesIn(text: string): Dated[] {
  const found: Dated[] = [];
  const add = (match: RegExpMatchArray, days: Day[][]): void => {
    const kept = days.map((readings) => readings.filter(real)).filter((readings) => readings.length > 0);
    if (kept.length > 0) found.push({ start: match.index!, end: match.index! + match[0].length, days: kept });
  };
  for (const match of text.matchAll(YMD)) add(match, [[{ y: Number(match[1]), m: Number(match[3]), d: Number(match[4]) }]]);
  for (const match of text.matchAll(NUMERIC)) {
    const [first, second] = [Number(match[1] ?? match[5]), Number(match[3] ?? match[6])];
    const y = match[4] === undefined ? 2000 + Number(match[7]) : Number(match[4]);
    add(match, [[{ y, m: second, d: first }, ...(first === second ? [] : [{ y, m: first, d: second }])]]);
  }
  const named = (match: RegExpMatchArray, month: string, days: Array<string | undefined>, year: string | undefined): void => {
    const m = MONTHS.get(month.toLowerCase()) ?? null;
    if (m === null && year === undefined) return;
    add(match, days.filter((day) => day !== undefined).map((day) => [{ y: year === undefined ? null : Number(year), m, d: Number(day) }]));
  };
  for (const match of text.matchAll(DAY_FIRST)) named(match, match[3]!, [match[1], match[2]], match[4]);
  for (const match of text.matchAll(MONTH_FIRST)) named(match, match[1]!, [match[2], match[3]], match[4]);
  return found;
}

const iso = (day: Day): string => `${day.y}-${String(day.m).padStart(2, "0")}-${String(day.d).padStart(2, "0")}`;

export function writeDatesAsDays(text: string): string {
  const exact = datesIn(text).filter((entry) => entry.days.length === 1 && entry.days[0]!.length === 1 && whole(entry.days[0]![0]!)).sort((a, b) => a.start - b.start);
  const parts: string[] = [];
  let from = 0;
  for (const { start, end, days } of exact) {
    if (start < from) continue;
    parts.push(text.slice(from, start), iso(days[0]![0]!));
    from = end;
  }
  return [...parts, text.slice(from)].join("").replace(/(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?/g, "$1");
}

function canonical(integer: string, fraction: string, zeros = 0): string {
  const padded = fraction.padEnd(zeros, "0");
  const left = `${integer}${padded.slice(0, zeros)}`.replace(/^0+(?=\d)/, "");
  const right = padded.slice(zeros).replace(/0+$/, "");
  return right === "" ? left : `${left}.${right}`;
}

function readingsOf(token: string): Array<[string, string]> {
  const plain = token.replace(/[   ]/g, " ").replace(/’/g, "'");
  const digits = (text: string): string => text.replace(/\D/g, "");
  if (/^\d+$/.test(plain)) return [[plain, ""]];
  const readings: Array<[string, string]> = [];
  const grouped = GROUPED.test(plain) || LAKHS.test(plain);
  if (grouped) readings.push([digits(plain), ""]);
  const decimal = DECIMAL.exec(plain);
  if (decimal !== null && !(grouped && decimal[2] === "000")) readings.push([decimal[1]!, decimal[2]!]);
  const both = decimal === null ? GROUPED_DECIMAL.exec(plain) : null;
  if (both !== null) readings.push([digits(both[1]!), both[3]!]);
  return readings;
}

function figureAt(text: string, token: string, start: number): Figure | null {
  const readings = readingsOf(token);
  if (readings.length === 0) return null;
  let rest = text.slice(start + token.length, start + token.length + 40);
  const before = CURRENCY_BEFORE.exec(text.slice(Math.max(0, start - 10), start))?.[1];
  const scale = SCALE.exec(rest);
  if (scale !== null) rest = rest.slice(scale[0].length);
  const after = UNIT_AFTER.exec(rest)?.[1];
  const word = scale?.[1]?.toLowerCase();
  const zeros = word === undefined ? 0 : ZEROS[word]!;
  const metresOrMillions = scale?.[1] === "m" && after === undefined && before === undefined;
  const values = new Set(readings.map(([integer, fraction]) => canonical(integer, fraction, zeros)));
  if (metresOrMillions) for (const [integer, fraction] of readings) values.add(canonical(integer, fraction));
  const units = UNIT_CODES.get((before ?? after ?? "").toLowerCase()) ?? [];
  const large = [...values].some((value) => value.split(".")[0]!.length >= 4);
  const gluedToWord = scale === null && after === undefined && /^[\p{L}_]/u.test(rest);
  const time = /^:\d/.test(rest);
  return { values, units, checked: !gluedToWord && !time && (units.length > 0 || metresOrMillions || large) };
}

function numbersIn(text: string, pattern: RegExp): Figure[] {
  return [...text.matchAll(pattern)].flatMap((match) => figureAt(text, match[0], match.index) ?? []);
}

export function claimedFigures(raw: string): Claimed {
  const text = raw.replace(GLUED_CURRENCY, "$1 ");
  const dates = datesIn(text).filter((entry) => entry.days.every((readings) => readings.every(whole)));
  let rest = text;
  for (const { start, end } of dates) rest = rest.slice(0, start) + "·".repeat(end - start) + rest.slice(end);
  return { numbers: numbersIn(rest, WRITTEN).filter((figure) => figure.checked), days: dates.flatMap((entry) => entry.days) };
}

export function figuresIn(raw: string): Figures {
  const text = raw.replace(GLUED_CURRENCY, "$1 ");
  const numbers = numbersIn(text, ANYWHERE);
  for (const match of text.matchAll(new RegExp(`(?<!\\d)\\d+(?=[,.${GAP.slice(1, -1)}])|(?<=\\d[,.${GAP.slice(1, -1)}])\\d{4,}(?!\\d)`, "gu"))) {
    if (match[0].length >= 4) numbers.push({ values: new Set([canonical(match[0], "")]), units: [], checked: false });
  }
  for (const match of text.matchAll(ONE_OF_UNIT)) numbers.push({ values: new Set(["1"]), units: UNIT_CODES.get(match[1]!.toLowerCase()) ?? [], checked: false });
  const inWords = new Set<string>();
  for (const match of text.matchAll(IN_WORDS)) {
    for (const code of match[2] === undefined ? [] : UNIT_CODES.get(match[2].toLowerCase()) ?? []) inWords.add(code);
    if (match[2] === undefined && LARGE_WORD.test(match[1]!)) inWords.add("");
  }
  return { numbers, days: datesIn(text).flatMap((entry) => entry.days.flat()), inWords };
}

export function holdsNumber(figures: Figures, claimed: Figure): boolean {
  if (claimed.units.length === 0 ? figures.inWords.has("") : claimed.units.some((unit) => figures.inWords.has(unit))) return true;
  return figures.numbers.some((figure) => [...claimed.values].some((value) => figure.values.has(value))
    && (claimed.units.length === 0 || figure.units.length === 0 || claimed.units.some((unit) => figure.units.includes(unit))));
}

export function holdsDay(figures: Figures, readings: readonly Day[]): boolean {
  return readings.some((claimed) => figures.days.some((day) => day.d === claimed.d && (day.m === null || day.m === claimed.m) && (day.y === null || day.y === claimed.y)));
}
