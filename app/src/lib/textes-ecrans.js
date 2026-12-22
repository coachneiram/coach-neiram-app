/**
 * Textes des ecrans refaits le 22 decembre 2026 (« plus simple, plus
 * ergonomique ») : menu, reglages, repas, nutrition, suivi, accueil.
 *
 * Ils n'existent pas dans index.html, ou tout tenait sur un seul ecran. Les
 * garder ici evite d'eparpiller des blocs TEXTE-NOUVEAU dans les ecrans, et
 * les rend relisibles d'un coup : tutoiement, phrases courtes, pas de jargon.
 */

export const TEXTES_MENU_APP = {
  titre: "Menu",
  ouvrir: "Ouvrir le menu",
  reglages: "Mon profil et réglages",
  reglagesDetail: "Objectif, alimentation, rappels, codes",
  sauvegarde: "Sauvegarder mes données",
  communaute: "Communauté",
  communauteDetail: "Classements, partages et défis",
  guide: "Guide d'utilisation",
  guideDetail: "Un tuto court pour chaque écran",
  aide: "Aide et questions fréquentes",
  aideDetail: "Téléphone changé, rappels, synchro",
  nouveautes: "Quoi de neuf",
  nouveautesDetail: "Les dernières nouveautés de l'app"
};

export const TEXTES_REGLAGES = {
  profil: "Mon profil",
  application: "L'application",
  moi: "Moi",
  objectif: "Mon objectif",
  seances: "Mes séances et mon coaching",
  quotidien: "Mon quotidien",
  alimentation: "Mon alimentation",
  rappels: "Rappels et notifications",
  codes: "Mes codes d'accès",
  ia: "Assistant IA",
  donnees: "Sauvegarde et données",
  aide: "Aide et nouveautés",
  aideDetail: "Guide, questions fréquentes, nouveautés",
  aCompleter: "À compléter",
  supprimerCreneau: "Supprimer ce créneau"
};

export const TEXTES_ACCUEIL = {
  bienvenue: "Bienvenue",
  accroche: "On règle ton suivi en cinq étapes courtes. Tout reste modifiable ensuite.",
  creer: "Créer mon suivi",
  dejaCode: "Tu as déjà quelque chose ?",
  retour: "Retour",
  continuer: "Continuer",
  etape: (n, total) => `Étape ${n} sur ${total}`,
  obligatoires: "Âge, taille et poids suffisent pour calculer tes objectifs.",
  manque: "Remplis ton âge, ta taille et ton poids pour continuer.",
  etapes: {
    moi: { titre: "Qui es-tu ?", aide: "Pour calculer tes calories et tes macros." },
    objectif: { titre: "Que veux-tu atteindre ?", aide: "Tes objectifs s'adaptent à ta réponse." },
    seances: { titre: "Comment tu t'entraînes ?", aide: "Demande à ton coach si tu hésites." },
    quotidien: { titre: "À quoi ressemblent tes journées ?", aide: "Des repères simples, déjà réglés pour toi." },
    alimentation: { titre: "Que manges-tu ?", aide: "Pour ne jamais te proposer ce que tu évites." }
  }
};

export const TEXTES_REPAS = {
  ajouterPlat: "Ajouter un plat",
  chercherPlat: "Chercher un plat",
  aucunResultat: (q) => `Aucun plat ne correspond à « ${q} ».`,
  commentAjouter: "Comment veux-tu l'ajouter ?",
  parRecherche: "Chercher, photographier ou scanner",
  parRechercheDetail: "Les calories sont remplies pour toi",
  parRecette: "Composer une recette",
  parRecetteDetail: "Ingrédients et nombre de parts",
  aLaMain: "Saisir à la main",
  aLaMainDetail: "Tu connais déjà les calories",
  parDictee: "Le dire à voix haute",
  parDicteeDetail: "L'app remplit la fiche, tu vérifies",
  mesPlats: "Mes plats",
  recettesCoach: "Recettes du coach",
  recettesCoachDetail: (n) => (n > 1 ? `${n} recettes pour toi` : n === 1 ? "1 recette pour toi" : "Nouvelles recettes chaque lundi"),
  mesRecettes: "Mes recettes",
  mesRecettesDetail: (n) => (n > 1 ? `${n} recettes` : n === 1 ? "1 recette" : "Aucune pour l'instant"),
  voirTout: (n) => `Voir les ${n} plats`,
  outils: "Plus d'idées"
};

export const TEXTES_COURSES = {
  reste: (n) => (n > 1 ? `${n} articles à prendre` : n === 1 ? "1 article à prendre" : "Tout est dans le panier"),
  rayon: (faits, total) => (faits ? `${faits} sur ${total} dans le panier` : total > 1 ? `${total} articles` : `${total} article`),
  ajouter: "Ajouter un article",
  photo: "Depuis une photo ou un code-barres",
  photoDetail: "Les valeurs sont estimées pour toi",
  options: "Options de la liste",
  parRayon: "Par rayon"
};

