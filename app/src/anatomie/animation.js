/**
 * Du mouvement decrit (poses cles) a l'image : pose a l'instant t, equilibre,
 * materiel, libelle de phase et cadrage de la camera.
 */
import { add, mul, dist, clamp, D } from "./vecteurs.js";
import { poser, DEBOUT } from "./squelette.js";
import { MOUVEMENTS } from "./mouvements.js";

const COTES = ["G", "D"], JAMBE = ["y", "a", "w", "genou"], BRAS = ["u", "h", "k", "s", "l", "pr", "monde"];

/** Pose complete, un jeu de cles par cote : l'interpolation ne melange jamais cible fixe et angles. */
export function completer(brut) {
  const src = {}, o = {};
  for (const k in brut) if (brut[k] !== undefined) src[k] = brut[k];
  for (const k of ["b", "o", "d", "r", "i", "t"]) o[k] = src[k] ?? DEBOUT[k];
  for (const k of ["plaque", "yp", "avantPied"]) if (src[k] !== undefined) o[k] = src[k];
  for (const c of COTES) {
    const v = (k) => src[k + c] ?? src[k];
    const angles = src["c" + c] !== undefined && src["p" + c] === undefined ? true : v("p") === undefined && v("c") !== undefined;
    if (angles) { o["c" + c] = v("c"); o["g" + c] = v("g") ?? 0; o["a" + c] = v("a") ?? 0; }
    else { o["p" + c] = v("p") ?? DEBOUT.p; for (const k of JAMBE) { const x = v(k) ?? DEBOUT[k]; if (x !== undefined) o[k + c] = x; } }
    const libre = src["e" + c] !== undefined && src["m" + c] === undefined ? true : v("m") === undefined;
    if (libre) { o["e" + c] = v("e") ?? DEBOUT.e; o["n" + c] = v("n") ?? DEBOUT.n; o["f" + c] = v("f") ?? DEBOUT.f; }
    else o["m" + c] = v("m");
    for (const k of BRAS) { const x = v(k) ?? DEBOUT[k]; if (x !== undefined) o[k + c] = x; }
    if (o["monde" + c] === undefined) o["monde" + c] = false;
  }
  return o;
}

/** Combinaison lineaire de poses completees. */
function combiner(poses, poids) {
  const o = {}, a = poses[0];
  for (const k in a) {
    const x = a[k];
    if (typeof x === "number") { let v = 0; poses.forEach((p, i) => { v += (p[k] ?? x) * poids[i]; }); o[k] = v; }
    else if (Array.isArray(x)) o[k] = x.map((_, j) => { let v = 0; poses.forEach((p, i) => { v += (p[k] ?? x)[j] * poids[i]; }); return v; });
    else o[k] = x;
  }
  return o;
}

const N = 40;

/** Prepare un mouvement pour un corps : duree, poses completes, equilibre, points de cadrage. */
export function preparer(S, id) {
  const M = MOUVEMENTS[id];
  if (!M) return null;
  const A = { id, M, S };
  if (M.dyn) A.duree = M.periode;
  else {
    A.cles = M.cles.map((c) => ({ ...c, p: completer(c.p) }));
    A.duree = A.cles.reduce((s, c) => s + c.d + c.h, 0);
    let t = 0; // la cle 0 est atteinte a t = 0
    A.cles.forEach((c, i) => { if (i) t += c.d; c.t0 = t; t += c.h; c.t1 = t; });
  }
  A.dec = null;
  if (M.eq || M.tendu !== undefined || M.droit !== undefined) {
    const dec = [];
    let z = 0, y = 0;
    for (let i = 0; i < N; i++) { [y, z] = equilibrer(A, poseBrute(A, (i / N) * A.duree), y, z); dec.push([y, z]); }
    A.dec = dec;
  }
  else {
    // Mains posees au sol ou au mur : un corps aux bras plus courts s'en rapproche d'autant.
    const mondes = M.dyn ? [completer(M.dyn(0))] : A.cles.map((c) => c.p), essais = mondes.some((p) => p.mondeG || p.mondeD) ? Array.from({ length: 24 }, (_, i) => poseBrute(A, (i / 24) * A.duree)) : [];
    if (essais.some((p) => (p.mondeG || p.mondeD) && recul(S, p, [0, 0]).e > 0.003)) A.dec = Array.from({ length: N }, (_, i) => { const p = poseBrute(A, (i / N) * A.duree); let v = [0, 0]; for (let k = 0; k < 5; k++) { const x = recul(S, p, v); if (x.e < 5e-4) break; v = x.v; } return v; });
  }
  cadrer(A);
  return A;
}

