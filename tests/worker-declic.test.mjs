/**
 * Carte cadeau DÉCLIC côté Worker (4 décembre 2026) : 30 jours à partir de
 * la 1re activation, fixés à l'heure du serveur ; un seul appareil ;
 * fin d'accès sur toutes les routes ; routes du coach ; compteur de
 * séances et alerte « alerte_declic_fin » (8e séance, J+21) ; et surtout,
 * AUCUN changement pour les clients existants (présentiel, en ligne).
 */

import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { fauxD1 } from "./faux-d1.mjs";

globalThis.__COACH_TEST__ = globalThis.__COACH_TEST__ || {};
const { default: worker } = await import("../worker/coach-neiram-proxy.js");
const T = globalThis.__COACH_TEST__;

const JOUR = 86400000;
const ADMIN = "secret-admin-de-test-0123456789abcdef";
const dateReelle = Date.now;
const fetchReel = globalThis.fetch;
let maintenant;
let env;
let script; // événements reçus par le « script Google »

beforeEach(() => {
  maintenant = Date.parse("2026-12-04T10:00:00Z");
  Date.now = () => maintenant;
  env = {
    GEMINI_API_KEY: "cle-de-test",
    ADMIN_SECRET: ADMIN,
    COACH_SYNC_URL: "https://script.google.com/macros/s/FAUX/exec",
    COACH_SYNC_SECRET: "secret-de-test",
    DB: fauxD1()
  };
  script = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://script.google.com/")) {
      const env2 = JSON.parse(init.body);
      script.push(JSON.parse(env2.charge));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    if (u.includes("generativelanguage.googleapis.com")) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }), { status: 200 });
    return new Response("{}", { status: 404 });
  };
});
afterEach(() => {
  Date.now = dateReelle;
  globalThis.fetch = fetchReel;
});

const origine = { "Content-Type": "application/json", Origin: "https://coachneiram.github.io" };
const post = (chemin, corps, entetes = {}) => worker.fetch(new Request("https://proxy.test" + chemin, { method: "POST", headers: { ...origine, ...entetes }, body: JSON.stringify(corps) }), env);
const get = (chemin, jeton) => worker.fetch(new Request("https://proxy.test" + chemin, { headers: { Origin: "https://coachneiram.github.io", ...(jeton ? { Authorization: "Bearer " + jeton } : {}) } }), env);
const admin = async (chemin, corps = {}) => (await post("/admin/declic/" + chemin, corps, { Authorization: "Bearer " + ADMIN })).json();
const activer = async (code, appareil = "telephone-un-0001") => {
  const r = await post("/acces/declic", { code, appareil });
  return { statut: r.status, corps: await r.json() };
};
const verifier = (jeton, appareil = "telephone-un-0001") => get("/acces/verifier?device=" + appareil, jeton);
const ia = (jeton) => post("/ai", { model: "gemini-3.6-flash", messages: [{ role: "user", parts: [{ text: "salut" }] }] }, { Authorization: "Bearer " + jeton });
const pointer = (jeton, date, type = "declic") => post("/coach-sync", { type, date, dureeMin: 50, rpe: 6, note: "ok", message: "Séance" }, { Authorization: "Bearer " + jeton });

async function clientClassique(libelle = "Client P.") {
  const inv = await (await post("/admin/invitations", { libelle }, { Authorization: "Bearer " + ADMIN })).json();
  const act = await (await post("/auth/activer", { code: inv.code })).json();
  return act.jeton;
}

describe("création et activation", () => {
  test("le coach crée un code DECLIC-XXXXXX ; il n'est jamais gardé en clair", async () => {
    const c = await admin("creer", { libelle: "Julie D." });
    assert.equal(c.ok, true);
    assert.match(c.code, /^DECLIC-[A-HJ-NP-Z2-9]{6}$/);
    const lignes = env.DB.sqlite.prepare("SELECT * FROM declic").all();
    assert.equal(lignes.length, 1);
    assert.ok(!JSON.stringify(lignes).includes(c.code.slice(7)));
    assert.equal(lignes[0].active_le, null);
  });

  test("a. code neuf : 30 jours restants, dates fixées à la 1re activation", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    const a = await activer(code);
    assert.equal(a.statut, 200);
    assert.equal(a.corps.type, "declic");
    assert.equal(a.corps.jours_restants, 30);
    assert.equal(a.corps.expires_at, new Date(maintenant + 30 * JOUR).toISOString());
    const v = await (await verifier(a.corps.jeton)).json();
    assert.deepEqual([v.valide, v.type, v.jours_restants], [true, "declic", 30]);
  });

  test("code mal formé, inconnu, appareil absent : refusés ; casse et tirets tolérés", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    assert.equal((await activer("DECLIC-12")).statut, 400);
    assert.equal((await activer("DECLIC-ZZZZZZ")).statut, 400);
    assert.equal((await activer(code, "x")).statut, 400);
    assert.equal((await activer(code.toLowerCase().replace("-", " "))).statut, 200);
  });

  test("b. et d. les dates ne bougent jamais : réactiver 12 jours plus tard (données effacées) garde la même fin", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    const premiere = await activer(code);
    maintenant += 12 * JOUR;
    const seconde = await activer(code);
    assert.equal(seconde.corps.expires_at, premiere.corps.expires_at);
    assert.equal(seconde.corps.jours_restants, 18);
  });
});

