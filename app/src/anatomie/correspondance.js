/**
 * Exercice -> mouvement en 3D et muscles cibles.
 *
 * Contrat (les ecrans ne connaissent que ces fonctions) :
 *   mouvementPour(nom) -> null, ou { id, principaux: [cle], secondaires: [cle] }
 *   LIBELLES_MUSCLES[cle] -> nom affiche (« Pectoraux »)
 *
 * Fichier leger : aucun import du moteur ni du corps. Un nom inconnu rend null,
 * jamais un mouvement approchant.
 */
export const LIBELLES_MUSCLES = {
  pectoraux_haut: "Haut des pectoraux", pectoraux: "Pectoraux", deltoide_avant: "Avant de l'épaule", deltoide_moyen: "Côté de l'épaule", deltoide_arriere: "Arrière de l'épaule",
  trapezes_haut: "Haut des trapèzes", trapezes_milieu: "Milieu du dos", coiffe: "Coiffe des rotateurs", grand_dorsal: "Grand dorsal", lombaires: "Lombaires",
  biceps: "Biceps", triceps: "Triceps", avant_bras: "Avant-bras", abdos: "Abdominaux", obliques: "Obliques", dentele: "Dentelé",
  fessiers: "Fessiers", moyen_fessier: "Moyen fessier", quadriceps: "Quadriceps", ischios: "Ischio-jambiers", adducteurs: "Adducteurs", mollets: "Mollets", tibial: "Avant du tibia", cou: "Cou"
};
/** Texte de la legende : « Pectoraux, triceps ». Les faisceaux d'un meme muscle, cibles ensemble, portent son nom. */
export function listeMuscles(cles) {
  const pec = cles.includes("pectoraux"), ep = cles.includes("deltoide_avant") && cles.includes("deltoide_moyen");
  const noms = cles.filter((c) => !(c === "pectoraux_haut" && pec) && !(c === "deltoide_moyen" && ep)).map((c) => (c === "deltoide_avant" && ep ? "Épaules" : LIBELLES_MUSCLES[c]));
  return noms.map((n, i) => (i ? n.toLowerCase() : n)).join(", ");
}