function recul(S, p, v) {
  const J = poser(S, { ...p, b: [p.b[0], p.b[1] + v[0], p.b[2] + v[1]] });
  let e = 0, w = v;
  for (const [c, o] of [["G", "L"], ["D", "R"]]) {
    const m = J.prise[c]; if (!p["monde" + c] || !m.cible) continue;
    const x = dist(m.p, m.cible); if (x <= e) continue;
    const a = J.p["UpperArm_" + o], l = dist(m.cible, a) || 1;
    e = x; w = [clamp(v[0] + (x * (m.cible[1] - a[1])) / l, -0.09, 0.09), clamp(v[1] + (x * (m.cible[2] - a[2])) / l, -0.09, 0.09)];
  }
  return { e, v: w };
}

function equilibrer(A, p, y, z) {
  const { M, S } = A, essai = (dy, dz) => poser(S, { ...p, b: [p.b[0], p.b[1] + dy, p.b[2] + dz] });
  if (M.eq) { for (let k = 0; k < 6; k++) { const e = M.eq(essai(y, z)); z -= e; if (Math.abs(e) < 2e-4) break; } return [y, z]; }
  if (M.droit !== undefined) {
    // Jambes gardees presque tendues (angle du genou impose) : la hauteur du bassin suit la cheville.
    const { cuisse: a, tibia: b } = S.L, l2 = a * a + b * b + 2 * a * b * Math.cos(M.droit * D);
    for (let k = 0; k < 6; k++) {
      const J = essai(y, z), c = J.pied.G.cheville, h = J.p.Thigh_L, e = c[1] + Math.sqrt(Math.max(0, l2 - (h[0] - c[0]) ** 2 - (h[2] - c[2]) ** 2)) - h[1] - (J.manque.piedG || 0);
      y += e; if (Math.abs(e) < 2e-4) break;
    }
    return [y, z];
  }
  // Bras tendus : epaules a l'aplomb de la charge, a longueur de bras exacte.
  const portee = (S.L.bras + S.L.avbras) * 0.998;
  for (let k = 0; k < 14; k++) {
    const J = essai(y, z), g = J.prise.G.cible, a = J.p.UpperArm_L, pen = clamp(p.o[0] / 42, 0, 1);
    const ez = a[2] - (g[2] + M.tendu * pen - 0.095 * (1 - pen)), w = J.prise.G.poignet || J.p.Hand_L;
    const horiz = Math.hypot(a[0] - w[0], a[2] - w[2]), ey = a[1] - w[1] - Math.sqrt(Math.max(0.01, portee * portee - horiz * horiz));
    z -= ez; y -= ey * 0.8;
    // Jambes jamais plus longues que nature.
    const c = J.pied.G.cheville, h = J.p.Thigh_L, l = (S.L.cuisse + S.L.tibia) * 0.999, d2 = Math.hypot(h[0] - c[0], p.b[2] + z - c[2]), ymax = c[1] + Math.sqrt(Math.max(0, l * l - d2 * d2));
    if (h[1] - ey * 0.8 > ymax) y += ymax - (h[1] - ey * 0.8);
    if (Math.abs(ez) + Math.abs(ey) < 4e-4) break;
  }
  return [y, z];
}

function poseBrute(A, t) {
  const { M } = A; t = ((t % A.duree) + A.duree) % A.duree;
  if (M.dyn) return completer(M.dyn(t / A.duree));
  const K = A.cles, n = K.length;
  let i = 0; while (i < n - 1 && t >= K[i + 1].t0) i++;
  if (t <= K[i].t1) return K[i].p;
  const j = (i + 1) % n, d = K[j].d, u = clamp((t - K[i].t1) / d, 0, 1);
  // Hermite cubique : vitesse nulle aux arrets, continue aux points de passage.
  const u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = 1 - a, m0 = u3 - 2 * u2 + u, m1 = u3 - u2;
  const P = [K[i].p, K[j].p], W = [a, b];
  if (n > 2 && !K[i].h) { const q = K[(i + n - 1) % n], k = (m0 * d) / (K[i].d + d); W[1] += k; P.push(q.p); W.push(-k); }
  if (n > 2 && !K[j].h) { const q = K[(j + 1) % n], k = (m1 * d) / (d + q.d); P.push(q.p); W.push(k); W[0] -= k; }
  const o = combiner(P, W);
  // L'elan de la courbe ne doit jamais enfoncer un pied sous le sol.
  for (const c of COTES) if (o["p" + c]) o["p" + c][1] = Math.max(o["p" + c][1], Math.min(K[i].p["p" + c]?.[1] ?? 0, K[j].p["p" + c]?.[1] ?? 0));
  return o;
}

