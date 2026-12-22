/**
 * Convertit les corps d'« ecorche-body » (MakeHuman CC0, carte des muscles
 * Z-Anatomy / BodyParts3D CC BY-SA 4.0) en fichiers compacts pour l'application.
 *
 *   node scripts-migration/outils/anatomie-convertir.mjs <dossier models> [dossier sortie]
 *
 * Entrees : male_anatomy_mobile.glb, female_anatomy_mobile.glb (meme topologie).
 * Sorties : app/public/anatomie/{maillage,homme,femme}.bin
 *   - maillage.bin : triangles et champs musculaires lisses, communs aux deux corps ;
 *   - homme.bin / femme.bin : positions, os, poids, relief, squelette au repos.
 *
 * Les zones musculaires sont dessinees dans anatomie-groupes.mjs : chaque
 * sommet porte, pour chaque groupe, une couverture de 0 a 1. Reunir deux
 * groupes voisins revient a ADDITIONNER leurs champs ; le bord est le seuil 0,5.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { GROUPES, dessiner, vetements } from "./anatomie-groupes.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));

export function lireGlb(chemin) {
  const b = readFileSync(chemin);
  const n = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + n).toString("utf8"));
  const base = 20 + n + 8;
  const T = { 5126: Float32Array, 5121: Uint8Array, 5125: Uint32Array, 5123: Uint16Array };
  const C = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 };
  const acc = (i) => {
    const a = j.accessors[i];
    const v = j.bufferViews[a.bufferView];
    const s = base + (v.byteOffset || 0) + (a.byteOffset || 0);
    const t = T[a.componentType];
    const c = a.count * C[a.type];
    return new t(new Uint8Array(b.subarray(s, s + c * t.BYTES_PER_ELEMENT)).slice().buffer);
  };
  const prim = j.meshes[0].primitives[0];
  const A = prim.attributes;
  const ibm = acc(j.skins[0].inverseBindMatrices);
  const os = j.skins[0].joints.map((k, i) => {
    const m = ibm.subarray(16 * i, 16 * i + 16);
    const p = [0, 1, 2].map((d) => -(m[4 * d] * m[12] + m[4 * d + 1] * m[13] + m[4 * d + 2] * m[14]));
    return { nom: j.nodes[k].name, p };
  });
  return { P: acc(A.POSITION), I: acc(prim.indices), M: acc(A._MUSCLE), J: acc(A.JOINTS_0), W: acc(A.WEIGHTS_0), C: acc(A.COLOR_0), os };
}

/* ───────────── Topologie ───────────── */
export function voisinage(I, n) {
  const s = Array.from({ length: n }, () => new Set());
  for (let k = 0; k < I.length; k += 3) {
    const [a, b, c] = [I[k], I[k + 1], I[k + 2]];
    s[a].add(b).add(c); s[b].add(a).add(c); s[c].add(a).add(b);
  }
  return s.map((x) => Int32Array.from(x));
}

/** Sommet symetrique (x → −x) le plus proche. */
export function miroir(P, n) {
  const pas = 0.006;
  const cle = (x, y, z) => Math.round(x / pas) + "," + Math.round(y / pas) + "," + Math.round(z / pas);
  const g = new Map();
  for (let i = 0; i < n; i++) {
    const k = cle(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
    (g.get(k) || g.set(k, []).get(k)).push(i);
  }
  const m = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const x = -P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    let best = i, bd = 1e9;
    for (let r = 1; r < 5 && bd > 1e8; r++)
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++)
        for (const j of g.get(cle(x + a * pas, y + b * pas, z + c * pas)) || []) {
          const d = (P[3 * j] - x) ** 2 + (P[3 * j + 1] - y) ** 2 + (P[3 * j + 2] - z) ** 2;
          if (d < bd) { bd = d; best = j; }
        }
    m[i] = best;
  }
  return m;
}

export function normales(P, I, n) {
  const N = new Float32Array(3 * n);
  for (let k = 0; k < I.length; k += 3) {
    const a = 3 * I[k], b = 3 * I[k + 1], c = 3 * I[k + 2];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const q of [a, b, c]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; }
  }
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(N[3 * i], N[3 * i + 1], N[3 * i + 2]) || 1;
    N[3 * i] /= l; N[3 * i + 1] /= l; N[3 * i + 2] /= l;
  }
  return N;
}

