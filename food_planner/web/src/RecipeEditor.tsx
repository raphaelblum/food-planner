// The editor from the WF-006 verdict: its own page over the list, cancel/save
// in the header, ingredients as structured rows, validation on save as a
// collected banner plus red on the field. The link sits at the very top because
// a Cookidoo link fills in half of the page by itself.
import { useEffect, useRef, useState } from "react";
import {
  ValidationError,
  activeCategory,
  api,
  isCookidooLink,
  totalCategory,
  type FieldError,
  type ImportedRecipe,
  type Ingredient,
  type Recipe,
  type RecipeInput,
  type Settings,
  type Unit,
} from "./api.ts";

/** One ingredient line while it is typed; the amount stays a string until saved. */
export interface Row {
  name: string;
  amount: string;
  unitId: number;
}

function toRows(recipe: Recipe | null): Row[] {
  if (!recipe) return [];
  return recipe.ingredients.map((ingredient) => ({
    name: ingredient.name,
    amount: String(ingredient.amount),
    unitId: ingredient.unitId,
  }));
}

/** The rows a Cookidoo import brings; a missing amount stays empty to be typed. */
export function importedRows(found: ImportedRecipe): Row[] {
  return found.ingredients.map((ingredient) => ({
    name: ingredient.name,
    amount: ingredient.amount === null ? "" : String(ingredient.amount),
    unitId: ingredient.unitId,
  }));
}

/** What the import brought, as one line for the success message. */
function importSummary(found: ImportedRecipe): string {
  const parts = [`${found.ingredients.length} Zutaten`];
  if (found.servings) parts.push(`${found.servings} Portionen`);
  if (found.totalMin) parts.push(`${found.activeMin ?? "?"}/${found.totalMin} min`);
  return parts.join(" · ");
}

type ImportState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; found: ImportedRecipe }
  | { status: "failed"; message: string };

/** Idle time after the last keystroke before the link is fetched. */
const IMPORT_DELAY = 700;

