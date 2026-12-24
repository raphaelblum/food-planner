// Import from a pasted Cookidoo link. Cookidoo serves the ingredients of a
// recipe without a login: once in a schema.org JSON-LD block and once as
// <recipe-ingredient> markup. The markup is the better source because it keeps
// the ingredient name apart from amount and unit; the JSON-LD is the fallback
// for pages whose markup doesn't parse (localised pages put the amount into the
// name, for instance).
import type { DatabaseSync } from "node:sqlite";
import { ensureUnit, listUnits, type Unit } from "./units.ts";
import { httpMessage } from "./http.ts";

export interface ImportedIngredient {
  name: string;
  /** null when the page states no amount — the editor asks for one. */
  amount: number | null;
  unitId: number;
  unit: string;
}

export interface ImportedRecipe {
  name: string;
  servings: number | null;
  activeMin: number | null;
  totalMin: number | null;
  ingredients: ImportedIngredient[];
}

/** The units of the import are resolved against the list, which can grow by it. */
export interface CookidooImport {
  recipe: ImportedRecipe;
  units: Unit[];
}

/** Ingredient as read off the page, before the unit list has a say. */
interface ParsedIngredient {
  name: string;
  amount: number | null;
  unit: string | null;
}

export interface ParsedRecipe {
  name: string;
  servings: number | null;
  activeMin: number | null;
  totalMin: number | null;
  ingredients: ParsedIngredient[];
}

/**
 * Every Cookidoo country site, e.g. cookidoo.at, cookidoo.co.uk,
 * cookidoo.international. Narrow on purpose: the server fetches this URL, so
 * anything else has no business reaching it.
 */
const HOST = /^(?:www\.)?cookidoo\.(?:international|[a-z]{2,3}(?:\.[a-z]{2,3})?)$/;

export function isCookidooUrl(raw: string): boolean {
  try {
    const url = new URL(raw.trim());
    return (url.protocol === "https:" || url.protocol === "http:") && HOST.test(url.hostname);
  } catch {
    return false;
  }
}

/** Fetch, read, and resolve the units — everything the API route needs. */
export async function importCookidoo(db: DatabaseSync, raw: string): Promise<CookidooImport> {
  const url = raw.trim();
  if (!isCookidooUrl(url)) {
    throw httpMessage(400, "Das ist kein Cookidoo-Link.");
  }

  const parsed = parseCookidoo(await fetchPage(url));
  const ingredients = parsed.ingredients.map((i) => {
    // No unit on the page means a countable thing ("1 Zwiebel").
    const unit = i.unit ?? "Stück";
    return { name: i.name, amount: i.amount, unit, unitId: ensureUnit(db, unit) };
  });

  return {
    recipe: { ...parsed, ingredients },
    units: listUnits(db),
  };
}

async function fetchPage(url: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
      headers: {
        // Without a browser user agent Cookidoo answers with a stub page.
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        "accept-language": "de-AT,de;q=0.9",
      },
    });
  } catch {
    throw httpMessage(504, "Cookidoo ist nicht erreichbar. Ist das Netz da?");
  }

  if (res.status === 404) throw httpMessage(404, "Dieses Rezept gibt es auf Cookidoo nicht (mehr).");
  if (!res.ok) throw httpMessage(502, `Cookidoo antwortet mit ${res.status}.`);
  return await res.text();
}

// ---- Reading the page ----

/**
 * Pulls name, times, servings and ingredients out of the page. Exported
 * separately from the fetching so it can be tested against saved HTML.
 */
export function parseCookidoo(html: string): ParsedRecipe {
  const data = recipeJsonLd(html);

  const name = text(data?.name) ?? pageTitle(html);
  if (!name) throw httpMessage(422, "Aus dem Link ließ sich kein Rezept lesen.");

  const ingredients = ingredientsFromMarkup(html) ?? ingredientsFromJsonLd(data);
  if (ingredients.length === 0) {
    throw httpMessage(422, "Aus dem Link ließen sich keine Zutaten lesen.");
  }

  const totalMin = minutes(text(data?.totalTime) ?? text(data?.cookTime));
  const prepMin = minutes(text(data?.prepTime));

  return {
    name,
    servings: servings(data?.recipeYield),
    // Cookidoo's "Vorbereitung" is the closest thing to our active work time.
    // It can exceed the total time on badly maintained recipes, which the
    // recipe table forbids — capping keeps the editor out of that dead end.
    activeMin: prepMin !== null && totalMin !== null ? Math.min(prepMin, totalMin) : prepMin,
    totalMin,
    ingredients,
  };
}

