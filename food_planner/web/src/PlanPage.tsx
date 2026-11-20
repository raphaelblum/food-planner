// The plan area as the step flow from WF-005: settings, then draft, then the
// applied plan. The draft is drawn on the server (the cook history lives
// there) and stays in the browser until it is applied; from then on the area
// shows what is being cooked, until the next plan takes over — not until
// Monday (issue 09).
import { useEffect, useRef, useState } from "react";
import { HistoryPage } from "./HistoryPage.tsx";
import {
  activeCategory,
  api,
  appliedFrom,
  draftHint,
  isCookidooLink,
  message,
  totalCategory,
  type Applied,
  type DishInput,
  type Draft,
  type DraftSlot,
  type ImportedRecipe,
  type Ingredient,
  type PlanDish,
  type Recipe,
  type RecipeType,
  type Settings,
  type SlotRequest,
  type TimeCategory,
  type Unit,
  type WeekPlan,
} from "./api.ts";
import { recipeUrl } from "./link.ts";
import { IngredientRow, importedRows, type Row } from "./RecipeEditor.tsx";
import { SeasonBadges } from "./SeasonBadges.tsx";

/** What a filter chip rotates through; null is "egal". */
const CATEGORIES: (TimeCategory | null)[] = [null, "quick", "medium", "long"];

const CATEGORY_LABELS: Record<TimeCategory, string> = {
  quick: "schnell",
  medium: "mittel",
  long: "lang",
};

/** One main course per eating day is the ceiling (SPEC "Nutzungskontext"). */
const MAX_MAINS = 7;

const DEFAULT_MAINS = 4;

/**
 * The count the user last generated with. It is kept in the browser rather than
 * in `settings`: it is a habit of whoever plans, not a rule of the plan.
 */
const COUNT_KEY = "food-planner.main-count";

function storedCount(): number {
  const stored = Number(localStorage.getItem(COUNT_KEY));
  return Number.isInteger(stored) && stored >= 1 && stored <= MAX_MAINS ? stored : DEFAULT_MAINS;
}

/** The filters of one main course slot. */
type SlotFilter = Pick<SlotRequest, "active" | "total">;

const NO_FILTER: SlotFilter = { active: null, total: null };

function label(category: TimeCategory | null): string {
  return category === null ? "egal" : CATEGORY_LABELS[category];
}

/** The chip's next position, wrapping from "lang" back to "egal". */
function next(category: TimeCategory | null): TimeCategory | null {
  return CATEGORIES[(CATEGORIES.indexOf(category) + 1) % CATEGORIES.length] ?? null;
}

