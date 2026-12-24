// The plan area as the step flow from WF-005: settings, then draft, then the
// applied plan. The draft is drawn on the server (the cook history lives
// there) and stays in the browser until it is applied; from then on the area
// shows what is being cooked, until the next plan takes over — not until
// Monday (issue 09).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AddDishSheet } from "./AddDishSheet.tsx";
import { scrollToTop } from "./AppShell.tsx";
import {
  activeCategory,
  api,
  appliedFrom,
  CATEGORY_LABELS,
  draftHint,
  message,
  totalCategory,
  type Applied,
  type Draft,
  type DraftSlot,
  type Ingredient,
  type PlanDish,
  type PlanEntry,
  type PlanItem,
  type Recipe,
  type RecipeType,
  type Settings,
  type ShoppingLine,
  type ShoppingList,
  type SlotRequest,
  type TimeCategory,
  type Unit,
  type WeekPlan,
} from "./api.ts";
import { useDismiss } from "./dismiss.ts";
import { DishSheet, Tile, Times } from "./Dish.tsx";
import { HistoryPage } from "./HistoryPage.tsx";
import { Icon } from "./icons.tsx";
import { cookedLabel, formatAmount } from "./numbers.ts";
import { RecipePicker } from "./RecipePicker.tsx";
import { Sheet } from "./Sheet.tsx";
import { Banner } from "./Subpage.tsx";

/** What a filter chip rotates through; null is "egal". */
const CATEGORIES: (TimeCategory | null)[] = [null, "quick", "medium", "long"];

/** One main course per eating day is the ceiling (SPEC "Nutzungskontext"). */
export const MAX_MAINS = 7;

/** The filters of one main course slot. */
type SlotFilter = Pick<SlotRequest, "active" | "total">;

const NO_FILTER: SlotFilter = { active: null, total: null };

/** The settings step. It lives in App, so a look into another area keeps it. */
export interface Setup {
  mains: SlotFilter[];
  breakfast: boolean;
}

/** `count` main courses without a filter, and the breakfast that is usually wanted. */
export function freshSetup(count: number): Setup {
  return { mains: Array.from({ length: count }, () => NO_FILTER), breakfast: true };
}

function label(category: TimeCategory | null): string {
  return category === null ? "egal" : CATEGORY_LABELS[category];
}

/** The chip's next position, wrapping from "lang" back to "egal". */
function next(category: TimeCategory | null): TimeCategory | null {
  return CATEGORIES[(CATEGORIES.indexOf(category) + 1) % CATEGORIES.length] ?? null;
}

/** What is open over the plan: one of its dishes, found again after every write. */
type OpenDish = { kind: "item" | "dish"; id: number };

