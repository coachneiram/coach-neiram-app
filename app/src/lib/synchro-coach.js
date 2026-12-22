/**
 * Synchronisation vers le coach.
 *
 * Un pointage perdu ne se voit pas : le client croit avoir pointe, le coach
 * ne recoit rien, personne ne s'en apercoit. La file d'attente ne relache
 * donc un evenement qu'une fois sa reception confirmee par le proxy.
 *
 * C'est le comportement corrige en phase 1. L'ancienne version postait en
 * mode « no-cors », ce qui rendait la reponse illisible : un refus etait
 * traite comme un succes et l'evenement disparaissait.
 */

import { PROXY_BASE_URL } from "./config.js";
import { enTetesAcces } from "./acces.js";
import { CLES_ANNEXES, charger, enregistrer } from "./stockage.js";
import { creneauPourDate, enLigne, slotDayLabel } from "./semaine.js";
import { niveauAlerte } from "./gravite-alertes.js";

/** Au-dela, on abandonne les plus anciens : une file sans fin ne sert personne. */
const TAILLE_MAX_FILE = 40;

/** Types acceptes par le proxy et par le script coach. */
export const TYPES_EVENEMENTS = [
  "pointage",
  "justification",
  "semaine_difficile",
  "alerte_semaines_difficiles",
  "alerte_seances_manquees",
  "alerte_decalages",
  "resume_hebdo",
  "alerte_sommeil_stress",
  // Autre sport (course, velo, foot...) : une ligne dans le Journal du coach.
  "activite",
  // Smart Coach (25 octobre 2026). L'inactivite est detectee par le Worker
  // (route /presence et tache planifiee) : l'application ne l'envoie jamais,
  // le proxy la refuse si elle vient d'un telephone. Le poids et la
  // nutrition partent de l'application (lib/alertes-smart.js).
  "alerte_inactivite",
  "alerte_poids",
  "alerte_nutrition",
  // Feu Vert (14 novembre 2026) : check-in du lundi (lib/feu-vert.js).
  "checkin_feu_vert",
  // Carte DÉCLIC (4 décembre 2026) : séance pointée (lib/declic.js). La fin
  // de carte (8e séance, J+21) est produite par le Worker, jamais ici.
  "declic",
  "alerte_declic_fin"
];

/**
 * Evenements qui decrivent un ETAT de la semaine : un nouvel envoi remplace
 * celui qui attend encore en file pour le meme client et la meme semaine,
 * au lieu de s'y ajouter. Les pointages et justifications, eux, sont des
 * faits distincts et s'accumulent.
 */
const REMPLACABLES = [
  "semaine_difficile",
  "alerte_semaines_difficiles",
  "alerte_seances_manquees",
  "alerte_decalages",
  "resume_hebdo",
  "alerte_sommeil_stress",
  // Un check-in renvoye pour la meme semaine remplace celui qui attend.
  "checkin_feu_vert"
];

/**
 * La synchro est-elle active pour ce client ?
 *
 * Activee d'office pour le coaching en ligne (4 octobre 2026) : le script
 * Google v2.1 et le secret du proxy sont en place. L'application ne connait
 * ni l'adresse du script ni le secret : elle poste au proxy, qui ajoute le
 * secret et transmet. L'ancien champ « lien de synchro » du profil reste
 * reconnu pour les clients qui l'avaient rempli.
 */
export function synchroActive(profil) {
  if (enTestLocal() && !synchroLocaleAutorisee()) return false;
  // Feu Vert (coaching collectif en ligne, 14 novembre 2026) : pointages et
  // check-ins partent au coach comme en coaching en ligne individuel.
  // Carte DÉCLIC (4/12/2026) : ses pointages « declic » partent au coach.
  return !!profil && (enLigne(profil) || profil.formule === "feuvert" || profil.formule === "declic" || !!profil.coachSyncUrl);
}

/**
 * Application servie en local (tests de fumee, developpement) : rien ne
 * part vers le vrai proxy, donc rien n'arrive dans le classeur du coach.
 * Constate le 4 octobre 2026 : un test de fumee sans interception postait
 * de fausses alertes « Marien » en production a chaque passage de la CI.
 * Un test qui intercepte /coach-sync l'autorise explicitement avec
 * localStorage « cn_synchro_locale » = « 1 ».
 */
function enTestLocal() {
  try {
    return typeof location !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  } catch (e) {
    return false;
  }
}

function synchroLocaleAutorisee() {
  try {
    return globalThis.localStorage && globalThis.localStorage.getItem("cn_synchro_locale") === "1";
  } catch (e) {
    return false;
  }
}

/**
 * Met un evenement en file, puis tente de vider la file.
 * Renvoie false si la synchro n'est pas active pour ce client.
 */
export async function envoyerEvenement(profil, evenement) {
  if (!synchroActive(profil)) return false;

  // Gravite (Smart Coach) : toute alerte porte un niveau, celui qu'elle
  // annonce ou celui de la table (lib/gravite-alertes.js).
  const niveau = niveauAlerte(evenement);
  const charge = {
    ...evenement,
    ...(niveau ? { niveau } : {}),
    client: (profil && (profil.name || profil.firstName)) || "Client sans prénom",
    envoyeLe: new Date().toISOString()
  };

  const file = charger(CLES_ANNEXES.outboxCoach, []);
  const remplace = (e) =>
    REMPLACABLES.includes(charge.type) &&
    e && e.type === charge.type && e.weekKey === charge.weekKey && e.client === charge.client;
  const nouvelle = (Array.isArray(file) ? file : [])
    .filter((e) => !remplace(e))
    .concat([charge])
    .slice(-TAILLE_MAX_FILE);
  enregistrer(CLES_ANNEXES.outboxCoach, nouvelle);

  await viderFile(profil);
  return true;
}

