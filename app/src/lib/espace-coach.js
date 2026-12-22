/**
 * Espace coach (24 octobre 2026) : les routes /admin du Worker, sans
 * terminal. Page à part (app/espace-coach.html), sans aucun lien depuis
 * l'application des clients.
 *
 * LE SECRET (ADMIN_SECRET) : tapé par le coach à chaque ouverture, gardé
 * dans une variable de la page et nulle part ailleurs — ni localStorage,
 * ni sessionStorage, ni cookie, ni adresse, ni console. Il ne part que dans
 * l'en-tête « Authorization: Bearer » vers le Worker déjà utilisé par
 * l'app (PROXY_BASE_URL). « Verrouiller » l'oublie ; 15 minutes sans
 * action aussi. Ce fichier n'importe pas lib/stockage.js.
 *
 * Erreurs du Worker (routeAdmin) : 401 secret refusé, 429 trop d'essais
 * (10 échecs par heure et par adresse), 404 ADMIN_SECRET absent ou trop
 * court côté serveur.
 */

import { PROXY_BASE_URL } from "./config.js";
import { passeportPourEnvoi } from "./feu-vert-passeport.js";

/** Oubli automatique du secret sans action. */
export const DELAI_VERROU_MS = 15 * 60000;

export const ERREURS_ESPACE_COACH = {
  401: "Secret refusé : vérifie ADMIN_SECRET (celui de Cloudflare).",
  429: "Trop d'essais : réessaie dans une heure.",
  404: "L'espace coach n'est pas activé sur le serveur (ADMIN_SECRET absent ou trop court dans Cloudflare).",
  "libelle-invalide": "Libellé refusé : prénom et initiale, 40 caractères au plus (ex. « Thomas B. »).",
  "client-inconnu": "Client inconnu ou révoqué.",
  "lien-invalide": "Lien refusé : il doit commencer par https:// (300 caractères au plus).",
  "semaine-invalide": "Semaine inconnue (1 à 6).",
  "cohorte-invalide": "Cohorte : lettres, chiffres ou tiret, 12 caractères au plus (ex. « 1 »).",
  // 25/11/2026 : sans date de début, l'application du membre ne saurait pas quand démarre son cycle.
  "cohorte-sans-date":
    "Cohorte refusée : elle n'a pas encore de date de début dans le proxy. Ajoute-la dans FV_DEBUT_COHORTES (worker/coach-neiram-proxy.js), redéploie le Worker, puis réessaie. Cohorte datée aujourd'hui : « 1 » (lundi 18 janvier 2027).",
  "parcours-invalide": "Parcours refusé : Reprise, Bases+ ou non fixé.",
  introuvable: "Pseudo ou publication introuvable.",
  // Carte DÉCLIC (4/12/2026).
  "deja-convertie": "Cette carte DÉCLIC est déjà convertie en suivi.",
  "pas-encore-activee": "Carte pas encore activée : ses 30 jours partiront à la 1re activation.",
  "type-invalide": "Conversion : présentiel ou en ligne.",
  "code-indisponible": "Code DÉCLIC impossible à générer : réessaie.",
  reseau: "Pas de connexion au serveur : réessaie.",
  indisponible: "Le serveur ne répond pas comme prévu : réessaie plus tard."
};

/** Message lisible d'une erreur levée par appelerAdmin. */
export function messageErreurAdmin(e) {
  const m = e && e.message;
  return ERREURS_ESPACE_COACH[m] || ERREURS_ESPACE_COACH.indisponible;
}

/**
 * POST vers une route /admin, secret dans l'en-tête seulement. Rend la
 * réponse ; lève une Error dont le message est le statut (« 401 »…), le
 * code d'erreur du Worker ou « reseau ».
 */
export async function appelerAdmin(chemin, corps, secret, env = globalThis) {
  secret = String(secret || "").trim();
  if (!secret) throw new Error("401");
  let r;
  try {
    r = await env.fetch(PROXY_BASE_URL + chemin, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + secret },
      body: JSON.stringify(corps || {}),
      credentials: "omit",
      referrerPolicy: "no-referrer"
    });
  } catch (e) {
    throw new Error("reseau");
  }
  if (r.status === 401 || r.status === 429 || r.status === 404) throw new Error(String(r.status));
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d || d.ok === false) throw new Error((d && d.error) || "indisponible");
  return d;
}

