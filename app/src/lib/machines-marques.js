/**
 * Modeles de machines -> exercice de la bibliotheque (22 decembre 2026).
 *
 * Demande de Marien : retrouver son exercice en tapant ce qui est ecrit sur
 * la machine. Noms releves dans les catalogues des fabricants ; un modele
 * absent d'ici se cherche par le geste. Aucune photo ni logo : les marques
 * servent seulement a reconnaitre la machine.
 *
 * Une ligne : « exercice : modele, modele… ».
 */

import { cleExercice } from "./cle-exercice.js";

const CATALOGUES = {
  "Hammer Strength": `
Chest press convergent: Iso-Lateral Bench Press, Iso-Lateral Wide Chest, Iso-Lateral Chest/Back
Chest press allongé: Iso-Lateral Horizontal Bench Press
Développé incliné convergent: Iso-Lateral Incline Press, Iso-Lateral Super Incline Press
Développé décliné convergent: Iso-Lateral Decline Chest Press
Développé épaules convergent: Iso-Lateral Shoulder Press
Écarté convergent: Super Fly
Tirage vertical convergent: Iso-Lateral Front Lat Pulldown
Tirage vertical large convergent: Iso-Lateral Wide Pulldown
Tirage haut convergent (high row): Iso-Lateral High Row
Tirage bas convergent (low row): Iso-Lateral Low Row
Tirage supination convergent: Iso-Lateral D.Y. Row
Tirage horizontal convergent: Iso-Lateral Row
T-bar avec appui poitrine: T-Bar Row, Iso-Lateral T-Bar Row
Pull-over plate-loaded: Pullover
Shrug machine: Standing Shrug
Shrug assis machine: Seated Shrug
Curl biceps plate-loaded: Seated Biceps
Dips machine: Seated Dip
Élévations latérales machine: Lateral Raise
Presse à cuisses inclinée: Linear Leg Press
Hack squat machine: Hack Squat
Pendulum: Pendulum-X Squat
Belt squat: Belt Squat
V Squat inversé: Reverse V-Squat
Squat machine à levier: Super Squat Press, Ground Base Squat/High Pull
Leg extension unilatéral: Iso-Lateral Leg Extension
Leg curl allongé: Iso-Lateral Leg Curl
Leg curl à genoux: Iso-Lateral Kneeling Leg Curl
Nordic curl assisté: Assisted Nordic Ham
Glute ham raise: Glute Ham/Reverse Hyper
Reverse hyper: Glute Ham/Reverse Hyper
Squat à la Smith: Vertical Smith
Hip thrust machine: Glute Drive
Mollets assis: Seated Calf Raise
Tibia raise machine: Tibia Dorsi-Flexion
Crunch oblique machine: Abdominal/Oblique Crunch
Flexion du cou machine: 4-Way Neck
Extension du cou machine: 4-Way Neck`,
  Technogym: `
Développé poitrine machine: Selection 900 Chest Press
Chest press convergent: Pure Strength Chest Press, Pure Strength Wide Chest Press
Développé incliné convergent: Pure Strength Incline Chest Press
Développé épaules machine: Selection 900 Shoulder Press
Développé épaules convergent: Pure Strength Shoulder Press
Pec deck / écarté machine: Selection 900 Pectoral
Butterfly inversé machine: Selection 900 Reverse Fly
Développé décliné barre: Olympic Decline Bench
Tirage vertical poitrine: Selection 900 Lat Machine
Tirage vertical prise neutre: Selection 900 Vertical Traction
Tirage vertical convergent: Pure Strength Pulldown
Tirage horizontal assis: Selection 900 Low Row
Rowing poulie basse: Selection 900 Pulley
Tirage horizontal convergent: Pure Strength Row
Tirage bas convergent (low row): Pure Strength Low Row
Pull-over plate-loaded: Pure Strength Pullover
Élévations latérales machine: Selection 900 Delts Machine
Curl biceps machine: Selection 900 Arm Curl
Curl biceps plate-loaded: Pure Strength Biceps
Extension triceps machine: Selection 900 Arm Extension
Dips machine: Pure Strength Seated Dip
Presse à cuisses: Selection 900 Leg Press, Pure Strength Leg Press
Presse à cuisses inclinée: Pure Strength Linear Leg Press
Hack squat machine: Pure Strength Hack Squat
Belt squat: Pure Strength Belt Squat
Soulevé de terre machine: Pure Strength Deadlift
Leg extension: Selection 900 Leg Extension, Pure Strength Leg Extension
Leg curl assis: Selection 900 Leg Curl
Leg curl allongé: Selection 900 Prone Leg Curl
Leg curl debout: Pure Strength Standing Leg Curl
Hip thrust machine: Selection 900 Hip Thrust, Pure Strength Hip Thrust
Kickback fessier machine: Selection 900 Glute Press, Pure Strength Rear Kick
Abduction debout machine: Pure Strength Standing Abductor, Selection 900 Multi Flight
Extension de hanche machine: Selection 900 Multi Flight
Adducteurs machine: Selection 900 Adductor
Mollets debout machine: Selection 900 Standing Calf, Pure Strength Calf
Mollets assis: Pure Strength Seated Calf
Crunch machine: Selection 900 Abdominal Crunch
Crunch complet machine: Selection 900 Total Abdominal
Rotation du buste machine: Selection 900 Rotary Torso
Extension lombaires machine: Selection 900 Lower Back
Extension lombaires au banc 45°: Lower Back Bench
Rameur (Skillrow): Skillrow
Escalier (Climb): Climb
Skillmill (tapis non motorisé): Skillmill`,
  Matrix: `
Développé poitrine machine: Aura Chest Press
Chest press convergent: Aura Converging Chest Press, Magnum Vertical Bench Press
Chest press allongé: Magnum Supine Bench Press
Développé incliné convergent: Magnum Incline Bench Press
Développé décliné convergent: Magnum Vertical Decline Bench Press
Développé épaules machine: Aura Shoulder Press
Développé épaules convergent: Aura Converging Shoulder Press, Magnum Shoulder Press
Pec deck / écarté machine: Aura Pectoral Fly, Aura Rear Delt/Pec Fly
Butterfly inversé machine: Aura Rear Delt/Pec Fly
Écarté convergent bas de poitrine: Magnum Decline Pec Fly
Élévations latérales machine: Aura Lateral Raise, Magnum Seated Lateral Raise
Tirage vertical poitrine: Aura Lat Pulldown
Tirage vertical convergent: Aura Diverging Lat Pulldown, Magnum Lat Pulldown
Tirage horizontal assis: Aura Seated Row
Tirage horizontal convergent: Aura Diverging Seated Row, Magnum Seated Row
Tirage haut convergent (high row): Magnum High Row
Tirage bas convergent (low row): Magnum Low Row
T-bar avec appui poitrine: Magnum T-bar Row, Magnum Incline Lever Row
Curl biceps machine: Aura Arm Curl
Curl biceps plate-loaded: Magnum Elevated Biceps Curl
Extension triceps machine: Aura Triceps Extension
Dips machine: Aura Triceps Press
Dips assistées: Aura Dip/Chin Assist
Tractions assistées: Aura Dip/Chin Assist
Presse à cuisses: Aura Leg Press
Presse à cuisses inclinée: Magnum 45-degree Leg Press
Hack squat machine: Magnum Hack Squat
Squat à la Smith: Magnum Smith Machine
Leg extension: Aura Leg Extension, Magnum Reclining Leg Extension
Leg curl assis: Aura Seated Leg Curl
Leg curl allongé: Aura Prone Leg Curl
Leg curl à genoux: Magnum Kneeling Leg Curl
Adducteurs machine: Aura Hip Adductor
Abducteurs machine: Aura Hip Abductor
Abduction debout machine: Magnum Standing Hip Abductor
Kickback fessier machine: Magnum Glute Trainer
Hip thrust debout machine: Magnum Standing Hip Thrust
Mollets debout machine: Magnum Standing Calf
Mollets assis: Magnum Seated Calf
Crunch machine: Aura Abdominal Crunch
Crunch banc décliné: Magnum Ab Crunch Bench
Extension lombaires machine: Aura Back Extension
Rotation du buste machine: Aura Rotary Torso`,
  Panatta: `
Chest press convergent: Super Vertical Chest Press, Super Vertical Multi Press
Développé incliné convergent: Super Inclined Chest Press, Super Inclined Bench Press
Développé décliné convergent: Super Declined Chest Press
Chest press allongé: Super Horizontal Bench Press, Super Horizontal Multi Press
Écarté convergent: Super Middle Chest Flight
Écarté convergent haut de poitrine: Super Upper Chest Flight
Écarté convergent bas de poitrine: Super Lower Chest Flight
Pec deck / écarté machine: Super Peck Back
Butterfly inversé machine: Super Peck Back, Back Deltoids
Développé épaules convergent: Super Deltoid Press
Viking press: Viking Press and Calf
Élévations latérales machine: Lateral Deltoids
Tirage vertical convergent: Super Lat Machine Convergent, Super Lat Pulldown Circular, Front Dorsy Bar
Tirage haut convergent (high row): Super High Row
Tirage bas convergent (low row): Super Low Row
Tirage horizontal convergent: Super Rowing, Super Power Row
T-bar avec appui poitrine: T-Bar Row
Seal row barre: Seal Row Bench
Pull-over plate-loaded: Pullover, Super Pullover
Shrug machine: Super Shrug
Curl biceps plate-loaded: Curling Machine, Three Angles Biceps, Four Angle Biceps
Curl au pupitre alterné machine: Alternate Preacher Curl, Alternate Arm Curl 45/120, Alternate Curling Machine
Curl au pupitre barre EZ: Preacher Curl Bench
Extension triceps plate-loaded: Triceps Machine, Alternate Triceps Machine, Three Angles Triceps
Extension triceps nuque machine: Super French Press Machine
Dips machine: Dips Press Dual System
Développé militaire barre: Military Bench
Presse à cuisses: Super Horizontal Leg Press Dual System
Presse à cuisses inclinée: Super Leg Press 45°
Presse à cuisses verticale: Vertical Leg Press, Super Vertical Leg Press
Hack squat machine: Super Hack Squat
Mollets debout machine: Super Calf Hack, Viking Press and Calf
Pendulum: Super Pendulum Squat
Squat machine à levier: Super Squat Machine, Super Power Squat
Belt squat: Belt Squat
Fentes machine: Super Lunge Machine
Power runner: Power Runner
Squat à la Smith: Power Smith Dual System, Olympic Smith Machine Counterbalanced
Leg extension: Leg Extension
Leg extension unilatéral: Alternate Leg Extension
Leg curl allongé: Leg Curling, Alternate Leg Curling
Leg curl assis: Seated Leg Curling
Leg curl à genoux: Kneeling Leg Curling
Hip thrust machine: Hip Thrust, Super Leg Press Bridge
Abduction debout machine: Standing Abductor
Abducteurs machine: 3D Abductor
Reverse hyper: Reverse Hyperextension
Mollets assis: Super Seated Calf
Mollets donkey machine: Donkey Calf
Crunch complet machine: Total Core Crunch`,
  gym80: `
Développé poitrine machine: Seated Chest Press
Développé incliné machine: Incline Chest Press
Chest press allongé: Pure Kraft Bench Press Dual
Pec deck / écarté machine: Butterfly
Écarté convergent: Pure Kraft Butterfly Dual
Écarté poulie vis-à-vis: Chest Crossover
Développé épaules convergent: Pure Kraft Shoulder Press Dual
Élévations latérales machine: Pure Kraft Shoulder Lateral Raise Dual
Tirage vertical poitrine: Lat Pulldown
Tirage vertical convergent: Pure Kraft Lat Pulldown Dual
Tirage bas convergent (low row): Pure Kraft Low Row Dual
Tirage horizontal convergent: Pure Kraft Seated Row Dual
T-bar avec appui poitrine: Pure Kraft T-Bar Row
T bar: Pure Kraft Bent Over Row
Pullover machine: Pull Over
Curl biceps machine: Biceps
Extension triceps machine: Triceps Extension
Dips assistées: Chinning-Dipping
Tractions assistées: Chinning-Dipping
Presse à cuisses: Glute Kraft Innovation Leg Press
Presse à cuisses inclinée: Pure Kraft 45 Degrees Linear Leg Press, Pure Kraft 45 Degrees Pivot Leg Press
Presse à cuisses une jambe: Pure Kraft Seated Leg Press Dual
Hack squat machine: Pure Kraft Hack Squat
Pendulum: Pure Kraft Pendulum Squat
Squat machine à levier: Pure Kraft Squat Machine, Pure Kraft Leverage Squat
Belt squat: Glute Kraft Belt Squat
Sissy squat: Glute Kraft Sissy Squat Special
Leg extension: Leg Extension
Leg extension debout: Pure Kraft Standing Leg Extension
Leg curl allongé: Lying Leg Curl
Leg curl assis: Seated Leg Curl
Leg curl debout: Standing Leg Curl
Nordic curl assisté: Glute Kraft Inverse Leg Curl
Glute ham raise: Glute Kraft Glute Ham Developer
Reverse hyper: Glute Kraft Reverse Hyper Extension
Hip thrust machine: Glute Kraft Booty Booster, Glute Kraft Bootymizer
Hip thrust barre: Glute Kraft Glute Booster Rack
Kickback fessier machine: Gluteus Kick Radial, Pure Kraft Gluteus Kick, Glute Kraft Innovation Glutes Machine
Kickback fessier à genoux machine: Kneeling Glutes Kick
Abduction debout machine: Glute Kraft Standing Abduction, Total Hip Machine
Abducteurs machine: Glute Kraft Abduction 3D
Adduction debout machine: Total Hip Machine
Flexion de hanche machine: Total Hip Machine
Extension de hanche machine: Total Hip Machine
Mollets debout machine: Standing Calf Raise
Mollets assis: Pure Kraft Seated Calf Raise
Crunch machine: Abdominal Crunch, Pure Kraft Lying Abdominal
Crunch complet machine: Pure Kraft Ab Swing
Extension lombaires machine: Lower Back`,
  Eleiko: `
Squat barre: Rack à squat
Front squat: Rack à squat
Développé couché barre: Banc olympique plat
Développé incliné barre: Banc olympique incliné
Développé décliné barre: Banc olympique décliné
Seal row barre: Seal Row Bench
Crunch banc décliné: Sit-up Bench
Tirage vertical poulie: Prestera Lat Pull Down & Low Row
Rowing poulie basse: Prestera Lat Pull Down & Low Row
Squat à la Smith: Prestera Smith Attachment
Dips: Prestera Dip Module
Tractions: Prestera barre de traction
Landmine press: Prestera Landmine
Landmine row: Prestera Landmine
Hip thrust barre: Prestera Hip Thrust Pad
Épaulé (squat clean): Barre et plateau d'haltérophilie
Arraché (snatch): Barre et plateau d'haltérophilie
Épaulé-jeté (clean & jerk): Barre et plateau d'haltérophilie`
};