/* Abreviations du tableau ci-dessous. */
const K = {
  ph: "pectoraux_haut", pe: "pectoraux", da: "deltoide_avant", dm: "deltoide_moyen", dr: "deltoide_arriere", th: "trapezes_haut", tm: "trapezes_milieu", co: "coiffe", gd: "grand_dorsal", lo: "lombaires",
  bi: "biceps", tr: "triceps", av: "avant_bras", ab: "abdos", ob: "obliques", de: "dentele", fe: "fessiers", mf: "moyen_fessier", qu: "quadriceps", is: "ischios", ad: "adducteurs", mo: "mollets", ti: "tibial", cu: "cou"
};
/* « principaux | secondaires : mouvements » */
const MUSCLES = `
ph pe|da tr:dev-couche dev-couche-pause dev-couche-spoto dev-couche-smith dev-couche-halteres presse-pec-machine presse-pec-convergente presse-pec-couche-machine presse-pec-poulie presse-pec-debout pompes pompes-genoux pompes-inclinees pompes-mur
pe|da tr ph:dev-decline-halteres presse-decline-convergente
tr pe|ph da:dev-couche-serre dev-couche-planche pompes-serrees
ph pe|da tr ob:presse-pec-unilaterale
ph pe|da:pompes-large ecarte-poulie pec-deck
ph da|pe tr:dev-incline-barre dev-incline-halteres dev-incline-smith presse-incline-machine presse-incline-convergente
pe|ph da:ecarte-poulie-haute
ph|pe da:ecarte-poulie-basse
gd pe|ph tr:pullover-haltere
ab ob|da:planche planche-dynamique
ab ob|da ph:planche-touches
ab|qu ob da:montees-genoux-sol
ob|ab mf:gainage-lateral gainage-lateral-court
da dm|tr th:dev-epaules-halteres dev-epaules-barre dev-epaules-smith dev-epaules-debout dev-epaules-halteres-debout dev-arnold dev-epaules-machine dev-epaules-convergent dev-epaules-elastique
da ph|tr ob:landmine-press
dm|th da:elevations-laterales elevations-laterales-bouteilles elevations-laterales-machine elevation-laterale-poulie
da|ph dm:elevations-frontales
dr|tm co:oiseau-halteres oiseau-machine
dr tm|co th:face-pull face-pull-elastique
dm th|da bi:tirage-menton tirage-menton-elastique
th|tm av:shrug-halteres shrug-barre shrug-smith shrug-machine
gd|bi tm dr:tirage-vertical tirage-vertical-large tirage-vertical-serre tirage-vertical-neutre tirage-vertical-unilateral-neutre tirage-vertical-unilateral tirage-vertical-convergent tractions tractions-assistees tirage-nuque tirage-dos-au-sol
gd bi|tm dr:tirage-vertical-supination
gd tm|bi dr:rowing-poulie rowing-poulie-unilateral rowing-elastique-unilateral rowing-machine rowing-convergent rowing-convergent-unilateral tirage-bucheron rowing-haltere rowing-appui rowing-table
tm dr|gd bi:rowing-poulie-large rowing-elastique-pronation
gd tm|bi dr av:rowing-elastique-supination
gd tm|bi dr lo:rowing-barre rowing-barre-supination rowing-yates rowing-smith rowing-t-bar rowing-landmine
gd|tr ab:pullover-poulie pullover-machine pullover-charge
bi|av:curl-halteres curl-barre curl-ez curl-rotation curl-poulie curl-poulie-unilateral curl-elastique curl-elastique-unilateral curl-incline curl-concentration curl-machine curl-machine-charge
bi av|da:curl-marteau curl-corde
tr|av:triceps-corde triceps-barre triceps-unilateral triceps-elastique-unilateral triceps-nuque barre-front triceps-machine triceps-machine-charge
tr|dr:kickback-poulie kickback-halteres
tr pe|da:dips dips-leste dips-assistes dips-machine
tr|pe da:dips-banc dips-chaise
qu fe|ad lo:squat-barre squat-barre-basse squat-pause squat-tempo squat-smith
fe qu|is lo ad:squat-box
qu|fe ab:squat-avant
qu fe|ad ab:squat-goblet squat-goblet-banc squat squat-tempo-pdc belt-squat
qu fe|mo:squat-saute box-jump
qu|fe ad:hack-squat pendulum-squat v-squat presse-inclinee presse-cuisses
qu|fe:chaise-mur
mo|:mollets-debout mollets-smith mollets-sol mollets-assis mollets-presse
is fe lo|qu th av:souleve-de-terre souleve-pause souleve-deficit souleve-blocs souleve-machine
lo fe|th is av:rack-pull
fe qu ad|is lo:souleve-sumo
fe qu|is lo th:souleve-trap-bar
is fe|lo av:souleve-roumain souleve-roumain-smith souleve-roumain-halteres souleve-roumain-elastique
is fe|mf lo:souleve-roumain-unilateral
is lo|fe:good-morning
is fe|lo:charniere-baton
fe is|lo da:kettlebell-swing
lo|fe is:extension-lombaires extension-lombaires-machine
qu fe|is mf:fente-arriere fente-arriere-halteres fente-alternee fente-marchee fente-marchee-pdc fente-statique fente-statique-pdc fente-smith squat-bulgare squat-bulgare-smith step-up step-up-halteres step-up-marche
fe qu ad|mf:fente-laterale
qu|:leg-extension leg-extension-unilateral
is|mo:leg-curl-assis leg-curl-allonge leg-curl-debout
mf|fe:abducteurs-machine abduction-poulie clamshell monster-walk
ad|:adducteurs-machine
fe|is:kickback-fessier-poulie kickback-fessier-machine
fe|is qu:hip-thrust-barre hip-thrust-smith hip-thrust-machine hip-thrust-pdc pont-fessier
ab|:crunch crunch-inverse crunch-poulie crunch-machine
ob|ab:russian-twist rotation-machine
ab|ob:dead-bug
lo fe|ab da:bird-dog
lo ab|tm:chat-vache
ob|tm:rotation-quadrupedie rotation-thoracique
lo|fe tm:superman
ob ab|da:woodchop pallof pallof-elastique
mo qu|fe is:marche
fe mo|qu is:marche-inclinee
qu mo|is fe:course-tapis course
fe qu|is mo:skillmill escalier
av th|ab mo:marche-fermier
qu|ab fe:montees-genoux montees-genoux-lentes
is|mo:talons-fesses
qu|fe mo:velo velo-rpm
qu|fe da gd:air-bike
qu fe|is da:elliptique
gd qu|tm fe bi:rameur
mo|qu av:corde-a-sauter
mo dm|qu mf:jumping-jacks
fe mf|qu mo:skater
qu pe|ab tr da:burpees
qu fe|mo ab:traineau
mo|ti:mobilite-cheville
fe mf|ad:hanches-90-90 hanches-90-90-dynamique
da dm|th:cercles-bras
co|dm da:rotations-epaules
ob|ab fe:cercles-bassin
gd tm|pe:extension-thoracique-mur
fe mf|:etirement-fessier
pe|ob tm:ouverture-thoracique
ad fe|ob is:grand-etirement
ab|:respiration
ph pe|da:ecarte-convergent
ph|pe da:ecarte-convergent-haut
pe|ph da:ecarte-convergent-bas
pe|da tr ph:dev-decline-barre
da dm|tr th qu:viking-press
gd|tm bi dr:tirage-haut-convergent tirage-bas-convergent
gd bi|tm dr:tirage-supination-convergent tractions-supination
gd|bi tm dr:tirage-vertical-large-convergent tractions-neutre
tm dr|gd bi:seal-row t-bar-appui
gd tm|bi dr ab:rowing-sangles
th|tm:shrug-assis
bi|av:curl-pupitre curl-pupitre-alterne
tr|av:triceps-nuque-machine
av|:flexion-poignets
cu|:cou-flexion
cu th|:cou-extension
qu fe|ad lo:v-squat-inverse squat-levier squat-safety
qu|fe ad:presse-verticale presse-inclinee-unilaterale
qu fe|is mf:fente-machine
qu|ab:sissy-squat
qu fe|mo is:power-runner
qu|:leg-extension-debout
is|mo:leg-curl-genoux
is|fe mo:nordic-curl
is|fe lo mo:glute-ham-raise
ab|ob qu:ghd-sit-up
fe is|lo:reverse-hyper
ti|:tibial-machine
mo|:mollets-donkey
mf|fe:abduction-debout-machine
ad|:adduction-debout-machine
qu|ab:flexion-hanche-machine
fe|is:extension-hanche-machine kickback-genoux-machine
fe|is qu:hip-thrust-debout
ob|ab:crunch-oblique-machine
ab|ob:crunch-total-machine crunch-decline releve-jambes-suspendu releve-genoux-chaise
ab|ob gd lo:roue-abdominale
fe qu is|lo th da mo:epaule-debout epaule-squat epaule-suspendu epaule-jete
fe qu is|lo th dm mo:arrache-debout arrache arrache-suspendu
fe qu is|lo th mo:tirage-epaule tirage-arrache
da dm|tr qu fe:developpe-pousse jete-fendu
qu fe|da dm th ab:squat-bras-tendus
gd|ab tr is:skierg
da av|ab gd:corde-ondulatoire
ab gd|fe da:slam-ball
qu fe|da tr:wall-ball
`;
const TABLE = {};
for (const l of MUSCLES.trim().split("\n")) {
  const [m, ids] = l.split(":"), [p, s] = m.split("|").map((x) => x.split(" ").filter(Boolean).map((k) => K[k]));
  for (const id of ids.split(" ")) TABLE[id] = [p, s];
}
/** Muscles d'un mouvement : [principaux, secondaires]. */
export const musclesDe = (id) => TABLE[id] || [[], []];
export const IDS_MOUVEMENTS = Object.keys(TABLE);

