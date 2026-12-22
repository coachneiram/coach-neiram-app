/**
 * Carte cadeau DÉCLIC (4 décembre 2026).
 *
 * Une carte à 99 € donne 30 jours d'accès à un programme de 8 séances en
 * salle (A/B en alternance), à partir de la 1re activation du code
 * DECLIC-XXXXXX. La date de fin est fixée et vérifiée par le Worker, à
 * l'heure du SERVEUR : changer la date du téléphone n'y change rien.
 *
 * Ce fichier ne fait que de la donnée et des décisions pures, testables
 * sans navigateur. Les écrans sont dans ecrans/Declic.jsx.
 *
 * Stockage :
 *   - le jeton reste dans « acces_neiram » (lib/acces.js), comme pour tout
 *     client : la synchro coach le joint déjà à chaque envoi ;
 *   - l'état de la carte vit dans « acces_declic » et l'identifiant du
 *     téléphone dans « acces_appareil ». Ni « cn_ » ni « coach_ » : la
 *     sauvegarde ne les emporte jamais, une restauration ne les remplace pas.
 *
 * Ce que l'application ne peut PAS garantir seule : masquer des onglets
 * est un confort d'affichage. La vraie barrière est côté serveur : après
 * la date de fin, toutes les routes répondent 403 acces_expire, et un
 * client DÉCLIC ne peut envoyer au coach que ses pointages « declic ».
 */

import { PROXY_BASE_URL } from "./config.js";
import { CLE_ACCES, activerCode } from "./acces.js";
import { videoExercice } from "./constructeur-seances.js";

export const FORMULE_DECLIC = "declic";
export const CLE_DECLIC = "acces_declic";
export const CLE_APPAREIL = "acces_appareil";
export const SEANCES_DECLIC = 8;
/** Hors ligne, l'accès reste ouvert 24 h après la dernière vérification réussie. */
export const TOLERANCE_HORS_LIGNE_MS = 24 * 3600 * 1000;
const MS_JOUR = 24 * 3600 * 1000;
export const TELEPHONE_MARIEN = "33675359069";
export const MESSAGE_WHATSAPP = "Bonjour Marien, j'ai terminé mon programme DÉCLIC et je veux continuer";
export const LIEN_WHATSAPP = "https://wa.me/" + TELEPHONE_MARIEN + "?text=" + encodeURIComponent(MESSAGE_WHATSAPP);

export const declicActif = (profil) => !!profil && profil.formule === FORMULE_DECLIC;

// ─────────────────────────────────────────────────────────────────────
// Programme
// ─────────────────────────────────────────────────────────────────────

export const ECHAUFFEMENT_DECLIC = "Échauffement 5 min : vélo ou rameur, puis mobilité hanches et épaules.";
/**
 * Repères alimentaires de base (onglet Nutrition DÉCLIC). Repris mot pour
 * mot de l'aide de l'application (lib/aide.js, « portions ») : ce sont ceux
 * de Marien, pas de nouveaux conseils.
 */
export const REPERES_ALIMENTAIRES = [
  "Tes repères : 5 fruits et légumes par jour, 3 portions de protéines (une à chaque repas).",
  "1 portion de fruit : 1 pomme, 1 banane, 1 poignée de fruits rouges. De légumes : 1 poignée, crus ou cuits, ou un bol de soupe. De protéines : 1 paume de main de viande ou de poisson, 2 œufs, 1 portion de tofu."
];

export const CONSIGNE_CHARGE = "Si tu fais toutes les répétitions à RPE ≤ 6, augmente la charge au palier suivant la séance d'après.";

/**
 * Exercices. « nom » est le libellé affiché, « video » le nom du catalogue
 * de vidéos (lib/catalogues.js). Type : force (séries × reps, charge
 * notée), gainage (séries × secondes), cardio (10 min, pas de charge).
 */
