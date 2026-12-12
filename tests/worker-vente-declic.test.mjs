/**
 * Webhook Stripe des cartes DÉCLIC.
 * 5/12/2026 : chaque paiement créait une carte d'appli DECLIC-XXXXXX.
 * 12/12/2026 (règle de Marien : appli réservée au suivi hebdomadaire) : un
 * nouveau paiement DÉCLIC n'émet plus rien ici (ni carte, ni code, ni e-mail),
 * la plateforme Coach Neiram s'en charge. Les cartes déjà émises restent
 * valables jusqu'à leur échéance, et une vente déjà enregistrée dont l'e-mail
 * n'est pas parti est toujours remise.
 */
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { fauxD1 } from "./faux-d1.mjs";

globalThis.__COACH_TEST__ = globalThis.__COACH_TEST__ || {};
const { default: worker } = await import("../worker/coach-neiram-proxy.js");
const T = globalThis.__COACH_TEST__;

const SECRET_STRIPE = "whsec_test_0123456789abcdefghijklmnop";
const dateReelle = Date.now;
const fetchReel = globalThis.fetch;
let maintenant;
let env;
let script;
let scriptEnPanne;

beforeEach(() => {
  maintenant = Date.parse("2026-12-05T10:00:00Z");
  Date.now = () => maintenant;
  env = {
    ADMIN_SECRET: "secret-admin-de-test-0123456789abcdef",
    COACH_SYNC_URL: "https://script.google.com/macros/s/FAUX/exec",
    COACH_SYNC_SECRET: "secret-de-test",
    STRIPE_WEBHOOK_SECRET: SECRET_STRIPE,
    DB: fauxD1()
  };
  script = [];
  scriptEnPanne = false;
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).startsWith("https://script.google.com/")) {
      if (scriptEnPanne) throw new Error("réseau");
      script.push(JSON.parse(JSON.parse(init.body).charge));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return new Response("{}", { status: 404 });
  };
});
afterEach(() => {
  Date.now = dateReelle;
  globalThis.fetch = fetchReel;
});

const session = (extra = {}) => ({
  id: "cs_live_" + "a".repeat(20) + (extra.suffixe || "1"),
  object: "checkout.session",
  payment_status: "paid",
  livemode: true,
  amount_total: 9900,
  metadata: { campagne: "cartes-cadeaux-noel-2026", carte: "declic" },
  customer_details: { email: "acheteur@example.org", name: "Paul Payeur" },
  custom_fields: [
    { key: "prenombeneficiaire", type: "text", text: { value: "julie MARTIN" } },
    { key: "telbeneficiaire", type: "text", text: { value: null } }
  ],
  ...extra
});
const evenement = (type, objet) => JSON.stringify({ id: "evt_" + Math.random().toString(36).slice(2), type, data: { object: objet } });
const signer = (corps, t = Math.floor(maintenant / 1000), secret = SECRET_STRIPE) =>
  `t=${t},v1=${createHmac("sha256", secret).update(t + "." + corps).digest("hex")}`;
const webhook = (corps, signature = signer(corps)) =>
  worker.fetch(new Request("https://proxy.test/stripe/webhook", { method: "POST", headers: { "Content-Type": "application/json", "Stripe-Signature": signature }, body: corps }), env);
/** Lecture directe de la base ; tables pas encore créées = aucune ligne. */
const lignes = (sql) => {
  try {
    return env.DB.sqlite.prepare(sql).all();
  } catch (e) {
    if (/no such table/.test(e.message)) return [];
    throw e;
  }
};
const ventes = () => lignes("SELECT * FROM declic_ventes");
const cartes = () => lignes("SELECT d.*, c.libelle FROM declic d JOIN clients c ON c.id = d.client_id");

