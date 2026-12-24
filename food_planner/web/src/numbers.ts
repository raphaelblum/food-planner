// Amounts the way they are written here: a comma in front of the decimals. The
// server speaks plain numbers, so both directions meet in this file.

const FORMAT = new Intl.NumberFormat("de-AT", { maximumFractionDigits: 3, useGrouping: false });

/** An amount to read: `0.5` → `"0,5"`, `1500` → `"1500"`. */
export function formatAmount(amount: number): string {
  // A pinch of a pinch still isn't nothing, so what rounds to 0 stays exact.
  const rounded = FORMAT.format(amount);
  return rounded === "0" && amount !== 0 ? amountInput(amount) : rounded;
}

/** An amount to edit: every digit kept, so saving an untouched row changes nothing. */
export function amountInput(amount: number): string {
  return String(amount).replace(".", ",");
}

/** The same ones the Cookidoo import reads (`server/cookidoo.ts`). */
const FRACTIONS: Record<string, number> = {
  "½": 1 / 2, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 1 / 4, "¾": 3 / 4,
  "⅕": 1 / 5, "⅖": 2 / 5, "⅗": 3 / 5, "⅘": 4 / 5, "⅙": 1 / 6,
  "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8,
};

/**
 * What was typed, as a number: `"0,5"`, `"0.5"`, `"1.000"`, `"½"`, `"1 ½"`,
 * `"1/2"`. NaN for anything else, which the forms take as a missing amount.
 */
export function parseAmount(text: string): number {
  // The point groups thousands here: „1.500 g" is a kilo and a half.
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(text.trim())) {
    return Number(text.trim().replaceAll(".", "").replace(",", "."));
  }
  const clean = text.trim().replace(",", ".");
  const fraction = /^(\d+)?\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅛⅜⅝⅞])$/.exec(clean);
  if (fraction) return Number(fraction[1] ?? 0) + FRACTIONS[fraction[2]!]!;
  const ratio = /^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/.exec(clean);
  if (ratio) return Number(ratio[1] ?? 0) + Number(ratio[2]) / Number(ratio[3]);
  return /^(?:\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : NaN;
}

/** Minutes as one says them: from two hours on in hours, `150` → `"2 h 30 min"`. */
export function duration(minutes: number): string {
  if (minutes < 120) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
}

/** When a recipe was last on the table, as the lists say it. */
export function cookedLabel(weeks: number | null): string {
  if (weeks === null) return "noch nie gekocht";
  if (weeks <= 0) return "diese Woche im Plan";
  return weeks === 1 ? "letzte Woche gekocht" : `vor ${weeks} Wochen gekocht`;
}