export const PROGRAMME_DECLIC = {
  A: [
    { id: "presse", nom: "Presse à cuisses", video: "Presse à cuisses", type: "force" },
    { id: "tirage-vertical", nom: "Tirage vertical", video: "Tirage vertical poitrine", type: "force" },
    { id: "chest-press", nom: "Chest press machine", video: "Développé poitrine machine", type: "force" },
    { id: "leg-curl", nom: "Leg curl assis", video: "Leg curl assis", type: "force" },
    { id: "planche", nom: "Planche", video: "Gainage planche", type: "gainage" },
    { id: "marche-inclinee", nom: "Marche inclinée", video: "Marche inclinée (tapis)", type: "marche" }
  ],
  B: [
    { id: "leg-extension", nom: "Leg extension", video: "Leg extension", type: "force" },
    { id: "rowing-assis", nom: "Tirage horizontal assis (machine)", video: "Tirage horizontal assis", type: "force" },
    { id: "developpe-epaules", nom: "Développé épaules machine", video: "Développé épaules machine", type: "force" },
    { id: "fentes-arriere", nom: "Fentes arrière (poids du corps)", video: "Fentes arrière", type: "poidsDuCorps" },
    { id: "gainage-lateral", nom: "Gainage latéral", video: "Gainage latéral", type: "gainage" },
    { id: "velo", nom: "Vélo", video: null, type: "velo" }
  ]
};

/** Lettre de la séance n (1 à 8) : A, B, A, B… */
export const lettreSeance = (n) => (n % 2 === 1 ? "A" : "B");

/** Séances 1 à 4 : semaines 1-2 ; séances 5 à 8 : semaines 3-4 (2 séances par semaine). */
export const blocSeance = (n) => (n <= 4 ? 1 : 2);

/** Prescription d'un exercice pour la séance n. */
export function prescription(exo, n) {
  const bloc = blocSeance(n);
  if (exo.type === "gainage") return bloc === 1 ? "2 × 20 s" : "3 × 30 s";
  if (exo.type === "marche") return "10 min · pente 6-8 % · 4,5-5,5 km/h";
  if (exo.type === "velo") return "10 min · facile à modéré";
  const base = bloc === 1 ? "2 × 12 · RPE 6" : "3 × 10-12 · RPE 7";
  return exo.type === "poidsDuCorps" ? base + " (par jambe)" : base;
}
export const REPOS_DECLIC = "Repos 90 s entre les séries.";

/** Séance n complète, prête à afficher. */
export function seanceDeclic(n) {
  const numero = Math.min(SEANCES_DECLIC, Math.max(1, Math.round(Number(n) || 1)));
  const lettre = lettreSeance(numero);
  return {
    numero,
    lettre,
    echauffement: ECHAUFFEMENT_DECLIC,
    repos: REPOS_DECLIC,
    exercices: PROGRAMME_DECLIC[lettre].map((e) => ({
      ...e,
      prescription: prescription(e, numero),
      lienVideo: e.video ? videoExercice(e.video) : null,
      avecCharge: e.type === "force"
    }))
  };
}

// ─────────────────────────────────────────────────────────────────────
// Séances pointées (stockées avec les autres séances, source « declic »)
// ─────────────────────────────────────────────────────────────────────

/**
 * Séances DÉCLIC de la carte en cours : à partir de `depuis` (AAAA-MM-JJ,
 * veille de l'activation, voir debutCarte). Une 2e carte sur le même
 * téléphone n'hérite donc pas des séances de la 1re.
 */
export const seancesDeclic = (seances, depuis = null) =>
  (Array.isArray(seances) ? seances : [])
    .filter((s) => s && s.source === "declic" && typeof s.date === "string" && (!depuis || s.date >= depuis))
    .sort((a, b) => a.date.localeCompare(b.date));

/** Veille (date locale) de l'activation de la carte, ou null. */
export function debutCarte(etat) {
  const t = etat && Date.parse(etat.activeLe || "");
  if (!t) return null;
  const d = new Date(t - MS_JOUR);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/**
 * Séances faites : une par jour au plus (le serveur compte de même), 8 au
 * plus. Le plus grand du téléphone et du serveur : un téléphone effacé
 * retrouve le compte du serveur, un pointage pas encore parti compte déjà.
 */
export function compteurDeclic(seances, seancesServeur = 0, depuis = null) {
  const jours = new Set(seancesDeclic(seances, depuis).map((s) => s.date));
  return Math.min(SEANCES_DECLIC, Math.max(jours.size, Number(seancesServeur) || 0));
}

export const pointeeLe = (seances, date, depuis = null) => seancesDeclic(seances, depuis).some((s) => s.date === date);

const nombre = (v) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 && n < 1000 ? Math.round(n * 10) / 10 : null;
};

