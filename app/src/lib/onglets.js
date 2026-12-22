/**
 * Onglets de l'application.
 *
 * Repris de TABS (index.html, ligne 216).
 *
 * C'est de la donnee, pas de l'affichage : elle vit donc ici, hors des
 * composants, pour rester verifiable par les tests. Les icones sont
 * rattachees dans la coque.
 *
 * Les libelles courts servent la barre du bas des telephones, ou sept
 * boutons doivent tenir sur la largeur d'un ecran — d'ou « Séances » a la
 * place d'« Entraînements ».
 *
 * L'ordre compte : le client tape au meme endroit tous les jours sans
 * regarder. Le changer lui ferait ouvrir le mauvais ecran pendant des
 * semaines sans qu'il comprenne pourquoi.
 */

export const ONGLETS = [
  { id: "entrainements", label: "Entraînements", short: "Séances" },
  { id: "repas", label: "Repas", short: "Repas" },
  { id: "nutrition", label: "Nutrition", short: "Nutrition" },
  { id: "sommeil", label: "Sommeil", short: "Sommeil" },
  { id: "mensurations", label: "Mensurations", short: "Mesures" },
  { id: "journal", label: "Journal", short: "Journal" },
  { id: "tendances", label: "Tendances", short: "Tendances" }
];

/**
 * Onglets selon la formule du client.
 *
 * Feu Vert (coaching collectif) : UN SEUL onglet, « Feu Vert » (demande de
 * Marien du 25 novembre 2026 : un membre Feu Vert n'a accès qu'à son
 * programme, pas au reste de l'application). Séances, Journal et Sommeil,
 * gardés jusque-la, sortent aussi. Rien n'est efface : les donnees restent
 * sur le telephone.
 */
export const ONGLET_FEU_VERT = { id: "feuvert", label: "Feu Vert", short: "Feu Vert" };

/**
 * Carte DÉCLIC (4 décembre 2026, précisé par Marien le même jour : « vraiment
 * les trucs de base ») : Séances (son programme en autonomie) et Nutrition
 * (ses repères de base et les portions du jour, écran propre à DÉCLIC).
 * Journal, Repas, Sommeil, Mesures et Tendances sortent.
 */
export const ONGLETS_DECLIC = ["entrainements", "nutrition"];

export function ongletsPour(profil) {
  if (profil && profil.formule === "declic") return ONGLETS.filter((o) => ONGLETS_DECLIC.includes(o.id));
  if (!profil || profil.formule !== "feuvert") return ONGLETS;
  return [ONGLET_FEU_VERT];
}

/**
 * Regroupement de la barre du bas (refonte du 22 decembre 2026) : sept
 * boutons de 8,8 px se touchaient mal et ne se lisaient pas. Quatre
 * groupes, onze pixels et demi ; chaque ecran garde son identifiant, donc
 * les raccourcis, notifications, tutos et liens continuent de fonctionner.
 *
 * Toucher un groupe ouvre TOUJOURS son premier ecran : le meme geste mene
 * au meme endroit. Le selecteur en haut de l'ecran mene aux autres.
 */
export const GROUPES = [
  { id: "journal", libelle: "Journal", ecrans: ["journal"] },
  { id: "seances", libelle: "Séances", ecrans: ["entrainements"] },
  { id: "repas", libelle: "Repas", ecrans: ["repas", "nutrition"] },
  { id: "suivi", libelle: "Suivi", ecrans: ["tendances", "mensurations", "sommeil"] }
];

/**
 * Groupes d'une liste d'onglets permis. Un groupe a un seul ecran permis
 * porte le nom de cet ecran (carte DÉCLIC : « Nutrition », et non « Repas »).
 */
export function groupesPour(onglets) {
  return GROUPES.map((g) => {
    const ecrans = g.ecrans.map((id) => onglets.find((o) => o.id === id)).filter(Boolean);
    return { id: g.id, libelle: ecrans.length === 1 ? ecrans[0].short : g.libelle, ecrans };
  }).filter((g) => g.ecrans.length);
}

/**
 * Garde-fou central : l'onglet a afficher pour ce profil. Un onglet hors de
 * la liste (raccourci, notification, lien, « Quoi de neuf », ecran en
 * erreur, ancien etat) renvoie sur le premier onglet permis — pour un
 * profil Feu Vert, toujours « feuvert ».
 */
export function ongletPermis(profil, onglet) {
  const liste = ongletsPour(profil);
  return liste.some((o) => o.id === onglet) ? onglet : liste[0].id;
}

/**
 * Sections de repas d'une journee.
 *
 * Repris de MEAL_SECTIONS (index.html, ligne ~1638). Les emojis font partie
 * du libelle dans l'application actuelle : ils servent de reperes visuels
 * pour retrouver une section d'un coup d'oeil en faisant defiler.
 */
export const SECTIONS_REPAS = [
  { id: "petit-dejeuner", label: "Petit-déjeuner", icon: "🌅" },
  { id: "dejeuner", label: "Déjeuner", icon: "☀️" },
  { id: "gouter", label: "Collation", icon: "🍎" },
  { id: "diner", label: "Dîner", icon: "🌙" }
];