export const TEXTES_ALIMENTS = {
  pour100: "Valeurs pour 100 g",
  suggestions: "Quoi manger maintenant ?",
  choix: (n) => (n > 1 ? `${n} idées` : `${n} idée`),
  equivalences: "Équivalences",
  equivalencesDetail: "Remplacer un aliment par un autre"
};

export const TEXTES_NUTRITION = {
  cibles: "Mes cibles du jour",
  parJour: "kcal par jour",
  calcul: "D'où viennent ces chiffres",
  calculDetail: (kcal) => `Maintien estimé : ${kcal} kcal`,
  repere: "Repère sur mesure",
  repereDetail: "Quelques questions pour affiner",
  complements: "Compléments",
  complementsDetail: "Ce qui sert, ce qui ne sert pas",
  diete: "Manger flexible",
  dieteDetail: "Se faire plaisir sans culpabiliser",
  calibrage: "Affiner avec mes pesées",
  calibrageDetail: "Un calcul à partir de ton suivi",
  calibre: (kcal) => `Calibré : ${kcal} kcal`,
  loin: "Pour aller plus loin"
};

export const TEXTES_TENDANCES = {
  question: "Est-ce que j'avance ?",
  poids: "Poids",
  seances: "Séances",
  adherence: "Régularité",
  cetteSemaine: "cette semaine",
  surObjectif: (n) => `sur ${n} prévues`,
  sansPesee: "aucune pesée",
  mon: "Mon bilan",
  semaine: "Ma semaine",
  mois: "Mon mois",
  photos: "Mes photos",
  photosDetail: (n) => (n ? `${n} sur 3 cette semaine` : "Aucune cette semaine"),
  coach: "Envoyer à mon coach",
  coachFait: "Déjà envoyé cette semaine",
  coachAFaire: "Le bilan de la semaine",
  evolution: "Évolution détaillée",
  evolutionDetail: "Jour, semaine, mois, année",
  corps: "Mon corps",
  corpsDetail: "Poids et mensurations",
  nutrition: "Mon alimentation",
  nutritionDetail: "Moyennes de la semaine",
  courbes: "Toutes les courbes",
  courbesDetail: "Calories, sommeil, eau, pas",
  declics: "Mes déclics",
  declicsDetail: "Ce qui marche pour toi",
  progres: "Ma carte de progrès",
  progresDetail: "À partager, avec le parrainage",
  detail: "Voir plus loin"
};

export const TEXTES_MESURES = {
  dernier: "Mon poids",
  aucun: "Aucune pesée pour l'instant",
  saisie: "Poids du jour (kg)",
  enregistrer: "Enregistrer",
  enregistre: "C'est noté.",
  invalide: "Entre un poids entre 25 et 350 kg.",
  leJour: (d) => `le ${d}`,
  tour: "Mes mensurations",
  tourDetail: (d) => `Dernière prise le ${d}`,
  tourVide: "Tour de taille, bras, cuisses…",
  transformation: "Ma transformation",
  transformationDetail: "Mon avant et après",
  progression: "Depuis le début",
  progressionDetail: "Ce qui a changé",
  evolution: "Évolution détaillée",
  evolutionDetail: "Une courbe par mesure",
  historique: "Historique",
  historiqueDetail: (n) => (n > 1 ? `${n} prises` : n === 1 ? "1 prise" : "Aucune prise"),
  loin: "Mon corps en détail"
};

export const TEXTES_SOMMEIL = {
  question: "Comment as-tu dormi ?",
  coucher: "Coucher",
  lever: "Lever",
  ou: "ou la durée",
  duree: "Durée (h)",
  qualite: "Qualité de la nuit",
  note: "Une remarque (optionnel)",
  noteExemple: "Réveil à 3 h, chaleur, bébé…",
  nuitDu: (h) => `${h} de sommeil`,
  moyenne: "Moyenne sur 7 jours",
  qualiteMoyenne: "Qualité moyenne",
  objectif: (h) => `objectif ${h} h`,
  manque: (h) => `${h} h de moins que ton objectif, en moyenne.`,
  atteint: "Ton objectif de sommeil est tenu.",
  loin: "Aller plus loin",
  conseils: "Mieux dormir",
  conseilsDetail: "3 conseils pour toi",
  stress: "Stress",
  stressMoyen: (n) => `${n} sur 10 en moyenne`,
  stressDetail: "Conseils pour souffler",
  respiration: "5 minutes pour souffler",
  respirationDetail: "Respiration guidée",
  nuits: "Mes nuits",
  nuitsDetail: (n) => (n > 1 ? `${n} nuits notées` : n === 1 ? "1 nuit notée" : "Aucune nuit notée"),
  regularite: "Régularité",
  regulariteDetail: "Horaires de coucher et de lever",
  preuves: "Ce que dit la science",
  preuvesDetail: "Les études derrière les conseils"
};
