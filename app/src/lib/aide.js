/**
 * Aide et questions frequentes, dans Reglages.
 *
 * Ajout du 7 octobre 2026, a la demande du coach : reprise des deux guides
 * PDF envoyes aux clients (« Nouveautes de ton appli », septembre et
 * octobre 2026), plus l'installation, les rappels, le changement de
 * telephone et la confidentialite.
 *
 * `libelles` : les textes de l'application que la reponse cite. Un test
 * verifie qu'ils existent toujours dans le code : si un bouton est renomme,
 * le test echoue et la reponse est corrigee avant que le client ne cherche
 * un bouton qui n'existe plus.
 */

import { PARRAINAGE } from "./carte-progres.js";
import { PALIERS_SERIE } from "./resume-semaine.js";
import { chiffresExemples } from "./diete-flexible.js";

const listePaliers = (p) => `${p.slice(0, -1).join(", ")} et ${p[p.length - 1]}`;

export const AIDE = [
  {
    id: "installer",
    titre: "Installer et mettre à jour",
    questions: [
      {
        id: "installer-app",
        question: "Comment installer l'appli sur mon téléphone ?",
        reponse: [
          "Sur iPhone : ouvre le lien de l'appli dans Safari, touche le bouton Partager (le carré avec une flèche), puis « Sur l'écran d'accueil » et « Ajouter ».",
          "Sur Android : dans Chrome, touche « Installer » dans le bandeau de l'appli, ou le menu ⋮ puis « Installer l'application ».",
          "Ensuite, ouvre toujours l'appli depuis son icône : c'est indispensable pour recevoir les rappels sur iPhone."
        ],
        libelles: []
      },
      {
        id: "mettre-a-jour",
        question: "Je ne vois pas les nouveautés : comment mettre l'appli à jour ?",
        reponse: [
          "Ferme complètement l'appli (fais-la glisser hors de tes applis ouvertes), puis rouvre-la avec une connexion internet. Si tu ne vois pas encore les nouveautés, recommence une fois.",
          "Tes données restent sur ton téléphone : rien n'est perdu."
        ],
        libelles: []
      },
      {
        id: "rappels",
        question: "Je ne reçois pas les rappels",
        reponse: [
          "Ouvre Réglages et touche « Tester les notifications » : l'appli te dit ce qui bloque.",
          "Sur iPhone : l'appli doit être installée sur l'écran d'accueil et ouverte depuis son icône. Vérifie aussi Réglages de l'iPhone → Notifications → Coach Neiram : « Bannières » et « Centre de notifications » doivent être cochés.",
          "Pour recevoir le rappel de créneau et celui du bilan même appli fermée, coche « Recevoir mes rappels même appli fermée » dans Réglages. Sans cette option, les rappels ne partent que lorsque l'appli est ouverte ou en arrière-plan depuis peu."
        ],
        libelles: ["Tester les notifications", "Recevoir mes rappels même appli fermée"]
      },
      {
        id: "changer-telephone",
        question: "Je change de téléphone : comment garder mes données ?",
        reponse: [
          "Tes données sont enregistrées uniquement sur ton téléphone. Avant de changer : Réglages → Sauvegarde des données → « Exporter mes données », et garde le fichier (Drive, mail…).",
          "Sur le nouveau téléphone : installe l'appli, touche « J'ai déjà une sauvegarde », entre ton code plateforme (NEIRAM-…), puis choisis ce fichier. Pense à exporter régulièrement, c'est ton seul filet."
        ],
        libelles: ["Sauvegarde des données", "Exporter mes données", "Restaurer"]
      }
    ]
  },
  {
    id: "repas",
    titre: "Noter tes repas",
    questions: [
      {
        id: "routine",
        question: "Ma routine en 30 secondes par jour",
        reponse: [
          "Le matin : même petit-déjeuner qu'hier ? « Reprendre celui d'hier ».",
          "À chaque repas : un « + » par fruit, légumes et protéines. Plat maison ? Ta recette, à la part.",
          "Pas le temps : « Décrire », une phrase dictée, l'IA estime, tu valides.",
          "Le dimanche : regarde ton résumé dans Tendances, puis envoie ton bilan à ton coach."
        ],
        libelles: ["Reprendre celui", "Décrire"]
      },
      {
        id: "recette-maison",
        question: "Comment créer une recette maison, part par part ?",
        reponse: [
          "Va dans Repas → Mes plats → « Nouvelle recette ». Donne-lui un nom et indique le nombre de parts que tu coupes vraiment (ex. 6).",
          "Ajoute chaque ingrédient avec la quantité utilisée pour toute la recette (recherche, photo ou code-barres). Le tableau affiche ce que coûtent 1, 2, 3 parts et la recette entière. Touche « Enregistrer la recette ».",
          "Pour en manger : dans le Journal, touche « + ajouter » sur ton repas, onglet Repas, puis ta recette et le nombre de parts (1,5 pour une part et demie). Recette modifiée ? Touche le crayon à côté d'elle dans Mes plats."
        ],
        libelles: ["Nouvelle recette", "Enregistrer la recette", "Mes plats"]
      },
      {
        id: "reprendre-hier",
        question: "Comment reprendre les repas d'hier ?",
        reponse: [
          "Toute la journée : quand rien n'est encore noté aujourd'hui, touche « Reprendre toute la journée d'hier », sous ton total de calories.",
          "Un seul repas : sous un repas vide, touche « Reprendre celui d'hier ».",
          "La copie est indépendante : corriger une quantité aujourd'hui ne change pas hier. Tu peux retirer un aliment copié avec la corbeille."
        ],
        libelles: ["Reprendre toute la journée", "Reprendre celui"]
      },
      {
        id: "portions",
        question: "Comment compter mes portions de fruits, légumes et protéines ?",
        reponse: [
          "En bas du Journal, tuile « Portions du jour » : un appui sur « + » par portion, « − » pour en retirer une.",
          "1 portion de fruit : 1 pomme, 1 banane, 1 poignée de fruits rouges. De légumes : 1 poignée, crus ou cuits, ou un bol de soupe. De protéines : 1 paume de main de viande ou de poisson, 2 œufs, 1 portion de tofu.",
          "Tes repères : 5 fruits et légumes par jour, 3 portions de protéines (une à chaque repas)."
        ],
        libelles: ["Portions du jour"]
      },
      {
        id: "dicter",
        question: "Comment décrire mon repas à la voix ?",
        reponse: [
          "Dans le Journal, touche « + ajouter », onglet Aliments, puis « Décrire ». Touche « Dicter » et parle, ou tape ta description, puis « Estimer avec l'IA ». Vérifie les valeurs avant d'ajouter.",
          "Donne des quantités dès que tu les connais (« 150 g de riz », « 2 œufs ») : l'estimation sera plus juste.",
          "Pas de bouton « Dicter » ? Sur certains téléphones (surtout iPhone, appli installée), touche le micro de ton clavier dans le champ de texte : ça marche pareil."
        ],
        libelles: ["Décrire", "Dicter", "Estimer avec l'IA"]
      },
      {
        id: "dicter-recette-seance",
        question: "Puis-je dicter un plat, une recette ou une séance ?",
        reponse: [
          "Oui. Onglet Repas : « Dicter un plat » pour un plat habituel, ou « Nouvelle recette » puis « Dicter toute la recette » (nom, nombre de parts, ingrédients avec leurs quantités).",
          "Pour une séance : ouvre ta séance du jour, puis, sous les exercices, « Ajouter un exercice » et « Dicter ma séance ». Dis chaque exercice avec ses séries, ses répétitions et sa charge. Un exercice déjà dans la séance est mis à jour, pas doublé.",
          "Touche « Remplir avec l'IA », puis vérifie les champs : rien n'est enregistré tant que tu n'as pas validé. Tu peux dicter en plusieurs fois, chaque dictée s'ajoute au texte."
        ],
        libelles: ["Dicter un plat", "Dicter toute la recette", "Dicter ma séance", "Remplir avec l'IA"]
      },
      {
        id: "ecart",
        question: "J'ai fait un écart (raclette, resto) : je fais quoi ?",
        reponse: [
          "Rien de grave, et surtout pas de jeûne le lendemain. Ce qui compte, c'est ton total de la semaine, pas une journée. Onglet Nutrition, « Manger flexible » : l'appli te dit combien viser chaque jour qui reste pour lisser l'écart, sans jamais descendre sous 80 % de ton objectif.",
          "Exemple : un repas de fête qui ajoute un tiers de ta journée (1 000 kcal pour un objectif de 3 000) se lisse avec environ 7 % de moins sur les 5 jours suivants (200 kcal). La carte fait le calcul avec ton objectif. La balance qui monte le lendemain, c'est surtout de l'eau et du sel.",
          "Ton total de la journée compte plus que la répartition par repas, et un plaisir prévu de 7 à 10 % de tes calories (200 à 300 kcal pour 3 000) aide à ne pas craquer."
        ],
        libelles: ["Ta semaine compte plus que ta journée"]
      },
      {
        id: "nutriscore",
        question: "Que veulent dire le Nutri-Score et NOVA ?",
        reponse: [
          "Nutri-Score : la qualité nutritionnelle, de A (la meilleure) à E (la moins bonne).",
          "NOVA : le degré de transformation, de 1 (brut : fruits, légumes, viande, œufs) à 4 (ultra-transformé : biscuits, sodas, plats industriels).",
          "Pas besoin de bannir les D ou les NOVA 4 : entre deux produits, prends la meilleure lettre et le chiffre NOVA le plus bas. Tes calories et tes protéines comptent en premier."
        ],
        libelles: []
      },
      {
        id: "recettes-coach",
        question: "Où trouver les recettes du coach ?",
        reponse: [
          "Repas → Mes plats → Recettes du coach. De nouvelles recettes chaque semaine, triées selon ton objectif, filtrées selon ton régime et tes allergies (à renseigner dans ton profil).",
          "« Ajouter à mes recettes » te permet ensuite de la noter dans ton journal en un geste."
        ],
        libelles: ["Recettes du coach", "Ajouter à mes recettes"]
      }
    ]
  },
  {
    id: "seances",
    titre: "Séances et trophées",
    questions: [
      {
        id: "importer-programme",
        question: "Puis-je importer mon programme depuis une photo ou un PDF ?",
        reponse: [
          "Oui. Séances → Programmes et idées → « Importer mon programme » → « Photo, PDF ou dictée ». Photographie chaque page (6 au maximum), choisis un PDF dans tes fichiers, ou dicte ou tape le programme, puis touche « Lire mon programme ».",
          "Vérifie chaque séance avant d'enregistrer : tu peux écarter celles en trop et corriger leur nom. Les séances arrivent dans tes séances types, que tu peux ensuite lancer et modifier.",
          "Le document est envoyé à l'IA pour la lecture, puis n'est pas conservé. Au plus 5 lectures par jour."
        ],
        libelles: ["Importer mon programme", "Photo, PDF ou dictée", "Lire mon programme"]
      },
      {
        id: "suivi-coach",
        question: "Comment indiquer depuis quand je suis suivi(e) ?",
        reponse: [
          "Séances → Mes progrès → Mes trophées → « Ton suivi avec le coach » → Ajouter. Indique la date de ton premier rendez-vous et le nombre total de séances faites ensemble. Tu ne connais pas le jour exact ? Mets le 1er du mois.",
          "Ensuite, chaque séance que tu notes s'ajoute toute seule au total."
        ],
        libelles: ["Mes trophées", "Ton suivi avec le coach"]
      },
      {
        id: "trophees",
        question: "Comment fonctionnent les trophées ?",
        reponse: [
          "Séances → Mes progrès → Mes trophées. Trois familles : tes séances (de la première jusqu'au Club des 1000), tes semaines tenues d'affilée, et ton ancienneté (de 1 mois à 5 ans de suivi).",
          "Tout ton historique compte : si tu es suivi(e) depuis 2022, tu débloques tout de suite les trophées gagnés."
        ],
        libelles: ["Mes trophées", "Club des 1000"]
      },
      {
        id: "exercice-perso",
        question: "Un exercice manque dans la liste ?",
        reponse: [
          "Dans ta séance, touche « Ajouter un exercice », cherche-le, puis « Ton exercice n'est pas dans la liste ? ». Tape son nom : il s'ajoute à ta séance et reste dans « Mes exercices » pour la prochaine fois."
        ],
        libelles: ["Bibliothèque", "Ton exercice n'est pas dans la liste", "Mes exercices"]
      }
    ]
  },
  {
    id: "progres",
    titre: "Tes progrès",
    questions: [
      {
        id: "mesures",
        question: "Comment suivre mes mensurations et mon poids ?",
        reponse: [
          "Mesures → « Nouvelle prise » : tes tours (taille, hanches, bras…) et ton poids. Dès la deuxième prise, « Ma progression » affiche l'écart depuis ta première mesure et une courbe pour chacun. Touche une mesure pour la voir en grand.",
          "Mesure-toi au même moment de la journée, idéalement toutes les 2 à 4 semaines."
        ],
        libelles: ["Nouvelle prise", "Ma progression"]
      },
      {
        id: "mon-evolution",
        question: "Comment voir mon évolution sur une semaine, un mois ou une année ?",
        reponse: [
          "Tendances, page « Mon évolution » : choisis une donnée (pas, calories, protéines, sommeil, stress, séances, poids, mensurations…), puis J, S, M ou A pour le jour, la semaine, le mois ou l'année. Les flèches remontent aux périodes précédentes.",
          "Touche une barre ou un point pour voir sa valeur. En dessous, les « Points clés » comparent avec la période d'avant et comptent tes jours à l'objectif.",
          "Un jour sans saisie reste vide : la moyenne ne compte que les jours notés. Dans Mesures, la page « Depuis le début » montre ton poids et tes mensurations."
        ],
        libelles: ["Mon évolution", "Points clés"]
      },
      {
        id: "resume-semaine",
        question: "Où voir le résumé de ma semaine ?",
        reponse: [
          "Tendances, page « Mon alimentation » : jours notés, jours dans ta cible, moyennes par jour, ton meilleur jour et le point à travailler.",
          "Les moyennes ne comptent que les jours où tu as noté tes repas : note au moins 4 jours sur 7."
        ],
        libelles: ["Ma nutrition — 7 derniers jours"]
      },
      {
        id: "serie",
        question: "C'est quoi la série de jours ?",
        reponse: [
          `En haut du Journal, les jours notés d'affilée (un repas, ton eau, ta forme ou une séance). Des paliers sont fêtés à ${listePaliers(PALIERS_SERIE)} jours.`
        ],
        libelles: ["jours notés d'affilée"]
      },
      {
        id: "partager",
        question: "Comment partager mes progrès ?",
        reponse: [
          "Tendances → « Ma carte de progrès » : une image prête pour ta story Instagram ou WhatsApp, avec tes semaines de suivi et tes séances. Ton poids n'y apparaît que si tu le choisis."
        ],
        libelles: ["Partager mes progrès"]
      }
    ]
  },
  {
    id: "coach",
    titre: "Ton coach",
    questions: [
      {
        id: "bilan",
        question: "Comment envoyer mon bilan de la semaine ?",
        reponse: [
          "Le dimanche, dans Tendances : ajoute tes photos dans « Mes photos » si tu veux (et génère le bilan IA dans « Ma semaine »), puis touche « Envoyer à mon coach » : le bilan part directement sur la plateforme Coach Neiram, après avoir collé une seule fois ton « Code plateforme Coach Neiram » (reçu dans ton invitation) dans les Réglages.",
          "Oublié dimanche ? Le lundi et le mardi, c'est le bilan de la semaine dernière qui part.",
          "Tu peux aussi « Partager le fichier du bilan » par WhatsApp ou par mail."
        ],
        libelles: ["Ma semaine", "Envoyer à mon coach", "Code plateforme Coach Neiram", "Partager le fichier du bilan"]
      },
      {
        id: "parrainage",
        question: "Comment fonctionne le parrainage ?",
        reponse: [
          `Tendances → « Ma carte de progrès » → « Inviter un ami ». ${PARRAINAGE.condition} Tu gagnes alors, ${PARRAINAGE.precision} : ${PARRAINAGE.paliers
            .map((p) => `${p.formule.toLowerCase()} : ${p.gain.toLowerCase()}`)
            .join(" ; ")}.`
        ],
        libelles: ["Parrainage", "Inviter un ami"]
      },
      {
        id: "donnees",
        question: "Qui voit mes données ?",
        reponse: [
          "Ton suivi est enregistré sur ton téléphone, nulle part ailleurs. Ton coach reçoit ce que tu lui envoies : ton bilan, et en coaching en ligne tes séances pointées, ton résumé de la semaine et les alertes de séances manquées.",
          "Les fonctions IA (photo de repas, description, bilan IA, menu sur mesure) reçoivent ce que tu leur donnes, le temps de l'analyse, après ton accord. Tes photos de progression ne partent avec le bilan IA que si tu coches leur case : tu peux changer d'avis dans les Réglages, « Fonctions IA ».",
          "Les photos des plats du Menu de la semaine viennent de la banque d'images Pexels : le serveur de ton coach envoie seulement quelques mots décrivant le plat (par exemple « chicken curry rice »), jamais ton nom ni tes données, et garde la photo en cache 30 jours.",
          "Si tu actives les rappels même appli fermée, le serveur de ton coach garde seulement l'heure et le texte de tes rappels des 7 prochains jours, sans ton nom. Décocher l'option les efface.",
          "Pour tout supprimer : Réglages → « Sauvegarde et données » → « Effacer toutes mes données » (avec une carte DÉCLIC, le bouton est en bas des Réglages ; en Feu Vert, ou si tu ne vois pas le bouton, demande-le à ton coach). Ton code d'accès reste sur le téléphone. Ce que tu as déjà envoyé à ton coach, et en coaching en ligne la date de ta dernière visite, se suppriment en le lui demandant."
        ],
        libelles: ["Sauvegarde et données", "Effacer toutes mes données"]
      },
      {
        id: "souci",
        question: "Un souci, une idée ?",
        reponse: [
          "Écris directement à ton coach sur WhatsApp, avec une capture d'écran si tu peux : il corrige vite. Indique aussi la version affichée en bas des Réglages."
        ],
        libelles: []
      }
    ]
  }
];

