import { useEffect, useState } from "react";
import { AppShell, type Area } from "./AppShell.tsx";
import { NeverBuyPage } from "./NeverBuyPage.tsx";
import { WeeklyPage } from "./WeeklyPage.tsx";
import { PlanPage } from "./PlanPage.tsx";
import { RecipeEditor } from "./RecipeEditor.tsx";
import { RecipesPage } from "./RecipesPage.tsx";
import { SeasonsPage } from "./SeasonsPage.tsx";
import { ShoppingPage } from "./ShoppingPage.tsx";
import { UnitsPage } from "./UnitsPage.tsx";
import {
  api,
  type Draft,
  type Ingredient,
  type Recipe,
  type Season,
  type Settings,
  type ShoppingList,
  type Unit,
  type WeekPlan,
} from "./api.ts";

export function App() {
  const [area, setArea] = useState<Area>("recipes");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  // Switched by hand in the season area, and read at startup because the
  // recipe rows name the seasons a dish carries.
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  // The way through the store. It only changes in the database, so it is read
  // once at startup like the settings.
  const [categories, setCategories] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // undefined = closed, null = new recipe, Recipe = editing
  const [editing, setEditing] = useState<Recipe | null | undefined>(undefined);
  const [managingUnits, setManagingUnits] = useState(false);
  const [managingNeverBuy, setManagingNeverBuy] = useState(false);
  const [managingWeekly, setManagingWeekly] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);

  // The draft is nothing lasting, but it outlives a look into another area, so
  // it sits here rather than in PlanPage.
  const [draft, setDraft] = useState<Draft | null>(null);

  // Read at startup, which is what makes a reload land on the current plan
  // instead of on an empty generator.
  const [plan, setPlan] = useState<WeekPlan | null>(null);
  // Applying fills this, and ShoppingPage reads it fresh whenever the area is
  // opened — so it isn't fetched here, where nobody is looking at it yet.
  const [shopping, setShopping] = useState<ShoppingList | null>(null);

  useEffect(() => {
    Promise.all([
      api.recipes(),
      api.units(),
      api.ingredients(),
      api.settings(),
      api.plan(),
      api.categories(),
      api.seasons(),
    ])
      .then(([r, u, i, s, p, c, se]) => {
        setRecipes(r);
        setUnits(u);
        setIngredients(i);
        setSettings(s);
        setPlan(p);
        setCategories(c);
        setSeasons(se);
      })
      .catch((e) => setLoadError(String(e)));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  /** Reload after every write — the ingredient list changes along with it. */
  const refresh = async () => {
    const [r, i] = await Promise.all([api.recipes(), api.ingredients()]);
    setRecipes(r);
    setIngredients(i);
  };

  /**
   * A switch thrown and an ingredient assigned both move the effective season
   * set of recipes, which the rows and the cards name — so the list is read
   * again even though neither write touched a recipe.
   */
  const refreshRecipes = async () => setRecipes(await api.recipes());

  if (loadError) {
    return (
      <div className="page">
        <h1>Food Planner</h1>
        <div className="empty">Keine Verbindung zur API: {loadError}</div>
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
        settings={settings}
        recipes={recipes}
        draft={draft}
        onDraft={setDraft}
        plan={plan}
        // Applying leads straight into the shopping area, because buying what
        // the week needs is the next step (SPEC "Oberfläche").
        onApplied={(applied) => {
          setPlan(applied.plan);
          setShopping(applied.shopping);
          setArea("shopping");
        }}
        units={units}
        onUnits={setUnits}
        ingredients={ingredients}
        // A one-off dish stays in the plan area; its line items may have
        // brought new ingredients, which the autocomplete should know next time.
        onPlanChanged={(changed) => {
          setPlan(changed.plan);
          setShopping(changed.shopping);
          void api.ingredients().then(setIngredients);
        }}
      />
    ) : area === "shopping" ? (
      <>
        <ShoppingPage
          list={shopping}
          onList={setShopping}
          categories={categories}
          onNeverBuy={() => setManagingNeverBuy(true)}
          onWeekly={() => setManagingWeekly(true)}
          onToast={setToast}
        />
        {/* Sending to Bring is the shopping list's. */}
        {toast && <div className="toast">{toast}</div>}
      </>
    ) : area === "season" ? (
      <SeasonsPage
        seasons={seasons}
        onSeasons={(next) => {
          setSeasons(next);
          void refreshRecipes();
        }}
        ingredients={ingredients}
        onIngredients={(next) => {
          setIngredients(next);
          void refreshRecipes();
        }}
      />
    ) : (
      <>
        <RecipesPage
          recipes={recipes}
          settings={settings}
          fresh={fresh}
          onNew={() => setEditing(null)}
          onOpen={setEditing}
          onUnits={() => setManagingUnits(true)}
        />
        {/* Saving and archiving are the recipe list's sources of a toast. */}
        {toast && <div className="toast">{toast}</div>}
      </>
    );

  // The editor wins: it is reached from the recipe list, which the units view
  // covers, so the two are never open at once.
  const overlay =
    editing !== undefined ? (
      <RecipeEditor
        key={editing?.id ?? "new"}
        recipe={editing}
        units={units}
        ingredients={ingredients}
        settings={settings}
        onUnits={setUnits}
        onCancel={() => setEditing(undefined)}
        save={(input) => (editing ? api.update(editing.id, input) : api.create(input))}
        onSaved={async (saved, created) => {
          setEditing(undefined);
          await refresh();
          setFresh(saved.id);
          setToast(created ? `„${saved.name}“ angelegt` : `„${saved.name}“ gespeichert`);
        }}
        onArchive={async (r) => {
          await api.archive(r.id, !r.archived);
          setEditing(undefined);
          await refresh();
          setToast(r.archived ? "Aus dem Archiv geholt" : "Rezept archiviert");
        }}
      />
    ) : managingUnits ? (
      <UnitsPage
        units={units}
        onUnits={setUnits}
        // A rename shows up in the recipe rows, so the list is read again.
        onClose={async () => {
          setManagingUnits(false);
          await refresh();
        }}
      />
    ) : managingNeverBuy ? (
      <NeverBuyPage
        ingredients={ingredients}
        onIngredients={setIngredients}
        // An ingredient bought again brings its lines back, so the list
        // underneath is read again.
        onClose={async () => {
          setManagingNeverBuy(false);
          const fresh = await api.shopping();
          if (fresh) setShopping(fresh);
        }}
      />
    ) : managingWeekly ? (
      <WeeklyPage
        units={units}
        ingredients={ingredients}
        onIngredients={setIngredients}
        // Every change reaches the list that stands, so it is read again.
        onClose={async () => {
          setManagingWeekly(false);
          const fresh = await api.shopping();
          if (fresh) setShopping(fresh);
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
    >
      {page}
    </AppShell>
  );
}