/** The schema.org Recipe block, or undefined if the page has none. */
function recipeJsonLd(html: string): Record<string, unknown> | undefined {
  const blocks = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const block of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(decode(block[1]!));
    } catch {
      continue;
    }
    for (const entry of Array.isArray(data) ? data : [data]) {
      if (entry && typeof entry === "object" && (entry as { "@type"?: unknown })["@type"] === "Recipe") {
        return entry as Record<string, unknown>;
      }
    }
  }
  return undefined;
}

function pageTitle(html: string): string | null {
  const found = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!found) return null;
  // "Pasta Verde - Cookidoo® – das offizielle Thermomix®-Rezept-Portal"
  const title = decode(found[1]!).split(/\s+[-–|]\s+Cookidoo/)[0]!;
  return squash(title) || null;
}

/**
 * The <recipe-ingredient> blocks: name, an optional preparation note we drop
 * (the app plans, it doesn't cook), and amount plus unit in one span.
 * Returns null — not an empty list — when the page has no such markup, so the
 * caller knows to fall back to the JSON-LD.
 */
function ingredientsFromMarkup(html: string): ParsedIngredient[] | null {
  const blocks = [...html.matchAll(/<recipe-ingredient[^>]*>([\s\S]*?)<\/recipe-ingredient>/gi)];
  if (blocks.length === 0) return null;

  const out: ParsedIngredient[] = [];
  for (const block of blocks) {
    const name = span(block[1]!, "name");
    if (!name) continue;
    const { amount, unit } = splitAmount(span(block[1]!, "amount") ?? "");
    // Some localised pages leave the amount span empty and write the amount
    // into the name instead ("850 g d'aubergines").
    out.push(amount === null ? splitLine(name) : { name, amount, unit });
  }
  return out.length > 0 ? out : null;
}

function span(block: string, kind: "name" | "amount"): string | null {
  const found = block.match(
    new RegExp(`<span[^>]*class="[^"]*recipe-ingredient__${kind}[^"]*"[^>]*>([\\s\\S]*?)</span>`, "i"),
  );
  return found ? squash(decode(found[1]!)) || null : null;
}

/** Fallback source: plain lines like "450 g Erbsen, TK". */
function ingredientsFromJsonLd(data: Record<string, unknown> | undefined): ParsedIngredient[] {
  const lines = Array.isArray(data?.recipeIngredient) ? data.recipeIngredient : [];
  const out: ParsedIngredient[] = [];
  for (const raw of lines) {
    const line = squash(decode(String(raw)));
    if (!line) continue;
    out.push(splitLine(line));
  }
  return out;
}

// ---- Amounts, units, times ----

const FRACTIONS: Record<string, number> = {
  "½": 0.5,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "¼": 0.25,
  "¾": 0.75,
  "⅕": 0.2,
  "⅖": 0.4,
  "⅗": 0.6,
  "⅘": 0.8,
  "⅙": 1 / 6,
  "⅛": 0.125,
  "⅜": 0.375,
  "⅝": 0.625,
  "⅞": 0.875,
};

/**
 * Words Cookidoo mixes into the amount ("1 geh. TL", "ca. 200 g"). They say
 * something about cooking, nothing about shopping, so they go.
 */
const FILLER =
  /\b(?:ca|etwa|gut|knapp|geh|gehäufte[rn]?|gestr|gestrichene[rn]?|etwas|einige|reichlich)(?:\.|\b)/gi;

/** Cookidoo's unit spellings mapped onto one spelling per unit. */
const UNIT_ALIASES: Record<string, string> = {
  g: "g",
  gr: "g",
  gramm: "g",
  kg: "kg",
  kilo: "kg",
  kilogramm: "kg",
  ml: "ml",
  milliliter: "ml",
  l: "l",
  liter: "l",
  stück: "Stück",
  stk: "Stück",
  st: "Stück",
  el: "EL",
  esslöffel: "EL",
  tbsp: "EL",
  tl: "TL",
  teelöffel: "TL",
  tsp: "TL",
  prise: "Prise",
  prisen: "Prise",
  msp: "Prise",
  messerspitze: "Prise",
  messerspitzen: "Prise",
  dose: "Dose",
  dosen: "Dose",
  packung: "Packung",
  packungen: "Packung",
  pck: "Packung",
  päckchen: "Packung",
  beutel: "Packung",
  glas: "Glas",
  gläser: "Glas",
  bund: "Bund",
  bünde: "Bund",
  // Not in the starting list, but real units Cookidoo uses. They are created
  // on import, in one spelling each instead of one per plural form.
  stängel: "Stängel",
  zehe: "Zehe",
  zehen: "Zehe",
  scheibe: "Scheibe",
  scheiben: "Scheibe",
  blatt: "Blatt",
  blätter: "Blatt",
  zweig: "Zweig",
  zweige: "Zweig",
  kugel: "Kugel",
  kugeln: "Kugel",
  würfel: "Würfel",
  tropfen: "Tropfen",
  handvoll: "Handvoll",
  tasse: "Tasse",
  tassen: "Tasse",
  becher: "Becher",
  portion: "Portion",
  portionen: "Portion",
};

