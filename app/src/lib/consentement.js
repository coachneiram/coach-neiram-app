/**
 * Accord explicite avant d'envoyer des donnees a l'IA.
 *
 * Regle Apple 5.1.2 (i) : dire clairement quand des donnees personnelles
 * partent chez un tiers, IA comprise, et obtenir une permission explicite
 * AVANT. Le RGPD demande la meme transparence. Ce qui part : la photo, le
 * texte saisi, le PDF d'un programme, ou le resume de la semaine (moyennes de poids, calories,
 * pas, sommeil...) pour un bilan. Destinataire : Google (Gemini), via le
 * proxy de Coach Neiram, qui ne garde rien. Repris de l'app Neiram le 24
 * octobre 2026 : des donnees de sante (poids, sommeil, douleurs) peuvent
 * partir, et le RGPD (art. 9) demande un accord explicite pour cela.
 *
 * Fonctionnement : au premier appel IA, l'ecran d'accord s'ouvre
 * (EcranConsentementIa). Accepte : l'appel part, et l'accord est garde
 * sur ce telephone
 * (une sauvegarde ne le retablit jamais : lib/stockage.js). Refuse : l'appel n'a pas lieu, et la
 * question sera reposee a la prochaine utilisation. L'accord se retire a
 * tout moment dans les Reglages.
 *
 * VERSION : a incrementer si ce qui part change de nature (nouveau
 * destinataire, nouvelle donnee) : l'accord sera redemande.
 * Version 2 (29 octobre 2026) : le programme d'entrainement du client, en
 * photo, en PDF ou en texte, part aussi a Google pour etre lu.
 * Version 3 (27 decembre 2026) : le bilan de la semaine joignait les photos
 * du corps, et l'ecran ne parlait que d'un « resume chiffre ». Les douleurs,
 * les notes et les mensurations sont maintenant nommees, et les photos du
 * corps ont leur propre case, jamais cochee d'avance.
 */

import { definirConsentementIa } from "./ia.js";
import { CLE_ACCORD_IA } from "./stockage.js";

export const CLE = CLE_ACCORD_IA;
export const VERSION = 3;

function lire(stockage = globalThis.localStorage) {
  try {
    const v = JSON.parse(stockage.getItem(CLE) || "null");
    return v && typeof v === "object" ? v : null;
  } catch (e) {
    return null;
  }
}

/** L'accord en vigueur : { le, photosCorps } ou null. */
export function accordDonne(stockage) {
  const v = lire(stockage);
  return v && v.accepte === true && v.version === VERSION ? { le: v.le, photosCorps: v.photosCorps === true } : null;
}

export function enregistrerAccord(accepte, stockage = globalThis.localStorage, maintenant = new Date(), photosCorps = false) {
  try {
    if (accepte)
      stockage.setItem(CLE, JSON.stringify({ accepte: true, version: VERSION, le: maintenant.toISOString(), photosCorps: photosCorps === true }));
    else stockage.removeItem(CLE);
  } catch (e) {
    // Memoire pleine : garder l'ancien accord laisserait partir des photos
    // que la personne vient de refuser. On l'efface, il sera redemande.
    try {
      stockage.removeItem(CLE);
    } catch (e2) {
      // Stockage refuse : rien n'est lisible non plus, l'accord sera redemande.
    }
  }
}

/** Les photos du corps peuvent-elles partir avec le bilan ? Non par defaut. */
export const photosCorpsPermises = (stockage) => Boolean(accordDonne(stockage)?.photosCorps);

/** Case des Reglages : change seulement le choix des photos, l'accord reste. Rend l'accord en vigueur. */
export function definirPhotosCorps(permises, stockage = globalThis.localStorage) {
  const accord = accordDonne(stockage);
  if (accord) enregistrerAccord(true, stockage, new Date(accord.le), permises);
  return accordDonne(stockage);
}

/* Ouverture de l'ecran : une seule demande a la fois, partagee. */
let demandeEnCours = null;
const ecouteurs = new Set();

export function surDemandeAccord(f) {
  ecouteurs.add(f);
  return () => ecouteurs.delete(f);
}

/** Appele par l'ecran quand la personne repond. */
let repondre = null;
export function repondreAccord(accepte, photosCorps = false) {
  enregistrerAccord(accepte, undefined, undefined, photosCorps);
  if (repondre) repondre(Boolean(accepte));
  repondre = null;
  demandeEnCours = null;
}

/** Rend une promesse : true si l'appel IA peut partir. */
export function verifierAccord() {
  if (accordDonne()) return Promise.resolve(true);
  // Aucun ecran pour demander (tests, ecran pas encore monte) : on refuse.
  if (!ecouteurs.size) return Promise.resolve(false);
  if (!demandeEnCours) {
    demandeEnCours = new Promise((resoudre) => {
      repondre = resoudre;
    });
    ecouteurs.forEach((f) => f());
  }
  return demandeEnCours;
}

/** A appeler une fois au demarrage (main.jsx). */
export function brancherConsentement() {
  definirConsentementIa(verifierAccord);
}

/** Textes de l'ecran d'accord et du bloc des Reglages. */
export const TEXTES_ACCORD = {
  titre: "Ton accord pour l'IA",
  intro: "Pour te répondre, cette fonction envoie au service d'IA de Google (Gemini) :",
  envoye: [
    "la photo, le PDF ou le texte que tu soumets (repas, recette, séance, programme d'entraînement, question) ;",
    "pour un bilan : le résumé chiffré de ta semaine ou de ton mois (poids, mensurations, calories, séances, pas, sommeil, stress…), tes douleurs signalées et tes notes ;",
    "ton profil utile à la réponse (objectif, régime, allergies)."
  ],
  conditions:
    "L'envoi passe par le serveur de Coach Neiram, sans ton nom ni ton e-mail, et ce serveur ne garde rien après la réponse. Google traite ces informations selon les conditions de son service Gemini. Rien ne part sans cet accord, et tu peux le retirer à tout moment dans les Réglages.",
  photosCorps: "Joindre aussi mes photos de progression au bilan de la semaine",
  photosCorpsAide: "Facultatif. Ces photos de ton corps (face, profil, dos) partent alors à Google avec ton bilan. Sans elles, il se fait sur tes chiffres.",
  refuser: "Refuser",
  accepter: "J'accepte",
  blocTitre: "Fonctions IA",
  blocTexte: (date, photosCorps = false) =>
    `Accord donné le ${date} pour envoyer au service d'IA tes photos de repas, tes programmes d'entraînement, tes textes et tes résumés de bilan${photosCorps ? ", et tes photos de progression avec le bilan de la semaine" : ""}. Sans cet accord, rien n'est envoyé : l'accord te sera redemandé à la prochaine utilisation.`,
  retirer: "Retirer mon accord"
};
