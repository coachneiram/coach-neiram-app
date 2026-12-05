/**
 * Script Google v2.9 : « vente_declic » (5 décembre 2026).
 * Le code part à l'acheteur, une copie à Marien, une ligne dans Alertes
 * SANS code ni e-mail ; jamais dans le Journal ni dans Erreurs.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { creerScript as creerScriptBrut } from "./doublure-apps-script.mjs";

/** Script exigeant la signature ; poster() signe comme le Worker (enveloppe v2). */
const SECRET = "secret-de-test-vente";
let nonces = 0;
function creerScript(options = {}) {
  const s = creerScriptBrut({ ...options, reglages: { EXIGER_SECRET: true, ACCEPTER_SECRET_EN_CLAIR: false, ...(options.reglages || {}) }, proprietes: { SECRET_SYNC: SECRET } });
  const brut = s.poster.bind(s);
  s.posterEnClair = brut;
  s.poster = (v) => {
    const charge = JSON.stringify(v);
    const ts = Date.now();
    const nonce = (++nonces).toString(16).padStart(32, "0");
    const sig = createHmac("sha256", SECRET).update(`v2.${ts}.${nonce}.${charge}`, "utf8").digest("hex");
    return brut({ v: 2, ts, nonce, charge, sig });
  };
  return s;
}

const vente = (extra = {}) => ({
  type: "vente_declic",
  client: "Julie M.",
  beneficiaire: "Julie Martin",
  email: "acheteur@example.org",
  code: "DECLIC-K7PM4Q",
  reference: "aaaaaaaaaaa1",
  niveau: "info",
  ...extra
});
const tout = (s) => JSON.stringify([s.lignes("Journal"), s.lignes("Alertes"), s.lignes("Erreurs")]);

