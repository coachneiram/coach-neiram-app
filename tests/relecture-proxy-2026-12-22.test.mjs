/** Relecture de securite du proxy (22/12/2026) : une personne ne coupe plus un service aux autres ; moderation, codes et fiches uniques. */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { fauxD1 } from "./faux-d1.mjs";

globalThis.__COACH_TEST__ = globalThis.__COACH_TEST__ || {};
const { default: worker, plateformeAcces } = await import("../worker/coach-neiram-proxy.js");
const { verifierCarteDeclic, activerCodeDeclic } = await import("../app/src/lib/carte-declic.js");
const ADMIN = "admin-secret-de-test-0123456789-abcdef";
const b64 = (u) => Buffer.from(u).toString("base64url");
let env, sortants;
const fetchOrigine = globalThis.fetch, logOrigine = console.log, heure = Date.now;
beforeEach(() => {
  const kv = new Map();
  sortants = [];
  env = {
    ADMIN_SECRET: ADMIN, PEXELS_API_KEY: "cle-pexels-de-test-0123456789", DB: fauxD1(),
    PUSH_KV: {
      get: async (k, t) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null), put: async (k, v) => void kv.set(k, v), delete: async (k) => void kv.delete(k),
      list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true })
    }
  };
  globalThis.fetch = async (u) => { sortants.push(String(u)); return new Response(JSON.stringify({ photos: [{ id: 1, photographer: "p", src: { original: "https://images.pexels.com/photos/1/a.jpeg" } }] }), { status: 201 }); };
  console.log = () => {};
});
afterEach(() => { globalThis.fetch = fetchOrigine; console.log = logOrigine; Date.now = heure; });
const appeler = async (chemin, corps, { jeton, ip = "1.1.1.1" } = {}) => {
  const r = await worker.fetch(new Request("https://proxy.test" + chemin, {
    method: "POST", body: JSON.stringify(corps),
    headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", "CF-Connecting-IP": ip, ...(jeton ? { Authorization: "Bearer " + jeton } : {}) }
  }), env);
  return { status: r.status, d: await r.json().catch(() => ({})) };
};
const admin = async (chemin, corps) => (await appeler(chemin, corps, { jeton: ADMIN })).d;
const client = async (libelle) => { const i = await admin("/admin/invitations", { libelle }); return { id: i.client, jeton: (await appeler("/auth/activer", { code: i.code })).d.jeton }; };

test("push : cles invalides refusees ; une fiche illisible n'arrete pas les rappels des autres", async () => {
  const paire = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const keys = { p256dh: b64(await crypto.subtle.exportKey("raw", paire.publicKey)), auth: b64(new Uint8Array(16)) };
  const t = Date.now(), rappels = [{ quand: t + 60000, titre: "Créneau", texte: "x" }];
  const ab = (n, k = keys) => ({ abonnement: { endpoint: "https://fcm.googleapis.com/fcm/send/" + n, keys: k }, rappels });
  assert.equal((await appeler("/push/abonner", ab("faux", { p256dh: "AAAA", auth: "AAAA" }))).status, 400);
  assert.equal((await appeler("/push/abonner", ab("bon"))).status, 200);
  // Bonne forme mais point hors courbe : accepte a l'entree, oublie a l'envoi
  assert.equal((await appeler("/push/abonner", ab("courbe", { ...keys, p256dh: "B" + "A".repeat(86) }))).status, 200);
  await env.PUSH_KV.put("ab:0", JSON.stringify({ abonnement: null, rappels }));
  Date.now = () => t + 5 * 60000;
  await worker.scheduled({}, env, {});
  assert.deepEqual(sortants.filter((u) => u.includes("fcm")), ["https://fcm.googleapis.com/fcm/send/bon"]);
});

test("activation : des codes faux en masse ne bloquent pas un vrai code", async () => {
  const { code } = await admin("/admin/invitations", { libelle: "Test A" });
  let dernier;
  for (let r = 0; r < 31; r++) for (let i = 0; i < 10; i++) dernier = await appeler("/auth/activer", { code: "AAAAAAAA" }, { ip: "2001:db8:1:" + r.toString(16) + "::1" });
  assert.equal(dernier.status, 429, "le balayage est toujours freine");
  assert.equal((await appeler("/auth/activer", { code }, { ip: "9.9.9.9" })).status, 200);
});

test("nouveau code : l'ancien, jamais utilise, ne s'active plus", async () => {
  const a = await admin("/admin/invitations", { libelle: "Test B" }), b = await admin("/admin/invitations", { client: a.client });
  assert.equal((await appeler("/auth/activer", { code: a.code })).status, 400);
  assert.equal((await appeler("/auth/activer", { code: b.code })).status, 200);
});

test("communaute : supprimer puis recreer un profil masque ne le demasque pas ; « afficher » le rouvre", async () => {
  const x = await client("Test C"), y = await client("Test D");
  const publier = (c, pseudo) => appeler("/communaute/profil", { accord: true, pseudo, stats: { seances_mois: 20 } }, { jeton: c.jeton });
  const visibles = async () => (await appeler("/communaute/classement", { categorie: "seances_mois" }, { jeton: y.jeton })).d.lignes.map((l) => l.pseudo).sort();
  await publier(x, "Zorglub"); await publier(y, "Marcel");
  await admin("/admin/communaute", { action: "masquer", cible: "Zorglub" });
  await appeler("/communaute/supprimer", {}, { jeton: x.jeton }); await publier(x, "Zorglub");
  assert.deepEqual(await visibles(), ["Marcel"]);
  await admin("/admin/communaute", { action: "afficher", cible: "Zorglub" });
  await appeler("/communaute/supprimer", {}, { jeton: x.jeton }); await publier(x, "Zorglub");
  assert.deepEqual(await visibles(), ["Marcel", "Zorglub"]);
});

test("plateforme : deux demandes simultanees = une fiche et un code", async () => {
  const d = { ref: "m1", formule: "hebdo3", fin: "2099-03-31", libelle: "Test E", creer: true };
  const r = await Promise.all([plateformeAcces(env, d), plateformeAcces(env, d)]);
  assert.equal(r.filter((x) => x.cree && x.code).length, 1); assert.equal(r[0].client, r[1].client);
});

test("carte convertie puis suivie sur la plateforme : reponse definitive, pas « hors ligne »", async () => {
  const c = await admin("/admin/declic/creer", { libelle: "Test F" }), m = new Map();
  const tel = { localStorage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }, crypto: globalThis.crypto,
    fetch: (u, o) => { const l = new URL(u); return worker.fetch(new Request("https://proxy.test" + l.pathname + l.search, o), env); } };
  assert.equal((await activerCodeDeclic(c.code, tel)).ok, true);
  await admin("/admin/declic/convertir", { client: c.client, type: "en_ligne" });
  await admin("/admin/clients/formule", { client: c.client, formule: "enligne" });
  assert.deepEqual(await verifierCarteDeclic(tel), { resultat: "converti", type: "en_ligne" });
});
