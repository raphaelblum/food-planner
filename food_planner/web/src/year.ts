// The year view's arithmetic: which of the twelve month cells a season's period
// fills. It is its own module because a period across the turn of the year is
// the one thing here that can be got wrong, and getting it wrong is invisible
// in markup (SPEC "Oberfläche").

/** The twelve columns of the year, in the order they are shown. */
export const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** The initials under which the columns are labelled, German and one letter. */
export const MONTH_INITIALS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

/**
 * The months as the app says them — Austrian German, so Jänner rather than
 * Januar, like the "de-AT" the plan's dates are formatted with.
 */
export const MONTH_NAMES = [
  "Jänner",
  "Februar",
  "März",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Dezember",
];

/** One month by name, 1 to 12. */
export function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? String(month);
}

/**
 * A period as the suggestion card names it, "April–Juni". A period across the
 * turn of the year is named in the order it runs, September–Februar, and a
 * season without months has no period to name.
 */
export function periodLabel(from: number | null, to: number | null): string | null {
  if (from === null || to === null) return null;
  return from === to ? monthName(from) : `${monthName(from)}–${monthName(to)}`;
}

/**
 * Whether the month lies inside the period. `from > to` is a period across the
 * turn of the year (Kraut, September to February), which then runs out of the
 * year rather than through it — the same rule the server counts what is due by
 * (`seasons.ts`).
 */
export function covers(from: number | null, to: number | null, month: number): boolean {
  if (from === null || to === null) return false;
  return from <= to ? month >= from && month <= to : month >= from || month <= to;
}

/**
 * The months a period fills, in the order of the year. A period across the turn
 * of the year comes back as both edges and nothing in between; a season without
 * months fills nothing, because a pure hand switch has no period to show.
 */
export function coveredMonths(from: number | null, to: number | null): number[] {
  return MONTHS.filter((month) => covers(from, to, month));
}