/** exercice -> [{ marque, modeles }], dans l'ordre des marques ci-dessus. */
const PAR_EXERCICE = new Map();
/** Texte cherchable : [cle de l'exercice, cle « marque modele », libelle affiche]. */
const PAR_MODELE = new Map();
const EXACT = new Map();

for (const [marque, texte] of Object.entries(CATALOGUES))
  for (const ligne of texte.trim().split("\n")) {
    const i = ligne.indexOf(": "), ex = cleExercice(ligne.slice(0, i)), modeles = ligne.slice(i + 2).split(", ");
    PAR_EXERCICE.set(ex, [...(PAR_EXERCICE.get(ex) || []), { marque, modeles }]);
    for (const m of modeles) {
      const libelle = `${marque} ${m}`;
      PAR_MODELE.set(ex, [...(PAR_MODELE.get(ex) || []), { cle: cleExercice(libelle), libelle }]);
      for (const c of new Set([cleExercice(libelle), ...(m.includes(" ") ? [cleExercice(m)] : [])])) EXACT.set(c, EXACT.has(c) && EXACT.get(c) !== ex ? null : ex);
    }
  }

/** Marques et modeles ou l'on retrouve cet exercice ([] si aucun). */
export const machinesDe = (nom) => PAR_EXERCICE.get(cleExercice(nom)) || [];

/** Premier modele de cet exercice qui contient tous les mots tapes, ou null. */
export function modeleTrouve(nom, recherche) {
  const mots = cleExercice(recherche).split(" ").filter(Boolean);
  if (!mots.length) return null;
  return (PAR_MODELE.get(cleExercice(nom)) || []).find((m) => mots.every((x) => m.cle.includes(x)))?.libelle || null;
}

/** Cle de l'exercice designe par un nom de modele complet ; null s'il est inconnu ou sert a plusieurs exercices. */
export const exerciceDuModele = (nom) => EXACT.get(cleExercice(nom)) || null;

export const EXERCICES_DES_MARQUES = Object.values(CATALOGUES).flatMap((t) => t.trim().split("\n").map((l) => l.slice(0, l.indexOf(": "))));