/** Minuscules, sans accent ni ponctuation. */
export const nettoyer = (s) => String(s ?? "").toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/* « mouvement : noms de l'application, separes par | » */
const NOMS = `
presse-pec-machine: Développé poitrine machine | Chest press machine | Chest press | Développé machine
presse-incline-machine: Développé incliné machine
pec-deck: Pec deck / écarté machine | Pec deck | Butterfly | Écarté machine
tirage-vertical: Tirage vertical poitrine | Tirage vertical poulie | Tirage vertical | Tirage vertical à la poulie (tirage poitrine) | Tirage poulie | Tirage | Tirage poitrine
rowing-poulie: Tirage horizontal assis | Rowing poulie basse | Tirage horizontal
rowing-machine: Tirage horizontal assis (machine) | Rowing machine
rowing-convergent: Rowing machine convergente | Tirage horizontal convergent
tirage-vertical-neutre: Tirage vertical prise neutre
pullover-machine: Pullover machine
dev-epaules-machine: Développé épaules machine
elevations-laterales-machine: Élévations latérales machine
oiseau-machine: Oiseau machine | Butterfly inversé machine
curl-machine: Curl biceps machine
triceps-machine: Extension triceps machine
tirage-vertical-unilateral-neutre: Tirage vertical unilatéral prise neutre
tirage-vertical-convergent: Tirage haut (Technogym) | Tirage vertical convergent
tirage-vertical-supination: Tirage vertical supination
tirage-vertical-unilateral: Tirage vertical unilatéral
presse-cuisses: Presse à cuisses | Presse à cuisses (machine prise) | Presse
hack-squat: Hack squat machine
leg-extension: Leg extension
leg-curl-assis: Leg curl assis | Leg curl
leg-curl-allonge: Leg curl allongé
hip-thrust-machine: Hip thrust machine
abducteurs-machine: Abducteurs machine
adducteurs-machine: Adducteurs machine
mollets-presse: Mollets à la presse
mollets-debout: Mollets debout machine
leg-extension-unilateral: Leg extension unilatéral
mollets-assis: Mollets assis
pendulum-squat: Pendulum
v-squat: V Squat
presse-inclinee: Presse à cuisses inclinée
belt-squat: Belt squat
dev-couche-halteres: Développé couché haltères | Développé haltères (banc plat) | Développé haltères (banc occupé) | Développé haltères | Développé
dev-incline-halteres: Développé incliné haltères
dev-couche: Développé couché barre | Développé couché (compétition) | Développé couché | Bench press
dev-incline-barre: Développé incliné barre
dev-epaules-halteres: Développé militaire haltères
dev-epaules-barre: Développé militaire barre
elevations-laterales: Élévations latérales haltères | Élévations latérales
oiseau-halteres: Oiseau haltères | Oiseau
rowing-haltere: Rowing haltère un bras | Rowing haltère (un bras, appui banc) | Rowing haltère (banc occupé) | Rowing haltère
rowing-barre: Rowing barre | Rowing barre pronation | Rowing barre (point faible dos)
souleve-roumain: Soulevé de terre roumain | RDL
souleve-roumain-halteres: Soulevé de terre jambes tendues (roumain)
souleve-trap-bar: Soulevé de terre trap bar
squat-goblet: Squat goblet | Squat gobelet
squat-goblet-banc: Squat gobelet (banc pour version facilitée)
squat-barre: Squat barre | Squat barre haute | Squat
fente-marchee: Fentes marchées haltères
fente-arriere-halteres: Fentes arrière haltères
squat-bulgare: Bulgarian split squat
hip-thrust-barre: Hip thrust barre | Hip thrust
curl-halteres: Curl biceps haltères | Curl biceps
curl-marteau: Curl marteau haltères
triceps-nuque: Extension triceps au-dessus de la tête
barre-front: Skull crushers barre | Barre au front
fente-statique: Fentes unilatérales | Fente statique (split squat) | Fente statique
dev-epaules-debout: Développé épaules debout
rowing-barre-supination: Rowing barre supination
presse-pec-poulie: Chest press à la poulie
ecarte-poulie: Écarté poulie vis-à-vis | Poulie vis-à-vis (position milieu) | Poulie vis-à-vis
face-pull: Face pull
elevation-laterale-poulie: Élévation latérale poulie
curl-poulie: Curl poulie basse
curl-corde: Curl poulie corde | Curl marteau corde
triceps-corde: Extension triceps corde
triceps-barre: Extension triceps barre
pullover-poulie: Pull-over à la poulie haute
woodchop: Woodchop à la poulie
pallof: Pallof press
kickback-fessier-poulie: Kickback fessier à la poulie
abduction-poulie: Abduction hanche à la poulie
ecarte-poulie-haute: Poulie vis-à-vis (position haute) | Crossover poulie haute
ecarte-poulie-basse: Poulie vis-à-vis (position basse) | Crossover poulie basse
rowing-poulie-unilateral: Tirage horizontal unilatéral (poulie)
tirage-menton: Tirage menton (poulie basse) | Tirage menton
tirage-dos-au-sol: Tirage dos au sol
burpees: Burpees
pompes: Pompes
pompes-inclinees: Pompes inclinées
pompes-genoux: Pompes genoux
pompes-mur: Pompes (contre un mur ou un plan de travail)
squat: Squats au poids du corps | Squat au poids du corps | Squat poids du corps
squat-tempo-pdc: Squats tempo
fente-alternee: Fentes alternées
fente-arriere: Fentes arrière | Fentes arrière (poids du corps) | Fente arrière dynamique | Fente
step-up: Step-up
squat-saute: Squat jump
jumping-jacks: Jumping jacks
montees-genoux-sol: Mountain climbers
skater: Skater jumps
box-jump: Box jumps
dips-banc: Dips sur banc
tractions: Tractions
tractions-assistees: Tractions assistées
planche: Gainage planche | Planche | Gainage (planche ventrale) | Gainage
gainage-lateral: Gainage latéral
dead-bug: Dead bug
bird-dog: Bird dog | Bird dog contrôlé
pont-fessier: Glute bridge | Pont fessier activation | Pont fessier au sol
hip-thrust-pdc: Hip thrust au poids du corps
crunch: Crunchs
crunch-inverse: Reverse crunch
russian-twist: Russian twists
superman: Superman
chaise-mur: Chaise contre le mur
dips-assistes: Dips assistées
dips: Dips
pompes-large: Pompes prise large
pompes-serrees: Pompes prise serrée
traineau: Traineau
mollets-sol: Montée sur pointe | Élévations sur pointes de pieds
marche-inclinee: Marche inclinée (tapis) | Marche inclinée
course-tapis: Course sur tapis
velo: Vélo droit / assis | Vélo
velo-rpm: Vélo RPM / spinning
elliptique: Elliptique
rameur: Rameur (Skillrow) | Rameur — distance | Rameur
escalier: Escalier (Climb)
skillmill: Skillmill (tapis non motorisé)
air-bike: Assault bike / Air bike
corde-a-sauter: Corde à sauter
mobilite-cheville: Mobilité cheville contre mur | Mobilité cheville dynamique
hanches-90-90: 90/90 hanches
rotation-quadrupedie: Rotation thoracique quadrupédie
chat-vache: Cat-cow | Cat-cow dynamique | Chat / vache au sol
clamshell: Clamshell
monster-walk: Monster walk | Monster walk élastique
gainage-lateral-court: Planche latérale courte
respiration: Respiration diaphragmatique
marche: Marche dynamique | Marche active
montees-genoux-lentes: Montées de genoux contrôlées
talons-fesses: Talons-fesses contrôlés | Talons-fesses
cercles-bras: Cercles de bras
rotation-thoracique: Rotation thoracique debout
grand-etirement: World's Greatest Stretch dynamique
hanches-90-90-dynamique: 90/90 dynamique
pallof-elastique: Pallof press léger
rotations-epaules: Rotations des épaules, bras tendus
cercles-bassin: Cercles de bassin
fente-statique-pdc: Fentes marchées sur place
montees-genoux: Montées de genoux
step-up-marche: Step-ups sur une marche
planche-dynamique: Planche dynamique (coudes puis mains)
rowing-table: Rowing sous une table
dips-chaise: Dips sur chaise
elevations-laterales-bouteilles: Élévations latérales (bouteilles pleines)
planche-touches: Gainage bras tendus (touches d'épaule)
extension-thoracique-mur: Extension thoracique au mur
etirement-fessier: Étirement fessier allongé
ouverture-thoracique: Ouverture thoracique au sol
squat-barre-basse: Squat barre (compétition)
squat-pause: Squat pause
squat-tempo: Squat tempo
squat-box: Box squat
squat-avant: Front squat | Front squat barre
dev-couche-pause: Développé couché pause
dev-couche-spoto: Spoto press
dev-couche-serre: Développé couché prise serrée
dev-couche-planche: Développé couché planche (board press)
souleve-de-terre: Soulevé de terre (compétition) | Soulevé de terre classique | Soulevé de terre
souleve-sumo: Soulevé de terre sumo
souleve-deficit: Deficit deadlift
rack-pull: Rack pull
souleve-blocs: Block pull
souleve-pause: Soulevé de terre pause sous genou
good-morning: Good morning | Good morning barre
dips-leste: Dips lestés (point faible triceps)
presse-pec-convergente: Développé couché convergent | Chest press convergent
presse-incline-convergente: Développé incliné convergent
presse-decline-convergente: Développé décliné convergent
dev-epaules-convergent: Développé épaules convergent
rowing-convergent-unilateral: Rowing unilatéral appui poitrine
tirage-bucheron: Tirage bûcheron machine
pullover-charge: Pull-over plate-loaded
shrug-machine: Shrug machine
curl-machine-charge: Curl biceps plate-loaded
triceps-machine-charge: Extension triceps plate-loaded
souleve-machine: Soulevé de terre machine
presse-pec-debout: Chest press debout
rowing-t-bar: T bar
presse-pec-couche-machine: Chest press allongé
dev-couche-smith: Développé couché à la Smith
dev-incline-smith: Développé incliné à la Smith
dev-epaules-smith: Développé militaire à la Smith
squat-smith: Squat à la Smith
squat-bulgare-smith: Squat bulgare à la Smith
fente-smith: Fentes à la Smith
hip-thrust-smith: Hip thrust à la Smith
rowing-smith: Rowing à la Smith
souleve-roumain-smith: Soulevé de terre roumain à la Smith
mollets-smith: Mollets debout à la Smith
shrug-smith: Shrug à la Smith
crunch-machine: Crunch machine
rotation-machine: Rotation du buste machine
extension-lombaires-machine: Extension lombaires machine
extension-lombaires: Extension lombaires
leg-curl-debout: Leg curl debout
kickback-fessier-machine: Kickback fessier machine
presse-pec-unilaterale: Chest press unilatéral
tirage-vertical-large: Tirage vertical prise large
tirage-vertical-serre: Tirage vertical prise serrée
dips-machine: Dips machine
tirage-nuque: Tirage nuque poulie haute
kickback-poulie: Kickback triceps poulie
curl-poulie-unilateral: Curl unilatéral poulie
triceps-unilateral: Extension triceps unilatérale poulie
crunch-poulie: Crunch à la poulie haute
rowing-poulie-large: Rowing poulie basse prise large
dev-decline-halteres: Développé décliné haltères
dev-arnold: Développé Arnold
rowing-yates: Rowing Yates
curl-incline: Curl incliné haltères
curl-concentration: Curl concentration
curl-ez: Curl barre EZ
elevations-frontales: Élévations frontales haltères
shrug-halteres: Shrugs haltères
shrug-barre: Shrugs barre
pullover-haltere: Pull-over haltère
fente-laterale: Fentes latérales haltères
step-up-halteres: Step-up haltères
landmine-press: Landmine press
rowing-landmine: Landmine row
kettlebell-swing: Kettlebell swing
curl-rotation: Curl biceps rotation
tirage-menton-elastique: Tirage menton élastique
curl-elastique: Curl biceps élastique
curl-elastique-unilateral: Curl biceps unilatéral élastique
dev-epaules-elastique: Développé épaules élastique
souleve-roumain-elastique: RDL élastique
souleve-roumain-unilateral: RDL unilatéral élastique
face-pull-elastique: Facepull élastique
rowing-elastique-pronation: Rowing pronation élastique
rowing-elastique-supination: Rowing supination élastique
rowing-elastique-unilateral: Rowing unilatéral élastique
triceps-elastique-unilateral: Triceps unilatéral élastique
marche-fermier: Marche du fermier
course: De 0 à 5 km | De 5 à 10 km | Course à pied | Footing
ecarte-convergent: Écarté convergent
ecarte-convergent-haut: Écarté convergent haut de poitrine
ecarte-convergent-bas: Écarté convergent bas de poitrine
dev-decline-barre: Développé décliné barre
viking-press: Viking press
tirage-haut-convergent: Tirage haut convergent (high row)
tirage-bas-convergent: Tirage bas convergent (low row)
tirage-supination-convergent: Tirage supination convergent
tirage-vertical-large-convergent: Tirage vertical large convergent
seal-row: Seal row barre | Seal row
t-bar-appui: T-bar avec appui poitrine
rowing-sangles: Rowing aux sangles (TRX) | Rowing aux sangles | Rowing TRX
tractions-supination: Tractions supination | Chin-up
tractions-neutre: Tractions prise neutre
shrug-assis: Shrug assis machine
curl-pupitre: Curl au pupitre barre EZ | Curl au pupitre
curl-pupitre-alterne: Curl au pupitre alterné machine
triceps-nuque-machine: Extension triceps nuque machine
flexion-poignets: Flexion des poignets barre
cou-flexion: Flexion du cou machine
cou-extension: Extension du cou machine
v-squat-inverse: V Squat inversé
squat-levier: Squat machine à levier
squat-safety: Squat safety bar
presse-verticale: Presse à cuisses verticale
presse-inclinee-unilaterale: Presse à cuisses une jambe
fente-machine: Fentes machine
sissy-squat: Sissy squat
power-runner: Power runner
leg-extension-debout: Leg extension debout
leg-curl-genoux: Leg curl à genoux
nordic-curl: Nordic curl assisté
glute-ham-raise: Glute ham raise
ghd-sit-up: Sit-up au GHD
reverse-hyper: Reverse hyper
tibial-machine: Tibia raise machine
mollets-donkey: Mollets donkey machine
abduction-debout-machine: Abduction debout machine
adduction-debout-machine: Adduction debout machine
flexion-hanche-machine: Flexion de hanche machine
extension-hanche-machine: Extension de hanche machine
kickback-genoux-machine: Kickback fessier à genoux machine
hip-thrust-debout: Hip thrust debout machine
crunch-oblique-machine: Crunch oblique machine
crunch-total-machine: Crunch complet machine
crunch-decline: Crunch banc décliné
releve-jambes-suspendu: Relevé de jambes suspendu
releve-genoux-chaise: Relevé de genoux à la chaise romaine
roue-abdominale: Roue abdominale
extension-lombaires: Extension lombaires au banc 45°
dips: Dips barres parallèles
epaule-debout: Épaulé debout (power clean)
epaule-squat: Épaulé (squat clean)
epaule-suspendu: Épaulé suspendu (hang clean)
epaule-jete: Épaulé-jeté (clean & jerk)
arrache-debout: Arraché debout (power snatch)
arrache: Arraché (snatch)
arrache-suspendu: Arraché suspendu (hang snatch)
tirage-epaule: Tirage d'épaulé (clean pull)
tirage-arrache: Tirage d'arraché (snatch pull)
developpe-pousse: Développé poussé (push press)
jete-fendu: Jeté fendu (split jerk)
squat-bras-tendus: Squat bras tendus (overhead squat)
skierg: SkiErg
corde-ondulatoire: Battle rope
slam-ball: Slam ball
wall-ball: Wall ball
`;
const EXACT = new Map();
for (const l of NOMS.trim().split("\n")) { const i = l.indexOf(": "); for (const n of l.slice(i + 2).split("|")) EXACT.set(nettoyer(n), l.slice(0, i)); }

