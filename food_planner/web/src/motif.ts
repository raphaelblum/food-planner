// Which ingredient a dish wears as its colour and picture. Read off the names
// and stored nowhere: a recipe imported from Cookidoo gets its motif without
// anyone choosing one, and a renamed recipe gets the new one by itself.

export const MOTIFS = [
  "apple", "apricot", "asparagus", "avocado", "banana", "beet", "bread", "broccoli", "cabbage",
  "carrot", "cheese", "cherry", "chicken", "corn", "egg", "eggplant", "fish", "leaf", "lentil",
  "meat", "mushroom", "onion", "pasta", "pepper", "pizza", "plate", "plum", "porridge", "potato",
  "pumpkin", "rice", "sausage", "shrimp", "soup", "strawberry", "tomato", "zucchini",
] as const;

export type Motif = (typeof MOTIFS)[number];

/**
 * What gives a dish its face. Within a name the word that comes first wins
 * („Linsen mit Speck" is about the lentils); on a tie the order here does. The
 * lookbehinds keep apart what German glues together: Erdäpfel are no apples,
 * Leberkäse is no cheese, and Palatschinken hold no ham.
 */
const FACES: [Motif, RegExp][] = [
  ["pumpkin", /kürbis(?!kern)/],
  ["mushroom", /schwammerl|champignon|pilz|seitling|shiitake/],
  ["fish", /lachs|fisch(?!sauce|fond)|forelle|kabeljau|zander|saibling|scholle|dorsch|karpfen|barsch|makrele|hering/],
  ["shrimp", /garnele|shrimp|scampi|calamari|muscheln/],
  ["beet", /rote[-\s]?(rübe|bete)|rote[rn]?[-\s]rübe|rohnen|(?<![a-zäöüß])randen/],
  ["leaf", /spinat|mangold|bärlauch|pesto|basilikum|rucola|(?<!erdäpfel|kartoffel|nudel|reis|eier|wurst|mit |mit grünem )salat(?!gurke)/],
  ["broccoli", /brok+oli|karfiol|blumenkohl|romanesco/],
  ["cabbage", /kraut(?!suppe$)|kohl|wirsing/],
  ["lentil", /linse|bohne(?!nkraut)|fisole|erbse|falafel|hummus|dal\b|dhal/],
  ["sausage", /wurst|würst|leberkäse|frankfurter|krainer|debreziner|hot[-\s]?dog/],
  ["chicken", /h(?:uhn|ühner|ühnchen|ähnchen|endl)(?!.*(?:suppe|brühe|fond))|chicken|pute|truthahn/],
  ["meat", /rind(?!(?:er|s)?(?:suppe|brühe|fond))|schwein|schnitzel|faschiert|(?<!frucht)fleisch(?!tomate|brühe)|(?<!erdäpfel|kartoffel)gulasch|geschnetzelt|frikadelle|köttbullar|klopse|hackb|cordon bleu|beef|pork|steak|speck|(?<!palat)schinken|lamm|(?<!ge)braten|tafelspitz/],
  ["asparagus", /spargel/],
  ["eggplant", /melanzan|aubergine|moussaka|ratatouille/],
  ["zucchini", /zucchini|gurke/],
  ["pepper", /paprika(?!pulver|,? (?:edelsüß|rosenscharf|geräuchert))|chili(?!pulver|flocken|schote|öl|sauce)|pfefferoni|letscho/],
  ["carrot", /karotte|möhre|rübli/],
  ["tomato", /paradeis(?!ermark)|tomate(?!nmark)/],
  ["avocado", /avocado|guacamole/],
  ["corn", /(?:(?<![a-zäöüß])|zucker|baby)mais(?!stärke|mehl)|polenta/],
  ["strawberry", /erdbeer/],
  ["cherry", /kirsch(?!tomate|paradeis)|weichsel/],
  ["apricot", /marille|aprikose|pfirsich/],
  ["plum", /zwetsch|pflaume/],
  ["banana", /banane/],
  ["porridge", /porridge|haferflocken|müsli|granola|chia|pudding|overnight|grieß(?!nockerl)/],
  ["pizza", /pizza|flammkuchen/],
];

/** Nearly every dish has one of these, so they only speak when nothing above does. */
const STAPLES: [Motif, RegExp][] = [
  ["cheese", /(?<!leber)käse|kas(?:nock|spatz|nudel|press)|raclette|parmesan|mozzarella|feta|halloumi|topfen/],
  ["egg", /(?<![a-zäöüß])ei(?:ern?|\(er\))?(?:speis|gericht|aufstrich|nockerl|kuchen|salat|[-\s,]|$)|rührei|spiegelei|omelett|shakshuka|pfannkuchen|palatschinken|schmarrn/],
  ["soup", /suppe(?!n(?:würfel|grün|gewürz|pulver))|eintopf|minestrone|(?:rinder|rinds|hühner|gemüse)brühe mit/],
  ["pasta", /nudel|pasta|spaghett|penne|fleckerl|tagliatelle|gnocchi|spätzle|lasagne|carbonara|bolognese|makkaroni|mac and cheese|cannelloni|rigatoni|farfalle|fusilli|ravioli|tortellini|linguine|ramen/],
  ["rice", /(?<!p)reis(?!essig|mehl)|risotto|sushi|paella/],
  ["potato", /erd[aä]pfel|kartoffel(?!stärke|mehl)|pommes|rösti(?!ch)|reibekuchen/],
  ["apple", /(?<!erd)(?<!granat)[aä]pfel(?!essig)/],
  ["bread", /br[oö]t|baguette|toast|semmel(?!brösel)|knödel(?!suppe)|burger|wrap|sandwich|breze/],
  ["onion", /zwiebel|lauch(?<!knoblauch)(?<!schnittlauch)/],
];

function first(text: string, words: [Motif, RegExp][]): Motif | null {
  let best: { motif: Motif; at: number } | null = null;
  for (const [motif, pattern] of words) {
    const at = text.search(pattern);
    if (at !== -1 && (best === null || at < best.at)) best = { motif, at };
  }
  return best?.motif ?? null;
}

/**
 * The dish's own name before its ingredients, and what stands out before what
 * is in everything. A dish that names nothing known gets the plain plate.
 */
export function motifOf(name: string, ingredients: readonly { name: string }[] = []): Motif {
  const title = name.toLowerCase();
  const named = first(title, FACES) ?? first(title, STAPLES);
  if (named) return named;

  const items = ingredients.map((ingredient) => ingredient.name.toLowerCase());
  for (const words of [FACES, STAPLES]) {
    for (const item of items) {
      const found = first(item, words);
      if (found) return found;
    }
  }
  return "plate";
}
