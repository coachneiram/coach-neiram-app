/**
 * Intensite de travail des muscles cibles, seconde par seconde (0 a 1), par cote.
 *
 * C'est un reperage pedagogique, pas une mesure electrique : le muscle pousse
 * ou tire (effort), retient la charge (frein), tient une position (tenue) ou
 * se place (pause). La phase se lit dans le libelle affiche au client : le
 * texte et la couleur disent toujours la meme chose.
 */
import { musclesDe } from "./correspondance.js";
import { clamp, dist } from "./vecteurs.js";

const PLACE = /^(Grand pas|L'autre jambe|Redescends en marchant|Reviens : |Pose les mains|Jambes en arrière)/;
const TENUE = /^(Tiens|Respire|Pause|Suis ta main)/;
const FORCE = /^(Descends les coudes|Reviens debout)/;
const FREIN = /^(Redescends|Reviens|Remonte en 2|Relâche|Déroule|Descends|Ouvre en 2|Plie en 2|Repose|Referme|Recule|Penche|Genou arrière|Amortis|Atterris|Laisse|Approche|Inspire|Prends ton élan|Ramène à la poitrine)/;
export const natureDe = (l) => (PLACE.test(l) ? "pause" : TENUE.test(l) ? "tenue" : FORCE.test(l) ? "effort" : FREIN.test(l) ? "frein" : "effort");

/** Bras tendus sous la charge : les os portent, le muscle pousse moins. */
const VERROU = /^(Pousse|Pousse au-dessus de la tête|Pousse devant et en haut|Pousse d'un bras|Pousse vers le bas)$/;
const lisse = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const mele = (a, b, x) => a + (b - a) * x;

/** Niveau garde a l'arrivee sur la position i. */
function tenir(K, i) {
  const n = natureDe(K[i].l);
  if (n === "tenue") return 0.85;
  if (n === "pause") return 0.25;
  if (K.length > 2) return n === "effort" ? 0.6 : 0.5;
  if (n === "effort") return i === 0 ? 0.3 : VERROU.test(K[i].l) ? 0.5 : 0.95; // debout ou bras tendus : repos ; contracte : au plus fort
  return i === 0 ? 0.2 : 0.75; // charge posee ; ou bas du mouvement, muscle etire sous la charge
}

function niveau(A, t) {
  const K = A.cles, n = K.length;
  let i = 0; while (i < n - 1 && t >= K[i + 1].t0) i++;
  if (t <= K[i].t1) return tenir(K, i);
  const j = (i + 1) % n, u = clamp((t - K[i].t1) / K[j].d, 0, 1), a = tenir(K, i), b = tenir(K, j), N = natureDe(K[j].l);
  const haut = N === "effort" ? 1 : N === "frein" ? 0.55 : N === "tenue" ? 0.85 : 0.25;
  return u < 0.6 ? mele(a, haut, lisse(u / 0.4)) : mele(haut, b, lisse((u - 0.6) / 0.4));
}

/* ───────── Quel cote travaille ───────── */
const BRAS = new Set(["pectoraux_haut", "pectoraux", "deltoide_avant", "deltoide_moyen", "deltoide_arriere", "trapezes_haut", "trapezes_milieu", "coiffe", "grand_dorsal", "biceps", "triceps", "avant_bras"]);
const JAMBE = new Set(["fessiers", "moyen_fessier", "quadriceps", "ischios", "adducteurs", "mollets", "tibial"]);
const membre = (cles) => (cles.length && cles.every((c) => BRAS.has(c)) ? "bras" : cles.length && cles.every((c) => JAMBE.has(c)) ? "jambe" : null);

const cheville = (J, c) => J.pied[c].cheville;
/** De -1 (droite) a 1 (gauche), selon l'image en cours. */
const REGLES = [
  [/^(fente-(?!laterale)|squat-bulgare)/, (J) => (cheville(J, "G")[2] - cheville(J, "D")[2]) / 0.25],
  [/^souleve-roumain-unilateral$/, (J) => (cheville(J, "D")[1] - cheville(J, "G")[1]) / 0.05],
  [/^(course|skillmill)/, (J) => (cheville(J, "D")[1] - cheville(J, "G")[1]) / 0.22],
  [/^(marche|escalier|traineau|monster-walk|skater)/, (J) => (cheville(J, "D")[1] - cheville(J, "G")[1]) / 0.06],
  [/^(montees-genoux|talons-fesses)/, (J) => (cheville(J, "G")[1] - cheville(J, "D")[1]) / 0.12],
  [/^(velo|air-bike|elliptique)/, null] // jambe qui descend
];

/** Amplitude d'un membre, cote par cote, sur une repetition. */
function amplitudes(images, quoi) {
  return ["L", "R"].map((c) => {
    const o = c === "L" ? "R" : "L", mesures = quoi === "bras"
      ? [(p) => dist(p["Hand_" + c], p["UpperArm_" + c]), (p) => dist(p["ForeArm_" + c], p["Thigh_" + c])]
      : [(p) => dist(p["Foot_" + c], p["Thigh_" + c]), (p) => dist(p["Shin_" + c], p["Thigh_" + o])];
    return mesures.reduce((s, f) => { const v = images.map((J) => f(J.p)); return s + Math.max(...v) - Math.min(...v); }, 0);
  });
}

/** Prepare l'activation d'un mouvement. `lire(t)` rend la pose du corps (animation.js). */
export function preparerActivation(A, lire) {
  const images = Array.from({ length: 16 }, (_, i) => lire((i / 16) * A.duree)), regle = REGLES.find(([r]) => r.test(A.id));
  const [p, s] = musclesDe(A.id), fixe = {};
  for (const quoi of ["bras", "jambe"]) {
    const [g, d] = amplitudes(images, quoi), fort = Math.max(g, d);
    fixe[quoi] = fort > 0.04 && Math.min(g, d) < 0.3 * fort ? (g > d ? 1 : -1) : 0;
  }
  // La jambe qui travaille est celle qui porte : la plus flechie, ou celle posee sur la marche.
  if (A.id === "fente-laterale" || /^step-up/.test(A.id)) {
    const note = (c, o) => (A.id === "fente-laterale" ? -Math.min(...images.map((J) => dist(J.p["Foot_" + c], J.p["Thigh_" + c]))) : images.reduce((x, J) => x + cheville(J, o)[1], 0));
    fixe.jambe = note("L", "G") > note("R", "D") ? 1 : -1;
  }
  return { A, membres: [membre(p), membre(s)], fixe, regle: regle && (regle[1] || ((J, t) => { const K = lire(t + 0.03); return (cheville(J, "G")[1] - cheville(K, "G")[1]) / 0.012; })) };
}

/** [principal gauche, principal droit, secondaire gauche, secondaire droit], de 0 a 1. */
export function activite(X, J, t) {
  const { A } = X; t = ((t % A.duree) + A.duree) % A.duree;
  const base = A.M.dyn ? 0.9 : niveau(A, t), balance = X.regle ? clamp(X.regle(J, t), -1, 1) : null, o = [];
  X.membres.forEach((m, i) => {
    const b = m === "jambe" && balance !== null ? balance : m ? X.fixe[m] : 0, k = i ? 0.85 : 1;
    // Cadence rapide : contraste plus doux, jamais de clignotement.
    const reste = balance === null ? 0 : A.duree < 1.3 ? 0.5 : 0.2;
    for (const s of [1, -1]) o.push(clamp(k * base * mele(1, reste, clamp(-b * s, 0, 1)), 0, 1));
  });
  return o;
}