/**
 * Tente d'envoyer tout ce qui attend. Ce qui echoue reste en file.
 *
 * Renvoie le nombre d'evenements effectivement remis.
 */
export function viderFile(profil) {
  // Un seul vidage a la fois : deux vidages simultanes (ouverture de
  // l'application et alerte, par exemple) enverraient deux fois le meme
  // pointage au coach.
  const suite = vidageEnCours.then(() => viderFileMaintenant(profil));
  vidageEnCours = suite.catch(() => 0);
  return suite;
}

let vidageEnCours = Promise.resolve(0);

async function viderFileMaintenant(profil) {
  if (!synchroActive(profil)) return 0;

  const file = charger(CLES_ANNEXES.outboxCoach, []);
  if (!Array.isArray(file) || !file.length) return 0;

  const remisCles = [];
  for (const evenement of file) {
    const remis = await remettre(evenement);
    if (remis === TROP_DE_REQUETES) break; // le reste repartira plus tard, sans user le quota du jour
    if (remis) remisCles.push(JSON.stringify(evenement));
  }

  // On relit la file : un evenement ajoute pendant les envois ne doit pas
  // etre efface par la reecriture. Seuls les evenements remis la quittent.
  const aRetirer = {};
  for (const cle of remisCles) aRetirer[cle] = (aRetirer[cle] || 0) + 1;
  const actuelle = charger(CLES_ANNEXES.outboxCoach, []);
  const restants = (Array.isArray(actuelle) ? actuelle : []).filter((evenement) => {
    const cle = JSON.stringify(evenement);
    if (aRetirer[cle] > 0) {
      aRetirer[cle] -= 1;
      return false;
    }
    return true;
  });
  enregistrer(CLES_ANNEXES.outboxCoach, restants);
  return remisCles.length;
}

const TROP_DE_REQUETES = "trop-de-requetes";

/** Un envoi. Renvoie true seulement si la reception est confirmee ; TROP_DE_REQUETES sur un 429. */
async function remettre(evenement) {
  try {
    const reponse = await fetch(PROXY_BASE_URL + "/coach-sync", {
      method: "POST",
      // Jeton du client (17 octobre 2026) : sans lui, le proxy refuse (401)
      // et l'evenement reste en file jusqu'a l'activation du code.
      headers: { "Content-Type": "application/json", ...enTetesAcces() },
      body: JSON.stringify(evenement)
    });
    // Membre Feu Vert (25/11/2026) : le proxy refuse tout evenement hors de
    // son ecran (403 reserve-coaching-individuel). Definitif : retire de la
    // file plutot que renvoye a chaque ouverture.
    if (reponse.status === 403) {
      const refus = await reponse.json().catch(() => ({}));
      if (refus && refus.error === "reserve-coaching-individuel") return true;
      // reserve-declic : pointage DÉCLIC resté en file après conversion par
      // Marien (le client n'est plus DÉCLIC) — retiré aussi.
      if (refus && refus.error === "reserve-declic") return true;
      // Formule suivie sur la plateforme seulement (12/12/2026) : le pointage ne partira jamais — retiré.
      if (refus && (refus.error === "formule-plateforme" || refus.error === "suivi-termine")) return true;
      // Carte DÉCLIC terminée : l'accès est fermé (403 partout), une séance
      // restée en file ne partira plus jamais — retirée plutôt que renvoyée.
      if (refus && refus.error === "acces_expire" && evenement && evenement.type === "declic") return true;
    }
    if (reponse.status === 429) return TROP_DE_REQUETES;
    if (!reponse.ok) return false;
    // Le proxy repond { ok: false } quand le script coach refuse l'envoi :
    // un statut 200 ne suffit donc pas a conclure.
    const donnees = await reponse.json().catch(() => ({ ok: true }));
    return donnees.ok !== false;
  } catch (e) {
    // Hors ligne : l'evenement reste en file et repartira plus tard.
    return false;
  }
}

/**
 * Pointage a envoyer au coach quand un client en ligne enregistre une
 * seance depuis le constructeur (demande du coach du 4 octobre 2026 : ces
 * seances comptaient deja comme creneau tenu dans l'application, mais
 * n'apparaissaient jamais dans le Journal du coach). Null hors coaching en
 * ligne. L'heure reelle n'est connue que pour une seance du jour.
 */
export function pointageDepuisSeance(profil, seance, { aujourdhui, heure } = {}) {
  if (!enLigne(profil) || !seance || !seance.date) return null;
  const creneau = creneauPourDate(profil, seance.date);
  return {
    type: "pointage",
    date: seance.date,
    creneau: creneau ? slotDayLabel(creneau.day) + (creneau.time ? " " + creneau.time : "") : "hors créneau",
    lieu: creneau ? creneau.place || "" : "",
    heureReelle: seance.startTime || (seance.date === aujourdhui && heure ? heure : ""),
    dureeMin: seance.durationMin,
    rpe: seance.rpe,
    note: String(seance.notes || "").trim()
  };
}

/** Nombre d'evenements en attente, pour information. */
export function enAttente() {
  const file = charger(CLES_ANNEXES.outboxCoach, []);
  return Array.isArray(file) ? file.length : 0;
}
