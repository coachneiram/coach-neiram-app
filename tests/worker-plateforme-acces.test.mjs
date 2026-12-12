/**
 * Proxy : code appli créé par la plateforme Coach Neiram OS (12/12/2026), par la liaison de service « APPLI »
 * (worker/entree.js → PlateformeEntrypoint). Aucune route publique, aucun secret ; seuls les clients créés par la
 * plateforme (plateforme_ref) sont touchés ; révocation automatique après la fin d'accès.
 */

import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fauxD1 } from "./faux-d1.mjs";

globalThis.__COACH_TEST__ = globalThis.__COACH_TEST__ || {};
const { default: worker, plateformeAcces, plateformeRevoquer, revoquerFinsPlateforme } = await import("../worker/coach-neiram-proxy.js");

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

const requete = (chemin, corps, { jeton, origine = ORIGINE } = {}) => {
  const h = { "Content-Type": "application/json" };
  if (origine) h.Origin = origine;
  if (jeton) h.Authorization = "Bearer " + jeton;
  return new Request("https://proxy.test" + chemin, { method: "POST", headers: h, body: JSON.stringify(corps ?? {}) });
};
const appeler = (chemin, corps, opts) => worker.fetch(requete(chemin, corps, opts), env);
const admin = (chemin, corps) => appeler(chemin, corps, { jeton: ADMIN, origine: null });
const IA = { model: "gemini-3.6-flash", messages: [{ role: "user", parts: [{ text: "Idée ?" }] }], systemPrompt: "C", maxTokens: 100 };
const jour = (n) => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + n * 864e5));

test("formule hebdo : code créé une seule fois, activable dans l'appli, formule et fin posées", async () => {
  const r = await plateformeAcces(env, { ref: "membre-1", libelle: "Nadia N.", formule: "hebdo3", fin: jour(90), creer: true });
  assert.equal(r.ok, true); assert.equal(r.cree, true); assert.match(r.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const act = await (await appeler("/auth/activer", { code: r.code })).json();
  assert.ok(act.jeton, "code accepté par l'appli");
  assert.equal((await appeler("/ai", IA, { jeton: act.jeton })).status, 200);
  const bis = await plateformeAcces(env, { ref: "membre-1", libelle: "Nadia N.", formule: "hebdo3", fin: jour(120), creer: true });
  assert.equal(bis.cree, false); assert.equal(bis.code, undefined, "jamais de second code pour le même membre");
  const liste = await (await admin("/admin/clients", {})).json();
  assert.equal(liste.clients.length, 1); assert.equal(liste.clients[0].fin_acces, jour(120));
});

test("aucune création hors suivi hebdomadaire, sans demande, ou pour un accès déjà terminé", async () => {
  for (const f of ["mensuel", "enligne", "acces-plateforme", "pack3"]) assert.equal((await plateformeAcces(env, { ref: "m-" + f, libelle: "A B.", formule: f, fin: jour(30), creer: true })).cree, false, f);
  assert.equal((await plateformeAcces(env, { ref: "m-x", libelle: "A B.", formule: "hebdo3", fin: jour(30) })).cree, false, "sans creer");
  assert.equal((await plateformeAcces(env, { ref: "m-y", libelle: "A B.", formule: "hebdo3", fin: jour(-1), creer: true })).cree, false, "fin passée");
  assert.equal((await (await admin("/admin/clients", {})).json()).clients.length, 0);
});

test("entrées refusées : référence, formule, date, libellé", async () => {
  assert.equal((await plateformeAcces(env, { ref: "x' OR 1=1 --", formule: "hebdo3", creer: true, libelle: "A" })).erreur, "ref-invalide");
  assert.equal((await plateformeAcces(env, { ref: "m1", formule: "HEBDO;DROP", creer: true, libelle: "A" })).erreur, "formule-invalide");
  assert.equal((await plateformeAcces(env, { ref: "m1", formule: "hebdo3", fin: "demain", creer: true, libelle: "A" })).erreur, "date-invalide");
  assert.equal((await plateformeAcces(env, { ref: "m1", formule: "hebdo3", fin: jour(10), creer: true, libelle: "<script>" })).erreur, "libelle-invalide");
});

test("passage à une formule sans appli : l'appli se ferme (formule mise à jour), sans toucher aux autres clients", async () => {
  const inv = await (await admin("/admin/invitations", { libelle: "Manuel M." })).json(); // client créé par le coach
  const r = await plateformeAcces(env, { ref: "membre-2", libelle: "Paul P.", formule: "hebdo6", fin: jour(180), creer: true });
  const act = await (await appeler("/auth/activer", { code: r.code })).json();
  await plateformeAcces(env, { ref: "membre-2", formule: "mensuel", fin: jour(90) });
  assert.equal((await appeler("/ai", IA, { jeton: act.jeton })).status, 403, "appli réservée au suivi hebdomadaire");
  // La plateforme ne peut ni modifier ni révoquer un client du coach (aucune ref) : elle ne le connaît pas.
  assert.equal((await plateformeRevoquer(env, { ref: inv.client })).revoques, 0);
  const c = (await (await admin("/admin/clients", {})).json()).clients.find((x) => x.id === inv.client);
  assert.equal(c.revoque_le, null); assert.equal(c.formule, null);
});

test("fin d'accès : appli bloquée le lendemain, puis client révoqué par la tâche planifiée ; renouvellement = nouveau code", async () => {
  const r = await plateformeAcces(env, { ref: "membre-3", libelle: "Lea L.", formule: "hebdo3", fin: jour(5), creer: true });
  const act = await (await appeler("/auth/activer", { code: r.code })).json();
  assert.equal(await revoquerFinsPlateforme(env), 0, "pas avant la fin");
  await plateformeAcces(env, { ref: "membre-3", formule: "hebdo3", fin: jour(-1) });
  assert.equal((await appeler("/ai", IA, { jeton: act.jeton })).status, 403, "bloquée dès le lendemain de la fin");
  assert.equal(await revoquerFinsPlateforme(env), 1);
  assert.equal((await appeler("/ai", IA, { jeton: act.jeton })).status, 401, "jeton révoqué");
  const re = await plateformeAcces(env, { ref: "membre-3", libelle: "Lea L.", formule: "hebdo3", fin: jour(90), creer: true });
  assert.equal(re.cree, true, "nouveau code après une révocation");
});

test("révocation par la plateforme : jetons coupés et invitation non utilisée expirée", async () => {
  const r = await plateformeAcces(env, { ref: "membre-4", libelle: "Tom T.", formule: "hebdo12", fin: jour(365), creer: true });
  assert.equal((await plateformeRevoquer(env, { ref: "membre-4" })).revoques, 1);
  assert.equal((await appeler("/auth/activer", { code: r.code })).status >= 400, true, "code inutilisable après révocation");
});

test("entrée de service : déclarée dans entree.js, main du déploiement, aucune route publique", () => {
  const e = readFileSync(new URL("../worker/entree.js", import.meta.url), "utf8");
  assert.match(e, /class PlateformeEntrypoint extends WorkerEntrypoint/);
  assert.match(e, /export default proxy/);
  assert.match(readFileSync(new URL("../worker/wrangler.toml", import.meta.url), "utf8"), /^main = "entree\.js"/m);
  const p = readFileSync(new URL("../worker/coach-neiram-proxy.js", import.meta.url), "utf8");
  assert.doesNotMatch(p, /pathname === "\/plateforme/, "aucune route HTTP vers ces opérations");
});