/**
 * Pointage d'une séance : la séance à garder sur le téléphone et
 * l'événement « declic » pour le classeur du coach.
 */
export function pointageDeclic({ numero, date, heure = "", dureeMin, rpe, note = "", charges = {} }) {
  const s = seanceDeclic(numero);
  const chargesPropres = {};
  for (const e of s.exercices) {
    const kg = e.avecCharge ? nombre(charges[e.id]) : null;
    if (kg != null) chargesPropres[e.id] = kg;
  }
  const duree = Math.min(300, Math.max(0, Math.round(Number(dureeMin) || 0))) || null;
  const r = Number(String(rpe ?? "").replace(",", "."));
  // RPE au demi-point (même champ que le reste de l'application), 1 à 10.
  const effort = Number.isFinite(r) && r >= 1 ? Math.min(10, Math.round(r * 2) / 2) : null;
  const texteNote = String(note || "").trim().slice(0, 300);
  const detail = s.exercices
    .filter((e) => chargesPropres[e.id] != null)
    .map((e) => e.nom + " " + chargesPropres[e.id] + " kg")
    .join(", ");
  const libelle = "DÉCLIC séance " + s.numero + "/" + SEANCES_DECLIC + " (" + s.lettre + ")";
  const noteCoach = [libelle, detail ? "charges : " + detail : "", texteNote].filter(Boolean).join(" · ");
  return {
    seance: {
      date,
      routineId: null,
      source: "declic",
      startTime: heure,
      durationMin: duree ?? "",
      rpe: effort ?? "",
      notes: texteNote,
      pains: [],
      exercises: [],
      declic: { numero: s.numero, seance: s.lettre, charges: chargesPropres }
    },
    evenement: { type: "declic", date, heureReelle: heure, dureeMin: duree ?? "", rpe: effort ?? "", note: noteCoach }
  };
}

/** Résumé de fin : X/8 et, par exercice chargé, charge de départ et de fin. */
export function resumeDeclic(seances, seancesServeur = 0, depuis = null) {
  const faites = seancesDeclic(seances, depuis);
  const tous = [...PROGRAMME_DECLIC.A, ...PROGRAMME_DECLIC.B].filter((e) => e.type === "force");
  const charges = tous
    .map((e) => {
      const valeurs = faites.map((s) => s.declic && s.declic.charges && s.declic.charges[e.id]).filter((v) => typeof v === "number");
      return valeurs.length ? { id: e.id, nom: e.nom, depart: valeurs[0], fin: valeurs[valeurs.length - 1] } : null;
    })
    .filter(Boolean);
  return { faites: compteurDeclic(seances, seancesServeur, depuis), total: SEANCES_DECLIC, charges };
}

// ─────────────────────────────────────────────────────────────────────
// État de la carte sur ce téléphone
// ─────────────────────────────────────────────────────────────────────

export function lireEtatDeclic(env = globalThis) {
  try {
    const brut = env.localStorage && env.localStorage.getItem(CLE_DECLIC);
    const e = brut ? JSON.parse(brut) : null;
    return e && typeof e === "object" && typeof e.statut === "string" ? e : null;
  } catch (err) {
    return null;
  }
}

export function ecrireEtatDeclic(etat, env = globalThis) {
  try {
    if (etat) env.localStorage.setItem(CLE_DECLIC, JSON.stringify(etat));
    else env.localStorage.removeItem(CLE_DECLIC);
    return true;
  } catch (err) {
    return false;
  }
}