describe("fin d'accès (heure du serveur)", () => {
  test("c. et d. date de fin passée : vérification, IA et pointage en 403 ; réactivation refusée", async () => {
    const { code, client } = await admin("creer", { libelle: "Julie D." });
    const { corps } = await activer(code);
    assert.equal((await verifier(corps.jeton)).status, 200);
    env.DB.sqlite.prepare("UPDATE declic SET expire_le = ? WHERE client_id = ?").run(maintenant - 1000, client);
    const v = await verifier(corps.jeton);
    assert.equal(v.status, 403);
    assert.equal((await v.json()).erreur, "acces_expire");
    assert.equal((await ia(corps.jeton)).status, 403);
    assert.equal((await pointer(corps.jeton, "2026-12-04")).status, 403);
    const re = await activer(code, "nouveau-telephone-02");
    assert.equal(re.statut, 403);
    assert.equal(re.corps.erreur, "acces_expire");
  });

  test("le 31e jour, l'accès s'arrête de lui-même", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    const { corps } = await activer(code);
    maintenant += 29 * JOUR;
    assert.equal((await (await verifier(corps.jeton)).json()).jours_restants, 1);
    maintenant += JOUR + 1;
    assert.equal((await verifier(corps.jeton)).status, 403);
    await T.tacheDeclic(env, maintenant);
    assert.equal(env.DB.sqlite.prepare("SELECT statut FROM declic").get().statut, "expire");
  });
});

describe("un seul appareil", () => {
  test("e. même code sur un 2e téléphone : le 1er est déconnecté", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    const un = await activer(code, "telephone-un-0001");
    const deux = await activer(code, "telephone-deux-0002");
    assert.equal(deux.statut, 200);
    assert.equal((await verifier(un.corps.jeton, "telephone-un-0001")).status, 401);
    assert.equal((await ia(un.corps.jeton)).status, 401);
    assert.equal((await verifier(deux.corps.jeton, "telephone-deux-0002")).status, 200);
    assert.equal((await verifier(deux.corps.jeton, "telephone-un-0001")).status, 409, "identifiant d'appareil qui ne correspond plus");
  });
});

describe("compteur et alertes du coach", () => {
  test("f. 8 séances pointées (une par jour) → une seule alerte_declic_fin ; doublons du jour ignorés", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    const { corps } = await activer(code);
    for (let k = 0; k < 8; k++) {
      const date = `2026-12-${String(5 + k).padStart(2, "0")}`;
      maintenant = Date.parse(date + "T17:00:00Z");
      assert.equal((await pointer(corps.jeton, date)).status, 200);
    }
    await pointer(corps.jeton, "2026-12-12");
    await pointer(corps.jeton, "2026-12-14");
    const ligne = env.DB.sqlite.prepare("SELECT seances, fin_8_le FROM declic").get();
    assert.equal(ligne.seances, 8);
    assert.ok(ligne.fin_8_le);
    const alertes = script.filter((e) => e.type === "alerte_declic_fin");
    assert.equal(alertes.length, 1);
    assert.equal(alertes[0].client, "Julie D.");
    assert.match(alertes[0].message, /8\/8/);
    assert.ok(script.filter((e) => e.type === "declic").every((e) => e.client === "Julie D." && e.dureeMin === 50 && e.rpe === 6));
    const v = await (await verifier(corps.jeton)).json();
    assert.equal(v.seances, 8);
  });

  test("J+21 : une alerte, une seule fois ; le script en panne la fait retenter", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    await activer(code);
    maintenant += 20 * JOUR;
    await T.tacheDeclic(env, maintenant);
    assert.equal(script.length, 0);
    maintenant += JOUR;
    const fetchOk = globalThis.fetch;
    globalThis.fetch = async () => new Response("{}", { status: 500 });
    await T.tacheDeclic(env, maintenant);
    assert.equal(env.DB.sqlite.prepare("SELECT fin_j21_le FROM declic").get().fin_j21_le, null, "réservation libérée");
    globalThis.fetch = fetchOk;
    await T.tacheDeclic(env, maintenant);
    await T.tacheDeclic(env, maintenant + 15 * 60000);
    const alertes = script.filter((e) => e.type === "alerte_declic_fin");
    assert.equal(alertes.length, 1);
    assert.match(alertes[0].message, /J\+21/);
  });

  test("un téléphone ne peut ni fabriquer une alerte_declic_fin ni pointer « declic » sans carte", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    const { corps } = await activer(code);
    assert.equal((await pointer(corps.jeton, "2026-12-04", "alerte_declic_fin")).status, 400);
    assert.equal((await pointer(corps.jeton, "2026-12-04", "semaine_difficile")).status, 403, "client DÉCLIC : seulement son pointage");
    const classique = await clientClassique();
    assert.equal((await pointer(classique, "2026-12-04")).status, 403);
  });
});