/** Longest unit name we accept — keeps a stray sentence out of the unit list. */
const UNIT_MAX = 15;

/** A leading amount: "2", "0,5", "1.000", "½", "1 ½", "1 - 2". */
const NUMBER = /^([1-9]\d{0,2}(?:\.\d{3})+(?![\d,])|\d+(?:[.,]\d+)?)?\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅛⅜⅝⅞])?(?:\s*[-–/]\s*\d+(?:[.,]\d+)?)?/;

function unitName(raw: string): string | null {
  const clean = squash(raw).replace(/\.$/, "");
  if (!clean) return null;
  const known = UNIT_ALIASES[clean.toLowerCase()];
  if (known) return known;
  return clean.length <= UNIT_MAX && !/\d/.test(clean) ? clean : null;
}

/** "0,5" → 0.5, and "1.000" → 1000: a German page groups with the point. */
function readNumber(text: string): number {
  if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(text)) return Number(text.replaceAll(".", ""));
  return Number(text.replace(",", "."));
}

/**
 * "5 Stängel" → 5 Stängel, "½ TL" → 0.5 TL, "1 - 2 EL" → 1 EL (the lower
 * bound, so nothing gets bought twice over), "1" → 1 without a unit.
 */
export function splitAmount(raw: string): { amount: number | null; unit: string | null } {
  const clean = squash(decode(raw).replace(FILLER, " "));
  if (!clean) return { amount: null, unit: null };

  // A range ("1 - 2 EL") counts as its lower bound, so nothing is bought twice.
  const number = clean.match(NUMBER);
  const whole = number?.[1] ? readNumber(number[1]) : null;
  const fraction = number?.[2] ? FRACTIONS[number[2]]! : null;
  if (whole === null && fraction === null) {
    // Text without a number ("nach Geschmack") states neither amount nor unit.
    return { amount: null, unit: null };
  }

  return {
    amount: (whole ?? 0) + (fraction ?? 0),
    unit: unitName(clean.slice(number?.[0]?.length ?? 0)),
  };
}

/**
 * "450 g Erbsen, TK" → 450 g Erbsen, TK. Only a known unit is taken as one,
 * so "5 Zwiebeln" keeps its name intact.
 */
function splitLine(line: string): ParsedIngredient {
  const clean = squash(decode(line).replace(FILLER, " "));
  const head = clean.match(NUMBER)?.[0] ?? "";
  const { amount } = splitAmount(head);
  if (amount === null) return { name: clean, amount: null, unit: null };

  const rest = clean.slice(head.length).trim();
  const [first = "", ...others] = rest.split(/\s+/);
  // Only a unit we know is taken as one, so "5 Zwiebeln" keeps its name.
  const known = UNIT_ALIASES[first.toLowerCase().replace(/\.$/, "")];
  return known
    ? { name: others.join(" ") || rest, amount, unit: known }
    : { name: rest || clean, amount, unit: null };
}

/** "PT1H30M" → 90. */
export function minutes(iso: string | null): number | null {
  if (!iso) return null;
  const found = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/i);
  if (!found) return null;
  const total =
    Number(found[1] ?? 0) * 24 * 60 + Number(found[2] ?? 0) * 60 + Number(found[3] ?? 0);
  return total > 0 ? total : null;
}

/** "4 Portionen" → 4. */
function servings(raw: unknown): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value === "number") return Number.isInteger(value) && value > 0 ? value : null;
  const found = String(value ?? "").match(/\d+/);
  const parsed = found ? Number(found[0]) : 0;
  return parsed > 0 ? parsed : null;
}

// ---- Text ----

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  frac12: "½",
  frac13: "⅓",
  frac23: "⅔",
  frac14: "¼",
  frac34: "¾",
  frac18: "⅛",
  szlig: "ß",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  deg: "°",
  eacute: "é",
  reg: "®",
};

function decode(raw: string): string {
  return raw.replace(/&(#x?[0-9a-f]+|[a-z0-9]+);/gi, (whole, body: string) => {
    if (body.startsWith("#")) {
      const code = body[1]?.toLowerCase() === "x" ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[body] ?? ENTITIES[body.toLowerCase()] ?? whole;
  });
}

function squash(raw: string): string {
  return raw.replace(/ /g, " ").replace(/\s+/g, " ").trim();
}

function text(value: unknown): string | null {
  if (typeof value === "string") return squash(value) || null;
  if (Array.isArray(value)) return text(value[0]);
  return null;
}