/* ───────────── Surface ───────────── */
/**
 * Le modele d'origine porte des sillons graves le long de la carte brute :
 * dentes, et differents a gauche et a droite. On rend la surface symetrique,
 * puis on efface ces sillons (filtre de Taubin : lisse sans degonfler).
 * Tete, mains et pieds gardent leur detail.
 */
export function nettoyerSurface(corps, V, mir, commun, tours = 26) {
  const { P, J, W, os } = corps, n = P.length / 3;
  let Q = Float32Array.from(P);
  for (let i = 0; i < commun; i++) { const m = mir[i]; Q[3 * i] = 0.5 * (P[3 * i] - P[3 * m]); Q[3 * i + 1] = 0.5 * (P[3 * i + 1] + P[3 * m + 1]); Q[3 * i + 2] = 0.5 * (P[3 * i + 2] + P[3 * m + 2]); }
  // Force du lissage, elle-meme adoucie aux frontieres.
  let f = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let garde = 0;
    for (let k = 0; k < 4; k++) if (/Head|Hand|Fingers|Thumb|Foot/.test(os[J[4 * i + k]].nom)) garde += W[4 * i + k];
    f[i] = i < commun ? Math.max(0, 1 - 1.6 * garde) : 0;
  }
  for (let t = 0; t < 14; t++) f = f.map((x, i) => { let s = 0; for (const j of V[i]) s += f[j]; return 0.5 * x + (0.5 * s) / V[i].length; });
  const pas = (Q, l) => { const R = Float32Array.from(Q); for (let i = 0; i < n; i++) { const vs = V[i], k = (l * f[i]) / vs.length; if (!k) continue; for (let d = 0; d < 3; d++) { let s = 0; for (const j of vs) s += Q[3 * j + d]; R[3 * i + d] += k * (s - vs.length * Q[3 * i + d]); } } return R; };
  for (let t = 0; t < tours; t++) { Q = pas(Q, 0.62); Q = pas(Q, -0.64); }
  for (let t = 0; t < 3; t++) Q = pas(Q, 0.5);
  // Restes tenaces du modele d'origine : crete du sacrum, mamelons.
  const taille = Math.max(...[...Array(n).keys()].map((i) => P[3 * i + 1]));
  for (const [x, y, z, r, k] of [[0, 0.615, -0.055, 0.085, 60], [0.092, 0.7255, 0.085, 0.046, 90], [-0.092, 0.7255, 0.085, 0.046, 90], [0.088, 0.7255, 0.170, 0.036, 40], [-0.088, 0.7255, 0.170, 0.036, 40]]) {
    const g = f;
    f = Float32Array.from({ length: n }, (_, i) => { const d = Math.hypot(Q[3 * i] - x, Q[3 * i + 1] - y * taille, (Q[3 * i + 2] - z) * 0.6); return i < commun && Math.abs(Q[3 * i]) < 0.2 ? Math.max(0, Math.min(1, 2 - (2 * d) / r)) : 0; });
    for (let t = 0; t < k; t++) Q = pas(Q, 0.5);
    f = g;
  }
  corps.P = Q;
  return f;
}

/* ───────────── Masques ───────────── */
/** Poids de diffusion : plus une arete est courte, plus elle conduit. */
function conductances(P, V) {
  return V.map((vs, i) => {
    const w = Float32Array.from(vs, (j) => 1 / Math.max(1e-4, Math.hypot(P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1], P[3 * i + 2] - P[3 * j + 2])));
    let s = 0; for (const x of w) s += x;
    return w.map((x) => x / s);
  });
}
function diffuser(F, V, K, tours, nb) {
  const n = V.length;
  let a = F, b = new Float32Array(F.length);
  for (let t = 0; t < tours; t++) {
    for (let i = 0; i < n; i++) {
      const vs = V[i], ks = K[i];
      for (let g = 0; g < nb; g++) {
        let s = 0;
        for (let k = 0; k < vs.length; k++) s += ks[k] * a[vs[k] * nb + g];
        b[i * nb + g] = 0.5 * a[i * nb + g] + 0.5 * s;
      }
    }
    [a, b] = [b, a];
  }
  return a;
}
/** Part du bras dans la peau de chaque sommet, diffusee : separe bras et tronc a l'aisselle. */
function partBras({ J, W, os }, n, V, P) {
  const F = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (/Arm|Hand|Fingers|Thumb/.test(os[J[4 * i + k]].nom)) F[i] += W[4 * i + k];
  return diffuser(F, V, conductances(P, V), 6, 1);
}
/** Repousse la surface le long de sa normale : volumes et sillons des muscles. */
function sculpter(c, h, n, force, gain) {
  const N = normales(c.P, c.I, c.P.length / 3);
  for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) c.P[3 * i + d] += N[3 * i + d] * h[i] * gain * force[i];
}

