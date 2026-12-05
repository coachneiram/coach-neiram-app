/**
 * Vente automatique des cartes DÉCLIC (5 décembre 2026) : webhook Stripe
 * → carte créée une fois par paiement → « vente_declic » au script Google.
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

describe("paiement d'une carte DÉCLIC", () => {
  test("carte créée, événement vente_declic au script, code et e-mail effacés après remise", async () => {
    const r = await webhook(evenement("checkout.session.completed", session()));
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ok: true, remis: true });
    assert.equal(cartes().length, 1);
    assert.equal(cartes()[0].libelle, "Julie M.");
    assert.equal(cartes()[0].active_le, null, "les 30 jours partent à l'activation, pas à l'achat");
    assert.equal(script.length, 1);
    const v = script[0];
    assert.equal(v.type, "vente_declic");
    assert.match(v.code, /^DECLIC-[A-HJ-NP-Z2-9]{6}$/);
    assert.equal(v.email, "acheteur@example.org");
    assert.equal(v.beneficiaire, "julie MARTIN");
    assert.equal(v.client, "Julie M.");
    const ligne = ventes()[0];
    assert.equal(ligne.code, null, "code effacé une fois remis");
    assert.equal(ligne.email, null, "e-mail effacé une fois remis");
    assert.ok(ligne.remis_le);
    // Le code vendu s'active dans l'application.
    const a = await worker.fetch(new Request("https://proxy.test/acces/declic", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io" }, body: JSON.stringify({ code: v.code, appareil: "telephone-un-0001" }) }), env);
    assert.equal(a.status, 200);
  });

  test("Stripe renvoie le même événement : une seule carte, un seul envoi", async () => {
    const corps = evenement("checkout.session.completed", session());
    await webhook(corps);
    const r2 = await webhook(corps);
    assert.equal((await r2.json()).deja, true);
    const r3 = await webhook(evenement("checkout.session.async_payment_succeeded", session()));
    assert.equal((await r3.json()).deja, true);
    assert.equal(cartes().length, 1);
    assert.equal(script.length, 1);
  });

  test("paiement différé : rien à « completed » non payé, carte au paiement confirmé", async () => {
    await webhook(evenement("checkout.session.completed", session({ payment_status: "unpaid" })));
    assert.equal(cartes().length, 0);
    await webhook(evenement("checkout.session.async_payment_succeeded", session()));
    assert.equal(cartes().length, 1);
  });

  test("code promo à 100 % (test de Marien) : carte créée", async () => {
    await webhook(evenement("checkout.session.completed", session({ payment_status: "no_payment_required" })));
    assert.equal(cartes().length, 1);
  });

  test("autres cartes (Élan, Cap 90), autres événements : ignorés", async () => {
    await webhook(evenement("checkout.session.completed", session({ metadata: { carte: "elan" } })));
    await webhook(evenement("charge.refunded", { id: "ch_1" }));
    assert.equal(cartes().length, 0);
    assert.equal(script.length, 0);
  });

  test("script injoignable : la vente attend, la tâche planifiée la remet, une seule fois", async () => {
    scriptEnPanne = true;
    const r = await webhook(evenement("checkout.session.completed", session()));
    assert.deepEqual(await r.json(), { ok: true, remis: false });
    assert.match(ventes()[0].code, /^DECLIC-/, "code gardé tant qu'il n'est pas remis");
    scriptEnPanne = false;
    assert.deepEqual(await T.relancerVentesDeclic(env, maintenant), { remises: 1, enAttente: 0 });
    assert.equal(script.length, 1);
    assert.equal(ventes()[0].code, null);
    assert.deepEqual(await T.relancerVentesDeclic(env, maintenant), { remises: 0, enAttente: 0 });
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

  test("libellé de la fiche : prénom + initiale, jamais de caractères bizarres", () => {
    assert.equal(T.libelleAcheteur("julie MARTIN"), "Julie M.");
    assert.equal(T.libelleAcheteur("Émile"), "Émile");
    assert.equal(T.libelleAcheteur("<script>"), "Script");
    assert.equal(T.libelleAcheteur(""), "Carte DÉCLIC");
  });
});