export const listeClients = (secret, env) => appelerAdmin("/admin/clients", {}, secret, env);
export const creerCode = ({ libelle, client }, secret, env) => appelerAdmin("/admin/invitations", client ? { client } : { libelle }, secret, env);
export const revoquerClient = (client, secret, env) => appelerAdmin("/admin/revoquer", { client }, secret, env);
/** Formule et « appli maintenue jusqu'au » d'un client (12/12/2026). formule « » : non renseignée (accès inchangé). */
export const clientFormule = ({ client, formule, appliJusqu, finAcces }, secret, env) =>
  appelerAdmin("/admin/clients/formule", { client, formule: formule || "", appli_jusqu: appliJusqu || "", fin_acces: finAcces || "" }, secret, env);
/**
 * Formules (règle finale de Marien, 12/12/2026) : l'appli est réservée au suivi hebdomadaire ; les autres offres se
 * suivent sur la plateforme. Doit rester identique à FORMULES_APPLI / FORMULES_PLATEFORME du proxy.
 */
export const FORMULES_CLIENT = [
  { id: "", libelle: "Formule non renseignée (accès inchangé)", appli: true },
  { id: "hebdo3", libelle: "Hebdo 3 mois · appli + plateforme", appli: true, ancienne: true },
  { id: "hebdo6", libelle: "Hebdo 6 mois · appli + plateforme", appli: true },
  { id: "hebdo12", libelle: "Hebdo 12 mois · appli + plateforme", appli: true },
  { id: "autonome90", libelle: "AUTONOME 90 · appli + plateforme", appli: true },
  { id: "cap90", libelle: "CAP 90 · appli + plateforme", appli: true },
  { id: "cap365", libelle: "CAP 365 · appli + plateforme", appli: true },
  { id: "mensuel", libelle: "Suivi Mensuel · plateforme", appli: false },
  { id: "enligne", libelle: "Coaching en ligne · plateforme", appli: false },
  { id: "elan", libelle: "ÉLAN · plateforme", appli: false },
  { id: "declic", libelle: "DÉCLIC · plateforme", appli: false },
  { id: "base30", libelle: "BASE 30 · plateforme", appli: false },
  { id: "analyse", libelle: "Analyse 4 Gestes · plateforme", appli: false },
  { id: "pack3", libelle: "Pack 3 séances · plateforme", appli: false },
  { id: "pack5", libelle: "Pack 5 séances · plateforme", appli: false },
  { id: "pack10", libelle: "Pack 10 séances · plateforme", appli: false }
];
/**
 * Formules a proposer pour un client. `ancienne` : plus vendue (hebdo 3 mois,
 * retire du site le 22/12/2026), visible seulement chez un client qui l'a deja.
 */
export const formulesPourClient = (actuelle) => FORMULES_CLIENT.filter((f) => !f.ancienne || f.id === actuelle);
export const presenceClients = (secret, env) => appelerAdmin("/admin/presence", {}, secret, env);
// Feu Vert (14 novembre 2026) : inscription des membres et Passeport.
export const feuVertListe = (secret, env) => appelerAdmin("/admin/feuvert", { action: "liste" }, secret, env);
// parcours (25/11/2026) : absent = inchangé, "" = non fixé, sinon reprise | basesplus.
export const feuVertEnregistrer = ({ client, cohorte, parcours, passeport, missions }, secret, env) =>
  appelerAdmin("/admin/feuvert", { action: "enregistrer", client, cohorte, ...(parcours !== undefined ? { parcours } : {}), passeport: passeportPourEnvoi(passeport), missions }, secret, env);
export const feuVertRetirer = (client, secret, env) => appelerAdmin("/admin/feuvert", { action: "retirer", client }, secret, env);
export const feuVertVideo = ({ cohorte, semaine, url }, secret, env) => appelerAdmin("/admin/feuvert", { action: "video", cohorte, semaine, url }, secret, env);
export const moderation = (action, cible, secret, env) => appelerAdmin("/admin/communaute", { action, ...(cible != null ? { cible: String(cible) } : {}) }, secret, env);

