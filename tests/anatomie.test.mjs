/**
 * Corps 3D : reconnaissance des exercices, geometrie des mouvements, zones rouges.
 * Tout se verifie sans navigateur ; le rendu est controle par fumee-anatomie.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { EXERCISE_LIBRARY } from "../app/src/lib/catalogues.js";
import { IDS_MOUVEMENTS, LIBELLES_MUSCLES, listeMuscles, mouvementPour, musclesDe } from "../app/src/anatomie/correspondance.js";
import { MOUVEMENTS } from "../app/src/anatomie/mouvements.js";
import { creerSquelette } from "../app/src/anatomie/squelette.js";
import { etat, objets, phase, preparer } from "../app/src/anatomie/animation.js";
import { activite, natureDe, preparerActivation } from "../app/src/anatomie/activation.js";
import { troisQuarts } from "../app/src/anatomie/angles.js";
import { createHash } from "node:crypto";
import { VERSION_CORPS, CREDIT_CORPS } from "../app/src/anatomie/corps.js";
import { BUTEES, controler, corps } from "../scripts-migration/outils/anatomie-audit.mjs";

const NOMS = EXERCISE_LIBRARY.flatMap((g) => g.items.map((i) => i.name));
const C = { homme: corps("homme"), femme: corps("femme") }, S = { homme: creerSquelette(C.homme), femme: creerSquelette(C.femme) };

test("chaque exercice de la bibliothèque a son mouvement", () => {
  assert.ok(NOMS.length >= 260, String(NOMS.length));
  assert.deepEqual(NOMS.filter((n) => !mouvementPour(n)), []);
});

test("les variantes sont de vrais mouvements différents", () => {
  assert.ok(new Set(NOMS.map((n) => mouvementPour(n).id)).size >= 225);
  assert.deepEqual([...IDS_MOUVEMENTS].sort(), Object.keys(MOUVEMENTS).sort());
});

test("muscles : clés connues, au moins un principal, jamais principal et secondaire à la fois", () => {
  for (const id of IDS_MOUVEMENTS) {
    const [p, s] = musclesDe(id);
    assert.ok(p.length > 0, id + " sans muscle principal");
    for (const m of [...p, ...s]) { assert.ok(LIBELLES_MUSCLES[m], id + " : " + m); assert.ok(C.homme.groupes.includes(m), id + " : zone absente " + m); }
    assert.ok(!p.some((m) => s.includes(m)), id);
  }
});

test("un exercice tapé à la main est reconnu, sinon rien : jamais un faux mouvement", () => {
  const attendu = { "développé couché à la barre": "dev-couche", "Développé épaules haltères": "dev-epaules-halteres", "SQUAT": "squat-barre", "Tractions lestées": "tractions" };
  for (const [n, id] of Object.entries(attendu)) assert.equal(mouvementPour(n)?.id, id, n);
  for (const n of ["", null, undefined, "Yoga", "Thruster", "Muscle up", "Étirement quadriceps", "Planche à voile", "Natation", "xyz"]) assert.equal(mouvementPour(n), null, String(n));
});

test("la correspondance reste légère : ni moteur, ni corps, ni mouvements", () => {
  assert.doesNotMatch(readFileSync(new URL("../app/src/anatomie/correspondance.js", import.meta.url), "utf8"), /^\s*import\s/m);
});

for (const sexe of ["homme", "femme"]) {
  test(`${sexe} : pieds au sol, mains sur la charge (< 1 cm), articulations dans leurs butées`, () => {
    const pb = [];
    for (const id of IDS_MOUVEMENTS) {
      const r = controler(S[sexe], id, 16);
      if (r.nan) pb.push(id + " position invalide");
      if (r.pied > 0.01) pb.push(`${id} pied ${r.pied}`);
      if (r.main > 0.01) pb.push(`${id} main ${r.main}`);
      if (r.sol < -0.025) pb.push(`${id} sous le sol ${r.sol}`);
      for (const k in BUTEES) if (Math.abs(r.angles[k]) > BUTEES[k] + 4) pb.push(`${id} ${k} ${r.angles[k]}`);
    }
    assert.deepEqual(pb, []);
  });
}

test("squat et soulevé : pieds immobiles et barre à l'aplomb du milieu du pied", () => {
  for (const [id, tol] of [["squat-barre", 0.03], ["souleve-de-terre", 0.05], ["souleve-roumain", 0.05]]) {
    for (const sexe of ["homme", "femme"]) {
      const A = preparer(S[sexe], id); let pied = null;
      for (let i = 0; i < 40; i++) {
        const t = (i / 40) * A.duree, J = etat(A, t), p = J.pied.G;
        if (pied) assert.ok(Math.hypot(...p.sol.map((x, k) => x - pied[k])) < 1e-6, id + " : le pied glisse");
        pied = p.sol;
        const milieu = (p.sol[2] - 0.045 + p.avant[2] + 0.05) / 2, barre = (J.prise.G.p[2] + J.prise.D.p[2]) / 2;
        assert.ok(Math.abs(barre - milieu) < tol + 0.03, `${id} ${sexe} : barre à ${(barre - milieu).toFixed(3)} m du milieu du pied`);
      }
    }
  }
});

test("chaque instant a un libellé de phase et la descente freinée est plus lente", () => {
  for (const id of IDS_MOUVEMENTS) {
    const A = preparer(S.homme, id);
    for (let i = 0; i < 12; i++) assert.ok(phase(A, (i / 12) * A.duree), id);
    assert.ok(A.duree > 0.4 && A.duree < 16, id + " " + A.duree);
  }
  for (const id of ["dev-couche", "squat-barre", "tirage-vertical", "curl-halteres"]) {
    const d = MOUVEMENTS[id].cles.map((c) => c.d); assert.ok(Math.max(...d) >= 1.5 * Math.min(...d), id);
  }
});

/* ───────── Zones rouges ───────── */
const zone = (c, m) => { const g = c.groupes.indexOf(m), ng = c.groupes.length, Z = new Uint8Array(c.n); for (let i = 0; i < c.champs.length / ng; i++) Z[i] = c.champs[i * ng + g] > 127 ? 1 : 0; return Z; };
const voisins = (c) => { const V = Array.from({ length: c.n }, () => []); for (let k = 0; k < c.index.length; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { V[c.index[k + a]].push(c.index[k + b]); V[c.index[k + b]].push(c.index[k + a]); } return V; };

test("aucune tache : une seule plaque par muscle et par côté", () => {
  const c = C.homme, V = voisins(c);
  for (const m of c.groupes) {
    const Z = zone(c, m), vu = new Uint8Array(c.n), tailles = [];
    for (let i = 0; i < c.n; i++) if (Z[i] && !vu[i]) { let q = [i], t = 0; vu[i] = 1; while (q.length) { const x = q.pop(); t++; for (const j of V[x]) if (Z[j] && !vu[j]) { vu[j] = 1; q.push(j); } } tailles.push(t); }
    assert.ok(tailles.length >= 1 && tailles.length <= 8, `${m} : ${tailles.length} plaques (${tailles})`);
    const total = tailles.reduce((a, b) => a + b, 0);
    assert.ok(Math.min(...tailles) >= Math.max(12, total * 0.02), `${m} : îlot de ${Math.min(...tailles)} sommets`);
  }
});

test("zones symétriques gauche / droite", () => {
  const c = C.homme, P = c.positions;
  for (const m of c.groupes) { const Z = zone(c, m); let g = 0, d = 0; for (let i = 0; i < c.n; i++) if (Z[i]) { if (P[3 * i] > 0.004) g++; else if (P[3 * i] < -0.004) d++; } assert.ok(Math.abs(g - d) <= 0.04 * (g + d) + 3, `${m} : ${g} / ${d}`); }
});

test("le rouge des pectoraux s'arrête au pli sous-pectoral", () => {
  for (const sexe of ["homme", "femme"]) {
    const c = C[sexe], P = c.positions; let bas = 9, haut = 0, taille = 0;
    for (let i = 0; i < c.n; i++) taille = Math.max(taille, P[3 * i + 1]);
    const Z = zone(c, "pectoraux");
    for (let i = 0; i < c.n; i++) if (Z[i]) { bas = Math.min(bas, P[3 * i + 1]); haut = Math.max(haut, P[3 * i + 1]); }
    console.log(sexe, "pectoraux", (bas / taille).toFixed(3), (haut / taille).toFixed(3));
    assert.ok(bas / taille > 0.69 && haut / taille < 0.84, `${sexe} : ${bas / taille} ${haut / taille}`);
  }
});

test("fichiers : moins de 1 Mo compressé par corps, crédit présent", () => {
  const poids = (f) => statSync(new URL("../app/public/anatomie/" + f + ".bin", import.meta.url)).size;
  for (const s of ["homme", "femme"]) assert.ok(poids("maillage") + poids(s) < 1e6, s);
  assert.match(CREDIT_CORPS, /Z-Anatomy.*CC BY-SA 4\.0.*MakeHuman, CC0/);
  assert.equal(VERSION_CORPS, 1);
});

test("matériel : pièces toujours valides", () => {
  for (const id of IDS_MOUVEMENTS) { const A = preparer(S.femme, id), J = etat(A, 0.4); for (const o of objets(A, J, 0.4)) assert.ok(o.cle && typeof o.geo === "function" && o.c.length === 4, id); }
});

test("légende : les faisceaux d'un même muscle portent un seul nom", () => {
  assert.equal(listeMuscles(["pectoraux_haut", "pectoraux"]), "Pectoraux");
  assert.equal(listeMuscles(["pectoraux_haut"]), "Haut des pectoraux");
  assert.equal(listeMuscles(["deltoide_avant", "deltoide_moyen"]), "Épaules");
  assert.equal(listeMuscles(["triceps", "deltoide_avant"]), "Triceps, avant de l'épaule");
});

/* ───────── Activation des muscles ───────── */
const niveaux = (id, sexe = "homme", n = 60) => { const A = preparer(S[sexe], id), X = preparerActivation(A, (t) => etat(A, t)); return Array.from({ length: n }, (_, i) => { const t = (i / n) * A.duree; return { l: phase(A, t), a: activite(X, etat(A, t), t) }; }); };

test("activation : chaque mouvement s'allume, sans saut ni valeur hors de 0 à 1", () => {
  for (const id of IDS_MOUVEMENTS) {
    const A = preparer(S.homme, id), v = niveaux(id, "homme", Math.ceil(A.duree * 60));
    assert.ok(v.every((x) => x.a.every((k) => k >= 0 && k <= 1)), id);
    assert.ok(Math.max(...v.map((x) => Math.max(x.a[0], x.a[1]))) >= 0.74, id + " reste éteint");
    for (let i = 1; i < v.length; i++) for (let k = 0; k < 4; k++) assert.ok(Math.abs(v[i].a[k] - v[i - 1].a[k]) < 0.3, `${id} : saut`);
  }
});

test("activation : un aller-retour a toujours un effort et un retour freiné", () => {
  const sans = /^(planche|gainage|chaise-mur|russian-twist|rotation|grand-etirement|extension-thoracique-mur)/;
  for (const id of IDS_MOUVEMENTS) {
    const M = MOUVEMENTS[id]; if (M.dyn || M.cles.length !== 2 || sans.test(id)) continue;
    assert.deepEqual(M.cles.map((c) => natureDe(c.l)).sort(), ["effort", "frein"], id + " : " + M.cles.map((c) => c.l).join(" | "));
  }
});

test("activation : seul le côté qui travaille s'allume", () => {
  const cote = (id) => { const v = niveaux(id), m = [0, 1].map((k) => Math.max(...v.map((x) => x.a[k]))); return m[0] > 0.8 && m[1] < 0.3 ? "G" : m[1] > 0.8 && m[0] < 0.3 ? "D" : "deux"; };
  for (const id of ["curl-concentration", "tirage-vertical-unilateral", "leg-extension-unilateral", "kickback-fessier-poulie", "clamshell", "squat-bulgare", "step-up", "rowing-haltere"]) assert.notEqual(cote(id), "deux", id);
  for (const id of ["squat-barre", "dev-couche", "curl-halteres", "hip-thrust-barre", "tirage-vertical", "fente-alternee", "marche"]) assert.equal(cote(id), "deux", id);
});

test("bouton « 3/4 » : un angle de trois quarts pour chaque mouvement et chaque corps", () => {
  for (const id of IDS_MOUVEMENTS) for (const s of ["homme", "femme"]) { const a = troisQuarts(id, s); assert.ok(a && [45, 135].includes(Math.abs(a[0])) && a[1] >= 10 && a[1] <= 45, id + " " + s); }
});

test("fichiers du corps modifiés : VERSION_CORPS doit changer, sinon les clients gardent les anciens", () => {
  const h = createHash("sha256"); for (const f of ["maillage", "homme", "femme"]) h.update(readFileSync(new URL("../app/public/anatomie/" + f + ".bin", import.meta.url)));
  assert.deepEqual({ version: VERSION_CORPS, empreinte: h.digest("hex").slice(0, 16) }, { version: 1, empreinte: "4fa513ccf9163966" });
});
