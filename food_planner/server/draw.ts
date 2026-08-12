// The draw from SPEC.md ("Auswahl-Algorithmus"): a weighted random pick per
// slot, over the recipes of that slot's type, with the last weeks locked out
// and no recipe twice in one draft. It runs on the server because the cook
// history is here. Main courses and breakfast take the same path, each on its
// own pool — the breakfast slot just comes without filters.
import type { DatabaseSync } from "node:sqlite";
import { readSettings } from "./db.ts";
import { listRecipes, type Recipe, type RecipeType } from "./recipes.ts";
import { weeksSince } from "./weeks.ts";

export type TimeCategory = "quick" | "medium" | "long";

/** One slot as the settings step describes it: which pool, how narrowed. */
export interface SlotRequest {
  type: RecipeType;
  /** null = "egal", the first position of the filter chips. */
  active: TimeCategory | null;
  total: TimeCategory | null;
}

/**
 * A filled slot. The filter travels along with the recipe, so re-rolling a
 * single card later draws with the same one.
 */
export interface DraftSlot extends SlotRequest {
  recipe: Recipe;
}

export interface DrawOptions {
  /** Injected by the tests — a fixed sequence makes a weighted draw checkable. */
  random?: () => number;
  now?: Date;
}

/** A recipe with the one thing the draw judges it by. */
interface Candidate {
  recipe: Recipe;
  /** Weeks since it was last cooked; null if it never was. */
  weeksSince: number | null;
}

/**
 * The numbers behind the algorithm, read once per draw. They live in the
 * `settings` table so they can be turned without a code change.
 */
interface Rules {
  lockWeeks: number;
  weightCap: number;
  neverCookedWeeks: number;
  activeQuickMax: number;
  activeMediumMax: number;
  totalQuickMax: number;
  totalMediumMax: number;
}

export function drawDraft(
  db: DatabaseSync,
  slots: SlotRequest[],
  options: DrawOptions = {},
): DraftSlot[] {
  const random = options.random ?? Math.random;
  const now = options.now ?? new Date();
  const rules = readRules(db);
  const pools = new Map<RecipeType, Candidate[]>();
  const taken = new Set<number>();
  const draft: DraftSlot[] = [];

  for (const slot of slots) {
    let pool = pools.get(slot.type);
    if (!pool) {
      pool = readPool(db, slot.type, now);
      pools.set(slot.type, pool);
    }
    const free = pool.filter((candidate) => !taken.has(candidate.recipe.id));
    const pick = pickOne(free, slot, rules, random);
    // Fewer recipes than slots means fewer cards: a recipe standing at most
    // once in a plan is the rule that wins over filling every slot.
    if (!pick) continue;
    taken.add(pick.recipe.id);
    draft.push({ ...slot, recipe: pick.recipe });
  }

  return draft;
}

/**
 * A single card, drawn again with the filter it already carries. `exclude`
 * holds every recipe this draft has shown, the other cards included: a recipe
 * stands at most once in a plan, and re-rolling in a circle is no choice at
 * all.
 *
 * Unlike the draft this one keeps the filter under all circumstances. The
 * draft drops it as a last resort so that no card stays empty; here the card
 * is already filled, and a slot set to "schnell" that answers a re-roll with a
 * three-hour roast is worse than the honest "nothing left" — which is what
 * nothing back means.
 */
export function drawSlot(
  db: DatabaseSync,
  slot: SlotRequest,
  exclude: readonly number[],
  options: DrawOptions = {},
): Recipe | undefined {
  const rules = readRules(db);
  const pool = readPool(db, slot.type, options.now ?? new Date());
  const shut = new Set(exclude);
  const free = pool.filter((candidate) => !shut.has(candidate.recipe.id));
  return pickFitting(free, slot, rules, options.random ?? Math.random)?.recipe;
}

/**
 * One slot, with the filter never given up. First try is what the SPEC
 * describes: everything that fits the filters and is out of the lock, drawn
 * weighted. Is that empty, the lock gives way and the most overdue of the
 * fitting recipes comes instead — a slot set to "schnell" that answers with a
 * three-hour roast makes the setting pointless, so the lock goes first.
 */
function pickFitting(
  free: Candidate[],
  slot: SlotRequest,
  rules: Rules,
  random: () => number,
): Candidate | undefined {
  const fitting = free.filter((candidate) => fits(candidate.recipe, slot, rules));
  const open = fitting.filter((candidate) => isOpen(candidate, rules));
  if (open.length > 0) return weightedPick(open, rules, random);
  return mostDue(fitting);
}