describe("routes du coach", () => {
  test("secret obligatoire", async () => {
    const r = await post("/admin/declic/creer", { libelle: "X" }, { Authorization: "Bearer faux" });
    assert.equal(r.status, 401);
  });

  test("liste, prolongation (exception), fin forcée", async () => {
    const { code, client } = await admin("creer", { libelle: "Julie D." });
    assert.equal((await admin("prolonger", { client, jours: 7 })).error, "pas-encore-activee");
    const { corps } = await activer(code);
    let liste = (await admin("liste")).cartes;
    assert.equal(liste[0].statut, "actif");
    assert.equal(liste[0].jours_restants, 30);
    const p = await admin("prolonger", { client, jours: 7 });
    assert.equal(p.jours_restants, 37);
    assert.equal((await admin("prolonger", { client, jours: 0 })).error, "jours-invalides");
    await admin("fin", { client });
    assert.equal((await verifier(corps.jeton)).status, 403);
    liste = (await admin("liste")).cartes;
    assert.equal(liste[0].statut, "expire");
    // Une carte expirée prolongée repart d'aujourd'hui.
    const p2 = await admin("prolonger", { client, jours: 3 });
    assert.equal(p2.jours_restants, 3);
    assert.equal((await verifier(corps.jeton)).status, 200);
  });

  test("g. conversion en « en_ligne » : accès complet, même fiche, plus de date de fin", async () => {
    const { code, client } = await admin("creer", { libelle: "Julie D." });
    const { corps } = await activer(code);
    await pointer(corps.jeton, "2026-12-05");
    await admin("fin", { client });
    assert.equal((await ia(corps.jeton)).status, 403);
    assert.equal((await admin("convertir", { client, type: "en_ligne" })).type, "en_ligne");
    assert.equal((await admin("convertir", { client, type: "pirate" })).error, "type-invalide");
    const v = await (await verifier(corps.jeton)).json();
    assert.deepEqual([v.valide, v.type, v.seances], [true, "en_ligne", 1]);
    assert.equal((await ia(corps.jeton)).status, 200);
    assert.equal((await pointer(corps.jeton, "2026-12-06", "pointage")).status, 200, "pointages normaux");
    maintenant += 90 * JOUR;
    assert.equal((await ia(corps.jeton)).status, 200, "plus jamais d'expiration");
    assert.equal(env.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM clients").get().n, 1, "même fiche client");
  });

  test("révoquer un client efface sa carte", async () => {
    const { client } = await admin("creer", { libelle: "Julie D." });
    await post("/admin/revoquer", { client }, { Authorization: "Bearer " + ADMIN });
    assert.equal(env.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM declic").get().n, 0);
  });
});

describe("h. périmètre strict : clients présentiel et en ligne inchangés", () => {
  test("un client existant : IA, pointage et absence de date de fin, comme avant", async () => {
    const jeton = await clientClassique();
    assert.equal((await ia(jeton)).status, 200);
    assert.equal((await pointer(jeton, "2026-12-04", "pointage")).status, 200);
    assert.equal((await verifier(jeton)).status, 404, "l'application ne lui demande rien");
    maintenant += 400 * JOUR;
    assert.equal((await ia(jeton)).status, 200);
    assert.equal(script.filter((e) => e.type === "alerte_declic_fin").length, 0);
    await T.tacheDeclic(env, maintenant);
    assert.equal(script.filter((e) => e.type === "alerte_declic_fin").length, 0);
  });

  test("un code d'invitation classique ne passe pas par DÉCLIC, et inversement", async () => {
    const inv = await (await post("/admin/invitations", { libelle: "Client P." }, { Authorization: "Bearer " + ADMIN })).json();
    assert.equal((await activer(inv.code)).statut, 400);
    const { code } = await admin("creer", { libelle: "Julie D." });
    assert.equal((await post("/auth/activer", { code })).status, 400);
  });
});

describe("revue de sécurité du 4 décembre 2026", () => {
  test("conversion : le code de la carte ne sert plus (le client garde son jeton)", async () => {
    const { code, client } = await admin("creer", { libelle: "Julie D." });
    const { corps } = await activer(code);
    assert.equal((await admin("convertir", { client, type: "en_ligne" })).ok, true);
    const vol = await activer(code, "telephone-offreur-01");
    assert.equal(vol.statut, 400);
    assert.equal(vol.corps.error, "code-invalide");
    assert.equal((await verifier(corps.jeton)).status, 200, "la cliente n'est pas déconnectée");
  });

  test("un code ne se partage pas : 5 activations au plus", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    for (let k = 0; k < 5; k++) assert.equal((await activer(code, "telephone-num-000" + k)).statut, 200);
    const sixieme = await activer(code, "telephone-num-0009");
    assert.equal(sixieme.statut, 429);
    assert.equal(sixieme.corps.error, "activations-epuisees");
  });

  test("compteur : alterner deux dates ne le gonfle pas ; dates hors de la carte ignorées", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    const { corps } = await activer(code);
    for (let k = 0; k < 8; k++) await pointer(corps.jeton, k % 2 ? "2026-12-04" : "2026-12-05");
    await pointer(corps.jeton, "2004-01-01");
    await pointer(corps.jeton, "2027-06-01");
    assert.equal(env.DB.sqlite.prepare("SELECT seances FROM declic").get().seances, 2);
    assert.equal(script.filter((e) => e.type === "alerte_declic_fin").length, 0);
  });

  test("carte DÉCLIC : ni IA, ni défis, ni communauté, ni présence", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    const { corps } = await activer(code);
    const auth = { Authorization: "Bearer " + corps.jeton };
    assert.equal((await ia(corps.jeton)).status, 403);
    assert.equal((await post("/defis/creer", { titre: "x" }, auth)).status, 403);
    assert.equal((await post("/communaute/etat", {}, auth)).status, 403);
    assert.equal((await post("/presence", { derniereSaisie: "2026-12-04" }, auth)).status, 403);
  });

  test("J+21 : pas d'alerte pour une carte déjà terminée par le coach ; jours restants exacts", async () => {
    const a = await admin("creer", { libelle: "Julie D." });
    await activer(a.code);
    await admin("fin", { client: a.client });
    const b = await admin("creer", { libelle: "Paul B." });
    await activer(b.code, "telephone-paul-001");
    await admin("prolonger", { client: b.client, jours: 5 });
    maintenant += 21 * JOUR + 1000;
    await T.tacheDeclic(env, maintenant);
    const alertes = script.filter((e) => e.type === "alerte_declic_fin");
    assert.equal(alertes.length, 1);
    assert.equal(alertes[0].client, "Paul B.");
    assert.match(alertes[0].message, /Fin d'accès dans 14 jours/);
  });
});