/** Identifiant de ce téléphone (aléatoire, sans rien de personnel). */
export function identifiantAppareil(env = globalThis) {
  try {
    const deja = env.localStorage.getItem(CLE_APPAREIL);
    if (deja && /^[A-Za-z0-9_-]{8,64}$/.test(deja)) return deja;
    const octets = env.crypto.getRandomValues(new Uint8Array(18));
    const id = Array.from(octets, (o) => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"[o % 64]).join("");
    env.localStorage.setItem(CLE_APPAREIL, id);
    return id;
  } catch (err) {
    return null;
  }
}

/** « declic k7pm q4 » → « DECLIC-K7PMQ4 » ; null si mal formé (même règle que le Worker). */
export function normaliserCodeDeclic(brut) {
  const c = String(brut || "").toUpperCase().replace(/[\s-]/g, "").replace(/^DECLIC/, "");
  return /^[A-HJ-NP-Z2-9]{6}$/.test(c) ? "DECLIC-" + c : null;
}
export const ressembleCodeDeclic = (brut) => /^\s*declic/i.test(String(brut || ""));

/** État retenu à partir d'une réponse valide du serveur. */
function etatValide(d, maintenant, avant = null) {
  return {
    // Date d'activation du SERVEUR ; à défaut, celle connue pour CETTE carte
    // (jamais celle d'une carte précédente expirée).
    activeLe: (typeof d.active_le === "string" && d.active_le) || (avant && avant.statut === "actif" && avant.activeLe) || new Date(maintenant).toISOString(),
    statut: "actif",
    expiresAt: typeof d.expires_at === "string" ? d.expires_at : null,
    joursRestants: Number.isFinite(Number(d.jours_restants)) ? Number(d.jours_restants) : null,
    seancesServeur: Number(d.seances) || 0,
    verifieLe: maintenant,
    // Écart entre l'heure du serveur et celle du téléphone (0 si inconnu).
    ecartServeur: Number.isFinite(Date.parse(d.maintenant || "")) ? Date.parse(d.maintenant) - maintenant : 0
  };
}

/**
 * Ce que l'application montre, d'après l'état connu (sans réseau) :
 *   "ok"        : programme ouvert ;
 *   "code"      : écran de code (pas de carte, autre téléphone, carte retirée) ;
 *   "fin"       : carte expirée, écran de fin seul ;
 *   "connexion" : plus de 24 h sans vérification réussie, réseau requis.
 * L'horloge du téléphone ne sert qu'à mesurer ces 24 h : jamais à décider
 * si la carte est expirée.
 */
export function decisionAcces(etat, maintenant = Date.now()) {
  if (!etat) return "code";
  if (etat.statut === "expire") return "fin";
  if (etat.statut !== "actif") return "code";
  const ecart = Math.abs(maintenant - Number(etat.verifieLe || 0));
  if (ecart > TOLERANCE_HORS_LIGNE_MS) return "connexion";
  // La tolérance hors ligne s'arrête à la date de fin (heure du serveur
  // estimée) : au-delà, le programme se ferme jusqu'à la prochaine
  // vérification, qui affichera l'écran de fin.
  const fin = Date.parse(etat.expiresAt || "");
  if (Number.isFinite(fin) && maintenant + (Number(etat.ecartServeur) || 0) >= fin) return "connexion";
  return "ok";
}

/** Plus grand délai d'un setTimeout (entier signé 32 bits) : au-delà, le navigateur tire tout de suite. */
export const DELAI_MAX_MS = 2 ** 31 - 1;

/**
 * Temps restant (ms) avant la date de fin, à l'heure du SERVEUR estimée
 * (même règle que decisionAcces), ou null s'il n'y a rien à surveiller
 * (pas de carte DÉCLIC active, pas de date de fin).
 */
export function delaiAvantEcheance(etat, maintenant = Date.now()) {
  if (!etat || etat.statut !== "actif") return null;
  const fin = Date.parse(etat.expiresAt || "");
  if (!Number.isFinite(fin)) return null;
  return fin - (maintenant + (Number(etat.ecartServeur) || 0));
}

/**
 * Écran maintenu ouvert et inactif : programme un réveil local à la date de
 * fin exacte. Au réveil, `surEcheance` est appelé (l'application redessine,
 * decisionAcces ferme alors le programme, puis redemande au serveur, qui
 * répond 403 acces_expire). Le délai est borné à DELAI_MAX_MS ; un réveil
 * trop tôt (minuteur en retard ou en avance, veille de l'appareil) se
 * reprogramme au lieu de conclure. `rearmer()` recalcule à partir de l'état
 * courant : à appeler au retour au premier plan et après chaque vérification.
 * Ne remplace pas le refus du serveur : il ne fait que fermer l'écran à temps.
 */
export function surveillerEcheance({ lireEtat = lireEtatDeclic, surEcheance, maintenant = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let id = null;
  let arrete = false;
  const annuler = () => {
    if (id !== null) clearTimer(id);
    id = null;
  };
  const armer = () => {
    annuler();
    if (arrete) return;
    const delai = delaiAvantEcheance(lireEtat(), maintenant());
    if (delai === null || delai <= 0) return; // rien à surveiller, ou déjà échu (decisionAcces ferme déjà)
    id = setTimer(() => {
      id = null;
      if (arrete) return;
      const reste = delaiAvantEcheance(lireEtat(), maintenant());
      if (reste !== null && reste > 0) return armer();
      if (reste !== null) surEcheance();
    }, Math.min(delai, DELAI_MAX_MS));
  };
  armer();
  return {
    rearmer: armer,
    arreter: () => {
      arrete = true;
      annuler();
    }
  };
}

/** Erreurs d'activation, en phrases pour le client. */
export const MSG_DECLIC = {
  "code-invalide": "Code DÉCLIC invalide. Vérifie les 6 caractères après DECLIC- ou écris à Marien.",
  "trop-de-tentatives": "Trop d'essais. Réessaie dans une heure.",
  reseau: "Pas de connexion. Réessaie une fois le réseau revenu.",
  indisponible: "Activation momentanément impossible. Réessaie plus tard.",
  acces_expire: "Ce code DÉCLIC est terminé.",
  "activations-epuisees": "Ce code a déjà été activé trop de fois. Écris à Marien pour le réactiver."
};

/**
 * Active un code DÉCLIC sur ce téléphone.
 * Rend { ok: true, etat, libelle, type } ou { ok: false, erreur }.
 * Une carte expirée laisse l'état « expire » (écran de fin) ; une carte
 * convertie par Marien (type presentiel / en_ligne) rend type ≠ declic.
 */
export async function activerCodeDeclic(code, env = globalThis, maintenant = Date.now()) {
  const propre = normaliserCodeDeclic(code);
  if (!propre) return { ok: false, erreur: "code-invalide" };
  const appareil = identifiantAppareil(env);
  if (!appareil) return { ok: false, erreur: "indisponible" };
  let r;
  try {
    r = await env.fetch(PROXY_BASE_URL + "/acces/declic", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: propre, appareil })
    });
  } catch (e) {
    return { ok: false, erreur: "reseau" };
  }
  const d = await r.json().catch(() => ({}));
  if (r.status === 403 && d.error === "acces_expire") {
    ecrireEtatDeclic({ statut: "expire", verifieLe: maintenant }, env);
    return { ok: false, erreur: "acces_expire" };
  }
  if (!r.ok || !d.ok || typeof d.jeton !== "string") {
    return { ok: false, erreur: MSG_DECLIC[d.error] ? d.error : "indisponible" };
  }
  try {
    env.localStorage.setItem(CLE_ACCES, JSON.stringify({ jeton: d.jeton, libelle: d.libelle || "", activeLe: new Date(maintenant).toISOString() }));
  } catch (e) {
    return { ok: false, erreur: "indisponible" };
  }
  if (d.type && d.type !== FORMULE_DECLIC) {
    ecrireEtatDeclic(null, env);
    return { ok: true, type: d.type, libelle: d.libelle || "" };
  }
  const etat = etatValide(d, maintenant, lireEtatDeclic(env));
  ecrireEtatDeclic(etat, env);
  return { ok: true, type: FORMULE_DECLIC, etat, libelle: d.libelle || "" };
}

