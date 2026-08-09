// A plan and a cook event name their week as an ISO week string
// (`'2026-W32'`). The rotation only ever asks how many weeks lie between two of
// them, so weeks are counted whole and never as days: the same week is a
// distance of 0, no matter which day of it something happened.

const DAY = 86_400_000;
const WEEK = 7 * DAY;

/** The week a date falls in, as `'2026-W32'`. */
export function isoWeek(date: Date): string {
  // The Thursday decides the year: that is what makes early January belong to
  // the last week of the year before.
  const thursday = new Date(mondayOf(date) + 3 * DAY);
  const year = thursday.getUTCFullYear();
  const week = weekIndex(thursday) - firstWeekIndex(year) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/**
 * Whole weeks between the given week and the week `now` falls in — 0 for the
 * current week, null for a string that isn't an ISO week.
 */
export function weeksSince(week: string, now: Date): number | null {
  const found = /^(\d{4})-W(\d{1,2})$/.exec(week.trim());
  if (!found) return null;
  const start = firstWeekIndex(Number(found[1])) + Number(found[2]) - 1;
  return weekIndex(now) - start;
}

/** Counts Mondays, so the difference of two of these is a distance in weeks. */
function weekIndex(date: Date): number {
  return Math.floor(mondayOf(date) / WEEK);
}

/** Week 1 is the week containing January 4th — the ISO 8601 definition. */
function firstWeekIndex(year: number): number {
  return weekIndex(new Date(Date.UTC(year, 0, 4)));
}

/** Midnight UTC of the Monday of that date's week. */
function mondayOf(date: Date): number {
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const weekday = (new Date(midnight).getUTCDay() + 6) % 7; // Monday = 0
  return midnight - weekday * DAY;
}
