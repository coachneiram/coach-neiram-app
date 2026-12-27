/**
 * Saisie décimale « à la française » (5 décembre 2026).
 *
 * Constat (Chromium, émulation Pixel 7 et iPhone 13, langue fr ou en) :
 * « 62,5 » tapé dans un input type="number" donne « 625 ». Les charges,
 * RPE, poids, mensurations, temps de repos et macros passent donc par
 * ChampDecimal (texte, clavier décimal, virgule convertie en point).
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { afficherDecimal, brouillonDecimal, memeValeur, pasDecimal, saisieDecimale } from "../app/src/lib/saisie-decimale.js";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "app", "src");
const jsx = (dossier) => readdirSync(join(SRC, dossier)).filter((f) => f.endsWith(".jsx")).map((f) => ({ nom: dossier + "/" + f, source: readFileSync(join(SRC, dossier, f), "utf8") }));
const FICHIERS = [...jsx("ecrans"), ...jsx("ui")];

describe("lecture : la virgule et le point valent pareil", () => {
  test("62,5 et 62.5 donnent 62.5", () => {
    assert.equal(saisieDecimale("62,5"), "62.5");
    assert.equal(saisieDecimale("62.5"), "62.5");
    assert.equal(Number(saisieDecimale("6,5")), 6.5);
    assert.equal(parseFloat(saisieDecimale("0,25")), 0.25);
  });
  test("saisie en cours : séparateur final ignoré, un seul séparateur, rien d'autre", () => {
    assert.equal(saisieDecimale("62,"), "62");
    assert.equal(saisieDecimale("6,5,5"), "6.55");
    assert.equal(saisieDecimale("1.2.3"), "1.23");
    assert.equal(saisieDecimale(" 7 kg"), "7");
    assert.equal(saisieDecimale("-5"), "5");
    assert.equal(saisieDecimale(""), "");
    assert.equal(saisieDecimale(null), "");
    assert.equal(saisieDecimale(80), "80");
    for (const seul of [",", "."]) assert.equal(saisieDecimale(seul), "", "un séparateur seul n'est pas 0 kg");
    assert.equal(saisieDecimale(",5"), "0.5");
  });
  test("pas décimal : 0.1, 0.25, 0.5 oui ; 1, 10, 500 non", () => {
    for (const p of ["0.1", "0.25", "0.5", 0.5]) assert.equal(pasDecimal(p), true, String(p));
    for (const p of ["1", "10", "500", undefined, ""]) assert.equal(pasDecimal(p), false, String(p));
  });
});

describe("affichage pendant la frappe", () => {
  test("le champ montre ce qui est tapé, virgule comprise", () => {
    assert.equal(brouillonDecimal("62,5"), "62,5");
    assert.equal(brouillonDecimal("70,"), "70,");
    assert.equal(brouillonDecimal("6,5.5"), "6,55");
    assert.equal(brouillonDecimal("abc7"), "7");
  });
  test("hors frappe, la valeur enregistrée s'affiche avec une virgule", () => {
    assert.equal(afficherDecimal(70.4), "70,4");
    assert.equal(afficherDecimal("62.5"), "62,5");
    assert.equal(afficherDecimal(80), "80");
    assert.equal(afficherDecimal(null), "");
    assert.equal(afficherDecimal(""), "");
  });

  test("tant que l'écran a enregistré le même nombre (70 pour « 70, »), le brouillon reste", () => {
    assert.equal(memeValeur("70,", 70), true, "sans cela, la virgule disparaît à la frappe");
    assert.equal(memeValeur("70,4", 70.4), true);
    assert.equal(memeValeur("62,5", "62.5"), true);
    assert.equal(memeValeur(",", ""), true);
    assert.equal(memeValeur("", ""), true);
    assert.equal(memeValeur("", 0), false);
    assert.equal(memeValeur("70,4", 71), false, "valeur changée ailleurs (autre jour) : la valeur l'emporte");
    assert.equal(memeValeur("5", null), false);
  });
});

describe("aucun champ décimal en type=number", () => {
  /** Balises <input …/> et <NumberInput …/> d'un fichier JSX. */
  const balises = (source) => [...source.matchAll(/<(input|NumberInput|ChampDecimal)\b((?:[^>]|=>)*?)\/>/gs)].map((m) => ({ tag: m[1], attrs: m[2] }));

  test("un <input type=\"number\"> n'a jamais de pas décimal ni de RPE", () => {
    const fautes = [];
    for (const { nom, source } of FICHIERS) {
      for (const b of balises(source)) {
        if (b.tag !== "input" || !/type="number"/.test(b.attrs)) continue;
        const pas = (b.attrs.match(/step="([^"]+)"/) || [])[1];
        if (pasDecimal(pas) || /CHAMP_RPE|inputMode="decimal"/.test(b.attrs)) fautes.push(nom + " : " + b.attrs.trim().slice(0, 90));
      }
    }
    assert.deepEqual(fautes, []);
  });

  test("les champs décimaux connus sont bien décimaux", () => {
    const attendus = [
      ["ecrans/ExerciceEnCours.jsx", /aria-label="Charge \(kg\)"/],
      ["ecrans/ForceAthletique.jsx", /step="0\.5"/],
      ["ui/CartePerformances.jsx", /step="0\.5"/],
      ["ui/ChoixRepos.jsx", /step="0\.25"/],
      ["ecrans/CalculCharge.jsx", /Pourcentage du 1RM/]
    ];
    for (const [fichier, motif] of attendus) {
      const f = FICHIERS.find((x) => x.nom === fichier);
      const b = balises(f.source).find((x) => motif.test(x.attrs));
      assert.ok(b, fichier + " : champ introuvable");
      assert.equal(b.tag, "ChampDecimal", fichier);
    }
    // NumberInput : un pas décimal suffit (poids, mensurations, sommeil, eau, distance, RPE).
    for (const fichier of ["ecrans/Mensurations.jsx", "ecrans/ChampsProfil.jsx", "ecrans/ModaleActivite.jsx", "ecrans/Seances.jsx"]) {
      const f = FICHIERS.find((x) => x.nom === fichier);
      assert.ok(balises(f.source).some((b) => b.tag === "NumberInput" && (pasDecimal((b.attrs.match(/step="([^"]+)"/) || [])[1]) || /CHAMP_RPE/.test(b.attrs))), fichier);
    }
    // Macros (g) : marquées « decimal ».
    for (const fichier of ["ecrans/AjoutAliment.jsx", "ecrans/RechercheAliment.jsx", "ecrans/Plats.jsx", "ecrans/Courses.jsx", "ecrans/Journal.jsx"]) {
      const f = FICHIERS.find((x) => x.nom === fichier);
      assert.ok((f.source.match(/<Field label="[PGL] \(g\)[^"]*">\s*<NumberInput decimal\b/g) || []).length >= 3, fichier + " : P, G, L décimaux");
    }
  });

  // Seuls champs NumberInput entiers. Tout nouveau champ doit accepter la
  // virgule (`decimal` ou un pas décimal), ou être ajouté ici exprès.
  const ENTIERS =
    /^(duree$|form\.steps|value\.(age|weeklyWorkoutTarget|targetSteps)|saisie\.(duree|denivele|fcMoy|details)|seanceEditee\.durationMin)\b/;

  test("tout NumberInput accepte la virgule, sauf les entiers listés (« 12,5 » g donnait 125)", () => {
    let decimaux = 0;
    for (const { nom, source } of FICHIERS) {
      for (const b of balises(source).filter((x) => x.tag === "NumberInput")) {
        const pas = (b.attrs.match(/step="([^"]+)"/) || [])[1];
        if (/\sdecimal\b/.test(b.attrs) || pasDecimal(pas) || /CHAMP_RPE/.test(b.attrs)) {
          decimaux++;
          continue;
        }
        assert.match((b.attrs.match(/value=\{([^}]*)\}/) || [])[1] || "", ENTIERS, `${nom} : ${b.attrs.slice(0, 160)}`);
      }
    }
    assert.ok(decimaux > 25, "le balayage ne trouve plus rien");
  });

  // Meme chose pour les <input type="number"> poses sans NumberInput.
  test("un <input type=\"number\"> est réservé aux nombres entiers connus", () => {
    const entiers = /^(ex\.(sets|reps|degressivePaliers)|serie\.reps|pn\.level)\b/;
    let vus = 0;
    for (const { nom, source } of FICHIERS) {
      if (nom === "ui/primitives.jsx") continue; // NumberInput lui-meme
      for (const b of balises(source).filter((x) => x.tag === "input" && /type="number"/.test(x.attrs))) {
        vus++;
        assert.match((b.attrs.match(/value=\{([^}]*)\}/) || [])[1] || "", entiers, `${nom} : ${b.attrs.slice(0, 160)}`);
      }
    }
    assert.ok(vus > 0, "le balayage ne trouve plus rien");
  });

  test("tout écran qui utilise ChampDecimal l'importe (sinon l'écran plante à l'ouverture)", () => {
    // Constaté le 5/12/2026 : AjoutAliment l'utilisait sans l'importer ; la
    // construction passait, la fenêtre d'ajout d'aliment plantait.
    const manquants = FICHIERS.filter((f) => /<ChampDecimal\b/.test(f.source) && !/import \{[^}]*\bChampDecimal\b[^}]*\} from/.test(f.source) && !/export function ChampDecimal/.test(f.source)).map((f) => f.nom);
    assert.deepEqual(manquants, []);
  });

  test("le composant : texte, clavier décimal, virgule convertie avant l'écran", () => {
    const p = readFileSync(join(SRC, "ui", "primitives.jsx"), "utf8");
    const champ = p.slice(p.indexOf("export function ChampDecimal"), p.indexOf("export function NumberInput"));
    assert.match(champ, /type="text"/);
    assert.match(champ, /inputMode="decimal"/);
    assert.match(champ, /onChange\(\{ target: \{ value: saisieDecimale\(tape\) \} \}\)/);
    assert.doesNotMatch(champ, /e\.target\.value = /, "réécrire le champ pendant la frappe envoie le curseur à la fin");
    assert.match(champ, /afficherDecimal\(libre \? defaultValue : value\)/, "defaultValue est affiché (repos, « Autre durée »)");
    assert.match(champ, /memeValeur\(brouillon, value\)/);
    assert.match(p, /if \(decimal \|\| pasDecimal\(props\.step\)\) return <ChampDecimal/);
  });
});