/** Etat du corps a l'instant t (secondes). */
export function etat(A, t) {
  const p = { ...poseBrute(A, t) }, x = (((t / A.duree) % 1) + 1) % 1;
  if (A.dec) { const i = Math.floor(x * N) % N, f = x * N - Math.floor(x * N), a = A.dec[i], b = A.dec[(i + 1) % N]; p.b = [p.b[0], p.b[1] + a[0] + (b[0] - a[0]) * f, p.b[2] + a[1] + (b[1] - a[1]) * f]; }
  return poser(A.S, p);
}
export const objets = (A, J, t = 0) => A.M.mat(J, A.S, t / A.duree).filter(Boolean);

/** Libelle de la phase en cours. */
export function phase(A, t) {
  if (A.M.dyn) return A.M.label;
  t = ((t % A.duree) + A.duree) % A.duree;
  const K = A.cles; let i = 0; while (i < K.length - 1 && t >= K[i + 1].t0) i++;
  return t <= K[i].t1 && K[i].h ? K[i].l : K[(i + 1) % K.length].l;
}
/** Instants a montrer a l'arret : depart, milieu, position de travail. */
export function instants(A) {
  if (A.M.dyn) return [0, 0.25, 0.5].map((x) => x * A.duree);
  const K = A.cles;
  if (K.length === 2) return [K[0].t0 + 0.001, (K[0].t1 + K[1].t0) / 2, K[1].t0 + 0.001];
  if (K.length === 4 || K.length === 8) return [0, 1, 2].map((i) => K[i].t0 + 0.001);
  return [0, 1, 2].map((i) => K[Math.round((i * (K.length - 1)) / 2.6) % K.length].t0 + 0.001);
}
/** Pose qui raconte le mouvement a l'arret (animations reduites). */
export const instantCle = (A) => (A.M.dyn ? 0.2 * A.duree : instants(A)[2]);

/* ───────────── Cadrage ───────────── */
function cadrer(A) {
  const pts = [];
  const lo = [9, 9, 9], hi = [-9, -9, -9], corps = [];
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * A.duree, J = etat(A, t);
    for (const n in J.p) { const r = n === "Head" ? 0.20 : /Hand|Finger|Foot/.test(n) ? 0.13 : 0.12; corps.push([...J.p[n], r]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], J.p[n][k] - r); hi[k] = Math.max(hi[k], J.p[n][k] + r); } }
    if (i % 3 === 0) for (const o of objets(A, J, t)) { const m = o.m; const rond = o.cle === "cyl" || o.cle === "disque" || o.cle === "sph"; for (const k of [0, 4, 8]) for (const s of rond && k !== 4 ? [-1, 1] : [-0.5, 0.5]) pts.push([m[12] + m[k] * s, m[13] + m[k + 1] * s, m[14] + m[k + 2] * s, 0.03]); }
  }
  // Le materiel compte, sans que les montants et les colonnes ne rapetissent le corps.
  const marge = [0.30, 0.24, 0.20];
  A.pts = corps.concat(pts.map((p) => [0, 1, 2].map((k) => clamp(p[k], lo[k] - marge[k], hi[k] + marge[k])).concat(p[3])));
  A.pts.forEach((p) => { if (p[1] < 0) p[1] = 0; });
  A.lacet = A.M.vue[0]; A.tangage = A.M.vue[1];
}
/** Distance et cible pour que tout le mouvement tienne dans le cadre, a cet angle. */
export function camera(A, lacet, tangage, ratio, champ = 26) {
  const a = lacet * D, b = tangage * D, dr = [Math.cos(a), 0, -Math.sin(a)], av = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
  const ha = [av[1] * dr[2] - av[2] * dr[1], av[2] * dr[0] - av[0] * dr[2], av[0] * dr[1] - av[1] * dr[0]];
  const th = Math.tan((champ * D) / 2) * 0.96, tw = th * ratio, S = (p, v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
  // Pour chaque bord : droite x ± t·(d − z) ; le centre et la distance se deduisent des extremes.
  const ext = (v, t) => { let mx = -1e9, mn = 1e9; for (const p of A.pts) { const x = S(p, v), z = S(p, av); mx = Math.max(mx, x + p[3] + t * z); mn = Math.min(mn, x - p[3] - t * z); } return { d: (mx - mn) / (2 * t), c: (mx + mn) / 2 }; };
  const X = ext(dr, tw), Yy = ext(ha, th), d = Math.max(X.d, Yy.d);
  return { lacet, tangage, champ, distance: d, cible: add(mul(dr, X.c), mul(ha, Yy.c)), rayon: 1.6 };
}
/** Ecart maximal entre une main et le point qu'elle tient (metres). */
export const ecartMain = (J) => Math.max(...COTES.map((c) => (J.prise[c].cible ? dist(J.prise[c].p, J.prise[c].cible) : 0)));
