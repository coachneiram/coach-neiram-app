/** Logique ajoutee par la refonte des ecrans Repas, Suivi et Reglages. */
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { titreRayon } from "../app/src/lib/rayons.js";
import { paliersGrammes } from "../app/src/lib/portions.js";
import { etatAlimentation, etatMoi, etatObjectif, etatRappels, etatSauvegarde } from "../app/src/lib/etat-reglages.js";
import { TEXTES_ACCUEIL, TEXTES_REGLAGES } from "../app/src/lib/textes-ecrans.js";
import { chiffresTendances, dernierPoids, ecartSigne, lirePoids } from "../app/src/lib/chiffres-cles.js";
import { intentionEnAttente, poserIntention, prendreIntention } from "../app/src/lib/reception-raccourcis.js";
import { FOOD_CATS, SHOPPING_LIST } from "../app/src/lib/catalogues.js";

describe("titre d'un rayon", () => {
  test("l'emoji devient l'icone, le reste le nom", () => {
    assert.deepEqual(titreRayon("🍎 Fruits"), { icone: "🍎", nom: "Fruits" });
    assert.deepEqual(titreRayon("Sans emoji"), { icone: null, nom: "Sans emoji" });
    assert.deepEqual(titreRayon(undefined), { icone: null, nom: "" });
  });
  test("tous les rayons et familles du catalogue se decoupent", () => {
    for (const r of [...SHOPPING_LIST, ...FOOD_CATS]) {
      const { icone, nom } = titreRayon(r.label);
      assert.ok(icone && nom && !/\p{Extended_Pictographic}/u.test(nom), r.label);
    }
  });
});

describe("quantites proposees", () => {
  test("la portion du produit est ajoutee a sa place", () => {
    assert.deepEqual(paliersGrammes(30), [30, 50, 100, 150, 200]);
    assert.deepEqual(paliersGrammes(100), [50, 100, 150, 200]);
    assert.deepEqual(paliersGrammes(undefined), [50, 100, 150, 200]);
  });
});

describe("chiffres cles du Suivi", () => {
  const T = { sansPesee: "aucune", poidsSemaine: (e) => "sem " + e, peseLe: (d) => "le " + d, seances: (n) => "s" + n, adherence: "a" };
  test("ecart signe a la francaise", () => {
    assert.equal(ecartSigne(-0.4), "−0,4");
    assert.equal(ecartSigne(1.25), "+1,3");
    assert.equal(ecartSigne(0.04), "0");
    assert.equal(ecartSigne(null), null);
  });
  test("l'ecart ne compare qu'a une pesee d'une a deux semaines", () => {
    assert.equal(dernierPoids([]), null);
    const p = [{ date: "2026-12-22", weightKg: 80.3 }, { date: "2026-12-15", weightKg: 80.8 }, { date: "2026-12-20", weightKg: 82 }];
    assert.deepEqual(dernierPoids(p), { kg: 80.3, date: "2026-12-22", ecart: -0.5, avant: null });
    assert.equal(dernierPoids([p[0], { date: "2026-10-01", weightKg: 90 }]).ecart, null, "deux mois ne sont pas une semaine");
    assert.deepEqual(dernierPoids([p[0], { date: "2026-10-01", weightKg: 90 }]).avant, { ecart: -9.7, date: "2026-10-01" });
    assert.equal(dernierPoids([p[0], p[2]]).ecart, null, "deux jours non plus");
  });
  test("sans donnees : des tirets, jamais un faux zero de poids", () => {
    const c = chiffresTendances({ corps: [], semaine: { workoutsCount: 0, adherence: null }, prevues: 3, textes: T });
    assert.deepEqual(c.map((x) => x.valeur), ["—", "0", "—"]);
    assert.equal(c[1].unite, "sur 3");
  });
  test("saisie du poids : virgule, point, et valeurs absurdes refusees", () => {
    assert.equal(lirePoids("80,46"), 80.5);
    assert.equal(lirePoids(" 72.5 "), 72.5);
    for (const v of ["", "abc", "8", "800", null]) assert.equal(lirePoids(v), null, String(v));
  });
});

describe("intention du dimanche", () => {
  test("on peut la voir sans la prendre", () => {
    poserIntention("bilan", 1000);
    assert.equal(intentionEnAttente("bilan", 2000), true);
    assert.equal(prendreIntention("bilan", 2000), true);
    assert.equal(intentionEnAttente("bilan", 2000), false);
  });
});

describe("lignes d'etat des Reglages", () => {
  test("chaque section dit l'essentiel, sans rien inventer", () => {
    assert.equal(etatMoi({ name: "Alex", age: 33, heightCm: 178 }), "Alex · 33 ans · 178 cm");
    assert.equal(etatMoi({}), TEXTES_REGLAGES.aCompleter);
    assert.match(etatObjectif({ goal: "perte", targetWeightKg: 77.5 }), / · 77,5 kg visés$/);
    assert.equal(etatRappels({ reportReminderEnabled: false }), "Aucun rappel actif");
    assert.equal(etatRappels({ hydrationRemindersEnabled: true, coachingMode: "enligne" }), "Actifs : eau, bilan, créneaux");
    assert.equal(etatAlimentation({ allergies: ["Soja", "Lupin"] }), "Mange de tout · 2 allergies");
  });
  test("la derniere sauvegarde est datee, son absence est dite", () => {
    assert.match(etatSauvegarde("2026-12-12"), /^Dernière : 12 déc\. 2026$/);
    for (const v of [null, "", "hier"]) assert.match(etatSauvegarde(v), /^Aucune sauvegarde/);
  });
});

describe("accueil par etapes", () => {
  const lire = (f) => readFileSync(new URL("../app/src/" + f, import.meta.url), "utf8");
  test("une etape par groupe du profil, toutes titrees", () => {
    const champs = lire("ecrans/ChampsProfil.jsx");
    const sections = JSON.parse(champs.match(/SECTIONS_PROFIL = (\[[^\]]+\])/)[1]);
    assert.deepEqual(Object.keys(TEXTES_ACCUEIL.etapes), sections);
    for (const id of sections) assert.ok(champs.includes(`montre("${id}")`), id);
  });
  test("age, taille et poids restent obligatoires a chaque etape", () => {
    const accueil = lire("ecrans/Bienvenue.jsx");
    assert.match(accueil, /peutEnregistrer = valeur\.age && valeur\.heightCm && valeur\.startWeightKg/);
    assert.equal((accueil.match(/disabled=\{!peutEnregistrer\}/g) || []).length, 2);
  });
});

describe("feuille de styles", () => {
  // Une accolade perdue dans une fusion enferme la suite dans une regle
  // « petit ecran » sans que la construction echoue.
  test("les accolades s'equilibrent et rien d'autre qu'une @regle n'en contient", () => {
    const css = readFileSync(new URL("../app/src/styles.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const pile = [];
    for (const m of css.matchAll(/([^{};]*)([{};])/g)) {
      if (m[2] === "{") {
        const parent = pile[pile.length - 1];
        assert.ok(!parent || parent.startsWith("@"), `« ${m[1].trim()} » imbriqué dans « ${parent} »`);
        pile.push(m[1].trim());
      } else if (m[2] === "}") assert.ok(pile.pop() !== undefined, "accolade en trop");
    }
    assert.deepEqual(pile, []);
  });
});