/* ───────────── Os de torsion et poids ───────────── */
/**
 * Un os unique par segment oblige toute la torsion a se faire au poignet ou
 * a l'epaule (effet « papier de bonbon »). On dedouble : bras et cuisse
 * (moitie haute sans torsion), avant-bras (moitie basse qui suit la main).
 */
export const OS = ["Pelvis", "Spine_Lower", "Spine_Upper", "Neck", "Head"].concat(
  ...["L", "R"].map((c) => ["Clavicle", "UpperArm", "ForeArm", "Hand", "Fingers_Proximal", "Fingers_Distal", "Thumb", "Thigh", "Shin", "Foot", "BrasHaut", "AvantBrasBas", "CuisseHaut"].map((o) => o + "_" + c))
);
function poids(corps, V) {
  const { P, J, W, os } = corps, n = P.length / 3, nb = OS.length;
  const idx = Object.fromEntries(OS.map((o, i) => [o, i]));
  const pos = Object.fromEntries(os.map((o) => [o.nom, o.p]));
  let F = new Float32Array(n * nb);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const w = W[4 * i + k]; if (w > 0) F[i * nb + idx[os[J[4 * i + k]].nom]] += w; }
  F = diffuser(F, V, conductances(P, V), 6, nb);
  const part = (i, a, b) => {
    const d = [0, 1, 2].map((k) => b[k] - a[k]);
    const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    return Math.max(0, Math.min(1, ((P[3 * i] - a[0]) * d[0] + (P[3 * i + 1] - a[1]) * d[1] + (P[3 * i + 2] - a[2]) * d[2]) / l));
  };
  // Aisselle : sous l'articulation, la peau des flancs et du grand dorsal reste au tronc.
  // Sinon, bras leves, elle suit le bras et se tend en voile du flanc jusqu'au coude.
  const doux = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let G = Float32Array.from({ length: n }, () => 1);
  for (const [c, s] of [["L", 1], ["R", -1]]) {
    const A = pos["UpperArm_" + c];
    for (let i = 0; i < n; i++) {
      const x = s * (P[3 * i] - A[0]), y = P[3 * i + 1] - A[1]; if (s * P[3 * i] <= 0) continue;
      const d = x - 0.006 - 0.10 * Math.max(0, -y - 0.07), bas = doux(0.005, -0.065, y); // le pli de l'aisselle, vertical au repos
      G[i] = 1 - bas * (1 - doux(-0.034, 0.024, d));
    }
  }
  G = diffuser(G, V, conductances(P, V), 4, 1);
  for (let i = 0; i < n; i++) for (const c of ["L", "R"]) {
    const f = i * nb, u = idx["UpperArm_" + c], w = F[f + u] * (1 - G[i]); if (w <= 0) continue;
    F[f + u] -= w; F[f + idx.Spine_Upper] += w;
  }
  // Dessus de l'epaule : l'attache du deltoide tient a la clavicule et a l'omoplate.
  // Sinon, bras leves, elle bascule avec l'humerus et fait une boule devant l'aisselle.
  const H = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) for (const [c, s] of [["L", 1], ["R", -1]]) {
    const A = pos["UpperArm_" + c], x = s * (P[3 * i] - A[0]), y = P[3 * i + 1] - A[1]; if (s * P[3 * i] <= 0) continue;
    const haut = doux(-0.075, -0.005, y);
    H[2 * i] = haut * (1 - doux(-0.050, 0.045, x)); H[2 * i + 1] = haut * doux(-0.15, -0.07, x);
  }
  const Hd = diffuser(H, V, conductances(P, V), 3, 2);
  for (let i = 0; i < n; i++) {
    const c = P[3 * i] > 0 ? "L" : "R", f = i * nb, u = f + idx["UpperArm_" + c], k = f + idx["Clavicle_" + c], t = f + idx.Spine_Upper;
    const w1 = Math.max(0, F[u] - (1 - Hd[2 * i])) , w2 = F[t] * Hd[2 * i + 1] * 0.8;
    F[u] -= w1; F[t] -= w2; F[k] += w1 + w2;
  }
  const Jo = new Uint8Array(4 * n), Wo = new Uint8Array(4 * n);
  for (let i = 0; i < n; i++) {
    const f = F.subarray(i * nb, i * nb + nb);
    for (const c of ["L", "R"]) {
      const dedouble = (src, dst, a, b, inverse) => {
        const w = f[idx[src + "_" + c]]; if (w <= 0) return;
        let t = part(i, pos[a + "_" + c], pos[b + "_" + c]);
        if (!inverse) t = 1 - t;
        f[idx[src + "_" + c]] = w * (1 - t); f[idx[dst + "_" + c]] = w * t;
      };
      dedouble("UpperArm", "BrasHaut", "UpperArm", "ForeArm", false);
      dedouble("ForeArm", "AvantBrasBas", "ForeArm", "Hand", true);
      dedouble("Thigh", "CuisseHaut", "Thigh", "Shin", false);
    }
    const o = [...f.keys()].sort((a, b) => f[b] - f[a]).slice(0, 4);
    const s = o.reduce((a, k) => a + f[k], 0);
    let reste = 255;
    o.forEach((k, r) => { const q = r === 3 ? 0 : Math.round((f[k] / s) * 255); Jo[4 * i + r] = k; Wo[4 * i + r] = q; reste -= q; });
    if (reste >= 0) Wo[4 * i + 3] = reste; else Wo[4 * i] += reste;
    for (let r = 0; r < 4; r++) if (!Wo[4 * i + r]) Jo[4 * i + r] = Jo[4 * i];
  }
  return { Jo, Wo };
}

