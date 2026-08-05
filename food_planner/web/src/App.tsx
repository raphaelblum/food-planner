import { useEffect, useState } from "react";
import { AppShell, type Area } from "./AppShell.tsx";
import { RecipeEditor } from "./RecipeEditor.tsx";
import {
  activeCategory,
  api,
  totalCategory,
  type Ingredient,
  type Recipe,
  type Settings,
  type Unit,
} from "./api.ts";

type Filter = "all" | "main" | "breakfast" | "archive";

const FILTERS: [Filter, string][] = [
  ["all", "Alle"],
  ["main", "Hauptgerichte"],
  ["breakfast", "Frühstück"],
  ["archive", "Archiv"],
];

export function App() {
  const [area, setArea] = useState<Area>("recipes");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // undefined = closed, null = new recipe, Recipe = editing
  const [editing, setEditing] = useState<Recipe | null | undefined>(undefined);
  const [toast, setToast] = useState<string | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([api.recipes(), api.units(), api.ingredients(), api.settings()])
      .then(([r, u, i, s]) => {
        setRecipes(r);
        setUnits(u);
        setIngredients(i);
        setSettings(s);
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

  const visible = recipes
    .filter((r) => (filter === "archive" ? r.archived : !r.archived))
    .filter((r) =>
      filter === "main" || filter === "breakfast" ? r.type === filter : true,
    )
    .filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase()));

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

  return (
    <AppShell
      area={area}
      onArea={setArea}
      overlay={
        editing !== undefined && (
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
        )
      }
    >
      <div className="page">
        <div className="page-head">
          <h1>Rezepte</h1>
          <button className="primary" onClick={() => setEditing(null)}>
            ＋ Neu
          </button>
        </div>

        <input
          className="search"
          placeholder="Rezept suchen"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <div className="chips">
          {FILTERS.map(([key, label]) => (
            <button key={key} className={filter === key ? "on" : ""} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>

        <div className="count">
          {visible.length} {visible.length === 1 ? "Rezept" : "Rezepte"}
        </div>

        {visible.map((r) => (
          <button
            key={r.id}
            className={"recipe-row" + (fresh === r.id ? " fresh" : "")}
            onClick={() => setEditing(r)}
          >
            <div className="recipe-main">
              <b>
                {r.type === "breakfast" ? "🌅 " : ""}
                {r.name}
              </b>
              <div className="badges">
                <span className={"badge " + activeCategory(r.activeMin, settings)}>
                  ⚒ {r.activeMin}
                </span>
                <span className={"badge " + totalCategory(r.totalMin, settings)}>
                  ⏱ {r.totalMin}
                </span>
                <span className="badge">{r.servings} Port.</span>
                <span className="badge">
                  {r.ingredients.length} {r.ingredients.length === 1 ? "Zutat" : "Zutaten"}
                </span>
              </div>
            </div>
            <span className="chevron">›</span>
          </button>
        ))}

        {visible.length === 0 && (
          <div className="empty">
            {recipes.length === 0
              ? "Noch keine Rezepte. Leg mit „＋ Neu“ das erste an."
              : "Nichts gefunden."}
          </div>
        )}
      </div>

      {toast && <div className="toast">{toast}</div>}
    </AppShell>
  );
}
