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
  codeTitre: "Ton code",
  codeAide: "L'appli est réservée aux clients de Marien. Entre ton code d'accès à 8 caractères, ou ton code plateforme.",
  codeChamp: "Code d'accès ou code plateforme",
  codeExemple: "K7PM-Q4XT ou NEIRAM-XXXXXX",
  codeEnCours: "Vérification…",
  codeSans: "Pas de code, ou téléphone changé ? Ton code plateforme est dans ton message d'invitation. Sinon, écris à Marien.",
  codeReconnu: "Code reconnu",
  codeReconnuAide: "Choisis maintenant ton fichier de sauvegarde. Rien ne sera perdu.",
  choisirSauvegarde: "Choisir ma sauvegarde",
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
  optionsMenu: "Changer de menu",
  optionsMenuDetail: "Nouveau tirage, restes, menu sur mesure",
  ajouterPlat: "Ajouter un plat",
  chercherPlat: "Chercher un plat",
  aucunResultat: (q) => `Aucun plat ne correspond à « ${q} ».`,
  importerDetail: "Recherche, photo IA ou code-barres",
  nouvelleRecette: "Nouvelle recette",
  parRecetteDetail: "Ingrédients et nombre de parts",
  aLaMainDetail: "Tu connais déjà ses calories",
  recettesCoach: "Recettes du coach",
  recettesCoachDetail: (n) => (n > 1 ? `${n} recettes pour toi` : n === 1 ? "1 recette pour toi" : "Nouvelles recettes chaque lundi"),
  mesRecettes: "Mes recettes",
  mesRecettesDetail: (n) => (n > 1 ? `${n} recettes` : n === 1 ? "1 recette" : "Aucune pour l'instant"),
  voirTout: (n) => `Voir les ${n} plats`,
  recettesVides: "Aucune recette pour l'instant. Compose la première : l'app calcule les calories d'une part."
};

export const TEXTES_COURSES = {
  rayon: (faits, total) => (faits ? `${faits} sur ${total} dans le panier` : total > 1 ? `${total} articles` : `${total} article`),
  ajouter: "Ajouter un article",
  photo: "Depuis une photo ou un code-barres",
  photoDetail: "Les valeurs sont estimées pour toi",
  options: "Options de la liste",
  optionsAdaptee: "Adaptée à ton régime et à tes allergies",
  optionsComplete: "Tous les articles sont affichés",
  retirer: "Retirer de la liste",
  parRayon: "Par rayon"
};

/** Ajout d'un aliment : chercher, puis la quantite, puis « Ajouter ». */
export const TEXTES_AJOUT = {
  autreAliment: "Choisir un autre aliment"
};

export const TEXTES_ALIMENTS = {
  suggestions: "Quoi manger maintenant ?",
  choix: (n) => (n > 1 ? `${n} idées` : `${n} idée`),
  equivalencesDetail: "Remplacer un aliment par un autre"
};

export const TEXTES_NUTRITION = {
  parJour: "kcal par jour",
  calcul: "Le calcul",
  formule: "Calculés d'après ton profil",
  calibrageDetail: "À affiner avec tes pesées",
  repere: "Repère sur mesure",
  repereDetail: "Quelques questions pour affiner",
  complements: "Compléments",
  complementsDetail: "Ce qui sert, ce qui ne sert pas",
  diete: "Manger flexible",
  dieteDetail: "Se faire plaisir sans culpabiliser",
  calibre: (kcal) => `Calibrés sur ton suivi : ${kcal} kcal`,
  loin: "Pour aller plus loin"
};

export const TEXTES_TENDANCES = {
  question: "Est-ce que j'avance ?",
  poids: "Mon poids",
  calories: "Mes calories, semaine par semaine",
  poidsSemaine: (e) => (e === "0" ? "stable cette semaine" : `${e} kg en une semaine`),
  peseLe: (d) => `pesé le ${d}`,
  sansPesee: "aucune pesée",
  seances: (n) => `séance${n > 1 ? "s" : ""} cette semaine`,
  adherence: "de tes objectifs tenus",
  mon: "Regarder de plus près",
  semaine: "Ma semaine",
  mois: "Mon mois",
  photos: "Mes photos",
  photosDetail: (n) => (n ? `${n} sur 3 cette semaine` : "Aucune cette semaine"),
  detail: "Tout le reste",
  evolution: "Mon évolution",
  evolutionDetail: "Une donnée à la fois",
  corps: "Mon corps",
  corpsDetail: (n) => (n ? `${n} mesure${n > 1 ? "s" : ""} suivie${n > 1 ? "s" : ""}` : "Poids et mensurations"),
  nutrition: "Mon alimentation",
  nutritionDetail: (n) => `${n} jour${n > 1 ? "s" : ""} noté${n > 1 ? "s" : ""} sur 7`,
  courbes: "Toutes les courbes",
  courbesDetail: "8 dernières semaines",
  declics: "Mes déclics",
  declicsDetail: "Ce qui marche pour toi",
  progres: "Ma carte de progrès",
  progresDetail: "À partager"
};

export const TEXTES_MESURES = {
  dernier: "Mon poids",
  aucun: "Aucune pesée pour l'instant",
  saisie: "Poids du jour (kg)",
  enregistrer: "Enregistrer",
  enregistre: "C'est noté.",
  invalide: "Entre un poids entre 25 et 350 kg.",
  nonEnregistre: "Ton poids n'a pas pu être enregistré. Suis le message en haut de l'écran, puis réessaie.",
  leJour: (d) => `le ${d}`,
  semaine: (e) => (e === "0" ? "stable en une semaine" : `${e} kg en une semaine`),
  depuis: (e, d) => (e === "0" ? `stable depuis le ${d}` : `${e} kg depuis le ${d}`),
  transformation: "Ma transformation",
  transformationDetail: "Mon avant et après",
  progression: "Depuis le début",
  progressionDetail: "Ce qui a changé, et les courbes",
  historique: "Historique",
  historiqueDetail: (n) => (n > 1 ? `${n} prises` : n === 1 ? "1 prise" : "Aucune prise"),
  loin: "Mon corps en détail"
};

export const TEXTES_SOMMEIL = {
  question: "Comment as-tu dormi ?",
  qualite: "Qualité de la nuit",
  note: "Une remarque (optionnel)",
  noteExemple: "Ex : couché tard, réveils, café tardif…",
  nuitsVides: "Aucune nuit notée. Remplis « Coucher » et « Lever » ci-dessus : la durée se calcule toute seule.",
  duree: (h) => `${h} h de sommeil`,
  moyenne: "Moyenne sur 7 jours",
  qualiteMoyenne: "Qualité moyenne",
  objectif: (h) => `objectif ${h} h`,
  manque: (h) => `Tu dors ${h} h de moins que ton objectif, en moyenne.`,
  conseilsDetail: "Conseils et régularité",
  medecinDetail: "Signaux à connaître, et le 3114",
  loin: "Aller plus loin",
  conseils: "Mieux dormir",
  stress: "Stress",
  stressMoyen: (n) => `${n} sur 10 en moyenne`,
  stressDetail: "Respiration guidée et conseils",
  nuits: "Mes nuits",
  nuitsDetail: (n) => (n > 1 ? `${n} nuits notées` : n === 1 ? "1 nuit notée" : "Aucune nuit notée"),
  preuves: "Ce que dit la science",
  preuvesDetail: "Les études derrière les conseils"
};
