/**
 * Fiches des exercices (refonte du 22 décembre 2026) : à quoi ressemble la
 * machine, les réglages, les étapes, les erreurs fréquentes.
 *
 * Les textes sont ceux de Marien, repris de l'app Neiram publique
 * (fiches-exercices-donnees.js, 190 Ko) : ce fichier-ci, léger, dit
 * seulement QUELLE fiche correspond à un nom. Les textes se chargent à la
 * demande, à l'ouverture d'une fiche.
 *
 * Un exercice sans fiche n'a pas de texte de remplacement : on n'affiche
 * rien plutôt qu'une phrase creuse.
 */

import { EXERCISE_LIBRARY } from "./catalogues.js";
import { cleExercice, videoExercice } from "./constructeur-seances.js";
import { exerciceDuModele, machinesDe } from "./machines-marques.js";
import { mouvementPour } from "../anatomie/correspondance.js";

/** Fiches dont l'exercice n'est pas dans la bibliothèque : un client peut taper ces noms lui-même. */
export const FICHES_HORS_BIBLIOTHEQUE = [
  "Équilibre d'arraché (snatch balance)",
  "Tractions lestées",
  "Dips lestés",
  "Muscle-up lesté",
  "Muscle-up",
  "Tractions australiennes (barre basse)",
  "Pompes en équilibre contre le mur",
  "Équilibre sur les mains contre le mur",
  "L-sit",
  "Front lever groupé (tuck)",
  "Front lever",
  "Back lever groupé (tuck)",
  "Planche groupée (tuck planche)",
  "Pistol squat (par jambe)"
];

/**
 * Noms courts ou autres orthographes d'un exercice de la bibliothèque.
 * Seulement quand le nom désigne sans doute possible le même mouvement :
 * « Leg curl » (assis ou allongé ?) n'y est donc pas.
 */
export const AUTRES_NOMS = {
  "Développé couché": "Développé couché barre",
  "Développé incliné": "Développé incliné barre",
  "Développé militaire": "Développé militaire barre",
  Squat: "Squat barre",
  "Squat gobelet": "Squat goblet",
  "Goblet squat": "Squat goblet",
  "Squat bulgare": "Bulgarian split squat",
  "Soulevé de terre": "Soulevé de terre classique",
  "RDL": "Soulevé de terre roumain",
  "Fentes marchées": "Fentes marchées haltères",
  "Élévations latérales": "Élévations latérales haltères",
  "Rowing haltère": "Rowing haltère un bras",
  "Hip thrust": "Hip thrust barre",
  "Presse": "Presse à cuisses",
  "Leg press": "Presse à cuisses",
  "Chest press machine": "Développé poitrine machine",
  "Pec deck": "Pec deck / écarté machine",
  "Tirage vertical": "Tirage vertical poitrine",
  "Tirage horizontal": "Tirage horizontal assis",
  "Tirage horizontal assis (machine)": "Tirage horizontal assis",
  "Curl marteau": "Curl marteau haltères",
  "Gainage": "Gainage planche",
  "Planche": "Gainage planche",
  "Crunch": "Crunchs",
  "Marche inclinée": "Marche inclinée (tapis)",
  "Fentes arrière (poids du corps)": "Fentes arrière",
  "Dips barres parallèles": "Dips",
  "Chin-up": "Tractions supination",
  "High row": "Tirage haut convergent (high row)",
  "Low row": "Tirage bas convergent (low row)",
  "Rowing TRX": "Rowing aux sangles (TRX)",
  "Curl au pupitre": "Curl au pupitre barre EZ",
  "Développé décliné": "Développé décliné barre",
  "Seal row": "Seal row barre",
  "Farmer walk": "Marche du fermier",
  "Safety squat": "Squat safety bar"
};

/** Gestes du programme Feu Vert : l'exercice de la bibliothèque qui montre le même mouvement. */
export const EXERCICE_DU_GESTE = {
  squat: "Squat goblet",
  rdl: "Soulevé de terre roumain",
  rowing: "Rowing haltère un bras",
  developpe: "Développé couché haltères",
  fente: "Fentes unilatérales",
  gainage: "Gainage planche",
  tirage: "Tirage vertical poitrine",
  presse: "Presse à cuisses"
};

