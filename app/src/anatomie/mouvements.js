/**
 * Bibliotheque des mouvements : poses cles, tempo, materiel, point de vue.
 * Chaque mouvement est decrit une fois ; le corps (homme ou femme) resout la
 * pose, puis le materiel se place dans les mains, sous le dos ou sous les pieds.
 *
 * Regles communes : phase excentrique plus lente que la concentrique, pieds et
 * mains fixes au point d'appui, charge a l'aplomb du milieu du pied (z = 0)
 * pour les mouvements debout.
 */
import { add, sub, mul, aller, mid, norm, lerp, D, qAxe, qRot, qMul } from "./vecteurs.js";
import {
  C, cyl, sph, boite, disque, tube, arc, barre, barreMains, haltere, halteres, haltereVertical, kettlebell, barreEZ, cable, elastique, colonne, poulie, tirantPoulie,
  etrier, corde, barreCable, barreTirage, triangle, dossier, appuiPoitrine, siege, banc, rouleau, caisse, levier, montant, rails, tapisSol
} from "./materiel.js";
import { ajouterMarques } from "./mouvements-marques.js";

/** Pan de mur dont la face utile regarde vers `sens` (z) ; invisible vu de l'autre cote. */
const mur = (z, sens) => ({ ...boite([0, 1.05, z], null, [1.4, 2.1, 0.06], C.mur, 0.01), sansOmbre: true, face: sens });
/** Bras allonges au sol, paumes vers le bas (corps couche sur le dos). */
const BRAS_SOL = { monde: true, m: [0.33, 0.030, 0.085], h: [0.12, 0, 1], u: [-1, 0, 0.12], k: [1, -0.6, -0.3], s: -0.35 };
/** Haltere tenu a deux mains, paumes sous le disque du haut. */
const pendu = (J, k = 1.3) => haltereVertical(add(mid(J.prise.G.p, J.prise.D.p), [0, -0.075 * k - 0.004, 0]), [0, 1, 0], k);
const P = (...o) => Object.assign({}, ...o);
const M = {};
export const MOUVEMENTS = M;

/* ───────── Tempo ───────── */
/** Concentrique d'abord : on part etire (A), on contracte (B), on revient lentement. */
const tirer = (A, B, lA, lR, o = {}) => ({ cles: [{ p: A, d: o.retour || 2.1, h: o.repos ?? 0.35, l: lR }, { p: B, d: o.aller || 1.1, h: o.pause ?? 0.45, l: lA }] });
/** Excentrique d'abord : on part contracte (A), on descend lentement (B), on remonte. */
const descendre = (A, B, lD = "Descends en 2 secondes", lR = "Remonte", o = {}) => ({ cles: [{ p: A, d: o.remontee || 1.15, h: o.repos ?? 0.4, l: lR }, { p: B, d: o.descente || 2.1, h: o.pause ?? 0.2, l: lD }] });
const tenir = (A, B, l1 = "Tiens la position", l2 = "Respire calmement", d = 2) => ({ cles: [{ p: A, d, h: 0.4, l: l1 }, { p: B, d, h: 0.4, l: l2 }] });

/* ───────── Bases ───────── */
const PIEDS = { p: [0.115, 0, -0.06], y: 8 };
const DEB = P(PIEDS, { b: [0, 0.938, -0.045] });
const HAUT = (p) => [0, Math.cos(p * D), -Math.sin(p * D)]; // verticale du monde dans le repere d'un buste incline de p