export function PlanPage(props: {
  /** The pool for a free choice, which is the whole list minus the archive. */
  recipes: Recipe[];
  settings: Settings;
  setup: Setup;
  onSetup: (setup: Setup) => void;
  /** null = still setting up. The draft lives in App so it survives a tab. */
  draft: Draft | null;
  onDraft: (draft: Draft | null | ((draft: Draft | null) => Draft | null)) => void;
  /** The last applied plan, null until one has been applied. */
  plan: WeekPlan | null;
  onPlan: (plan: WeekPlan) => void;
  /** Makes the draft the plan, unless the other phone was faster. */
  apply: (items: PlanEntry[]) => Promise<Applied>;
  /** Takes the plan and its fresh shopping list, and leads on into the shopping area. */
  onApplied: (applied: Applied) => void;
  /** For the line items of a one-off dish, which are typed like a recipe's. */
  units: Unit[];
  /** A Cookidoo import for a one-off dish may add units. */
  onUnits: (units: Unit[]) => void;
  ingredients: Ingredient[];
  /** A one-off dish was added or removed: the plan and the list both moved. */
  onPlanChanged: (changed: Applied) => void;
  onEditRecipe: (recipe: Recipe) => void;
  /** Something was refused, most likely because the other phone was faster. */
  onStale: () => void;
  /** A one-off dish that turned out well, on its way into the recipes. */
  onKeepDish: (dish: PlanDish) => void;
  onToast: (text: string, undo?: () => void) => void;
}) {
  const { setup, onSetup, draft, onDraft, plan } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // "Neu planen" with nothing generated yet is a half step and doesn't need to
  // outlive a look into another area — unlike the draft.
  const [showGenerator, setShowGenerator] = useState(false);
  // The weeks before this one, a subpage of the area (issue 09). Like the
  // generator it is a way of looking, not state worth keeping across areas.
  const [showHistory, setShowHistory] = useState(false);

  // A new plan is worth more than settings for another one, also when it came
  // from the other phone.
  useEffect(() => setShowGenerator(false), [plan?.appliedAt]);

  // Back out of the settings leads to the plan that stands, as „Zurück" does.
  useDismiss(() => setShowGenerator(false), showGenerator && !draft && !showHistory && plan !== null);

  const step = showHistory ? "history" : draft ? "draft" : plan && !showGenerator ? "plan" : "setup";
  // Every step is a page of its own, and the button that led here stood at the
  // end of the last one.
  const lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    scrollToTop();
    setError(null);
    keepFocus(".page h1");
  }, [step]);

  const generate = async (slots: SlotRequest[]) => {
    setBusy(true);
    setError(null);
    try {
      onDraft(await api.draft(slots));
      return true;
    } catch (err) {
      setError(`Der Entwurf kam nicht zustande: ${message(err)}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const applied = await props.apply(
        draft.slots.map((slot) => ({ recipeId: slot.recipe.id, slotType: slot.type })),
      );
      onDraft(null);
      setShowGenerator(false);
      props.onApplied(applied);
    } catch (err) {
      setError(`Der Plan wurde nicht übernommen. ${message(err)}`);
      props.onStale();
    } finally {
      setBusy(false);
    }
  };

  if (step === "history") return <HistoryPage onBack={() => setShowHistory(false)} />;

  // The applied plan wins over the generator: once it stands, this is what
  // the area is about until the user asks for a new one.
  if (step === "plan") {
    return (
      <AppliedPlan
        {...props}
        plan={plan!}
        onNew={() => setShowGenerator(true)}
        onHistory={() => setShowHistory(true)}
      />
    );
  }

  if (step === "draft") {
    return (
      <DraftStep
        draft={draft!}
        onDraft={onDraft}
        recipes={props.recipes}
        settings={props.settings}
        replaces={plan?.thisWeek ? plan : null}
        busy={busy}
        error={error}
        onError={setError}
        // Back to the settings and not to the plan that may stand behind them.
        onSetup={() => {
          setShowGenerator(true);
          onDraft(null);
          // Unless a new one has been rolled by then.
          props.onToast("Entwurf verworfen", () => onDraft((now) => now ?? draft));
        }}
        onRedraw={(slots) => generate(slots)}
        onApply={apply}
        onEditRecipe={props.onEditRecipe}
      />
    );
  }

  const setCount = (count: number) => {
    if (count < 1 || count > MAX_MAINS) return;
    onSetup({
      ...setup,
      mains: Array.from({ length: count }, (_, i) => setup.mains[i] ?? NO_FILTER),
    });
  };

  const rotate = (index: number, axis: keyof SlotFilter) => {
    onSetup({
      ...setup,
      mains: setup.mains.map((filter, i) =>
        i === index ? { ...filter, [axis]: next(filter[axis]) } : filter,
      ),
    });
  };

  return (
    <div className="page narrow">
      <div className="page-head">
        <h1>Neuer Plan</h1>
        {plan && (
          <button className="bar-link" onClick={() => setShowGenerator(false)}>
            Zurück
          </button>
        )}
      </div>

      <div className="setup-count">
        <h2>Hauptgerichte</h2>
        <div className="stepper">
          <button
            onClick={() => setCount(setup.mains.length - 1)}
            disabled={setup.mains.length <= 1}
            aria-label="Ein Gericht weniger"
          >
            <Icon name="minus" />
          </button>
          <b aria-live="polite">{setup.mains.length}</b>
          <button
            onClick={() => setCount(setup.mains.length + 1)}
            disabled={setup.mains.length >= MAX_MAINS}
            aria-label="Ein Gericht mehr"
          >
            <Icon name="plus" />
          </button>
        </div>
      </div>

      <div className="slots">
        {setup.mains.map((filter, i) => (
          <div className="slot" key={i}>
            <span>Gericht {i + 1}</span>
            <div className="chips">
              <button className={filter.active ? "on" : ""} onClick={() => rotate(i, "active")}>
                Arbeit: {label(filter.active)}
              </button>
              <button className={filter.total ? "on" : ""} onClick={() => rotate(i, "total")}>
                Gesamt: {label(filter.total)}
              </button>
            </div>
          </div>
        ))}
      </div>

      <label className="check">
        <input
          type="checkbox"
          checked={setup.breakfast}
          onChange={(e) => onSetup({ ...setup, breakfast: e.target.checked })}
        />
        Frühstück dabei
      </label>

      {error && <Banner>{error}</Banner>}

      <button
        className="primary generate"
        disabled={busy}
        onClick={() =>
          void generate([
            ...setup.mains.map((filter) => ({ type: "main" as const, ...filter })),
            ...(setup.breakfast ? [{ type: "breakfast" as const, ...NO_FILTER }] : []),
          ])
        }
      >
        <Icon name="dice" />
        {busy ? "Würfelt …" : "Plan würfeln"}
      </button>
    </div>
  );
}

const linesOf = (list: ShoppingList | null) => list?.groups.flatMap((group) => group.lines) ?? [];

/**
 * Puts the focus somewhere sensible after what had it is gone from the page.
 * Whoever uses a finger never notices; with a keyboard the next Tab would
 * otherwise start over at the top.
 */
function keepFocus(selector: string): void {
  requestAnimationFrame(() => {
    if (document.activeElement !== document.body) return;
    const target = document.querySelector<HTMLElement>(selector);
    if (target && !target.matches("a, button, input")) target.tabIndex = -1;
    target?.focus({ preventScroll: true });
  });
}

function Section(props: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2>{props.title}</h2>
      <div className="tiles">{props.children}</div>
    </section>
  );
}

/** The plan being cooked from. What has been eaten moves to the end and fades. */
function AppliedPlan(
  props: Parameters<typeof PlanPage>[0] & {
    plan: WeekPlan;
    onNew: () => void;
    onHistory: () => void;
  },
) {
  const { plan, onPlan, units, onUnits, ingredients, onPlanChanged, onToast } = props;
  const [addingDish, setAddingDish] = useState(false);
  const [open, setOpen] = useState<OpenDish | null>(null);

  const mains = plan.items.filter((item) => item.slotType === "main");
  const mornings = plan.items.filter((item) => item.slotType === "breakfast");
  const left = [...mains, ...plan.dishes].filter((dish) => !dish.done).length;

  // One after the other: every answer is the whole plan, and an earlier one
  // coming in last would take the later change off the screen again.
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const write = (failed: string, fn: () => Promise<void>) => {
    writes.current = writes.current.then(async () => {
      try {
        await fn();
      } catch (err) {
        // Said where it is seen wherever the page is scrolled to, and also
        // once another area is open.
        onToast(`${failed} ${message(err)}`);
        props.onStale();
      }
    });
  };

  const setDone = (dish: OpenDish, done: boolean) => {
    setOpen(null);
    write("Nicht gespeichert.", async () => {
      const mark = dish.kind === "item" ? api.setItemDone : api.setDishDone;
      onPlan(await mark(dish.id, done));
      keepFocus(`[data-dish="${dish.kind}-${dish.id}"]`);
    });
  };

  const removeDish = (dish: PlanDish) => {
    setOpen(null);
    write(`„${dish.name}“ wurde nicht entfernt.`, async () => {
      // What was ticked for this dish alone, for the way back.
      const ticked = linesOf(await api.shopping()).filter(
        (line) => (line.checked || line.struck) && line.sources.join() === dish.name,
      );
      onPlanChanged(await api.removeDish(dish.id));
      onToast(`„${dish.name}“ ist aus dem Plan`, () =>
        write(`„${dish.name}“ kam nicht zurück.`, () => restoreDish(dish, ticked)),
      );
    });
  };

  const restoreDish = async (dish: PlanDish, ticked: ShoppingLine[]) => {
    const { plan: changed, shopping: list } = await api.addDish(dish);
    let shopping = list;
    for (const { name, amount, unit, checked, struck } of ticked) {
      const line = linesOf(shopping).find(
        (each) => each.name === name && each.amount === amount && each.unit === unit,
      );
      if (line) shopping = await api.setLine(line.id, { checked, struck });
    }
    const back = changed.dishes.at(-1);
    const marked = dish.done && back ? await api.setDishDone(back.id, true) : changed;
    onPlanChanged({ plan: marked, shopping });
  };

  const itemTile = (item: PlanItem) => (
    <Tile
      key={`item-${item.id}`}
      id={`item-${item.id}`}
      dish={item.recipe}
      recipe={item.recipe}
      meta={<Times recipe={item.recipe} />}
      done={item.done}
      onOpen={() => setOpen({ kind: "item", id: item.id })}
    />
  );
  const dishTile = (dish: PlanDish) => (
    <Tile
      key={`dish-${dish.id}`}
      id={`dish-${dish.id}`}
      dish={dish}
      meta={dishSummary(dish)}
      done={dish.done}
      onOpen={() => setOpen({ kind: "dish", id: dish.id })}
    />
  );
  /** Still to cook first, both kinds in their own order. */
  const tiles = (done: boolean) => [
    ...mains.filter((item) => item.done === done).map(itemTile),
    ...plan.dishes.filter((dish) => dish.done === done).map(dishTile),
  ];

  const item = open?.kind === "item" ? plan.items.find((i) => i.id === open.id) : undefined;
  const dish = open?.kind === "dish" ? plan.dishes.find((d) => d.id === open.id) : undefined;
  const doneButton = (done: boolean) => (
    <button className="sheet-item" onClick={() => setDone(open!, !done)}>
      <Icon name={done ? "back" : "check"} />
      {done ? "Doch noch nicht gekocht" : "Schon gekocht"}
    </button>
  );

  return (
    <div className="page">
      <div className="page-head">
        {/* The plan is named after its shopping day, not after a calendar week —
            its real span is "until the next one", and that has no date to print. */}
        <h1>{appliedFrom(plan.appliedAt)}</h1>
        <button className="bar-link" onClick={props.onNew}>
          Neu planen
        </button>
      </div>

      <Section
        title={
          left === 0
            ? "Hauptgerichte · alles gekocht"
            : left < mains.length + plan.dishes.length
              ? `Hauptgerichte · noch ${left}`
              : "Hauptgerichte"
        }
      >
        {tiles(false)}
        {tiles(true)}
      </Section>

      {mornings.length > 0 && <Section title="Frühstück">{mornings.map(itemTile)}</Section>}

      <button className="add" onClick={() => setAddingDish(true)}>
        <Icon name="plus" size={18} /> Eigenes Gericht
      </button>

      <button className="bar-link more-link" onClick={props.onHistory}>
        Frühere Wochen <Icon name="chevron" size={18} />
      </button>

      {addingDish && (
        <AddDishSheet
          units={units}
          onUnits={onUnits}
          ingredients={ingredients}
          onClose={() => setAddingDish(false)}
          onAdded={(changed) => {
            setAddingDish(false);
            onPlanChanged(changed);
          }}
        />
      )}

      {item && (
        <DishSheet
          dish={item.recipe}
          meta={<Times recipe={item.recipe} />}
          servings={item.recipe.servings}
          notes={item.recipe.notes}
          onClose={() => setOpen(null)}
        >
          {doneButton(item.done)}
          <button
            className="sheet-item"
            onClick={() => {
              setOpen(null);
              props.onEditRecipe(item.recipe);
            }}
          >
            <Icon name="pencil" /> Rezept bearbeiten
          </button>
        </DishSheet>
      )}

      {dish && (
        <DishSheet dish={dish} meta="Eigenes Gericht" onClose={() => setOpen(null)}>
          {doneButton(dish.done)}
          <button
            className="sheet-item"
            onClick={() => {
              setOpen(null);
              props.onKeepDish(dish);
            }}
          >
            <Icon name="keep" /> Als Rezept speichern
          </button>
          <button className="sheet-item danger" onClick={() => removeDish(dish)}>
            <Icon name="trash" /> Aus dem Plan entfernen
          </button>
        </DishSheet>
      )}
    </div>
  );
}

/** Up to this many line items a tile names them; past it, it counts them. */
const DISH_ITEMS_SHOWN = 3;

/**
 * What is bought for a one-off dish. Weißwurst's two lines read well on the
 * tile; the fourteen of a Cookidoo dish would bury it.
 */
function dishSummary(dish: PlanDish): string | null {
  const count = dish.ingredients.length;
  if (count === 0) return null;
  return count <= DISH_ITEMS_SHOWN
    ? dish.ingredients.map((i) => `${formatAmount(i.amount)} ${i.unit} ${i.name}`).join(", ")
    : `${count} Zutaten`;
}

/** Stands for the card that is still being rolled for; no recipe has this id. */
const NEW_CARD = -1;

/** The suggestion, still negotiable: every card can be rolled, swapped or dropped. */
function DraftStep(props: {
  draft: Draft;
  onDraft: (draft: Draft | null | ((draft: Draft | null) => Draft | null)) => void;
  recipes: Recipe[];
  settings: Settings;
  /** The plan that applying this draft would take the place of. */
  replaces: WeekPlan | null;
  busy: boolean;
  error: string | null;
  onError: (error: string | null) => void;
  onSetup: () => void;
  onRedraw: (slots: SlotRequest[]) => Promise<boolean>;
  onApply: () => void;
  onEditRecipe: (recipe: Recipe) => void;
}) {
  const { draft, onDraft, recipes, settings, replaces, busy, error, onError } = props;
  /** The card being re-rolled right now; only its own buttons go quiet. */
  const [rolling, setRolling] = useState<number | null>(null);
  /** The card whose re-roll found nothing left — it keeps its recipe and says so. */
  const [stuck, setStuck] = useState<number | null>(null);
  /** The card whose free choice is open; `at` is null for one still to come. */
  const [picking, setPicking] = useState<{ at: DraftSlot | null; type: RecipeType } | null>(null);
  /** The recipe being looked at before deciding. */
  const [looking, setLooking] = useState<number | null>(null);
  /** The question before a plan of this week is replaced. */
  const [confirming, setConfirming] = useState(false);

  const mains = draft.slots.filter((slot) => slot.type === "main").length;
  const hasBreakfast = mains < draft.slots.length;
  const hint = draftHint(draft.missing, draft.outOfSeason);

  /**
   * One card takes a new recipe, the others stay as they are — that is what
   * makes a hand-picked dish survive the re-rolling of its neighbours. What
   * stood on the card stays in `seen`: the draft showed it, so the dice won't
   * offer it again.
   *
   * `at` is the recipe the card shows, null for a new card. The dice take a
   * moment, and if the card is gone by then, their answer is dropped.
   */
  const put = (at: number | null, slot: DraftSlot) => {
    setStuck(null);
    const { id } = slot.recipe;
    onDraft((now) => {
      if (!now || now.slots.some((other) => other.recipe.id === id)) return now;
      const slots = [...now.slots];
      const index = at === null ? slots.length : slots.findIndex((s) => s.recipe.id === at);
      if (index === -1) return now;
      slots[index] = slot;
      // The breakfast stays last, wherever a main course was added.
      slots.sort((a, b) => Number(a.type === "breakfast") - Number(b.type === "breakfast"));
      return {
        ...now,
        slots,
        // A card added by hand fills one the draw had to leave empty.
        missing: at === null ? Math.max(0, now.missing - 1) : now.missing,
        seen: now.seen.includes(id) ? now.seen : [...now.seen, id],
      };
    });
    keepFocus(`[data-dish="card-${id}"]`);
  };

  /** Rolls for a card, or for a new one that isn't there yet. */
  const roll = async (at: number | null, request: SlotRequest) => {
    setRolling(at ?? NEW_CARD);
    setStuck(null);
    onError(null);
    try {
      const { recipe } = await api.rerollSlot(request, draft.seen);
      if (recipe) put(at, { ...request, recipe });
      else if (at !== null) setStuck(at);
      else onError("Die Würfel haben kein Rezept mehr, das dieser Entwurf nicht schon gezeigt hat.");
    } catch (err) {
      onError(`Es wurde nicht gewürfelt. ${message(err)}`);
    } finally {
      setRolling(null);
    }
  };

  const drop = (recipe: Recipe) => {
    setStuck(null);
    if (draft.slots.length === 1) props.onSetup();
    else {
      const at = draft.slots.findIndex((slot) => slot.recipe.id === recipe.id);
      const next = draft.slots[at + 1] ?? draft.slots[at - 1];
      if (next) keepFocus(`[data-dish="card-${next.recipe.id}"]`);
      onDraft(
        (now) => now && { ...now, slots: now.slots.filter((slot) => slot.recipe.id !== recipe.id) },
      );
    }
  };

  /** The dice give up a filter rather than leave a card empty, which has to be said. */
  const missed = ({ byHand, active, total, recipe }: DraftSlot): string | null => {
    if (byHand) return null;
    const asked = [
      active && activeCategory(recipe.activeMin, settings) !== active && `Arbeit: ${label(active)}`,
      total && totalCategory(recipe.totalMin, settings) !== total && `Gesamt: ${label(total)}`,
    ].filter(Boolean);
    return asked.length > 0 ? `Für „${asked.join(", ")}“ war nichts da.` : null;
  };

  const waiting = busy || rolling !== null;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Entwurf</h1>
        <button className="bar-link" onClick={props.onSetup} disabled={waiting}>
          Einstellungen
        </button>
      </div>

      <div className="tiles">
        {draft.slots.map((slot) => (
          <Tile
            key={slot.recipe.id}
            id={`card-${slot.recipe.id}`}
            dish={slot.recipe}
            recipe={slot.recipe}
            meta={<Times recipe={slot.recipe} />}
            note={cookedLabel(slot.recipe.weeksSinceCooked)}
            tag={slot.type === "breakfast" ? "Frühstück" : undefined}
            onOpen={() => setLooking(slot.recipe.id)}
          >
            <div className="tile-actions">
              <button
                className="round"
                onClick={() => {
                  const { type, active, total } = slot;
                  void roll(slot.recipe.id, { type, active, total });
                }}
                disabled={waiting}
                aria-label={`Neu würfeln: ${slot.recipe.name}`}
                title="Neu würfeln"
              >
                <Icon name="dice" />
              </button>
              <button
                className="round"
                onClick={() => setPicking({ at: slot, type: slot.type })}
                disabled={waiting}
                aria-label={`Anderes Rezept wählen: ${slot.recipe.name}`}
                title="Anderes Rezept wählen"
              >
                <Icon name="swap" />
              </button>
              <button
                className="round"
                onClick={() => drop(slot.recipe)}
                disabled={waiting}
                aria-label={`Weglassen: ${slot.recipe.name}`}
                title="Weglassen"
              >
                <Icon name="close" />
              </button>
            </div>
            {(stuck === slot.recipe.id || missed(slot)) && (
              <div className="tile-note" role="status">
                {stuck === slot.recipe.id
                  ? "Kein anderes Rezept übrig, das hier passt."
                  : missed(slot)}
              </div>
            )}
          </Tile>
        ))}
      </div>

      <div className="draft-more">
        {mains < MAX_MAINS && (
          <button
            className="add"
            disabled={waiting}
            onClick={() => setPicking({ at: null, type: "main" })}
          >
            <Icon name="plus" size={18} /> Gericht
          </button>
        )}
        {!hasBreakfast && (
          <button
            className="add"
            disabled={waiting}
            onClick={() => setPicking({ at: null, type: "breakfast" })}
          >
            <Icon name="plus" size={18} /> Frühstück
          </button>
        )}
        <button
          className="add"
          disabled={waiting || draft.slots.length === 0}
          onClick={() =>
            void props.onRedraw(
              draft.slots.map(({ type, active, total }) => ({ type, active, total })),
            )
          }
        >
          <Icon name="dice" size={18} /> Alle neu
        </button>
      </div>

      {/* Names the season where it was the reason, and the pool size where
          it wasn't — an empty card explains itself either way. */}
      {hint && <div className="hint">{hint}</div>}

      {draft.slots.length === 0 && (
        <div className="empty">
          Es gibt noch keine Rezepte, aus denen ein Plan entstehen könnte.
        </div>
      )}

      {error && <Banner>{error}</Banner>}

      {draft.slots.length > 0 && (
        <div className="apply">
          <button
            className="primary generate"
            onClick={() => (replaces ? setConfirming(true) : props.onApply())}
            disabled={waiting}
          >
            {busy ? "Moment …" : "Plan übernehmen"}
          </button>
          {/* Stands at the button, not in a dialog afterwards: the step can't be
              taken back, so it is said before it is taken. */}
          <div className="hint">
            {replaces
              ? `Ersetzt den Plan ${appliedFrom(replaces.appliedAt)}`
              : "Übernehmen zählt die Gerichte als gekocht."}
          </div>
        </div>
      )}

      {confirming && replaces && (
        <Sheet title="Plan dieser Woche ersetzen?" onClose={() => setConfirming(false)}>
          <p>
            Der Plan {appliedFrom(replaces.appliedAt)} ist aus derselben Woche. Er verschwindet samt
            Einkaufsliste, Häkchen und eigenen Gerichten, und seine Gerichte zählen nicht mehr als
            gekocht.
          </p>
          <button
            className="primary"
            onClick={() => {
              setConfirming(false);
              props.onApply();
            }}
          >
            Plan ersetzen
          </button>
          <button className="bar-link" onClick={() => setConfirming(false)}>
            Zurück
          </button>
        </Sheet>
      )}

      {picking && (
        <RecipePicker
          type={picking.type}
          // Only what fits this slot, and nothing that already stands on a
          // card — a recipe is in the plan at most once. A dish rolled away
          // earlier may be picked again: this is the free choice.
          choices={recipes.filter(
            (recipe) =>
              !recipe.archived &&
              recipe.type === picking.type &&
              !draft.slots.some((slot) => slot.recipe.id === recipe.id),
          )}
          onClose={() => setPicking(null)}
          onPick={(recipe) => {
            const slot = picking.at ?? { type: picking.type, ...NO_FILTER };
            put(picking.at?.recipe.id ?? null, { ...slot, recipe, byHand: true });
            setPicking(null);
          }}
          onDice={
            picking.at
              ? undefined
              : () => {
                  void roll(null, { type: picking.type, ...NO_FILTER });
                  setPicking(null);
                }
          }
        />
      )}

      {draft.slots
        .filter((slot) => slot.recipe.id === looking)
        .map(({ recipe }) => (
          <DishSheet
            key={recipe.id}
            dish={recipe}
            meta={<Times recipe={recipe} />}
            servings={recipe.servings}
            notes={recipe.notes}
            onClose={() => setLooking(null)}
          >
            <button
              className="sheet-item"
              onClick={() => {
                setLooking(null);
                props.onEditRecipe(recipe);
              }}
            >
              <Icon name="pencil" /> Rezept bearbeiten
            </button>
          </DishSheet>
        ))}
    </div>
  );
}
