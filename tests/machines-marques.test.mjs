/** Machines des marques : chaque modele mene a un exercice complet (22 decembre 2026). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { EXERCISE_LIBRARY } from "../app/src/lib/catalogues.js";
import { filtrerBibliotheque, cleExercice } from "../app/src/lib/constructeur-seances.js";
import { EXERCICES_DES_MARQUES, exerciceDuModele, machinesDe, modeleTrouve } from "../app/src/lib/machines-marques.js";
import { aUneFiche, modelesDe, mouvementDe, nomDeFiche } from "../app/src/lib/fiches-exercices.js";

const noms = EXERCISE_LIBRARY.flatMap((g) => g.items.map((i) => i.name));
const chercher = (t) => filtrerBibliotheque(EXERCISE_LIBRARY, t).flatMap((g) => g.items.map((i) => i.name));

test("chaque machine de marque mène à un exercice de la bibliothèque, avec fiche et corps en 3D", () => {
  const cles = new Set(noms.map(cleExercice));
  assert.deepEqual([...new Set(EXERCICES_DES_MARQUES)].filter((n) => !cles.has(cleExercice(n))), []);
  for (const n of EXERCICES_DES_MARQUES) { assert.ok(nomDeFiche(n), n); assert.ok(mouvementDe(n), n); }
});
test("la bibliothèque n'a pas deux fois le même nom dans les groupes des machines", () => {
  const vus = new Map();
  for (const g of EXERCISE_LIBRARY.slice(-7)) for (const i of g.items) { assert.ok(!vus.has(cleExercice(i.name)), i.name); vus.set(cleExercice(i.name), 1); }
});
test("on trouve l'exercice en tapant le nom écrit sur la machine", () => {
  assert.ok(chercher("hammer low row").includes("Tirage bas convergent (low row)"));
  assert.ok(chercher("D.Y. Row").includes("Tirage supination convergent"));
  assert.ok(chercher("panatta super high row").includes("Tirage haut convergent (high row)"));
  assert.ok(chercher("booty booster").includes("Hip thrust machine"));
  for (const m of ["hammer", "technogym", "matrix", "panatta", "gym80", "eleiko"]) assert.ok(chercher(m).length >= 10, m);
  assert.deepEqual(chercher("zzzz"), []);
  assert.equal(modeleTrouve("Pendulum", "hammer pendulum"), "Hammer Strength Pendulum-X Squat");
  assert.equal(modeleTrouve("Pendulum", ""), null);
});
test("un modèle complet ouvre la bonne fiche ; un modèle à plusieurs usages n'en choisit aucune", () => {
  assert.equal(nomDeFiche("Iso-Lateral High Row"), "Tirage haut convergent (high row)");
  assert.equal(nomDeFiche("Hammer Strength Belt Squat"), "Belt squat");
  assert.equal(exerciceDuModele("Total Hip Machine"), null);
  assert.equal(nomDeFiche("4-Way Neck"), null);
  assert.equal(aUneFiche("Total Hip Machine"), false);
  assert.ok(modelesDe("Hack squat machine").some((m) => m.marque === "Panatta"));
  assert.deepEqual(machinesDe("Crunchs"), []);
});