/** « Complément : pompes inclinées mains sur banc » désigne les pompes inclinées  ; la marche du fermier s'ouvre depuis la bibliothèque, pas depuis ce libellé. */
export const exerciceDuComplement = (libelle) => (/pompes inclinées/i.test(String(libelle || "")) ? "Pompes inclinées" : null);

const NOMS = new Map(
  [...EXERCISE_LIBRARY.flatMap((g) => g.items.map((i) => i.name)), ...FICHES_HORS_BIBLIOTHEQUE].map((n) => [cleExercice(n), n])
);
const ALIAS = new Map(Object.entries(AUTRES_NOMS).map(([n, cible]) => [cleExercice(n), cible]));

/** Nom de l'exercice dont on a la fiche (accents et casse indifférents ; un modèle de machine marche aussi), ou null. */
export function nomDeFiche(nom) {
  const cle = cleExercice(nom);
  if (!cle) return null;
  return NOMS.get(cle) || ALIAS.get(cle) || NOMS.get(exerciceDuModele(cle)) || null;
}

/** Mouvement en 3D et muscles d'un exercice : sous son nom, sinon sous celui de sa fiche. */
export function mouvementDe(nom, chercher = mouvementPour) {
  if (!String(nom || "").trim()) return null;
  const connu = nomDeFiche(nom);
  return chercher(nom) || (connu ? chercher(connu) : null) || null;
}

/** Nom à donner au corps 3D : celui que la correspondance reconnaît. */
export const nomPourMouvement = (nom, chercher = mouvementPour) => (chercher(nom) ? nom : nomDeFiche(nom) || nom);

/** Vidéo de Marien, sous le nom tapé ou celui de la fiche. */
export const videoDe = (nom) => videoExercice(nom) || (nomDeFiche(nom) ? videoExercice(nomDeFiche(nom)) : null) || null;

/** Y a-t-il quelque chose à montrer pour cet exercice ? Sinon, pas de bouton « Voir le mouvement ». */
export const aUneFiche = (nom) => !!(nomDeFiche(nom) || mouvementDe(nom) || videoDe(nom));

/** Modèles de machines où se fait cet exercice : [{ marque, modeles }]. */
export const modelesDe = (nom) => machinesDe(nomDeFiche(nom) || nom);

/** Textes de la fiche, chargés à la demande. null si l'exercice n'en a pas. */
export async function chargerFiche(nom) {
  const connu = nomDeFiche(nom);
  if (!connu) return null;
  const { FICHES_EXERCICES } = await import("./fiches-exercices-donnees.js");
  const cle = cleExercice(connu);
  return FICHES_EXERCICES.find((f) => cleExercice(f.nom) === cle) || null;
}

export const TEXTES_FICHE = {
  ouvrir: "Voir le mouvement",
  ouvrirCourt: "Voir",
  ariaOuvrir: (nom) => `Voir le mouvement : ${nom}`,
  titre: "Le mouvement",
  principaux: "Muscles qui travaillent le plus",
  secondaires: "Aussi sollicités",
  commentFaire: "Comment faire",
  materiel: "Reconnaître le matériel",
  modeles: "En salle, cherche une de ces machines",
  reglages: "Réglages",
  erreurs: "Erreurs fréquentes",
  combien: (n) => `${n} à éviter`,
  points: (n) => (n > 1 ? `${n} points à vérifier avant de commencer` : "1 point à vérifier avant de commencer"),
  video: "Voir la vidéo de Marien",
  sansCorps: "Le corps en 3D ne s'affiche pas sur ce téléphone. Les explications restent juste en dessous.",
  chargement: "Chargement du mouvement…",
  avertissement: "Repères généraux : adapte à ton niveau et arrête-toi en cas de douleur. En cas de doute, demande à ton coach."
};