/* ───────── Exercice tape a la main ─────────
 * Chaque regle : [mots exiges, mots interdits, mouvement]. La premiere qui
 * convient l'emporte ; les plus precises viennent donc d'abord. Un mot de
 * materiel ou de variante que la regle ne prevoit pas rend null. */
const R = [
  // Epaules
  ["arnold", "", "dev-arnold"], ["landmine (press|developpe)|(press|developpe) .*landmine", "", "landmine-press"],
  ["(developpe|press|presse) .*(epaules?|militaire)|(shoulder|overhead|military) press|developpe nuque", "nuque|un bras|unilateral|kettlebell", { smith: "dev-epaules-smith", elastique: "dev-epaules-elastique", convergent: "dev-epaules-convergent", machine: "dev-epaules-machine", debout_haltere: "dev-epaules-halteres-debout", debout: "dev-epaules-debout", haltere: "dev-epaules-halteres", barre: "dev-epaules-barre", "": "dev-epaules-halteres", poulie: null }],
  ["(elevation|elevations|lateral) .*(laterale|laterales|raise|raises)", "penche|buste", { bouteille: "elevations-laterales-bouteilles", machine: "elevations-laterales-machine", poulie: "elevation-laterale-poulie", haltere: "elevations-laterales", "": "elevations-laterales", barre: null, elastique: null }],
  ["elevations? frontales?|front raises?", "", { haltere: "elevations-frontales", "": "elevations-frontales" }],
  ["oiseau|reverse fly|rear delt|butterfly inverse|reverse pec deck", "", { machine: "oiseau-machine", haltere: "oiseau-halteres", "": "oiseau-halteres" }],
  ["face ?pulls?", "", { elastique: "face-pull-elastique", poulie: "face-pull", corde: "face-pull", "": "face-pull" }],
  ["tirage menton|rowing menton|upright row", "", { elastique: "tirage-menton-elastique", poulie: "tirage-menton", "": "tirage-menton" }],
  ["shrugs?|haussements? d epaules?", "", { smith: "shrug-smith", machine: "shrug-machine", barre: "shrug-barre", haltere: "shrug-halteres", "": "shrug-halteres" }],
  // Pectoraux
  ["spoto", "", "dev-couche-spoto"], ["board press", "", "dev-couche-planche"],
  ["crossover|ecartes? .*poulies?|poulies? vis a vis|cable fly", "couche|unilateral", { haute: "ecarte-poulie-haute", basse: "ecarte-poulie-basse", poulie: "ecarte-poulie", "": "ecarte-poulie" }],
  ["pec ?deck|butterfly|ecartes? .*machine", "inverse|reverse", "pec-deck"],
  ["developpe decline|decline (bench )?press", "", { convergent: "presse-decline-convergente", haltere: "dev-decline-halteres" }],
  ["(developpe|chest press) incline|incline (bench |chest )?press", "poulie|un bras|unilateral|serree?", { smith: "dev-incline-smith", convergent: "presse-incline-convergente", machine: "presse-incline-machine", haltere: "dev-incline-halteres", barre: "dev-incline-barre", "": "dev-incline-barre" }],
  ["(developpe couche|bench press|bench).*(serree?|close grip)|close grip bench", "haltere", "dev-couche-serre"],
  ["(developpe couche|bench press).*pause", "haltere|smith", "dev-couche-pause"],
  ["chest press.*(unilateral|un bras)|developpe .*machine .*(unilateral|un bras)", "", "presse-pec-unilaterale"],
  ["chest press.*debout", "", "presse-pec-debout"], ["chest press.*(allonge|couche)", "", "presse-pec-couche-machine"],
  ["developpe (couche|poitrine|pectoraux)|bench press|chest press|dumbbell press", "un bras|unilateral|sol|elastique|kettlebell|incline|decline", { smith: "dev-couche-smith", convergent: "presse-pec-convergente", machine: "presse-pec-machine", poulie: "presse-pec-poulie", haltere: "dev-couche-halteres", barre: "dev-couche", "": "dev-couche" }],
  ["pull ?over", "", { poulie: "pullover-poulie", convergent: "pullover-charge", machine: "pullover-machine", haltere: "pullover-haltere" }],
  ["pompes?.*genoux?|knee push ?ups?", "", "pompes-genoux"], ["pompes?.*(mur|plan de travail)", "", "pompes-mur"], ["pompes?.*(serrees?|diamant)|diamond push ?ups?", "", "pompes-serrees"], ["pompes?.*larges?", "", "pompes-large"], ["pompes?.*inclinees?", "", "pompes-inclinees"],
  ["pompes?|push ?ups?", "declinees?|pieds|sautees?|claquees?|claque|un bras|pike|epaules?|anneaux|trx|mains|hindu|archer|poirier|sureleve[a-z]*|elastique|lestees?", "pompes"],
  // Triceps
  ["dips?.*(leste|lestes|lestee|lestees|poids)", "", "dips-leste"], ["dips?.*(assistee?s?|elastique)", "elastique", "dips-assistes"], ["dips?.*chaise", "", "dips-chaise"], ["dips?.*banc", "", "dips-banc"], ["dips?.*machine", "", "dips-machine"], ["dips?", "anneaux|trx|coreen[a-z]*", "dips"],
  ["barre (au )?front|skull ?crushers?", "haltere|poulie", "barre-front"],
  ["kick ?backs?.*triceps?|triceps? kick ?backs?", "", { poulie: "kickback-poulie", haltere: "kickback-halteres", "": "kickback-halteres" }],
  ["triceps?.*(nuque|au dessus|overhead)|overhead triceps?", "poulie|corde|elastique|barre|un bras|unilateral", "triceps-nuque"],
  ["triceps?.*(unilateral[a-z]*|un bras)", "", { elastique: "triceps-elastique-unilateral", poulie: "triceps-unilateral" }],
  ["(extensions? .*)?triceps?( .*)?", "nuque|dessus|banc|couche|haltere", { convergent: "triceps-machine-charge", machine: "triceps-machine", corde: "triceps-corde", barre: "triceps-barre", poulie: "triceps-barre" }],
  // Biceps
  ["curl .*(concentration|concentre)|curl concentre", "", "curl-concentration"], ["curl .*incline", "poulie", "curl-incline"], ["(curl|biceps).* ez\\b", "", "curl-ez"], ["(curl marteau|hammer curl)", "elastique", { corde: "curl-corde", poulie: "curl-corde", haltere: "curl-marteau", "": "curl-marteau" }], ["curl .*(rotation|supination)", "elastique|poulie|barre", "curl-rotation"], ["curl .*(pupitre|preacher|larry scott)", "haltere|barre|poulie", "curl-machine"],
  ["curl .*(unilateral|un bras)", "haltere", { poulie: "curl-poulie-unilateral", elastique: "curl-elastique-unilateral" }],
  ["curls? biceps?|biceps? curls?|^curls?( (halteres?|barre|poulie( basse)?|elastique|machine|corde))?$|flexions? biceps", "pupitre|spider|araignee|inverse|zottman|allonge|poignets?", { corde: "curl-corde", poulie: "curl-poulie", elastique: "curl-elastique", convergent: "curl-machine-charge", machine: "curl-machine", barre: "curl-barre", haltere: "curl-halteres", "": "curl-halteres" }],
  // Dos
  ["bucheron", "poulie|haltere", "tirage-bucheron"], ["tirage nuque", "", "tirage-nuque"],
  ["(tirage vertical|tirage poitrine|lat pull ?down|pull ?down)", "nuque|elastique|triceps", { unilateral_neutre: "tirage-vertical-unilateral-neutre", unilateral: "tirage-vertical-unilateral", convergent: "tirage-vertical-convergent", supination: "tirage-vertical-supination", neutre: "tirage-vertical-neutre", serree: "tirage-vertical-serre", large: "tirage-vertical-large", poulie: "tirage-vertical", machine: "tirage-vertical", "": "tirage-vertical" }],
  ["tractions?.*(assistee?s?|machine)", "elastique", "tractions-assistees"], ["tractions?|pull ?ups?", "supination|neutre|australiennes?|anneaux|trx|chin|elastique|horizontales?|inversees?|un bras|negatives?|excentriques?|serrees?", "tractions"],
  ["(rowing|row).*(landmine)|landmine row", "", "rowing-landmine"], ["t ?bar( row)?|rowing t ?bar", "", "rowing-t-bar"], ["(rowing )?yates", "", "rowing-yates"], ["rowing inverse|rowing .*table", "", "rowing-table"], ["(rowing|seal row|row).*(appui poitrine|chest supported)", "machine|unilateral|barre", "rowing-appui"],
  ["(rowing|tirage horizontal|seated row|cable row)", "menton|inverse|debout|penche.*poulie|kettlebell|sol", { elastique_unilateral: "rowing-elastique-unilateral", elastique_supination: "rowing-elastique-supination", elastique: "rowing-elastique-pronation", smith: "rowing-smith", convergent_unilateral: "rowing-convergent-unilateral", convergent: "rowing-convergent", machine: "rowing-machine", poulie_unilateral: "rowing-poulie-unilateral", poulie_large: "rowing-poulie-large", poulie: "rowing-poulie", barre_supination: "rowing-barre-supination", barre: "rowing-barre", haltere: "rowing-haltere" }],
  // Charniere de hanche
  ["(kettlebell|kb) swings?|swings? (kettlebell|kb)", "un bras", "kettlebell-swing"], ["good ?mornings?", "assis", "good-morning"], ["rack pulls?", "", "rack-pull"], ["block pulls?", "", "souleve-blocs"], ["deficit", "roumain|fente|squat", "souleve-deficit"], ["charniere.*(baton|hanche)|hip hinge", "", "charniere-baton"],
  ["(souleve de terre|deadlift).*(sumo)|sumo deadlift", "roumain|kettlebell|haltere", "souleve-sumo"], ["trap ?bar|hex ?bar", "squat|marche", "souleve-trap-bar"],
  ["roumain|rdl|romanian|jambes tendues", "kettlebell|trap|machine|abdos?|releves?|gainage", { unilateral_elastique: "souleve-roumain-unilateral", unilateral: null, smith: "souleve-roumain-smith", elastique: "souleve-roumain-elastique", haltere: "souleve-roumain-halteres", barre: "souleve-roumain", "": "souleve-roumain" }],
  ["souleve de terre.*pause", "", "souleve-pause"], ["souleve de terre|deadlift", "haltere|kettlebell|unilateral|un pied|elastique|smith", { machine: "souleve-machine", barre: "souleve-de-terre", "": "souleve-de-terre" }],
  ["(extensions? )?lombaires?( .*)?|banc a lombaires|hyperextensions?|back extensions?", "etirement|sol", { machine: "extension-lombaires-machine", "": "extension-lombaires" }],
  // Fentes
  ["bulgares?|bulgarian", "", { smith: "squat-bulgare-smith", haltere: "squat-bulgare", "": "squat-bulgare" }],
  ["fentes? .*laterales?|side lunges?", "poulie|elastique", "fente-laterale"], ["fentes? .*marchees?|walking lunges?", "barre", { "poids du corps": "fente-marchee-pdc", haltere: "fente-marchee", "": "fente-marchee-pdc" }], ["fentes? .*arrieres?|reverse lunges?", "barre|smith|poulie", { haltere: "fente-arriere-halteres", "": "fente-arriere" }], ["fentes? .*(alternees?|avant)|forward lunges?", "haltere|barre|smith", "fente-alternee"],
  ["fentes?.*(statiques?|sur place)|split squats?", "barre", { smith: "fente-smith", haltere: "fente-statique", "": "fente-statique-pdc" }], ["^fentes?( halteres?| (a la )?smith| au poids du corps)?$|^lunges?$", "", { smith: "fente-smith", haltere: "fente-arriere-halteres", "": "fente-arriere" }],
  ["step ?ups?|montees? sur (banc|marche|box|caisse)", "barre", { marche: "step-up-marche", haltere: "step-up-halteres", "": "step-up" }],
  // Jambes
  ["box jumps?|sauts? sur (box|caisse|banc)", "", "box-jump"], ["squats? (jumps?|sautes?)|jump squats?", "haltere|barre", "squat-saute"], ["box squats?", "", "squat-box"], ["hack", "barre", "hack-squat"], ["pendulum", "", "pendulum-squat"], ["\\bv squat", "", "v-squat"], ["belt squat", "", "belt-squat"], ["(front squat|squat avant)", "haltere|smith|kettlebell", "squat-avant"], ["goblet|gobelet", "fentes?", { banc: "squat-goblet-banc", "": "squat-goblet", haltere: "squat-goblet", kettlebell: null }],
  ["chaise (contre |au )?(le )?mur|wall sit|^la chaise$", "", "chaise-mur"], ["squats?.*pause", "haltere|smith", "squat-pause"],
  ["squats?", "bulgare|sumo|pistol|une jambe|unilateral|sissy|cosaque|cossack|overhead|zercher|machine|haltere|kettlebell|elastique|trap|jump|saute|presse|thruster|landmine|poulie|trx|jefferson", { smith: "squat-smith", "poids du corps": "squat", barre: "squat-barre", "": "squat-barre" }],
  ["mollets?.*presse", "", "mollets-presse"], ["mollets?.*assis", "haltere", "mollets-assis"], ["mollets?.*smith", "", "mollets-smith"], ["mollets?.*(debout|machine)", "haltere|barre|unilateral", "mollets-debout"], ["(montees?|elevations?|extensions?) sur (la )?pointes?( des? pieds?)?|calf raises?|^mollets?( au poids du corps)?$", "haltere|barre|une jambe|unilateral", "mollets-sol"],
  ["(presse a cuisses|leg press|presse).*(inclinee|45)", "unilateral|une jambe|epaules?|poitrine|pectora", "presse-inclinee"], ["presse a cuisses|leg press|presse (horizontale|jambes)", "unilateral|une jambe", "presse-cuisses"],
  ["leg extensions?", "", { unilateral: "leg-extension-unilateral", machine: "leg-extension", "": "leg-extension" }], ["leg curls?.*debout", "", "leg-curl-debout"], ["leg curls?.*(allonge|couche)|lying leg curl", "", "leg-curl-allonge"], ["leg curls?|seated leg curl", "unilateral|nordique|nordic|ballon|swiss|haltere|elastique", "leg-curl-assis"],
  ["abducteurs?|abductions?", "", { machine: "abducteurs-machine", poulie: "abduction-poulie", "": "abducteurs-machine", elastique: null }], ["adducteurs?|adductions?", "poulie|elastique|etirement|copenhague|copenhagen", "adducteurs-machine"],
  ["hip thrusts?", "unilateral|une jambe|elastique|haltere", { smith: "hip-thrust-smith", machine: "hip-thrust-machine", "poids du corps": "hip-thrust-pdc", barre: "hip-thrust-barre", "": "hip-thrust-barre" }], ["glute bridges?|ponts? fessiers?|pont de hanches?", "unilateral|une jambe|barre|haltere|elastique", "pont-fessier"],
  ["(kick ?backs?.*(fessier|jambe|glute)|glute kick ?backs?)", "elastique|sol", { poulie: "kickback-fessier-poulie", machine: "kickback-fessier-machine" }], ["clamshells?|coquillages?", "", "clamshell"], ["monster walks?|marche (du )?monstre", "", "monster-walk"],
  // Tronc
  ["mountain climbers?|grimpeurs?", "", "montees-genoux-sol"], ["(gainage|planche|side plank).*(lateral[a-z]*|cote)|side plank", "court|genoux?|copenhague", "gainage-lateral"], ["planche.*(touches?|epaule)|shoulder taps?", "", "planche-touches"], ["planche dynamique|plank up ?downs?", "", "planche-dynamique"], ["^(gainage|planche|plank|front plank)( (ventrale?|sur les coudes|coudes|statique|frontale?|abdos?))*$", "", "planche"],
  ["dead ?bugs?", "", "dead-bug"], ["bird ?dogs?", "", "bird-dog"], ["(reverse crunch|crunch(es|s)? inverses?)", "", "crunch-inverse"], ["crunch", "oblique|velo|bicycle|croise|swiss|ballon|decline|vertical", { poulie: "crunch-poulie", machine: "crunch-machine", "": "crunch" }], ["russian twists?", "", "russian-twist"], ["superman", "", "superman"], ["wood ?chops?", "haltere|elastique", "woodchop"], ["pallof", "", { elastique: "pallof-elastique", poulie: "pallof", "": "pallof" }],
  // Cardio
  ["burpees?", "", "burpees"], ["jumping jacks?", "", "jumping-jacks"], ["skaters?( jumps?)?|patineurs?", "", "skater"], ["traineau|sled push|prowler", "tire|tirer|pull|corde", "traineau"], ["corde a sauter|jump rope", "", "corde-a-sauter"], ["rameur|skillrow|rower", "", "rameur"], ["skillmill", "", "skillmill"], ["elliptique", "", "elliptique"], ["(assault|air) ?bike", "", "air-bike"], ["spinning|rpm|biking", "", "velo-rpm"], ["velo|cyclisme", "elliptique|crunch|abdos?", "velo"], ["escaliers?|stair ?(master|climber)|climb", "", "escalier"],
  ["marche du fermier|farmer s? ?(walk|carry)", "", "marche-fermier"], ["marche.*inclinee?", "", "marche-inclinee"], ["(course|courir|footing|jogging).*tapis|tapis de course", "marche", "course-tapis"], ["course|footing|jogging|courir|running", "tapis|chaise|velo", "course"], ["^marche( (rapide|active|dynamique|nordique|exterieure?|a pied))*$", "nordique", "marche"], ["montees? de genoux|high knees", "", "montees-genoux"], ["talons? fesses?", "", "talons-fesses"],
  // Mobilite
  ["cat cow|chat.*(vache|chameau)", "", "chat-vache"], ["90 90", "", "hanches-90-90"], ["respiration (diaphragmatique|ventrale|abdominale)", "", "respiration"], ["world s greatest stretch|plus grand etirement", "", "grand-etirement"], ["mobilite.*chevilles?", "", "mobilite-cheville"], ["cercles? (de |des |avec les )?bras", "", "cercles-bras"], ["cercles? (de |du )?bassin", "", "cercles-bassin"]
].map((r) => r.map((x, i) => (i < 2 ? x.replace(/\bunilateral\b(?!\[|-)/g, "unilateral[a-z]*") : x))).map(([oui, non, id]) => [new RegExp("(^|\\b)(" + oui + ")(\\b|$)"), non ? new RegExp("\\b(" + non + ")\\b") : null, id]);

/* Materiel et variantes reconnus dans un nom tape. */
const INDICES = [
  ["smith", /\b(smith|barre guidee|cadre guide)\b/], ["convergent", /\b(convergent[a-z]*|plate loaded|hammer strength)\b/], ["elastique", /\b(elastiques?|bandes?)\b/], ["corde", /\bcorde\b/],
  ["poulie", /\b(poulies?|cables?)\b/], ["machine", /\bmachine\b/], ["haltere", /\b(halteres?|dumbbells?)\b/], ["kettlebell", /\b(kettlebells?|kb)\b/], ["bouteille", /\bbouteilles?\b/], ["marche", /\bmarche\b/], ["barre", /\b(barre|barbell)\b/],
  ["poids du corps", /\b(poids du corps|pdc|sans materiel)\b/], ["banc", /\b(banc|box|chaise)\b/],
  ["unilateral", /\b(unilateral[a-z]*|un bras|une jambe)\b/], ["supination", /\bsupination\b/], ["neutre", /\bneutre\b/], ["serree", /\bserree?s?\b/], ["large", /\blarges?\b/], ["haute", /\bhaute?s?\b/], ["basse", /\bbasse?s?\b/], ["debout", /\bdebout\b/]
];
const MATERIEL = ["smith", "convergent", "elastique", "corde", "poulie", "machine", "haltere", "kettlebell", "barre"];

/* Un etirement ou un massage porte souvent le nom du muscle : jamais un exercice de force. */
const AUTRE = /\b(etirements?|stretch(ing)?|assouplissements?|massages?|foam roller|rouleau|mobilisation)\b/;

function parMotsCles(n) {
  if (AUTRE.test(n) && !/greatest stretch|plus grand etirement/.test(n)) return null;
  const vus = new Set(INDICES.filter(([, r]) => r.test(n)).map(([k]) => k));
  for (const [oui, non, id] of R) {
    if (!oui.test(n)) continue;
    if (non && non.test(n)) continue;
    if (typeof id === "string") return id;
    for (const k in id) if (k && k.split("_").every((x) => vus.has(x))) return id[k];
    // Materiel nomme mais non prevu : on prefere ne rien montrer.
    return MATERIEL.some((x) => vus.has(x)) ? null : id[""] ?? null;
  }
  return null;
}

/** @returns {null | {id: string, principaux: string[], secondaires: string[]}} */
export function mouvementPour(nom) {
  const n = nettoyer(nom);
  if (!n) return null;
  const id = EXACT.get(n) || parMotsCles(n);
  if (!id || !TABLE[id]) return null;
  return { id, principaux: [...TABLE[id][0]], secondaires: [...TABLE[id][1]] };
}