test("taille : « 1,78 » en metres donne 178 cm, jamais 18", async () => {
  const { tailleEnCm, saisieDecimale } = await import("../app/src/lib/saisie-decimale.js");
  assert.equal(tailleEnCm(parseFloat(saisieDecimale("1,78"))), 178);
  assert.equal(tailleEnCm(parseFloat(saisieDecimale("1,7"))), 170);
  assert.equal(tailleEnCm(178), 178);
  assert.equal(tailleEnCm(178.4), 178);
  assert.equal(tailleEnCm(""), "");
  const ecran = readFileSync(new URL("../app/src/ecrans/ChampsProfil.jsx", import.meta.url), "utf8");
  assert.match(ecran, /heightCm: nombre\(parseFloat\)/);
  assert.match(ecran, /onBlur=\{\(\) => set\(\{ heightCm: tailleEnCm\(value\.heightCm\) \}\)\}/);
});

test("taille : convertie aussi a l'enregistrement, sans sortie du champ", async () => {
  const { profilTailleEnCm } = await import("../app/src/lib/saisie-decimale.js");
  assert.equal(profilTailleEnCm({ heightCm: 1.78, age: 30 }).heightCm, 178);
  assert.deepEqual(profilTailleEnCm({ age: 30 }), { age: 30 });
  const ecran = readFileSync(new URL("../app/src/ecrans/Reglages.jsx", import.meta.url), "utf8");
  assert.match(ecran, /onSave\(profilTailleEnCm\(avecAllergiesDeclarees\(value\)\)\)/);
});
