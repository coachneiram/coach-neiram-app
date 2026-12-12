/**
 * Proxy : accès à l'appli selon la formule (règle finale de Marien, 12/12/2026).
 * Suivi hebdomadaire (Hebdo 3/6/12, AUTONOME 90, CAP 90, CAP 365) : appli ; toutes les autres offres : plateforme
 * seulement, sauf « appli maintenue jusqu'au » ; formule non renseignée : accès inchangé.
 */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { fauxD1 } from "./faux-d1.mjs";

globalThis.__COACH_TEST__ = globalThis.__COACH_TEST__ || {};
const { default: worker } = await import("../worker/coach-neiram-proxy.js");

const ADMIN = "admin-secret-de-test-0123456789-abcdef";
const ORIGINE = "https://coachneiram.github.io";
let env;
const fetchOrigine = globalThis.fetch, logOrigine = console.log;
beforeEach(() => {
  env = { GEMINI_API_KEY: "cle-gemini-secrete-de-test-0123456789", ADMIN_SECRET: ADMIN, DB: fauxD1() };
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Réponse" }] } }] }), { status: 200 });
  console.log = () => {};
});
afterEach(() => { globalThis.fetch = fetchOrigine; console.log = logOrigine; });

function requete(chemin, corps, { jeton, origine = ORIGINE } = {}) {
  const h = { "Content-Type": "application/json" };
  if (origine) h.Origin = origine;
  if (jeton) h.Authorization = "Bearer " + jeton;
  return new Request("https://proxy.test" + chemin, { method: "POST", headers: h, body: JSON.stringify(corps ?? {}) });
}
const appeler = (chemin, corps, opts) => worker.fetch(requete(chemin, corps, opts), env);
const admin = (chemin, corps) => appeler(chemin, corps, { jeton: ADMIN, origine: null });
async function clientActive(libelle = "Thomas B.") {
  const inv = await (await admin("/admin/invitations", { libelle })).json();
  const act = await (await appeler("/auth/activer", { code: inv.code })).json();
  return { jeton: act.jeton, client: inv.client };
}
const IA = { model: "gemini-3.6-flash", messages: [{ role: "user", parts: [{ text: "Idée de dîner ?" }] }], systemPrompt: "Consigne", maxTokens: 700 };
const jour = (n) => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + n * 864e5));
const formule = (client, f, appli_jusqu) => admin("/admin/clients/formule", { client, formule: f, appli_jusqu });

test("formule non renseignée : accès inchangé", async () => {
  const c = await clientActive();
  assert.equal((await appeler("/ai", IA, { jeton: c.jeton })).status, 200);
});

test("suivi hebdomadaire : l'appli répond pour chaque formule", async () => {
  for (const f of ["hebdo3", "hebdo6", "hebdo12", "autonome90", "cap90", "cap365"]) {
    const c = await clientActive("Client " + f);
    assert.equal((await formule(c.client, f)).status, 200);
    assert.equal((await appeler("/ai", IA, { jeton: c.jeton })).status, 200, f);
  }
});

test("autres offres : plateforme seulement (403 « formule-plateforme »), sauf appli maintenue jusqu'à une date", async () => {
  for (const f of ["mensuel", "enligne", "elan", "declic", "base30", "analyse", "pack3", "pack5", "pack10"]) {
    const c = await clientActive("Client " + f);
    await formule(c.client, f);
    const r = await appeler("/ai", IA, { jeton: c.jeton });
    assert.equal(r.status, 403, f);
    assert.equal((await r.json()).error, "formule-plateforme");
    assert.equal((await appeler("/presence", { derniereSaisie: "2026-12-12" }, { jeton: c.jeton })).status, 403, f + " /presence");
  }
  const c = await clientActive("Mensuelle actuelle");
  await formule(c.client, "mensuel", jour(0));
  assert.equal((await appeler("/ai", IA, { jeton: c.jeton })).status, 200, "maintenue jusqu'à aujourd'hui inclus");
  await formule(c.client, "mensuel", jour(-1));
  assert.equal((await appeler("/ai", IA, { jeton: c.jeton })).status, 403, "période terminée");
});

test("admin : formule et date contrôlées, liste des clients avec formule", async () => {
  const c = await clientActive();
  assert.equal((await formule(c.client, "premium-gratuit")).status, 400);
  assert.equal((await formule(c.client, "mensuel", "31/12/2026")).status, 400);
  assert.equal((await formule("inconnu", "mensuel")).status, 404);
  const ok = await (await formule(c.client, "enligne", "2026-12-31")).json();
  assert.equal(ok.formule, "enligne");
  const l = await (await admin("/admin/clients", {})).json();
  assert.equal(l.clients[0].formule, "enligne"); assert.equal(l.clients[0].appli_jusqu, "2026-12-31");
  assert.equal((await appeler("/admin/clients/formule", { client: c.client, formule: "hebdo3" }, { jeton: c.jeton, origine: null })).status !== 200, true, "un client ne change pas sa formule");
});

test("Espace coach : la liste des formules est celle du proxy", async () => {
  const { readFileSync } = await import("node:fs");
  const { FORMULES_CLIENT } = await import("../app/src/lib/espace-coach.js");
  const proxy = readFileSync(new URL("../worker/coach-neiram-proxy.js", import.meta.url), "utf8");
  const liste = (nom) => JSON.parse(proxy.match(new RegExp("const " + nom + " = (\\[[^\\]]*\\]);"))[1]);
  assert.deepEqual(FORMULES_CLIENT.filter((f) => f.id && f.appli).map((f) => f.id), liste("FORMULES_APPLI"));
  assert.deepEqual(FORMULES_CLIENT.filter((f) => f.id && !f.appli).map((f) => f.id), liste("FORMULES_PLATEFORME"));
});

test("fin d'engagement : appli ouverte jusqu'au dernier jour inclus, bloquée le lendemain (« suivi-termine ») ; sans date : aucune coupure", async () => {
  const c = await clientActive("Hebdo fin");
  await admin("/admin/clients/formule", { client: c.client, formule: "hebdo3", fin_acces: jour(0) });
  assert.equal((await appeler("/ai", IA, { jeton: c.jeton })).status, 200);
  await admin("/admin/clients/formule", { client: c.client, formule: "hebdo3", fin_acces: jour(-1) });
  const r = await appeler("/ai", IA, { jeton: c.jeton });
  assert.equal(r.status, 403); assert.equal((await r.json()).error, "suivi-termine");
  assert.equal((await appeler("/presence", { derniereSaisie: "2026-12-12" }, { jeton: c.jeton })).status, 403);
  await admin("/admin/clients/formule", { client: c.client, formule: "hebdo3" });
  assert.equal((await appeler("/ai", IA, { jeton: c.jeton })).status, 200, "date effacée : rien n'est coupé");
  assert.equal((await admin("/admin/clients/formule", { client: c.client, formule: "hebdo3", fin_acces: "demain" })).status, 400);
});