describe("revue croisée du 4 décembre 2026", () => {
  test("prolongation plafonnée à 60 jours après la 1re activation", async () => {
    const { code, client } = await admin("creer", { libelle: "Julie D." });
    await activer(code);
    const debut = maintenant;
    const p1 = await admin("prolonger", { client, jours: 60 });
    assert.equal(Date.parse(p1.expires_at), debut + 60 * JOUR, "30 + 60 ramené au terme de 60 jours");
    const p2 = await admin("prolonger", { client, jours: 7 });
    assert.equal(p2.error, "prolongation-max");
  });

  test("plafond par adresse IP propre aux cartes : les invitations des clients ne sont pas touchées", async () => {
    for (let k = 0; k < 12; k++) await activer("DECLIC-ZZZZZ" + "ABCDEFGHJKLM"[k], "telephone-test-" + String(k).padStart(4, "0"));
    const inv = await (await post("/admin/invitations", { libelle: "Paul P." }, { Authorization: "Bearer " + ADMIN })).json();
    const r = await post("/auth/activer", { code: inv.code });
    assert.equal(r.status, 200, "un client ordinaire s'active malgré le balayage DÉCLIC");
  });

  test("la vérification donne l'heure du serveur", async () => {
    const { code } = await admin("creer", { libelle: "Julie D." });
    const { corps } = await activer(code);
    const v = await (await verifier(corps.jeton)).json();
    assert.equal(Date.parse(v.maintenant), maintenant);
  });
});
