// The editor from the WF-006 verdict: its own page over the list, cancel/save
// in the header, ingredients as structured rows, validation on save as a
// collected banner plus red on the field. The link sits at the very top because
// a Cookidoo link fills in half of the page by itself.
import { useEffect, useRef, useState } from "react";
import {
  ValidationError,
  activeCategory,
  api,
  CATEGORY_LABELS,
  isCookidooLink,
  message,
  totalCategory,
  type FieldError,
  type ImportedRecipe,
  type Ingredient,
  type Recipe,
  type RecipeInput,
  type Settings,
  type Unit,
} from "./api.ts";
import { Icon } from "./icons.tsx";
import { IngredientRows, importedRows, type Row } from "./IngredientRows.tsx";
import { Swatch } from "./Motif.tsx";
import { motifOf } from "./motif.ts";
import { amountInput, parseAmount } from "./numbers.ts";
import { Banner, LeaveQuestion, Subpage } from "./Subpage.tsx";

/** What a new recipe may start from: a one-off dish that is worth keeping. */
export interface Prefill {
  name: string;
  link: string | null;
  rows: Row[];
}

function toRows(recipe: Recipe | null): Row[] {
  if (!recipe) return [];
  return recipe.ingredients.map((ingredient) => ({
    name: ingredient.name,
    amount: amountInput(ingredient.amount),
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
  prefill?: Prefill | null;
  units: Unit[];
  ingredients: Ingredient[];
  settings: Settings;
  onCancel: () => void;
  onSaved: (r: Recipe, created: boolean) => void;
  onArchive: (r: Recipe) => void;
  onDelete: (r: Recipe) => void;
  save: (input: RecipeInput) => Promise<Recipe>;
  /** An import can add units, and then the dropdowns need to know. */
  onUnits: (units: Unit[]) => void;
}) {
  const { recipe, prefill, units, ingredients, settings, onCancel, onSaved, save, onUnits } = props;
  const isNew = recipe === null;
  const defaultUnit = units[0]?.id ?? 1;

  const [name, setName] = useState(recipe?.name ?? prefill?.name ?? "");
  const [type, setType] = useState(recipe?.type ?? "main");
  const [servings, setServings] = useState(recipe?.servings ?? 4);
  const [activeMin, setActiveMin] = useState(recipe ? String(recipe.activeMin) : "");
  const [totalMin, setTotalMin] = useState(recipe ? String(recipe.totalMin) : "");
  const [rows, setRows] = useState<Row[]>(() => prefill?.rows ?? toRows(recipe));
  const [more, setMore] = useState(Boolean(recipe?.notes));
  const [link, setLink] = useState(recipe?.link ?? prefill?.link ?? "");
  const [notes, setNotes] = useState(recipe?.notes ?? "");
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);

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

  const filled = rows.filter((row) => row.name.trim() || row.amount.trim());

  // Leaving with something typed asks first: the back button of a phone is hit
  // by accident, and a recipe is five minutes of typing. An empty row is no
  // typing, and neither is the notes field being open.
  const typed = JSON.stringify([
    name, type, servings, activeMin, totalMin, filled, link, notes,
  ]);
  const untouched = useRef(typed);
  /** What happens once the question is answered with „Verwerfen". */
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const leaveBy = (go: () => void) => {
    if (busy) return;
    if (typed === untouched.current) go();
    else setLeaving(() => go);
  };

  /** A field that is being corrected stops being wrong until the next save. */
  const corrected = (field: string) =>
    setErrors((errors) => errors.filter((error) => error.field !== field));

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
      // Another link stands there by now, and its own import is on the way.
      if (fetched.current !== url) return;
      setCookidoo({ status: "done", found: result.recipe });
      apply(result.recipe);
    } catch (err) {
      if (fetched.current !== url) return;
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
      // The empty row Enter left at the end is no half-typed one.
      ingredients: filled.map((r) => ({
        name: r.name.trim(),
        amount: parseAmount(r.amount) || 0,
        unitId: r.unitId,
      })),
    };
    try {
      const saved = await save(input);
      onSaved(saved, isNew);
    } catch (err) {
      if (err instanceof ValidationError) setErrors(err.errors);
      else {
        setErrors([]);
        setFailed(message(err));
      }
      // The banner stands at the top, the save button is there at any depth.
      body.current?.scrollTo({ top: 0 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Subpage
      title={isNew ? "Neues Rezept" : "Rezept bearbeiten"}
      back="Abbrechen"
      onBack={() => leaveBy(onCancel)}
      busy={busy}
      body={body}
      action={
        <button className="bar-save" onClick={submit} disabled={busy}>
          {busy ? "…" : "Speichern"}
        </button>
      }
      over={
        leaving && <LeaveQuestion onStay={() => setLeaving(null)} onLeave={leaving} />
      }
    >
        {errors.length > 0 && (
          <Banner>
            <b>Noch nicht speicherbar:</b>
            <ul>
              {errors.map((e, i) => (
                <li key={i}>{e.message}</li>
              ))}
            </ul>
          </Banner>
        )}
        {failed && <Banner>Speichern fehlgeschlagen: {failed}</Banner>}

        <div className="field">
          <span>Link zum Rezept</span>
          <div className="link-row">
            <input
              value={link}
              placeholder="https://cookidoo.at/recipes/recipe/de-AT/…"
              inputMode="url"
              aria-label="Link zum Rezept"
              autoFocus={isNew}
              onChange={(e) => {
                setLink(e.target.value);
                // The import that is still running was for another link.
                if (cookidoo.status === "loading") {
                  fetched.current = "";
                  setCookidoo({ status: "idle" });
                }
              }}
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
            <Banner>Import fehlgeschlagen: {cookidoo.message}</Banner>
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
          {/* The motif follows the typing: it is guessed, and seeing it change
              is all the explanation it needs. */}
          <span className="name-row">
            <Swatch motif={motifOf(name, rows)} />
            <input
              className={errorFor("name") ? "bad" : ""}
              value={name}
              placeholder="z. B. Ofen-Gnocchi"
              onChange={(e) => {
                setName(e.target.value);
                corrected("name");
              }}
            />
          </span>
          {errorFor("name") && <em>{errorFor("name")!.message}</em>}
        </label>

        <div className="field">
          <span>Typ</span>
          <div className="seg">
            <button
              className={type === "main" ? "on" : ""}
              aria-pressed={type === "main"}
              onClick={() => setType("main")}
            >
              Hauptgericht
            </button>
            <button
              className={type === "breakfast" ? "on" : ""}
              aria-pressed={type === "breakfast"}
              onClick={() => setType("breakfast")}
            >
              Frühstück
            </button>
          </div>
        </div>

        <div className="field">
          <span>Portionen</span>
          <div className="stepper">
            <button
              onClick={() => setPortions(servings - 1)}
              disabled={servings <= 1}
              aria-label="Eine Portion weniger"
            >
              <Icon name="minus" />
            </button>
            <b>{servings}</b>
            <button onClick={() => setPortions(servings + 1)} aria-label="Eine Portion mehr">
              <Icon name="plus" />
            </button>
          </div>
        </div>

        <div className="times">
          <label className="field">
            <span>Arbeitszeit</span>
            <div className="min">
              <input
                type="number"
                min={1}
                inputMode="numeric"
                className={errorFor("activeMin") ? "bad" : ""}
                value={activeMin}
                onChange={(e) => {
                  setActiveMin(e.target.value);
                  corrected("activeMin");
                }}
              />
              <i>min</i>
            </div>
            {errorFor("activeMin") && <em>{errorFor("activeMin")!.message}</em>}
            {Number(activeMin) > 0 && (
              <span className={"cat " + activeCategory(Number(activeMin), settings)}>
                {CATEGORY_LABELS[activeCategory(Number(activeMin), settings)]}
              </span>
            )}
          </label>
          <label className="field">
            <span>Gesamtzeit</span>
            <div className="min">
              <input
                type="number"
                min={1}
                inputMode="numeric"
                className={errorFor("totalMin") ? "bad" : ""}
                value={totalMin}
                onChange={(e) => {
                  setTotalMin(e.target.value);
                  corrected("totalMin");
                }}
              />
              <i>min</i>
            </div>
            {errorFor("totalMin") && <em>{errorFor("totalMin")!.message}</em>}
            {Number(totalMin) > 0 && (
              <span className={"cat " + totalCategory(Number(totalMin), settings)}>
                {CATEGORY_LABELS[totalCategory(Number(totalMin), settings)]}
              </span>
            )}
          </label>
        </div>
        <div className="hint">
          Arbeitszeit ist Schnippeln und am Herd stehen, Gesamtzeit inklusive Ofen.
        </div>

        <div className="field">
          <span>
            Zutaten für {servings} {servings === 1 ? "Portion" : "Portionen"}
          </span>
          {errorFor("ingredients") && <em>{errorFor("ingredients")!.message}</em>}
          <IngredientRows
            rows={rows}
            onRows={(next) => {
              setRows(next);
              corrected("ingredients");
            }}
            empty={() => ({ name: "", amount: "", unitId: defaultUnit })}
            units={units}
            ingredients={ingredients}
          />
        </div>

        {!more ? (
          <button className="more" onClick={() => setMore(true)}>
            <Icon name="plus" size={18} /> Notizen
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
          <div className="editor-rare">
            <button className="sheet-item" onClick={() => leaveBy(() => props.onArchive(recipe))} disabled={busy}>
              <Icon name="archive" /> {recipe.archived ? "Aus dem Archiv holen" : "Archivieren"}
            </button>
            {/* A recipe that stood in a plan is part of its history and can
                only be archived (SPEC "Archivieren statt Löschen"). */}
            {recipe.weeksSinceCooked === null && (
              <button
                className="sheet-item danger"
                onClick={() => leaveBy(() => props.onDelete(recipe))}
                disabled={busy}
              >
                <Icon name="trash" /> Löschen
              </button>
            )}
          </div>
        )}
    </Subpage>
  );
}
