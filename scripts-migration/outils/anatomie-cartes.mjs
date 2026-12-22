/**
 * Cartes deroulees du corps : torse (T), bras (A), jambe (L).
 * Chaque sommet recoit des coordonnees (u, v) ou l'on peut tracer un muscle
 * comme sur un patron plat. u = angle en degres, v = hauteur ou part du membre.
 *   T : u 0 = milieu du ventre, 90 = flanc, 180 = colonne ; v = hauteur / taille
 *   A : u 0 = devant (biceps), 90 = dedans, 180 = derriere, −90 = dehors ; v 0 = epaule, 1 = coude, 2 = poignet
 *   L : u 0 = devant, 90 = dedans, 180 = derriere, −90 = dehors ; v 0 = hanche, 1 = genou, 2 = cheville
 */
const sub = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
const ortho = (a, n) => norm(sub(a, n.map((x) => x * dot(a, n))));

/** Coordonnees d'un point ramene cote gauche (x ≥ 0) sur un membre a deux segments. */
function membre(p, a, b, c, devantHaut, devantBas) {
  const d1 = sub(b, a), l1 = Math.hypot(...d1), n1 = norm(d1), d2 = sub(c, b), l2 = Math.hypot(...d2), n2 = norm(d2);
  // Le plan bissecteur du genou ou du coude separe les deux segments.
  const nb = norm([n1[0] + n2[0], n1[1] + n2[1], n1[2] + n2[2]]);
  const s = dot(sub(p, b), nb);
  const f1 = ortho(devantHaut, n1), f2 = ortho(devantBas, n2), e1 = cross(n1, f1), e2 = cross(n2, f2);
  const q1 = sub(p, a), q2 = sub(p, b);
  const a1 = [dot(q1, f1), dot(q1, e1)], a2 = [dot(q2, f2), dot(q2, e2)];
  const k = Math.max(0, Math.min(1, s / 0.08 + 0.5)); // raccord progressif de l'angle
  const u1 = Math.atan2(a1[1], a1[0]), u2 = Math.atan2(a2[1], a2[0]);
  const u = Math.atan2(Math.sin(u1) * (1 - k) + Math.sin(u2) * k, Math.cos(u1) * (1 - k) + Math.cos(u2) * k) * 180 / Math.PI;
  const v1 = dot(q1, n1) / l1, v2 = 1 + dot(q2, n2) / l2;
  return [u, v1 * (1 - k) + v2 * k, Math.hypot(...(s < 0 ? a1 : a2))];
}
export function cartes(corps) {
  const { P, os } = corps, n = P.length / 3, pos = Object.fromEntries(os.map((o) => [o.nom, o.p]));
  const taille = 1.7507;
  const T = new Float32Array(2 * n), A = new Float32Array(3 * n), L = new Float32Array(3 * n);
  const ep = pos.UpperArm_L, co = pos.ForeArm_L, po = pos.Hand_L, ha = pos.Thigh_L, ge = pos.Shin_L, ch = pos.Foot_L;
  // Au repos l'avant-bras part vers l'avant : le cote « biceps » est le cote ou le coude plie.
  const devB = sub(po, co), devBas = sub(ep, co);
  for (let i = 0; i < n; i++) {
    const p = [Math.abs(P[3 * i]), P[3 * i + 1], P[3 * i + 2]];
    const zc = 0.012;
    T[2 * i] = Math.atan2(p[0], p[2] - zc) * 180 / Math.PI; T[2 * i + 1] = p[1] / taille;
    const a = membre(p, ep, co, po, devB, devBas); A.set(a, 3 * i);
    const l = membre(p, ha, ge, ch, [0, 0, 1], [0, 0, 1]); L.set(l, 3 * i);
  }
  return { T, A, L };
}
