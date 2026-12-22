/**
 * Materiel de musculation, en formes simples : barres, haltères, bancs,
 * poulies, machines. Chaque piece = { cle, geo, m, c } pour le moteur.
 * Les prises viennent toujours du corps resolu : ce qui est tenu est tenu.
 */
import { add, sub, mul, aller, cross, dot, len, mid, norm, ortho, lerp, qAxe, qMul, qRot, qVers, qRepere, m4 } from "./vecteurs.js";

/* Couleurs lineaires + metal */
export const C = {
  acier: [0.50, 0.51, 0.54, 0.9], fonte: [0.030, 0.031, 0.036, 0.18], cadre: [0.105, 0.108, 0.122, 0.4], mousse: [0.036, 0.037, 0.043, 0.02],
  or: [0.80, 0.52, 0.045, 0.3], elastique: [0.78, 0.36, 0.05, 0.05], cable: [0.32, 0.33, 0.35, 0.6], bois: [0.30, 0.17, 0.075, 0.05], mur: [0.050, 0.052, 0.060, 0.0], tapis: [0.022, 0.023, 0.027, 0.0], corde: [0.38, 0.33, 0.25, 0], blanc: [0.55, 0.55, 0.53, 0]
};
const Y = [0, 1, 0], Z = [0, 0, 1], I = [0, 0, 0, 1];

/* ───────── Geometries unitaires ───────── */
/** Solide de revolution autour de y ; profil [[r, y], …] ; aretes vives entre segments. */
function tour(profil, n = 28) {
  const p = [], nn = [], idx = [];
  for (let k = 0; k < profil.length - 1; k++) {
    const [r0, y0] = profil[k], [r1, y1] = profil[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = (r0 - r1) / l, b = p.length / 3;
    for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); p.push(r0 * c, y0, r0 * s, r1 * c, y1, r1 * s); nn.push(nr * c, ny, nr * s, nr * c, ny, nr * s); }
    for (let i = 0; i < n; i++) { const a = b + 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  return { p, n: nn, i: idx };
}
function sphere(n = 20) {
  const p = [], i = [];
  for (let a = 0; a <= n; a++) for (let b = 0; b <= 2 * n; b++) { const t = (a / n) * Math.PI, f = (b / n) * Math.PI; p.push(Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)); }
  for (let a = 0; a < n; a++) for (let b = 0; b < 2 * n; b++) { const q = a * (2 * n + 1) + b; i.push(q, q + 1, q + 2 * n + 1, q + 1, q + 2 * n + 2, q + 2 * n + 1); }
  return { p, n: p.slice(), i };
}
/** Pave aux aretes adoucies. */
function pave(w, h, d, r) {
  const p = [], nn = [], idx = [], K = 4;
  const H = [w / 2, h / 2, d / 2]; r = Math.min(r, ...H);
  for (let f = 0; f < 6; f++) {
    const ax = f >> 1, s = f & 1 ? -1 : 1, u = (ax + 1) % 3, v = (ax + 2) % 3, b = p.length / 3;
    const g = []; for (let i = 0; i <= K; i++) g.push([-1, i / K]); for (let i = 0; i <= K; i++) g.push([1, i / K]);
    const pts = g.map(([c, t]) => { const a = (c < 0 ? (1 - t) : t) * Math.PI / 4; return { c, a }; });
    for (const U of pts) for (const V of pts) {
      const n = [0, 0, 0]; n[ax] = s; n[u] = U.c * Math.tan(U.a); n[v] = V.c * Math.tan(V.a);
      const nu = norm(n), q = [0, 0, 0]; q[ax] = s * (H[ax] - r) + nu[ax] * r; q[u] = U.c * (H[u] - r) + nu[u] * r; q[v] = V.c * (H[v] - r) + nu[v] * r;
      p.push(...q); nn.push(...nu);
    }
    const m = pts.length;
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < m - 1; j++) { const a = b + i * m + j; if (s > 0) idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); else idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); }
  }
  return { p, n: nn, i: idx };
}
function tore(R, r, n = 26, m = 10, arc = 1) {
  const p = [], nn = [], i = [];
  for (let a = 0; a <= n; a++) for (let b = 0; b <= m; b++) { const t = (a / n) * 2 * Math.PI * arc, f = (b / m) * 2 * Math.PI, c = Math.cos(f); p.push((R + r * c) * Math.cos(t), (R + r * c) * Math.sin(t), r * Math.sin(f)); nn.push(c * Math.cos(t), c * Math.sin(t), Math.sin(f)); }
  for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) { const q = a * (m + 1) + b; i.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); }
  return { p, n: nn, i };
}
const GEO = {
  cyl: () => tour([[0, -0.5], [1, -0.5], [1, 0.5], [0, 0.5]]),
  sph: () => sphere(),
  // Disque de fonte : moyeu, voile creux, jante.
  disque: () => tour([[0, -0.5], [0.24, -0.5], [0.24, -0.28], [0.74, -0.28], [0.80, -0.5], [0.97, -0.5], [1, -0.38], [1, 0.38], [0.97, 0.5], [0.80, 0.5], [0.74, 0.28], [0.24, 0.28], [0.24, 0.5], [0, 0.5]], 40),
  // Tete d'haltere, bords biseautes.
  tete: () => tour([[0, -0.5], [0.80, -0.5], [1, -0.36], [1, 0.36], [0.80, 0.5], [0, 0.5]], 6 * 5),
  kettle: () => tour([[0, -1], [0.55, -0.98], [0.62, -0.92], [0.9, -0.55], [1, -0.1], [0.93, 0.35], [0.72, 0.68], [0.45, 0.86], [0, 0.92]], 30),
  anse: () => tore(1, 0.17, 26, 10, 0.5)
};
const piece = (cle, m, c, geo) => ({ cle, geo: geo || GEO[cle], m, c });