/** Libellé attendu par le Worker (LIBELLE_VALIDE) : on prévient avant l'envoi. */
/** Carte DÉCLIC (4/12/2026) : routes /admin/declic/*. */
export const declicCreer = (libelle, secret, env) => appelerAdmin("/admin/declic/creer", { libelle }, secret, env);
export const declicListe = (secret, env) => appelerAdmin("/admin/declic/liste", {}, secret, env);
export const declicFin = (client, secret, env) => appelerAdmin("/admin/declic/fin", { client }, secret, env);
export const declicConvertir = (client, type, secret, env) => appelerAdmin("/admin/declic/convertir", { client, type }, secret, env);

export const TEXTES_DECLIC_COACH = {
  titre: "Cartes DÉCLIC",
  aide: "Une carte = un code DECLIC-XXXXXX. 30 jours stricts à partir de la 1re activation par le client (heure du serveur), sans prolongation.",
  libelle: "Prénom et initiale (ex. Julie M.)",
  creer: "Créer une carte",
  nouveau: (c) => "Code à donner au client : " + c,
  copier: "Copier le code",
  aucune: "Aucune carte DÉCLIC.",
  attenteTitre: "Ventes Stripe : code pas encore reçu par l'acheteur",
  attenteAide: "Paiement reçu, mais l'e-mail automatique n'est pas (encore) parti. Nouvel essai toutes les 15 min ; sinon transmets le code toi-même (coordonnées dans Stripe → Paiements).",
  attenteLigne: (v) =>
    v.libelle +
    " · " +
    v.code +
    " · " +
    new Date(Number(v.cree_le)).toLocaleDateString("fr-FR") +
    " · " +
    (Number(v.essais) >= 20 ? "plus de nouvel essai : transmets le code toi-même" : (Number(v.essais) || 0) + " essai(s)"),
  statut: { "non-active": "pas encore activée", actif: "active", expire: "terminée", converti: "convertie" },
  ligne: (c) => c.libelle + " · " + (TEXTES_DECLIC_COACH.statut[c.statut] || c.statut) + (c.statut === "actif" ? " · " + c.jours_restants + " j" : "") + " · " + (Number(c.seances) || 0) + "/8",
  terminer: "Terminer",
  presentiel: "Convertir : présentiel",
  confirmerFin: (l) => "Terminer maintenant la carte DÉCLIC de " + l + " ? Son application passera à l'écran de fin.",
  confirmerConversion: (l, t) => "Convertir la carte de " + l + " en suivi " + t + " ? Son application redevient complète, historique gardé.",
  ok: "C'est fait."
};

