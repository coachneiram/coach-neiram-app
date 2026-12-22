/** Petite algebre 3D : vecteurs [x,y,z], quaternions [x,y,z,w], matrices 4×4 (colonnes). */
export const D = Math.PI / 180;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
/** a + b·k */
export const aller = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => len(sub(a, b));
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/** Composante de a perpendiculaire a l'axe unitaire n, normalisee. */
export const ortho = (a, n) => norm(aller(a, n, -dot(a, n)));

/* Quaternions */
export const qAxe = (n, deg) => { const h = deg * D * 0.5, s = Math.sin(h); return [n[0] * s, n[1] * s, n[2] * s, Math.cos(h)]; };
export const qMul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
];
export const qInv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const qRot = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
export const qNorm = (q) => { const l = Math.hypot(...q) || 1; return q.map((x) => x / l); };
export function qSlerp(a, b, t) {
  let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
  if (c < 0) { c = -c; s = -1; }
  let k0 = 1 - t, k1 = t;
  if (c < 0.9995) { const o = Math.acos(c), so = Math.sin(o); k0 = Math.sin(k0 * o) / so; k1 = Math.sin(k1 * o) / so; }
  return qNorm([0, 1, 2, 3].map((i) => a[i] * k0 + b[i] * k1 * s));
}
/** Plus petite rotation qui amene u (unitaire) sur v (unitaire). */
export function qVers(u, v) {
  const d = dot(u, v);
  if (d < -0.99999) { const n = ortho(Math.abs(u[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], u); return [n[0], n[1], n[2], 0]; }
  const c = cross(u, v);
  return qNorm([c[0], c[1], c[2], 1 + d]);
}
/** Quaternion du repere direct (x, y, z), colonnes unitaires. */
export function qRepere(x, y, z) {
  const [m00, m10, m20] = x, [m01, m11, m21] = y, [m02, m12, m22] = z, t = m00 + m11 + m22;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  const s = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
}
/** Repere dont l'axe principal est a et dont b donne le plan. */
export const qAxePlan = (a, b) => { const x = norm(a), z = ortho(b, x); return qRepere(x, cross(z, x), z); };
/** Torsion de q autour de l'axe unitaire n, en degres (−180..180). */
export const torsion = (q, n) => { let a = 2 * Math.atan2(q[0] * n[0] + q[1] * n[1] + q[2] * n[2], q[3]) / D; if (a > 180) a -= 360; if (a < -180) a += 360; return a; };

/* Matrices 4×4 */
export const m4 = (q, p, s = [1, 1, 1]) => {
  const x = mul(qRot(q, [1, 0, 0]), s[0]), y = mul(qRot(q, [0, 1, 0]), s[1]), z = mul(qRot(q, [0, 0, 1]), s[2]);
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1];
};
export function m4Mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[4 * c + r] = a[r] * b[4 * c] + a[4 + r] * b[4 * c + 1] + a[8 + r] * b[4 * c + 2] + a[12 + r] * b[4 * c + 3];
  return o;
}
export const m4Perspective = (fovy, ratio, n, f) => { const t = 1 / Math.tan(fovy / 2); return [t / ratio, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]; };
export const m4Ortho = (l, h, n, f) => [1 / l, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1];
export function m4Regard(oeil, cible, haut = [0, 1, 0]) {
  const z = norm(sub(oeil, cible)), x = norm(cross(haut, z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, oeil), -dot(y, oeil), -dot(z, oeil), 1];
}