/**
 * Code de suivi classique (8 caractères) saisi sur l'écran de fin : Marien
 * a converti la carte et redonné un code. Le jeton remplace celui de la
 * carte, l'état DÉCLIC est oublié : l'application redevient complète.
 */
export async function activerCodeSuivi(code, env = globalThis) {
  const r = await activerCode(code, env);
  if (!r.ok) return r;
  ecrireEtatDeclic(null, env);
  return { ok: true, type: "suivi", libelle: r.libelle || "" };
}

/**
 * Vérifie la carte auprès du serveur (ouverture et retour au premier plan).
 * Rend { resultat, etat?, type? } :
 *   "actif" | "expire" | "remplace" | "converti" | "hors-ligne".
 * Met l'état à jour. Hors ligne (ou serveur en panne), l'état ne change pas :
 * decisionAcces applique la tolérance de 24 h.
 */
export async function verifierCarteDeclic(env = globalThis, maintenant = Date.now()) {
  let jeton = null;
  try {
    const a = JSON.parse(env.localStorage.getItem(CLE_ACCES) || "null");
    jeton = a && typeof a.jeton === "string" ? a.jeton : null;
  } catch (e) {
    jeton = null;
  }
  const avant = lireEtatDeclic(env);
  if (!jeton) {
    if (avant && avant.statut === "actif") ecrireEtatDeclic({ statut: "remplace", verifieLe: maintenant }, env);
    return { resultat: avant && avant.statut === "expire" ? "expire" : "remplace" };
  }
  const appareil = identifiantAppareil(env) || "";
  let r;
  try {
    r = await env.fetch(PROXY_BASE_URL + "/acces/verifier?device=" + encodeURIComponent(appareil), {
      method: "GET",
      headers: { Authorization: "Bearer " + jeton }
    });
  } catch (e) {
    return { resultat: "hors-ligne" };
  }
  const d = await r.json().catch(() => ({}));
  // Un code activé PENDANT la vérification a changé le jeton : cette
  // réponse concerne l'ancien, elle n'écrase rien.
  try {
    const apres = JSON.parse(env.localStorage.getItem(CLE_ACCES) || "null");
    if (!apres || apres.jeton !== jeton) return { resultat: "hors-ligne" };
  } catch (e) {
    return { resultat: "hors-ligne" };
  }
  if (r.status === 403 && (d.error === "acces_expire" || d.erreur === "acces_expire")) {
    ecrireEtatDeclic({ ...(avant || {}), statut: "expire", verifieLe: maintenant }, env);
    return { resultat: "expire" };
  }
  if (r.status === 401 || r.status === 409 || r.status === 404) {
    ecrireEtatDeclic({ statut: "remplace", verifieLe: maintenant }, env);
    return { resultat: "remplace" };
  }
  // Carte convertie par Marien, puis formule suivie sur la plateforme ou suivi termine (22/12/2026) : une reponse
  // definitive, pas une panne de reseau.
  if (r.status === 403 && d.error === "formule-plateforme") {
    ecrireEtatDeclic(null, env);
    return { resultat: "converti", type: "en_ligne" };
  }
  if (r.status === 403 && d.error === "suivi-termine") {
    ecrireEtatDeclic({ ...(avant || {}), statut: "expire", verifieLe: maintenant }, env);
    return { resultat: "expire" };
  }
  if (!r.ok || !d.ok) return { resultat: "hors-ligne" };
  if (d.type && d.type !== FORMULE_DECLIC) {
    ecrireEtatDeclic(null, env);
    return { resultat: "converti", type: d.type };
  }
  if (d.valide === false) {
    ecrireEtatDeclic({ ...(avant || {}), statut: "expire", verifieLe: maintenant }, env);
    return { resultat: "expire" };
  }
  const etat = etatValide(d, maintenant, avant);
  ecrireEtatDeclic(etat, env);
  return { resultat: "actif", etat };
}