/* ───────────── Mains ───────────── */
/**
 * Le modele n'a que deux os pour quatre doigts, places au milieu des
 * phalanges : le petit doigt, plus court et ecarte, se repliait de travers.
 * On resserre l'eventail, on aligne le petit doigt, on ramene les pivots aux
 * vraies jointures, puis on recalcule les poids des doigts en consequence.
 */
function refaireMains(c) {
  const n = c.P.length / 3, pos = Object.fromEntries(c.os.map((o) => [o.nom, o.p])), noms = c.os.map((o) => o.nom);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], moins = (a, b) => a.map((x, i) => x - b[i]), unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const doux = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (const s of ["L", "R"]) {
    const O = pos["Hand_" + s], hd = unit(moins(pos["Fingers_Proximal_" + s], O)), k = dot(moins(pos["Fingers_Proximal_" + s], O), hd) / 0.1135;
    const t0 = moins(pos["Thumb_" + s], O), t = unit(moins(t0, hd.map((x) => x * dot(t0, hd))));
    const iP = noms.indexOf("Fingers_Proximal_" + s), iD = noms.indexOf("Fingers_Distal_" + s), iH = noms.indexOf("Hand_" + s), iT = noms.indexOf("Thumb_" + s);
    for (let i = 0; i < n; i++) {
      let main = 0, pouce = 0;
      for (let q = 0; q < 4; q++) { const j = c.J[4 * i + q], w = c.W[4 * i + q]; if (j === iP || j === iD || j === iH || j === iT) main += w; if (j === iT) pouce += w; }
      if (main < 0.5) continue;
      const p = moins([c.P[3 * i], c.P[3 * i + 1], c.P[3 * i + 2]], O);
      let a = dot(p, hd) / k, l = dot(p, t) / k;
      if (pouce > 0.35 || (l > 0.047 && a < 0.125)) continue;
      const petit = doux(-0.041, -0.049, l + 0.10 * Math.max(0, a - 0.13)) * doux(0.03, 0.10, a);
      const a2 = a + 0.013 * petit, l2 = l * (1 - 0.20 * doux(0.095, 0.18, a2)) + 0.003 * petit;
      for (let d = 0; d < 3; d++) c.P[3 * i + d] += k * ((a2 - a) * hd[d] + (l2 - l) * t[d]);
      const wd = doux(0.129, 0.149, a2), wp = doux(0.086, 0.110, a2) * (1 - wd);
      if (wd + wp > 0) { c.J.set([iH, iP, iD, iH], 4 * i); c.W.set([1 - wd - wp, wp, wd, 0], 4 * i); }
      else { c.J.set([iH, iH, iH, iH], 4 * i); if (main > 0.98) c.W.set([1, 0, 0, 0], 4 * i); }
    }
    const milieu = moins(pos["Fingers_Distal_" + s], pos["Fingers_Proximal_" + s]), lm = Math.hypot(...milieu);
    pos["Fingers_Proximal_" + s].forEach((x, d, v) => { v[d] = O[d] + hd[d] * 0.099 * k; });
    pos["Fingers_Distal_" + s].forEach((x, d, v) => { v[d] = pos["Fingers_Proximal_" + s][d] + (milieu[d] / lm) * 0.041 * k; });
  }
}

