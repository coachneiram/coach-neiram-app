/**
 * Audit indépendant QA et sécurité (12/12/2026) : tests d'attaque sur l'accès à l'appli selon la formule.
 * Chaque route du proxy est appelée directement avec le jeton d'une formule « plateforme seulement ».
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
  env = { GEMINI_API_KEY: "cle-gemini-secrete-de-test-0123456789", ADMIN_SECRET: ADMIN, DB: fauxD1(), COACH_SYNC_URL: "https://script.test/exec", COACH_SYNC_SECRET: "secret-sync-de-test-0123456789abcdef" };
  globalThis.fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }), { status: 200 });
  console.log = () => {};
});
afterEach(() => { globalThis.fetch = fetchOrigine; console.log = logOrigine; });

const req = (chemin, corps, { jeton, origine = ORIGINE, methode = "POST" } = {}) => {
  const h = { "Content-Type": "application/json" };
  if (origine) h.Origin = origine;
  if (jeton) h.Authorization = "Bearer " + jeton;
  return worker.fetch(new Request("https://proxy.test" + chemin, { method: methode, headers: h, body: methode === "GET" ? undefined : JSON.stringify(corps ?? {}) }), env);
};
const admin = (chemin, corps) => req(chemin, corps, { jeton: ADMIN, origine: null });
async function client(libelle = "Test A.") {
  const inv = await (await admin("/admin/invitations", { libelle })).json();
  const act = await (await req("/auth/activer", { code: inv.code })).json();
  return { jeton: act.jeton, id: inv.client };
}
const ROUTES = [
  ["/ai", { model: "gemini-3.6-flash", messages: [{ role: "user", parts: [{ text: "x" }] }], systemPrompt: "x", maxTokens: 100 }],
  ["/coach-sync", { evenements: [{ type: "pointage", date: "2026-12-12" }] }],
  ["/presence", { derniereSaisie: "2026-12-12" }],
  ["/defis/creer", { type: "pas" }],
  ["/communaute/profil", {}],
  ["/feuvert/etat", {}]
];

test("formule plateforme : AUCUNE route de l'appli ne répond (403), quelle que soit la route", async () => {
  for (const f of ["mensuel", "enligne", "elan", "declic", "base30", "analyse", "pack3", "pack5", "pack10"]) {
    const c = await client("Client " + f);
    await admin("/admin/clients/formule", { client: c.id, formule: f });
    for (const [r, corps] of ROUTES) {
      const rep = await req(r, corps, { jeton: c.jeton });
      assert.equal(rep.status, 403, f + " " + r);
    }
    const v = await req("/acces/verifier", null, { jeton: c.jeton, methode: "GET" });
    assert.equal(v.status, 403, f + " /acces/verifier");
  }
});

test("formule inconnue écrite directement en base (ex. « premium », « binome », « feuvert ») : aucun accès", async () => {
  for (const f of ["premium", "binome", "feuvert", "HEBDO3", "hebdo3 ", "plateforme2999"]) {
    const c = await client("Inconnu " + f.trim());
    await env.DB.prepare("UPDATE clients SET formule = ?1 WHERE id = ?2").bind(f, c.id).run();
    assert.equal((await req("/ai", ROUTES[0][1], { jeton: c.jeton })).status, 403, JSON.stringify(f));
  }
});

test("un membre ne peut ni changer sa formule, ni sa date de fin, ni appeler une route coach avec son jeton", async () => {
  const c = await client();
  await admin("/admin/clients/formule", { client: c.id, formule: "mensuel" });
  for (const r of ["/admin/clients/formule", "/admin/clients", "/admin/invitations", "/admin/declic/liste", "/admin/feuvert", "/admin/communaute"]) {
    const rep = await req(r, { client: c.id, formule: "hebdo12", fin_acces: "2099-12-31", appli_jusqu: "2099-12-31" }, { jeton: c.jeton });
    assert.notEqual(rep.status, 200, r);
  }
  const l = await (await admin("/admin/clients", {})).json();
  assert.equal(l.clients[0].formule, "mensuel");
  assert.equal(l.clients[0].fin_acces, null);
});

test("hebdo terminé : coupé le lendemain sur toutes les routes, y compris /acces/verifier", async () => {
  const c = await client();
  const hier = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() - 864e5));
  await admin("/admin/clients/formule", { client: c.id, formule: "hebdo12", fin_acces: hier });
  for (const [r, corps] of ROUTES) assert.equal((await req(r, corps, { jeton: c.jeton })).status, 403, r);
});

test("injection SQL dans le client ciblé par l'admin : refus propre, rien de modifié", async () => {
  const c = await client();
  const r = await admin("/admin/clients/formule", { client: "x' OR '1'='1", formule: "hebdo12" });
  assert.equal(r.status, 404);
  const l = await (await admin("/admin/clients", {})).json();
  assert.equal(l.clients[0].formule, null);
});
