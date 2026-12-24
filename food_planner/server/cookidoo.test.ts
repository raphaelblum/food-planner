// Tests against saved page shapes, so a Cookidoo layout change shows up here
// and not only when a paste in the editor comes back empty.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { isCookidooUrl, minutes, parseCookidoo, splitAmount } from "./cookidoo.ts";

/** A page as Cookidoo serves it, cut down to what the parser reads. */
function page(options: { jsonLd?: unknown; ingredients?: string[] }): string {
  const blocks = (options.ingredients ?? []).join("\n");
  return `<!doctype html><html><head>
    <title>Pasta Verde - Cookidoo® – das offizielle Thermomix®-Rezept-Portal</title>
    ${options.jsonLd ? `<script type="application/ld+json">${JSON.stringify(options.jsonLd)}</script>` : ""}
    </head><body><recipe-content><ul class="ul--clean">${blocks}</ul></recipe-content></body></html>`;
}

function ingredient(name: string, amount: string, description?: string): string {
  return `<li><recipe-ingredient><div class="recipe-ingredient__wrapper">
    <div class="recipe-ingredient__content">
      <span class="recipe-ingredient__name">
        ${name}
      </span>
      ${description ? `<span class="recipe-ingredient__description">${description}</span>` : ""}
    </div>
    <span class="recipe-ingredient__amount">
      ${amount}
    </span>
  </div></recipe-ingredient></li>`;
}

const RECIPE_JSON_LD = {
  "@context": "http://schema.org/",
  "@type": "Recipe",
  name: "Pasta Verde - Orecchiette mit cremiger Erbsen-Sauce",
  totalTime: "PT30M",
  cookTime: "PT30M",
  prepTime: "PT15M",
  recipeYield: "4 Portionen",
  recipeIngredient: ["450 g Erbsen, TK", "&frac12; TL Salz", "1 Zwiebel"],
};

test("liest Name, Portionen und Zeiten aus dem JSON-LD", () => {
  const recipe = parseCookidoo(
    page({ jsonLd: RECIPE_JSON_LD, ingredients: [ingredient("Erbsen, TK", "450 g", "aufgetaut")] }),
  );

  assert.equal(recipe.name, "Pasta Verde - Orecchiette mit cremiger Erbsen-Sauce");
  assert.equal(recipe.servings, 4);
  assert.equal(recipe.activeMin, 15);
  assert.equal(recipe.totalMin, 30);
});

test("nimmt die Zutaten aus der Auszeichnung, ohne die Zubereitungs-Notiz", () => {
  const recipe = parseCookidoo(
    page({
      jsonLd: RECIPE_JSON_LD,
      ingredients: [
        ingredient("Petersilie", "5 Stängel", "abgezupft"),
        ingredient("Parmesan", "100 g", "in Stücken"),
        ingredient("Zwiebel", "1", "halbiert"),
        ingredient("Salz", "&frac12; TL"),
        ingredient("Gewürzpaste für Gemüsebrühe", "1 geh. TL"),
        ingredient("Muskat", "3 Prisen"),
      ],
    }),
  );

  assert.deepEqual(recipe.ingredients, [
    { name: "Petersilie", amount: 5, unit: "Stängel" },
    { name: "Parmesan", amount: 100, unit: "g" },
    // No unit on the page — the import fills in "Stück".
    { name: "Zwiebel", amount: 1, unit: null },
    { name: "Salz", amount: 0.5, unit: "TL" },
    { name: "Gewürzpaste für Gemüsebrühe", amount: 1, unit: "TL" },
    { name: "Muskat", amount: 3, unit: "Prise" },
  ]);
});

test("fällt auf die JSON-LD-Zeilen zurück, wenn die Auszeichnung fehlt", () => {
  const recipe = parseCookidoo(page({ jsonLd: RECIPE_JSON_LD }));

  assert.deepEqual(recipe.ingredients, [
    { name: "Erbsen, TK", amount: 450, unit: "g" },
    { name: "Salz", amount: 0.5, unit: "TL" },
    { name: "Zwiebel", amount: 1, unit: null },
  ]);
});

test("nimmt den Seitentitel, wenn kein JSON-LD da ist", () => {
  const recipe = parseCookidoo(page({ ingredients: [ingredient("Erbsen", "450 g")] }));

  assert.equal(recipe.name, "Pasta Verde");
  assert.equal(recipe.servings, null);
  assert.equal(recipe.totalMin, null);
});

test("verweigert eine Seite ohne Zutaten", () => {
  const empty = { ...RECIPE_JSON_LD, recipeIngredient: [] };
  assert.throws(() => parseCookidoo(page({ jsonLd: empty, ingredients: [] })), /HTTP 422/);
});

test("deckelt die Arbeitszeit auf die Gesamtzeit", () => {
  const recipe = parseCookidoo(
    page({
      jsonLd: { ...RECIPE_JSON_LD, prepTime: "PT50M", totalTime: "PT30M" },
      ingredients: [ingredient("Erbsen", "450 g")],
    }),
  );

  assert.equal(recipe.activeMin, 30);
});

test("splitAmount trennt Menge und Einheit", () => {
  assert.deepEqual(splitAmount("100 g"), { amount: 100, unit: "g" });
  assert.deepEqual(splitAmount("½ TL"), { amount: 0.5, unit: "TL" });
  assert.deepEqual(splitAmount("1 ½ EL"), { amount: 1.5, unit: "EL" });
  assert.deepEqual(splitAmount("0,5 l"), { amount: 0.5, unit: "l" });
  assert.deepEqual(splitAmount("1 - 2 EL"), { amount: 1, unit: "EL" });
  assert.deepEqual(splitAmount("ca. 200 g"), { amount: 200, unit: "g" });
  assert.deepEqual(splitAmount("2"), { amount: 2, unit: null });
  assert.deepEqual(splitAmount(""), { amount: null, unit: null });
  assert.deepEqual(splitAmount("nach Geschmack"), { amount: null, unit: null });
  assert.deepEqual(splitAmount("2 Dosen"), { amount: 2, unit: "Dose" });
});

test("minutes liest ISO-Dauern", () => {
  assert.equal(minutes("PT30M"), 30);
  assert.equal(minutes("PT1H30M"), 90);
  assert.equal(minutes("PT2H"), 120);
  assert.equal(minutes("PT0M"), null);
  assert.equal(minutes(null), null);
});

test("isCookidooUrl lässt nur Cookidoo-Seiten durch", () => {
  assert.equal(isCookidooUrl("https://cookidoo.at/recipes/recipe/de-AT/r753705"), true);
  assert.equal(isCookidooUrl("https://www.cookidoo.co.uk/recipes/recipe/en/r59988"), true);
  assert.equal(isCookidooUrl("https://cookidoo.international/recipes/recipe/de/r123"), true);
  assert.equal(isCookidooUrl(" https://cookidoo.de/foo "), true);
  assert.equal(isCookidooUrl("https://cookidoo.at.example.com/recipes"), false);
  assert.equal(isCookidooUrl("https://notcookidoo.at/recipes"), false);
  assert.equal(isCookidooUrl("https://www.chefkoch.de/rezepte/123"), false);
  assert.equal(isCookidooUrl("file:///etc/passwd"), false);
  assert.equal(isCookidooUrl("kein Link"), false);
});

test("reads the point of a German page as a thousands separator", () => {
  assert.deepEqual(splitAmount("1.000 g"), { amount: 1000, unit: "g" });
  assert.deepEqual(splitAmount("1.5 kg"), { amount: 1.5, unit: "kg" });
  assert.deepEqual(splitAmount("0.125 l"), { amount: 0.125, unit: "l" });
});