/* ───────────── Relief : occlusion de proximite et courbure ───────────── */
function relief(P, N, V, I, n) {
  // Courbure moyenne a deux echelles : creux sombres, bosses claires.
  const H = new Float32Array(n);
  let Q = Float32Array.from(P);
  for (const [tours, gain] of [[4, 90], [12, 30]]) {
    let R = Float32Array.from(P);
    for (let t = 0; t < tours; t++) {
      const S = new Float32Array(R.length);
      for (let i = 0; i < n; i++) { const vs = V[i]; for (let d = 0; d < 3; d++) { let s = 0; for (const j of vs) s += R[3 * j + d]; S[3 * i + d] = 0.5 * R[3 * i + d] + (0.5 * s) / vs.length; } }
      R = S;
    }
    for (let i = 0; i < n; i++) H[i] += gain * ((P[3 * i] - R[3 * i]) * N[3 * i] + (P[3 * i + 1] - R[3 * i + 1]) * N[3 * i + 1] + (P[3 * i + 2] - R[3 * i + 2]) * N[3 * i + 2]);
    Q = R;
  }
  return Uint8Array.from(H, (h) => Math.max(0, Math.min(255, Math.round(128 + 127 * Math.tanh(h * 1.6)))));
}

/* ───────────── Mesures ───────────── */
/** Reperes que le squelette seul ne donne pas : paume, semelle, epaisseur du corps. Cote gauche. */
function mesurer({ P, J, W, os }, n) {
  const pos = Object.fromEntries(os.map((o) => [o.nom, o.p]));
  const part = (nom, i) => { let s = 0; for (let k = 0; k < 4; k++) if (os[J[4 * i + k]].nom === nom) s += W[4 * i + k]; return s; };
  const pt = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  const sel = (f) => { const o = []; for (let i = 0; i < n; i++) if (f(i)) o.push(pt(i)); return o; };
  // Normale de la paume : direction de moindre etendue des sommets de la main.
  const M = sel((i) => part("Hand_L", i) > 0.8), c = [0, 1, 2].map((d) => M.reduce((a, p) => a + p[d], 0) / M.length);
  const S = [0, 1, 2].map((a) => [0, 1, 2].map((b) => M.reduce((s, p) => s + (p[a] - c[a]) * (p[b] - c[b]), 0) / M.length));
  const tr = S[0][0] + S[1][1] + S[2][2];
  let v = [0.3, 0.8, -0.5];
  for (let k = 0; k < 200; k++) { v = [0, 1, 2].map((a) => tr * v[a] - (S[a][0] * v[0] + S[a][1] * v[1] + S[a][2] * v[2])); const l = Math.hypot(...v); v = v.map((x) => x / l); }
  const pied = sel((i) => (part("Foot_L", i) > 0.5) && P[3 * i + 1] < 0.03);
  const talon = pied.reduce((a, p) => (p[2] < a[2] ? p : a)), pointe = pied.reduce((a, p) => (p[2] > a[2] ? p : a));
  const tronc = (y, e = 0.012) => sel((i) => Math.abs(P[3 * i + 1] - y) < e && Math.abs(P[3 * i]) < 0.09);
  const dos = (y) => Math.min(...tronc(y).map((p) => p[2])), ventre = (y) => Math.max(...tronc(y).map((p) => p[2]));
  const yT = pos.UpperArm_L[1] - 0.10;
  const r = (a) => a.map((x) => +x.toFixed(4));
  return { paume: r(v), centreMain: r(c), talon: r(talon), pointe: r(pointe), dosHaut: +dos(yT).toFixed(4), torse: +ventre(yT).toFixed(4), fesse: +dos(pos.Pelvis[1]).toFixed(4), ventre: +ventre(pos.Spine_Lower[1]).toFixed(4), nuque: +dos(pos.Neck[1]).toFixed(4), sommet: +sel(() => true).reduce((a, p) => Math.max(a, p[1]), 0).toFixed(4) };
}

