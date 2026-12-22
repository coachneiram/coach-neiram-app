/**
 * Bouton « 3/4 » : pour chaque mouvement et chaque corps, le cote (devant ou
 * derriere, gauche ou droite) et la hauteur qui montrent le mieux les muscles
 * principaux. Dit aussi quand la vue d'ouverture les montre trop peu : le
 * corps s'ouvre alors en 3/4. Ecrit app/src/anatomie/angles.js.
 *   node scripts-migration/outils/anatomie-angles.mjs <homme|femme> <fichier.json> [part/total]
 *   node scripts-migration/outils/anatomie-angles.mjs --ecrire <json…>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { corps } from "./anatomie-audit.mjs";
import { IDS_MOUVEMENTS, musclesDe } from "../../app/src/anatomie/correspondance.js";
import { creerSquelette, palette } from "../../app/src/anatomie/squelette.js";
import { camera, etat, instants, objets, preparer } from "../../app/src/anatomie/animation.js";
import { preparerActivation } from "../../app/src/anatomie/activation.js";
import { D, add, m4Mul, m4Perspective, m4Regard, mul } from "../../app/src/anatomie/vecteurs.js";
const [sexe, sortie, part = "1/1"] = process.argv.slice(2);
if (sexe === "--ecrire") {
  const R = { homme: {}, femme: {} };
  for (const f of process.argv.slice(3)) { const { sexe: s, angles } = JSON.parse(readFileSync(f, "utf8")); Object.assign(R[s], angles); }
  const lignes = IDS_MOUVEMENTS.map((id) => { if (!R.homme[id] || !R.femme[id]) throw new Error("angle absent : " + id); return `  "${id}": [${R.homme[id].slice(0, 3)}, ${R.femme[id].slice(0, 3)}]`; });
  writeFileSync(new URL("../../app/src/anatomie/angles.js", import.meta.url), `/**\n * Vue de trois quarts qui montre le mieux les muscles principaux :\n * [rotation, hauteur, 1 si le mouvement s'ouvre sur cette vue], homme puis femme.\n * Fichier produit par scripts-migration/outils/anatomie-angles.mjs : ne pas modifier a la main.\n */\nconst ANGLES = {\n${lignes.join(",\n")}\n};\nexport function troisQuarts(id, sexe) {\n  const a = ANGLES[id];\n  return a ? (sexe === "femme" ? a.slice(3) : a.slice(0, 3)) : null;\n}\n`);
  process.exit(0);
}
const [k, n] = part.split("/").map(Number), ids = IDS_MOUVEMENTS.filter((_, i) => i % n === k - 1), angles = {};
const C = corps(sexe), S = creerSquelette(C), ng = C.groupes.length, T = 72;

/** Sommets du corps dans la pose (quaternions duaux, comme le nuanceur). */
function peau(os) {
  const o = new Float32Array(3 * C.n), r = new Float64Array(8);
  for (let i = 0; i < C.n; i++) {
    r.fill(0); let i0 = -1;
    for (let j = 0; j < 4; j++) {
      const w = C.poids[4 * i + j]; if (!w) continue;
      const b = 8 * C.osSommets[4 * i + j]; if (i0 < 0) i0 = b;
      const s = os[b] * os[i0] + os[b + 1] * os[i0 + 1] + os[b + 2] * os[i0 + 2] + os[b + 3] * os[i0 + 3] < 0 ? -w : w;
      for (let q = 0; q < 8; q++) r[q] += os[b + q] * s;
    }
    const l = 1 / Math.hypot(r[0], r[1], r[2], r[3]), [x, y, z, w, dx, dy, dz, dw] = r.map((v) => v * l), a = C.positions[3 * i], b = C.positions[3 * i + 1], c = C.positions[3 * i + 2];
    const ux = y * c - z * b + w * a, uy = z * a - x * c + w * b, uz = x * b - y * a + w * c;
    o[3 * i] = a + 2 * (y * uz - z * uy) + 2 * (w * dx - dw * x + y * dz - z * dy);
    o[3 * i + 1] = b + 2 * (z * ux - x * uz) + 2 * (w * dy - dw * y + z * dx - x * dz);
    o[3 * i + 2] = c + 2 * (x * uy - y * ux) + 2 * (w * dz - dw * z + x * dy - y * dx);
  }
  return o;
}
const zb = new Float32Array(T * T), im = new Uint8Array(T * T);
/** Dessine des triangles dans une petite image avec profondeur. */
function tracer(P, I, V, couleur, dosCache) {
  const n = P.length / 3, X = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) { const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], w = -(V[3] * x + V[7] * y + V[11] * z + V[15]) * -1; X[3 * i] = ((V[0] * x + V[4] * y + V[8] * z + V[12]) / w * 0.5 + 0.5) * T; X[3 * i + 1] = ((V[1] * x + V[5] * y + V[9] * z + V[13]) / w * 0.5 + 0.5) * T; X[3 * i + 2] = w; }
  for (let k = 0; k < I.length; k += 3) {
    const a = 3 * I[k], b = 3 * I[k + 1], c = 3 * I[k + 2], ax = X[a], ay = X[a + 1], bx = X[b], by = X[b + 1], cx = X[c], cy = X[c + 1], aire = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!aire || (dosCache && aire < 0)) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(T - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(T - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / aire, v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / aire, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      const z = u * X[a + 2] + v * X[b + 2] + w * X[c + 2], q = y * T + x;
      if (z < zb[q]) { zb[q] = z; im[q] = couleur(I[k]); }
    }
  }
}
for (const id of ids) {
  const A = preparer(S, id), X = preparerActivation(A, (t) => etat(A, t)), G = musclesDe(id)[0].map((g) => C.groupes.indexOf(g)), cote = X.fixe[X.membres[0]] || 0, rouge = new Uint8Array(C.n);
  for (let i = 0; i < C.n; i++) { let s = 0; for (const g of G) s += C.champs[i * ng + g]; rouge[i] = s > 127 && cote * C.positions[3 * i] >= 0 ? 1 : 2; }
  const E = instants(A).map((t) => { const J = etat(A, t); return { P: peau(palette(S, J)), O: objets(A, J, t).map((o) => { const g = o.geo(), m = o.m, p = new Float32Array(g.p.length); for (let i = 0; i < p.length; i += 3) for (let d = 0; d < 3; d++) p[i + d] = m[d] * g.p[i] + m[4 + d] * g.p[i + 1] + m[8 + d] * g.p[i + 2] + m[12 + d]; return { p, i: g.i, o }; }) }; });
  // Geste symetrique : on garde le cote choisi pour la vue d'ouverture.
  const signe = A.lacet < 0 ? -1 : 1, cotes = X.fixe.bras || X.fixe.jambe || X.regle ? [signe, -signe] : [signe], tour = [[A.lacet, A.tangage]];
  for (const s of cotes) for (const l of [45, 135]) for (const t of [12, 26, 40]) tour.push([s * l, t]);
  const vues = tour.map(([l, t]) => {
    const cam = camera(A, l, t, 1), a = l * D, b = t * D, oeil = add(cam.cible, mul([Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)], cam.distance)), V = m4Mul(m4Perspective(cam.champ * D, 1, 0.2, 20), m4Regard(oeil, cam.cible));
    const r = E.map(({ P, O }) => {
      zb.fill(1e9); im.fill(0); tracer(P, C.index, V, (i) => rouge[i], true); let corpsVu = 0; for (const x of im) if (x) corpsVu++;
      for (const { p, i, o } of O) if (!o.face || (oeil[2] - o.m[14]) * o.face >= 0) tracer(p, i, V, () => 0, false);
      let vu = 0; for (const x of im) if (x === 1) vu++; return vu / Math.max(1, corpsVu);
    });
    // Le pire des trois instants compte double : le muscle doit rester visible tout du long.
    return { l, t, min: Math.min(...r), note: 2 * Math.min(...r) + r.reduce((x, y) => x + y, 0) / 3 - Math.max(0, t - 20) * 0.0004 };
  });
  const [depart, ...reste] = vues, m = reste.sort((x, y) => y.note - x.note)[0];
  angles[id] = [m.l, m.t, depart.min < 0.02 && m.min > 1.3 * depart.min ? 1 : 0, +m.min.toFixed(4), +depart.min.toFixed(4)];
}
writeFileSync(sortie, JSON.stringify({ sexe, angles }));
const faibles = Object.entries(angles).filter(([, a]) => Math.max(a[3], a[2] ? 0 : a[4]) < 0.015); console.log(sexe, part, ids.length, "mouvements ; encore peu visibles :", faibles.map(([i, a]) => i + " " + a).join(" | ") || "aucun");