/* ───────── Formes ───────── */
export const cyl = (a, b, r, c = C.acier) => { const v = sub(b, a), l = len(v) || 1e-4; return piece("cyl", m4(qVers(Y, mul(v, 1 / l)), mid(a, b), [r, l, r]), c); };
export const sph = (p, r, c = C.acier) => piece("sph", m4(I, p, [r, r, r]), c);
export const boite = (p, q, [w, h, d], c = C.mousse, r = 0.02) => { const k = [w, h, d, r].map((x) => Math.round(x * 200)); return piece("b" + k.join("_"), m4(q || I, p), c, () => pave(...k.map((x) => x / 200))); };
export const disque = (p, axe, r, e, c = C.fonte) => piece("disque", m4(qVers(Y, norm(axe)), p, [r, e, r]), c);
export const tube = (pts, r, c = C.acier) => pts.flatMap((p, i) => (i ? [cyl(pts[i - 1], p, r, c), sph(p, r, c)] : [sph(p, r, c)]));
/** Courbe en chainette simple : elastique detendu, corde a sauter. */
export const arc = (a, b, creux, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return add(lerp(a, b, t), mul(creux, 4 * t * (1 - t))); });

/* ───────── Charges libres ───────── */
export function barre(a, b, { rayon = 0.2, demi = 0.80, libre = false, ouverture = 0.53 } = {}) {
  const c = mid(a, b), u = norm(sub(a, b)), P = (x) => aller(c, u, x), out = [cyl(P(-demi), P(demi), 0.0135)];
  if (libre) return out;
  for (const s of [1, -1]) {
    out.push(cyl(P(s * (ouverture - 0.02)), P(s * demi), 0.022), cyl(P(s * (ouverture - 0.035)), P(s * (ouverture - 0.02)), 0.034));
    if (rayon) out.push(disque(P(s * (ouverture + 0.02)), u, rayon, 0.045), disque(P(s * (ouverture + 0.062)), u, rayon * 0.8, 0.035), cyl(P(s * (ouverture + 0.043)), P(s * (ouverture + 0.046)), rayon * 0.5, C.or));
  }
  return out;
}
export const barreMains = (J, o) => barre(J.prise.G.p, J.prise.D.p, o);
export function haltere(pr, k = 1) {
  const u = norm(pr.axe), P = (x) => aller(pr.p, u, x), out = [cyl(P(-0.075), P(0.075), 0.014)];
  for (const s of [1, -1]) out.push(piece("tete", m4(qVers(Y, u), P(s * 0.108 * k), [0.056 * k, 0.066 * k, 0.056 * k]), C.fonte), cyl(P(s * 0.142 * k), P(s * 0.1435 * k), 0.032 * k, C.or));
  return out;
}
export const halteres = (J) => [...haltere(J.prise.G), ...haltere(J.prise.D)];
/** Haltere tenu a la verticale par la tete du haut (goblet, extension nuque). */
export function haltereVertical(p, axe, k = 1.25) { return haltere({ p, axe }, k); }
export function kettlebell(J, axe = null) {
  const m = mid(J.prise.G.p, J.prise.D.p), b = norm(axe || mul(add(J.prise.G.h, J.prise.D.h), 0.5)), x = norm(sub(J.prise.G.p, J.prise.D.p));
  const r = 0.092, c = aller(m, b, 0.052 + r * 0.95), up = mul(b, -1), xx = ortho(x, up);
  return [piece("kettle", m4(qRepere(xx, up, cross(xx, up)), c, [r, r, r]), C.fonte), piece("anse", m4(qRepere(xx, up, cross(xx, up)), aller(c, up, r * 0.72), [0.058, 0.075, 0.075]), C.acier)];
}
/** Barre EZ : legers zigzags autour des mains. */
export function barreEZ(J) {
  const a = J.prise.G.p, b = J.prise.D.p, c = mid(a, b), u = norm(sub(a, b)), n = norm(add(J.prise.G.h, J.prise.D.h)), P = (x, y) => add(aller(c, u, x), mul(n, y)), d = len(sub(a, b)) / 2;
  const w = [[-0.52, 0], [-d - 0.09, 0], [-d, 0], [-d + 0.075, 0.028], [0, 0.0], [d - 0.075, 0.028], [d, 0], [d + 0.09, 0], [0.52, 0]].map((q) => P(...q));
  return [...tube(w, 0.0135), ...[1, -1].flatMap((s) => [disque(P(s * 0.40, 0), u, 0.125, 0.04), cyl(P(s * 0.37, 0), P(s * 0.374, 0), 0.03), cyl(P(s * 0.421, 0), P(s * 0.424, 0), 0.055, C.or)])];
}