/* ───────────── Ecriture ───────────── */
/** Conteneur : u32 longueur d'en-tete, JSON, puis blocs ; le tout en gzip. */
function ecrire(fichier, entete, blocs) {
  let o = 0;
  entete.blocs = {};
  for (const [nom, u8] of Object.entries(blocs)) { entete.blocs[nom] = [o, u8.length]; o += u8.length; }
  const h = Buffer.from(JSON.stringify(entete));
  const l = Buffer.alloc(4); l.writeUInt32LE(h.length);
  const brut = Buffer.concat([l, h, ...Object.values(blocs).map((b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength))]);
  const gz = gzipSync(brut, { level: 9 });
  writeFileSync(fichier, gz);
  console.log(fichier.split("/").pop(), "brut", brut.length, "gzip", gz.length);
}
/** Entiers 16 bits en deltas (zigzag), octets bas puis octets hauts. */
function deltas16(vals, pas) {
  const n = vals.length, out = new Uint8Array(2 * n);
  for (let i = 0; i < n; i++) {
    let d = (vals[i] - (i >= pas ? vals[i - pas] : 0)) << 16 >> 16;
    d = ((d << 1) ^ (d >> 15)) & 0xffff;
    out[i] = d & 255; out[n + i] = d >> 8;
  }
  return out;
}
/** Triangles : delta au triangle precedent, par colonne, 24 bits en trois plans. */
function deltasIndex(I) {
  const n = I.length, out = new Uint8Array(3 * n);
  for (let i = 0; i < n; i++) {
    let d = I[i] - (i >= 6 ? I[i - 6] : 0);
    d = d < 0 ? -2 * d - 1 : 2 * d;
    out[i] = d & 255; out[n + i] = (d >> 8) & 255; out[2 * n + i] = d >> 16;
  }
  return out;
}
const plans = (A, k) => { const n = A.length / k, o = new Uint8Array(A.length); for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) o[c * n + i] = A[i * k + c]; return o; };
const deltaPlans = (A, k) => { const o = plans(A, k), n = A.length / k; for (let c = 0; c < k; c++) for (let i = n - 1; i > 0; i--) o[c * n + i] = (o[c * n + i] - o[c * n + i - 1]) & 255; return o; };