describe("vente DÉCLIC", () => {
  test("e-mail à l'acheteur avec le code et le mode d'emploi, copie à Marien", () => {
    const s = creerScript({ reglages: { EMAIL_COACH: "coach@test.fr" } });
    const r = s.poster(vente());
    assert.notEqual(r.statut, "erreur", JSON.stringify(r));
    assert.equal(s.mails.length, 2);
    const [acheteur, copie] = s.mails;
    assert.equal(acheteur.a, "acheteur@example.org");
    assert.equal(acheteur.sujet, "Ta carte DÉCLIC Coach Neiram : ton code");
    assert.match(acheteur.corps, /DECLIC-K7PM4Q/);
    assert.match(acheteur.corps, / pour Julie Martin :/);
    assert.match(acheteur.corps, /https:\/\/coachneiram\.github\.io\/coach-neiram-app\//);
    assert.match(acheteur.corps, /J'ai une carte DÉCLIC/);
    assert.match(acheteur.corps, /30 jours d'accès démarrent à cette première activation/);
    assert.match(acheteur.corps, /99 € sont déduits du 1er mois/);
    assert.doesNotMatch(acheteur.corps, /undefined|null|NaN/);
    assert.equal(copie.a, "coach@test.fr");
    assert.match(copie.sujet, /^\[Coach\] Carte DÉCLIC vendue : Julie M\./);
    assert.match(copie.corps, /DECLIC-K7PM4Q/);
  });

  test("Alertes : une ligne sans code ni e-mail ; rien dans le Journal ni dans Erreurs", () => {
    const s = creerScript({ reglages: { EMAIL_COACH: "coach@test.fr" } });
    s.poster(vente());
    assert.equal(s.lignes("Journal").length, 0);
    assert.equal(s.lignes("Erreurs").length, 0);
    const a = s.lignes("Alertes");
    assert.equal(a.length, 1);
    assert.equal(a[0].Type, "vente_declic");
    assert.match(a[0]["Détail"], /code envoyé à l'acheteur/);
    assert.doesNotMatch(tout(s), /DECLIC-K7PM4Q|acheteur@example\.org/);
  });

  test("même vente reçue deux fois : un seul envoi", () => {
    const s = creerScript({ reglages: { EMAIL_COACH: "coach@test.fr" } });
    s.poster(vente());
    s.poster(vente());
    assert.equal(s.mails.length, 2);
    assert.equal(s.lignes("Alertes").length, 1);
  });

  test("pas d'e-mail acheteur valable : Marien reçoit « [URGENT] » avec le code", () => {
    const s = creerScript({ reglages: { EMAIL_COACH: "coach@test.fr" } });
    s.poster(vente({ email: "pas-un-email" }));
    assert.equal(s.mails.length, 1);
    assert.equal(s.mails[0].a, "coach@test.fr");
    assert.match(s.mails[0].sujet, /^\[URGENT\] Carte DÉCLIC vendue, code à transmettre/);
    assert.match(s.mails[0].corps, /DECLIC-K7PM4Q/);
    assert.match(s.lignes("Alertes")[0]["Détail"], /À TRANSMETTRE/);
  });

  test("adresse de l'acheteur refusée : Marien reçoit « [URGENT] » avec le code, aucune trace dans le classeur", () => {
    const s = creerScript({ reglages: { EMAIL_COACH: "coach@test.fr" }, mailEchoue: (a) => a === "acheteur@example.org" });
    const r = s.poster(vente());
    assert.notEqual(r.ok, false);
    assert.equal(s.mails.length, 1);
    assert.match(s.mails[0].sujet, /^\[URGENT\]/);
    assert.match(s.mails[0].corps, /DECLIC-K7PM4Q/);
    assert.equal(s.lignes("Alertes")[0].Niveau, "critique");
    assert.doesNotMatch(tout(s), /DECLIC-K7PM4Q|acheteur@example\.org/);
  });

  test("Gmail en panne totale : refus (le Worker retentera), rien marqué, aucune trace", () => {
    const s = creerScript({ reglages: { EMAIL_COACH: "coach@test.fr" }, mailEchoue: true });
    const r = s.poster(vente());
    assert.equal(r.ok, false);
    assert.equal(s.lignes("Alertes").length, 0);
    assert.equal(s.props.vente_declic_aaaaaaaaaaa1, undefined);
    assert.doesNotMatch(tout(s), /DECLIC-K7PM4Q|acheteur@example\.org/);
  });

  test("marquage « vente traitée » impossible : ok quand même (pas de 2e e-mail au renvoi)", () => {
    const s = creerScript({ reglages: { EMAIL_COACH: "coach@test.fr" }, ecritureProprieteEchoue: (c) => c.startsWith("vente_declic_") });
    const r = s.poster(vente());
    assert.notEqual(r.ok, false);
    assert.notEqual(r.statut, "erreur");
    assert.equal(s.mails.length, 2);
  });

  test("erreur sur une enveloppe v2 : ni code ni e-mail recopiés dans Erreurs", () => {
    const s = creerScript({ reglages: { EMAIL_COACH: "coach@test.fr" } });
    const brut = s.contexte.brutSansSecret({ postData: { contents: JSON.stringify({ v: 2, ts: 1, nonce: "n", secret: "x", charge: JSON.stringify(vente()) }) } });
    assert.doesNotMatch(brut, /DECLIC-K7PM4Q|acheteur@example\.org|"secret"/);
    assert.match(brut, /nonce/);
  });

  test("vente_declic en clair (sans signature) : refusée même si EXIGER_SECRET = false", () => {
    const s = creerScript({ reglages: { EXIGER_SECRET: false } });
    const r = s.posterEnClair(vente());
    assert.equal(r.ok, false);
    assert.equal(s.mails.length, 0);
  });

  test("code mal formé : refusé, rien envoyé", () => {
    const s = creerScript({ reglages: { EMAIL_COACH: "coach@test.fr" } });
    const r = s.poster(vente({ code: "DECLIC-0000" }));
    assert.equal(r.ok, false);
    assert.equal(s.mails.length, 0);
  });
});
