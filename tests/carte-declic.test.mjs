/**
 * Carte cadeau DÉCLIC côté application (4 décembre 2026).
 *
 * 1. Programme, prescriptions, compteur, pointage, résumé de fin, rappels.
 * 2. Checklist a–h de bout en bout : la bibliothèque de l'application
 *    (lib/carte-declic.js, lib/synchro-coach.js) parle au VRAI Worker, en
 *    mémoire, sur une vraie base SQLite (tests/faux-d1.mjs). Le « script
 *    Google » reçoit les événements ; la doublure Apps Script prouve le mail.
 * 3. Périmètre : rien ne change pour les profils présentiel, en ligne, Feu Vert.
 */

import { test, describe, beforeEach, afterEach } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fauxD1 } from "./faux-d1.mjs";
import { creerScript } from "./doublure-apps-script.mjs";

globalThis.__COACH_TEST__ = globalThis.__COACH_TEST__ || {};
const { default: worker } = await import("../worker/coach-neiram-proxy.js");
const D = await import("../app/src/lib/carte-declic.js");
const { ongletsPour, ongletPermis, ONGLETS } = await import("../app/src/lib/onglets.js");
const { planningRappels } = await import("../app/src/lib/push.js");
const { synchroActive } = await import("../app/src/lib/synchro-coach.js");
const { CLE_ACCES } = await import("../app/src/lib/acces.js");
const { PROXY_BASE_URL } = await import("../app/src/lib/config.js");

const JOUR = 86400000;
const ADMIN = "secret-admin-de-test-0123456789abcdef";
const dateReelle = Date.now;
const fetchReel = globalThis.fetch;
let serveur; // heure du SERVEUR (Date.now du Worker)
let env;
let script;

/** Un téléphone : son stockage, son horloge, et un fetch qui atteint le Worker. */
function telephone() {
  const donnees = new Map();
  const localStorage = {
    getItem: (k) => (donnees.has(k) ? donnees.get(k) : null),
    setItem: (k, v) => donnees.set(k, String(v)),
    removeItem: (k) => donnees.delete(k),
    clear: () => donnees.clear(),
    key: (i) => [...donnees.keys()][i] ?? null,
    get length() {
      return donnees.size;
    }
  };
  return {
    localStorage,
    crypto: globalThis.crypto,
    donnees,
    fetch: async (url, init = {}) => {
      const u = String(url);
      assert.ok(u.startsWith(PROXY_BASE_URL), "l'application ne parle qu'au proxy : " + u);
      const chemin = u.slice(PROXY_BASE_URL.length);
      return worker.fetch(
        new Request("https://proxy.test" + chemin, { method: init.method || "GET", headers: { ...(init.headers || {}), Origin: "https://coachneiram.github.io" }, body: init.body }),
        env
      );
    }
  };
}