const ADMIN = "secret-admin-de-test-0123456789abcdef";
const admin = async (chemin, corps = {}) =>
  worker.fetch(new Request("https://proxy.test" + chemin, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", Authorization: "Bearer " + ADMIN }, body: JSON.stringify(corps) }), env);
const activer = (code, appareil = "telephone-un-0001") =>
  worker.fetch(new Request("https://proxy.test/acces/declic", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io" }, body: JSON.stringify({ code, appareil }) }), env);

describe("nouveau paiement DÉCLIC (depuis le 12/12/2026) : circuit plateforme seul", () => {
  test("paiement réel à 99 € : 200, aucune carte, aucune fiche, aucune vente, aucun e-mail", async () => {
    await admin("/admin/declic/liste"); // crée le schéma : on vérifie bien des tables vides
    const r = await webhook(evenement("checkout.session.completed", session()));
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ok: true, ignore: true, circuit: "plateforme" });
    assert.equal(cartes().length, 0);
    assert.equal(ventes().length, 0);
    assert.equal(lignes("SELECT * FROM clients").length, 0);
    assert.equal(script.length, 0, "aucun e-mail du circuit appli");
  });

  test("toutes les variantes de paiement DÉCLIC : rien n'est émis, même rejouées", async () => {
    const corps = evenement("checkout.session.completed", session());
    for (const c of [
      corps,
      corps,
      evenement("checkout.session.async_payment_succeeded", session()),
      evenement("checkout.session.completed", session({ payment_status: "no_payment_required", amount_total: 0 })),
      evenement("checkout.session.completed", session({ amount_total: 7920 })),
      evenement("checkout.session.completed", session({ livemode: false }))
    ]) {
      const r = await webhook(c);
      assert.equal(r.status, 200);
      assert.equal((await r.json()).ignore, true);
    }
    assert.equal(cartes().length, 0);
    assert.equal(ventes().length, 0);
    assert.equal(script.length, 0);
    assert.deepEqual(await T.relancerVentesDeclic(env, maintenant), { remises: 0, enAttente: 0 });
  });

  test("autres cartes (Élan, Cap 90), autres événements : ignorés", async () => {
    await webhook(evenement("checkout.session.completed", session({ metadata: { carte: "elan" } })));
    const r = await webhook(evenement("charge.refunded", { id: "ch_1" }));
    assert.deepEqual(await r.json(), { ok: true, ignore: true });
    assert.equal(cartes().length, 0);
    assert.equal(script.length, 0);
  });
});

describe("cartes et ventes déjà émises avant le 12/12/2026", () => {
  test("une carte DÉCLIC déjà émise reste valable : activation, 30 jours d'appli, puis coupure à l'échéance", async () => {
    const c = await (await admin("/admin/declic/creer", { libelle: "Julie M." })).json();
    assert.match(c.code, /^DECLIC-/);
    await webhook(evenement("checkout.session.completed", session())); // un nouveau paiement n'y change rien
    const a = await activer(c.code);
    assert.equal(a.status, 200);
    const { jeton, jours_restants } = await a.json();
    assert.equal(jours_restants, 30);
    const verifier = () => worker.fetch(new Request("https://proxy.test/acces/verifier?device=telephone-un-0001", { headers: { Origin: "https://coachneiram.github.io", Authorization: "Bearer " + jeton } }), env);
    const avant = await verifier();
    assert.equal(avant.status, 200);
    assert.equal((await avant.json()).valide, true);
    maintenant += 31 * 86400000;
    assert.equal((await verifier()).status, 403, "échéance : 30 jours, sans prolongation");
    assert.equal(cartes().length, 1, "aucune nouvelle carte créée par le webhook");
  });

  test("vente enregistrée avant le changement, e-mail pas encore parti : toujours remise une fois par la tâche planifiée", async () => {
    await admin("/admin/declic/liste");
    env.DB.sqlite
      .prepare("INSERT INTO declic_ventes (session, client_id, libelle, beneficiaire, email, code, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run("cs_live_ancienne_vente_0001", "c0ffee0000000000000000aa", "Julie M.", "julie MARTIN", "acheteur@example.org", "DECLIC-K7PM4Q", maintenant - 3600000);
    assert.deepEqual(await T.relancerVentesDeclic(env, maintenant), { remises: 1, enAttente: 0 });
    assert.equal(script.length, 1);
    assert.equal(script[0].type, "vente_declic");
    assert.equal(script[0].code, "DECLIC-K7PM4Q");
    assert.equal(ventes()[0].code, null, "code effacé une fois remis");
    assert.deepEqual(await T.relancerVentesDeclic(env, maintenant), { remises: 0, enAttente: 0 });
  });

  test("script en panne durable : la vente ancienne reste visible avec son code dans l'Espace coach, l'e-mail est effacé après 20 essais", async () => {
    await admin("/admin/declic/liste");
    env.DB.sqlite
      .prepare("INSERT INTO declic_ventes (session, client_id, libelle, beneficiaire, email, code, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run("cs_live_ancienne_vente_0002", "c0ffee0000000000000000bb", "Julie M.", "julie MARTIN", "acheteur@example.org", "DECLIC-K7PM4Q", maintenant - 3600000);
    scriptEnPanne = true;
    for (let k = 0; k < 25; k++) await T.relancerVentesDeclic(env, maintenant);
    assert.equal(ventes()[0].essais, 20);
    assert.equal(ventes()[0].email, null);
    const l = await (await admin("/admin/declic/liste")).json();
    assert.equal(l.ventesEnAttente.length, 1);
    assert.match(l.ventesEnAttente[0].code, /^DECLIC-/);
    assert.ok(!("email" in l.ventesEnAttente[0]), "jamais l'e-mail de l'acheteur dans l'Espace coach");
    scriptEnPanne = false;
  });
});

describe("sécurité du webhook", () => {
  test("signature fausse, secret faux, horodatage de plus de 5 min : 400, rien de créé", async () => {
    const corps = evenement("checkout.session.completed", session());
    assert.equal((await webhook(corps, "t=1,v1=abcdef")).status, 400);
    assert.equal((await webhook(corps, signer(corps, undefined, "whsec_autre"))).status, 400);
    assert.equal((await webhook(corps, signer(corps, Math.floor(maintenant / 1000) - 301))).status, 400);
    assert.equal((await webhook(corps + " ", signer(corps))).status, 400, "corps modifié");
    assert.equal(cartes().length, 0);
  });

  test("sans STRIPE_WEBHOOK_SECRET : 503", async () => {
    delete env.STRIPE_WEBHOOK_SECRET;
    const corps = evenement("checkout.session.completed", session());
    assert.equal((await webhook(corps)).status, 503);
    assert.equal(cartes().length, 0);
  });

  test("un téléphone ne peut pas émettre « vente_declic » sur /coach-sync", async () => {
    const r = await worker.fetch(new Request("https://proxy.test/coach-sync", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io" }, body: JSON.stringify({ type: "vente_declic", code: "DECLIC-AAAAAA", email: "x@y.fr" }) }), env);
    assert.equal(r.status === 400 || r.status === 401, true, "statut " + r.status);
    assert.equal(script.length, 0);
  });
});