/* ───────── Poulies et elastiques ───────── */
export const cable = (a, b) => cyl(a, b, 0.0042, C.cable);
export const elastique = (a, b, r = 0.0085) => cyl(a, b, r, C.elastique);
export function colonne(p, haut = 2.15, vers = [0, 0, 1]) {
  const v = norm([vers[0], 0, vers[2]]);
  return [boite([p[0] - v[0] * 0.07, haut / 2, p[2] - v[2] * 0.07], qVers(Z, v), [0.09, haut, 0.09], C.cadre, 0.015), boite([p[0] - v[0] * 0.07, 0.02, p[2] - v[2] * 0.07], qVers(Z, v), [0.42, 0.04, 0.42], C.cadre, 0.015)];
}
/** Poulie : roue au point p, dans le plan du cable. */
export function poulie(p, vers) {
  const v = norm(vers), n = Math.abs(v[1]) > 0.95 ? [1, 0, 0] : norm(cross(v, Y));
  return [disque(p, n, 0.042, 0.022, C.cadre), cyl(aller(p, n, -0.022), aller(p, n, 0.022), 0.011)];
}
export function tirantPoulie(prise, p, haut = 2.2, colVers = null) {
  const v = sub(prise, p);
  return [cable(prise, p), ...poulie(p, v), ...colonne(p, Math.max(haut, p[1] + 0.12), colVers || [v[0], 0, v[2]])];
}
/** Poignee en etrier dans une main, cable vers `loin`. */
export function etrier(pr, loin) {
  const u = norm(pr.axe), v = ortho(sub(loin, pr.p), u), a = aller(pr.p, u, 0.062), b = aller(pr.p, u, -0.062), s = aller(pr.p, v, 0.10);
  return { s, pieces: [cyl(a, b, 0.0155, C.mousse), cyl(a, s, 0.0045), cyl(b, s, 0.0045), sph(s, 0.011)] };
}
/** Corde de triceps : un brin par main. */
export function corde(J, loin) {
  const m = mid(J.prise.G.p, J.prise.D.p), n = aller(m, norm(sub(loin, m)), 0.17), out = [sph(n, 0.014)];
  for (const c of ["G", "D"]) { const q = J.prise[c], v = norm(sub(q.p, n)); out.push(cyl(n, aller(q.p, v, 0.055), 0.0135, C.corde), sph(aller(q.p, v, 0.062), 0.021, C.mousse)); }
  return { s: n, pieces: out };
}
/** Barre droite tenue a deux mains, reliee a un cable. */
export function barreCable(J, demi = 0.26) {
  const a = J.prise.G.p, b = J.prise.D.p, c = mid(a, b), u = norm(sub(a, b)), d = Math.max(demi, len(sub(a, b)) / 2 + 0.07);
  return { s: c, pieces: [cyl(aller(c, u, d), aller(c, u, -d), 0.0135)] };
}
/** Barre large de tirage, bouts inclines vers le bas. */
export function barreTirage(J) {
  const a = J.prise.G.p, b = J.prise.D.p, c = mid(a, b), u = norm(sub(a, b)), h = add(c, [0, 0.0, 0]), d = len(sub(a, b)) / 2;
  const P = (x, y) => add(aller(h, u, x), [0, y, 0]);
  const pts = d > 0.3 ? [P(-d - 0.11, -0.055), P(-d + 0.08, 0.0), P(d - 0.08, 0.0), P(d + 0.11, -0.055)] : [P(-d - 0.12, 0), P(d + 0.12, 0)];
  return { s: add(c, [0, 0.05, 0]), pieces: [...tube(pts, 0.0145), cyl(c, add(c, [0, 0.05, 0]), 0.012)] };
}
/** Triangle de tirage : deux poignees paralleles. */
export function triangle(J, loin) {
  const m = mid(J.prise.G.p, J.prise.D.p), s = aller(m, norm(sub(loin, m)), 0.13), out = [sph(s, 0.014)];
  for (const c of ["G", "D"]) { const q = J.prise[c], a = aller(q.p, q.axe, 0.065), b = aller(q.p, q.axe, -0.065); out.push(cyl(a, b, 0.0145, C.mousse), cyl(a, s, 0.007), cyl(b, s, 0.007)); }
  return { s, pieces: out };
}

