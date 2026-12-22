/** Un code avant tout nouveau suivi (22 decembre 2026) : lib/entree.js et l'ecran de bienvenue. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MSG_ENTREE, accesConnu, ouvrirAcces } from "../app/src/lib/entree.js";
import { CLE_ACCES } from "../app/src/lib/acces.js";
import { CLE_CODE_PLATEFORME } from "../app/src/lib/plateforme.js";

function telephone(status, corps) {
  const d = new Map();
  const appels = [];
  return {
    d, appels,
    localStorage: { getItem: (k) => (d.has(k) ? d.get(k) : null), setItem: (k, v) => d.set(k, String(v)), removeItem: (k) => d.delete(k) },
    fetch: async (url, o = {}) => {
      appels.push({ url, o });
      if (status === "panne") throw new TypeError("reseau");
      return { ok: status < 400, status, json: async () => corps };
    }
  };
}
const JETON = "j".repeat(32);

test("telephone neuf : aucun acces ; code de l'appli puis code plateforme l'ouvrent", async () => {
  const a = telephone(200, { ok: true, jeton: JETON, libelle: "Paul" });
  assert.equal(accesConnu(a), false);
  assert.deepEqual(await ouvrirAcces("k7pm-q4xt", a), { ok: true, type: "suivi" });
  assert.equal(accesConnu(a), true); assert.ok(a.d.has(CLE_ACCES));
  const p = telephone(200, { ok: true, statut: "aucun" });
  assert.deepEqual(await ouvrirAcces("neiram ab12cd", p), { ok: true, type: "plateforme" });
  assert.equal(p.d.get(CLE_CODE_PLATEFORME), "NEIRAM-AB12CD"); assert.equal(accesConnu(p), true);
  assert.equal(p.appels[0].o.headers["X-Neiram-Code"], "NEIRAM-AB12CD");
  assert.ok(!p.appels[0].url.includes("AB12CD"), "le code ne passe jamais dans l'adresse");
});

test("refus, panne et saisie vide : rien n'est garde, un message a chaque fois", async () => {
  for (const [status, corps, erreur] of [[401, { error: "x" }, "code-plateforme"], [403, { error: "Ton suivi est terminé." }, "formule"], [429, {}, "trop-de-tentatives"], [500, {}, "indisponible"], [200, {}, "indisponible"], ["panne", null, "reseau"]]) {
    const t = telephone(status, corps), r = await ouvrirAcces("NEIRAM-AB12CD", t);
    assert.equal(r.ok, false); assert.equal(r.erreur, erreur); assert.ok(r.message || MSG_ENTREE[erreur]);
    assert.equal(accesConnu(t), false, String(status));
  }
  const t = telephone(200, { ok: true, jeton: JETON });
  assert.equal((await ouvrirAcces("bonjour", t)).ok, false); assert.equal(t.appels.length, 0);
});

test("inscrit Feu Vert : ses reglages suivent", async () => {
  const fv = { cohorte: "2026-11", parcours: null, debut: null };
  assert.deepEqual((await ouvrirAcces("K7PMQ4XT", telephone(200, { ok: true, jeton: JETON, feuVert: fv }))).feuVert, fv);
});

test("ecran : creer et restaurer passent par la porte ; un profil existant ne la voit pas", () => {
  const b = readFileSync(new URL("../app/src/ecrans/Bienvenue.jsx", import.meta.url), "utf8");
  assert.match(b, /onClick=\{\(\) => demander\("creer"\)\}/); assert.match(b, /onClick=\{\(\) => demander\("sauvegarde"\)\}/);
  assert.match(b, /if \(!accesConnu\(\)\) return demander\("sauvegarde"\);/);
  const app = readFileSync(new URL("../app/src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /if \(!profile\) return <Bienvenue /);
});