/** Profil d'un client DÉCLIC (rien du coaching en ligne, aucun créneau). */
export function profilDeclic(profil) {
  return { ...(profil || {}), formule: FORMULE_DECLIC, coachingMode: "presentiel", slots: [] };
}

/** Profil après conversion par Marien : application complète, historique gardé. */
export function profilConverti(profil, type) {
  // « suivi » : code classique saisi sur l'écran de fin, le mode du profil reste.
  const coachingMode = type === "en_ligne" ? "enligne" : type === "presentiel" ? "presentiel" : (profil && profil.coachingMode) || "presentiel";
  return { ...(profil || {}), formule: "", coachingMode };
}

// ─────────────────────────────────────────────────────────────────────
// Rappels
// ─────────────────────────────────────────────────────────────────────

export const RAPPELS_DECLIC = {
  titre: "DÉCLIC",
  j7: "Plus que 7 jours d'accès DÉCLIC : planifie tes prochaines séances.",
  j2: "Plus que 2 jours d'accès DÉCLIC. Pense à écrire à Marien pour la suite.",
  relance: "Ta prochaine séance t'attend",
  tagFin: "declic-fin",
  tagRelance: "declic-relance",
  heure: 10,
  heureRelance: 18
};

function instantLocal(ms, heure) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), heure, 0, 0, 0).getTime();
}

