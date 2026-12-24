import { useEffect, useRef, useState } from "react";
import { AppShell, AREAS, type Area } from "./AppShell.tsx";
import { useLatest } from "./latest.ts";
import { createListSync } from "./listSync.ts";
import { NeverBuyPage } from "./NeverBuyPage.tsx";
import { WeeklyPage } from "./WeeklyPage.tsx";
import { freshSetup, MAX_MAINS, PlanPage, type Setup } from "./PlanPage.tsx";
import { RecipeEditor, type Prefill } from "./RecipeEditor.tsx";
import { RecipesPage } from "./RecipesPage.tsx";
import { SeasonsPage } from "./SeasonsPage.tsx";
import { ShoppingPage } from "./ShoppingPage.tsx";
import { UnitsPage } from "./UnitsPage.tsx";
import {
  api,
  message,
  type Draft,
  type Ingredient,
  type Recipe,
  type Season,
  type Settings,
  type ShoppingList,
  type Unit,
  type WeekPlan,
} from "./api.ts";
import { packDraft, unpackDraft, withRecipes, type PackedDraft } from "./draft.ts";
import { amountInput } from "./numbers.ts";
import { recall, remember } from "./storage.ts";

const DEFAULT_MAINS = 4;

const isArea = (value: unknown): value is Area => AREAS.includes(value as Area);
const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_MAINS;
const isAnything = (value: unknown): value is unknown => true;

/** Out of sight for this long, the app reads everything again when it returns. */
const AWAY_MS = 60_000;

/**
 * Whether the list was written from what the recipe used to be. It isn't
 * rewritten — by now it may be half bought — but that has to be said.
 */
function listOutdatedBy(before: Recipe, after: Recipe, plan: WeekPlan | null): boolean {
  const bought = (recipe: Recipe) =>
    JSON.stringify(recipe.ingredients.map((item) => [item.name, item.amount, item.unitId]));
  return (
    Boolean(plan?.items.some((item) => item.recipe.id === after.id)) &&
    bought(before) !== bought(after)
  );
}

/** How often the plan area looks for what the other phone has done to the plan. */
const PLAN_SYNC_MS = 15_000;

/** How long opening a recipe waits for its latest state before it takes the known one. */
const OPEN_MS = 600;

interface Toast {
  text: string;
  undo?: () => void;
}

