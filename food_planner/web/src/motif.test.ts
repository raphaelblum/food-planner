// The motif is guessed from German compound words, which is exactly where a
// guess goes wrong: one word sits inside another. These are the traps.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { motifOf, type Motif } from "./motif.ts";

const cases: [string, Motif][] = [
  ["Kürbisrisotto", "pumpkin"],
  ["Krautfleckerl", "cabbage"],
  ["Schwammerlgulasch", "mushroom"],
  ["Eierschwammerlsauce", "mushroom"],
  ["Ofenlachs mit Erdäpfeln", "fish"],
  ["Erdäpfelgulasch", "potato"],
  ["Apfelstrudel", "apple"],
  ["Spaghetti mit Paradeisersugo", "tomato"],
  ["Spaghetti Carbonara", "pasta"],
  ["Linsen mit Semmelknödeln", "lentil"],
  ["Linsen mit Speck", "lentil"],
  ["Leberkäse mit Senf", "sausage"],
  ["Käsekrainer", "sausage"],
  ["Käsespätzle", "cheese"],
  ["Rote-Rüben-Curry", "beet"],
  ["Rote Bete Salat", "beet"],
  ["Karfiolsuppe", "broccoli"],
  ["Blumenkohl-Curry", "broccoli"],
  ["Hühnersuppe", "soup"],
  ["Hühner-Reispfanne", "chicken"],
  ["Eierspeis mit Schnittlauch", "egg"],
  ["Eiernockerl", "egg"],
  ["Milchreis", "rice"],
  ["Chia-Pudding mit Erdbeeren", "porridge"],
  ["Knoblauchbrot", "bread"],
  ["Vollwert-Brötchen/Baguettes", "bread"],
  ["Spinatknödel", "leaf"],
  ["Weißwurst mit Brezen", "sausage"],
  ["Chili con Carne", "pepper"],
  ["Palatschinken mit Marmelade", "egg"],
  ["Topfenpalatschinken", "cheese"],
  ["Gebratener Reis", "rice"],
  ["Schweinsbraten", "meat"],
  ["Spaghetti mit Kirschtomaten", "tomato"],
  ["Erdäpfelsalat", "potato"],
  ["Griechischer Salat", "leaf"],
  ["Rindersuppe mit Frittaten", "soup"],
  ["Grießnockerlsuppe", "soup"],
  ["Kaspressknödelsuppe", "cheese"],
  ["Fleischlaibchen mit Erdäpfelpüree", "meat"],
  ["Saftgulasch mit Semmelknödeln", "meat"],
  ["Fisolengulasch", "lentil"],
  ["Kohlrabischnitzel", "cabbage"],
  ["Butter Chicken", "chicken"],
  ["Kasnocken", "cheese"],
  ["Paella", "rice"],
  ["Preiselbeersauce", "plate"],
  ["Überraschung", "plate"],
  ["", "plate"],
];

for (const [name, motif] of cases) {
  test(`„${name}" wears ${motif}`, () => assert.equal(motifOf(name), motif));
}

test("the name decides before the ingredients", () => {
  assert.equal(motifOf("Lasagne", [{ name: "Melanzani" }]), "pasta");
});

test("a silent name falls back to the ingredient that stands out", () => {
  const items = ["Zwiebel", "Eier", "Parmesan", "Paprikapulver", "Zucchini"].map((name) => ({ name }));
  assert.equal(motifOf("Sommerpfanne", items), "zucchini");
  assert.equal(motifOf("Restlpfanne", items.slice(0, 1)), "onion");
});

test("the pantry has no say", () => {
  const pantry = ["Maisstärke", "Tomatenmark", "Fischsauce", "Kürbiskernöl", "Rinderfond", "Apfelessig",
    "Semmelbrösel", "Paprika edelsüß", "Suppenwürfel"].map((name) => ({ name }));
  assert.equal(motifOf("Pfanne", pantry), "plate");
});

test("every seeded season has a motif of its own", () => {
  const names = [
    "Bärlauch", "Spargel", "Erdbeer", "Kirschen", "Schwammerl", "Marillen", "Zwetschken",
    "Paradeiser", "Paprika", "Kürbis", "Kraut- und Kohl",
  ];
  const motifs = names.map((name) => motifOf(`${name}saison`));
  assert.ok(!motifs.includes("plate"), motifs.join());
  assert.equal(new Set(motifs).size, names.length);
});