/** Toutes les questions, a plat. */
export const toutesLesQuestions = () => AIDE.flatMap((s) => s.questions);

/**
 * « Un souci, une idée ? » pour la formule Feu Vert (décision de Marien du
 * 18/11/2026) : le membre écrit à Marien en message privé sur la plateforme
 * Coach Neiram, jamais sur WhatsApp. Les autres formules gardent WhatsApp.
 */
export const REPONSE_SOUCI_FEU_VERT = [
  "Écris à Marien en message privé sur la plateforme Coach Neiram. Joins une capture d'écran si tu peux et indique la version affichée en bas des Réglages."
];

/**
 * Aide d'un membre Feu Vert (25 novembre 2026). Il n'a que l'onglet Feu
 * Vert : l'Aide ne parle que de lui (installer, son code, son programme,
 * son Passeport, ses vidéos, son check-in, son tableau, un souci), jamais
 * des repas, de la nutrition, des mesures ni du bilan.
 *
 * `libelles` : comme pour AIDE, verifies dans le code par les tests.
 */
export const AIDE_FEU_VERT = [
  {
    id: "fv-demarrer",
    titre: "Démarrer",
    questions: [
      {
        id: "fv-installer",
        question: "Comment installer l'appli sur mon téléphone ?",
        reponse: [
          "Sur iPhone : ouvre le lien de l'appli dans Safari, touche le bouton Partager (le carré avec une flèche), puis « Sur l'écran d'accueil » et « Ajouter ».",
          "Sur Android : dans Chrome, touche « Installer » dans le bandeau de l'appli, ou le menu ⋮ puis « Installer l'application ».",
          "Ensuite, ouvre toujours l'appli depuis son icône : ton programme Feu Vert s'ouvre directement."
        ],
        libelles: []
      },
      {
        id: "fv-code",
        question: "Où entrer mon code Feu Vert ?",
        reponse: [
          "Au premier lancement, touche « J'ai un code Feu Vert », entre le code à 8 caractères reçu de Marien, puis « Activer mon code ». L'appli se règle toute seule : ta cohorte, ton parcours et la date de début viennent de ton inscription.",
          "Tu changes de téléphone, ou ton code ne passe pas ? Demande un nouveau code à Marien : chaque code ne sert qu'une fois. Tu peux aussi l'entrer dans Réglages, carte « Accès de ton coach »."
        ],
        libelles: ["J'ai un code Feu Vert", "Activer mon code", "Accès de ton coach"]
      },
      {
        id: "fv-reglages",
        question: "Pourquoi je ne peux pas changer ma cohorte ou mon parcours ?",
        reponse: [
          "Ils sont réglés par Marien à ton inscription, d'après ton questionnaire : « Mon inscription Feu Vert » dans les Réglages les affiche. Tant que Marien n'a pas fixé ton parcours, tu peux le choisir une seule fois.",
          "Une erreur ? Écris à Marien en message privé sur la plateforme Coach Neiram : il la corrige, et ton appli se met à jour à la prochaine ouverture."
        ],
        libelles: ["Mon inscription Feu Vert", "Choisir ce parcours"]
      },
      {
        id: "fv-mettre-a-jour",
        question: "Comment mettre l'appli à jour ?",
        reponse: [
          "Ferme complètement l'appli (fais-la glisser hors de tes applis ouvertes), puis rouvre-la avec une connexion internet. Recommence une fois si besoin.",
          "Ton Passeport et tes missions validées sont gardés par Marien : rien n'est perdu."
        ],
        libelles: []
      }
    ]
  },
  {
    id: "fv-semaine",
    titre: "Ma semaine Feu Vert",
    questions: [
      {
        id: "fv-pointer",
        question: "Comment noter une séance faite ?",
        reponse: [
          "Dans « Programme », choisis la séance (A, B ou bonus), puis touche « J'ai fait la séance A » (ou B) après l'avoir faite. Elle part à Marien et compte dans ton check-in et ta régularité.",
          "Note ta charge à côté de chaque geste : elle reste sur ton téléphone pour la séance suivante."
        ],
        libelles: ["Programme"]
      },
      {
        id: "fv-passeport",
        question: "Comment un geste passe-t-il au vert ?",
        reponse: [
          "C'est Marien qui fixe l'état de chaque geste, après la correction de ta vidéo. « Passeport » te montre les 8 gestes et ton niveau ; touche « Actualiser » pour voir sa dernière correction.",
          "Tant qu'un geste n'est pas vert, la charge ne bouge pas : tu progresses en appliquant sa correction (amplitude, placement, tempo)."
        ],
        libelles: ["Passeport", "Actualiser"]
      },
      {
        id: "fv-video",
        question: "Comment envoyer ma vidéo de correction ?",
        reponse: [
          "Touche un geste pour ouvrir sa fiche, puis « Envoyer ma vidéo à Marien sur la plateforme » : la vidéo part en message privé sur la plateforme Coach Neiram, pas dans l'appli.",
          "1 geste par vidéo, 30 s maximum, filmée en 1080p (25 Mo maximum). 2 vidéos par semaine ; Marien répond sous 48 h ouvrées."
        ],
        libelles: ["Envoyer ma vidéo à Marien sur la plateforme"]
      },
      {
        id: "fv-checkin",
        question: "Comment envoyer mon check-in du lundi ?",
        reponse: [
          "Le lundi, un bandeau en haut de ton écran Feu Vert te le signale. Dans « Check-in » : tes séances de la semaine écoulée, 1 victoire, 1 blocage, puis « Envoyer mon check-in ». Sans réseau, il part au retour de la connexion.",
          "Coche tes missions faites dans « Missions » : Marien les valide après ton check-in."
        ],
        libelles: ["Check-in", "Envoyer mon check-in", "Missions"]
      },
      {
        id: "fv-tableau",
        question: "Qui voit mon tableau de régularité ?",
        reponse: [
          "Seulement les membres de ta cohorte qui ont, eux aussi, donné leur accord, et seulement ton pseudo, tes séances, tes check-ins et tes missions validées. Jamais ta charge, ton nom ni ton numéro.",
          "Tu peux t'en retirer à tout moment dans « Régularité » : « Me retirer du tableau »."
        ],
        libelles: ["Régularité", "Me retirer du tableau"]
      }
    ]
  },
  {
    id: "fv-coach",
    titre: "Marien et tes données",
    questions: [
      {
        id: "fv-donnees",
        question: "Qui voit mes données ?",
        reponse: [
          "Marien reçoit tes séances pointées et ton check-in. Ton Passeport et tes missions validées sont gardés par son serveur, sous ton code d'accès.",
          "Tes charges notées et tes coches de missions restent sur ton téléphone. Si tu changes de téléphone, ton Passeport revient avec ton nouveau code, mais pas ces notes."
        ],
        libelles: []
      },
      {
        id: "souci",
        question: "Un souci, une idée ?",
        reponse: REPONSE_SOUCI_FEU_VERT,
        libelles: []
      }
    ]
  }
];