export function App() {
  // Home Assistant starts the app over on every visit, so it opens where it was
  // left: in the store that is the shopping list, every time.
  const [area, setAreaState] = useState<Area>(() => recall("area", isArea) ?? "plan");
  /** Counts what was opened, so that a slow answer doesn't open on top of it. */
  const opening = useRef(0);
  const setArea = (next: Area) => {
    opening.current += 1;
    setAreaState(next);
    remember("area", next);
    // Marked for being just saved, which it no longer is.
    setFresh(null);
    // The other phone may have been busy since the last look.
    refreshQuietly();
  };
  // Written by a tap and read again in the background: `latest.ts` keeps the
  // slower of the two from winning.
  const { value: recipes, ...recipeState } = useLatest<Recipe[]>([]);
  const { value: ingredients, ...ingredientState } = useLatest<Ingredient[]>([]);
  const { value: plan, ...planState } = useLatest<WeekPlan | null>(null);
  const { value: seasons, ...seasonState } = useLatest<Season[]>([]);
  const setIngredients = ingredientState.set;
  const setPlan = planState.set;
  const setSeasons = seasonState.set;
  const [units, setUnits] = useState<Unit[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  // The way through the store. It only changes in the database, so it is read
  // once at startup like the settings.
  const [categories, setCategories] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // undefined = closed, null = new recipe, Recipe = editing
  const [editing, setEditing] = useState<Recipe | null | undefined>(undefined);
  /** What a new recipe starts from, when it doesn't start empty. */
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [managingUnits, setManagingUnits] = useState(false);
  const [managingNeverBuy, setManagingNeverBuy] = useState(false);
  const [managingWeekly, setManagingWeekly] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);
  /** The list is on its way to Bring, whatever area is open meanwhile. */
  const [sending, setSending] = useState(false);
  /** What stands in the shopping list's entry field. */
  const [entry, setEntry] = useState("");
  const notify = (text: string, undo?: () => void) => setToast({ text, undo });

  // The settings step starts from the count last used. That is a habit of
  // whoever plans and not a rule of the plan, so the browser keeps it.
  const [setup, setSetup] = useState<Setup>(() =>
    freshSetup(recall("main-count", isCount) ?? DEFAULT_MAINS),
  );

  // The draft is nothing lasting, but it outlives a look into another area and
  // a page the phone dropped, so it sits here and in the browser's storage. The
  // ref is what a late answer — a re-rolled card — is applied to: the draft as
  // it is by then, not as it was when the dice went out.
  const [draft, showDraft] = useState<Draft | null>(null);
  const draftNow = useRef<{ draft: Draft | null; savedAt: number; basedOn: string | null }>({
    draft: null,
    savedAt: 0,
    basedOn: null,
  });
  const keepDraft = (next: Draft | null, savedAt: number, basedOn: string | null) => {
    draftNow.current = { draft: next, savedAt, basedOn };
    showDraft(next);
    remember("draft", next && packDraft(next, basedOn, savedAt));
  };
  const setDraft = (next: Draft | null | ((draft: Draft | null) => Draft | null)) => {
    const { draft: before, basedOn } = draftNow.current;
    const after = typeof next === "function" ? next(before) : next;
    keepDraft(after, Date.now(), before ? basedOn : (plan?.appliedAt ?? null));
  };

  /** Our own plan is on its way: one that turns up now is no surprise. */
  const applying = useRef(false);

  /** The plan as just read. One the draft doesn't know has made it pointless. */
  const showPlan = (show: (plan: WeekPlan | null) => boolean, read: WeekPlan | null) => {
    if (!show(read)) return;
    const { draft, basedOn } = draftNow.current;
    if (!draft || applying.current || (read?.appliedAt ?? null) === basedOn) return;
    keepDraft(null, 0, null);
    notify("Inzwischen wurde ein Plan übernommen. Dein Entwurf ist damit erledigt.");
  };

  // Ticks go on being sent whatever area is open, so this sits up here.
  const [shopping, setShopping] = useState<ShoppingList | null | undefined>(undefined);
  const [sync] = useState(() =>
    createListSync({
      read: api.shopping,
      show: setShopping,
      // As a toast and not on the page: the row may be anywhere on a long list,
      // and by now another area may be open.
      failed: (err) => setToast({ text: `Nicht gespeichert. ${message(err)}` }),
    }),
  );

  /** Everything the pages show, read again. */
  const load = async () => {
    const show = {
      recipes: recipeState.reading(),
      ingredients: ingredientState.reading(),
      plan: planState.reading(),
      seasons: seasonState.reading(),
    };
    const [r, u, i, s, p, c, se] = await Promise.all([
      api.recipes(),
      api.units(),
      api.ingredients(),
      api.settings(),
      api.plan(),
      api.categories(),
      api.seasons(),
    ]);
    show.recipes(r);
    setUnits(u);
    show.ingredients(i);
    setSettings(s);
    showPlan(show.plan, p);
    setCategories(c);
    show.seasons(se);
    return { recipes: r, plan: p };
  };

  const start = () => {
    setLoadError(null);
    load()
      .then(({ recipes, plan }) => {
        const stored = recall("draft", isAnything);
        const back = unpackDraft(stored, recipes, plan?.appliedAt ?? null);
        const { savedAt, basedOn } = back ? (stored as PackedDraft) : { savedAt: 0, basedOn: null };
        keepDraft(back, savedAt, basedOn);
      })
      .catch((err) => setLoadError(message(err)));
  };
  useEffect(start, []);

  // Left open for hours, the app would go on showing the plan and the seasons
  // of the last look, while the second phone has long moved on.
  const away = useRef<number | null>(null);
  useEffect(() => {
    const onVisible = () => {
      if (document.hidden) {
        away.current = Date.now();
      } else if (away.current !== null && Date.now() - away.current > AWAY_MS) {
        away.current = null;
        // Quietly: what is on the screen is still good enough to look at.
        load().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    if (!toast) return;
    // Taking something back needs a moment longer than reading a sentence.
    const t = setTimeout(() => setToast(null), toast.undo ? 7000 : 3600);
    // For the keyboard the button is a long way off, the habit is not.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "z" || !(event.ctrlKey || event.metaKey) || !toast.undo) return;
      if ((event.target as Element).matches("input, textarea")) return;
      event.preventDefault();
      setToast(null);
      toast.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [toast]);

  /**
   * The recipes read again, after anything that changes what they say: a write
   * to one, a season switched, an ingredient assigned. The plan and the draft
   * show the same recipes, so they move along.
   */
  const refresh = async () => {
    const show = {
      recipes: recipeState.reading(),
      ingredients: ingredientState.reading(),
      plan: planState.reading(),
      seasons: seasonState.reading(),
    };
    const [r, u, i, p, se] = await Promise.all([
      api.recipes(),
      api.units(),
      api.ingredients(),
      api.plan(),
      api.seasons(),
    ]);
    const current = show.recipes(r);
    setUnits(u);
    show.ingredients(i);
    show.seasons(se);
    showPlan(show.plan, p);
    const { draft, savedAt, basedOn } = draftNow.current;
    if (draft && current) keepDraft(withRecipes(draft, r), savedAt, basedOn);
  };
  // What the other phone does to the plan shows up while one is looking at it,
  // like its ticks on the shopping list.
  const lookAtPlan = useRef(() => {});
  lookAtPlan.current = () => {
    if (document.hidden) return;
    const show = planState.reading();
    api.plan().then((read) => showPlan(show, read), () => {});
  };
  useEffect(() => {
    if (area !== "plan") return;
    const timer = setInterval(() => lookAtPlan.current(), PLAN_SYNC_MS);
    return () => clearInterval(timer);
  }, [area]);

  /** After a write that already went through, a failed look isn't its failure. */
  const refreshQuietly = () => void refresh().catch(() => {});

  const newRecipe = () => {
    opening.current += 1;
    setEditing(null);
  };

  if (loadError) {
    return (
      <div className="page">
        <h1>Food Planner</h1>
        <div className="empty">
          Der Server antwortet nicht. Läuft das Add-on in Home Assistant?
          <span className="empty-detail">{loadError}</span>
          <button className="primary" onClick={start}>
            Nochmal versuchen
          </button>
        </div>
      </div>
    );
  }
  if (!settings) {
    return (
      <div className="page">
        <div className="empty">Lädt …</div>
      </div>
    );
  }

  const page =
    area === "plan" ? (
      <PlanPage
        recipes={recipes}
        settings={settings}
        setup={setup}
        onSetup={(next) => {
          setSetup(next);
          remember("main-count", next.mains.length);
        }}
        draft={draft}
        onDraft={setDraft}
        plan={plan}
        onPlan={setPlan}
        apply={async (items) => {
          applying.current = true;
          try {
            return await api.apply(items, plan?.appliedAt ?? null);
          } finally {
            applying.current = false;
          }
        }}
        // Applying leads straight into the shopping area, because buying what
        // the week needs is the next step (SPEC "Oberfläche").
        onApplied={(applied) => {
          setPlan(applied.plan);
          sync.accept(applied.shopping);
          setArea("shopping");
        }}
        units={units}
        onUnits={setUnits}
        ingredients={ingredients}
        // A one-off dish stays in the plan area; its line items may have
        // brought new ingredients, which the autocomplete should know next time.
        onPlanChanged={(changed) => {
          setPlan(changed.plan);
          sync.accept(changed.shopping);
          void api.ingredients().then(ingredientState.reading(), () => {});
        }}
        onEditRecipe={(recipe) => void openRecipe(recipe)}
        onStale={refreshQuietly}
        onKeepDish={(dish) => {
          setPrefill({
            name: dish.name,
            link: dish.link,
            rows: dish.ingredients.map((item) => ({
              name: item.name,
              amount: amountInput(item.amount),
              unitId: item.unitId,
            })),
          });
          newRecipe();
          // The dish may bring a unit this phone hasn't seen yet.
          void api.units().then(setUnits, () => {});
        }}
        onToast={notify}
      />
    ) : area === "shopping" ? (
      <ShoppingPage
        list={shopping}
        onList={setShopping}
        sync={sync}
        sending={sending}
        onSending={setSending}
        categories={categories}
        onNeverBuy={() => setManagingNeverBuy(true)}
        onWeekly={() => setManagingWeekly(true)}
        text={entry}
        onText={setEntry}
        known={ingredients.map((ingredient) => ingredient.name)}
        onToast={notify}
      />
    ) : area === "season" ? (
      <SeasonsPage
        seasons={seasons}
        onSeasons={(next) => {
          setSeasons(next);
          refreshQuietly();
        }}
        ingredients={ingredients}
        onIngredients={(next) => {
          setIngredients(next);
          refreshQuietly();
        }}
      />
    ) : (
      <RecipesPage
        recipes={recipes}
        fresh={fresh}
        onNew={newRecipe}
        onOpen={(recipe) => void openRecipe(recipe)}
        onUnits={() => setManagingUnits(true)}
      />
    );

  /** What the page over the list has changed on it. */
  const rereadShopping = () => void sync.sync().catch(() => {});

  const closeEditor = () => {
    setEditing(undefined);
    setPrefill(null);
  };
  /** After a write: by the time it answers, another recipe may be open. */
  const closeEditorOf = (recipe: Recipe) =>
    setEditing((now) => (now?.id === recipe.id ? undefined : now));

  /**
   * Opens a recipe as it is now. The list may be minutes old, and saving on top
   * of that would quietly take back what the other phone has changed since.
   */
  const openRecipe = async (known: Recipe) => {
    const at = ++opening.current;
    const show = recipeState.reading();
    const late = new Promise<null>((resolve) => setTimeout(resolve, OPEN_MS, null));
    const read = await Promise.race([api.recipes().catch(() => null), late]);
    if (read) show(read);
    // Something else was tapped while this was on its way.
    if (at !== opening.current) return;
    if (!read) return setEditing(known);
    const recipe = read.find((each) => each.id === known.id);
    if (recipe) setEditing(recipe);
    else notify(`„${known.name}“ gibt es nicht mehr`);
  };

  /** For an action whose only place to say something is the toast. */
  const attempt = async (fn: () => Promise<unknown>): Promise<boolean> => {
    try {
      await fn();
      return true;
    } catch (err) {
      notify(`Das ging nicht. ${message(err)}`);
      return false;
    } finally {
      refreshQuietly();
    }
  };

  const archive = async (recipe: Recipe) => {
    const archived = !recipe.archived;
    if (!(await attempt(() => api.archive(recipe.id, archived)))) return;
    closeEditorOf(recipe);
    // Taken back from the toast, by which time another recipe may be open.
    notify(archived ? `„${recipe.name}“ archiviert` : `„${recipe.name}“ ist wieder da`, () =>
      void attempt(() => api.archive(recipe.id, !archived)),
    );
  };

  const remove = async (recipe: Recipe) => {
    if (!(await attempt(() => api.deleteRecipe(recipe.id)))) return;
    closeEditorOf(recipe);
    notify(`„${recipe.name}“ gelöscht`, () =>
      // The same recipe under a new id. Its season overrides are the one thing
      // that doesn't come along.
      void attempt(async () => {
        const back = await api.create(recipe);
        if (recipe.archived) await api.archive(back.id, true);
      }),
    );
  };

  // One at a time: each of these covers the page that leads to the others.
  const overlay =
    editing !== undefined ? (
      <RecipeEditor
        key={editing?.id ?? "new"}
        recipe={editing}
        prefill={prefill}
        units={units}
        ingredients={ingredients}
        settings={settings}
        onUnits={setUnits}
        onCancel={closeEditor}
        save={(input) => (editing ? api.update(editing.id, input) : api.create(input))}
        onSaved={(saved, created) => {
          closeEditor();
          refreshQuietly();
          setFresh(saved.id);
          notify(
            created
              ? `„${saved.name}“ angelegt`
              : editing && listOutdatedBy(editing, saved, plan)
                ? `„${saved.name}“ gespeichert. Die Einkaufsliste dieser Woche bleibt, wie sie ist.`
                : `„${saved.name}“ gespeichert`,
          );
        }}
        onArchive={(recipe) => void archive(recipe)}
        onDelete={(recipe) => void remove(recipe)}
      />
    ) : managingUnits ? (
      <UnitsPage
        units={units}
        onUnits={setUnits}
        // A rename shows up in the recipe rows, so the list is read again.
        onClose={() => {
          setManagingUnits(false);
          refreshQuietly();
        }}
      />
    ) : managingNeverBuy ? (
      <NeverBuyPage
        ingredients={ingredients}
        onIngredients={setIngredients}
        // An ingredient bought again brings its lines back, so the list
        // underneath is read again.
        onClose={() => {
          setManagingNeverBuy(false);
          rereadShopping();
        }}
      />
    ) : managingWeekly ? (
      <WeeklyPage
        units={units}
        ingredients={ingredients}
        onIngredients={setIngredients}
        // Every change reaches the list that stands, so it is read again.
        onClose={() => {
          setManagingWeekly(false);
          rereadShopping();
        }}
      />
    ) : undefined;

  return (
    <AppShell
      area={area}
      onArea={setArea}
      // The only thing that ever asks for attention so far: a season whose
      // month has come, or one still on after its months are over. The
      // exclusion is hard, so a season nobody switched on takes its recipes out
      // of the dice silently — this dot is what saves them (issue 06).
      dots={seasons.some((season) => season.due !== null) ? ["season"] : []}
      overlay={overlay}
      toast={
        toast && (
          <div className="toast">
            <span>{toast.text}</span>
            {toast.undo && (
              <button
                onClick={() => {
                  setToast(null);
                  toast.undo!();
                }}
              >
                Rückgängig
              </button>
            )}
          </div>
        )
      }
    >
      {page}
    </AppShell>
  );
}