/* ═════════ POUSSER : pectoraux ═════════ */
const JAMBES_BANC = { p: [0.27, 0, 0.36], y: 14 };
function couche(angle, { prise = 0.355, basY = -0.11, basZ = 0.158, haut = 0.545, k = [1, -0.75, -0.6], y = 0.555, u = [-1, 0, 0], xh = prise, s = 1 } = {}) {
  const base = P(angle < -95 ? { c: [10, 14, 0], g: 84, a: 0 } : JAMBES_BANC, { b: [0, y, 0], o: [angle, 0, 0], d: [-4, -3], t: [6, 0], k, u, s, l: [-3, -8] });
  const h = HAUT(angle);
  return [P(base, { m: [xh, h[1] * haut - 0.02, h[2] * haut] }), P(base, { m: [prise, basY, basZ] })];
}
const DESC_DC = "Descends vers la poitrine", POUSSE = "Pousse";
const supportBarre = (J) => [1, -1].flatMap((s) => { const z = J.buste.o[2] - 0.16; return [...montant([s * 0.47, 0, z], J.buste.o[1] + 0.42, C.cadre, 0.055), boite([s * 0.47, J.buste.o[1] + 0.42, z + 0.035], null, [0.05, 0.03, 0.09], C.acier, 0.008)]; });
const matBanc = (J, S, inc) => banc(J, S, { assise: inc });
{
  const dc = (o, mat, vue = [52, 24], extra = {}) => ({ ...descendre(...couche(o.angle ?? -90, o), DESC_DC, POUSSE, extra), mat, vue });
  M["dev-couche"] = dc({}, (J, S) => [...matBanc(J, S), ...barreMains(J), ...supportBarre(J)]);
  M["dev-couche-pause"] = dc({}, (J, S) => [...matBanc(J, S), ...barreMains(J), ...supportBarre(J)], [52, 24], { pause: 1.3 });
  M["dev-couche-spoto"] = dc({ basZ: 0.20 }, (J, S) => [...matBanc(J, S), ...barreMains(J), ...supportBarre(J)], [56, 25], { pause: 1.1 });
  M["dev-couche-planche"] = dc({ basZ: 0.225 }, (J, S) => [...matBanc(J, S), ...barreMains(J), ...supportBarre(J), boite(J.versBuste([0, -0.12, 0.165]), J.buste.q, [0.11, 0.30, 0.06], C.bois, 0.008)], [56, 25], { pause: 0.6 });
  M["dev-couche-serre"] = dc({ prise: 0.215, basY: -0.16, k: [0.35, -1, -0.5] }, (J, S) => [...matBanc(J, S), ...barreMains(J), ...supportBarre(J)]);
  M["dev-couche-smith"] = dc({}, (J, S) => [...matBanc(J, S), ...barreMains(J, { demi: 0.74 }), ...rails(J.prise.G.p[2] - 0.0, 0.70, 1.7)]);
  const hal = { prise: 0.36, basZ: 0.165, basY: -0.09, xh: 0.23, u: [-1, 0.25, 0] };
  M["dev-couche-halteres"] = dc(hal, (J, S) => [...matBanc(J, S), ...halteres(J)]);
  const INC = { angle: -58, y: 0.50, basY: -0.05, basZ: 0.150 };
  M["dev-incline-barre"] = dc(INC, (J, S) => [...matBanc(J, S, true), ...barreMains(J)], [40, 27]);
  M["dev-incline-halteres"] = dc({ ...INC, ...hal, basY: -0.03, basZ: 0.16 }, (J, S) => [...matBanc(J, S, true), ...halteres(J)], [40, 27]);
  M["dev-incline-smith"] = dc(INC, (J, S) => [...matBanc(J, S, true), ...barreMains(J, { demi: 0.74 }), ...rails(J.prise.G.p[2], 0.70, 1.9)], [40, 27]);
  const DEC = { angle: -106, y: 0.66, basY: -0.17, basZ: 0.150 };
  M["dev-decline-halteres"] = dc({ ...DEC, ...hal, basY: -0.15 }, (J, S) => [...matBanc(J, S), ...halteres(J), ...rouleau(add(mid(J.p.Shin_L, J.p.Shin_R), [0, -0.05, -0.085]), 0.2, 0.045)], [60, 14]);

  // Machines : assis, dossier, trajectoire horizontale.
  const ass = { b: [0, 0.53, 0], p: [0.17, 0, 0.40], y: 10, d: [0, 0], t: [4, 0], s: 1, l: [-2, -6] };
  const machine = (angle, bas, haut, k = [1, -0.9, -0.5], u = [-1, 0.15, 0]) => [P(ass, { o: [angle, 0, 0], m: haut, k, u }), P(ass, { o: [angle, 0, 0], m: bas, k, u })];
  const cadreAssis = (J, S) => [...siege(J), dossier(J, S, { bas: -0.42, haut: 0.10, large: 0.30 })];
  const bras = (J, S, hautPivot) => [1, -1].flatMap((s) => { const c = s > 0 ? "G" : "D", pv = [s * 0.36, hautPivot, -0.26]; return levier(J.prise[c], pv, { coude: aller(J.prise[c].p, [s * 0.10, hautPivot > 1.2 ? 0.10 : -0.10, -0.12], 1) }); });
  const poste = (h) => [...montant([0.36, 0, -0.26], h), ...montant([-0.36, 0, -0.26], h), cyl([0.36, h - 0.05, -0.26], [-0.36, h - 0.05, -0.26], 0.03, C.cadre)];
  const poids = (h) => [1, -1].flatMap((s) => [disque([s * 0.44, h, -0.26], [1, 0, 0], 0.17, 0.05), disque([s * 0.485, h, -0.26], [1, 0, 0], 0.13, 0.035)]);
  const mach = (poses, h, extra = () => [], vue = [48, 12]) => ({ ...tirer(poses[1], poses[0], POUSSE, "Reviens en 2 secondes"), mat: (J, S) => [...cadreAssis(J, S), ...poste(h), ...bras(J, S, h - 0.08), ...extra(h - 0.08)], vue });
  M["presse-pec-machine"] = mach(machine(-10, [0.33, -0.12, 0.17], [0.25, -0.08, 0.54]), 1.45);
  M["presse-pec-convergente"] = mach(machine(-10, [0.37, -0.12, 0.17], [0.13, -0.07, 0.55]), 1.45, poids);
  M["presse-pec-couche-machine"] = { ...descendre(...couche(-90, { prise: 0.34 }), DESC_DC, POUSSE), vue: [52, 22], mat: (J, S) => [...matBanc(J, S), ...[1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"], z = J.buste.o[2] - 0.42; return [...levier(pr, [s * 0.44, 0.62, z], { coude: [s * 0.44, pr.p[1], pr.p[2] - 0.05] }), ...montant([s * 0.44, 0, z], 0.64), disque([s * 0.51, pr.p[1], pr.p[2] - 0.05], [1, 0, 0], 0.16, 0.05)]; })] };
  M["presse-incline-machine"] = mach(machine(-22, [0.33, -0.03, 0.17], [0.24, 0.20, 0.51]), 1.55);
  M["presse-incline-convergente"] = mach(machine(-22, [0.37, -0.03, 0.17], [0.12, 0.21, 0.52]), 1.55, poids);
  M["presse-decline-convergente"] = mach(machine(-6, [0.36, -0.16, 0.17], [0.14, -0.30, 0.50]), 1.25, poids);
  { const [h, b] = machine(-10, [0.33, -0.12, 0.17], [0.25, -0.08, 0.54]);
    M["presse-pec-unilaterale"] = { ...tirer(b, P(b, { mG: h.m, r: 0 }), "Pousse d'un bras", "Reviens en 2 secondes"), mat: M["presse-pec-machine"].mat, vue: [48, 12] }; }
  // Debout, un pied devant, poulies ou bras de levier derriere.
  const fenteDeb = { b: [0, 0.905, -0.02], pG: [0.10, 0, 0.17], pD: [0.10, 0, -0.30], aD: 32, y: 6, o: [8, 0, 0], d: [0, 2], t: [-4, 0], s: 1 };
  const debP = (bas, haut, k = [1, -0.35, -0.4], u = [-1, 0.2, 0]) => [P(fenteDeb, { m: bas, k, u }), P(fenteDeb, { m: haut, k, u })];
  const vis = (y, z = -0.55, x = 0.72) => (J) => ["G", "D"].flatMap((c, i) => { const s = i ? -1 : 1, q = [s * x, y, z], e = etrier(J.prise[c], q); return [...e.pieces, ...tirantPoulie(e.s, q, 2.15, [-s, 0, 0.25])]; });
  M["presse-pec-poulie"] = { ...tirer(...debP([0.33, -0.13, 0.13], [0.16, -0.08, 0.54]), POUSSE, "Reviens en 2 secondes"), mat: vis(1.25), vue: [38, 10] };
  M["presse-pec-debout"] = { ...tirer(...debP([0.32, -0.14, 0.16], [0.20, -0.02, 0.54]), POUSSE, "Reviens en 2 secondes"), vue: [48, 10], mat: (J) => [1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"]; return [...levier(pr, [s * 0.44, 1.25, -0.55]), ...montant([s * 0.44, 0, -0.55], 1.75), disque([s * 0.50, 1.25, -0.55], [1, 0, 0], 0.17, 0.05)]; }) };

  // Ecartes : bras presque tendus, arc de cercle.
  const ec = (e1, e2, n = 18, o = {}) => [P(fenteDeb, { e: e1, n, f: [-0.2, 0, 1], pr: 0, u: [0, 1, 0.1], ...o }), P(fenteDeb, { e: e2, n: n + 4, f: [-1, 0, 0.2], u: [0, 1, 0.1], ...o })];
  M["ecarte-poulie"] = { ...tirer(...ec([82, 82], [82, 3]), "Rapproche les mains", "Ouvre en 2 secondes"), mat: vis(1.35, -0.25, 0.95), vue: [22, 10] };
  M["ecarte-poulie-haute"] = { ...tirer(...ec([112, 78], [42, 3], 18, { u: [0, 0.8, 0.6] }), "Rapproche vers le bas", "Ouvre en 2 secondes"), mat: vis(2.0, -0.20, 0.95), vue: [22, 10] };
  M["ecarte-poulie-basse"] = { ...tirer(...ec([28, 42], [104, 2], 16, { u: [0.25, 0.9, 0] }), "Remonte devant toi", "Redescends en 2 secondes"), mat: vis(0.35, -0.25, 0.95), vue: [22, 10] };
  const pd = P(ass, { o: [-6, 0, 0], pr: 0, u: [0, 1, 0] });
  M["pec-deck"] = { ...tirer(P(pd, { e: [84, 80], n: 26, f: [0, 0, 1] }), P(pd, { e: [84, 7], n: 30, f: [-1, 0, 0.2] }), "Rapproche les bras", "Ouvre en 2 secondes"), vue: [20, 14],
    mat: (J, S) => [...cadreAssis(J, S), ...montant([0, 0, -0.34], 1.85), cyl([-0.24, 1.82, -0.2], [0.24, 1.82, -0.2], 0.03, C.cadre), boite([0, 1.82, -0.27], null, [0.08, 0.08, 0.16], C.cadre), ...[1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"], a = [s * 0.22, 1.82, -0.02 - 0.18], b = [pr.p[0] + s * 0.03, 1.82, pr.p[2]]; return [cyl(aller(pr.p, [0, 1, 0], -0.08), [pr.p[0], pr.p[1] + 0.10, pr.p[2]], 0.017, C.mousse), ...tube([[pr.p[0], pr.p[1] + 0.10, pr.p[2]], b, a], 0.02, C.cadre)]; })] };

  // Pull-over
  const PLAT = { h: [-0.62, 0.75, 0.22], u: [-0.75, -0.62, 0], s: 0.12 };
  const couchePO = P(JAMBES_BANC, { b: [0, 0.555, 0], o: [-90, 0, 0], d: [-3, -4], t: [6, 0], s: 1, n: 20 });
  M["pullover-haltere"] = { ...descendre(P(couchePO, PLAT, { m: [0.045, 0.03, 0.575], k: [1, -0.5, 0] }), P(couchePO, PLAT, { m: [0.045, 0.565, 0.10], k: [1, 0, 0.6] }), "Descends derrière la tête", "Ramène au-dessus"), vue: [68, 16], mat: (J, S) => [...matBanc(J, S), ...pendu(J)] };
}

/* ───────── Pompes, planches ───────── */
/** Corps droit entre l'avant-pied (au sol, z = 0) et les epaules a la hauteur hs. */
function gaine(hs, { a = 72, zA = 0, ySol = 0, creux = 0 } = {}) {
  const ca = [0, ySol + 0.072 * Math.cos(a * D) + 0.118 * Math.sin(a * D), zA + 0.118 - 0.118 * Math.cos(a * D) + 0.072 * Math.sin(a * D)];
  const LJ = 0.872, LT = 0.459, th = Math.asin(Math.max(-0.95, Math.min(0.95, (hs - ca[1]) / (LJ + LT))));
  return { b: [0, ca[1] + LJ * Math.sin(th) + creux, ca[2] + LJ * Math.cos(th)], o: [90 - th / D, 0, 0], p: [0.09, ySol, zA], a, y: 0, d: [0, 0], t: [-14, 0], zEp: ca[2] + (LJ + LT) * Math.cos(th) };
}
const PAUME = { h: [0.05, 0, 1], u: [-1, 0, 0.05], s: 0.02, monde: true };
{
  const pompe = (hh, hb, x, zMain, sol = 0, o = {}) => { const A = gaine(hh, o), B = gaine(hb, o); return [P(A, PAUME, { m: [x, sol, A.zEp + zMain], k: o.k || [1, -0.75, -0.4] }), P(B, PAUME, { m: [x, sol, A.zEp + zMain], k: o.k || [1, -0.75, -0.4] })]; };
  const rp = (p, mat, vue = [62, 14]) => ({ ...descendre(...p, "Descends en 2 secondes", "Pousse le sol"), mat: mat || (() => []), vue });
  M["pompes"] = rp(pompe(0.585, 0.255, 0.30, 0.0));
  M["pompes-large"] = rp(pompe(0.555, 0.245, 0.42, 0.0, 0, { k: [1, -0.4, -0.3] }), null, [48, 20]);
  M["pompes-serrees"] = rp(pompe(0.59, 0.27, 0.13, -0.03, 0, { k: [0.25, -1, -0.3] }), null, [70, 14]);
  { const pi = pompe(0.98, 0.70, 0.29, 0.02, 0.45, { a: 62 }); M["pompes-inclinees"] = rp(pi, (J) => { const z = (J.prise.G.p[2] + J.prise.D.p[2]) / 2; return [boite([0, 0.415, z + 0.02], null, [0.95, 0.07, 0.30], C.mousse, 0.022), boite([0.35, 0.19, z + 0.02], null, [0.06, 0.38, 0.24], C.cadre), boite([-0.35, 0.19, z + 0.02], null, [0.06, 0.38, 0.24], C.cadre)]; }); }
  { const g = (hs) => { const kn = [0, 0.055, 0.42], L = 0.434 + 0.459, th = Math.asin((hs - kn[1]) / L); return { b: [0, kn[1] + 0.434 * Math.sin(th), kn[2] + 0.434 * Math.cos(th)], o: [90 - th / D, 0, 0], c: [0, 3, 0], g: 90 + th / D - 12, a: 30, t: [-14, 0], d: [0, 0], zEp: kn[2] + L * Math.cos(th) }; };
    const A = g(0.58), B = g(0.25), k = [1, -0.75, -0.4]; M["pompes-genoux"] = rp([P(A, PAUME, { m: [0.29, -0.002, A.zEp], k }), P(B, PAUME, { m: [0.29, -0.002, A.zEp], k })], () => [tapisSol(0.05, 1.5)]); }
  { const A = { b: [0, 0.895, -0.295], o: [16, 0, 0], d: [0, 0], t: [-6, 0], p: [0.10, 0, -0.52], y: 4, a: 0 }, B = P(A, { b: [0, 0.870, -0.115], o: [27, 0, 0], a: 14 });
    const m = { m: [0.27, 1.27, 0.40], h: [0.05, 1, 0], u: [-1, 0, 0], monde: true, s: 0.02, k: [1, -0.8, -0.3] };
    M["pompes-mur"] = { ...descendre(P(A, m), P(B, m), "Approche-toi du mur", "Repousse le mur"), vue: [104, 8], mat: () => [mur(0.455, -1)] }; }
  { const A = pompe(0.585, 0.585, 0.24, 0.0)[0]; const T = P(A, { mD: [-0.13, 0.50, A.zEp + 0.05], uD: [-0.4, 1, 0.2], hD: [-1, 0.1, 0.2], kD: [1, -0.6, 0.2], r: 0 });
    const U = P(A, { mG: [-0.13, 0.50, A.zEp + 0.05], uG: [-0.4, 1, 0.2], hG: [-1, 0.1, 0.2], kG: [1, -0.6, 0.2] });
    const N = P(A, { mD: A.m, uD: A.u, hD: A.h, kD: A.k, mG: A.m, uG: A.u, hG: A.h, kG: A.k });
    M["planche-touches"] = { cles: [{ p: N, d: 0.8, h: 0.3, l: "Repose la main" }, { p: P(N, T, { mG: A.m, uG: A.u, hG: A.h, kG: A.k }), d: 0.8, h: 0.4, l: "Touche l'épaule, bassin fixe" }, { p: N, d: 0.8, h: 0.3, l: "Repose la main" }, { p: P(N, { mG: U.mG, uG: U.uG, hG: U.hG, kG: U.kG }), d: 0.8, h: 0.4, l: "L'autre main" }], mat: () => [], vue: [50, 14] }; }
  // Planches sur les coudes
  const coudes = (o = {}) => { const A = gaine(0.335, o); return P(A, { monde: true, m: [0.205, 0.052, A.zEp + 0.325], h: [-0.12, 0, 1], u: [0, 1, 0], k: [0.2, -0.3, 1], s: 0.9 }); };
  M["planche"] = { ...tenir(coudes(), coudes({ creux: 0.008 }), "Tiens, corps bien droit", "Respire, fessiers serrés"), mat: () => [tapisSol(-0.1, 1.85)], vue: [66, 12] };
  { const haut = pompe(0.585, 0.585, 0.24, 0.06)[0], bas = coudes(), z0 = bas.zEp;
    const cG = { m: bas.m, h: bas.h, u: bas.u, monde: true, k: bas.k, s: 0.8 };
    const B = P(gaine(0.335), cG), H = P(haut, { k: [1, -0.5, 0.2] });
    const m1 = P(gaine(0.46), { mG: H.m, hG: H.h, uG: H.u, kG: H.k, sG: 0.02, mD: cG.m, hD: cG.h, uD: cG.u, kD: cG.k, sD: 0.8, monde: true, i: 6 });
    const m2 = P(gaine(0.46), { mD: H.m, hD: H.h, uD: H.u, kD: H.k, sD: 0.02, mG: cG.m, hG: cG.h, uG: cG.u, kG: cG.k, sG: 0.8, monde: true, i: -6 });
    const cote = (p) => { const o = P(p); for (const k of ["m", "h", "u", "k", "s"]) { o[k + "G"] = o[k + "G"] ?? o[k]; o[k + "D"] = o[k + "D"] ?? o[k]; delete o[k]; } return o; };
    M["planche-dynamique"] = { cles: [{ p: cote(B), d: 0.9, h: 0.5, l: "Repose les coudes" }, { p: cote(m1), d: 0.8, h: 0.05, l: "Pousse sur une main" }, { p: cote(H), d: 0.8, h: 0.4, l: "Puis sur l'autre" }, { p: cote(m2), d: 0.8, h: 0.05, l: "Redescends un coude" }], mat: () => [tapisSol(-0.1, 1.95)], vue: [60, 14] }; }
  { const A = pompe(0.585, 0.585, 0.24, 0.0)[0], G = P(A, { c: [100, 4, 0], g: 115, a: 40 });
    const leve = (c) => { const o = P(A); const d = c === "G" ? "D" : "G"; o["p" + d] = A.p; o["a" + d] = A.a; o["y" + d] = 0; delete o.p; delete o.a; o["c" + c] = G.c; o["g" + c] = G.g; o["a" + c] = 40; return o; };
    M["montees-genoux-sol"] = { dyn: (t) => { const u = (t * 1) % 1, g = Math.max(0, Math.sin(u * 2 * Math.PI)), d = Math.max(0, -Math.sin(u * 2 * Math.PI)); const f = (k) => ({ p: [0.09, 0.12 * k + 0.05 * Math.sin(k * Math.PI), 0.60 * k], a: 72 - 10 * k }); const G1 = f(g), D1 = f(d); return P(A, { pG: G1.p, aG: G1.a, pD: D1.p, aD: D1.a }); }, periode: 1.0, label: "Genou vers la poitrine, bassin bas", mat: () => [], vue: [66, 12] }; }
  // Gainage lateral : appui avant-bras gauche.
  const surHancheD = { mD: [0.20, -0.40, 0.06], kD: [1, 0, -0.35], hD: [-0.5, -0.6, 0.6], uD: [0.2, 0.3, -1], sD: 0.15 };
  const lat = (dy) => ({ b: [0, 0.378 + dy, 0], o: [0, -74, 0], d: [0, 0], r: 0, i: 0, t: [0, 0], cG: [0, 1, 0], gG: 0, aG: 8, cD: [0, 3, 0], gD: 0, aD: 8, eG: [0, 74], nG: 90, fG: [0, 0, 1], prG: 0, sG: 0.9, ...surHancheD });
  const latC = (dy) => P(lat(dy), { b: [0, 0.327 + dy, 0], o: [0, -68, 0], eG: [0, 68], cG: [6, 0, 0], gG: 84, cD: [6, 0, 0], gD: 84 });
  M["gainage-lateral"] = { ...tenir(lat(0), lat(0.012), "Tiens, bassin haut", "Respire calmement"), mat: () => [boite([-0.12, 0.006, 0.10], null, [2.0, 0.014, 0.66], C.tapis, 0.006)], vue: [12, 12] };
  M["gainage-lateral-court"] = { ...tenir(latC(0), latC(0.012), "Tiens, bassin haut", "Respire calmement"), mat: () => [boite([0.05, 0.006, 0.0], null, [1.5, 0.014, 0.95], C.tapis, 0.006)], vue: [12, 14] };
}

/* ═════════ EPAULES ═════════ */
{
  const ass = { b: [0, 0.54, 0], p: [0.20, 0, 0.36], y: 14, o: [-5, 0, 0], d: [0, -3], t: [3, 0], s: 1 };
  const deb = P(DEB, { o: [0, 0, 0], d: [0, -3], t: [0, 0], s: 1 });
  const mil = (base, bas, haut, k = [1, -0.7, 0.35], u = [-1, 0, 0]) => tirer(P(base, { m: bas, k, u }), P(base, { m: haut, k, u }), "Pousse au-dessus de la tête", "Redescends en 2 secondes");
  const dossierV = (J, S) => [...siege(J), dossier(J, S, { bas: -0.42, haut: 0.02 })];
  M["dev-epaules-halteres"] = { ...mil(ass, [0.36, 0.06, 0.045], [0.20, 0.655, -0.005], [1, -0.8, 0.15]), mat: (J, S) => [...dossierV(J, S), ...halteres(J)], vue: [28, 8] };
  M["dev-epaules-barre"] = { ...mil(ass, [0.315, 0.06, 0.135], [0.30, 0.64, -0.005]), mat: (J, S) => [...dossierV(J, S), ...barreMains(J)], vue: [32, 8] };
  M["dev-epaules-smith"] = { ...mil(ass, [0.315, 0.06, 0.13], [0.30, 0.625, 0.095]), mat: (J, S) => [...dossierV(J, S), ...barreMains(J, { demi: 0.74 }), ...rails(J.prise.G.p[2], 0.70, 2.0)], vue: [32, 8] };
  M["dev-epaules-debout"] = { ...mil(deb, [0.315, 0.06, 0.135], [0.30, 0.64, -0.005]), mat: (J) => barreMains(J), vue: [30, 8] };
  M["dev-epaules-halteres-debout"] = { ...mil(deb, [0.36, 0.06, 0.055], [0.20, 0.655, -0.005]), mat: halteres, vue: [28, 8] };
  M["dev-arnold"] = { ...tirer(P(ass, { m: [0.15, 0.03, 0.20], k: [0.25, -1, 0.35], u: [1, 0.1, 0] }), P(ass, { m: [0.21, 0.61, 0.02], k: [1, -0.7, 0.3], u: [-1, 0, 0.05] }), "Tourne et pousse", "Redescends en tournant"), mat: (J, S) => [...dossierV(J, S), ...halteres(J)], vue: [28, 8] };
  M["dev-arnold"].cles.splice(1, 0, { p: P(ass, { m: [0.33, 0.14, 0.09], k: [1, -0.8, 0.3], u: [0.05, 0.25, -1] }), d: 0.6, h: 0, l: "Tourne et pousse" });
  M["dev-arnold"].cles.push({ p: P(ass, { m: [0.33, 0.14, 0.09], k: [1, -0.8, 0.3], u: [0.05, 0.25, -1] }), d: 1.2, h: 0, l: "Redescends en tournant" });
  const mach = (charge) => (J, S) => [...dossierV(J, S), ...[1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"], pv = [s * 0.40, 1.02, -0.36]; return [...levier(pr, pv, { coude: [pr.p[0] + s * 0.09, pr.p[1] - 0.02, pr.p[2] - 0.14] }), ...montant([s * 0.40, 0, -0.36], 1.05), ...(charge ? [disque([s * 0.47, 1.02, -0.36], [1, 0, 0], 0.17, 0.05), disque([s * 0.515, 1.02, -0.36], [1, 0, 0], 0.13, 0.035)] : [])]; }), cyl([0.40, 1.0, -0.36], [-0.40, 1.0, -0.36], 0.03, C.cadre)];
  M["dev-epaules-machine"] = { ...mil(ass, [0.35, 0.06, 0.09], [0.27, 0.63, 0.04], [1, -0.8, 0.2]), mat: mach(false), vue: [34, 8] };
  M["dev-epaules-convergent"] = { ...mil(ass, [0.37, 0.06, 0.09], [0.14, 0.635, 0.03], [1, -0.8, 0.2]), mat: mach(true), vue: [34, 8] };
  M["dev-epaules-elastique"] = { ...mil(deb, [0.35, 0.07, 0.07], [0.20, 0.65, 0.0]), mat: (J) => [elastique(J.prise.G.p, [0.12, 0.02, 0.02]), elastique(J.prise.D.p, [-0.12, 0.02, 0.02]), cyl([0.14, 0.012, 0.02], [-0.14, 0.012, 0.02], 0.0085, C.elastique)], vue: [28, 8] };
  // Landmine : la barre pivote au sol devant.
  { const base = P(DEB, { b: [0, 0.905, -0.06], pG: [0.10, 0, 0.12], pD: [0.10, 0, -0.26], aD: 24, o: [10, 0, 0], t: [-4, 0], s: 1, d: [0, 0], eD: [8, 16], nD: 30, fD: [0, 0, 1], sD: 0.4 });
    M["landmine-press"] = { ...tirer(P(base, { mG: [0.20, 0.02, 0.19], kG: [0.5, -1, -0.2], uG: [-0.6, 0.6, -0.5] }), P(base, { mG: [0.12, 0.36, 0.42], kG: [0.7, -1, 0], uG: [-0.6, 0.6, -0.5], l: [6, 6] }), "Pousse devant et en haut", "Redescends en 2 secondes"), vue: [60, 10],
      mat: (J) => landmine(J.prise.G.p, [0.05, 0.04, 2.0], J.prise.G.n) }; }
  function landmine(p, sol, n) { const v = norm(sub(p, sol)), bout = aller(p, v, 0.06); return [cyl(sol, bout, 0.0165), cyl(aller(p, v, -0.30), bout, 0.0235), disque(aller(p, v, -0.20), v, 0.165, 0.05), disque(aller(p, v, -0.245), v, 0.13, 0.035), boite([sol[0], 0.03, sol[2]], null, [0.22, 0.06, 0.22], C.cadre)]; }
  M._landmine = landmine;

  // Elevations
  const el = (a, b, o = {}, base = deb) => tirer(P(base, { e: a, n: 12, f: [0, 0, 1], u: [0, 0, 1], ...o }), P(base, { e: b, n: 16, f: [0, 0, 1], u: [0, 0, 1], ...o }), "Monte à hauteur d'épaules", "Redescends en 2 secondes");
  const penche = P(deb, { o: [6, 0, 0] });
  M["elevations-laterales"] = { ...el([10, 9], [18, 86], {}, penche), mat: halteres, vue: [18, 8] };
  M["elevations-laterales-bouteilles"] = { ...el([10, 9], [18, 86], {}, penche), vue: [18, 8], mat: (J) => ["G", "D"].flatMap((c) => { const q = J.prise[c], u = q.axe; return [cyl(aller(q.p, u, -0.13), aller(q.p, u, 0.09), 0.034, [0.12, 0.30, 0.42, 0.2]), cyl(aller(q.p, u, 0.09), aller(q.p, u, 0.135), 0.014, C.blanc)]; }) };
  M["elevations-laterales-machine"] = { ...tirer(P(ass, { o: [0, 0, 0], e: [6, 14], n: 82, f: [0, 0, 1], pr: 0 }), P(ass, { o: [0, 0, 0], e: [8, 84], n: 82, f: [0, 0, 1], pr: 0 }), "Monte les coudes", "Redescends en 2 secondes"), vue: [24, 10],
    mat: (J, S) => [...siege(J), dossier(J, S, { bas: -0.42, haut: -0.02 }), ...[1, -1].flatMap((s) => { const c = s > 0 ? "L" : "R", a = J.p["ForeArm_" + c], b = J.p["UpperArm_" + c], u = norm(sub(a, b)), v = qRot(J.q["UpperArm_" + c], [s * 0.66, 0.74, 0]); const m = aller(aller(b, u, 0.19), norm([s * Math.abs(u[1]) , Math.abs(u[0]), 0]), 0.075), pv = [s * 0.21, b[1] , b[2] - 0.22]; return [boite(m, J.q["UpperArm_" + c], [0.13, 0.05, 0.11], C.mousse, 0.02), ...tube([m, [m[0], m[1], pv[2]], pv], 0.018, C.cadre)]; }), ...montant([0, 0, -0.30], 1.42), cyl([0.21, 1.02, -0.26], [-0.21, 1.02, -0.26], 0.03, C.cadre)] };
  M["elevation-laterale-poulie"] = { ...tirer(P(penche, { eG: [14, 2], nG: 14, fG: [0, 0, 1], uG: [0, 0, 1], eD: [4, 24], nD: 78, fD: [0.9, 0.1, 0.3], prD: 60, sD: 0.2 }), P(penche, { eG: [18, 85], nG: 16, fG: [0, 0, 1], uG: [0, 0, 1], eD: [4, 24], nD: 78, fD: [0.9, 0.1, 0.3], prD: 60, sD: 0.2 }), "Monte à hauteur d'épaule", "Redescends en 2 secondes"), vue: [14, 8], mat: (J) => { const q = [-0.62, 0.16, 0.10], e = etrier(J.prise.G, q); return [...e.pieces, ...tirantPoulie(e.s, q, 1.9, [1, 0, 0])]; } };
  M["elevations-frontales"] = { ...el([4, 6], [88, 4], { u: [-1, 0, 0], f: [0, 1, 0.6] }), mat: halteres, vue: [52, 8] };
  // Oiseau
  const oi = P(ass, { b: [0, 0.60, 0], o: [64, 0, 0], d: [4, 4], t: [-22, 0], p: [0.13, 0, 0.32], y: 6 });
  M["oiseau-halteres"] = { ...tirer(P(oi, { e: [78, 8], n: 14, f: [0, 0.4, 1], u: [0, 1, 0] }), P(oi, { e: [84, 80], n: 16, f: [0, 0.2, 1], u: [0, 1, 0], l: [0, -6] }), "Écarte les bras", "Redescends en 2 secondes"), mat: (J) => [...siege(J, { arriere: 0.20, avant: 0.16 }), ...halteres(J)], vue: [142, 24] };
  const om = P(ass, { b: [0, 0.54, 0], p: [0.22, 0, 0.18], o: [4, 0, 0] });
  M["oiseau-machine"] = { ...tirer(P(om, { e: [86, 6], n: 12, f: [0, 0.6, 1], u: [0, 1, 0] }), P(om, { e: [86, 86], n: 14, f: [0, 0.6, 1], u: [0, 1, 0], l: [0, -8] }), "Ouvre les bras", "Reviens en 2 secondes"), vue: [148, 14],
    mat: (J, S) => [...siege(J), appuiPoitrine(J, S, { bas: -0.36, haut: 0.0 }), ...montant([0, 0, 0.42], 1.85), cyl([-0.24, 1.82, 0.18], [0.24, 1.82, 0.18], 0.03, C.cadre), boite([0, 1.82, 0.30], null, [0.08, 0.08, 0.26], C.cadre), ...[1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"]; return [cyl(aller(pr.p, [0, 1, 0], -0.08), aller(pr.p, [0, 1, 0], 0.10), 0.017, C.mousse), ...tube([aller(pr.p, [0, 1, 0], 0.10), [pr.p[0], 1.82, pr.p[2]], [s * 0.22, 1.82, 0.18]], 0.02, C.cadre)]; })] };
  const fp = P(DEB, { b: [0, 0.925, -0.06], pG: [0.10, 0, 0.06], pD: [0.10, 0, -0.18], o: [-5, 0, 0], t: [4, 0], s: 1 });
  const facep = (mat) => ({ ...tirer(P(fp, { m: [0.08, 0.10, 0.56], k: [1, 0.1, -0.2], u: [0.1, 1, -0.1] }), P(fp, { m: [0.24, 0.15, 0.14], k: [1, 0.15, -0.5], u: [0.4, 0.75, -0.6], l: [0, -8] }), "Tire vers le visage, coudes hauts", "Reviens en 2 secondes"), mat, vue: [140, 14] });
  M["face-pull"] = facep((J) => { const q = [0, 1.62, 1.15], c = corde(J, q); return [...c.pieces, ...tirantPoulie(c.s, q, 2.1)]; });
  M["face-pull-elastique"] = facep((J) => { const q = [0, 1.62, 1.15]; return [elastique(J.prise.G.p, q), elastique(J.prise.D.p, q), ...montant([0, 0, 1.2], 1.75)]; });
  // Tirage menton et haussements
  const tm = (mat) => ({ ...tirer(P(deb, { m: [0.17, -0.56, 0.12], k: [1, 0.35, 0], u: [-1, 0, 0] }), P(deb, { m: [0.19, -0.10, 0.17], k: [1, 0.55, 0.05], u: [-1, 0, 0], l: [4, 0] }), "Tire les coudes vers le haut", "Redescends en 2 secondes"), mat, vue: [62, 8] });
  M["tirage-menton"] = tm((J) => { const b = barreCable(J, 0.24), q = [0, 0.10, 0.42]; return [...b.pieces, ...tirantPoulie(b.s, q, 1.4)]; });
  M["tirage-menton-elastique"] = tm((J) => [elastique(J.prise.G.p, [0.10, 0.02, 0.02]), elastique(J.prise.D.p, [-0.10, 0.02, 0.02]), cyl([0.12, 0.012, 0.02], [-0.12, 0.012, 0.02], 0.0085, C.elastique)]);
  const sh = (m, u, mat, vue = [150, 8], o = {}) => ({ ...tirer(P(deb, { m, u, k: [0.4, 0, -1], ...o }), P(deb, { m: [m[0], m[1] + 0.085, m[2]], u, k: [0.4, 0, -1], l: [24, -3], ...o }), "Hausse les épaules", "Relâche en 2 secondes", { aller: 0.9, retour: 1.6, pause: 0.7 }), mat, vue });
  M["shrug-halteres"] = sh([0.265, -0.585, 0.03], [0, 0, 1], halteres);
  M["shrug-barre"] = sh([0.26, -0.575, 0.12], [-1, 0, 0], (J) => barreMains(J));
  M["shrug-smith"] = sh([0.26, -0.575, 0.12], [-1, 0, 0], (J) => [...barreMains(J, { demi: 0.74 }), ...rails(J.prise.G.p[2], 0.70, 2.0)]);
  M["shrug-machine"] = sh([0.28, -0.578, 0.05], [0, 0, 1], (J) => [1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"], pv = [s * 0.42, 0.72, -0.62]; return [cyl(aller(pr.p, pr.axe, 0.08), aller(pr.p, pr.axe, -0.08), 0.0165, C.mousse), ...tube([aller(pr.p, pr.axe, -0.08), [s * 0.42, pr.p[1], -0.12], pv], 0.02, C.cadre), ...montant([s * 0.42, 0, -0.62], 0.76), disque([s * 0.48, pr.p[1], -0.12], [1, 0, 0], 0.19, 0.05)]; }));
}

/* ═════════ TIRER : dos ═════════ */
{
  const ass = { b: [0, 0.52, 0], p: [0.16, 0, 0.36], y: 8, o: [-6, 0, 0], d: [0, -2], t: [-2, 0], s: 1 };
  const cuisses = (J) => [...siege(J, { avant: 0.22 }), ...rouleau(add(mid(J.p.Shin_L, J.p.Shin_R), [0, 0.105, -0.10]), 0.24, 0.05), ...tube([[0, J.p.Shin_L[1] + 0.10, J.p.Shin_L[2] - 0.10], [0, J.p.Shin_L[1] + 0.10, J.p.Shin_L[2] + 0.16], [0, 0.03, J.p.Shin_L[2] + 0.16]], 0.022, C.cadre)];
  const tv = (m1, m2, o, mat, vue = [146, 10]) => ({ ...tirer(P(ass, { m: m1, ...o }), P(ass, { o: [-14, 0, 0], m: m2, ...o, l: [-6, -7] }), "Tire vers le haut de la poitrine", "Remonte en 2 secondes"), mat, vue });
  const potence = (q) => [...poulie(q, [0, -1, 0]), ...tube([q, [0, q[1] + 0.05, q[2]], [0, q[1] + 0.05, 0.62], [0, 0.03, 0.62]], 0.028, C.cadre)];
  const PH = [0, 2.32, 0.14];
  const large = (J) => { const b = barreTirage(J); return [...b.pieces, cable(b.s, PH), ...potence(PH), ...cuisses(J)]; };
  M["tirage-vertical"] = tv([0.35, 0.60, 0.07], [0.34, -0.02, 0.18], { k: [0.7, -1, -0.15], u: [-1, 0, 0] }, large);
  M["tirage-vertical-large"] = tv([0.44, 0.56, 0.07], [0.43, 0.0, 0.17], { k: [1, -0.8, -0.1], u: [-1, 0, 0] }, large);
  M["tirage-vertical-serre"] = tv([0.13, 0.61, 0.09], [0.12, -0.05, 0.19], { k: [0.5, -1, 0.1], u: [-1, 0, 0] }, (J) => { const b = barreCable(J, 0.2); return [...b.pieces, cable(b.s, PH), ...potence(PH), ...cuisses(J)]; });
  M["tirage-vertical-supination"] = tv([0.20, 0.615, 0.07], [0.20, -0.04, 0.18], { k: [0.2, -1, 0.1], u: [1, 0, 0] }, (J) => { const b = barreCable(J, 0.42); return [...b.pieces, cable(b.s, PH), ...potence(PH), ...cuisses(J)]; });
  M["tirage-vertical-neutre"] = tv([0.10, 0.61, 0.09], [0.11, -0.06, 0.20], { k: [0.45, -1, 0], u: [0, 0, -1] }, (J) => { const b = triangle(J, PH); return [...b.pieces, cable(b.s, PH), ...potence(PH), ...cuisses(J)]; });
  { const o = { mondeD: true, mD: [0.15, 0.605, 0.24], hD: [0, -0.12, 1], uD: [-1, 0, 0], kD: [1, -0.3, -0.7], sD: 0.1 };
    const uni = (u, k, k0 = k) => ({ ...tirer(P(ass, o, { uG: u, kG: k0, mG: [0.20, 0.615, 0.05], i: -5 }), P(ass, o, { uG: u, kG: k, mG: [0.25, -0.04, 0.17], i: 4, o: [-10, 0, 0], l: [-6, -7] }), "Tire le coude vers la hanche", "Remonte en 2 secondes"), vue: [140, 10], mat: (J) => { const q = [0.12, 2.3, 0.16], e = etrier(J.prise.G, q); return [...e.pieces, cable(e.s, q), ...poulie(q, [0, -1, 0]), ...tube([q, [0.12, 2.36, 0.16], [0.12, 2.36, 0.62], [0.12, 0.03, 0.62]], 0.028, C.cadre), ...cuisses(J)]; } });
    M["tirage-vertical-unilateral-neutre"] = uni([0, 0, -1], [0.45, -1, 0], [0.5, -0.3, 0.9]);
    M["tirage-vertical-unilateral"] = uni([-1, 0, -0.3], [0.8, -1, -0.1]); }
  M["tirage-nuque"] = { ...tirer(P(ass, { o: [6, 0, 0], t: [16, 0], m: [0.42, 0.57, -0.01], k: [1, -1, -0.3], u: [-1, 0, 0] }), P(ass, { o: [8, 0, 0], t: [18, 0], m: [0.41, 0.09, -0.115], k: [0.8, -1, -0.5], u: [-1, 0, 0], l: [-5, -8] }), "Tire derrière la nuque, sans forcer", "Remonte en 2 secondes"), mat: (J) => { const b = barreTirage(J), q = [0, 2.32, 0.0]; return [...b.pieces, cable(b.s, q), ...potence(q), ...cuisses(J)]; }, vue: [150, 10] };
  const convTV = (J) => [...cuisses(J), ...[1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"], pv = [s * 0.30, 1.98, 0.62]; return [...levier(pr, pv, { coude: [pr.p[0] + s * 0.02, pr.p[1] + 0.10, pr.p[2] + 0.10] }), disque([s * 0.40, 1.98, 0.62], [1, 0, 0], 0.17, 0.05)]; }), ...montant([0, 0, 0.62], 2.05), cyl([0.34, 1.98, 0.62], [-0.34, 1.98, 0.62], 0.03, C.cadre)];
  M["tirage-vertical-convergent"] = tv([0.40, 0.57, 0.09], [0.27, -0.03, 0.15], { k: [0.7, -1, -0.1], u: [-0.8, 0, -0.5] }, convTV);

  // Tractions
  const YB = 2.28;
  const tr = (x, u, k, aide = false) => { const h = { monde: true, m: [x, YB, 0], u, k, s: 1, c: aide ? [48, 6, 0] : [6, 3, 0], g: aide ? 98 : 38, a: 20, t: [-6, 0] };
    return tirer(P(h, { b: [0, YB - 0.605 - 0.455, -0.02], o: [0, 0, 0] }), P(h, { b: [0, YB - 0.605 - 0.455 + 0.48, -0.115], o: [-10, 0, 0], d: [0, -3], l: [-6, -6] }), "Tire la poitrine vers la barre", "Redescends en 2 secondes"); };
  const barreFixe = (J) => [cyl([-0.72, YB, 0], [0.72, YB, 0], 0.0165), ...[1, -1].flatMap((s) => [boite([s * 0.72, YB / 2 + 0.03, 0], null, [0.07, YB + 0.06, 0.07], C.cadre, 0.012), boite([s * 0.72, 0.02, 0], null, [0.09, 0.04, 0.9], C.cadre, 0.012)])];
  M["tractions"] = { ...tr(0.33, [-1, 0, 0], [0.8, -1, -0.1]), mat: barreFixe, vue: [150, 6] };
  M["tractions-assistees"] = { ...tr(0.33, [-1, 0, 0], [0.8, -1, -0.1], true), vue: [140, 6], mat: (J) => { const g = mid(J.p.Shin_L, J.p.Shin_R), y = g[1] - 0.085; return [...barreFixe(J), boite([0, y, g[2] - 0.10], null, [0.42, 0.06, 0.34], C.mousse, 0.022), ...tube([[0, y - 0.03, g[2] - 0.1], [0, y - 0.03, 0.5]], 0.025, C.cadre), ...montant([0, 0, 0.5], 1.75)]; } };

  // Rowings assis
  const ra = { b: [0, 0.36, 0], p: [0.13, 0.13, 0.735], a: -72, y: 6, plaque: true, s: 1, d: [0, 2], t: [0, 0], genou: [0.15, 1, 0.2] };
  const rowA = (m1, m2, o, mat, vue = [138, 14]) => ({ ...tirer(P(ra, { o: [10, 0, 0], m: m1, ...o }), P(ra, { o: [-4, 0, 0], d: [0, -5], m: m2, ...o, l: [-3, -10] }), "Tire vers le nombril", "Reviens en 2 secondes"), mat, vue });
  const bancBas = (J) => [boite([0, 0.215, 0.02], null, [0.32, 0.06, 0.62], C.mousse, 0.022), boite([0, 0.10, 0.10], null, [0.10, 0.17, 0.9], C.cadre, 0.012), ...["G", "D"].map((c) => boite(aller(J.pied[c].sol, J.pied[c].n, -0.02), J.pied[c].q, [0.16, 0.03, 0.34], C.cadre, 0.01))];
  const PB = [0, 0.62, 1.22];
  M["rowing-poulie"] = rowA([0.08, -0.17, 0.54], [0.10, -0.30, 0.175], { k: [0.3, -0.6, -1], u: [0, 1, 0.15] }, (J) => { const b = triangle(J, PB); return [...b.pieces, ...tirantPoulie(b.s, PB, 1.9), ...bancBas(J)]; });
  M["rowing-poulie-large"] = rowA([0.34, -0.12, 0.50], [0.36, -0.20, 0.165], { k: [1, -0.35, -0.8], u: [-1, 0, 0] }, (J) => { const b = barreCable(J, 0.44); return [...b.pieces, ...tirantPoulie(b.s, PB, 1.9), ...bancBas(J)]; });
  { const o = { u: [0, 1, 0.1], k: [0.35, -0.6, -1], eD: [30, 10], nD: 50, fD: [0, 0.3, 1], prD: 180, sD: 0.15 };
    M["rowing-poulie-unilateral"] = { ...tirer(P(ra, o, { o: [8, 0, 0], r: -10, mG: [0.17, -0.17, 0.53] }), P(ra, o, { o: [-3, 0, 0], r: 8, mG: [0.22, -0.30, 0.13], l: [-3, -10] }), "Tire le coude vers l'arrière", "Reviens en 2 secondes"), vue: [128, 14], mat: (J) => { const e = etrier(J.prise.G, PB); return [...e.pieces, ...tirantPoulie(e.s, PB, 1.9), ...bancBas(J)]; } }; }
  const rowElas = (x, u, k, m2) => rowA([x, -0.17, 0.50], m2, { k, u }, (J) => [elastique(J.prise.G.p, aller(J.pied.G.sol, J.pied.G.n, -0.004)), elastique(J.prise.D.p, aller(J.pied.D.sol, J.pied.D.n, -0.004)), tapisSol(-0.35, 1.0)]);
  const ras = { b: [0, 0.115, 0], p: [0.12, 0.085, 0.80] };
  for (const [id, x, u, k, m2] of [["rowing-elastique-pronation", 0.24, [-1, 0, 0], [1, -0.4, -0.9], [0.30, -0.22, 0.17]], ["rowing-elastique-supination", 0.16, [1, 0.1, 0], [0.2, -0.7, -1], [0.17, -0.31, 0.17]]]) { M[id] = rowElas(x, u, k, m2); M[id].cles.forEach((c) => { c.p = P(c.p, ras); }); }
  { const m = M["rowing-poulie-unilateral"]; M["rowing-elastique-unilateral"] = { ...m, cles: m.cles.map((c) => ({ ...c, p: P(c.p, ras) })), mat: (J) => [elastique(J.prise.G.p, aller(J.pied.G.sol, J.pied.G.n, -0.004)), tapisSol(-0.35, 1.0)] }; }
  // Machines a appui poitrine
  const rm = { b: [0, 0.54, 0], p: [0.20, 0, 0.20], a: 0, y: 12, o: [6, 0, 0], d: [0, 0], t: [-4, 0], s: 1 };
  const rowM = (m1, m2, o, charge, vue = [140, 12], c1 = {}, c2 = {}) => ({ ...tirer(P(rm, { m: m1, ...o, ...c1 }), P(rm, { m: m2, ...o, l: [-3, -11], ...c2 }), "Tire les coudes vers l'arrière", "Reviens en 2 secondes"), vue,
    mat: (J, S) => [...siege(J), appuiPoitrine(J, S, { bas: -0.36, haut: -0.02 }), ...montant([0, 0, 0.62], 1.2), boite([0, 1.0, 0.42], null, [0.06, 0.06, 0.36], C.cadre), ...[1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"], pv = [s * 0.30, 0.55, 0.66]; return [...levier(pr, pv, { coude: [s * Math.max(0.30, Math.abs(pr.p[0]) + 0.03), pr.p[1] - 0.09, pr.p[2] + 0.09] }), ...(charge ? [disque([s * 0.39, 0.72, 0.66], [1, 0, 0], 0.17, 0.05)] : [])]; }), cyl([0.33, 0.55, 0.66], [-0.33, 0.55, 0.66], 0.03, C.cadre)] });
  M["rowing-machine"] = rowM([0.17, -0.15, 0.55], [0.20, -0.24, 0.20], { k: [0.35, -0.5, -1], u: [0, 1, 0.1] }, false);
  M["rowing-convergent"] = rowM([0.15, -0.15, 0.55], [0.29, -0.23, 0.18], { k: [0.8, -0.4, -1], u: [-0.7, 0.7, 0] }, true);
  M["rowing-convergent-unilateral"] = rowM([0.17, -0.15, 0.55], [0.17, -0.15, 0.55], { k: [0.45, -0.5, -1], u: [0, 1, 0.1] }, true, [134, 12], {}, { mG: [0.23, -0.24, 0.17], lG: [-3, -12], lD: [0, 0] });
  { const m = rowM([0.17, 0.10, 0.56], [0.17, 0.10, 0.56], { k: [0.5, -0.8, -1], u: [0, 1, 0.1] }, true, [134, 12], {}, { mG: [0.24, -0.20, 0.15], lG: [-5, -12], lD: [0, 0], r: 8 }); M["tirage-bucheron"] = m; }

  // Buste penche
  const pen = (angle, z = -0.30, y = 0.86) => P(PIEDS, { p: [0.13, 0, -0.06], b: [0, y, z], o: [angle, 0, 0], d: [-2, 0], t: [-angle * 0.35, 0], s: 1 });
  const rb = (angle, x, u, k, recul, o = {}) => { const h = HAUT(angle), bas = [x, -h[1] * 0.56, -h[2] * 0.56]; return tirer(P(pen(angle, o.z, o.y), { m: bas, k, u }), P(pen(angle, o.z, o.y), { m: [x, recul, 0.165], k, u, l: [-2, -11] }), "Tire vers le ventre", "Redescends en 2 secondes"); };
  M["rowing-barre"] = { ...rb(58, 0.29, [-1, 0, 0], [0.8, -0.4, -1], -0.27), mat: (J) => barreMains(J), vue: [128, 14] };
  M["rowing-barre-supination"] = { ...rb(52, 0.22, [1, 0, 0], [0.25, -0.6, -1], -0.33, { z: -0.27, y: 0.87 }), mat: (J) => barreMains(J), vue: [128, 14] };
  M["rowing-yates"] = { ...rb(34, 0.22, [1, 0, 0], [0.25, -0.7, -1], -0.35, { z: -0.19, y: 0.90 }), mat: (J) => barreMains(J), vue: [128, 12] };
  M["rowing-smith"] = { ...rb(56, 0.29, [-1, 0, 0], [0.8, -0.4, -1], -0.27), mat: (J) => [...barreMains(J, { demi: 0.74 }), ...rails(J.prise.G.p[2], 0.70, 1.9)], vue: [128, 14] };
  { const tb = rb(48, 0.10, [0, 0.35, 1], [0.35, -0.6, -1], -0.26, { z: -0.25, y: 0.85 });
    const barT = (J) => { const m = mid(J.prise.G.p, J.prise.D.p), pv = [0, 0.05, -1.15], v = norm(sub(m, pv)), b = aller(m, v, 0.32); return [cyl(pv, aller(b, v, 0.05), 0.018), disque(b, v, 0.19, 0.05), disque(aller(b, v, 0.045), v, 0.15, 0.035), ...["G", "D"].flatMap((c) => { const q = J.prise[c]; return [cyl(aller(q.p, q.axe, 0.06), aller(q.p, q.axe, -0.06), 0.0155, C.mousse), cyl(aller(q.p, q.axe, -0.06), aller(m, v, -0.06), 0.009)]; }), boite([0, 0.03, -1.15], null, [0.25, 0.06, 0.22], C.cadre)]; };
    M["rowing-t-bar"] = { ...tb, mat: barT, vue: [128, 14] };
    M["rowing-landmine"] = { ...rb(56, 0.075, [0, 0.35, 1], [0.35, -0.6, -1], -0.26), mat: barT, vue: [128, 14] }; }
  // Haltere un bras, main et genou gauches sur le banc
  { const r = { b: [0, 0.90, 0], o: [77, 0, 0], d: [-3, 0], t: [-24, 0], cG: [72, 2, 0], gG: 82, aG: 25, pD: [0.17, 0, -0.10], yD: 8, mondeG: true, mG: [0.20, 0.462, 0.50], hG: [0.2, 0, 1], uG: [-1, 0, 0.2], kG: [0.7, 0, -0.5], sG: 0.05, sD: 1 };
    const pose = (mD, x = {}) => P(r, { mD, uD: [0, 1, 0], kD: [0.25, -0.5, -1], ...x });
    const h = HAUT(77);
    M["rowing-haltere"] = { ...tirer(pose([0.23, -h[1] * 0.56, -h[2] * 0.56], { r: 3 }), pose([0.24, -0.30, 0.145], { r: -4, lD: [-2, -12] }), "Tire le coude vers la hanche", "Redescends en 2 secondes"), vue: [-128, 16], mat: (J) => [boite([0.14, 0.415, 0.27], null, [0.28, 0.065, 1.05], C.mousse, 0.022), ...[-0.15, 0.68].map((z) => boite([0.14, 0.19, z], null, [0.07, 0.38, 0.07], C.cadre, 0.012)), ...haltere(J.prise.D)] }; }
  { const inc = P({ b: [0, 0.74, -0.32], o: [50, 0, 0], d: [0, 0], t: [-14, 0], p: [0.15, 0, -0.74], a: 26, y: 6, s: 1 }); const h = HAUT(50);
    M["rowing-appui"] = { ...tirer(P(inc, { m: [0.24, -h[1] * 0.56, -h[2] * 0.56], k: [0.6, -0.4, -1], u: [-0.5, 0.8, 0] }), P(inc, { m: [0.26, -0.26, 0.13], k: [0.6, -0.4, -1], u: [-0.5, 0.8, 0], l: [-2, -11] }), "Tire les coudes vers l'arrière", "Redescends en 2 secondes"), vue: [132, 16], mat: (J, S) => { const a = J.versBuste([0, -0.05, S.m.torse + 0.03]), b = J.versBuste([0, -0.44, S.m.torse + 0.02]); return [appuiPoitrine(J, S, { bas: -0.52, haut: -0.02, large: 0.24 }), cyl(a, [0, 0.03, a[2] + 0.05], 0.03, C.cadre), cyl(b, [0, 0.03, b[2]], 0.03, C.cadre), boite([0, 0.03, (a[2] + b[2]) / 2 + 0.02], null, [0.09, 0.05, 0.7], C.cadre), ...halteres(J)]; } }; }
  // Rowing inverse sous une table
  { const yt = 0.80, base = (hs) => { const L = 0.872 + 0.459, ta = [0, 0.075, 0], th = Math.asin((hs - ta[1]) / L); return { b: [0, ta[1] + 0.872 * Math.sin(th), ta[2] - 0.872 * Math.cos(th)], o: [-90 + th / D, 0, 0], p: [0.10, 0, 0], a: -38, y: 4, d: [0, 0], t: [10, 0], z: ta[2] - L * Math.cos(th) }; };
    const A = base(0.24), B = base(0.545), h = { monde: true, m: [0.27, yt, A.z + 0.0], u: [-1, 0, 0], k: [0.7, -0.6, -1], s: 1 };
    M["rowing-table"] = { ...tirer(P(A, h), P(B, h, { l: [-2, -10] }), "Tire la poitrine vers la table", "Redescends en 2 secondes"), vue: [118, 10], mat: () => [boite([0, yt + 0.005, A.z - 0.36], null, [1.15, 0.035, 0.74], C.bois, 0.01), ...[1, -1].flatMap((s) => [0.68].map((z) => boite([s * 0.52, yt / 2, A.z - z], null, [0.05, yt, 0.05], C.bois, 0.008))), ...[1, -1].map((s) => boite([s * 0.52, yt / 2, A.z - 0.05], null, [0.05, yt, 0.05], C.bois, 0.008))] }; }
  // Pull-over
  const po = P(DEB, { b: [0, 0.915, -0.10], p: [0.12, 0, -0.06], o: [22, 0, 0], d: [2, 0], t: [-8, 0], s: 1, n: 16, u: [-1, 0, 0] });
  M["pullover-poulie"] = { ...tirer(P(po, { e: [142, 6], f: [0, 1, -0.2] }), P(po, { e: [14, 6], o: [14, 0, 0], f: [0, 0, 1], l: [-6, -4] }), "Tire vers les cuisses, bras longs", "Remonte en 2 secondes"), vue: [128, 10], mat: (J) => { const b = barreCable(J, 0.26), q = [0, 2.08, 0.92]; return [...b.pieces, ...tirantPoulie(b.s, q, 2.25)]; } };
  const pm = (charge) => ({ ...tirer(P(ass, { o: [-6, 0, 0], e: [158, 6], n: 72, f: [-0.1, 0.4, -1], pr: 60 }), P(ass, { o: [-6, 0, 0], e: [20, 8], n: 74, f: [-0.1, 0.1, 1], pr: 60, l: [-6, -4] }), "Descends les coudes", "Remonte en 2 secondes"), vue: [122, 10],
    mat: (J, S) => { const pv = [0, J.buste.o[1] + 0.02, J.buste.o[2]], cc = mid(J.p.ForeArm_L, J.p.ForeArm_R), v = norm([0, cc[1] - pv[1], cc[2] - pv[2]]), k = 0.30, bar = aller(cc, v, 0.055); return [...siege(J), dossier(J, S, { bas: -0.42, haut: 0.0 }), ...[1, -1].flatMap((s) => [...tube([[s * 0.42, pv[1], pv[2]], [s * 0.42, bar[1], bar[2]]], 0.022, C.cadre), ...tube([[s * 0.42, pv[1], pv[2]], [s * 0.42, pv[1], pv[2] - 0.42]], 0.024, C.cadre), ...montant([s * 0.42, 0, pv[2] - 0.42], pv[1] + 0.03), ...(charge ? [disque([s * 0.50, pv[1] - v[1] * k, pv[2] - v[2] * k], [1, 0, 0], 0.16, 0.05), cyl([s * 0.44, pv[1], pv[2]], [s * 0.44, pv[1] - v[1] * k, pv[2] - v[2] * k], 0.018, C.cadre)] : [])]), ...rouleau(bar, 0.40, 0.038)]; } });
  M["pullover-machine"] = pm(false); M["pullover-charge"] = pm(true);
  // Tirage dos au sol
  { const b = P({ b: [0, 0.105, 0], o: [-90, 0, 0], p: [0.13, 0, 0.44], y: 6, d: [0, 0], t: [4, 0], s: 1 }), q = [0, 0.36, -1.75];
    M["tirage-dos-au-sol"] = { ...tirer(P(b, { m: [0.24, 0.60, 0.10], k: [0.8, -1, -0.2], u: [-1, 0, 0] }), P(b, { m: [0.26, 0.05, 0.15], k: [0.6, -1, -0.3], u: [-1, 0, 0], l: [-6, -6] }), "Tire les coudes vers les côtes", "Reviens en 2 secondes"), vue: [56, 26], mat: (J) => { const e = barreCable(J, 0.40); return [...e.pieces, ...tirantPoulie(e.s, q, 1.5), tapisSol(-0.75, 0.75)]; } }; }
}

/* ═════════ BRAS ═════════ */
{
  const deb = P(DEB, { d: [0, -2], t: [2, 0], s: 1 }), ass = { b: [0, 0.54, 0], p: [0.20, 0, 0.36], y: 14, o: [0, 0, 0], d: [0, 0], t: [4, 0], s: 1 };
  const LA = "Plie les coudes", LR = "Redescends en 2 secondes";
  const cu = (o, mat, vue = [44, 8], base = deb, e1 = [0, 7], e2 = [14, 7]) => ({ ...tirer(P(base, { e: e1, n: 10, f: [0, 0, 1], ...o }), P(base, { e: e2, n: 132, f: [0, 0, 1], ...o }), LA, LR), mat, vue });
  const sup = { u: [1, 0, 0] };
  M["curl-halteres"] = cu(sup, halteres);
  M["curl-barre"] = cu(sup, (J) => barreMains(J, { rayon: 0.16 }));
  M["curl-ez"] = cu({ u: [0.94, 0, 0.34] }, barreEZ);
  M["curl-marteau"] = cu({ pr: 0 }, halteres);
  { const c = cu({}, halteres); c.cles[0].p.pr = 0; c.cles[1].p.pr = -88; c.cles[1].l = "Plie et tourne la paume"; M["curl-rotation"] = c; }
  const bas = [0, 0.10, 0.44];
  M["curl-poulie"] = cu(sup, (J) => { const b = barreCable(J, 0.28); return [...b.pieces, ...tirantPoulie(b.s, bas, 1.5)]; }, [68, 8]);
  M["curl-corde"] = cu({ pr: 0 }, (J) => { const c = corde(J, bas); return [...c.pieces, ...tirantPoulie(c.s, bas, 1.5)]; }, [68, 8], deb, [0, 2], [14, 2]);
  const uni = { eD: [0, 12], nD: 14, fD: [0, 0, 1], prD: 0, sD: 0.25 };
  { const c = cu({ u: [1, 0, 0] }, (J) => { const q = [0.27, 0.10, 0.42], e = etrier(J.prise.G, q); return [...e.pieces, ...tirantPoulie(e.s, q, 1.5)]; }, [68, 8]); c.cles.forEach((k) => { k.p = P(k.p, uni); }); M["curl-poulie-unilateral"] = c; }
  M["curl-elastique"] = cu(sup, (J) => [elastique(J.prise.G.p, [0.12, 0.02, 0.02]), elastique(J.prise.D.p, [-0.12, 0.02, 0.02]), cyl([0.14, 0.012, 0.02], [-0.14, 0.012, 0.02], 0.0085, C.elastique)]);
  { const c = cu(sup, (J) => [elastique(J.prise.G.p, [0.12, 0.02, 0.02])]); c.cles.forEach((k) => { k.p = P(k.p, uni); }); M["curl-elastique-unilateral"] = c; }
  M["curl-incline"] = cu(sup, (J, S) => [...banc(J, S, { assise: true }), ...halteres(J)], [58, 10], { b: [0, 0.52, 0], p: [0.20, 0, 0.42], y: 10, o: [-38, 0, 0], d: [0, 0], t: [10, 0], s: 1 }, [-34, 8], [-26, 8]);
  { const cc = P(ass, { b: [0, 0.54, 0], o: [50, 0, 0], d: [14, 8], t: [-6, 0], p: [0.31, 0, 0.32], y: 26, eG: [70, -4], fG: [-0.35, 0.5, 1], uG: [1, 0, 0], mondeD: true, mD: [0.285, 0.60, 0.30], hD: [0.35, -0.25, 1], uD: [-1, 0, 0.35], kD: [1, 0.4, -0.4], sD: 0.12 });
    M["curl-concentration"] = { ...tirer(P(cc, { nG: 12 }), P(cc, { nG: 128 }), "Plie le coude", LR), mat: (J) => [...siege(J, { avant: 0.2 }), ...haltere(J.prise.G)], vue: [34, 12] }; }
  const pupitre = (charge) => { const base = P(ass, { o: [12, 0, 0], d: [2, 2], p: [0.22, 0, 0.30] }), c = cu(sup, null, [58, 12], base, [62, 1], [62, 1]);
    c.cles[0].p.n = 16; c.cles[1].p.n = 122;
    c.mat = (J) => { const a = mid(J.p.UpperArm_L, J.p.UpperArm_R), b = mid(J.p.ForeArm_L, J.p.ForeArm_R), v = norm(sub(b, a)), n = norm([0, -v[2], v[1]]), q = qAxe([1, 0, 0], Math.atan2(-v[1], v[2]) / D), m = aller(aller(a, v, 0.19), n, n[1] < 0 ? 0.075 : -0.075), pr = barreCable(J, 0.2), piv = b;
      return [...siege(J), boite(m, q, [0.52, 0.05, 0.24], C.mousse, 0.02), cyl(m, [0, 0.03, m[2] + 0.12], 0.035, C.cadre), ...pr.pieces, ...[1, -1].flatMap((s) => [...tube([aller(pr.s, [s, 0, 0], 0.27), [s * 0.31, b[1], b[2]]], 0.016, C.cadre), ...(charge ? [disque(aller(pr.s, [s, 0, 0], 0.33), [1, 0, 0], 0.11, 0.04)] : [])]), cyl([0.33, b[1], b[2]], [-0.33, b[1], b[2]], 0.02, C.cadre)]; }; return c; };
  M["curl-machine"] = pupitre(false); M["curl-machine-charge"] = pupitre(true);

  // Triceps
  const LT = "Tends les bras", LTR = "Remonte en 2 secondes";
  const pen = P(deb, { b: [0, 0.930, -0.09], o: [12, 0, 0], t: [0, 0] });
  const pd = (o, o2, mat, vue = [128, 8]) => ({ ...tirer(P(pen, { e: [10, 6], n: 112, f: [0, 0, 1], ...o }), P(pen, { e: [4, 6], n: 8, f: [0, 0, 1], ...o, ...o2 }), LT, LTR), mat, vue });
  const PT = [0, 2.08, 0.46];
  M["triceps-corde"] = pd({ pr: 0, e: [10, 3] }, { pr: 30, e: [4, 9] }, (J) => { const c = corde(J, PT); return [...c.pieces, ...tirantPoulie(c.s, PT, 2.25)]; });
  M["triceps-barre"] = pd({ u: [-1, 0, 0] }, {}, (J) => { const b = barreCable(J, 0.24); return [...b.pieces, ...tirantPoulie(b.s, PT, 2.25)]; });
  const tu = { eD: [6, 14], nD: 20, fD: [0, 0, 1], prD: 20, sD: 0.25 };
  M["triceps-unilateral"] = pd({ u: [-1, 0, 0], ...tu }, {}, (J) => { const q = [0.24, 2.08, 0.46], e = etrier(J.prise.G, q); return [...e.pieces, ...tirantPoulie(e.s, q, 2.25)]; }, [132, 8]);
  M["triceps-elastique-unilateral"] = pd({ u: [-1, 0, 0], ...tu }, {}, (J) => { const q = [0.22, 2.1, 0.40]; return [elastique(J.prise.G.p, q), ...montant([0.22, 0, 0.44], 2.15)]; }, [132, 8]);
  const nq = { o: [-3, 0, 0], h: [-0.62, 0.22, -0.75], u: [-0.75, 0, 0.62], s: 0.12 };
  M["triceps-nuque"] = { ...tirer(P(ass, nq, { m: [0.045, 0.24, -0.235], k: [0.35, 1, 0.5] }), P(ass, nq, { m: [0.045, 0.615, -0.02], k: [0.7, 0.2, 1] }), LT, "Descends derrière la nuque"), vue: [132, 8], mat: (J, S) => [...siege(J), dossier(J, S, { bas: -0.42, haut: -0.16 }), ...pendu(J, 1.2)] };
  { const b = P(JAMBES_BANC, { b: [0, 0.555, 0], o: [-90, 0, 0], d: [0, 0], t: [4, 0], s: 1, u: [-1, 0, 0] });
    M["barre-front"] = { ...descendre(P(b, { e: [98, 2], n: 10, f: [0, 1, 0] }), P(b, { e: [104, 2], n: 108, f: [0, 1, 0] }), "Descends vers le front", LT), vue: [72, 16], mat: (J, S) => [...banc(J, S), ...barreEZ(J)] }; }
  const mt = (charge) => ({ ...tirer(P(ass, { o: [0, 0, 0], e: [46, 3], n: 112, f: [0, 1, 0.6], pr: 0 }), P(ass, { o: [0, 0, 0], e: [42, 3], n: 10, f: [0, 1, 0.6], pr: 0 }), LT, LTR), vue: [118, 10],
    mat: (J, S) => { const b = mid(J.p.ForeArm_L, J.p.ForeArm_R); return [...siege(J), dossier(J, S, { bas: -0.42, haut: -0.02 }), boite(add(b, [0, -0.065, -0.03]), qAxe([1, 0, 0], 46), [0.52, 0.05, 0.20], C.mousse, 0.02), cyl(add(b, [0, -0.08, 0]), [0, 0.03, b[2] + 0.02], 0.035, C.cadre), ...[1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"], c = J.p["ForeArm_" + (s > 0 ? "L" : "R")]; return [cyl(aller(pr.p, pr.axe, 0.06), aller(pr.p, pr.axe, -0.07), 0.016, C.mousse), ...tube([aller(pr.p, pr.axe, -0.07), [s * 0.31, pr.p[1], pr.p[2]], [s * 0.31, c[1], c[2]]], 0.015, C.cadre), ...(charge ? [disque([s * 0.36, pr.p[1], pr.p[2]], [1, 0, 0], 0.11, 0.04)] : [])]; }), cyl([0.33, b[1], b[2]], [-0.33, b[1], b[2]], 0.02, C.cadre)]; } });
  M["triceps-machine"] = mt(false); M["triceps-machine-charge"] = mt(true);
  { const k = P(DEB, { b: [0, 0.90, -0.24], o: [62, 0, 0], d: [-2, 0], t: [-22, 0], p: [0.12, 0, -0.06], s: 1 });
    const poses = [P(k, { e: [-2, 5], n: 86, f: [0, 0, 1], pr: 0 }), P(k, { e: [-6, 5], n: 6, f: [0, 0, 1], pr: 0 })];
    M["kickback-poulie"] = { ...tirer(...poses, "Tends vers l'arrière", "Plie en 2 secondes"), vue: [112, 12], mat: (J) => { return ["G", "D"].flatMap((c, i) => { const q = [i ? -0.30 : 0.30, 0.66, 0.88], e = etrier(J.prise[c], q); return [...e.pieces, ...tirantPoulie(e.s, q, 1.6, [0, 0, -1])]; }); } };
    M["kickback-halteres"] = { ...tirer(...poses, "Tends vers l'arrière", "Plie en 2 secondes"), vue: [112, 12], mat: halteres }; }
  // Dips
  const dips = (yb, o = {}) => { const h = { monde: true, m: [0.265, yb, 0], u: [0, 0, 1], k: [0.45, 0, -1], s: 1, c: [16, 3, 0], g: 66, a: 25, t: [-4, 0], ...o };
    return descendre(P(h, { b: [0, yb + 0.548 - 0.455, -0.02], o: [5, 0, 0] }), P(h, { b: [0, yb + 0.548 - 0.455 - 0.265, -0.19], o: [27, 0, 0], d: [2, 2] }), "Descends en 2 secondes", "Pousse vers le haut"); };
  const paralleles = (yb) => [1, -1].flatMap((s) => [cyl([s * 0.265, yb, 0.22], [s * 0.265, yb, -0.42], 0.0175), boite([s * 0.265, yb / 2, 0.24], null, [0.06, yb, 0.06], C.cadre, 0.012), boite([s * 0.265, 0.02, 0.05], null, [0.09, 0.04, 0.6], C.cadre, 0.012)]);
  M["dips"] = { ...dips(1.18), mat: () => paralleles(1.18), vue: [128, 8] };
  M["dips-leste"] = { ...dips(1.18), vue: [128, 8], mat: (J) => { const b = add(J.p.Pelvis, [0, -0.38, 0.17]); return [...paralleles(1.18), disque(b, [0.2, 0, 1], 0.15, 0.045), cyl(add(J.p.Pelvis, [0.12, 0.03, 0.09]), add(b, [0, 0.14, 0]), 0.006), cyl(add(J.p.Pelvis, [-0.12, 0.03, 0.09]), add(b, [0, 0.14, 0]), 0.006)]; } };
  M["dips-assistes"] = { ...dips(1.18, { c: [52, 5, 0], g: 108 }), vue: [120, 8], mat: (J) => { const g = mid(J.p.Shin_L, J.p.Shin_R), y = g[1] - 0.085; return [...paralleles(1.18), boite([0, y, g[2] - 0.09], null, [0.40, 0.06, 0.32], C.mousse, 0.022), ...tube([[0, y - 0.03, g[2] - 0.08], [0, y - 0.03, 0.55]], 0.025, C.cadre), ...montant([0, 0, 0.55], 1.6)]; } };
  { const y = 0.45, h = { monde: true, m: [0.23, y + 0.012, -0.02], h: [0.12, -0.25, 1], u: [-1, 0, 0.12], k: [0.2, 0, -1], s: 0.35, t: [0, 0], o: [2, 0, 0] };
    const db = (py, mat) => ({ ...descendre(P(h, { b: [0, 0.520, 0.13], p: [0.10, 0, 0.62], y: 4 }), P(h, { b: [0, 0.285, 0.15], p: [0.10, 0, 0.62], y: 4, o: [-2, 0, 0] }), "Descends les hanches, dos près du banc", "Pousse dans les mains"), mat, vue: [118, 10] });
    M["dips-banc"] = db(0, () => [boite([0, y - 0.035, -0.13], null, [1.05, 0.07, 0.30], C.mousse, 0.022), ...[1, -1].map((s) => boite([s * 0.38, y / 2 - 0.04, -0.13], null, [0.06, y - 0.08, 0.24], C.cadre))]);
    M["dips-chaise"] = db(0, () => [boite([0, y - 0.02, -0.20], null, [0.56, 0.04, 0.44], C.bois, 0.01), ...[1, -1].flatMap((s) => [-0.38, -0.02].map((z) => boite([s * 0.25, y / 2 - 0.02, z], null, [0.04, y - 0.04, 0.04], C.bois, 0.006))), boite([0, y + 0.36, -0.40], null, [0.52, 0.16, 0.03], C.bois, 0.01), ...[1, -1].map((s) => boite([s * 0.24, y + 0.2, -0.40], null, [0.035, 0.45, 0.03], C.bois, 0.006))]); }
  { const as = P(ass, { o: [4, 0, 0], k: [0.35, 0, -1], u: [0, 0, 1] });
    M["dips-machine"] = { ...tirer(P(as, { m: [0.27, -0.27, 0.10] }), P(as, { m: [0.26, -0.565, 0.10], l: [-4, 0] }), "Pousse vers le bas", LTR), vue: [124, 10], mat: (J, S) => [...siege(J), dossier(J, S, { bas: -0.42, haut: 0.0 }), ...[1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"]; return [cyl(aller(pr.p, [0, 0, 1], 0.08), aller(pr.p, [0, 0, 1], -0.08), 0.017, C.mousse), ...tube([aller(pr.p, [0, 0, 1], -0.08), [s * 0.31, 0.95, -0.42]], 0.02, C.cadre), ...montant([s * 0.31, 0, -0.42], 0.98)]; }), cyl([0.31, 0.95, -0.42], [-0.31, 0.95, -0.42], 0.03, C.cadre)] }; }
}

/* ═════════ JAMBES : squats ═════════ */
const zBarre = (J, pt) => J.versBuste(pt)[2];
{
  const LARGE = { p: [0.165, 0, -0.065], y: 18 };
  const sq = (haut, bas, o = {}) => descendre(P(LARGE, haut), P(LARGE, bas), "Descends en 2 secondes", "Pousse le sol", o);
  const H0 = { b: [0, 0.930, 0], o: [3, 0, 0], d: [0, 0], t: [-2, 0] };
  const B = (y, lean, o = {}) => ({ b: [0, y, -0.2], o: [lean, 0, 0], d: [-3, -2], t: [-lean * 0.32, 0], ...o });
  // Barre haute : posee sur les trapezes ; barre basse : sur l'arriere des epaules.
  const HB = [0, 0.050, -0.118], LB = [0, 0.012, -0.138];
  const mainsBarre = (pt, x = 0.36) => ({ m: [x, pt[1] + 0.004, pt[2]], k: [0.25, -1, -0.45], u: [-1, 0, 0], s: 0.9 });
  const surDos = (pt, o) => (J) => barre(J.versBuste(add(pt, [0.3, 0, 0])), J.versBuste(add(pt, [-0.3, 0, 0])), o);
  const dos = (pt, y, lean, o = {}, x, mat = surDos(pt), vue = [48, 10]) => ({ ...sq(P(H0, mainsBarre(pt, x)), P(B(y, lean), mainsBarre(pt, x)), o), eq: (J) => zBarre(J, pt), mat, vue });
  M["squat-barre"] = dos(HB, 0.440, 38);
  M["squat-barre-basse"] = dos(LB, 0.435, 48, {}, 0.40);
  M["squat-pause"] = dos(LB, 0.435, 48, { pause: 1.6 }, 0.40);
  M["squat-tempo"] = dos(HB, 0.440, 38, { descente: 3.8, pause: 0.6 });
  M["squat-box"] = dos(LB, 0.505, 46, { pause: 0.9 }, 0.40, (J) => [...surDos(LB)(J), caisse([0, 0.188, J.p.Pelvis[2] - 0.03 < -0.2 ? -0.38 : -0.38], [0.46, 0.376, 0.36], C.bois)], [58, 10]);
  M["squat-smith"] = dos(HB, 0.450, 24, {}, 0.36, (J) => [...surDos(HB, { demi: 0.74 })(J), ...rails(0, 0.70, 2.0)]);
  M["squat-smith"].cles.forEach((c) => { c.p.p = [0.165, 0, 0.06]; });
  const FR = [0, 0.045, 0.098]; // posee sur l'avant des epaules
  const rack = { mG: [-0.135, 0.075, 0.105], mD: [-0.135, 0.070, 0.105], kG: [0.25, 0.30, 1], kD: [0.25, -0.12, 1], h: [-0.75, 0.05, -0.6], u: [0.6, 0, -0.75], s: 0.35 };
  M["squat-avant"] = { ...sq(P(H0, rack), P(B(0.425, 22), rack)), eq: (J) => zBarre(J, FR), mat: surDos(FR), vue: [42, 8] };
  const gob = { m: [0.055, -0.10, 0.225], k: [0.35, -1, 0.1], h: [0.1, 1, 0.12], u: [0.9, 0, -0.5], s: 0.35 };
  const matGob = (J) => { const m = mid(J.prise.G.p, J.prise.D.p), y = J.dirBuste([0, 1, 0]); return haltereVertical(aller(m, y, -0.075), y, 1.25); };
  const cdg = (charge) => (J) => { const g = gravite(J, charge); return g; };
  M["squat-goblet"] = { ...sq(P(H0, gob), P(B(0.420, 22), gob)), eq: cdg(0.25), mat: matGob, vue: [42, 8] };
  M["squat-goblet-banc"] = { ...sq(P(H0, gob), P(B(0.545, 26), gob), { pause: 0.6 }), eq: cdg(0.25), vue: [58, 10], mat: (J) => [...matGob(J), boite([0, 0.415, -0.42], null, [0.9, 0.065, 0.28], C.mousse, 0.022), ...[1, -1].map((s) => boite([s * 0.33, 0.19, -0.42], null, [0.06, 0.38, 0.22], C.cadre))] };
  const devant = { m: [0.10, -0.12, 0.42], k: [0.8, -1, 0], u: [0, 1, 0.2], s: 0.1 }, long = { m: [0.27, -0.56, 0.05], k: [0.3, 0, -1], u: [0, 0, 1], s: 0.2 };
  M["squat"] = { ...sq(P(H0, long), P(B(0.435, 30), devant)), eq: cdg(0), mat: () => [], vue: [44, 8] };
  M["squat-tempo-pdc"] = { ...sq(P(H0, long), P(B(0.435, 30), devant), { descente: 3.8, pause: 0.8 }), eq: cdg(0), mat: () => [], vue: [44, 8] };
  M["squat-saute"] = { cles: [{ p: P(LARGE, B(0.56, 32), { e: [-38, 12], n: 24, f: [0, 0, 1], pr: 0 }), d: 0.42, h: 0.12, l: "Amortis genoux souples" }, { p: P(LARGE, H0, { b: [0, 0.905, 0], o: [2, 0, 0], a: 42, e: [70, 10], n: 30, f: [0, 0, 1], pr: 0 }), d: 0.26, h: 0, l: "Saute" }, { p: P(LARGE, H0, { b: [0, 1.17, 0], o: [0, 0, 0], p: [0.15, 0.20, -0.065], a: 48, e: [105, 12], n: 28, f: [0, 0, 1], pr: 0 }), d: 0.24, h: 0.02, l: "Saute" }, { p: P(LARGE, H0, { b: [0, 0.905, 0], o: [4, 0, 0], a: 34, e: [50, 12], n: 28, f: [0, 0, 1], pr: 0 }), d: 0.24, h: 0, l: "Amortis genoux souples" }], eq: cdg(0), mat: () => [], vue: [44, 8] };
  M["box-jump"] = (() => { const hb = 0.42, zc = 0.72; const arm = (e, n = 26) => ({ e, n, f: [0, 0, 1], pr: 0 }); const f = (y, z, a = 0) => ({ p: [0.13, y, z], a, y: 6 });
    return { cles: [{ p: P(H0, f(0, -0.065), { b: [0, 0.930, -0.05] }, arm([0, 9])), d: 1.0, h: 0.4, l: "Redescends en marchant" }, { p: P(f(0, -0.065), { b: [0, 0.60, -0.24], o: [38, 0, 0], t: [-14, 0], d: [0, 0] }, arm([-42, 12])), d: 0.55, h: 0.08, l: "Prends ton élan" }, { p: P(f(0, -0.065, 46), { b: [0, 0.93, 0.05], o: [10, 0, 0], d: [0, 0], t: [-2, 0] }, arm([95, 10])), d: 0.24, h: 0, l: "Saute" }, { p: P(f(0.52, 0.42, 14), { b: [0, 1.20, 0.40], o: [24, 0, 0], d: [4, 0], t: [-6, 0] }, arm([95, 10])), d: 0.26, h: 0, l: "Saute" }, { p: P(f(hb, zc), { b: [0, hb + 0.56, zc - 0.17], o: [36, 0, 0], d: [0, 0], t: [-12, 0] }, arm([70, 12])), d: 0.24, h: 0.15, l: "Atterris en souplesse" }, { p: P(f(hb, zc), { b: [0, hb + 0.932, zc + 0.01], o: [0, 0, 0], d: [0, 0], t: [0, 0] }, arm([0, 9])), d: 0.7, h: 0.5, l: "Redresse-toi" }, { p: P({ pG: [0.13, 0, -0.065], pD: [0.13, hb, zc - 0.08], aD: 20, y: 6 }, { b: [0, 0.90, 0.12], o: [16, 0, 0], d: [0, 0], t: [-4, 0] }, arm([10, 12])), d: 1.0, h: 0, l: "Redescends en marchant" }], mat: () => [caisse([0, hb / 2, zc + 0.10], [0.62, hb, 0.50], C.bois)], vue: [66, 10] }; })();
  // Hack squat, pendulum, V squat : dos calé, le chariot suit le dos.
  const machSq = (inc, y0, y1, lean0, lean1, zp, mat, vue = [58, 10], x = 0.15) => { const pl = { p: [x, 0.10, zp], a: 0, y: 14, plaque: false, m: [0.25, 0.03, 0.245], k: [0.45, -1, 0], u: [0, 1, 0.3], s: 1, d: [0, 0], t: [2, 0] };
    return { ...descendre(P(pl, { b: [0, y0, inc[0]], o: [lean0, 0, 0] }), P(pl, { b: [0, y1, inc[1]], o: [lean1, 0, 0] }), "Descends en 2 secondes", "Pousse la plateforme"), mat, vue }; };
  const chariot = (J, S) => [dossier(J, S, { bas: -0.46, haut: 0.10, large: 0.36, e: 0.07 }), ...[1, -1].flatMap((s) => [boite(J.versBuste([s * 0.145, 0.115, 0.0]), J.buste.q, [0.10, 0.07, 0.24], C.mousse, 0.025), ...tube([J.versBuste([s * 0.19, 0.115, 0.10]), aller(J.prise[s > 0 ? "G" : "D"].p, J.prise[s > 0 ? "G" : "D"].axe, 0.075)], 0.0155), cyl(aller(J.prise[s > 0 ? "G" : "D"].p, J.prise[s > 0 ? "G" : "D"].axe, 0.07), aller(J.prise[s > 0 ? "G" : "D"].p, J.prise[s > 0 ? "G" : "D"].axe, -0.07), 0.0165, C.mousse)])];
  const plateau = (z, inc = -12) => [boite([0, 0.055, z + 0.06], qAxe([1, 0, 0], 0), [0.72, 0.09, 0.46], C.cadre, 0.012)];
  M["hack-squat"] = machSq([-0.24, -0.50 + 0.0], 1.01, 0.545, -26, -26, 0.10, (J, S) => { const a = J.versBuste([0, 0.1, -0.23]), dirR = norm([0, Math.cos(26 * D), -Math.sin(26 * D) * 1]); return [...chariot(J, S), ...plateau(0.10), ...[1, -1].flatMap((s) => [cyl([s * 0.24, 0.10, 0.06 - 0.02], [s * 0.24, 0.10 + 1.75 * Math.cos(28 * D), 0.04 - 1.75 * Math.sin(28 * D)], 0.02), disque(J.versBuste([s * 0.31, 0.02, -0.20]), J.dirBuste([1, 0, 0]), 0.17, 0.06)]), ...montant([0, 0, -0.86], 1.55)]; });
  { const c = M["hack-squat"].cles, dz = (y) => 0.04 - (y - 0.10) * Math.tan(28 * D) + 0.21; c[0].p.b = [0, 0.985, dz(0.985) + 0.02]; c[1].p.b = [0, 0.56, dz(0.56) + 0.02 - 0.03]; c.forEach((k) => { k.p.p = [0.15, 0.10, 0.12]; }); }
  M["pendulum-squat"] = machSq([-0.10, -0.36], 0.985, 0.525, -6, -20, 0.02, (J, S) => { const pv = [0, 2.05, -0.75], h = J.versBuste([0, 0.02, -0.17]); return [...chariot(J, S), ...plateau(0.02), ...tube([J.versBuste([0, -0.40, -0.17]), h, pv], 0.03, C.cadre), ...montant([0, 0, -0.80], 2.08), ...[1, -1].map((s) => disque(aller(pv, norm(sub(h, pv)), -0.25), [1, 0, 0], 0.18, 0.12)), cyl(pv, aller(pv, norm(sub(h, pv)), -0.28), 0.025, C.cadre)]; });
  M["v-squat"] = machSq([-0.08, -0.33], 0.990, 0.50, 6, 20, 0.0, (J, S) => { const h = J.versBuste([0, 0.05, -0.17]), pv = [0, 0.95, -1.25]; return [...chariot(J, S), ...plateau(0.0), ...[1, -1].flatMap((s) => [...tube([J.versBuste([s * 0.16, 0.05, -0.17]), [s * 0.30, pv[1], pv[2]]], 0.022, C.cadre), ...montant([s * 0.30, 0, pv[2]], 1.0), disque(aller(J.versBuste([s * 0.36, 0.05, -0.30]), [0, 0, 0], 0), [1, 0, 0], 0.17, 0.05)])]; });
  { const pl = { p: [0.19, 0.12, -0.065], y: 18, m: [0.24, -0.30, 0.42], u: [0, 1, 0.2], k: [0.4, -1, -0.4], s: 1 };
    M["belt-squat"] = { ...descendre(P(pl, { b: [0, 1.045, -0.04], o: [6, 0, 0], d: [0, 0], t: [-3, 0], monde: true, m: [0.24, 1.22, 0.40] }), P(pl, { b: [0, 0.56, -0.25], o: [26, 0, 0], d: [-2, 0], t: [-8, 0], monde: true, m: [0.24, 1.02, 0.40] }), "Descends en 2 secondes", "Pousse le sol"), vue: [52, 10], mat: (J) => { const b = J.p.Pelvis, g = [0, 0.10, b[2] + 0.02]; return [boite([0, 0.055, 0.02], null, [0.95, 0.11, 0.52], C.cadre, 0.012), ...["G", "D"].map((c) => { const q = J.prise[c]; return cyl(aller(q.p, q.axe, 0.09), aller(q.p, q.axe, -0.09), 0.017, C.mousse); }), ...[1, -1].flatMap((s) => [cyl([s * 0.24, 1.36, 0.46], [s * 0.24, 0.05, 0.46], 0.02, C.cadre), cyl(add(b, [s * 0.15, 0.03, 0.10]), [s * 0.03, b[1] - 0.26, b[2] + 0.12], 0.011, C.mousse)]), cyl([0, b[1] - 0.26, b[2] + 0.12], [0, 0.11, b[2] + 0.12], 0.006), ...[1, -1].map((s) => cyl(add(b, [s * 0.15, 0.03, 0.10]), add(b, [s * 0.165, 0.035, -0.06]), 0.016, C.mousse))]; } }; }
  { const chaise = { b: [0, 0.515, 0], o: [0, 0, 0], d: [0, 0], t: [0, 0], p: [0.12, 0, 0.43], y: 5, e: [38, 8], n: 48, f: [0, 0, 1], pr: 70, s: 0.05 };
    M["chaise-mur"] = { ...tenir(chaise, P(chaise, { b: [0, 0.518, 0] }), "Tiens, cuisses à l'horizontale", "Respire calmement"), vue: [58, 8], mat: () => [mur(-0.145, 1)] }; }

  /* ───────── Presses ───────── */
  // 45° : dos incline, plateau qui coulisse a 45°.
  const presse45 = (y0, k1, k2, x = 0.155, o = {}) => { const base = { b: [0, 0.42, 0], o: [-46, 0, 0], d: [2, 0], t: [10, 0], y: 8, plaque: true, monde: true, m: [0.27, 0.40, 0.05], u: [0, 0, 1], k: [0.5, 0, -1], s: 1, genou: [0.28, 1, -0.4] };
    const pt = (k) => { const dv = [0, Math.sin(45 * D), Math.cos(45 * D)]; return [x, 0.42 + dv[1] * k + 0.02, dv[2] * k]; };
    return [P(base, { p: pt(k1), a: -135 + 90 + 0 }), P(base, { p: pt(k2), a: -45 })]; };
  const plat45 = (J) => { const s = mid(J.pied.G.sol, J.pied.D.sol), n = J.pied.G.n, av = J.pied.G.z, c = aller(aller(s, n, -0.03), av, 0.07); const dv = [0, Math.SQRT1_2, Math.SQRT1_2]; return [boite(c, J.pied.G.q ? qAxe([1, 0, 0], -45) : null, [0.62, 0.05, 0.46], C.cadre, 0.012), ...[1, -1].flatMap((q) => [cyl(add([q * 0.36, 0.10, 0.10], mul(dv, 0.15)), add([q * 0.36, 0.10, 0.10], mul(dv, 1.75)), 0.022), cyl(aller(c, [q, 0, 0], 0.30), aller(c, [q, 0, 0], 0.50), 0.02), disque(aller(c, [q, 0, 0], 0.43), [1, 0, 0], 0.18, 0.06)]), cyl([0.36, 0.05, 1.34], [-0.36, 0.05, 1.34], 0.03, C.cadre), ...[1, -1].map((q) => cyl([q * 0.36, 0.05, 1.34], [q * 0.36, 1.33, 1.33], 0.025, C.cadre))]; };
  const siege45 = (J, S) => [dossier(J, S, { bas: -0.44, haut: 0.16, large: 0.36, e: 0.07 }), boite(add(J.p.Pelvis, [0, -0.135, 0.06]), qAxe([1, 0, 0], -14), [0.36, 0.065, 0.32], C.mousse, 0.022), boite([0, 0.13, -0.10], null, [0.5, 0.06, 0.6], C.cadre, 0.012), ...["G", "D"].map((c) => cyl(aller(J.prise[c].p, J.prise[c].axe, 0.08), aller(J.prise[c].p, J.prise[c].axe, -0.10), 0.0165, C.mousse))];
  { const [h, b] = presse45(0, 0.84, 0.50); M["presse-inclinee"] = { ...descendre(h, b, "Descends en 2 secondes", "Pousse sans verrouiller"), mat: (J, S) => [...siege45(J, S), ...plat45(J)], vue: [66, 10] }; }
  // Horizontale : le siege recule, plateau fixe.
  const horiz = (z, y = 0.62) => ({ b: [0, 0.50, -z], o: [-34, 0, 0], d: [2, 0], t: [8, 0], p: [0.155, y, 0.12], a: -86, y: 8, plaque: true, genou: [0.22, 1, 0], m: [0.29, -0.40, 0.20], u: [0, 0.5, 1], k: [0.6, 0, -1], s: 1 });
  const machP = (J, S) => [dossier(J, S, { bas: -0.44, haut: 0.14, large: 0.36, e: 0.07 }), boite(add(J.p.Pelvis, [0, -0.135, 0.05]), qAxe([1, 0, 0], -6), [0.36, 0.065, 0.32], C.mousse, 0.022), boite([0, 0.665, 0.145], null, [0.62, 0.62, 0.045], C.cadre, 0.012), ...[1, -1].map((s) => boite([s * 0.24, 0.18, 0.17], null, [0.06, 0.36, 0.06], C.cadre)), boite([0, 0.10, -0.55], null, [0.12, 0.08, 1.5], C.cadre, 0.012), boite([J.p.Pelvis[0], 0.23, J.p.Pelvis[2]], null, [0.12, 0.22, 0.16], C.cadre, 0.012), ...["G", "D"].map((c) => cyl(aller(J.prise[c].p, J.prise[c].axe, 0.08), aller(J.prise[c].p, J.prise[c].axe, -0.10), 0.0165, C.mousse))];
  M["presse-cuisses"] = { ...descendre(horiz(0.74), horiz(0.40), "Reviens en 2 secondes", "Pousse sans verrouiller"), mat: machP, vue: [64, 10] };
  {
    // Mollets a la presse : l'avant-pied reste sur le plateau, la cheville seule travaille.
    const pose = (ang) => { const q = horiz(0.0, 0), av = [0.155, 0.72, 0.12]; const r = (v, a) => { const c = Math.cos(a * D), s = Math.sin(a * D); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; }; const piv = r([0, 0, 0.118], ang), p = [av[0], av[1] - piv[1], av[2] - piv[2]]; const ch = add(p, r([0, 0.072, 0], ang)); return P(q, { b: [0, 0.50, ch[2] - Math.sqrt(0.872 ** 2 - (ch[1] - 0.50) ** 2 - 0.05 ** 2)], p, a: ang }); };
    M["mollets-presse"] = { ...tirer(pose(-104), pose(-52), "Pousse sur la pointe des pieds", "Reviens en 2 secondes", { pause: 0.7 }), mat: machP, vue: [100, 8] }; }
}
import { centreGravite } from "./squelette.js";
function gravite(J, charge) { return centreGravite(J, charge)[2]; }

/* ═════════ CHARNIERE DE HANCHE ═════════ */
{
  /** Bras tendus vers une charge de hauteur `yc` : la hanche se place toute seule (champ `tendu`). */
  const sdt = (yc, lean, o = {}) => ({ p: [0.12, 0, -0.065], y: 10, b: [0, 0.8, -0.2], o: [lean, 0, 0], d: [-2, -1], t: [-lean * 0.30, 0], monde: true, m: [0.255, yc, 0.02], u: [-1, 0, 0], k: [0.5, 0, -1], s: 1, ...o });
  const HAUTB = 0.785;
  const ch = (bas, haut, o) => { const M0 = tirer(bas, haut, o?.lA || "Pousse le sol, dos plat", o?.lR || "Redescends en 2 secondes", { aller: 0.75, retour: 1.15, ...o });
    if (bas.m[1] > 0.45) return M0;
    // Les genoux s'effacent avant le passage de la barre, a la montee comme a la descente.
    const pas = P(bas, { m: [bas.m[0], bas.p[1] + 0.47, 0.062], o: [bas.o[0] + 4, 0, 0] }), [a, b] = M0.cles;
    return { cles: [a, { p: pas, d: 0.7, h: 0, l: b.l }, b, { p: pas, d: 1.1, h: 0, l: a.l }] }; };
  const des = (haut, bas, o) => descendre(haut, bas, o?.lD || "Recule les hanches, dos plat", o?.lA || "Ramène les hanches", { descente: 2.3, ...o });
  const T = { tendu: 0.03 };
  M["souleve-de-terre"] = { ...ch(sdt(0.205, 57), sdt(HAUTB, 0, { m: [0.255, HAUTB, 0.045] })), ...T, mat: (J) => barreMains(J, { rayon: 0.2 }), vue: [118, 10] };
  M["souleve-pause"] = { ...ch(sdt(0.205, 57), sdt(HAUTB, 0, { m: [0.255, HAUTB, 0.045] })), ...T, mat: (J) => barreMains(J, { rayon: 0.2 }), vue: [118, 10] };
  M["souleve-pause"].cles.splice(1, 0, { p: sdt(0.36, 60, { m: [0.255, 0.36, 0.045] }), d: 0.7, h: 1.0, l: "Pause sous le genou" });
  { const pl = (y) => ({ p: [0.12, y, -0.065] }); M["souleve-deficit"] = { ...ch(sdt(0.205, 62, pl(0.07)), sdt(HAUTB + 0.07, 0, { ...pl(0.07), m: [0.255, HAUTB + 0.07, 0.045] })), ...T, mat: (J) => [...barreMains(J, { rayon: 0.2 }), caisse([0, 0.035, 0.0], [0.62, 0.07, 0.42], C.bois)], vue: [118, 10] }; }
  const blocs = (h) => [1, -1].map((s) => caisse([s * 0.585, h / 2, 0.02], [0.20, h, 0.36], C.bois));
  M["souleve-blocs"] = { ...ch(sdt(0.33, 52), sdt(HAUTB, 0, { m: [0.255, HAUTB, 0.045] })), ...T, mat: (J) => [...barreMains(J, { rayon: 0.2 }), ...blocs(0.13)], vue: [118, 10] };
  M["rack-pull"] = { ...ch(sdt(0.50, 40), sdt(HAUTB, 0, { m: [0.255, HAUTB, 0.045] })), ...T, vue: [118, 10], mat: (J) => [...barreMains(J, { rayon: 0.2 }), ...[1, -1].flatMap((s) => [boite([s * 0.45, 0.85, -0.30], null, [0.06, 1.7, 0.06], C.cadre, 0.01), boite([s * 0.45, 0.85, 0.36], null, [0.06, 1.7, 0.06], C.cadre, 0.01), cyl([s * 0.45, 0.475, -0.30], [s * 0.45, 0.475, 0.36], 0.013)])] };
  { const su = { p: [0.36, 0, -0.035], y: 38 }; M["souleve-sumo"] = { ...ch(sdt(0.205, 42, { ...su, m: [0.175, 0.205, 0.02] }), sdt(0.735, 0, { ...su, m: [0.175, 0.735, 0.05] })), ...T, mat: (J) => barreMains(J, { rayon: 0.2 }), vue: [32, 10] }; }
  { const tb = { m: [0.29, 0.235, 0.0], u: [0, 0, 1] }; M["souleve-trap-bar"] = { ...ch(sdt(0.235, 44, tb), sdt(0.795, 0, { ...tb, m: [0.29, 0.795, 0.0] })), tendu: 0.0, vue: [56, 10], mat: (J) => { const y = (J.prise.G.p[1] + J.prise.D.p[1]) / 2, z = (J.prise.G.p[2] + J.prise.D.p[2]) / 2; const hx = [[0.32, 0.33], [0.52, 0], [0.32, -0.33], [-0.32, -0.33], [-0.52, 0], [-0.32, 0.33], [0.32, 0.33]].map(([x, d]) => [x, y - 0.03, z + d]); return [...tube(hx, 0.016), ...[1, -1].flatMap((s) => [cyl([s * 0.29, y, z + 0.075], [s * 0.29, y, z - 0.075], 0.0155), ...[1, -1].map((q) => cyl([s * 0.29, y, z + q * 0.075], [s * 0.32, y - 0.03, z + q * 0.33], 0.011)), cyl([s * 0.52, y - 0.03, z], [s * 0.76, y - 0.03, z], 0.022), disque([s * 0.60, y - 0.03, z], [1, 0, 0], 0.2, 0.045), disque([s * 0.645, y - 0.03, z], [1, 0, 0], 0.16, 0.035), cyl([s * 0.623, y - 0.03, z], [s * 0.626, y - 0.03, z], 0.1, C.or)])]; } }; }
  // Roumain : genoux presque fixes
  const r1 = sdt(HAUTB, 0, { m: [0.255, HAUTB, 0.045] }), r2 = sdt(0.435, 68, { m: [0.255, 0.435, 0.03] });
  M["souleve-roumain"] = { ...des(r1, r2), ...T, mat: (J) => barreMains(J, { rayon: 0.2 }), vue: [118, 10] };
  M["souleve-roumain-smith"] = { ...des(r1, r2), ...T, mat: (J) => [...barreMains(J, { demi: 0.74 }), ...rails(J.prise.G.p[2], 0.70, 1.9)], vue: [118, 10] };
  const hh = { u: [-1, 0, 0.25] };
  M["souleve-roumain-halteres"] = { ...des(P(r1, hh, { m: [0.20, HAUTB + 0.01, 0.085] }), P(r2, hh, { m: [0.18, 0.435, 0.035] })), ...T, mat: halteres, vue: [118, 10] };
  M["souleve-roumain-elastique"] = { ...des(P(r1, { m: [0.20, HAUTB + 0.01, 0.08] }), P(r2, { m: [0.18, 0.44, 0.03] })), ...T, mat: (J) => [elastique(J.prise.G.p, [0.12, 0.02, 0.02]), elastique(J.prise.D.p, [-0.12, 0.02, 0.02]), cyl([0.14, 0.012, 0.02], [-0.14, 0.012, 0.02], 0.0085, C.elastique)], vue: [118, 10] };
  { const u1 = P(r1, { m: [0.20, HAUTB + 0.01, 0.08], p: undefined, pG: [0.075, 0, -0.065], yG: 4, cD: [-4, 3, 0], gD: 18, aD: 10 }), u2 = P(u1, { b: [0, 0.83, -0.2], o: [70, 0, 0], t: [-20, 0], m: [0.17, 0.46, 0.03], cD: [-4, 2, 0], gD: 12, aD: 20 }); delete u1.p; delete u2.p;
    M["souleve-roumain-unilateral"] = { ...des(u1, u2), ...T, mat: (J) => [elastique(J.prise.G.p, [0.09, 0.02, 0.02]), elastique(J.prise.D.p, [0.05, 0.02, 0.02])], vue: [112, 10] }; }
  M["souleve-machine"] = { ...ch(sdt(0.30, 48, { m: [0.29, 0.30, 0.0], u: [0, 0, 1] }), sdt(0.795, 0, { m: [0.29, 0.795, 0.02], u: [0, 0, 1] })), tendu: 0.0, vue: [118, 10], mat: (J) => [1, -1].flatMap((s) => { const pr = J.prise[s > 0 ? "G" : "D"], pv = [s * 0.40, 0.42, -1.05]; return [cyl(aller(pr.p, pr.axe, 0.08), aller(pr.p, pr.axe, -0.08), 0.0165, C.mousse), ...tube([aller(pr.p, pr.axe, 0.08), [s * 0.40, pr.p[1], pr.p[2] + 0.10], pv], 0.022, C.cadre), ...montant([s * 0.40, 0, -1.05], 0.46), disque([s * 0.47, pr.p[1], pr.p[2] + 0.10], [1, 0, 0], 0.18, 0.05)]; }) };
  // Good morning : barre sur le dos
  { const pt = [0, 0.050, -0.118], mb = { m: [0.36, 0.054, -0.118], k: [0.25, -1, -0.45], u: [-1, 0, 0], s: 0.9, monde: false }; const g = (y, l) => ({ p: [0.13, 0, -0.065], y: 10, b: [0, y, -0.2], o: [l, 0, 0], d: [-2, 0], t: [-l * 0.3, 0], ...mb });
    M["good-morning"] = { ...des(g(0.935, 2), g(0.875, 62), { lD: "Penche le buste, dos plat", lA: "Redresse-toi" }), eq: (J) => zBarre(J, pt), mat: (J) => barre(J.versBuste(add(pt, [0.3, 0, 0])), J.versBuste(add(pt, [-0.3, 0, 0]))), vue: [118, 10] };
    { const bt = { mG: [0, 0.155, -0.135], uG: [0, -1, 0], kG: [0.7, 1, 0], mD: [0, -0.33, -0.135], uD: [0, 1, 0], kD: [1, 0, -0.5], s: 1 };
      M["charniere-baton"] = { ...des(P(g(0.935, 0), bt), P(g(0.875, 60), bt), { lD: "Recule les hanches, bâton collé au dos" }), eq: (J) => gravite(J, 0), mat: (J) => [cyl(J.versBuste([0, 0.40, -0.135]), J.versBuste([0, -0.62, -0.135]), 0.013, C.bois)], vue: [100, 8] };
      M["charniere-baton"].cles.forEach((c) => { delete c.p.m; delete c.p.k; delete c.p.u; }); } }
  { const kb = (o) => ({ p: [0.20, 0, -0.065], y: 20, d: [-2, 0], s: 1, n: 8, f: [0, 1, 0.6], u: [-1, 0, 0], ...o });
    M["kettlebell-swing"] = { cles: [{ p: kb({ b: [0, 0.80, -0.26], o: [58, 0, 0], t: [-18, 0], e: [28, -12] }), d: 0.72, h: 0.02, l: "Laisse redescendre entre les jambes" }, { p: kb({ b: [0, 0.915, -0.045], o: [0, 0, 0], t: [0, 0], e: [84, -13] }), d: 0.60, h: 0.10, l: "Pousse les hanches vers l'avant" }], mat: (J) => kettlebell(J), vue: [114, 10] }; }
  // Lombaires
  { const m = { b: [0, 0.86, 0], p: [0.12, 0.10, -0.47], a: 0, y: 6, k: [1, -0.6, 0.4], m: [0.10, -0.12, 0.155], u: [0, 1, 0], h: [-1, 0.35, 0.1], s: 0.1 };
    const ban = (J) => { const h = J.p.Pelvis; return [boite([0, 0.672, 0.025], qAxe([1, 0, 0], 32), [0.40, 0.21, 0.07], C.mousse, 0.025), ...rouleau([0, 0.20, -0.56], 0.18, 0.045), boite([0, 0.085, -0.42], null, [0.46, 0.03, 0.34], C.cadre), cyl([0, 0.64, 0.05], [0, 0.04, 0.02], 0.035, C.cadre), cyl([0, 0.06, -0.62], [0, 0.06, 0.45], 0.035, C.cadre), cyl([0.18, 0.2, -0.56], [0.18, 0.07, -0.50], 0.012, C.cadre), cyl([-0.18, 0.2, -0.56], [-0.18, 0.07, -0.50], 0.012, C.cadre)]; };
    M["extension-lombaires"] = { ...tirer(P(m, { o: [98, 0, 0], d: [8, 6], t: [0, 0] }), P(m, { o: [32, 0, 0], d: [-2, 0], t: [-6, 0] }), "Remonte jusqu'à l'alignement", "Descends en 2 secondes"), mat: ban, vue: [122, 10] };
    const as = { b: [0, 0.54, 0], p: [0.16, 0.06, 0.40], y: 6, k: [1, -0.6, 0.4], m: [0.10, -0.14, 0.15], u: [0, 1, 0], h: [-1, 0.35, 0.1], s: 0.1 };
    M["extension-lombaires-machine"] = { ...tirer(P(as, { o: [36, 0, 0], d: [10, 6], t: [-4, 0] }), P(as, { o: [-12, 0, 0], d: [-6, -2], t: [4, 0] }), "Pousse le dossier vers l'arrière", "Reviens en 2 secondes"), vue: [116, 10], mat: (J, S) => { const p = J.versBuste([0, -0.06, S.m.dosHaut - 0.022 - 0.055]); return [...siege(J), ...rouleau(p, 0.2, 0.052, [1, 0, 0]), ...[1, -1].flatMap((s) => [...tube([aller(p, [s, 0, 0], 0.22), [s * 0.26, 0.60, -0.02]], 0.02, C.cadre), ...montant([s * 0.26, 0, -0.02], 0.62)]), boite([0, 0.03, 0.42], null, [0.44, 0.06, 0.34], C.cadre)]; } }; }
}

/* ═════════ FENTES ═════════ */
{
  const libre = { e: [0, 8], n: 10, f: [0, 0, 1], u: [0, 0, 1], s: 1 }, hanches = { m: [0.215, -0.40, 0.06], k: [1, 0, -0.35], h: [-0.5, -0.6, 0.6], u: [0.2, 0.3, -1], s: 0.15 };
  const bas = (zAv, zAr, o = {}) => ({ b: [0, 0.50, (zAv + zAr) / 2 + 0.03], o: [6, 0, 0], d: [0, 0], t: [-2, 0], pG: [0.10, 0, zAv], yG: 4, pD: [0.10, 0, zAr], yD: 0, aD: 58, ...o });
  const deb = { b: [0, 0.938, -0.045], o: [0, 0, 0], d: [0, 0], t: [0, 0], pG: [0.10, 0, -0.06], yG: 4, pD: [0.10, 0, -0.06], yD: 4, aD: 0 };
  const inverse = (p) => { const o = P(p); for (const k of ["p", "y", "a", "c", "g", "m", "e", "n"]) { const g = p[k + "G"], d = p[k + "D"]; if (d !== undefined) o[k + "G"] = d; else delete o[k + "G"]; if (g !== undefined) o[k + "D"] = g; else delete o[k + "D"]; } return o; };
  deb.aG = 0;
  const AV = 0.0;
  /** Pas arriere : le pied avant ne bouge pas. */
  const arr = (bras, mat, vue = [62, 8]) => { const B = bas(0.02 - 0.08, -0.80, bras), H = P(deb, bras), mi = (q) => q; B.aG = 0; B.b = [0, 0.50, -0.36];
    const vol = P(H, { b: [0, 0.80, -0.16], pD: [0.10, 0.07, -0.44], aD: 40 });
    return { cles: [{ p: H, d: 0.75, h: 0.35, l: "Reviens debout" }, { p: vol, d: 0.65, h: 0, l: "Grand pas en arrière" }, { p: B, d: 1.2, h: 0.2, l: "Genou arrière vers le sol" }, { p: vol, d: 0.75, h: 0, l: "Pousse sur le pied avant" }, { p: H, d: 0.6, h: 0.35, l: "Reviens debout" }, { p: inverse(vol), d: 0.65, h: 0, l: "L'autre jambe" }, { p: inverse(B), d: 1.2, h: 0.2, l: "Genou arrière vers le sol" }, { p: inverse(vol), d: 0.75, h: 0, l: "Pousse sur le pied avant" }], mat, vue }; };
  M["fente-arriere"] = arr(hanches, () => []);
  M["fente-arriere-halteres"] = arr(libre, halteres);
  /** Pas avant : on avance un pied, on revient. */
  { const B = P(bas(0.68, -0.06, hanches), { b: [0, 0.50, 0.33], aG: 0 }), H = P(deb, hanches), vol = P(H, { b: [0, 0.84, 0.10], pG: [0.10, 0.08, 0.34], aG: -8, aD: 24 });
    M["fente-alternee"] = { cles: [{ p: H, d: 0.6, h: 0.35, l: "Reviens debout" }, { p: vol, d: 0.6, h: 0, l: "Grand pas en avant" }, { p: B, d: 1.1, h: 0.2, l: "Genou arrière vers le sol" }, { p: vol, d: 0.7, h: 0, l: "Repousse le sol" }, { p: H, d: 0.6, h: 0.35, l: "Reviens debout" }, { p: inverse(vol), d: 0.6, h: 0, l: "L'autre jambe" }, { p: inverse(B), d: 1.1, h: 0.2, l: "Genou arrière vers le sol" }, { p: inverse(vol), d: 0.7, h: 0, l: "Repousse le sol" }], mat: () => [], vue: [62, 8] }; }
  /** Marchees : le decor recule pendant que le corps avance sur place. */
  const marchee = (bras, mat) => ({ // un pas = moitie du cycle ; repere attache au bassin moyen
    dyn: (t) => {
      const u = ((t % 1) + 1) % 1, demi = u < 0.5, x = demi ? u * 2 : u * 2 - 1, L = 0.72, lisse = (q) => { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); };
      const avance = L * lisse(x); // le corps passe d'un appui au suivant
      const s = lisse((x - 0.02) / 0.80); // jambe qui vole : de l'arriere vers l'avant
      const zAppui = L / 2 - avance, zVol = -L / 2 + 2 * L * s - avance;
      const leve = Math.sin(Math.PI * Math.min(1, Math.max(0, (x - 0.02) / 0.80))), prof = 0.5 + 0.5 * Math.cos(2 * Math.PI * x);
      const app = { p: [0.09, 0, zAppui - 0.045], a: x > 0.45 ? 58 * lisse((x - 0.45) / 0.45) : 0 }, vol = { p: [0.09, 0.17 * leve, zVol - 0.045], a: x < 0.5 ? 58 * (1 - lisse(x / 0.36)) : 0 };
      const G = demi ? app : vol, Dr = demi ? vol : app;
      return P(bras, { b: [0, 0.905 - 0.385 * prof ** 1.4, -0.02], o: [5, 0, 0], d: [0, 0], t: [0, 0], pG: G.p, aG: G.a, pD: Dr.p, aD: Dr.a, y: 3 });
    }, periode: 3.6, label: "Avance d'un pas, genou arrière vers le sol", mat, vue: [58, 8] });
  M["fente-marchee"] = marchee(libre, halteres);
  M["fente-marchee-pdc"] = marchee(hanches, () => []);
  // Statique, bulgare, Smith
  const st = (bras, mat, o = {}, vue = [64, 8]) => { const B = P(bas(0.36, -0.42, bras), { b: [0, 0.505, -0.02], aD: 56 }, o.b), H = P(B, { b: [0, 0.845, -0.02], o: [2, 0, 0] }, o.h); return { ...descendre(H, B, "Genou arrière vers le sol", "Pousse sur le pied avant"), mat, vue }; };
  M["fente-statique"] = st(libre, halteres);
  M["fente-statique-pdc"] = st(hanches, () => []);
  const pt = [0, 0.050, -0.118], mb = { m: [0.36, 0.054, -0.118], k: [0.25, -1, -0.45], u: [-1, 0, 0], s: 0.9 };
  const smith = (J) => [...barre(J.versBuste(add(pt, [0.3, 0, 0])), J.versBuste(add(pt, [-0.3, 0, 0])), { demi: 0.74 }), ...rails(J.versBuste(pt)[2], 0.70, 2.0)];
  M["fente-smith"] = st(mb, smith, { b: { o: [3, 0, 0], b: [0, 0.505, -0.03] }, h: { o: [3, 0, 0], b: [0, 0.845, -0.03] } });
  const bancAr = (J) => { const p = J.pied.D; return [boite([0, 0.375, p.avant[2] - 0.02], null, [0.75, 0.065, 0.28], C.mousse, 0.022), ...[1, -1].map((s) => boite([s * 0.28, 0.17, p.avant[2] - 0.02], null, [0.06, 0.34, 0.22], C.cadre))]; };
  const bul = { pG: [0.10, 0, 0.26], pD: [0.09, 0.415, -0.66], aD: 78, yD: 0 };
  // Pied arriere pose sur le cou-de-pied : la cheville est tendue.
  const bulB = P(bul, { cD: undefined }), bulgare = (bras, mat) => st(bras, mat, { b: P(bulB, { b: [0, 0.515, -0.02], o: [14, 0, 0] }), h: P(bulB, { b: [0, 0.860, -0.04], o: [8, 0, 0] }) });
  M["squat-bulgare"] = bulgare(libre, (J) => [...halteres(J), ...bancAr(J)]);
  M["squat-bulgare-smith"] = bulgare(mb, (J) => [...smith(J), ...bancAr(J)]);
  // Laterale
  { const c = { m: [0.05, -0.12, 0.24], k: [0.5, -1, 0], u: [0, 1, 0], h: [-0.6, 0.6, 0.4], s: 0.4 };
    const H = { b: [0, 0.93, -0.05], o: [2, 0, 0], d: [0, 0], t: [0, 0], pG: [0.10, 0, -0.06], pD: [0.10, 0, -0.06], y: 8 }, vol = P(H, { b: [0.10, 0.86, -0.06], pG: [0.42, 0.06, -0.06] }), B = P(H, { b: [0.44, 0.52, -0.20], o: [32, 0, 0], t: [-10, 0], pG: [0.66, 0, -0.06], yG: 14 });
    const l = { e: [18, 4], n: 12, f: [0, 0, 1], u: [0, 0, 1], s: 1 }; const lb = P(l, { eG: [30, 14], eD: [36, -6] });
    M["fente-laterale"] = { cles: [{ p: P(H, l), d: 0.7, h: 0.4, l: "Reviens debout" }, { p: P(vol, l), d: 0.55, h: 0, l: "Grand pas de côté" }, { p: P(B, lb), d: 1.1, h: 0.25, l: "Recule les hanches, l'autre jambe tendue" }, { p: P(vol, l), d: 0.8, h: 0, l: "Repousse le sol" }], mat: halteres, vue: [14, 10] }; }
  // Montee sur marche
  const step = (hs, bras, mat, zc = 0.42) => { const A = { b: [0, 0.92, 0.10], o: [10, 0, 0], d: [0, 0], t: [-3, 0], pG: [0.10, hs, zc - 0.06], yG: 4, pD: [0.10, 0, -0.06], yD: 4, aD: 14, ...bras }, B = P(A, { b: [0, hs + 0.935, zc - 0.045], o: [0, 0, 0], pD: [0.10, hs, zc - 0.06], aD: 0 }), V = P(A, { b: [0, hs + 0.72, zc - 0.10], o: [12, 0, 0], pD: [0.10, hs * 0.75, 0.14], aD: 42 });
    return { cles: [{ p: A, d: 0.95, h: 0.35, l: "Redescends en contrôle" }, { p: V, d: 0.65, h: 0, l: "Pousse sur le pied posé" }, { p: B, d: 0.6, h: 0.4, l: "Pousse sur le pied posé" }, { p: V, d: 0.95, h: 0, l: "Redescends en contrôle" }], mat, vue: [62, 10] }; };
  const marche = (h) => caisse([0, h / 2, 0.47], [0.70, h, 0.42], C.cadre);
  M["step-up"] = step(0.40, hanches, () => [marche(0.40)]);
  M["step-up-halteres"] = step(0.40, libre, (J) => [marche(0.40), ...halteres(J)]);
  M["step-up-marche"] = step(0.20, hanches, () => [caisse([0, 0.10, 0.56], [0.95, 0.20, 0.60], C.bois), caisse([0, 0.20, 0.81], [0.95, 0.40, 0.32], C.bois)]);
}

/* ═════════ MACHINES JAMBES, HANCHES, MOLLETS ═════════ */
{
  const as = { b: [0, 0.62, 0], o: [-14, 0, 0], d: [0, 0], t: [6, 0], m: [0.25, -0.46, 0.12], u: [0, 0.2, 1], k: [0.6, 0, -1], s: 1 };
  const chaise = (J, S) => [...siege(J, { avant: 0.33 }), dossier(J, S, { bas: -0.44, haut: 0.06, large: 0.34 }), ...["G", "D"].map((c) => cyl(aller(J.prise[c].p, J.prise[c].axe, 0.08), aller(J.prise[c].p, J.prise[c].axe, -0.08), 0.0165, C.mousse))];
  const bras = (J, c, devant, x) => { const o = c === "G" ? "L" : "R", ch = J.p["Foot_" + o], ge = J.p["Shin_" + o], v = norm(sub(ch, ge)), n = [0, v[2], -v[1]]; return aller(aller(ge, v, 0.37), n, devant ? 0.095 : -0.105); };
  const machGenou = (devant, uni) => (J, S) => { const p = uni ? bras(J, "G", devant) : mid(bras(J, "G", devant), bras(J, "D", devant)), ge = J.p.Shin_L; const l = uni ? 0.09 : 0.23, px = uni ? p[0] : 0; return [...chaise(J, S), ...rouleau([px, p[1], p[2]], l, 0.05), ...tube([[px + l + 0.03, p[1], p[2]], [0.29, p[1], p[2]], [0.29, ge[1], ge[2]]], 0.02, C.cadre), ...montant([0.29, 0, ge[2]], ge[1]), sph([0.29, ge[1], ge[2]], 0.045, C.cadre)]; };
  const jb = (g, o = {}) => P(as, { c: [84, 4, 0], g, a: -4, ...o });
  M["leg-extension"] = { ...tirer(jb(100), jb(8, { a: -8 }), "Tends les jambes", "Redescends en 2 secondes", { pause: 0.7 }), mat: machGenou(true), vue: [52, 10] };
  M["leg-extension-unilateral"] = { ...tirer(P(jb(100), { gG: 100, gD: 100 }), P(jb(100), { gG: 8, gD: 100, aG: -8 }), "Tends une jambe", "Redescends en 2 secondes", { pause: 0.7 }), mat: machGenou(true, true), vue: [52, 10] };
  M["leg-curl-assis"] = { ...tirer(jb(10), jb(108), "Ramène les talons sous toi", "Reviens en 2 secondes", { pause: 0.6 }), vue: [112, 4], mat: (J, S) => [...machGenou(false)(J, S), ...rouleau(add(mid(J.p.Shin_L, J.p.Shin_R), [0, 0.105, -0.07]), 0.23, 0.045)] };
  { const al = { b: [0, 0.60, 0], o: [84, 0, 0], d: [-2, -6], t: [-20, 0], m: [0.24, 0.10, 0.30], u: [-0.9, 0.4, 0], k: [1, -0.4, 0], s: 1 };
    M["leg-curl-allonge"] = { ...tirer(P(al, { c: [-4, 4, 0], g: 6, a: 10 }), P(al, { c: [2, 4, 0], g: 112, a: 0 }), "Ramène les talons vers les fesses", "Redescends en 2 secondes"), vue: [128, 22], mat: (J) => { const p = mid(bras(J, "G", false), bras(J, "D", false)), ge = J.p.Shin_L; return [boite([0, 0.455, 0.20], qAxe([1, 0, 0], -4), [0.34, 0.07, 0.86], C.mousse, 0.022), boite([0, 0.440, -0.26], qAxe([1, 0, 0], 4), [0.34, 0.07, 0.24], C.mousse, 0.022), ...[0.45, -0.15].map((z) => boite([0, 0.21, z], null, [0.08, 0.42, 0.08], C.cadre)), boite([0, 0.03, 0.15], null, [0.4, 0.05, 0.85], C.cadre), ...rouleau(p, 0.23, 0.05), ...tube([[0.26, p[1], p[2]], [0.26, ge[1] - 0.02, ge[2]]], 0.02, C.cadre), cyl([0.26, ge[1] - 0.02, ge[2]], [0, ge[1] - 0.10, ge[2] + 0.05], 0.02, C.cadre), ...["G", "D"].map((c) => cyl(aller(J.prise[c].p, J.prise[c].axe, 0.07), aller(J.prise[c].p, J.prise[c].axe, -0.07), 0.0165, C.mousse))]; } }; }
  { const de = { b: [0, 0.925, 0], o: [14, 0, 0], d: [0, 0], t: [-6, 0], pD: [0.10, 0, -0.045], m: [0.20, -0.20, 0.42], u: [0, 1, 0], k: [0.6, -1, -0.2], s: 1 };
    M["leg-curl-debout"] = { ...tirer(P(de, { cG: [0, 4, 0], gG: 8, aG: 10 }), P(de, { cG: [2, 4, 0], gG: 104, aG: 0 }), "Ramène le talon vers la fesse", "Redescends en 2 secondes"), vue: [128, 8], mat: (J) => { const p = bras(J, "G", false), ge = J.p.Shin_L; return [...rouleau(p, 0.09, 0.05), ...tube([[p[0] + 0.11, p[1], p[2]], [0.30, p[1], p[2]], [0.30, ge[1], ge[2]]], 0.02, C.cadre), ...montant([0.30, 0, 0.12], 0.62), cyl([0.30, ge[1], ge[2]], [0.30, ge[1], 0.12], 0.02, C.cadre), boite([0, 0.80, 0.155], qAxe([1, 0, 0], 8), [0.40, 0.40, 0.06], C.mousse, 0.022), ...montant([0, 0, 0.28], 1.15), ...["G", "D"].flatMap((c) => { const q = J.prise[c]; return [cyl(aller(q.p, q.axe, 0.08), aller(q.p, q.axe, -0.08), 0.0165, C.mousse), cyl(aller(q.p, q.axe, -0.08), [0, 1.1, 0.28], 0.013, C.cadre)]; })]; } }; }
  const ab = (e1, e2, dehors) => ({ ...tirer(P(as, { c: [80, e1, 0], g: 78, a: 0 }), P(as, { c: [80, e2, 0], g: 78, a: 0 }), dehors ? "Écarte les genoux" : "Resserre les genoux", "Reviens en 2 secondes", { pause: 0.6 }), mat: (J, S) => [...chaise(J, S), ...[1, -1].flatMap((s) => { const o = s > 0 ? "L" : "R", ge = J.p["Shin_" + o], ha = J.p["Thigh_" + o], v = norm(sub(ge, ha)), n = norm([v[2] * s, 0, -v[0] * s]), m = aller(aller(ge, v, -0.06), n, dehors ? 0.105 : -0.095); return [boite(m, qMul(qAxe([0, 1, 0], Math.atan2(v[0], v[2]) / D), qAxe([1, 0, 0], 0)), [0.045, 0.15, 0.20], C.mousse, 0.02), ...tube([m, [m[0], 0.40, m[2] - 0.03], [s * 0.06, 0.32, 0.16]], 0.02, C.cadre)]; })], vue: dehors ? [82, 12] : [14, 20] });
  M["abducteurs-machine"] = ab(3, 34, true);
  M["adducteurs-machine"] = ab(36, 2, false);
  // Poulie a la cheville
  const app = { b: [0, 0.930, -0.03], pD: [0.09, 0, -0.045], yD: 4, d: [0, 0], t: [-2, 0], s: 1 };
  const sangle = (J) => { const c = J.p.Foot_L, v = norm(sub(J.p.Shin_L, c)); return aller(c, v, 0.05); };
  const kb = P(app, { o: [24, 0, 0], monde: true, m: [0.17, 1.10, 0.50], u: [0, 1, 0], k: [0.6, -1, 0] });
  M["kickback-fessier-poulie"] = { ...tirer(P(kb, { cG: [44, 3, 0], gG: 34, aG: 0 }), P(kb, { cG: [-4, 5, 0], gG: 14, aG: 5 }), "Pousse la jambe vers l'arrière", "Reviens en 2 secondes"), vue: [128, 8], mat: (J) => { const q = [0.12, 0.12, 0.62], c = sangle(J); return [cyl(aller(c, [0, 1, 0], -0.025), aller(c, [0, 1, 0], 0.025), 0.052, C.mousse), cable(c, q), ...poulie(q, [0, 0, -1]), ...colonne([0, 0, 0.66], 1.9, [0, 0, -1]), cyl([0.24, 1.10, 0.50], [-0.24, 1.10, 0.50], 0.016), cyl([0, 1.10, 0.50], [0, 1.10, 0.70], 0.016)]; } };
  M["kickback-fessier-machine"] = { ...tirer(P(kb, { o: [40, 0, 0], b: [0, 0.91, -0.08], m: [0.17, 0.95, 0.52], cG: [62, 3, 0], gG: 74, aG: 0 }), P(kb, { o: [40, 0, 0], b: [0, 0.91, -0.08], m: [0.17, 0.95, 0.52], cG: [6, 4, 0], gG: 24, aG: 0 }), "Pousse la plateforme vers l'arrière", "Reviens en 2 secondes"), vue: [124, 8], mat: (J, S) => { const p = J.pied.G, c = aller(p.sol, p.n, -0.03), pv = [0.32, 1.02, 0.02]; return [boite(aller(c, p.z, 0.05), p.q, [0.18, 0.035, 0.32], C.cadre, 0.012), ...tube([aller(c, [1, 0, 0], 0.08), [0.32, c[1], c[2]], pv], 0.02, C.cadre), ...montant([0.32, 0, 0.12], 1.06), appuiPoitrine(J, S, { bas: -0.42, haut: -0.10 }), ...montant([0, 0, 0.56], 1.02), cyl([0.24, 0.95, 0.52], [-0.24, 0.95, 0.52], 0.016)]; } };
  M["abduction-poulie"] = { ...tirer(P(app, { o: [0, 0, 0], cG: [6, -8, 0], gG: 3, aG: 0, mondeD: true, mD: [0.42, 1.08, 0.18], uD: [0, 1, 0], kD: [0.3, -1, -0.5], eG: [0, 24], nG: 58, fG: [-0.7, 0, 0.5], prG: 40, sG: 0.15 }), P(app, { o: [0, 3, 0], cG: [2, 34, 0], gG: 3, aG: 0, mondeD: true, mD: [0.42, 1.08, 0.18], uD: [0, 1, 0], kD: [0.3, -1, -0.5], eG: [0, 24], nG: 58, fG: [-0.7, 0, 0.5], prG: 40, sG: 0.15 }), "Écarte la jambe tendue", "Reviens en 2 secondes"), vue: [152, 8], mat: (J) => { const q = [-0.52, 0.12, 0.10], c = sangle(J); return [cyl(aller(c, [0, 1, 0], -0.025), aller(c, [0, 1, 0], 0.025), 0.052, C.mousse), cable(c, q), ...poulie(q, [1, 0, 0]), ...colonne([-0.56, 0, 0.10], 1.9, [1, 0, 0]), cyl([-0.42, 0.95, 0.18], [-0.42, 1.2, 0.18], 0.016), cyl([-0.42, 1.2, 0.18], [-0.58, 1.2, 0.10], 0.013)]; } };
  // Mollets
  const mo = (a, y, o = {}) => ({ b: [0, 0.944 + 0.10 + (a > 0 ? 0.118 * Math.sin(a * D) - 0.072 * (1 - Math.cos(a * D)) : -0.118 * Math.sin(-a * D)), -0.045 + (a > 0 ? 0.0 : 0)], o: [0, 0, 0], d: [0, 0], t: [0, 0], p: [0.09, 0.10, -0.045], a, y: 4, ...o });
  // Avant-pied sur la marche : le talon descend sous la marche, d'ou un pivot a l'avant-pied dans les deux sens.
  const moM = (a, bras, zz = 0) => { const h = 0.10, r = [0, 0.072 * Math.cos(a * D) + 0.118 * Math.sin(a * D), 0.118 - 0.118 * Math.cos(a * D) + 0.072 * Math.sin(a * D)]; return { b: [0, h + r[1] + 0.871, -0.06 + r[2] * 0.4], o: [0, 0, 0], d: [0, 0], t: [0, 0], p: [0.09, h, -0.045], a, avantPied: true, y: 3, ...bras }; };
  const cale = (z = 0.09) => caisse([0, 0.05, z + 0.045], [0.60, 0.10, 0.20], C.cadre);
  const epP = (J) => [1, -1].map((s) => boite(J.versBuste([s * 0.135, 0.115, 0.0]), J.buste.q, [0.10, 0.07, 0.26], C.mousse, 0.025));
  const poig = { m: [0.25, 0.03, 0.245], k: [0.45, -1, 0], u: [0, 1, 0.2], s: 1 };
  const LM = "Monte sur la pointe des pieds", LMR = "Descends talons bas";
  const mol = (p1, p2, mat, vue = [138, 6]) => ({ ...tirer(p1, p2, LM, LMR, { aller: 0.9, pause: 0.8, retour: 1.8 }), mat, vue, droit: 7 });
  M["mollets-debout"] = mol(moM(-18, poig), moM(42, poig), (J) => [cale(), ...epP(J), ...[1, -1].flatMap((s) => [...tube([J.versBuste([s * 0.135, 0.12, 0.12]), aller(J.prise[s > 0 ? "G" : "D"].p, J.prise[s > 0 ? "G" : "D"].axe, 0.075)], 0.0155), cyl(aller(J.prise[s > 0 ? "G" : "D"].p, J.prise[s > 0 ? "G" : "D"].axe, 0.075), aller(J.prise[s > 0 ? "G" : "D"].p, J.prise[s > 0 ? "G" : "D"].axe, -0.07), 0.0165, C.mousse), ...tube([J.versBuste([s * 0.135, 0.12, 0.13]), [s * 0.135, J.buste.o[1] + 0.12, 0.52]], 0.02, C.cadre)]), ...montant([0, 0, 0.52], 1.85), cyl([0.135, J.buste.o[1] + 0.12, 0.52], [-0.135, J.buste.o[1] + 0.12, 0.52], 0.025, C.cadre)]);
  { const pt = [0, 0.050, -0.118], mb = { m: [0.36, 0.054, -0.118], k: [0.25, -1, -0.45], u: [-1, 0, 0], s: 0.9 };
    M["mollets-smith"] = mol(moM(-18, mb), moM(42, mb), (J) => [cale(), ...barre(J.versBuste(add(pt, [0.3, 0, 0])), J.versBuste(add(pt, [-0.3, 0, 0])), { demi: 0.74 }), ...rails(J.versBuste(pt)[2], 0.70, 2.1)]); }
  { const f = (a) => { const y = 0.072 * Math.cos(a * D) + 0.118 * Math.sin(Math.max(0, a) * D); return P(DEB, { b: [0, 0.866 + y, -0.045 + 0.05 * Math.sin(a * D)], p: [0.09, 0, -0.06], a, y: 4, e: [2, 9], n: 12, f: [0, 0, 1], pr: 0, s: 0.2 }); };
    M["mollets-sol"] = mol(f(0), f(46), () => []); }
  { const f = (a) => { const h = 0.10; return { b: [0, 0.56, 0], o: [0, 0, 0], d: [0, 2], t: [2, 0], p: [0.10, h, 0.36], a, avantPied: true, y: 3, m: [0.10, -0.26, 0.40], u: [0, 1, 0.1], k: [0.7, -1, -0.4], s: 1 }; };
    M["mollets-assis"] = mol(f(-20), f(38), (J) => { const g = mid(J.p.Shin_L, J.p.Shin_R), t = [0, g[1] + 0.105, g[2] - 0.07]; return [...siege(J), cale(0.495 - 0.045), boite(t, null, [0.44, 0.075, 0.16], C.mousse, 0.028), ...["G", "D"].flatMap((c) => { const q = J.prise[c]; return [cyl(aller(q.p, q.axe, 0.07), aller(q.p, q.axe, -0.07), 0.0165, C.mousse), cyl(aller(q.p, q.axe, -0.07), [q.p[0], t[1] + 0.03, t[2]], 0.013, C.cadre)]; }), ...tube([[0, t[1] + 0.02, t[2]], [0, t[1] + 0.02, 0.86], [0, 0.05, 0.92]], 0.025, C.cadre), ...[1, -1].map((s) => disque([s * 0.12, t[1] + 0.02, 0.72], [1, 0, 0], 0.15, 0.05)), cyl([0.16, t[1] + 0.02, 0.72], [-0.16, t[1] + 0.02, 0.72], 0.02)]; }, [104, 6]); delete M["mollets-assis"].droit; }
}

/* ═════════ FESSIERS AU SOL ET AU BANC ═════════ */
{
  // Haut du dos sur le banc (y = 0,44) : le corps pivote autour du bord.
  const YB = 0.44, ht = (th, bras) => { // th : inclinaison du buste, 90 = horizontal
    const a = th * D, ep = [0, YB + 0.108, -0.46], Lt = 0.32; // appui sous les omoplates, a 0,32 des hanches
    return { b: [0, ep[1] - Lt * Math.cos(a), ep[2] + Lt * Math.sin(a) + 0.0], o: [-th, 0, 0], d: th > 80 ? [2, -2] : [0, 0], t: [th > 80 ? 48 : 26, 0], p: [0.17, 0, 0.315], y: 12, w: 4, ...bras }; };
  const mainsBarre = { k: [1, 0, -0.5], u: [-1, 0, 0], s: 1 };
  const bancT = () => [boite([0, YB - 0.035, -0.60], null, [0.66, 0.07, 0.28], C.mousse, 0.022), ...[1, -1].map((s) => boite([s * 0.22, YB / 2 - 0.04, -0.60], null, [0.06, YB - 0.08, 0.22], C.cadre))];
  const surHanche = (J) => add(J.p.Pelvis, qRot(J.q.Pelvis, [0, 0.03, 0.130]));
  const LH = "Pousse les hanches, serre les fessiers", LR = "Redescends en 2 secondes", vue = [104, 10];
  // La barre est posee dans le pli des hanches ; les mains la tiennent de chaque cote.
  const tenue = (th, b1) => { const q = ht(th, b1); return b1 === mainsBarre ? P(q, { monde: true, m: [0.33, q.b[1] + 0.130 * Math.sin(th * D) + 0.03 * Math.cos(th * D), q.b[2] + 0.130 * Math.cos(th * D) - 0.03 * Math.sin(th * D)] }) : q; };
  const hip = (b1, mat) => ({ ...tirer(tenue(38, b1), tenue(88, b1), LH, LR, { pause: 0.9 }), mat, vue });
  // Les mains tiennent la barre posee sur les hanches.
  M["hip-thrust-barre"] = hip(mainsBarre, (J) => { const h = surHanche(J); return [...bancT(), ...barre(add(h, [0.3, 0, 0]), add(h, [-0.3, 0, 0]), { rayon: 0.13 }), cyl(add(h, [0.17, 0, 0]), add(h, [-0.17, 0, 0]), 0.036, C.mousse)]; });
  M["hip-thrust-smith"] = { ...M["hip-thrust-barre"], mat: (J) => { const h = surHanche(J); return [...bancT(), ...barre(add(h, [0.3, 0, 0]), add(h, [-0.3, 0, 0]), { demi: 0.74, rayon: 0.13 }), cyl(add(h, [0.17, 0, 0]), add(h, [-0.17, 0, 0]), 0.036, C.mousse), ...rails(h[2], 0.70, 1.5)]; } };
  M["hip-thrust-machine"] = { ...M["hip-thrust-barre"], mat: (J) => { const h = surHanche(J); return [boite([0, YB - 0.045, -0.60], null, [0.62, 0.09, 0.28], C.mousse, 0.03), boite([0, YB / 2 - 0.05, -0.60], null, [0.12, YB - 0.1, 0.16], C.cadre), ...rouleau(add(h, [0, 0.02, 0]), 0.27, 0.055), ...[1, -1].flatMap((s) => [...tube([add(h, [s * 0.41, 0.02, 0]), [s * 0.41, 0.24, -0.72]], 0.024, C.cadre), cyl(add(h, [s * 0.27, 0.02, 0]), add(h, [s * 0.41, 0.02, 0]), 0.0165, C.acier), disque(add(h, [s * 0.47, 0.02, 0.02]), [1, 0, 0], 0.12, 0.05), ...montant([s * 0.41, 0, -0.72], 0.28)]), boite([0, 0.02, 0.36], null, [0.7, 0.04, 0.34], C.cadre)]; } };
  { const br = { m: [0.215, -0.40, 0.06], k: [1, 0, -0.35], h: [-0.5, -0.6, 0.6], u: [0.2, 0.3, -1], s: 0.15 }; M["hip-thrust-pdc"] = hip(br, bancT); }
  // Au sol
  const sol = (h, o = {}) => { const lt = 0.47, a = Math.asin(Math.max(-1, Math.min(1, (h - 0.105) / lt))); return { b: [0, h, -0.0 - 0.0 + (lt - lt * Math.cos(a)) * -1], o: [-90 - a / D, 0, 0], d: [0, 0], t: [14 + a / D, 0], p: [0.13, 0, 0.43], y: 8, ...BRAS_SOL, ...o }; };
  const clean = (p) => { const o = P(p); for (const k in o) if (o[k] === undefined) delete o[k]; return o; };
  const pont = (mat, o = {}, o2 = o, dur = {}) => ({ ...tirer(clean(sol(0.105, o)), clean(sol(0.335, o2)), LH, LR, { pause: 0.9, ...dur }), mat, vue: [100, 12] });
  const tapis = () => [tapisSol(-0.85, 0.65)];
  M["pont-fessier"] = pont(tapis);
  // Clamshell : couche sur le cote droit
  { const c = { b: [0, 0.165, 0], o: [0, 90, 0], d: [0, 0], t: [0, 0], i: -7, lD: [0, 26], cD: [48, 0, 0], gD: 82, aD: 0, eD: [150, 10], nD: 100, fD: [0, 0, 1], prD: 0, sD: 0.1, eG: [38, -4], nG: 40, fG: [0, 0, 1], prG: 80, sG: 0.05, gG: 82, aG: 0 };
    M["clamshell"] = { ...tirer(P(c, { cG: [48, 0, 0] }), P(c, { cG: [44, 30, 46] }), "Ouvre le genou, pieds joints", "Referme en 2 secondes"), mat: () => [boite([-0.35, 0.006, 0.15], null, [2.0, 0.014, 0.8], C.tapis, 0.006)], vue: [-28, 34] }; }
  { const pas = (t) => { const u = t % 1, sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, a = sm(u / 0.5), b = sm((u - 0.5) / 0.5); const x0 = 0.17, L = 0.24, dx = -L * u; const g = x0 + L * a - L * u, d = -x0 + L * b - L * u; return P({ b: [(g + d) / 2, 0.80, -0.14], o: [24, 0, 0], d: [0, 0], t: [-8, 0], pG: [g, 0.05 * Math.sin(Math.PI * Math.min(1, u / 0.5)), -0.06], pD: [-d, 0.05 * Math.sin(Math.PI * Math.max(0, (u - 0.5) / 0.5)), -0.06], y: 6, w: 6, m: [0.05, -0.16, 0.26], k: [0.8, -1, 0], u: [0, 1, 0], h: [-0.7, 0.5, 0.5], s: 0.3 }); };
    M["monster-walk"] = { dyn: pas, periode: 1.9, label: "Pas de côté, genoux écartés", vue: [140, 8], mat: (J) => { const a = J.p.Shin_L, b = J.p.Shin_R, z = 0.068, y = 0.05; const r = [[a[0] + 0.058, a[1] + y, a[2]], [a[0], a[1] + y, a[2] + z], [b[0], b[1] + y, b[2] + z], [b[0] - 0.058, b[1] + y, b[2]], [b[0], b[1] + y, b[2] - z], [a[0], a[1] + y, a[2] - z], [a[0] + 0.058, a[1] + y, a[2]]]; return r.slice(1).flatMap((p, i) => [cyl(r[i], p, 0.012, C.elastique), sph(p, 0.012, C.elastique)]); } }; }
}

/* ═════════ TRONC ═════════ */
{
  const sol = { b: [0, 0.105, 0], o: [-90, 0, 0], d: [0, 0], t: [4, 0], p: [0.12, 0, 0.42], y: 4 };
  const tempes = { m: [0.065, 0.27, -0.085], k: [1, 0.25, 0.1], h: [-0.86, 0.5, 0], u: [-0.5, -0.86, 0], s: 0.15 };
  const tapis = () => [tapisSol(-0.85, 0.65)];
  M["crunch"] = { ...tirer(P(sol, tempes), P(sol, tempes, { d: [2, 28], t: [10, 0], m: [0.065, 0.27, -0.065] }), "Enroule le haut du dos", "Déroule en 2 secondes"), mat: tapis, vue: [58, 16] };
  M["crunch-inverse"] = { ...tirer(P(sol, { p: undefined, c: [88, 4, 0], g: 88, a: 10, ...BRAS_SOL }), P(sol, { p: undefined, b: [0, 0.195, -0.065], o: [-132, 0, 0], d: [30, 12], c: [104, 4, 0], g: 96, a: 10, t: [4, 0], ...BRAS_SOL }), "Décolle le bassin", "Repose en 2 secondes"), mat: tapis, vue: [58, 14] };
  M["crunch-inverse"].cles.forEach((c) => delete c.p.p);
  { const ro = (r, x) => ({ b: [0, 0.115, 0], o: [-38, 0, 0], d: [10, 12], t: [6, r * 0.2], r, p: [0.10, 0.10, 0.52], a: -14, y: 4, m: [0.06, -0.24, 0.30], k: [0.6, -1, -0.2], u: [0, 1, 0], s: 0.9 });
    M["russian-twist"] = { cles: [{ p: ro(42), d: 1.0, h: 0.15, l: "Tourne le buste d'un côté" }, { p: ro(-42), d: 1.0, h: 0.15, l: "Puis de l'autre" }], mat: (J) => { const m = mid(J.prise.G.p, J.prise.D.p); return [disque(m, J.dirBuste([0, 0.3, 1]), 0.10, 0.04), ...tapis()]; }, vue: [38, 14] }; }
  { const db = P(sol, { c: [90, 4, 0], g: 90, a: 10, e: [92, 4], n: 6, f: [0, 1, 0], pr: 0, s: 0.1 }); delete db.p; const f = (g, d) => P(db, { ["e" + g]: [172, 5], ["c" + d]: [10, 3, 0], ["g" + d]: 6, ["e" + d]: db.e, ["c" + g]: db.c, ["g" + g]: 90 }), N = P(db, { eG: db.e, eD: db.e, cG: db.c, cD: db.c, gG: 90, gD: 90 });
    M["dead-bug"] = { cles: [{ p: N, d: 1.3, h: 0.25, l: "Reviens au centre" }, { p: f("G", "D"), d: 1.8, h: 0.35, l: "Allonge bras et jambe opposés" }, { p: N, d: 1.3, h: 0.25, l: "Reviens au centre" }, { p: f("D", "G"), d: 1.8, h: 0.35, l: "L'autre côté" }], mat: tapis, vue: [56, 18] }; }
  // Quatre pattes
  const Q = { b: [0, 0.492, -0.02], o: [84, 0, 0], d: [0, 0], t: [-10, 0], c: [84, 4, 0], g: 92, a: 62, monde: true, m: [0.20, -0.002, 0.46], h: [0.04, 0, 1], u: [-1, 0, 0.04], k: [0.8, -0.6, -0.4], s: -0.35 };
  const g4 = (o) => { const q = P(Q); for (const k of ["c", "g", "a", "m", "h", "u", "k", "s", "monde"]) { q[k + "G"] = Q[k]; q[k + "D"] = Q[k]; } delete q.m; delete q.c; delete q.e; return P(q, o); };
  const tapis4 = () => [tapisSol(-0.72, 0.85, 0.7)];
  const tend = (b, j) => ({ ["m" + b]: [0.20, 0.60, 1.02], ["h" + b]: [0, 0.05, 1], ["u" + b]: [-0.2, 1, 0], ["k" + b]: [0.6, -1, 0], ["c" + j]: [-4, 2, 0], ["g" + j]: 4, ["a" + j]: 5 });
  const bd = (d, h) => ({ cles: [{ p: g4({}), d, h: 0.3, l: "Reviens à quatre pattes" }, { p: g4(tend("G", "D")), d, h, l: "Allonge bras et jambe opposés" }, { p: g4({}), d, h: 0.3, l: "Reviens à quatre pattes" }, { p: g4(tend("D", "G")), d, h, l: "L'autre côté" }], mat: tapis4, vue: [68, 12] });
  M["bird-dog"] = bd(1.3, 0.8);
  M["chat-vache"] = { cles: [{ p: g4({ b: [0, 0.492, -0.03], o: [100, 0, 0], d: [-22, -14], t: [-26, 0], c: [100, 4, 0], cG: [100, 4, 0], cD: [100, 4, 0], gG: 92, gD: 92 }), d: 1.9, h: 0.3, l: "Inspire, creuse doucement" }, { p: g4({ b: [0, 0.492, 0.0], o: [62, 0, 0], d: [30, 30], t: [30, 0], cG: [62, 4, 0], cD: [62, 4, 0] }), d: 1.9, h: 0.3, l: "Expire, arrondis le dos" }], mat: tapis4, vue: [78, 10] };
  { const br = { mD: undefined, eD: [96, 56], nD: 128, fD: [-0.6, 1, -0.2], prD: 40, sD: 0.1 }; const f = (r, t) => { const o = g4({ ...br, r, t: [-6, t] }); delete o.mD; delete o.hD; delete o.uD; delete o.mondeD; delete o.kD; return o; };
    M["rotation-quadrupedie"] = { cles: [{ p: f(24, 16), d: 1.8, h: 0.3, l: "Coude vers la main posée" }, { p: f(-46, -34), d: 1.8, h: 0.5, l: "Ouvre le coude vers le plafond" }], mat: tapis4, vue: [-48, 14] }; }
  { const s = { b: [0, 0.128, 0], o: [90, 0, 0], d: [0, 0], t: [-6, 0], c: [0, 5, 0], g: 2, a: 60, e: [168, 10], n: 8, f: [0, 1, 0], pr: 60, s: 0.05 };
    M["superman"] = { ...tirer(s, P(s, { d: [-10, -14], t: [-10, 0], c: [-15, 6, 0], e: [176, 10] }), "Décolle bras et jambes", "Repose en douceur", { pause: 1.2 }), mat: () => [tapisSol(-1.05, 1.0)], vue: [112, 16] }; }
  // Poulie haute a genoux
  { const g = { b: [0, 0.52, -0.05], c: [0, 5, 0], g: 88, a: 30, m: [0.085, 0.13, 0.14], k: [0.5, -0.6, 1], u: [0, -0.4, -1], h: undefined, s: 1 }; const gn = (l, dd, t) => { const o = P(g, { o: [l, 0, 0], d: dd, t, c: [l * 0.95 + 2, 5, 0] }); delete o.h; return o; };
    M["crunch-poulie"] = { ...tirer(gn(14, [2, 2], [6, 0]), gn(34, [26, 32], [20, 0]), "Enroule les côtes vers le bassin", "Déroule en 2 secondes"), vue: [62, 10], mat: (J) => { const q = [0, 2.05, 0.52], c = corde(J, q); return [...c.pieces, ...tirantPoulie(c.s, q, 2.25), tapisSol(-0.6, 0.35)]; } }; }
  { const as = { b: [0, 0.54, 0], o: [-6, 0, 0], p: [0.15, 0.10, 0.34], y: 4, m: [0.21, 0.08, 0.235], k: [0.4, -1, 0], u: [0, 1, 0.2], s: 1 };
    M["crunch-machine"] = { ...tirer(P(as, { d: [0, 0], t: [2, 0] }), P(as, { d: [28, 28], t: [12, 0], o: [0, 0, 0] }), "Enroule le buste vers l'avant", "Reviens en 2 secondes"), vue: [52, 10], mat: (J, S) => { const pv = [0, 0.86, -0.30]; return [...siege(J), boite([0, 0.80, -0.145], qAxe([1, 0, 0], -4), [0.32, 0.36, 0.06], C.mousse, 0.022), ...montant([0, 0, -0.32], 1.0), ...[1, -1].flatMap((s) => [boite(J.versBuste([s * 0.15, 0.10, 0.075]), J.buste.q, [0.10, 0.12, 0.05], C.mousse, 0.02), cyl(aller(J.prise[s > 0 ? "G" : "D"].p, J.prise[s > 0 ? "G" : "D"].axe, 0.07), aller(J.prise[s > 0 ? "G" : "D"].p, J.prise[s > 0 ? "G" : "D"].axe, -0.07), 0.0165, C.mousse), ...tube([J.versBuste([s * 0.19, 0.14, 0.09]), J.versBuste([s * 0.27, 0.14, -0.10]), [s * 0.27, pv[1], pv[2]]], 0.02, C.cadre)]), cyl([0.27, pv[1], pv[2]], [-0.27, pv[1], pv[2]], 0.025, C.cadre), ...rouleau(add(mid(J.p.Foot_L, J.p.Foot_R), [0, 0.03, 0.085]), 0.19, 0.045), boite([0, 0.045, 0.40], null, [0.44, 0.09, 0.34], C.cadre)]; } }; }
  { const as = { b: [0, 0.54, 0], o: [0, 0, 0], d: [0, 0], p: [0.16, 0, 0.36], y: 6, m: [0.21, -0.03, 0.27], k: [0.9, -1, 0], u: [0, 1, 0], s: 1 };
    M["rotation-machine"] = { cles: [{ p: P(as, { r: 40, t: [0, -10] }), d: 1.6, h: 0.3, l: "Tourne le buste, hanches fixes" }, { p: P(as, { r: -40, t: [0, 10] }), d: 1.6, h: 0.3, l: "Puis de l'autre côté" }], vue: [32, 12], mat: (J, S) => [...siege(J), ...montant([0, 0, -0.34], 1.55), ...[1, -1].flatMap((s) => { const q = J.prise[s > 0 ? "G" : "D"]; return [cyl(aller(q.p, q.axe, 0.09), aller(q.p, q.axe, -0.09), 0.0165, C.mousse), ...tube([aller(q.p, q.axe, 0.09), J.versBuste([s * 0.33, 0.02, 0.10]), J.versBuste([s * 0.33, 0.02, -0.16]), J.versBuste([0, 0.02, -0.18])], 0.018, C.cadre)]; }), dossier(J, S, { bas: -0.30, haut: 0.02 })] }; }
  // Bucheron, Pallof
  { const h = { p: [0.21, 0, -0.06], y: 12, s: 1, d: [0, 0] }; const q = [0.98, 1.98, 0.05];
    M["woodchop"] = { ...tirer(P(h, { b: [0.05, 0.90, -0.05], o: [2, 0, 14], r: 34, t: [0, 6], monde: true, mG: [0.26, 1.63, 0.29], mD: [-0.30, 1.55, 0.29], k: [0.5, -1, 0], uG: [-0.4, 0.9, 0], uD: [0.4, 0.9, 0] }), P(h, { b: [-0.05, 0.82, -0.09], o: [16, 0, -14], r: -36, t: [0, 0], monde: true, mG: [-0.27, 0.885, 0.31], mD: [0.21, 0.815, 0.31], k: [0.5, -1, 0], uG: [-0.5, 0.8, 0], uD: [0.5, 0.8, 0] }), "Tire en diagonale vers la hanche", "Remonte en 2 secondes"), vue: [16, 8], mat: (J) => { const m = mid(J.prise.G.p, J.prise.D.p), v = norm(sub(q, m)); return [...cylPoignee(J, m), cable(aller(m, v, 0.05), q), ...poulie(q, mul(v, -1)), ...colonne([1.04, 0, 0.05], 2.2, [-1, 0, 0])]; } };
    const cylPoignee = (J, m) => { const a = J.prise.G.axe; return [cyl(aller(m, a, 0.10), aller(m, a, -0.10), 0.0165, C.mousse)]; };
    const pal = (mat) => ({ ...tirer(P(h, { b: [0, 0.915, -0.05], o: [0, 0, 0], t: [0, 0], m: [0.022, -0.13, 0.19], k: [0.9, -1, -0.2], u: [0, 1, 0] }), P(h, { b: [0, 0.915, -0.05], o: [0, 0, 0], t: [0, 0], m: [0.022, -0.10, 0.52], k: [0.9, -1, -0.2], u: [0, 1, 0] }), "Pousse devant toi, résiste à la rotation", "Ramène à la poitrine", { aller: 1.2, pause: 1.4, retour: 1.6 }), mat, vue: [26, 8] });
    const pq = [1.05, 1.25, 0.12];
    M["pallof"] = pal((J) => { const m = mid(J.prise.G.p, J.prise.D.p); return [...cylPoignee(J, m), cable(add(m, [0.03, 0, 0]), pq), ...poulie(pq, [-1, 0, 0]), ...colonne([1.1, 0, 0.12], 2.0, [-1, 0, 0])]; });
    M["pallof-elastique"] = pal((J) => { const m = mid(J.prise.G.p, J.prise.D.p); return [elastique(m, pq), sph(m, 0.014, C.elastique), ...montant([1.08, 0, 0.12], 1.6)]; }); }
}

/* ═════════ CARDIO ═════════ */
{
  /** Un cycle de foulee. t = 0 : pied gauche pose devant. */
  const foulee = (t, { pas = 0.62, leve = 0.10, appui = 0.62, hb = 0.915, oscille = 0.018, lean = 3, bras = 22, coude = 25, vol = 0, large = 0.075, talon = 30, pente = 0, genouHaut = 0, sol = 0 }) => {
    const j = (ph) => { const u = ((ph % 1) + 1) % 1; if (u < appui) { const x = u / appui; return { z: pas / 2 - pas * x, y: 0, a: x > 0.55 ? talon * ((x - 0.55) / 0.45) ** 1.5 : x < 0.12 && !vol ? -14 * (1 - x / 0.12) : 0 }; }
      const x = (u - appui) / (1 - appui), e = x * x * (3 - 2 * x); return { z: -pas / 2 + pas * e, y: leve * Math.sin(Math.PI * Math.min(1, x * 1.05)) ** 1.0 * (1 - 0.25 * x) + genouHaut * Math.sin(Math.PI * x), a: talon * (1 - x) ** 1.2 * 1.25 - 14 * x * (vol ? 0.3 : 1) }; };
    const g = j(t), d = j(t + 0.5), tp = Math.tan(pente * D), s = Math.sin(2 * Math.PI * (t - 0.05));
    const y = sol + hb + oscille * Math.cos(4 * Math.PI * (t - appui / 2 - (vol ? 0.5 * (0.5 - appui) + 0.25 : 0)));
    return { b: [0, y, -0.02], o: [lean, 0, 4 * Math.cos(2 * Math.PI * t) * -1], r: 9 * Math.cos(2 * Math.PI * t), d: [0, 0], t: [0, 0], pG: [large, sol + g.y + g.z * tp, g.z - 0.045], aG: g.a - pente, pD: [large, sol + d.y + d.z * tp, d.z - 0.045], aD: d.a - pente, y: 4, eG: [-bras * Math.cos(2 * Math.PI * t), 8], eD: [bras * Math.cos(2 * Math.PI * t), 8], nG: coude + (vol ? 8 : 6) * -Math.cos(2 * Math.PI * t), nD: coude + (vol ? 8 : 6) * Math.cos(2 * Math.PI * t), f: [-0.12, 0, 1], pr: 0, s: 0.45 };
  };
  /** Tapis roulant : bande sombre a la hauteur `sol`, reperes clairs qui defilent avec le pied pose. */
  const tapis = ({ pente = 0, courbe = false, sol = 0.14, pas = 0.6, appui = 0.62 }) => (J, S, t = 0) => {
    const L = 0.80, tp = Math.tan(pente * D), yB = (z) => sol + z * tp + (courbe ? 0.20 * (z / L) ** 4 : 0), out = [];
    const troncon = (z0, z1, ep, lg, c, dy = 0) => { const y0 = yB(z0) + dy, y1 = yB(z1) + dy, a = Math.atan2(y1 - y0, z1 - z0) / D; return boite([0, (y0 + y1) / 2 - ep / 2, (z0 + z1) / 2], qAxe([1, 0, 0], -a), [lg, ep, Math.hypot(z1 - z0, y1 - y0) + 0.006], c, 0.003); };
    const n = courbe ? 10 : 1; for (let i = 0; i < n; i++) out.push(troncon(-L + (2 * L * i) / n, -L + (2 * L * (i + 1)) / n, 0.035, 0.48, C.tapis));
    const v = pas / appui, e = v / 3, u = ((t % 1) + 1) % 1; for (let i = -3; i <= 3; i++) { const z = i * e - ((u * v) % e); if (Math.abs(z) < L - 0.06) out.push(troncon(z - 0.012, z + 0.012, 0.036, 0.44, C.cadre, 0.0015)); }
    for (const s of [1, -1]) {
      const lat = courbe ? [-0.8, -0.55, -0.3, 0, 0.3, 0.55, 0.8].map((z) => [s * 0.285, yB(z) - 0.02, z]) : [[s * 0.285, yB(-L) - 0.02, -L], [s * 0.285, yB(L) - 0.02, L]];
      out.push(...tube(lat, 0.032, C.cadre), ...[-0.62, 0.62].map((z) => cyl([s * 0.285, yB(z) - 0.03, z], [s * 0.285, 0, z], 0.022, C.cadre)));
      const y = yB(0.70); out.push(cyl([s * 0.285, y, 0.72], [s * 0.285, y + 1.06, 0.80], 0.022, C.cadre), cyl([s * 0.285, y + 0.93, 0.79], [s * 0.285, y + 0.89, 0.42], 0.017, C.mousse));
    }
    const y = yB(0.70) + 1.12;
    return [...out, boite([0, y, 0.82], qAxe([1, 0, 0], -28), [0.60, 0.26, 0.045], C.cadre, 0.02), boite([0, y + 0.018, 0.797], qAxe([1, 0, 0], -28), [0.34, 0.15, 0.02], [0.02, 0.10, 0.16, 0.6], 0.008)];
  };
  const cardio = (o, periode, label, mat, vue = [58, 8]) => ({ dyn: (t) => foulee(t, o), periode, label, mat: mat || tapis(o), vue });
  M["marche"] = cardio({ pas: 0.60, hb: 0.925 }, 1.1, "Marche d'un bon pas, buste droit", () => []);
  M["marche-inclinee"] = cardio({ sol: 0.17, pas: 0.58, pente: 8, hb: 0.915, lean: 7, bras: 24 }, 1.15, "Pas réguliers, sans tenir les barres", null, [66, 8]);
  M["course-tapis"] = cardio({ sol: 0.14, pas: 0.60, leve: 0.30, appui: 0.36, hb: 0.880, oscille: 0.03, lean: 6, bras: 34, coude: 92, vol: 1, talon: 46 }, 0.72, "Foulée souple, épaules relâchées", null, [66, 8]);
  M["course"] = cardio({ pas: 0.60, leve: 0.30, appui: 0.36, hb: 0.880, oscille: 0.03, lean: 6, bras: 34, coude: 92, vol: 1, talon: 46 }, 0.72, "Foulée souple, épaules relâchées", () => [], [66, 8]);
  M["skillmill"] = cardio({ sol: 0.14, courbe: true, pas: 0.66, leve: 0.16, hb: 0.880, lean: 14, bras: 34, coude: 72, talon: 44 }, 0.85, "Pousse le tapis avec les jambes", null, [66, 8]);
  M["marche-fermier"] = { dyn: (t) => P(foulee(t, { pas: 0.42, leve: 0.07, hb: 0.932, bras: 0, coude: 5 }), { eG: [2, 9], eD: [2, 9], nG: 5, nD: 5, u: [0, 0, 1], s: 1, r: 0 }), periode: 1.05, label: "Marche droit, épaules basses", mat: halteres, vue: [46, 8] };
  { const mk = (haut, bras) => (t) => { const u = ((t % 1) + 1) % 1, g = Math.max(0, Math.sin(2 * Math.PI * u)), d = Math.max(0, -Math.sin(2 * Math.PI * u)); return { b: [0, 0.951, -0.045], o: [0, 0, 0], d: [0, 0], t: [0, 0], cG: [haut * g, 4, 0], gG: haut * 1.05 * g + 1, aG: 6 * g, cD: [haut * d, 4, 0], gD: haut * 1.05 * d + 1, aD: 6 * d, eG: [-bras * g + bras * d, 8], eD: [-bras * d + bras * g, 8], n: 88, f: [-0.1, 0, 1], pr: 0, s: 0.4 }; };
    M["montees-genoux"] = { dyn: mk(92, 42), periode: 0.95, label: "Genou à hauteur de hanche", mat: () => [], vue: [56, 8] };
    M["montees-genoux-lentes"] = { dyn: mk(92, 36), periode: 2.2, label: "Monte le genou en contrôle", mat: () => [], vue: [56, 8] };
    M["talons-fesses"] = { dyn: (t) => { const u = ((t % 1) + 1) % 1, g = Math.max(0, Math.sin(2 * Math.PI * u)), d = Math.max(0, -Math.sin(2 * Math.PI * u)); return { b: [0, 0.950, -0.045], o: [4, 0, 0], d: [0, 0], t: [0, 0], cG: [4 - 4 * g, 4, 0], gG: 6 + 112 * g, aG: 25 * g, cD: [4 - 4 * d, 4, 0], gD: 6 + 112 * d, aD: 25 * d, eG: [-28 * g + 28 * d, 8], eD: [-28 * d + 28 * g, 8], n: 85, f: [-0.1, 0, 1], pr: 0, s: 0.4 }; }, periode: 1.15, label: "Talon vers la fesse, genou bas", mat: () => [], vue: [108, 8] }; }
  // Velos
  const velo = ({ y = 1.02, zs = -0.24, lean = 30, main = [0.20, 1.10, 0.48], pedal = [0, 0.32, 0.02], r = 0.17, u = [-1, 0, 0], k = [0.8, -1, -0.2], per = 0.85, label, mat, air = false }) => ({ periode: per, label, vue: [72, 8], dyn: (t) => { const th = -2 * Math.PI * t; const f = (a) => { const s = Math.sin(a), c = Math.cos(a); return { p: [0.10, pedal[1] + r * c + 0.012 + 0.0, pedal[2] - r * s - 0.09], a: 10 + 14 * -s }; }; const g = f(th), d = f(th + Math.PI), sw = Math.sin(th) * 0.13; return { b: [0, y, zs], o: [lean, 0, 0], d: [6, 6], t: [-lean * 0.55, 0], pG: g.p, aG: g.a, pD: d.p, aD: d.a, plaque: true, y: 2, monde: true, ...(air ? { mG: [main[0], main[1], main[2] + sw], mD: [main[0], main[1], main[2] - sw] } : { m: main }), u, k, s: 1 }; },
    mat: (J, S) => { const out = [], cx = [pedal[0], pedal[1], pedal[2]]; for (const [c, s] of [["G", 1], ["D", -1]]) { const q = add(J.pied[c].sol, qRot(J.pied[c].q, [0, -0.012, 0.09])); out.push(boite(q, J.pied[c].q, [0.10, 0.022, 0.09], C.cadre, 0.006), cyl([s * 0.05, cx[1], cx[2]], [s * 0.05, q[1], q[2]], 0.012), cyl([s * 0.05, q[1], q[2]], q, 0.008)); } return [...out, cyl([0.055, cx[1], cx[2]], [-0.055, cx[1], cx[2]], 0.02), ...mat(J, cx, y, zs, main)]; } });
  const selle = (y, z) => [boite([0, y - 0.115, z - 0.02], null, [0.17, 0.05, 0.25], C.mousse, 0.024), boite([0, y - 0.115, z + 0.12], null, [0.06, 0.045, 0.16], C.mousse, 0.02)];
  const base = (z0, z1) => [boite([0, 0.03, z0], null, [0.48, 0.05, 0.08], C.cadre), boite([0, 0.03, z1], null, [0.48, 0.05, 0.08], C.cadre), boite([0, 0.055, (z0 + z1) / 2], null, [0.08, 0.05, z1 - z0], C.cadre)];
  const guidon = (m) => [cyl([m[0] + 0.05, m[1], m[2]], [-m[0] - 0.05, m[1], m[2]], 0.016, C.mousse)];
  M["velo"] = velo({ lean: 12, main: [0.21, 1.13, 0.34], y: 1.01, label: "Pédale rond, allure régulière", mat: (J, c, y, z, m) => [...selle(y, z), cyl([0, y - 0.14, z], [0, 0.10, c[2] - 0.05], 0.03, C.cadre), ...guidon(m), cyl(m.map((v, i) => (i ? v : 0)), [0, 0.35, 0.44], 0.03, C.cadre), boite([0, 0.36, 0.28], null, [0.16, 0.46, 0.56], C.cadre, 0.05), ...base(-0.42, 0.66), boite([0, m[1] + 0.13, m[2] + 0.08], qAxe([1, 0, 0], -30), [0.30, 0.20, 0.03], C.cadre)] });
  M["velo-rpm"] = velo({ lean: 42, main: [0.17, 1.06, 0.52], y: 1.03, per: 0.68, label: "Cadence rapide, buste gainé", mat: (J, c, y, z, m) => [...selle(y, z), cyl([0, y - 0.14, z], [0, 0.10, c[2] - 0.12], 0.026, C.cadre), ...guidon(m), cyl([0, m[1], m[2]], [0, 0.42, 0.46], 0.026, C.cadre), cyl([0, 0.62, -0.06], [0, 0.55, 0.46], 0.03, C.cadre), disque([0, 0.36, 0.56], [1, 0, 0], 0.24, 0.05, C.acier), cyl([0, 0.42, 0.48], [0, 0.32, c[2]], 0.026, C.cadre), ...base(-0.38, 0.74)] });
  M["air-bike"] = velo({ lean: 14, main: [0.25, 1.17, 0.36], y: 1.01, per: 0.8, u: [-0.5, 1, 0], air: true, label: "Pousse et tire, jambes et bras ensemble", mat: (J, c, y, z) => [...selle(y, z), cyl([0, y - 0.14, z], [0, 0.10, c[2] - 0.05], 0.03, C.cadre), disque([0, 0.42, 0.56], [1, 0, 0], 0.33, 0.11, C.cadre), ...["G", "D"].flatMap((k) => { const q = J.prise[k], s = k === "G" ? 1 : -1; return [cyl(aller(q.p, q.axe, 0.08), aller(q.p, q.axe, -0.08), 0.0165, C.mousse), ...tube([aller(q.p, q.axe, -0.08), [s * 0.17, 0.70, 0.36], [s * 0.17, 0.30, 0.30]], 0.016, C.cadre)]; }), ...base(-0.42, 0.72)] });
  // Elliptique : pieds a plat, bras opposes
  M["elliptique"] = { periode: 1.25, label: "Mouvement ample, buste droit", vue: [66, 8], dyn: (t) => { const f = (a) => ({ p: [0.12, 0.20 + 0.10 * (1 + Math.sin(a)) * 0.7, 0.26 * Math.cos(a) - 0.04], a: 10 - 16 * Math.cos(a) + 6 }); const a = -2 * Math.PI * t, g = f(a), d = f(a + Math.PI); return { b: [0, 1.115 + 0.012 * Math.cos(2 * a), -0.05], o: [5, 0, 0], r: 5 * Math.cos(a), d: [0, 0], t: [0, 0], pG: g.p, aG: g.a, pD: d.p, aD: d.a, plaque: true, y: 0, monde: true, mG: [0.26, 1.40, 0.36 - 0.13 * Math.cos(a)], mD: [0.26, 1.40, 0.36 + 0.13 * Math.cos(a)], u: [0, 1, 0.1], k: [0.7, -1, -0.3], s: 1 }; },
    mat: (J) => [...["G", "D"].flatMap((c) => { const s = c === "G" ? 1 : -1, p = J.pied[c], q = J.prise[c], m = add(p.sol, qRot(p.q, [0, -0.025, 0.08])); return [boite(m, p.q, [0.15, 0.04, 0.38], C.cadre, 0.015), cyl(add(m, [0, -0.02, 0.05]), [s * 0.14, 0.30, 0.74], 0.02, C.cadre), cyl(add(m, [0, -0.02, -0.12]), [s * 0.14, 0.32 + (m[1] - 0.25), -0.62], 0.02, C.cadre), cyl(aller(q.p, q.axe, 0.09), aller(q.p, q.axe, -0.10), 0.0165, C.mousse), ...tube([aller(q.p, q.axe, -0.10), [s * 0.20, 0.92, 0.66], [s * 0.14, 0.30, 0.74]], 0.018, C.cadre)]; }), disque([0, 0.36, -0.66], [1, 0, 0], 0.26, 0.10, C.cadre), ...montant([0, 0, 0.74], 1.5), boite([0, 1.52, 0.71], qAxe([1, 0, 0], -20), [0.34, 0.22, 0.04], C.cadre), ...base(-0.8, 0.78)] };
  // Rameur
  { const pl = { p: [0.115, 0.20, 0.62], a: -42, plaque: true, y: 4, genou: [0.15, 1, 0], u: [-1, 0, 0], s: 1, b: [0, 0.40, 0] };
    const A = P(pl, { b: [0, 0.40, 0.135], o: [20, 0, 0], d: [6, 6], t: [-10, 0], m: [0.20, -0.10, 0.52], k: [0.8, -1, -0.3] }), B = P(pl, { b: [0, 0.40, -0.215], o: [18, 0, 0], d: [2, 2], t: [-6, 0], m: [0.20, -0.17, 0.53], k: [0.8, -1, -0.3] }), Cc = P(pl, { b: [0, 0.40, -0.225], o: [-18, 0, 0], d: [2, 0], t: [4, 0], m: [0.21, -0.22, 0.175], k: [0.8, -0.8, -1], l: [-2, -8] });
    const rameur = (J) => { const m = mid(J.prise.G.p, J.prise.D.p), v = [0, 0.62, 0.98], z = J.p.Pelvis[2]; return [boite([0, 0.255, -0.18], null, [0.07, 0.07, 1.75], C.cadre, 0.012), boite([0, 0.15, -0.95], null, [0.40, 0.05, 0.06], C.cadre), cyl([0, 0.24, -0.95], [0, 0.05, -0.95], 0.025, C.cadre), boite([0, 0.305, z], null, [0.30, 0.055, 0.24], C.mousse, 0.026), cyl([0.24 + 0.05, m[1], m[2]], [-0.29, m[1], m[2]], 0.0155, C.mousse), cable(m, v), disque([0, 0.46, 1.08], [1, 0, 0], 0.28, 0.14, C.cadre), boite([0, 0.03, 1.0], null, [0.46, 0.05, 0.40], C.cadre), cyl([0, 0.7, 1.05], [0, 1.02, 0.92], 0.018, C.cadre), boite([0, 1.05, 0.90], qAxe([1, 0, 0], -15), [0.24, 0.18, 0.03], C.cadre), ...["G", "D"].map((c) => { const p = J.pied[c]; return boite(add(p.sol, qRot(p.q, [0, -0.02, 0.07])), p.q, [0.12, 0.03, 0.32], C.cadre, 0.01); })]; };
    M["rameur"] = { cles: [{ p: A, d: 1.05, h: 0.08, l: "Reviens : bras, buste, puis jambes" }, { p: B, d: 0.5, h: 0, l: "Pousse avec les jambes" }, { p: Cc, d: 0.45, h: 0.12, l: "Puis tire vers les côtes" }, { p: P(B, { o: [10, 0, 0] }), d: 0.6, h: 0, l: "Reviens : bras, buste, puis jambes" }], mat: rameur, vue: [104, 10] }; }
  // Escalier : marches qui descendent
  M["escalier"] = { periode: 1.5, label: "Pose tout le pied, buste droit", vue: [112, 8], dyn: (t) => { const hs = 0.20, ps = 0.25; const j = (ph) => { const u = ((ph % 1) + 1) % 1; if (u < 0.6) { const x = u / 0.6; return { p: [0.10, 0.60 - 2 * hs * x * 0.6 / 0.5 * 0.5 * 1.0, 0.20 - 2 * ps * x * 0.6 / 0.5 * 0.5], a: x > 0.8 ? 30 * (x - 0.8) / 0.2 : 0 }; } const x = (u - 0.6) / 0.4, e = x * x * (3 - 2 * x), y0 = 0.60 - 1.2 * hs, z0 = 0.20 - 1.2 * ps; return { p: [0.10, y0 + 1.2 * hs * e + 0.09 * Math.sin(Math.PI * x), z0 + 1.2 * ps * e - 0.05 * Math.sin(Math.PI * x)], a: 30 * (1 - x) }; }; const g = j(t), d = j(t + 0.5); return { b: [0, 1.285, -0.03], o: [9, 0, 0], r: 0, d: [0, 0], t: [-3, 0], pG: g.p, aG: g.a, pD: d.p, aD: d.a, y: 2, monde: true, m: [0.27, 1.38, 0.44], u: [-0.3, 0, 1], k: [0.5, -1, -0.4], s: 0.5 }; },
    mat: (J, S, t = 0) => { const u = ((t % 1) + 1) % 1, hs = 0.20, ps = 0.25, out = []; const f = (u * 2 * 1) % 1; for (let i = -2; i < 3; i++) { const k = i - f + 0; const y = 0.60 + k * hs, z = 0.27 + k * ps; if (y < 0.05 || y > 0.85) continue; out.push(boite([0, y - 0.03, z], null, [0.50, 0.05, 0.27], C.cadre, 0.01)); } return [...out, ...[1, -1].flatMap((s) => [boite([s * 0.31, 0.38, 0.18], null, [0.05, 0.76, 0.98], C.cadre, 0.03), ...tube([[s * 0.29, 0.75, -0.18], [s * 0.29, 1.36, 0.0], [s * 0.29, 1.36, 0.55], [s * 0.29, 0.75, 0.62]], 0.018, C.cadre)]), boite([0, 1.55, 0.64], qAxe([1, 0, 0], -20), [0.46, 0.26, 0.04], C.cadre), cyl([0.2, 0.7, 0.66], [0.2, 1.5, 0.66], 0.02, C.cadre), cyl([-0.2, 0.7, 0.66], [-0.2, 1.5, 0.66], 0.02, C.cadre)]; } };
  // Corde a sauter
  M["corde-a-sauter"] = { periode: 0.55, label: "Petits bonds, poignets qui tournent", vue: [38, 8], dyn: (t) => { const h = 0.055 * Math.max(0, Math.sin(2 * Math.PI * t)); return { b: [0, 0.955 + h, -0.045], o: [2, 0, 0], d: [0, 0], t: [0, 0], p: [0.08, h, -0.06], a: 22 + 10 * (h / 0.055), y: 3, e: [-6, 16], n: 66, f: [0.55, 0, 0.9], pr: -20, s: 1 }; },
    mat: (J, S, t = 0) => { const a = 2 * Math.PI * (t + 0.0) + Math.PI * 0.5, g = J.prise.G.p, d = J.prise.D.p, m = mid(g, d), R = 0.98, dirv = [0, -Math.cos(a - Math.PI / 2) , Math.sin(a - Math.PI / 2)]; const pts = Array.from({ length: 19 }, (_, i) => { const u = (i / 18) * Math.PI, x = Math.cos(u) * (0.30 + 0.12 * Math.sin(u)), r = Math.sin(u) ** 0.6 * R; return [x * (Math.abs(g[0]) / 0.30), m[1] + dirv[1] * r, m[2] + dirv[2] * r]; }); return [...pts.slice(1).map((p, i) => cyl(pts[i], p, 0.005, C.or)), ...["G", "D"].map((c) => cyl(aller(J.prise[c].p, J.prise[c].axe, 0.07), aller(J.prise[c].p, J.prise[c].axe, -0.06), 0.015, C.mousse))]; } };
  // Jumping jacks
  M["jumping-jacks"] = { periode: 1.05, label: "Écarte et resserre en rythme", vue: [8, 6], dyn: (t) => { const u = 0.5 - 0.5 * Math.cos(2 * Math.PI * t), h = 0.05 * Math.sin(2 * Math.PI * t) ** 2, x = 0.09 + 0.30 * u; return { b: [0, 0.925 - 0.075 * u ** 2 + h, -0.045], o: [0, 0, 0], d: [0, 0], t: [0, 0], p: [x, h, -0.06], a: 12 + 14 * (h / 0.05), y: 6 + 12 * u, e: [6, 12 + 142 * u], n: 16, f: [-0.4, 0.3, 1], u: [0, 0, 1], s: 0.05 }; }, mat: () => [] };
  // Skater : bonds lateraux
  { const f = (s) => { const c = s > 0 ? "G" : "D", o = s > 0 ? "D" : "G"; return { b: [0.36 * s, 0.70, -0.16], o: [34, -4 * s, 0], r: -16 * s, d: [2, 2], t: [-12, 0], ["p" + c]: [0.42, 0, -0.06], ["y" + c]: 8, ["a" + c]: 0, ["p" + o]: [0.06, 0.10, -0.42], ["a" + o]: 40, ["y" + o]: 0, ["e" + c]: [-34, 18], ["n" + c]: 40, ["e" + o]: [48, -12], ["n" + o]: 62, f: [-0.2, 0, 1], pr: 0, s: 0.3 }; }, v = (s) => ({ b: [0, 0.93, -0.10], o: [16, 0, 0], r: 0, d: [0, 0], t: [-4, 0], pG: [0.20, 0.13, -0.10], pD: [0.20, 0.13, -0.10], aG: 34, aD: 34, yG: 4, yD: 4, eG: [0, 24], eD: [0, 24], nG: 50, nD: 50, f: [-0.2, 0, 1], pr: 0, s: 0.3 });
    M["skater"] = { cles: [{ p: f(1), d: 0.36, h: 0.28, l: "Amortis sur une jambe" }, { p: v(), d: 0.3, h: 0, l: "Saute sur le côté" }, { p: f(-1), d: 0.36, h: 0.28, l: "Amortis sur une jambe" }, { p: v(), d: 0.3, h: 0, l: "Saute sur le côté" }], mat: () => [], vue: [12, 10] }; }
  // Burpees
  { const pl = gaine(0.585, { zA: -0.98 }), pb = gaine(0.24, { zA: -0.98 }), zm = pl.zEp, mains = { ...PAUME, m: [0.27, -0.002, zm], k: [1, -0.75, -0.4] }; const libre = (e, n) => ({ e, n, f: [0, 0, 1], pr: 0, s: 0.1 });
    // La main libre est exprimee comme cible pour garder une interpolation continue.
    const deb = (m, o) => ({ p: [0.13, 0, zm - 0.42], a: 0, y: 8, d: [0, 0], t: [0, 0], monde: true, m, h: [0, -1, 0.1], u: [-0.3, 0.1, 1], k: [0.6, 0, -1], s: 0.1, ...o });
    const z0 = zm - 0.42, H = deb([0.27, 0.80, z0 + 0.06], { b: [0, 0.935, z0 + 0.015], o: [0, 0, 0] });
    const S1 = P(deb(mains.m, { b: [0, 0.47, z0 - 0.13], o: [72, 0, 0], d: [10, 10], t: [-20, 0], a: 34, w: 8 }), mains, { p: [0.17, 0, z0] });
    const J1 = deb([0.17, 2.05, z0 + 0.02], { b: [0, 1.10, z0 + 0.03], o: [0, 0, 0], p: [0.12, 0.14, z0], a: 46, h: [0, 1, 0], u: [0, 0, -1], k: [1, 0, 0.4] });
    const PJ = deb([0.23, 1.26, z0 + 0.60], { b: [0, 0.86, z0 - 0.02], o: [14, 0, 0], a: 20, h: [0, 0.1, 1], u: [0, 1, 0], k: [0.6, -1, -0.2] });
    // Les bras redescendent par les cotes, comme apres un saut, sans repasser contre les epaules.
    const R1 = deb([0.60, 1.42, z0 + 0.10], { b: [0, 0.95, z0 + 0.02], o: [0, 0, 0], a: 14, p: [0.125, 0.02, z0], h: [1, 0.05, 0.1], u: [0, 0, 1], k: [0.3, -0.4, -1] });
    M["burpees"] = { cles: [{ p: H, d: 0.28, h: 0.25, l: "Reviens debout" }, { p: S1, d: 0.6, h: 0.05, l: "Pose les mains au sol" }, { p: P(pl, mains), d: 0.4, h: 0.08, l: "Jambes en arrière" }, { p: P(pb, mains), d: 0.55, h: 0.05, l: "Descends la poitrine" }, { p: P(pl, mains), d: 0.4, h: 0.03, l: "Pousse le sol" }, { p: S1, d: 0.42, h: 0.05, l: "Ramène les pieds" }, { p: PJ, d: 0.32, h: 0, l: "Saute bras en l'air" }, { p: J1, d: 0.24, h: 0.03, l: "Saute bras en l'air" }, { p: R1, d: 0.26, h: 0, l: "Reviens debout" }], mat: () => [], vue: [64, 10] }; }
  // Traineau
  M["traineau"] = { periode: 1.2, label: "Pousse fort, dos plat, petits pas", vue: [70, 8], dyn: (t) => { const f = foulee(t, { pas: 0.58, leve: 0.10, hb: 0.80, oscille: 0.01, lean: 0, talon: 52, appui: 0.58 }); return P({ b: [0, 0.76, -0.12], o: [58, 0, 0], d: [0, 0], t: [-22, 0], pG: [0.09, f.pG[1], f.pG[2] - 0.42], aG: Math.max(18, f.aG + 22), pD: [0.09, f.pD[1], f.pD[2] - 0.42], aD: Math.max(18, f.aD + 22), y: 2, monde: true, m: [0.22, 0.88, 0.80], u: [-0.1, 1, -0.2], k: [0.8, -1, -0.3], s: 1 }); },
    mat: () => [...[1, -1].flatMap((s) => [cyl([s * 0.22, 0.10, 0.92], [s * 0.22, 1.06, 0.76], 0.021), boite([s * 0.24, 0.045, 1.22], null, [0.07, 0.05, 1.0], C.acier, 0.015)]), boite([0, 0.085, 1.22], null, [0.52, 0.035, 0.50], C.cadre), cyl([0, 0.1, 1.22], [0, 0.42, 1.22], 0.024), ...[0, 1, 2].map((i) => disque([0, 0.135 + i * 0.052, 1.22], [0, 1, 0], 0.2, 0.045)), cyl([0.22, 0.55, 0.845], [-0.22, 0.55, 0.845], 0.016)] };
}

/* ═════════ MOBILITE ═════════ */
{
  const deb = P(DEB, { o: [0, 0, 0], d: [0, 0], t: [0, 0] });
  { const f = (z, y, l) => ({ b: [0, y, z], o: [l, 0, 0], d: [0, 0], t: [0, 0], pG: [0.09, 0, 0.22], aG: 0, pD: [0.10, 0, -0.42], aD: 40, y: 2, monde: true, m: [0.20, 1.22, 0.52], h: [0.05, 1, 0], u: [-1, 0, 0], k: [0.8, -1, -0.2], s: -0.35 });
    M["mobilite-cheville"] = { cles: [{ p: f(-0.05, 0.850, 4), d: 1.6, h: 0.3, l: "Reviens doucement" }, { p: f(0.055, 0.785, 6), d: 1.8, h: 0.5, l: "Genou vers le mur, talon au sol" }], mat: () => [mur(0.575, -1)], vue: [106, 8] }; }
  { // 90/90 : assis, une jambe devant, une sur le cote ; les genoux passent d'un cote a l'autre.
    const f = (s) => ({ b: [0, 0.125, 0], o: [4, 0, 0], d: [2, 2], t: [0, 0], cG: s > 0 ? [85, 24, 90] : [72, 68, -66], gG: s > 0 ? 104 : 105, aG: s > 0 ? 10 : 30, cD: s > 0 ? [72, 68, -66] : [85, 24, 90], gD: s > 0 ? 105 : 104, aD: s > 0 ? 30 : 10, r: 14 * s, m: [0.30, -0.44, -0.26], k: [0.6, 0, -1], h: [0.5, -0.45, -0.8], u: [-0.6, 0, -0.4], s: 0.05 });
    const mi = { b: [0, 0.125, 0], o: [-6, 0, 0], d: [2, 2], t: [0, 0], cG: [135, 33, 0], gG: 101, aG: 0, cD: [135, 33, 0], gD: 101, aD: 0, r: 0, m: [0.30, -0.44, -0.26], k: [0.6, 0, -1], h: [0.5, -0.45, -0.8], u: [-0.6, 0, -0.4], s: 0.05 };
    const nn = (d, h) => ({ cles: [{ p: f(1), d, h, l: "Laisse descendre les genoux" }, { p: mi, d, h: 0, l: "Remonte les genoux" }, { p: f(-1), d, h, l: "Puis de l'autre côté" }, { p: mi, d, h: 0, l: "Remonte les genoux" }], mat: () => [tapisSol(-0.45, 0.75, 1.3)], vue: [18, 18] });
    M["hanches-90-90"] = nn(1.5, 1.0); M["hanches-90-90-dynamique"] = nn(0.9, 0.2); }
  { const f = (r, t) => P(deb, { p: [0.15, 0, -0.06], r, t: [0, t], o: [0, 0, r * 0.18], m: [0.09, -0.10, 0.20], k: [1, -0.1, 0], h: [-1, 0, 0.1], u: [0, 1, 0], s: 0.1 });
    M["rotation-thoracique"] = { cles: [{ p: f(44, 6), d: 1.3, h: 0.2, l: "Tourne le buste, hanches fixes" }, { p: f(-44, -6), d: 1.3, h: 0.2, l: "Puis de l'autre côté" }], mat: () => [], vue: [16, 8] }; }
  M["cercles-bras"] = { periode: 2.4, label: "Grands cercles, épaules basses", vue: [58, 8], mat: () => [], dyn: (t) => { const a = 360 * t; return P(deb, { e: [a, 16 + 12 * Math.sin(a * D) ** 2], n: 6, f: [0, 0, 1], pr: 0, s: 0.1 }); } };
  M["rotations-epaules"] = { ...tenir(P(deb, { e: [6, 84], n: 5, f: [0, 0, 1], u: [0, 0.75, 1] }), P(deb, { e: [6, 84], n: 5, f: [0, 0, 1], u: [0, -0.9, 0.7] }), "Tourne les paumes vers le haut", "Puis vers le bas", 1.1), mat: () => [], vue: [14, 6] };
  M["cercles-bassin"] = { periode: 3.2, label: "Grands cercles du bassin, pieds fixes", vue: [34, 8], mat: () => [], dyn: (t) => { const a = 2 * Math.PI * t; return P(deb, { p: [0.17, 0, -0.06], b: [0.075 * Math.cos(a), 0.918, -0.045 + 0.07 * Math.sin(a)], o: [-9 * Math.sin(a), 8 * Math.cos(a), 0], d: [5 * Math.sin(a), 4 * Math.sin(a)], i: -8 * Math.cos(a), m: [0.215, -0.40, 0.05], k: [1, 0, -0.35], h: [-0.5, -0.6, 0.6], u: [0.2, 0.3, -1], s: 0.15 }); } };
  { const f = (z, l, d) => ({ b: [0, 0.905, z], o: [l, 0, 0], d, t: [-4, 0], p: [0.12, 0, -0.42], y: 4, monde: true, m: [0.20, 1.30, 0.50], h: [0, 1, 0.05], u: [-1, 0, 0], k: [0.7, -1, 0], s: -0.35 });
    M["extension-thoracique-mur"] = { cles: [{ p: f(-0.335, 28, [0, 2]), d: 1.8, h: 0.3, l: "Reviens en soufflant" }, { p: P(f(-0.47, 58, [-2, -14]), { t: [2, 0] }), d: 2, h: 0.8, l: "Laisse descendre la poitrine" }], mat: () => [mur(0.555, -1)], vue: [106, 8] }; }
  { // Etirement fessier allonge : cheville gauche sur le genou droit, mains derriere la cuisse droite.
    const f = (fl, cG, my, mz) => ({ b: [0, 0.105, 0], o: [-90, 0, 0], d: [fl > 90 ? 6 : 2, 2], t: [fl > 90 ? 10 : 6, 0], cD: [fl, 4, 0], gD: 92, aD: 0, cG, gG: 118, aG: 0, mG: [-0.055, my, mz], mD: [0.165, my, mz], k: [1, -0.4, -0.3], h: [-0.9, -0.2, 0.3], u: [0.1, 1, 0.2], s: 0.3 });
    M["etirement-fessier"] = { cles: [{ p: f(84, [99, 24, 90], -0.45, 0.20), d: 1.8, h: 0.4, l: "Relâche doucement" }, { p: f(108, [121, 24, 93], -0.43, 0.27), d: 2.2, h: 1.6, l: "Ramène les jambes vers toi, respire" }], mat: () => [tapisSol(-0.85, 0.65)], vue: [54, 18] }; }
  { // Ouverture thoracique : couche sur le cote droit, le bras gauche ouvre.
    const b = { b: [0, 0.165, 0], o: [0, 90, 0], i: -7, lD: [0, 26], d: [0, 0], cG: [84, -2, 0], gG: 88, aG: 0, cD: [84, 0, 0], gD: 88, aD: 0, eD: [88, 0], nD: 4, fD: [0, 1, 0], prD: 0, sD: 0.05, nG: 6, fG: [0, 0.2, 1], prG: 0, sG: 0.05 };
    M["ouverture-thoracique"] = { cles: [{ p: P(b, { r: 0, t: [0, 0], eG: [88, 0] }), d: 2, h: 0.3, l: "Referme en soufflant" }, { p: P(b, { r: 28, t: [0, 22], eG: [88, 48] }), d: 1.1, h: 0, l: "Ouvre le bras vers le plafond" }, { p: P(b, { r: 58, t: [0, 30], eG: [92, 88] }), d: 1.3, h: 1.0, l: "Suis ta main du regard" }, { p: P(b, { r: 28, t: [0, 22], eG: [88, 48] }), d: 1.1, h: 0, l: "Referme en soufflant" }], mat: () => [boite([-0.35, 0.006, 0.15], null, [2.0, 0.014, 0.9], C.tapis, 0.006)], vue: [22, 34] }; }
  { // Le plus grand etirement : fente, main au sol, l'autre bras vers le plafond.
    const fe = { b: [0, 0.49, -0.065], o: [59, 0, 0], d: [10, 10], t: [-14, 0], pG: [0.15, 0, 0.36], yG: 6, aG: 0, pD: [0.09, 0, -0.80], aD: 62, yD: 0 };
    const mD = { mondeD: true, mD: [0.14, -0.002, 0.42], hD: [0.05, 0, 1], uD: [-1, 0, 0.05], kD: [0.8, -0.6, -0.3], sD: 0.02 };
    const A = P(fe, mD, { r: -6, eG: [66, 4], nG: 78, fG: [-0.7, 0.6, 0.4], prG: 40, sG: 0.05 }), B = P(fe, mD, { r: 52, t: [-4, 34], eG: [80, 84], nG: 6, fG: [0, 0.2, 1], prG: 0, sG: 0.05 });
    M["grand-etirement"] = { cles: [{ p: A, d: 1.8, h: 0.4, l: "Coude vers le pied avant" }, { p: B, d: 1.8, h: 0.8, l: "Ouvre le bras vers le plafond" }], mat: () => [], vue: [48, 14] }; }
  { const f = (r) => ({ b: [0, 0.105, 0], o: [-90, 0, 0], d: [0, r], t: [6, 0], p: [0.12, 0, 0.42], y: 4, m: [0.045, -0.26 - (r < 0 ? 0 : 0), 0.150 + (r < 0 ? 0.022 : 0)], k: [1, -0.3, -0.5], h: [-1, -0.1, 0.05], u: [0, 1, 0], s: 0.05 });
    M["respiration"] = { cles: [{ p: f(0), d: 4, h: 0.4, l: "Expire lentement par la bouche" }, { p: f(-2), d: 3, h: 0.6, l: "Inspire par le nez, le ventre se gonfle" }], mat: () => [tapisSol(-0.85, 0.65)], vue: [58, 18] }; }
}

delete M._landmine;

/* ═════════ VUES DE DEPART ═════════ */
// Lacet et tangage choisis par mesure (scripts-migration/outils/anatomie-visibilite.mjs) :
// le muscle principal se voit a chaque phase, sans montant ni disque devant.
for (const l of `dev-couche dev-couche-pause dev-couche-spoto dev-couche-smith dev-couche-halteres presse-pec-couche-machine:166 38
dev-couche-serre:172 40
dev-couche-planche:30 12
dev-incline-barre dev-incline-halteres dev-incline-smith:160 40
dev-decline-halteres:160 36
presse-pec-machine presse-pec-convergente presse-pec-unilaterale:14 16
presse-incline-machine presse-incline-convergente:14 28
pompes pompes-genoux pompes-large pompes-serrees:30 8
pompes-mur:36 12
planche planche-dynamique:52 6
montees-genoux-sol:24 8
dev-epaules-halteres dev-epaules-halteres-debout:10 14
dev-epaules-barre dev-epaules-smith:12 10
dev-epaules-debout:24 40
dev-arnold:54 10
dev-epaules-machine dev-epaules-convergent:16 24
landmine-press:35 30
elevations-laterales elevations-laterales-bouteilles elevations-laterales-machine elevation-laterale-poulie:20 32
elevations-frontales:36 32
tirage-menton tirage-menton-elastique:40 36
shrug-machine:158 28
tirage-dos-au-sol:48 12
rowing-table:72 8
pullover-machine pullover-charge:104 14
curl-barre curl-ez:26 20
curl-machine curl-machine-charge:104 28
triceps-corde triceps-barre triceps-elastique-unilateral:150 10
triceps-nuque:84 12
triceps-machine triceps-machine-charge:98 8
kickback-poulie:138 26
kickback-halteres:138 32
dips dips-machine:30 10
dips-leste:126 34
dips-assistes:140 34
presse-inclinee:96 12
mollets-presse:84 28
rack-pull:160 12
souleve-trap-bar:150 10
good-morning:145 10
extension-lombaires:138 40
extension-lombaires-machine:150 24
step-up-halteres:30 12
leg-curl-assis:78 2
leg-curl-allonge:72 28
abducteurs-machine:86 8
abduction-poulie:112 8
clamshell:172 24
adducteurs-machine:14 44
kickback-fessier-machine:148 12
hip-thrust-barre hip-thrust-pdc:97 3
hip-thrust-smith hip-thrust-machine:112 2
pont-fessier:62 8
crunch:78 32
crunch-inverse:172 38
crunch-poulie:72 10
crunch-machine:12 8
russian-twist:104 10
dead-bug:128 36
bird-dog:140 20
chat-vache:70 28
superman:150 38
marche-inclinee:140 10
escalier:146 12
corde-a-sauter:128 10
skater jumping-jacks:150 10
hanches-90-90 hanches-90-90-dynamique:150 14
cercles-bras:35 30
rotations-epaules:155 10
respiration:64 34`.split("\n")) { const [ids, v] = l.split(":"); for (const id of ids.split(" ")) M[id].vue = v.split(" ").map(Number); }

/* Machines et barres des clubs : reprennent des poses ci-dessus, donc ajoutees en dernier. */
ajouterMarques(M, { P, tirer, descendre, tenir, couche, PIEDS, DEB, HAUT });