export function RecipeEditor(props: {
  /** null = new recipe */
  recipe: Recipe | null;
  units: Unit[];
  ingredients: Ingredient[];
  settings: Settings;
  onCancel: () => void;
  onSaved: (r: Recipe, created: boolean) => void;
  onArchive: (r: Recipe) => void;
  save: (input: RecipeInput) => Promise<Recipe>;
  /** An import can add units, and then the dropdowns need to know. */
  onUnits: (units: Unit[]) => void;
}) {
  const { recipe, units, ingredients, settings, onCancel, onSaved, onArchive, save, onUnits } =
    props;
  const isNew = recipe === null;
  const defaultUnit = units[0]?.id ?? 1;

  const [name, setName] = useState(recipe?.name ?? "");
  const [type, setType] = useState(recipe?.type ?? "main");
  const [servings, setServings] = useState(recipe?.servings ?? 4);
  const [activeMin, setActiveMin] = useState(recipe ? String(recipe.activeMin) : "");
  const [totalMin, setTotalMin] = useState(recipe ? String(recipe.totalMin) : "");
  const [rows, setRows] = useState<Row[]>(toRows(recipe));
  const [more, setMore] = useState(Boolean(recipe?.notes));
  const [link, setLink] = useState(recipe?.link ?? "");
  const [notes, setNotes] = useState(recipe?.notes ?? "");
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const [cookidoo, setCookidoo] = useState<ImportState>({ status: "idle" });
  /** Ingredients the import brought but didn't dare overwrite with. */
  const [pending, setPending] = useState(false);
  // Fetching only makes sense once per link. Starts on the saved link so
  // opening an existing recipe doesn't fetch it all over again.
  const fetched = useRef(recipe?.link ?? "");
  const servingsSet = useRef(false);
  // The import runs after a delay, by which time the closure over rows would be
  // stale — this always holds the current ones.
  const rowsNow = useRef(rows);
  useEffect(() => {
    rowsNow.current = rows;
  }, [rows]);

  const errorFor = (field: string) => errors.find((e) => e.field === field);

  /** Hand-picked servings survive a later import. */
  const setPortions = (count: number): void => {
    servingsSet.current = true;
    setServings(count);
  };

  /**
   * Fills what is still empty and leaves everything typed alone. Ingredients
   * are the exception: overwriting a list that already has rows takes a click,
   * which the success message offers.
   */
  const apply = (fresh: ImportedRecipe): void => {
    setName((current) => current.trim() || fresh.name);
    setActiveMin((current) => current || (fresh.activeMin ? String(fresh.activeMin) : ""));
    setTotalMin((current) => current || (fresh.totalMin ? String(fresh.totalMin) : ""));
    if (!servingsSet.current && fresh.servings) setServings(fresh.servings);

    const filled = rowsNow.current.length > 0;
    if (!filled) setRows(importedRows(fresh));
    setPending(filled && fresh.ingredients.length > 0);
  };

  const runImport = async (url: string): Promise<void> => {
    fetched.current = url;
    setCookidoo({ status: "loading" });
    try {
      const result = await api.importCookidoo(url);
      onUnits(result.units);
      setCookidoo({ status: "done", found: result.recipe });
      apply(result.recipe);
    } catch (err) {
      setCookidoo({ status: "failed", message: err instanceof Error ? err.message : String(err) });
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
    setBusy(true);
    setFailed(null);
    const input: RecipeInput = {
      name: name.trim(),
      type,
      servings,
      activeMin: Number(activeMin) || 0,
      totalMin: Number(totalMin) || 0,
      link: link.trim() || null,
      notes: notes.trim() || null,
      ingredients: rows.map((r) => ({
        name: r.name.trim(),
        amount: Number(r.amount) || 0,
        unitId: r.unitId,
      })),
    };
    try {
      const saved = await save(input);
      onSaved(saved, isNew);
    } catch (err) {
      if (err instanceof ValidationError) setErrors(err.errors);
      else setFailed(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="editor">
      <div className="editor-bar">
        <button className="bar-link" onClick={onCancel} disabled={busy}>
          Abbrechen
        </button>
        <b>{isNew ? "Neues Rezept" : "Rezept bearbeiten"}</b>
        <button className="bar-save" onClick={submit} disabled={busy}>
          {busy ? "…" : "Speichern"}
        </button>
      </div>

      <div className="editor-body">
        {errors.length > 0 && (
          <div className="banner">
            <b>Noch nicht speicherbar:</b>
            <ul>
              {errors.map((e, i) => (
                <li key={i}>{e.message}</li>
              ))}
            </ul>
          </div>
        )}
        {failed && <div className="banner">Speichern fehlgeschlagen: {failed}</div>}

        <div className="field">
          <span>Link zum Rezept</span>
          <div className="link-row">
            <input
              value={link}
              placeholder="https://cookidoo.at/recipes/recipe/de-AT/…"
              inputMode="url"
              autoFocus={isNew}
              onChange={(e) => setLink(e.target.value)}
            />
            <button
              className="fetch"
              disabled={!isCookidooLink(link) || cookidoo.status === "loading"}
              onClick={() => void runImport(link.trim())}
            >
              {cookidoo.status === "loading"
                ? "…"
                : cookidoo.status === "done"
                  ? "Neu holen"
                  : "Holen"}
            </button>
          </div>
          <div className="hint">
            Cookidoo-Link einfügen — Zutaten, Zeiten und Portionen füllen sich selbst.
          </div>
          {cookidoo.status === "loading" && <div className="note">Zutaten werden geholt …</div>}
          {cookidoo.status === "failed" && (
            <div className="banner">Import fehlgeschlagen: {cookidoo.message}</div>
          )}
          {cookidoo.status === "done" && (
            <div className="note">
              <span>
                Aus Cookidoo: {importSummary(cookidoo.found)}
                {pending ? " gefunden." : " übernommen."}
              </span>
              {pending && (
                <button
                  onClick={() => {
                    setRows(importedRows(cookidoo.found));
                    setPending(false);
                  }}
                >
                  Zutaten ersetzen
                </button>
              )}
            </div>
          )}
        </div>

        <label className="field">
          <span>Name</span>
          <input
            className={errorFor("name") ? "bad" : ""}
            value={name}
            placeholder="z. B. Ofen-Gnocchi"
            onChange={(e) => setName(e.target.value)}
          />
          {errorFor("name") && <em>{errorFor("name")!.message}</em>}
        </label>

        <div className="field">
          <span>Typ</span>
          <div className="seg">
            <button
              className={type === "main" ? "on" : ""}
              onClick={() => setType("main")}
            >
              Hauptgericht
            </button>
            <button
              className={type === "breakfast" ? "on" : ""}
              onClick={() => setType("breakfast")}
            >
              Frühstück
            </button>
          </div>
        </div>

        <div className="field">
          <span>Portionen</span>
          <div className="stepper">
            <button onClick={() => setPortions(Math.max(1, servings - 1))}>−</button>
            <b>{servings}</b>
            <button onClick={() => setPortions(servings + 1)}>＋</button>
          </div>
        </div>

        <div className="times">
          <label className="field">
            <span>Arbeitszeit</span>
            <div className="min">
              <input
                type="number"
                inputMode="numeric"
                className={errorFor("activeMin") ? "bad" : ""}
                value={activeMin}
                onChange={(e) => setActiveMin(e.target.value)}
              />
              <i>min</i>
            </div>
            {Number(activeMin) > 0 && (
              <span className={"cat " + activeCategory(Number(activeMin), settings)}>
                {activeCategory(Number(activeMin), settings)}
              </span>
            )}
          </label>
          <label className="field">
            <span>Gesamtzeit</span>
            <div className="min">
              <input
                type="number"
                inputMode="numeric"
                className={errorFor("totalMin") ? "bad" : ""}
                value={totalMin}
                onChange={(e) => setTotalMin(e.target.value)}
              />
              <i>min</i>
            </div>
            {Number(totalMin) > 0 && (
              <span className={"cat " + totalCategory(Number(totalMin), settings)}>
                {totalCategory(Number(totalMin), settings)}
              </span>
            )}
          </label>
        </div>
        <div className="hint">
          Arbeitszeit ist Schnippeln und am Herd stehen, Gesamtzeit inklusive Ofen.
        </div>

        <div className="field">
          <span>Zutaten für {servings} Portionen</span>
          {errorFor("ingredients") && <em>{errorFor("ingredients")!.message}</em>}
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
          <button
            className="add"
            onClick={() => setRows([...rows, { name: "", amount: "", unitId: defaultUnit }])}
          >
            ＋ Zutat hinzufügen
          </button>
        </div>

        {!more ? (
          <button className="more" onClick={() => setMore(true)}>
            ＋ Notizen
          </button>
        ) : (
          <label className="field">
            <span>Notizen (optional)</span>
            <textarea
              rows={3}
              value={notes}
              placeholder="z. B. weniger Salz"
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
        )}

        {recipe && (
          <button className="archive" onClick={() => onArchive(recipe)} disabled={busy}>
            {recipe.archived ? "Aus dem Archiv holen" : "Archivieren"}
          </button>
        )}
      </div>
    </div>
  );
}

export function IngredientRow(props: {
  row: Row;
  units: Unit[];
  ingredients: Ingredient[];
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
}) {
  const { row, units, ingredients, onChange, onRemove } = props;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const query = row.name.trim().toLowerCase();
  const matches = ingredients
    .filter((i) => (query ? i.name.toLowerCase().includes(query) : true))
    .sort((a, b) => {
      if (!query) return b.usage - a.usage;
      const ap = a.name.toLowerCase().startsWith(query) ? 0 : 1;
      const bp = b.name.toLowerCase().startsWith(query) ? 0 : 1;
      return ap - bp || b.usage - a.usage;
    })
    .slice(0, 6);
  const exact = ingredients.some((i) => i.name.toLowerCase() === query);

  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);

  return (
    <div className="row" ref={box}>
      <input
        className="amount"
        type="number"
        inputMode="decimal"
        placeholder="200"
        value={row.amount}
        onChange={(e) => onChange({ amount: e.target.value })}
      />
      <select
        className="unit"
        value={row.unitId}
        onChange={(e) => onChange({ unitId: Number(e.target.value) })}
      >
        {units.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </select>
      <div className="name-wrap">
        <input
          placeholder="Zutat"
          value={row.name}
          onChange={(e) => {
            onChange({ name: e.target.value });
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
        />
        {query !== "" && !exact && !open && <span className="new-tag">neu</span>}
        {open && (
          <div className="suggest">
            {matches.map((m) => (
              <button
                key={m.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange({ name: m.name });
                  setOpen(false);
                }}
              >
                {m.name}
                <em>{m.usage}×</em>
              </button>
            ))}
            {query !== "" && !exact && (
              <button
                className="create"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setOpen(false);
                }}
              >
                „{row.name.trim()}" neu anlegen
              </button>
            )}
          </div>
        )}
      </div>
      <button className="remove" onClick={onRemove} aria-label="Zeile entfernen">
        ✕
      </button>
    </div>
  );
}