export const libelleValide = (l) => /^[\p{L}\p{N} .'-]{1,40}$/u.test(String(l || "").trim());

const dateCourte = (ms) => (ms ? new Date(Number(ms)).toLocaleDateString("fr-FR") : "");

const dateIso = (iso) => (iso ? new Date(iso + "T12:00:00").toLocaleDateString("fr-FR") : "");

/**
 * Bloc « Présence » (Smart Coach, 25 octobre 2026) : les plus inactifs
 * d'abord (critique, attention, puis jours sans saisie), les clients sans
 * aucune présence à la fin.
 */
export function trierPresence(liste) {
  const rang = { critique: 3, attention: 2 };
  return [...(liste || [])].sort((a, b) => {
    const sa = a.jours == null ? -1 : a.jours;
    const sb = b.jours == null ? -1 : b.jours;
    return (rang[b.niveau] || 0) - (rang[a.niveau] || 0) || sb - sa;
  });
}

/** État d'un client pour la liste. */
export function etatClient(c) {
  if (c.revoque_le) return "revoque";
  return Number(c.jetons) > 0 ? "actif" : "sans-jeton";
}

export const TEXTES_ESPACE_COACH = {
  titre: "Espace coach",
  intro: "Réservé au coach. Ton secret (ADMIN_SECRET) reste dans cette page le temps de la visite : il n'est enregistré nulle part et s'oublie après 15 minutes sans action.",
  secret: "ADMIN_SECRET",
  ouvrir: "Ouvrir l'espace coach",
  verrouiller: "Verrouiller",
  verrouille: "Espace verrouillé : le secret est oublié.",
  verrouAuto: "15 minutes sans action : espace verrouillé, le secret est oublié.",
  chargement: "Chargement…",
  actualiser: "Actualiser",
  // Clients.
  clientsTitre: "Clients",
  aucunClient: "Aucun client pour l'instant.",
  creeLe: (ms) => `créé le ${dateCourte(ms)}`,
  revoqueLe: (ms) => `révoqué le ${dateCourte(ms)}`,
  jetons: (n) => `${n} téléphone${n > 1 ? "s" : ""} actif${n > 1 ? "s" : ""}`,
  sansJeton: "code pas encore activé",
  nouveauCodeClient: "Nouveau code",
  revoquer: "Révoquer",
  formule: "Formule",
  appliJusqu: "Appli maintenue jusqu'au",
  finAcces: "Fin d'engagement (dernier jour)",
  enregistrerFormule: "Enregistrer",
  formuleOk: (libelle) => `Formule de ${libelle} enregistrée.`,
  aideFormule: "Appli réservée au suivi hebdomadaire (Hebdo 3, 6, 12 mois, AUTONOME 90, CAP 90, CAP 365). Les autres offres se suivent sur la plateforme. « Appli maintenue jusqu'au » : un client actuel garde l'appli jusqu'à la fin de sa période en cours.",
  confirmerRevoquer: (l) =>
    `Révoquer ${l} ? Ses téléphones perdent l'accès (IA, synchro), et il sort aussi des défis entre amis et de la communauté : profil, chiffres et publications effacés.`,
  revoqueOk: (l) => `${l} est révoqué.`,
  // Codes.
  codeTitre: "Créer un code d'accès",
  codeAide: "Pour un nouveau client : prénom et initiale (« Thomas B. »). Pour un client qui a perdu son code ou changé de téléphone : « Nouveau code » dans la liste.",
  libelle: "Prénom N.",
  creerCode: "Créer le code",
  codePour: (l) => `Code pour ${l}`,
  expire: (iso) => `Usage unique, valable jusqu'au ${new Date(iso).toLocaleDateString("fr-FR")}. Il ne sera plus affiché : copie-le maintenant.`,
  copier: "Copier",
  copie: "Copié",
  masquerCode: "J'ai noté le code",
  // Présence (Smart Coach).
  presenceTitre: "Présence",
  presenceAide:
    "Coaching en ligne. Jours depuis la dernière saisie dans l'appli (repas, séance, pesée, journal) ; une simple ouverture ne compte pas. Chaque matin, une alerte part dans ton classeur à 4 jours (attention) et à 7 jours (critique).",
  aucunePresence: "Aucun client pour l'instant.",
  jamaisVu: "aucune présence reçue : code pas activé, ou appli pas ouverte depuis la mise à jour",
  derniereSaisie: (iso) => (iso ? `dernière saisie le ${dateIso(iso)}` : "aucune saisie notée"),
  vuLe: (ms) => `appli ouverte le ${dateCourte(ms)}`,
  joursSansSaisie: (n) => (n === 0 ? "actif aujourd'hui" : `${n} jour${n > 1 ? "s" : ""} sans saisie`),
  niveauPresence: { critique: "🔴 critique", attention: "⚠️ attention" },
  aJour: "à jour",
  alerteEnvoyee: (niveau) => `alerte « ${niveau} » envoyée`,
  // Modération.
  moderationTitre: "Modération de la communauté",
  aucunSignalement: "Aucun signalement en attente.",
  signalement: (type, n) => `${type === "profil" ? "Profil" : "Publication"} · ${n} signalement${n > 1 ? "s" : ""}`,
  motifs: (m) => `Motifs : ${m}`,
  publication: (n, apercu) => `n° ${n} — ${apercu || ""}`,
  masquer: "Masquer",
  afficher: "Afficher",
  supprimer: "Supprimer",
  confirmerSupprimer: "Supprimer définitivement ? Ce qui est supprimé ne revient pas.",
  masques: "Profils masqués",
  profilTitre: "Agir sur un profil",
  pseudo: "Pseudo",
  publicationTitre: "Agir sur une publication",
  numero: "Numéro de la publication",
  fait: "C'est fait."
};