/**
 * Rappels DÉCLIC des 7 prochains jours (push, appli fermée) :
 *   - J-7 et J-2 avant la fin (date de fin du serveur) ;
 *   - une seule relance 7 jours après le dernier pointage (ou l'activation),
 *     si aucune séance depuis et le programme pas fini.
 */
export function rappelsDeclic({ etat, seances = [], maintenant = new Date(), horizonJours = 7 }) {
  if (!etat || etat.statut !== "actif" || !etat.expiresAt) return [];
  const t = maintenant.getTime();
  const fin = Date.parse(etat.expiresAt);
  if (!Number.isFinite(fin) || fin <= t) return [];
  const limite = t + horizonJours * MS_JOUR;
  const rappels = [];
  for (const [jours, texte] of [
    [7, RAPPELS_DECLIC.j7],
    [2, RAPPELS_DECLIC.j2]
  ]) {
    const quand = instantLocal(fin - jours * MS_JOUR, RAPPELS_DECLIC.heure);
    if (quand > t && quand <= limite && quand < fin) rappels.push({ quand, titre: RAPPELS_DECLIC.titre, texte, tag: RAPPELS_DECLIC.tagFin });
  }
  const depuis = debutCarte(etat);
  const faites = seancesDeclic(seances, depuis);
  if (compteurDeclic(seances, etat.seancesServeur, depuis) < SEANCES_DECLIC) {
    const derniere = faites.length ? Date.parse(faites[faites.length - 1].date + "T12:00:00") : Date.parse(etat.activeLe || "") || null;
    if (derniere) {
      const quand = instantLocal(derniere + 7 * MS_JOUR, RAPPELS_DECLIC.heureRelance);
      if (quand > t && quand <= limite && quand < fin) rappels.push({ quand, titre: RAPPELS_DECLIC.titre, texte: RAPPELS_DECLIC.relance, tag: RAPPELS_DECLIC.tagRelance });
    }
  }
  return rappels.sort((a, b) => a.quand - b.quand);
}

/**
 * Rappel montré dans l'application ouverte (même sans notifications) :
 * au plus un par jour, le plus utile du moment.
 */
export function rappelDuJour({ etat, seances = [], maintenant = new Date() }) {
  if (!etat || etat.statut !== "actif") return null;
  const jours = Number(etat.joursRestants);
  if (jours === 2) return RAPPELS_DECLIC.j2;
  if (jours === 7) return RAPPELS_DECLIC.j7;
  const depuis = debutCarte(etat);
  if (compteurDeclic(seances, etat.seancesServeur, depuis) >= SEANCES_DECLIC) return null;
  const faites = seancesDeclic(seances, depuis);
  // Sans séance : 7 jours après l'activation (comme le push).
  const derniere = faites.length ? Date.parse(faites[faites.length - 1].date + "T12:00:00") : Date.parse(etat.activeLe || "");
  if (!derniere) return null;
  return maintenant.getTime() - derniere >= 7 * MS_JOUR ? RAPPELS_DECLIC.relance : null;
}

// ─────────────────────────────────────────────────────────────────────
// Textes affichés (les écrans n'en contiennent aucun en dur)
// ─────────────────────────────────────────────────────────────────────