/**
 * L'Aide avec les chiffres du client.
 *
 * Retour du coach du 16 octobre 2026 : chaque client doit lire ses propres
 * chiffres, pas l'exemple a 3 000 kcal. Seules les reponses qui citent un
 * objectif changent ; sans objectif calorique, l'Aide reste celle ci-dessus.
 * `feuVert` : la réponse « Un souci, une idée ? » renvoie vers la plateforme.
 */
export function aidePersonnalisee({ objectifCalories, feuVert = false } = {}) {
  // Feu Vert (25/11/2026) : son Aide à lui, sans repas ni nutrition.
  if (feuVert) return AIDE_FEU_VERT;
  const avecObjectif = Number(objectifCalories) > 0;
  if (!avecObjectif) return AIDE;
  const personnalisees = {};
  if (avecObjectif) {
    const c = chiffresExemples(objectifCalories);
    const fr = (n) => Math.round(n).toLocaleString("fr-FR");
    const plaisir = c.plaisirMin === c.plaisirMax ? `d'environ ${fr(c.plaisirMin)} kcal` : `de ${fr(c.plaisirMin)} à ${fr(c.plaisirMax)} kcal`;
    personnalisees.ecart = (q) => [
      q.reponse[0],
      `Pour toi, avec ${fr(c.cible)} kcal par jour : un repas de fête à ${fr(c.cible + c.ecart)} kcal se lisse avec environ ${fr(c.ecartParJour)} kcal de moins sur les 5 jours suivants. La balance qui monte le lendemain, c'est surtout de l'eau et du sel.`,
      `Ton total de la journée compte plus que la répartition par repas, et un plaisir prévu ${plaisir} par jour aide à ne pas craquer.`
    ];
  }
  return AIDE.map((section) => ({
    ...section,
    questions: section.questions.map((q) => (personnalisees[q.id] ? { ...q, reponse: personnalisees[q.id](q) } : q))
  }));
}