beforeEach(() => {
  serveur = Date.parse("2026-12-04T10:00:00Z");
  Date.now = () => serveur;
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

const admin = async (chemin, corps = {}) =>
  (await worker.fetch(new Request("https://proxy.test/admin/declic/" + chemin, { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", Authorization: "Bearer " + ADMIN }, body: JSON.stringify(corps) }), env)).json();
const jetonDe = (tel) => JSON.parse(tel.localStorage.getItem(CLE_ACCES)).jeton;
const syncCoach = (tel, evenement) =>
  worker.fetch(new Request("https://proxy.test/coach-sync", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", Authorization: "Bearer " + jetonDe(tel) }, body: JSON.stringify(evenement) }), env);

describe("programme DÉCLIC", () => {
  test("8 séances A/B en alternance, échauffement, contenu exact", () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(D.lettreSeance).join(""), "ABABABAB");
    const a = D.seanceDeclic(1);
    assert.deepEqual(a.exercices.map((e) => e.nom), ["Presse à cuisses", "Tirage vertical", "Chest press machine", "Leg curl assis", "Planche", "Marche inclinée"]);
    const b = D.seanceDeclic(2);
    assert.deepEqual(b.exercices.map((e) => e.nom), ["Leg extension", "Tirage horizontal assis (machine)", "Développé épaules machine", "Fentes arrière (poids du corps)", "Gainage latéral", "Vélo"]);
    assert.match(a.echauffement, /5 min : vélo ou rameur, puis mobilité hanches et épaules/);
    assert.equal(D.CONSIGNE_CHARGE, "Si tu fais toutes les répétitions à RPE ≤ 6, augmente la charge au palier suivant la séance d'après.");
  });

  test("prescriptions : S1-2 (séances 1-4) puis S3-4 (séances 5-8)", () => {
    const p = (n, id) => D.seanceDeclic(n).exercices.find((e) => e.id === id).prescription;
    for (const n of [1, 3]) assert.equal(p(n, "presse"), "2 × 12 · RPE 6");
    for (const n of [5, 7]) assert.equal(p(n, "presse"), "3 × 10-12 · RPE 7");
    assert.equal(p(1, "planche"), "2 × 20 s");
    assert.equal(p(6, "gainage-lateral"), "3 × 30 s");
    assert.equal(p(1, "marche-inclinee"), "10 min · pente 6-8 % · 4,5-5,5 km/h");
    assert.equal(p(2, "velo"), "10 min · facile à modéré");
    assert.equal(D.seanceDeclic(1).repos, "Repos 90 s entre les séries.");
  });

  test("vidéos : chaque exercice en a une, sauf le vélo", () => {
    for (const n of [1, 2]) {
      for (const e of D.seanceDeclic(n).exercices) {
        if (e.id === "velo") assert.equal(e.lienVideo, null);
        else assert.match(e.lienVideo, /^https:\/\/youtube\.com\/shorts\//, e.nom);
      }
    }
  });

  test("pointage : séance locale + événement « declic » (durée, RPE, note, charges)", () => {
    const p = D.pointageDeclic({ numero: 3, date: "2026-12-10", heure: "18:30", dureeMin: "52", rpe: "6,5", note: " Bien ", charges: { presse: "80", "tirage-vertical": "35,5", planche: "99", "leg-curl": "abc" } });
    assert.equal(p.seance.source, "declic");
    assert.deepEqual(p.seance.declic, { numero: 3, seance: "A", charges: { presse: 80, "tirage-vertical": 35.5 } });
    assert.equal(p.evenement.type, "declic");
    assert.equal(p.evenement.dureeMin, 52);
    assert.equal(p.evenement.rpe, 6.5);
    assert.match(p.evenement.note, /^DÉCLIC séance 3\/8 \(A\) · charges : Presse à cuisses 80 kg, Tirage vertical 35.5 kg · Bien$/);
  });

  test("compteur : une séance par jour, 8 au plus, le plus grand du téléphone et du serveur", () => {
    const s = (date) => ({ date, source: "declic", declic: { numero: 1, charges: {} } });
    assert.equal(D.compteurDeclic([s("2026-12-01"), s("2026-12-01"), s("2026-12-03"), { date: "2026-12-04" }]), 2);
    assert.equal(D.compteurDeclic([], 5), 5);
    assert.equal(D.compteurDeclic(Array.from({ length: 12 }, (_, i) => s("2026-12-" + String(i + 1).padStart(2, "0")))), 8);
    assert.equal(D.TEXTES_DECLIC.compteur(3), "Séance 3/8");
  });

  test("résumé de fin : X/8, charges de départ et de fin par exercice", () => {
    const seances = [
      D.pointageDeclic({ numero: 1, date: "2026-12-01", charges: { presse: 60 } }).seance,
      D.pointageDeclic({ numero: 3, date: "2026-12-05", charges: { presse: 70, "leg-curl": 25 } }).seance,
      D.pointageDeclic({ numero: 5, date: "2026-12-09", charges: { presse: 80 } }).seance
    ];
    const r = D.resumeDeclic(seances);
    assert.equal(r.faites, 3);
    assert.deepEqual(r.charges.find((c) => c.id === "presse"), { id: "presse", nom: "Presse à cuisses", depart: 60, fin: 80 });
    assert.deepEqual(r.charges.find((c) => c.id === "leg-curl"), { id: "leg-curl", nom: "Leg curl assis", depart: 25, fin: 25 });
    assert.equal(D.TEXTES_DECLIC.finTexte, "Ton accès DÉCLIC est terminé. Les 99 € de ta carte sont déduits de ton 1er mois si tu démarres un suivi dans les 15 jours suivant ton bilan.");
    assert.equal(D.TEXTES_DECLIC.ecrire, "Écrire à Marien");
    assert.equal(D.TEXTES_DECLIC.ligneCharge({ nom: "Presse à cuisses", depart: 62.5, fin: 70 }), "Presse à cuisses : 62,5 kg → 70 kg", "virgule française à l'écran de fin");
    assert.equal(D.LIEN_WHATSAPP, "https://wa.me/33675359069?text=" + encodeURIComponent("Bonjour Marien, j'ai terminé mon programme DÉCLIC et je veux continuer"));
  });

  test("codes : même normalisation que le Worker", () => {
    assert.equal(D.normaliserCodeDeclic(" declic k7pm 4q "), "DECLIC-K7PM4Q");
    assert.equal(D.normaliserCodeDeclic("DECLIC-K7PM4"), null);
    assert.equal(D.normaliserCodeDeclic("DECLIC-K7PM0Q"), null, "0 exclu de l'alphabet");
    assert.equal(globalThis.__COACH_TEST__.normaliserCodeDeclic("DECLIC-K7PM4Q"), "K7PM4Q");
  });
});

describe("décision d'accès (sans réseau)", () => {
  const t0 = Date.parse("2026-12-04T10:00:00Z");
  test("24 h de tolérance hors ligne, mesurées dans les deux sens", () => {
    const e = { statut: "actif", verifieLe: t0 };
    assert.equal(D.decisionAcces(e, t0 + 23 * 3600000), "ok");
    assert.equal(D.decisionAcces(e, t0 + 25 * 3600000), "connexion");
    assert.equal(D.decisionAcces(e, t0 - 25 * 3600000), "connexion", "horloge reculée : pas d'accès infini");
  });
  test("hors ligne, la tolérance de 24 h ne dépasse jamais la date de fin (heure serveur)", () => {
    const fin = t0 + 3 * 3600000;
    const e = { statut: "actif", verifieLe: t0, expiresAt: new Date(fin).toISOString(), ecartServeur: 0 };
    assert.equal(D.decisionAcces(e, t0 + 2 * 3600000), "ok");
    assert.equal(D.decisionAcces(e, t0 + 4 * 3600000), "connexion", "fin passée : programme fermé");
    // Téléphone en retard de 2 h sur le serveur : la fin arrive plus tôt à son horloge.
    assert.equal(D.decisionAcces({ ...e, ecartServeur: 2 * 3600000 }, t0 + 90 * 60000), "connexion");
  });

  test("pas d'état : code ; expiré : fin ; autre téléphone : code", () => {
    assert.equal(D.decisionAcces(null, t0), "code");
    assert.equal(D.decisionAcces({ statut: "expire", verifieLe: t0 }, t0), "fin");
    assert.equal(D.decisionAcces({ statut: "remplace", verifieLe: t0 }, t0), "code");
  });
});

describe("rappels DÉCLIC", () => {
  const etat = (fin, extra = {}) => ({ statut: "actif", expiresAt: new Date(fin).toISOString(), seancesServeur: 0, activeLe: "2026-12-01T09:00:00Z", ...extra });
  test("J-7 et J-2 à 10 h, d'après la date de fin du serveur", () => {
    const fin = Date.parse("2026-12-31T09:00:00Z");
    const r1 = D.rappelsDeclic({ etat: etat(fin), maintenant: new Date("2026-12-20T08:00:00Z") });
    assert.deepEqual(r1.filter((r) => r.tag === "declic-fin").map((r) => r.texte), [D.RAPPELS_DECLIC.j7]);
    const r2 = D.rappelsDeclic({ etat: etat(fin), maintenant: new Date("2026-12-27T08:00:00Z") });
    assert.deepEqual(r2.filter((r) => r.tag === "declic-fin").map((r) => r.texte), [D.RAPPELS_DECLIC.j2]);
  });
  test("une relance 7 jours après la dernière séance, jamais après 8/8", () => {
    const fin = Date.parse("2027-01-03T09:00:00Z");
    const seances = [D.pointageDeclic({ numero: 1, date: "2026-12-05" }).seance];
    const r = D.rappelsDeclic({ etat: etat(fin), seances, maintenant: new Date("2026-12-08T08:00:00Z") });
    const relance = r.find((x) => x.tag === "declic-relance");
    assert.equal(relance.texte, "Ta prochaine séance t'attend");
    assert.equal(new Date(relance.quand).getDate(), 12);
    const huit = Array.from({ length: 8 }, (_, i) => D.pointageDeclic({ numero: i + 1, date: "2026-12-0" + (i + 1) }).seance);
    assert.equal(D.rappelsDeclic({ etat: etat(fin), seances: huit, maintenant: new Date("2026-12-10T08:00:00Z") }).filter((x) => x.tag === "declic-relance").length, 0);
  });
  test("planning push d'un profil DÉCLIC : rien d'autre que ses rappels", () => {
    const profil = D.profilDeclic({ slots: [{ id: "s", day: "mon", time: "18:00" }], coachingMode: "enligne" });
    const fin = Date.parse("2026-12-31T09:00:00Z");
    const r = planningRappels({ profil, maintenant: new Date("2026-12-20T08:00:00Z"), declic: etat(fin) });
    assert.ok(r.length >= 1 && r.every((x) => x.tag.startsWith("declic-")));
    assert.deepEqual(planningRappels({ profil, maintenant: new Date("2026-12-20T08:00:00Z") }), [], "sans état : rien");
  });
  test("rappel du jour dans l'appli ouverte", () => {
    assert.equal(D.rappelDuJour({ etat: { statut: "actif", joursRestants: 7 } }), D.RAPPELS_DECLIC.j7);
    assert.equal(D.rappelDuJour({ etat: { statut: "actif", joursRestants: 2 } }), D.RAPPELS_DECLIC.j2);
    assert.equal(D.rappelDuJour({ etat: { statut: "actif", joursRestants: 12 }, seances: [D.pointageDeclic({ numero: 1, date: "2026-12-01" }).seance], maintenant: new Date("2026-12-09T12:00:00Z") }), "Ta prochaine séance t'attend");
    assert.equal(D.rappelDuJour({ etat: { statut: "expire" } }), null);
  });
});

describe("revue de code du 4 décembre 2026", () => {
  test("une 2e carte sur le même téléphone n'hérite pas des séances de la 1re", () => {
    const anciennes = [1, 2, 3].map((n) => D.pointageDeclic({ numero: n, date: "2026-11-0" + n, charges: { presse: 50 } }).seance);
    const etat = { statut: "actif", activeLe: "2026-12-04T09:00:00Z", seancesServeur: 0 };
    const depuis = D.debutCarte(etat);
    assert.equal(depuis, "2026-12-03");
    assert.equal(D.compteurDeclic(anciennes, 0, depuis), 0);
    assert.equal(D.resumeDeclic(anciennes, 0, depuis).charges.length, 0);
    assert.equal(D.rappelDuJour({ etat, seances: anciennes, maintenant: new Date("2026-12-05T12:00:00Z") }), null);
  });

  test("relance dans l'appli ouverte : 7 jours après l'activation sans aucune séance", () => {
    const etat = { statut: "actif", activeLe: "2026-12-01T09:00:00Z", joursRestants: 20 };
    assert.equal(D.rappelDuJour({ etat, seances: [], maintenant: new Date("2026-12-06T12:00:00Z") }), null);
    assert.equal(D.rappelDuJour({ etat, seances: [], maintenant: new Date("2026-12-08T12:00:00Z") }), "Ta prochaine séance t'attend");
  });

  test("code de suivi sur l'écran de fin : le mode de coaching du profil est gardé", () => {
    assert.equal(D.profilConverti({ formule: "declic", coachingMode: "enligne" }, "suivi").coachingMode, "enligne");
    assert.equal(D.profilConverti({ formule: "declic", coachingMode: "enligne" }, "presentiel").coachingMode, "presentiel");
  });
});

describe("checklist a–h, application ↔ Worker", () => {
  async function nouvelleCarte(libelle = "Julie D.") {
    const c = await admin("creer", { libelle });
    assert.equal(c.ok, true);
    return c;
  }

  test("a) code neuf : 30 jours, onglets Séances / Nutrition seulement", async () => {
    const { code } = await nouvelleCarte();
    const tel = telephone();
    const r = await D.activerCodeDeclic(code.toLowerCase().replace("-", " "), tel, serveur);
    assert.equal(r.ok, true);
    assert.equal(r.type, "declic");
    assert.equal(r.etat.joursRestants, 30);
    assert.equal(Date.parse(r.etat.expiresAt), serveur + 30 * JOUR);
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), serveur), "ok");
    const profil = D.profilDeclic({ name: "Julie" });
    assert.deepEqual(ongletsPour(profil).map((o) => o.id), ["entrainements", "nutrition"]);
    for (const cache of ["repas", "journal", "sommeil", "mensurations", "tendances", "feuvert"]) assert.equal(ongletPermis(profil, cache), "entrainements");
    assert.equal(ongletPermis(profil, "nutrition"), "nutrition");
    assert.deepEqual(D.REPERES_ALIMENTAIRES.length, 2);
    assert.equal(D.TEXTES_DECLIC.bandeau(30), "Accès DÉCLIC : 30 jours restants");
    // La sauvegarde n'emporte ni le jeton ni l'état de la carte.
    assert.ok([...tel.donnees.keys()].every((k) => !k.startsWith("cn_") && !k.startsWith("coach_")));
  });

  test("b) date du téléphone +40 jours : l'accès ne se coupe pas", async () => {
    const { code } = await nouvelleCarte();
    const tel = telephone();
    await D.activerCodeDeclic(code, tel, serveur);
    serveur += 3 * JOUR;
    const telephoneDecale = serveur + 40 * JOUR;
    const v = await D.verifierCarteDeclic(tel, telephoneDecale);
    assert.equal(v.resultat, "actif");
    assert.equal(D.lireEtatDeclic(tel).ecartServeur, -40 * JOUR, "écart serveur / téléphone mémorisé");
    assert.equal(v.etat.joursRestants, 27, "jours comptés à l'heure du serveur");
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), telephoneDecale), "ok");
  });

  test("c) expires_at passé (heure serveur) : blocage, écran de fin, 403 partout", async () => {
    const { code } = await nouvelleCarte();
    const tel = telephone();
    await D.activerCodeDeclic(code, tel, serveur);
    serveur += 30 * JOUR + 1000;
    const v = await D.verifierCarteDeclic(tel, serveur);
    assert.equal(v.resultat, "expire");
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), serveur), "fin");
    const r = await syncCoach(tel, D.pointageDeclic({ numero: 1, date: "2027-01-04" }).evenement);
    assert.equal(r.status, 403);
    assert.equal((await r.json()).error, "acces_expire");
  });

  test("d) données effacées puis code ressaisi après expiration : bloqué", async () => {
    const { code } = await nouvelleCarte();
    const tel = telephone();
    await D.activerCodeDeclic(code, tel, serveur);
    serveur += 31 * JOUR;
    tel.localStorage.clear();
    const r = await D.activerCodeDeclic(code, tel, serveur);
    assert.deepEqual(r, { ok: false, erreur: "acces_expire" });
    assert.equal(tel.localStorage.getItem(CLE_ACCES), null, "aucun jeton délivré");
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), serveur), "fin");
  });

  test("e) 2e téléphone : le 1er est déconnecté (écran de code)", async () => {
    const { code } = await nouvelleCarte();
    const un = telephone();
    const deux = telephone();
    await D.activerCodeDeclic(code, un, serveur);
    serveur += JOUR;
    const r2 = await D.activerCodeDeclic(code, deux, serveur);
    assert.equal(r2.ok, true);
    assert.equal(r2.etat.joursRestants, 29, "la date de fin ne repart pas de zéro");
    assert.equal((await D.verifierCarteDeclic(un, serveur)).resultat, "remplace");
    assert.equal(D.decisionAcces(D.lireEtatDeclic(un), serveur), "code");
    assert.equal((await D.verifierCarteDeclic(deux, serveur)).resultat, "actif");
  });

  test("f) 8 séances : compteur 8/8, alerte au coach et mail", async () => {
    const { code } = await nouvelleCarte("Julie D.");
    const tel = telephone();
    await D.activerCodeDeclic(code, tel, serveur);
    const seances = [];
    for (let n = 1; n <= 8; n++) {
      serveur += 3 * JOUR; // une séance tous les 3 jours, pointée le jour même
      const date = new Date(serveur).toISOString().slice(0, 10);
      const p = D.pointageDeclic({ numero: n, date, dureeMin: 50, rpe: 6, charges: { presse: 60 + n } });
      seances.push(p.seance);
      const r = await syncCoach(tel, p.evenement);
      assert.equal(r.status, 200, "séance " + n);
    }
    assert.equal(D.compteurDeclic(seances), 8);
    const v = await D.verifierCarteDeclic(tel, serveur);
    assert.equal(v.etat.seancesServeur, 8);
    assert.equal(script.filter((e) => e.type === "declic").length, 8);
    const alertes = script.filter((e) => e.type === "alerte_declic_fin");
    assert.equal(alertes.length, 1);
    assert.equal(alertes[0].niveau, "attention");
    // Le script Google (doublure fidèle) en fait une ligne d'alerte et un mail.
    const s = creerScript();
    s.poster(alertes[0]);
    assert.equal(s.mails.length, 1);
    assert.match(s.mails[0].sujet, /fin de carte DÉCLIC/);
    // Une 9e séance n'est pas comptée.
    await syncCoach(tel, D.pointageDeclic({ numero: 8, date: "2027-01-20" }).evenement);
    assert.equal((await D.verifierCarteDeclic(tel, serveur)).etat.seancesServeur, 8);
  });

  test("g) conversion en_ligne : accès complet, historique gardé", async () => {
    const c = await nouvelleCarte();
    const tel = telephone();
    await D.activerCodeDeclic(c.code, tel, serveur);
    const historique = [D.pointageDeclic({ numero: 1, date: "2026-12-05", charges: { presse: 60 } }).seance];
    assert.equal((await admin("convertir", { client: c.client, type: "en_ligne" })).ok, true);
    serveur += 40 * JOUR; // même après la date de fin d'origine
    const v = await D.verifierCarteDeclic(tel, serveur);
    assert.deepEqual(v, { resultat: "converti", type: "en_ligne" });
    assert.equal(D.lireEtatDeclic(tel), null);
    const profil = D.profilConverti(D.profilDeclic({ name: "Julie" }), v.type);
    assert.equal(profil.coachingMode, "enligne");
    assert.equal(profil.formule, "");
    assert.deepEqual(ongletsPour(profil), ONGLETS);
    assert.equal(D.resumeDeclic(historique).faites, 1, "séances gardées sur le téléphone");
    // Le jeton reste valide : synchro du coaching en ligne ouverte.
    const r = await syncCoach(tel, { type: "pointage", date: "2027-01-14", creneau: "hors créneau", dureeMin: 40, rpe: 6 });
    assert.equal(r.status, 200);
  });

  test("vérification et activation simultanées : la réponse de l'ancien jeton n'écrase rien", async () => {
    const { code } = await nouvelleCarte();
    const un = telephone();
    await D.activerCodeDeclic(code, un, serveur);
    const autre = telephone();
    await D.activerCodeDeclic(code, autre, serveur); // l'ancien jeton de « un » est révoqué
    const fetchUn = un.fetch;
    un.fetch = async (url, init) => {
      const r = await fetchUn(url, init);
      // Pendant la vérification, le client réactive son code sur ce téléphone.
      if (String(url).includes("/acces/verifier")) await D.activerCodeDeclic(code, { ...un, fetch: fetchUn }, serveur);
      return r;
    };
    const v = await D.verifierCarteDeclic(un, serveur);
    assert.equal(v.resultat, "hors-ligne");
    assert.equal(D.lireEtatDeclic(un).statut, "actif");
  });

  test("g bis) carte expirée, données effacées, puis convertie : le code de suivi de Marien rouvre l'application", async () => {
    const c = await nouvelleCarte();
    const tel = telephone();
    await D.activerCodeDeclic(c.code, tel, serveur);
    serveur += 31 * JOUR;
    tel.localStorage.clear();
    assert.equal((await D.activerCodeDeclic(c.code, tel, serveur)).erreur, "acces_expire");
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), serveur), "fin");
    await admin("convertir", { client: c.client, type: "presentiel" });
    assert.equal((await D.activerCodeDeclic(c.code, tel, serveur)).erreur, "code-invalide", "le code de la carte ne sert plus");
    const inv = await (await worker.fetch(new Request("https://proxy.test/admin/invitations", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", Authorization: "Bearer " + ADMIN }, body: JSON.stringify({ client: c.client }) }), env)).json();
    const r = await D.activerCodeSuivi(inv.code, tel);
    assert.equal(r.ok, true);
    assert.equal(D.lireEtatDeclic(tel), null, "plus d'écran de fin");
    const sync = await syncCoach(tel, { type: "pointage", date: new Date(serveur).toISOString().slice(0, 10), creneau: "hors créneau", dureeMin: 40, rpe: 6 });
    assert.equal(sync.status, 200);
  });

  test("code de suivi sur une fiche encore DÉCLIC : refusé (409), réutilisable après conversion", async () => {
    const c = await nouvelleCarte();
    const tel = telephone();
    await D.activerCodeDeclic(c.code, tel, serveur);
    serveur += 31 * JOUR;
    assert.equal((await D.verifierCarteDeclic(tel, serveur)).resultat, "expire");
    const inv = await (await worker.fetch(new Request("https://proxy.test/admin/invitations", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", Authorization: "Bearer " + ADMIN }, body: JSON.stringify({ client: c.client }) }), env)).json();
    const refuse = await D.activerCodeSuivi(inv.code, tel);
    assert.deepEqual(refuse, { ok: false, erreur: "carte-non-convertie" });
    assert.equal(D.lireEtatDeclic(tel).statut, "expire", "toujours l'écran de fin, avec le message");
    await admin("convertir", { client: c.client, type: "en_ligne" });
    assert.equal((await D.activerCodeSuivi(inv.code, tel)).ok, true, "même code, après conversion");
  });

  test("h) clients existants : onglets, rappels, synchro, accès inchangés", async () => {
    const presentiel = { coachingMode: "presentiel", slots: [{ id: "s", day: "mon", time: "18:00" }] };
    const enligne = { coachingMode: "enligne", slots: [{ id: "s", day: "mon", time: "18:00" }] };
    assert.deepEqual(ongletsPour(presentiel), ONGLETS);
    assert.deepEqual(ongletsPour(enligne), ONGLETS);
    assert.deepEqual(ongletsPour({ formule: "feuvert" }).map((o) => o.id), ["feuvert"]);
    const maintenant = new Date("2026-12-06T08:00:00Z");
    for (const p of [presentiel, enligne]) {
      const sans = planningRappels({ profil: p, maintenant });
      const avecEtat = planningRappels({ profil: p, maintenant, declic: { statut: "actif", expiresAt: "2026-12-10T00:00:00Z" } });
      assert.deepEqual(avecEtat, sans, "un état DÉCLIC parasite ne change rien");
      assert.ok(sans.length > 0);
      assert.ok(sans.every((r) => !r.tag.startsWith("declic")));
    }
    assert.equal(synchroActive(presentiel), false);
    assert.equal(synchroActive(enligne), true);
    // Un client classique (code à 8 caractères) : /acces/verifier ne le concerne pas
    // et ses routes répondent comme avant.
    const inv = await (await worker.fetch(new Request("https://proxy.test/admin/invitations", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", Authorization: "Bearer " + ADMIN }, body: JSON.stringify({ libelle: "Paul P." }) }), env)).json();
    const act = await (await worker.fetch(new Request("https://proxy.test/auth/activer", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io" }, body: JSON.stringify({ code: inv.code }) }), env)).json();
    serveur += 400 * JOUR;
    const r = await worker.fetch(new Request("https://proxy.test/coach-sync", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", Authorization: "Bearer " + act.jeton }, body: JSON.stringify({ type: "pointage", date: "2028-01-10", dureeMin: 40, rpe: 6 }) }), env);
    assert.equal(r.status, 200, "aucune date de fin pour un client classique");
  });
});

// Correctifs du 4 décembre 2026 (test de bout en bout de la carte « Test M. »).
describe("DÉCLIC — correctifs du test de bout en bout", () => {
  const lire = async (chemin) => (await import("node:fs")).readFileSync(new URL("../" + chemin, import.meta.url), "utf8");

  test("charges et RPE : champ texte au clavier décimal (la virgule n'est plus jetée)", async () => {
    const src = await lire("app/src/ecrans/Declic.jsx");
    for (const champ of ["data-charge-declic", "data-rpe-declic"]) {
      const i = src.indexOf(champ);
      assert.ok(i > 0, champ + " présent");
      const balise = src.slice(src.lastIndexOf("<", i), src.indexOf("/>", i));
      assert.match(balise, /<TextInput/, champ + " doit être un TextInput");
      assert.match(balise, /type="text"/, champ + " doit être type=text");
      assert.match(balise, /inputMode="decimal"/, champ + " doit garder le clavier décimal");
      assert.doesNotMatch(balise, /CHAMP_RPE|type="number"/, champ + " ne doit pas être type=number");
    }
    // Et la saisie à virgule est bien lue : 62,5 kg reste 62,5 kg.
    const p = D.pointageDeclic({ numero: 1, date: "2026-12-04", dureeMin: "50", rpe: "6,5", charges: { presse: "62,5" } });
    assert.equal(p.evenement.rpe, 6.5);
    assert.match(p.evenement.note, /Presse à cuisses 62\.5 kg/);
  });

  test("Espace coach : Actualiser et les actions rechargent aussi les cartes DÉCLIC", async () => {
    const coach = await lire("app/src/ui/EspaceCoach.jsx");
    const declic = await lire("app/src/ui/DeclicCoach.jsx");
    assert.match(coach, /const recharger = async \(s = secret\) => \{\s*setTour\(\(t\) => t \+ 1\);/);
    assert.match(coach, /<CarteDeclicCoach secret=\{secret\} tour=\{tour\}/);
    assert.match(declic, /\}, \[secret, tour\]\);/);
  });
});

// Écran maintenu ouvert et inactif au-delà de l'échéance (5 décembre 2026).
// Horloge simulée : « serveur » est l'heure du Worker, le téléphone a la sienne
// (décalage), et le planificateur ci-dessous remplace setTimeout.
describe("écran DÉCLIC maintenu ouvert : blocage au terme exact", () => {
  function horloge(decalage = 0) {
    const timers = [];
    let n = 0;
    const h = {
      delais: [],
      maintenant: () => serveur + decalage,
      setTimer: (fn, ms) => {
        const id = ++n;
        h.delais.push(ms);
        timers.push({ id, fn, quand: serveur + ms });
        return id;
      },
      clearTimer: (id) => {
        const i = timers.findIndex((t) => t.id === id);
        if (i >= 0) timers.splice(i, 1);
      },
      actifs: () => timers.length,
      /** Avance l'heure du serveur jusqu'à `cible`, en tirant chaque minuteur à son heure (callbacks synchrones). */
      avancerJusqua(cible, tirerEnAvance = 0) {
        let avance = tirerEnAvance; // l'imprécision ne touche que le premier minuteur tiré
        for (;;) {
          timers.sort((a, b) => a.quand - b.quand);
          const t = timers[0];
          if (!t || t.quand - avance > cible) break;
          timers.shift();
          serveur = Math.max(serveur, t.quand - avance);
          avance = 0;
          t.fn();
        }
        serveur = Math.max(serveur, cible);
      }
    };
    return h;
  }

  async function carteActive() {
    const c = await admin("creer", { libelle: "Julie D." });
    const tel = telephone();
    const r = await D.activerCodeDeclic(c.code, tel, serveur);
    assert.equal(r.ok, true);
    return { tel, fin: Date.parse(r.etat.expiresAt) };
  }

  test("l'écran se ferme à la milliseconde de l'échéance, même si le téléphone est décalé de +40 jours", async () => {
    const { tel, fin } = await carteActive();
    const h = horloge(40 * JOUR);
    // Appli ouverte depuis l'activation, vérifiée toutes les 30 min : dernière vérification 10 min avant la fin.
    serveur = fin - 10 * 60000;
    const v = await D.verifierCarteDeclic(tel, h.maintenant());
    assert.equal(v.resultat, "actif");
    const reveils = [];
    const veille = D.surveillerEcheance({ lireEtat: () => D.lireEtatDeclic(tel), surEcheance: () => reveils.push(serveur), maintenant: h.maintenant, setTimer: h.setTimer, clearTimer: h.clearTimer });
    assert.equal(h.delais.at(-1), 10 * 60000, "réveil calé sur la fin du serveur, pas sur l'horloge du téléphone");
    h.avancerJusqua(fin - 1);
    assert.deepEqual(reveils, [], "pas de réveil 1 ms avant la fin");
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), h.maintenant()), "ok");
    h.avancerJusqua(fin);
    assert.deepEqual(reveils, [fin], "un seul réveil, à la fin exacte");
    // Le redessin ferme déjà le programme, sans attendre le réseau ni les 30 min.
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), h.maintenant()), "connexion");
    // Puis la vérification serveur tranche : écran de fin, 403 partout.
    const apres = await D.verifierCarteDeclic(tel, h.maintenant());
    assert.equal(apres.resultat, "expire");
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), h.maintenant()), "fin");
    const r = await syncCoach(tel, D.pointageDeclic({ numero: 1, date: "2027-01-04" }).evenement);
    assert.equal(r.status, 403);
    assert.equal((await r.json()).error, "acces_expire");
    assert.equal(h.actifs(), 0, "plus de minuteur après le réveil");
    veille.arreter();
  });

  test("hors ligne : la tolérance de 24 h reste bornée à l'échéance, le réveil ferme quand même", async () => {
    const { tel, fin } = await carteActive();
    const h = horloge();
    serveur = fin - 3600000; // dernière vérification réussie 1 h avant la fin, puis plus de réseau
    await D.verifierCarteDeclic(tel, h.maintenant());
    tel.fetch = async () => {
      throw new Error("hors ligne");
    };
    let reveils = 0;
    D.surveillerEcheance({ lireEtat: () => D.lireEtatDeclic(tel), surEcheance: () => reveils++, maintenant: h.maintenant, setTimer: h.setTimer, clearTimer: h.clearTimer });
    h.avancerJusqua(fin - 1);
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), h.maintenant()), "ok", "dans la tolérance, avant la fin");
    h.avancerJusqua(fin);
    assert.equal(reveils, 1);
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), h.maintenant()), "connexion", "bloqué à la fin alors que 24 h ne sont pas écoulées");
    assert.equal((await D.verifierCarteDeclic(tel, h.maintenant())).resultat, "hors-ligne");
    assert.equal(D.decisionAcces(D.lireEtatDeclic(tel), h.maintenant()), "connexion", "hors ligne : toujours bloqué, jamais rouvert");
  });

  test("délai borné à 2^31-1 ms, puis reprogrammé jusqu'à la fin", async () => {
    const { tel, fin } = await carteActive();
    const h = horloge();
    let reveils = 0;
    D.surveillerEcheance({ lireEtat: () => D.lireEtatDeclic(tel), surEcheance: () => reveils++, maintenant: h.maintenant, setTimer: h.setTimer, clearTimer: h.clearTimer });
    assert.equal(h.delais[0], D.DELAI_MAX_MS, "30 jours > 24,8 jours : premier minuteur plafonné");
    h.avancerJusqua(fin - 1);
    assert.equal(reveils, 0);
    h.avancerJusqua(fin);
    assert.equal(reveils, 1);
    assert.ok(h.delais.length >= 2 && h.delais.every((d) => d > 0 && d <= D.DELAI_MAX_MS));
  });

  test("réveil en avance (minuteur imprécis) : on reprogramme au lieu de conclure", async () => {
    const { tel, fin } = await carteActive();
    const h = horloge();
    serveur = fin - 3600000;
    await D.verifierCarteDeclic(tel, h.maintenant());
    let reveils = 0;
    D.surveillerEcheance({ lireEtat: () => D.lireEtatDeclic(tel), surEcheance: () => reveils++, maintenant: h.maintenant, setTimer: h.setTimer, clearTimer: h.clearTimer });
    h.avancerJusqua(fin - 1, 5000); // le minuteur tire 5 s trop tôt
    assert.equal(reveils, 0, "trop tôt : pas de blocage prématuré");
    assert.equal(h.actifs(), 1, "reprogrammé pour le reste");
    h.avancerJusqua(fin);
    assert.equal(reveils, 1);
  });

  test("retour au premier plan : rearmer() recalcule sur la nouvelle fin ; arreter() coupe tout", async () => {
    const { tel, fin } = await carteActive();
    const h = horloge();
    serveur = fin - 7200000;
    await D.verifierCarteDeclic(tel, h.maintenant());
    let reveils = 0;
    const veille = D.surveillerEcheance({ lireEtat: () => D.lireEtatDeclic(tel), surEcheance: () => reveils++, maintenant: h.maintenant, setTimer: h.setTimer, clearTimer: h.clearTimer });
    // Appli en arrière-plan : le minuteur du navigateur n'a pas tourné. Retour à 30 min de la fin.
    serveur = fin - 1800000;
    veille.rearmer();
    assert.equal(h.actifs(), 1, "un seul minuteur à la fois");
    assert.equal(h.delais.at(-1), 1800000);
    veille.arreter();
    assert.equal(h.actifs(), 0);
    h.avancerJusqua(fin + 1000);
    assert.equal(reveils, 0, "arrêté : aucun réveil");
    veille.rearmer();
    assert.equal(h.actifs(), 0, "arrêté : rearmer ne relance rien");
  });

  test("e) clients présentiel et en ligne inchangés : rien à surveiller, aucun minuteur", async () => {
    const h = horloge();
    // Aucun état DÉCLIC sur le téléphone d'un client ordinaire.
    const tel = telephone();
    const veille = D.surveillerEcheance({ lireEtat: () => D.lireEtatDeclic(tel), surEcheance: () => assert.fail("jamais"), maintenant: h.maintenant, setTimer: h.setTimer, clearTimer: h.clearTimer });
    assert.equal(h.delais.length, 0);
    assert.equal(D.delaiAvantEcheance(null, serveur), null);
    assert.equal(D.delaiAvantEcheance({ statut: "expire" }, serveur), null);
    assert.equal(D.delaiAvantEcheance({ statut: "actif" }, serveur), null, "pas de date de fin : rien");
    assert.equal(D.delaiAvantEcheance({ statut: "actif", expiresAt: new Date(serveur + 5000).toISOString(), ecartServeur: 2000 }, serveur), 3000);
    veille.arreter();
    // Un client en ligne converti (état effacé) : même chose, et ses routes répondent comme avant.
    const inv = await (await worker.fetch(new Request("https://proxy.test/admin/invitations", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", Authorization: "Bearer " + ADMIN }, body: JSON.stringify({ libelle: "Paul P." }) }), env)).json();
    const act = await (await worker.fetch(new Request("https://proxy.test/auth/activer", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io" }, body: JSON.stringify({ code: inv.code }) }), env)).json();
    serveur += 400 * JOUR;
    const r = await worker.fetch(new Request("https://proxy.test/coach-sync", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://coachneiram.github.io", Authorization: "Bearer " + act.jeton }, body: JSON.stringify({ type: "pointage", date: "2028-01-10", dureeMin: 40, rpe: 6 }) }), env);
    assert.equal(r.status, 200);
    for (const profil of [{ coachingMode: "presentiel", slots: [] }, { coachingMode: "enligne", slots: [] }]) assert.equal(D.declicActif(profil), false);
  });

  test("l'application branche la veille : réveil, retour au premier plan, nettoyage", () => {
    const app = readFileSync(new URL("../app/src/App.jsx", import.meta.url), "utf8");
    assert.match(app, /surveillerEcheance\(\{/);
    assert.match(app, /veille\.rearmer\(\)/);
    assert.match(app, /veille\.arreter\(\)/);
    assert.match(app, /\[pret, etatDeclic\]/);
  });
});