export function PlanPage(props: {
  settings: Settings;
  /** The pool for a free choice, which is the whole list minus the archive. */
  recipes: Recipe[];
  /** null = still setting up. The draft lives in App so it survives a tab. */
  draft: Draft | null;
  onDraft: (draft: Draft | null) => void;
  /** The last applied plan, null until one has been applied. */
  plan: WeekPlan | null;
  /** Takes the plan and its fresh shopping list, and leads on into the shopping area. */
  onApplied: (applied: Applied) => void;
  /** For the line items of a one-off dish, which are typed like a recipe's. */
  units: Unit[];
  /** A Cookidoo import for a one-off dish may add units. */
  onUnits: (units: Unit[]) => void;
  ingredients: Ingredient[];
  /** A one-off dish was added or removed: the plan and the list both moved. */
  onPlanChanged: (changed: Applied) => void;
}) {
  const {
    settings,
    recipes,
    draft,
    onDraft,
    plan,
    onApplied,
    units,
    onUnits,
    ingredients,
    onPlanChanged,
  } = props;
  const [filters, setFilters] = useState<SlotFilter[]>(() =>
    Array.from({ length: storedCount() }, () => NO_FILTER),
  );
  const [breakfast, setBreakfast] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The card being re-rolled right now; only its own buttons go quiet. */
  const [rolling, setRolling] = useState<number | null>(null);
  /** The card whose re-roll found nothing left — it keeps its recipe and says so. */
  const [stuck, setStuck] = useState<number | null>(null);
  /** The card whose free choice is open. */
  const [picking, setPicking] = useState<number | null>(null);
  // "Neu generieren" with nothing generated yet is a half step and doesn't
  // need to outlive a look into another area — unlike the draft.
  const [showGenerator, setShowGenerator] = useState(false);
  // The weeks before this one, a subpage of the area (issue 09). Like the
  // generator it is a way of looking, not state worth keeping across areas.
  const [showHistory, setShowHistory] = useState(false);
  /** The form for a one-off dish is open. */
  const [addingDish, setAddingDish] = useState(false);
  /** The one-off dish being removed right now; only its own button goes quiet. */
  const [removing, setRemoving] = useState<number | null>(null);

  const setCount = (count: number) => {
    if (count < 1 || count > MAX_MAINS) return;
    setFilters((before) =>
      Array.from({ length: count }, (_, i) => before[i] ?? NO_FILTER),
    );
  };

  const rotate = (index: number, axis: keyof SlotFilter) => {
    setFilters((before) =>
      before.map((filter, i) => (i === index ? { ...filter, [axis]: next(filter[axis]) } : filter)),
    );
  };

  const generate = async () => {
    setBusy(true);
    setError(null);
    // The dead end belonged to the old draft's cards, not to the new ones
    // about to take their places.
    setStuck(null);
    try {
      const slots: SlotRequest[] = [
        ...filters.map((filter) => ({ type: "main" as const, ...filter })),
        ...(breakfast ? [{ type: "breakfast" as const, ...NO_FILTER }] : []),
      ];
      const drawn = await api.draft(slots);
      localStorage.setItem(COUNT_KEY, String(filters.length));
      onDraft(drawn);
    } catch (err) {
      setError(`Der Entwurf kam nicht zustande: ${message(err)}`);
    } finally {
      setBusy(false);
    }
  };

  /**
   * One card takes a new recipe, the others stay as they are — that is what
   * makes a hand-picked dish survive the re-rolling of its neighbours. What
   * stood on the card stays in `seen`: the draft showed it, so the dice won't
   * offer it again.
   */
  const replaceSlot = (index: number, recipe: Recipe) => {
    if (!draft) return;
    setStuck(null);
    onDraft({
      ...draft,
      slots: draft.slots.map((slot, i) => (i === index ? { ...slot, recipe } : slot)),
      seen: draft.seen.includes(recipe.id) ? draft.seen : [...draft.seen, recipe.id],
    });
  };

  const reroll = async (index: number) => {
    const slot = draft?.slots[index];
    if (!draft || !slot) return;
    setRolling(index);
    setStuck(null);
    setError(null);
    try {
      const { type, active, total } = slot;
      const { recipe } = await api.rerollSlot({ type, active, total }, draft.seen);
      if (recipe) replaceSlot(index, recipe);
      else setStuck(index);
    } catch (err) {
      setError(`Es wurde nicht neu gewürfelt: ${message(err)}`);
    } finally {
      setRolling(null);
    }
  };

  const apply = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const applied = await api.apply(
        draft.slots.map((slot) => ({ recipeId: slot.recipe.id, slotType: slot.type })),
      );
      onDraft(null);
      setShowGenerator(false);
      onApplied(applied);
    } catch (err) {
      setError(`Der Plan wurde nicht übernommen: ${message(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const removeDish = async (dish: PlanDish) => {
    setRemoving(dish.id);
    setError(null);
    try {
      onPlanChanged(await api.removeDish(dish.id));
    } catch (err) {
      setError(`„${dish.name}" wurde nicht entfernt: ${message(err)}`);
    } finally {
      setRemoving(null);
    }
  };

  if (showHistory) {
    return <HistoryPage onBack={() => setShowHistory(false)} />;
  }

  // The applied plan wins over the generator: once it stands, this is what
  // the area is about until the user asks for a new one.
  if (plan && !draft && !showGenerator) {
    return (
      <div className="page">
        <div className="page-head">
          {/* The plan is named after its shopping day, not after a calendar
              week — its real span is "until the next one", and that has no
              date to print. */}
          <h1>{appliedFrom(plan.appliedAt)}</h1>
          <button className="bar-link" onClick={() => setShowGenerator(true)}>
            Neu generieren
          </button>
        </div>

        {plan.items.map((item) => (
          <Card key={item.recipe.id} type={item.slotType} recipe={item.recipe} settings={settings} />
        ))}

        {plan.dishes.map((dish) => (
          <DishCard
            key={dish.id}
            dish={dish}
            removing={removing === dish.id}
            onRemove={() => removeDish(dish)}
          />
        ))}

        {error && <div className="banner">{error}</div>}

        <button className="add" onClick={() => setAddingDish(true)}>
          ＋ Eigenes Gericht
        </button>

        {addingDish && (
          <DishSheet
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

        <button className="bar-link history-link" onClick={() => setShowHistory(true)}>
          Frühere Wochen ›
        </button>
      </div>
    );
  }

  if (draft) {
    const hint = draftHint(draft.missing, draft.outOfSeason);
    return (
      <div className="page">
        <div className="page-head">
          <h1>Entwurf</h1>
          <button className="bar-link" onClick={() => onDraft(null)}>
            Einstellungen
          </button>
        </div>

        {draft.slots.map((slot, index) => (
          <DraftCard
            key={slot.recipe.id}
            slot={slot}
            settings={settings}
            rolling={rolling === index}
            stuck={stuck === index}
            onReroll={() => reroll(index)}
            onReplace={() => setPicking(index)}
          />
        ))}

        {picking !== null && draft.slots[picking] && (
          <Picker
            slot={draft.slots[picking]}
            settings={settings}
            // Only what fits this slot, and nothing that already stands on
            // another card — a recipe is in the plan at most once. A dish
            // rolled away earlier may be picked again: this is the free choice.
            choices={recipes.filter(
              (recipe) =>
                !recipe.archived &&
                recipe.type === draft.slots[picking]!.type &&
                !draft.slots.some((other, i) => i !== picking && other.recipe.id === recipe.id),
            )}
            onClose={() => setPicking(null)}
            onPick={(recipe) => {
              replaceSlot(picking, recipe);
              setPicking(null);
            }}
          />
        )}

        {/* Names the season where it was the reason, and the pool size where
            it wasn't — an empty card explains itself either way. */}
        {hint && <div className="hint">{hint}</div>}

        {draft.slots.length === 0 && (
          <div className="empty">
            Es gibt noch keine Rezepte, aus denen ein Plan entstehen könnte.
          </div>
        )}

        {error && <div className="banner">{error}</div>}

        {draft.slots.length > 0 && (
          <>
            <button className="primary generate" onClick={apply} disabled={busy}>
              {busy ? "Übernimmt …" : "Plan übernehmen"}
            </button>
            {/* Stands at the button, not in a dialog afterwards: the step
                can't be taken back, so it is said before it is taken. */}
            <div className="hint">Übernehmen zählt die Gerichte als gekocht.</div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Plan</h1>
        {plan && (
          <button className="bar-link" onClick={() => setShowGenerator(false)}>
            Zurück
          </button>
        )}
      </div>

      <div className="field">
        <span>Hauptgerichte</span>
        <div className="stepper">
          <button onClick={() => setCount(filters.length - 1)} aria-label="Eins weniger">
            −
          </button>
          <b>{filters.length}</b>
          <button onClick={() => setCount(filters.length + 1)} aria-label="Eins mehr">
            ＋
          </button>
        </div>
      </div>

      {filters.map((filter, i) => (
        <div className="slot" key={i}>
          <span>Gericht {i + 1}</span>
          <div className="chips">
            <button
              className={filter.active ? "on" : ""}
              onClick={() => rotate(i, "active")}
            >
              ⚒ {label(filter.active)}
            </button>
            <button className={filter.total ? "on" : ""} onClick={() => rotate(i, "total")}>
              ⏱ {label(filter.total)}
            </button>
          </div>
        </div>
      ))}

      <label className="check">
        <input
          type="checkbox"
          checked={breakfast}
          onChange={(e) => setBreakfast(e.target.checked)}
        />
        Frühstück dabei
      </label>

      {error && <div className="banner">{error}</div>}

      <button className="primary generate" onClick={generate} disabled={busy}>
        {busy ? "Würfelt …" : "Plan generieren"}
      </button>
    </div>
  );
}

/**
 * How a dish reads wherever it stands: name, both times coloured, portions, and
 * the seasons it carries. The card of the draft, the card of the plan and the
 * row of the picker are all this, so the season stands at all three at once.
 */
function Dish(props: { recipe: Recipe; settings: Settings; type?: RecipeType }) {
  const { recipe, settings, type } = props;
  return (
    <>
      <b>
        {type === "breakfast" ? "🌅 " : ""}
        {recipe.name}
      </b>
      <div className="badges">
        <span className={"badge " + activeCategory(recipe.activeMin, settings)}>
          ⚒ {recipe.activeMin}
        </span>
        <span className={"badge " + totalCategory(recipe.totalMin, settings)}>
          ⏱ {recipe.totalMin}
        </span>
        <span className="badge">{recipe.servings} Port.</span>
        <SeasonBadges seasons={recipe.seasons} />
      </div>
    </>
  );
}

/**
 * One dish of the plan of the week. The choice is settled, so the only handle
 * left is the way to the recipe itself — that is what the card is for once the
 * week has started, and the link was reachable nowhere but the editor before.
 *
 * A new tab on purpose: the app runs behind Home Assistant's Ingress, so
 * leaving in the same tab gives up the plan and the Ingress path, and on the
 * phone this hands over to the Cookidoo app.
 */
function Card(props: { type: RecipeType; recipe: Recipe; settings: Settings }) {
  const { type, recipe, settings } = props;
  return (
    <div className="draft-card">
      <div className="draft-top">
        <div>
          <Dish type={type} recipe={recipe} settings={settings} />
        </div>

        {recipeUrl(recipe.link) && (
          <div className="draft-actions">
            <OpenRecipe recipe={recipe} />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The way to the original recipe, on the draft card, the plan card and a
 * one-off dish from Cookidoo alike. No button without a link: its absence is
 * the hint that one is missing, and a dead control on every second card is
 * worse.
 */
function OpenRecipe(props: { recipe: { name: string; link: string | null } }) {
  const { recipe } = props;
  const url = recipeUrl(recipe.link);
  if (!url) return null;
  return (
    <a
      className="icon-button"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Rezept öffnen: ${recipe.name}`}
      title="Rezept öffnen"
    >
      ↗
    </a>
  );
}

/** Up to this many line items a dish card names them; past it, it counts them. */
const DISH_ITEMS_SHOWN = 4;

/**
 * A one-off dish of the plan: its name and what was bought for it. No times —
 * there is no recipe behind it — but a way off the plan again, which also
 * takes its line items off the list, and the way to Cookidoo when it came from
 * there.
 */
function DishCard(props: { dish: PlanDish; removing: boolean; onRemove: () => void }) {
  const { dish, removing, onRemove } = props;
  const count = dish.ingredients.length;
  return (
    <div className="draft-card">
      <div className="draft-top">
        <div>
          <b>{dish.name}</b>
          {/* Weißwurst's two lines read well on the card; the fourteen of a
              Cookidoo dish would bury it, and they are on the list anyway. */}
          {count > 0 && (
            <div className="dish-items">
              {count <= DISH_ITEMS_SHOWN
                ? dish.ingredients.map((i) => `${i.amount} ${i.unit} ${i.name}`).join(" · ")
                : `${count} Zutaten`}
            </div>
          )}
        </div>

        <div className="draft-actions">
          <OpenRecipe recipe={dish} />
          <button
            className="icon-button"
            onClick={onRemove}
            disabled={removing}
            aria-label={`Entfernen: ${dish.name}`}
            title="Aus dem Plan entfernen"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}

/** An untouched row is the one the form starts with, not a half line. */
function isBlank(row: Row): boolean {
  return !row.name.trim() && !row.amount.trim();
}

type DishImport =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; found: ImportedRecipe; pending: boolean }
  | { status: "failed"; message: string };

/** Idle time after the last keystroke before a pasted link is fetched. */
const IMPORT_DELAY = 700;

/**
 * The form for a one-off dish: a name and the line items, typed like a
 * recipe's so the list can file them by category and count them with the
 * recipes' lines. `Stück` comes first because that is what a ready meal is
 * bought in — 4 Weißwürste, 2 Brezen.
 *
 * Or a Cookidoo link, which fills both in, as in the recipe editor: a dish to
 * cook once without taking it into the recipes and the rotation. The link
 * stays on the dish, so the plan card opens it like a recipe's.
 */
function DishSheet(props: {
  units: Unit[];
  /** A Cookidoo import may bring units of its own. */
  onUnits: (units: Unit[]) => void;
  ingredients: Ingredient[];
  onClose: () => void;
  onAdded: (changed: Applied) => void;
}) {
  const { units, onUnits, ingredients, onClose, onAdded } = props;
  const defaultUnit = (units.find((u) => u.name === "Stück") ?? units[0])?.id ?? 1;
  const emptyRow = (): Row => ({ name: "", amount: "", unitId: defaultUnit });
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [rows, setRows] = useState<Row[]>(() => [emptyRow()]);
  const [cookidoo, setCookidoo] = useState<DishImport>({ status: "idle" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Fetching only makes sense once per link.
  const fetched = useRef("");
  // The import lands after a delay, when the closure over rows is stale.
  const rowsNow = useRef(rows);
  useEffect(() => {
    rowsNow.current = rows;
  }, [rows]);

  /**
   * Fills the name if it is empty and the rows if nothing was typed into them.
   * Rows already typed are only replaced on a click — the note offers it.
   */
  const runImport = async (url: string): Promise<void> => {
    fetched.current = url;
    setCookidoo({ status: "loading" });
    try {
      const { recipe: found, units: fresh } = await api.importCookidoo(url);
      onUnits(fresh);
      setName((current) => current.trim() || found.name);
      const typed = rowsNow.current.some((row) => !isBlank(row));
      if (!typed && found.ingredients.length > 0) setRows(importedRows(found));
      setCookidoo({ status: "done", found, pending: typed && found.ingredients.length > 0 });
    } catch (err) {
      setCookidoo({ status: "failed", message: message(err) });
    }
  };

  // A pasted Cookidoo link fetches itself, a moment after typing stops.
  useEffect(() => {
    const url = link.trim();
    if (!isCookidooLink(url) || url === fetched.current) return;
    const timer = setTimeout(() => void runImport(url), IMPORT_DELAY);
    return () => clearTimeout(timer);
  }, [link]);

  const submit = async () => {
    if (!name.trim()) {
      setError("Ein Name fehlt.");
      return;
    }
    const filled = rows.filter((r) => !isBlank(r));
    // Cookidoo leaves some amounts out ("Salz nach Geschmack"). The list needs
    // one, so the line is named rather than refused as "unvollständig".
    const unmeasured = filled.find((r) => r.name.trim() && !(Number(r.amount) > 0));
    if (unmeasured) {
      setError(`Bei „${unmeasured.name.trim()}“ fehlt die Menge — ergänzen oder die Zeile entfernen.`);
      return;
    }
    const input: DishInput = {
      name: name.trim(),
      link: link.trim() || null,
      ingredients: filled.map((r) => ({
        name: r.name.trim(),
        amount: Number(r.amount) || 0,
        unitId: r.unitId,
      })),
    };
    setBusy(true);
    setError(null);
    try {
      onAdded(await api.addDish(input));
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };

  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet dish-sheet" onClick={(e) => e.stopPropagation()}>
        <b>Eigenes Gericht</b>

        <label className="field">
          <span>Name</span>
          <input
            placeholder="z. B. Weißwurst"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </label>

        <div className="field">
          <span>Cookidoo-Link (optional)</span>
          <div className="link-row">
            <input
              value={link}
              placeholder="https://cookidoo.at/recipes/recipe/de-AT/…"
              inputMode="url"
              onChange={(e) => setLink(e.target.value)}
            />
            <button
              className="fetch"
              disabled={!isCookidooLink(link) || cookidoo.status === "loading"}
              onClick={() => void runImport(link.trim())}
            >
              {cookidoo.status === "loading" ? "…" : cookidoo.status === "done" ? "Neu holen" : "Holen"}
            </button>
          </div>
          {cookidoo.status === "loading" && <div className="note">Zutaten werden geholt …</div>}
          {cookidoo.status === "failed" && (
            <div className="banner">Import fehlgeschlagen: {cookidoo.message}</div>
          )}
          {cookidoo.status === "done" && (
            <div className="note">
              <span>
                Aus Cookidoo: {cookidoo.found.ingredients.length} Zutaten
                {cookidoo.pending ? " gefunden." : " übernommen."}
              </span>
              {cookidoo.pending && (
                <button
                  onClick={() => {
                    setRows(importedRows(cookidoo.found));
                    setCookidoo({ ...cookidoo, pending: false });
                  }}
                >
                  Zutaten ersetzen
                </button>
              )}
            </div>
          )}
        </div>

        <div className="field">
          <span>Einkaufen (optional)</span>
          <div className="rows">
            {rows.map((row, i) => (
              <IngredientRow
                key={i}
                row={row}
                units={units}
                ingredients={ingredients}
                onChange={(patch) =>
                  setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
                }
                onRemove={() => setRows(rows.filter((_, j) => j !== i))}
              />
            ))}
          </div>
          <button className="add" onClick={() => setRows([...rows, emptyRow()])}>
            ＋ Zutat hinzufügen
          </button>
        </div>

        <div className="hint">
          Kommt nur in diesen Plan und auf die Einkaufsliste — kein Rezept, keine Rotation.
        </div>

        {error && <div className="banner">{error}</div>}

        <button className="primary" onClick={submit} disabled={busy}>
          {busy ? "Fügt hinzu …" : "Hinzufügen"}
        </button>
        <button className="bar-link" onClick={onClose}>
          Abbrechen
        </button>
      </div>
    </div>
  );
}

/**
 * One card of the draft: the same dish, plus the two handles that make the
 * suggestion negotiable — and what the card says when the dice come up dry.
 */
function DraftCard(props: {
  slot: DraftSlot;
  settings: Settings;
  /** This card is being re-rolled — the others keep working. */
  rolling: boolean;
  /** Its last re-roll found nothing left, which is said instead of shown. */
  stuck: boolean;
  onReroll: () => void;
  onReplace: () => void;
}) {
  const { slot, settings, rolling, stuck, onReroll, onReplace } = props;
  return (
    <div className="draft-card">
      <div className="draft-top">
        <div>
          <Dish type={slot.type} recipe={slot.recipe} settings={settings} />
        </div>

        <div className="draft-actions">
          {/* A look at the recipe helps decide whether to keep it. */}
          <OpenRecipe recipe={slot.recipe} />
          <button
            className="icon-button"
            onClick={onReroll}
            disabled={rolling}
            aria-label="Neu würfeln"
            title="Neu würfeln"
          >
            🎲
          </button>
          <button
            className="icon-button"
            onClick={onReplace}
            disabled={rolling}
            aria-label="Anderes Rezept wählen"
            title="Anderes Rezept wählen"
          >
            ☰
          </button>
        </div>
      </div>

      {stuck && (
        <div className="hint">
          Kein anderes Rezept übrig — der Entwurf hat schon alle gezeigt, die hier passen.
        </div>
      )}
    </div>
  );
}

/** Whether the dice would have passed this recipe over, which the picker dims. */
function outOfSeason(type: RecipeType, recipe: Recipe): boolean {
  return type === "main" && recipe.seasons.some((season) => !season.active);
}

/**
 * The free choice for one card: search and the recipes of that slot's type.
 * A bottom sheet on the phone, a centred dialog from 900 px — the same markup
 * as the shopping list's menu. Whether a dish was cooked last week doesn't
 * matter here: the rotation is what the dice obey, not the user.
 */
function Picker(props: {
  slot: DraftSlot;
  choices: Recipe[];
  settings: Settings;
  onClose: () => void;
  onPick: (recipe: Recipe) => void;
}) {
  const { slot, choices, settings, onClose, onPick } = props;
  const [search, setSearch] = useState("");
  const found = choices.filter((recipe) =>
    recipe.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <b>{slot.type === "breakfast" ? "Frühstück wählen" : "Hauptgericht wählen"}</b>

        <input
          className="search"
          placeholder="Rezept suchen"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
        />

        <div className="pick-list">
          {found.map((recipe) => (
            <button
              key={recipe.id}
              // Dimmed, not sorted away and not filtered out: the free choice
              // reaches every recipe, and without the marking the difference
              // between dice and hand would look like a bug. Only for main
              // courses — a season on a breakfast recipe is display only, so
              // dimming it there would claim a rule that isn't applied.
              className={"recipe-row" + (outOfSeason(slot.type, recipe) ? " out-of-season" : "")}
              onClick={() => onPick(recipe)}
            >
              {/* No 🌅 here: every row of this list is of the slot's own type. */}
              <div className="recipe-main">
                <Dish recipe={recipe} settings={settings} />
              </div>
              <span className="chevron">›</span>
            </button>
          ))}

          {found.length === 0 && (
            <div className="empty">
              {choices.length === 0
                ? "Es gibt kein weiteres Rezept dieser Art."
                : "Nichts gefunden."}
            </div>
          )}
        </div>

        <button className="bar-link" onClick={onClose}>
          Zurück
        </button>
      </div>
    </div>
  );
}