export function preparer(dossier) {
  const H = lireGlb(join(dossier, "male_anatomy_mobile.glb"));
  const Fe = lireGlb(join(dossier, "female_anatomy_mobile.glb"));
  const n = H.P.length / 3;
  // Le corps feminin ajoute un chignon a la fin : le tronc commun est identique.
  for (let i = 0; i < H.I.length; i++) if (H.I[i] !== Fe.I[i]) throw new Error("Topologies differentes au triangle " + i);
  const V = voisinage(H.I, n), mir = miroir(H.P, n);
  const force = nettoyerSurface(H, V, mir, n);
  nettoyerSurface(Fe, voisinage(Fe.I, Fe.P.length / 3), mir, n);
  return { H, Fe, n, V, mir, force };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dossier = process.argv[2];
  const sortie = process.argv[3] || join(ICI, "../../app/public/anatomie");
  mkdirSync(sortie, { recursive: true });
  const { H, Fe, n, V, force } = preparer(dossier);
  const nTot = Fe.P.length / 3;
  const { F: F0, H: h, K } = dessiner(H, partBras(H, n, V, H.P));
  // Trois pas de diffusion : gomment l'effet des aretes longues (genou, cheville) sans deplacer le bord.
  const F = diffuser(F0, V, conductances(H.P, V), 3, GROUPES.length);
  const champs = Uint8Array.from(F, (v) => (v < 0.012 ? 0 : Math.round(v * 255)));
  const vet = vetements(H, K, partBras(H, n, V, H.P));
  const lisse = diffuser(h, V, conductances(H.P, V), 1, 1);
  sculpter(H, lisse, n, force, 1);
  sculpter(Fe, lisse, n, force, 0.45);
  // Sous la brassiere, le tissu lisse la poitrine.
  // (surface du second degre ajustee sur la couronne autour de l'apex, repere au grain le plus fin du maillage).
  const grain = (i) => V[i].reduce((a, j) => a + Math.hypot(Fe.P[3 * i] - Fe.P[3 * j], Fe.P[3 * i + 1] - Fe.P[3 * j + 1], Fe.P[3 * i + 2] - Fe.P[3 * j + 2]), 0) / V[i].length;
  const T = Math.max(...Array.from({ length: n }, (_, i) => Fe.P[3 * i + 1]));
  for (const s of [1, -1]) {
    const zone = [...Array(n).keys()].filter((i) => { const x = s * Fe.P[3 * i], y = Fe.P[3 * i + 1] / T; return x > 0.03 && x < 0.18 && y > 0.66 && y < 0.77 && Fe.P[3 * i + 2] > 0.09; });
    const apex = zone.filter((i) => s * Fe.P[3 * i] > 0.07 && s * Fe.P[3 * i] < 0.14).reduce((a, i) => (grain(i) < grain(a) ? i : a)), ax = Fe.P[3 * apex], ay = Fe.P[3 * apex + 1];
    const base = (i) => { const u = (Fe.P[3 * i] - ax) / 0.03, v = (Fe.P[3 * i + 1] - ay) / 0.03; return [1, u, v, u * u, u * v, v * v]; }, r = (i) => Math.hypot(Fe.P[3 * i] - ax, Fe.P[3 * i + 1] - ay);
    const A = Array.from({ length: 6 }, () => new Float64Array(7));
    for (const i of zone) { const d = r(i); if (d < 0.016 || d > 0.048) continue; const b = base(i); for (let a = 0; a < 6; a++) { for (let c = 0; c < 6; c++) A[a][c] += b[a] * b[c]; A[a][6] += b[a] * Fe.P[3 * i + 2]; } }
    for (let a = 0; a < 6; a++) { let m = a; for (let c = a + 1; c < 6; c++) if (Math.abs(A[c][a]) > Math.abs(A[m][a])) m = c; [A[a], A[m]] = [A[m], A[a]]; for (let c = 0; c < 6; c++) if (c !== a) { const k = A[c][a] / A[a][a]; for (let d = a; d < 7; d++) A[c][d] -= k * A[a][d]; } }
    for (const i of zone) { const k = 1 - Math.max(0, Math.min(1, (r(i) - 0.012) / 0.036)); if (k > 0) Fe.P[3 * i + 2] += k * (base(i).reduce((a, x, c) => a + (x * A[c][6]) / A[c][c], 0) - Fe.P[3 * i + 2]); }
  }
  ecrire(join(sortie, "maillage.bin"), { version: 1, sommets: n, groupes: GROUPES, os: OS }, { index: deltasIndex(H.I), champs: deltaPlans(champs, GROUPES.length), vetements: deltaPlans(vet, 2) });
  for (const [nom, c, total] of [["homme", H, n], ["femme", Fe, nTot]]) {
    refaireMains(c);
    const Vc = total === n ? V : voisinage(c.I, total);
    const min = [0, 1, 2].map((d) => Math.min(...Array.from({ length: total }, (_, i) => c.P[3 * i + d])));
    const max = [0, 1, 2].map((d) => Math.max(...Array.from({ length: total }, (_, i) => c.P[3 * i + d])));
    const q = new Uint16Array(3 * total);
    for (let i = 0; i < 3 * total; i++) q[i] = Math.round(((c.P[i] - min[i % 3]) / (max[i % 3] - min[i % 3])) * 16383);
    const N = normales(c.P, c.I, total);
    const { Jo, Wo } = poids(c, Vc);
    ecrire(join(sortie, nom + ".bin"), { version: 1, sommets: total, commun: n, min, max, triangles: c.I.length / 3, os: Object.fromEntries(c.os.map((o) => [o.nom, o.p.map((x) => +x.toFixed(5))])), mesures: mesurer(c, n) }, {
      positions: deltas16(q, 3), os: plans(Jo, 4), poids: plans(Wo, 4), relief: relief(c.P, N, Vc, c.I, total), suite: deltasIndex(c.I.subarray(H.I.length))
    });
  }
}
