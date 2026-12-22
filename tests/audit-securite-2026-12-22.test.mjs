/**
 * Audit du 22/12/2026. Proxy : une seule personne ne coupe plus l'assistant des autres, une formule retiree sur la
 * plateforme ferme l'appli, dates impossibles refusees. Appli : series validees jamais perdues, rappel du bilan passe,
 * poids non enregistre annonce, bandeau de panne qui ne couvre plus le bouton Retour.
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fauxD1 } from "./faux-d1.mjs";

globalThis.__COACH_TEST__ = globalThis.__COACH_TEST__ || {};
const { default: worker, plateformeAcces } = await import("../worker/coach-neiram-proxy.js");
const { finaliserSeries, reprendreDerniereFois } = await import("../app/src/lib/series.js");
const { ligneBilan, semaineNotee } = await import("../app/src/lib/aujourdhui.js");

const ADMIN = "admin-secret-de-test-0123456789-abcdef";
const IA = { model: "gemini-3.6-flash", messages: [{ role: "user", parts: [{ text: "Idée ?" }] }], systemPrompt: "C", maxTokens: 100 };
let env, fournisseur;
const fetchOrigine = globalThis.fetch, logOrigine = console.log;
beforeEach(() => {
  fournisseur = 0;
  env = { GEMINI_API_KEY: "cle-gemini-secrete-de-test-0123456789", ADMIN_SECRET: ADMIN, DB: fauxD1() };
  globalThis.fetch = async () => { fournisseur++; return new Response(JSON.stringify({ candidates: [] }), { status: 200 }); };
  console.log = () => {};
});
afterEach(() => { globalThis.fetch = fetchOrigine; console.log = logOrigine; });
const appeler = (chemin, corps, { jeton, ip = "1.1.1.1" } = {}) => worker.fetch(new Request("https://proxy.test" + chemin, {
  method: "POST", body: JSON.stringify(corps),
  headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", "CF-Connecting-IP": ip, ...(jeton ? { Authorization: "Bearer " + jeton } : {}) }
}), env);
const activer = async (code) => (await (await appeler("/auth/activer", { code })).json()).jeton;
const client = async (libelle) => activer((await (await appeler("/admin/invitations", { libelle }, { jeton: ADMIN })).json()).code);

test("assistant : les demandes vides ou refusees d'une personne n'entament pas le plafond commun", async () => {
  env.PLAFOND_IA_JOUR = "20";
  const a = await client("Un"), b = await client("Deux");
  for (let i = 0; i < 60; i++) await appeler("/ai", {}, { jeton: a });
  assert.equal((await appeler("/ai", IA, { jeton: b })).status, 200);
  env.ACCES_CLIENTS = "transition";
  for (let i = 0; i < 60; i++) await appeler("/ai", IA, { ip: "9.9.9.9" });
  assert.equal((await appeler("/ai", IA, { jeton: b })).status, 429, "le plafond commun protege toujours la facture");
  assert.equal(fournisseur, 20);
});

test("plateforme : formule retiree = appli fermee, formule rendue = appli rouverte ; date impossible refusee", async () => {
  const r = await plateformeAcces(env, { ref: "m1", libelle: "Paul P.", formule: "hebdo3", fin: "2099-01-01", creer: true });
  const jeton = await activer(r.code);
  assert.equal((await appeler("/ai", IA, { jeton })).status, 200);
  await plateformeAcces(env, { ref: "m1", formule: null, fin: null });
  assert.equal((await appeler("/ai", IA, { jeton })).status, 403);
  await plateformeAcces(env, { ref: "m1", formule: "hebdo3", fin: "2099-01-01" });
  assert.equal((await appeler("/ai", IA, { jeton })).status, 200);
  assert.equal((await plateformeAcces(env, { ref: "m1", formule: "hebdo3", fin: "2099-02-31" })).erreur, "date-invalide");
});

test("serie validee sans retaper : les valeurs de la derniere fois sont enregistrees, jamais par-dessus une saisie", () => {
  const vide = { weight: "", reps: "", rpe: "", fait: true };
  const s = reprendreDerniereFois(vide, { weight: "60", reps: "8", rpe: "9" });
  assert.deepEqual(finaliserSeries({ name: "Squat", mode: "muscu", series: [s] }).series, [{ weight: "60", reps: "8", rpe: "" }]);
  assert.equal(reprendreDerniereFois({ ...vide, weight: "70" }, { weight: "60", reps: "8" }).weight, "70");
  assert.equal(reprendreDerniereFois(vide, { weight: "60", reps: "8" }, false).weight, "", "sans charge au poids du corps");
  assert.deepEqual(reprendreDerniereFois(vide, null), vide);
});

test("lundi et mardi : le bilan de la semaine passee est propose s'il n'est pas parti et qu'elle a ete notee", () => {
  const l = (date, bilanEnvoye, semainePasseeNotee = true) => ligneBilan({ date, bilanEnvoye, semainePasseeNotee });
  assert.equal(l("2026-12-21", null).etat, "a-faire"); assert.deepEqual(l("2026-12-22", "2026-12-07").action, { libelle: "Envoyer mon bilan", onglet: "tendances" });
  assert.equal(l("2026-12-21", "2026-12-14").etat, "plus-tard", "deja envoye"); assert.equal(l("2026-12-23", null).etat, "plus-tard", "mercredi");
  assert.equal(l("2026-12-21", null, false).etat, "plus-tard", "nouveau client");
  assert.equal(semaineNotee("2026-12-14", [], [{ date: "2026-12-20" }]), true); assert.equal(semaineNotee("2026-12-14", [{ date: "2026-12-21" }], undefined), false);
});

test("memoire pleine : poids non garde annonce, sous-pages placees sous le bandeau", () => {
  const lire = (f) => readFileSync(new URL("../app/src/" + f, import.meta.url), "utf8");
  assert.match(lire("ecrans/Mensurations.jsx"), /garde\.weightKg !== kg\) \{\s*setMessage\(\{ ok: false, texte: T\.nonEnregistre \}\);/);
  assert.match(lire("styles.css"), /\.sous-page \{[^}]*inset: var\(--bandeau-panne, 0px\) 0 0 0;/);
  assert.match(lire("App.jsx"), /role="alert"\s*ref=\{mesurerBandeauPanne\}/);
});