/**
 * One slot of a fresh draft, where an empty card is the worse outcome: if no
 * recipe matches the filter at all, that gives way too rather than leaving a
 * gap. Re-rolling a single card doesn't go this far — see `drawSlot`.
 */
function pickOne(
  free: Candidate[],
  slot: SlotRequest,
  rules: Rules,
  random: () => number,
): Candidate | undefined {
  return (
    pickFitting(free, slot, rules, random) ??
    mostDue(free.filter((candidate) => isOpen(candidate, rules))) ??
    mostDue(free)
  );
}

/** Out of the lock. A recipe that was never cooked can't be locked. */
function isOpen(candidate: Candidate, rules: Rules): boolean {
  return candidate.weeksSince === null || candidate.weeksSince >= rules.lockWeeks;
}

function fits(recipe: Recipe, slot: SlotRequest, rules: Rules): boolean {
  const active = categoryOf(recipe.activeMin, rules.activeQuickMax, rules.activeMediumMax);
  const total = categoryOf(recipe.totalMin, rules.totalQuickMax, rules.totalMediumMax);
  return (!slot.active || slot.active === active) && (!slot.total || slot.total === total);
}

function categoryOf(min: number, quickMax: number, mediumMax: number): TimeCategory {
  return min <= quickMax ? "quick" : min <= mediumMax ? "medium" : "long";
}

/** `min(weeks since last cooked, cap)²`, with never cooked counting neutrally. */
function weightOf(candidate: Candidate, rules: Rules): number {
  return Math.min(candidate.weeksSince ?? rules.neverCookedWeeks, rules.weightCap) ** 2;
}

function weightedPick(list: Candidate[], rules: Rules, random: () => number): Candidate {
  const weights = list.map((candidate) => weightOf(candidate, rules));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  // Only reachable with the lock turned off, where a recipe cooked this week
  // weighs 0: then every candidate is equally likely instead of none.
  if (total <= 0) return list[Math.floor(random() * list.length)] ?? list[0]!;

  let point = random() * total;
  for (const [i, candidate] of list.entries()) {
    point -= weights[i]!;
    if (point < 0) return candidate;
  }
  return list[list.length - 1]!;
}

/**
 * The recipe not cooked for the longest. Unlike the weight, this doesn't count
 * a never cooked one as neutral: the fallback is asked for the most overdue
 * recipe, and nothing is more overdue than one that was never cooked at all.
 * Equally overdue recipes are decided by the pool's order, which keeps a
 * fallback reproducible.
 */
function mostDue(list: Candidate[]): Candidate | undefined {
  return list.reduce<Candidate | undefined>(
    (best, candidate) => (best === undefined || age(candidate) > age(best) ? candidate : best),
    undefined,
  );
}

function age(candidate: Candidate): number {
  return candidate.weeksSince ?? Infinity;
}

/** Everything of one type that may be drawn at all, archived recipes excluded. */
function readPool(db: DatabaseSync, type: RecipeType, now: Date): Candidate[] {
  const lastCooked = lastCookedWeeks(db, now);
  return listRecipes(db)
    .filter((recipe) => recipe.type === type && !recipe.archived)
    .map((recipe) => ({ recipe, weeksSince: lastCooked.get(recipe.id) ?? null }));
}

/** Per recipe the most recent cook event, as a distance in weeks from now. */
function lastCookedWeeks(db: DatabaseSync, now: Date): Map<number, number> {
  const rows = db
    .prepare("SELECT recipe_id AS recipeId, week FROM cook_events")
    .all() as unknown as { recipeId: number; week: string }[];

  const weeks = new Map<number, number>();
  for (const row of rows) {
    const since = weeksSince(row.week, now);
    if (since === null) continue;
    const known = weeks.get(row.recipeId);
    if (known === undefined || since < known) weeks.set(row.recipeId, since);
  }
  return weeks;
}

function readRules(db: DatabaseSync): Rules {
  const settings = readSettings(db);
  return {
    lockWeeks: need(settings, "rotation_lock_weeks"),
    weightCap: need(settings, "rotation_weight_cap"),
    neverCookedWeeks: need(settings, "rotation_never_cooked_weeks"),
    activeQuickMax: need(settings, "active_quick_max"),
    activeMediumMax: need(settings, "active_medium_max"),
    totalQuickMax: need(settings, "total_quick_max"),
    totalMediumMax: need(settings, "total_medium_max"),
  };
}

/** No default here on purpose: a missing number is a broken database, not a 0. */
function need(settings: Record<string, number>, key: string): number {
  const value = settings[key];
  if (value === undefined || Number.isNaN(value)) throw new Error(`settings.${key} is missing`);
  return value;
}
