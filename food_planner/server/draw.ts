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

/** A drawn draft, and the one thing that explains a card it couldn't fill. */
export interface Draft {
  slots: DraftSlot[];
  /**
   * Main courses left out because a season of theirs is off. The draft says the
   * number rather than blaming the pool size alone (SPEC "Leere Karten erklären
   * sich"); an empty card without it looks like bad luck.
   */
  outOfSeason: number;
}

export interface DrawOptions {
  /** Injected by the tests — a fixed sequence makes a weighted draw checkable. */
  random?: () => number;
  now?: Date;
}

/** One type's drawable recipes, and how many the season shut out. */
interface Pool {
  candidates: Candidate[];
  outOfSeason: number;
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
  /** Multiplier on the finished rotation weight; `1` switches the boost off. */
  seasonBoost: number;
  activeQuickMax: number;
  activeMediumMax: number;
  totalQuickMax: number;
  totalMediumMax: number;
}

export function drawDraft(
  db: DatabaseSync,
  slots: SlotRequest[],
  options: DrawOptions = {},
): Draft {
  const random = options.random ?? Math.random;
  const now = options.now ?? new Date();
  const rules = readRules(db);
  const pools = new Map<RecipeType, Pool>();
  const taken = new Set<number>();
  const draft: DraftSlot[] = [];

  for (const slot of slots) {
    let pool = pools.get(slot.type);
    if (!pool) {
      pool = readPool(db, slot.type, now);
      pools.set(slot.type, pool);
    }
    const free = pool.candidates.filter((candidate) => !taken.has(candidate.recipe.id));
    const pick = pickOne(free, slot, rules, random);
    // Fewer recipes than slots means fewer cards: a recipe standing at most
    // once in a plan is the rule that wins over filling every slot.
    if (!pick) continue;
    taken.add(pick.recipe.id);
    draft.push({ ...slot, recipe: pick.recipe });
  }

  // Only main courses know a season, so only that pool has anything to report.
  return { slots: draft, outOfSeason: pools.get("main")?.outOfSeason ?? 0 };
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
  const free = pool.candidates.filter((candidate) => !shut.has(candidate.recipe.id));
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

/**
 * `min(weeks since last cooked, cap)²`, with never cooked counting neutrally,
 * times the season boost for a recipe that carries a season at all.
 *
 * The boost lands **once per recipe** rather than once per season: seasonal is
 * a yes or a no and not a quantity, and per season a recipe with three active
 * ones would come to ×8 and fill the plan by itself (SPEC "Boost"). Only main
 * courses can get here with a season — the breakfast pool is read without the
 * exclusion, so its seasons are display only and weigh nothing.
 */
function weightOf(candidate: Candidate, rules: Rules): number {
  const weight = Math.min(candidate.weeksSince ?? rules.neverCookedWeeks, rules.weightCap) ** 2;
  return seasonal(candidate.recipe) ? weight * rules.seasonBoost : weight;
}

/** Whether the season has anything to say about this recipe at all. */
function seasonal(recipe: Recipe): boolean {
  return recipe.type === "main" && recipe.seasons.length > 0;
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

/**
 * Everything of one type that may be drawn at all, archived recipes excluded —
 * and, for main courses, everything a season shuts out.
 *
 * The exclusion sits here rather than at the pick, so a fresh draft and a
 * re-rolled card can't drift apart: a main course is drawable only while
 * **every** season of its effective set is on. One active season doesn't save
 * the inactive partner, and a recipe without a season is always in.
 */
function readPool(db: DatabaseSync, type: RecipeType, now: Date): Pool {
  const lastCooked = lastCookedWeeks(db, now);
  const ofType = listRecipes(db).filter(
    (recipe) => recipe.type === type && !recipe.archived,
  );
  const inSeason = ofType.filter(
    (recipe) => !seasonal(recipe) || recipe.seasons.every((season) => season.active),
  );
  return {
    candidates: inSeason.map((recipe) => ({
      recipe,
      weeksSince: lastCooked.get(recipe.id) ?? null,
    })),
    outOfSeason: ofType.length - inSeason.length,
  };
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
    seasonBoost: need(settings, "rotation_season_boost"),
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