/* ───────── Bancs, sieges, supports (places sous le corps resolu) ───────── */
const zDos = (S) => S.m.dosHaut - S.origineBuste[2];
/** Pave plaque au dos. bas / haut : hauteurs dans le repere du buste (0 = epaules). */
export function dossier(J, S, { bas = -0.42, haut = 0.16, large = 0.30, e = 0.055, recul = 0 } = {}) {
  return boite(J.versBuste([0, (bas + haut) / 2, zDos(S) - e / 2 - recul]), J.buste.q, [large, haut - bas, e], C.mousse, 0.022);
}
/** Pave plaque a la poitrine. */
export function appuiPoitrine(J, S, { bas = -0.36, haut = 0.02, large = 0.26, e = 0.055 } = {}) {
  return boite(J.versBuste([0, (bas + haut) / 2, S.m.torse - S.origineBuste[2] + e / 2 - 0.008]), J.buste.q, [large, haut - bas, e], C.mousse, 0.022);
}
export function siege(J, { large = 0.34, avant = 0.30, arriere = 0.14, bas = 0.112, pied = true, e = 0.06 } = {}) {
  const [x, y, z] = J.p.Pelvis, h = y - bas - e / 2, out = [boite([x, h, z + (avant - arriere) / 2], null, [large, e, avant + arriere], C.mousse, 0.022)];
  if (pied) out.push(boite([x, (h - e / 2) / 2, z + 0.04], null, [0.09, Math.max(0.04, h - e / 2), 0.09], C.cadre, 0.012), boite([x, 0.02, z + 0.04], null, [0.44, 0.04, 0.52], C.cadre, 0.012));
  return out;
}
/** Banc complet sous un corps couche ou incline. */
export function banc(J, S, { bas = -0.50, haut = 0.20, large = 0.28, assise = false, avant = 0.12 } = {}) {
  const d = dossier(J, S, { bas, haut, large, e: 0.065 }), out = [d];
  const A = J.versBuste([0, haut - 0.12, zDos(S) - 0.07]), B = J.versBuste([0, bas + 0.10, zDos(S) - 0.07]);
  for (const p of [A, B]) { out.push(boite([0, Math.max(0.03, p[1] / 2), p[2]], null, [0.075, Math.max(0.05, p[1]), 0.075], C.cadre, 0.012), boite([0, 0.02, p[2]], null, [0.42, 0.04, 0.075], C.cadre, 0.012)); }
  out.push(boite([0, 0.07, (A[2] + B[2]) / 2], null, [0.06, 0.05, Math.abs(A[2] - B[2])], C.cadre, 0.012));
  if (assise) out.push(boite(add(J.p.Pelvis, [0, -0.128, avant]), qAxe([1, 0, 0], -8), [large, 0.06, 0.34], C.mousse, 0.022));
  return out;
}
export const rouleau = (p, demi = 0.21, r = 0.048, axe = [1, 0, 0]) => [cyl(aller(p, axe, demi), aller(p, axe, -demi), r, C.mousse), cyl(aller(p, axe, demi + 0.015), aller(p, axe, -demi - 0.015), 0.013)];
export const caisse = (p, dims, c = C.cadre) => boite(p, null, dims, c, 0.02);
/** Poignee de machine : tige dans la main, bras jusqu'au pivot. */
export function levier(pr, pivot, { r = 0.018, coude = null } = {}) {
  const u = norm(pr.axe), b = aller(pr.p, u, -0.075), pts = coude ? [b, coude, pivot] : [b, pivot];
  return [cyl(aller(pr.p, u, 0.075), b, 0.0165, C.mousse), ...tube(pts, r, C.cadre), sph(pivot, 0.032, C.cadre)];
}
export const montant = (p, haut, c = C.cadre, w = 0.075) => [boite([p[0], haut / 2, p[2]], null, [w, haut, w], c, 0.012), boite([p[0], 0.02, p[2]], null, [0.3, 0.04, 0.3], c, 0.012)];
/** Rails verticaux d'une Smith machine, de part et d'autre de la barre. */
export function rails(z, demi = 0.68, haut = 2.05) {
  return [...[1, -1].flatMap((s) => [cyl([s * demi, 0.03, z], [s * demi, haut, z], 0.014), boite([s * demi, 0.02, z], null, [0.09, 0.04, 0.7], C.cadre, 0.012)]), cyl([-demi, haut, z], [demi, haut, z], 0.02, C.cadre)];
}
export const tapisSol = (z0, z1, large = 0.62) => boite([0, 0.006, (z0 + z1) / 2], null, [large, 0.014, z1 - z0], C.tapis, 0.006);