export const TEXTES_DECLIC = {
  boutonAccueil: "J'ai une carte DÉCLIC",
  titreCode: "Carte DÉCLIC",
  explicationCode: "Saisis le code inscrit sur ta carte (DECLIC- suivi de 6 caractères). Ton accès de 30 jours démarre à la première activation.",
  champCode: "Code DÉCLIC",
  exempleCode: "DECLIC-K7PM4Q",
  prenom: "Prénom (optionnel)",
  activer: "Activer ma carte",
  enCours: "Activation…",
  remplace: "Ta carte DÉCLIC a été activée sur un autre téléphone, ou ton accès a été retiré. Saisis à nouveau ton code pour l'utiliser ici (l'autre téléphone sera déconnecté).",
  connexionTitre: "Connexion nécessaire",
  connexion: "Ton accès DÉCLIC n'a pas pu être vérifié depuis plus de 24 h. Connecte-toi à Internet, puis réessaie.",
  reessayer: "Réessayer",
  verification: "Vérification de ton accès…",
  bandeau: (j) => (j === 1 ? "Accès DÉCLIC : 1 jour restant" : "Accès DÉCLIC : " + j + " jours restants"),
  compteur: (x) => "Séance " + x + "/" + SEANCES_DECLIC,
  titreProgramme: "Mon programme DÉCLIC",
  sousTitre: "8 séances en 30 jours · 2 par semaine · A et B en alternance",
  prochaine: (n, l) => "Séance " + n + "/" + SEANCES_DECLIC + " · Séance " + l,
  bloc: (n) => (blocSeance(n) === 1 ? "Semaines 1-2" : "Semaines 3-4"),
  video: "Voir la vidéo",
  charge: "Charge (kg)",
  duree: "Durée (min)",
  rpe: "Effort global (RPE 1-10)",
  note: "Note (optionnelle)",
  pointer: "J'ai fait cette séance",
  pointeeAujourdhui: "Séance du jour pointée. Prochaine séance : un autre jour, idéalement après 48 h de repos.",
  pointageOk: (x) => "Séance enregistrée : " + x + "/" + SEANCES_DECLIC + ".",
  termine: "Programme terminé : 8/8 ! Marien a été prévenu. Continue à t'entraîner en attendant la fin de ton accès.",
  historique: "Mes séances DÉCLIC",
  aucune: "Aucune séance pointée pour l'instant.",
  ligneHistorique: (s) => "Séance " + ((s.declic && s.declic.numero) || "?") + " (" + ((s.declic && s.declic.seance) || "?") + ")",
  finTitre: "DÉCLIC terminé",
  finTexte: "Ton accès DÉCLIC est terminé. Les 99 € de ta carte sont déduits de ton 1er mois si tu démarres un suivi dans les 15 jours suivant ton bilan.",
  finResume: (x) => "Séances réalisées : " + x + "/" + SEANCES_DECLIC,
  finCharges: "Tes charges, du départ à la fin",
  // Charges à la française sur l'écran de fin : « 62,5 kg ».
  ligneCharge: (c) => c.nom + " : " + String(c.depart).replace(".", ",") + " kg → " + String(c.fin).replace(".", ",") + " kg",
  aucuneCharge: "Aucune charge notée.",
  ecrire: "Écrire à Marien",
  nouveauCode: "J'ai un nouveau code",
  reglagesTitre: "Réglages DÉCLIC",
  maCarte: "Ma carte DÉCLIC",
  finLe: "Fin d'accès",
  joursRestants: "Jours restants",
  seancesFaites: "Séances faites",
  enregistrer: "Enregistrer",
  aideReglages: "Ta carte est gérée par Marien. Pour toute question, écris-lui.",
  profilTitre: "Pour commencer",
  profilAide: "Ton accès de 30 jours a démarré. Ton prénom sert à Marien pour suivre tes séances.",
  commencer: "Commencer mon programme DÉCLIC",
  rappelsPush: "Tes rappels DÉCLIC (7 jours et 2 jours avant la fin, séance qui t'attend) arrivent même si l'appli est fermée.",
  reperesTitre: "Mes repères alimentaires",
  carteActivee: (j) => "Carte activée : " + j + " jours d'accès."
};
