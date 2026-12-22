/**
 * Dessin des zones musculaires, sur les cartes deroulees du corps.
 *
 * La carte d'origine donne un numero de muscle par sommet : bords en escalier,
 * taches isolees, et des erreurs franches (une langue de pectoral jusque sur
 * les cotes, le grand dorsal qui coule sur le bras). Elle a servi de calque :
 * chaque zone est redessinee ici par une courbe fermee lisse, cote gauche,
 * puis reproduite en miroir. Les bords sont donc continus par construction.
 *
 * Peinture par couches : une zone recouvre celles qui la precedent. Avec des
 * bords fondus (couverture 0..1), la somme des zones et de la peau vaut
 * toujours 1 : reunir deux zones voisines ne laisse aucune couture.
 */
import { cartes } from "./anatomie-cartes.mjs";

export const GROUPES = [
  "pectoraux_haut", "pectoraux", "deltoide_avant", "deltoide_moyen", "deltoide_arriere",
  "trapezes_haut", "trapezes_milieu", "coiffe", "grand_dorsal", "lombaires",
  "biceps", "triceps", "avant_bras", "abdos", "obliques", "dentele",
  "fessiers", "moyen_fessier", "quadriceps", "ischios", "adducteurs", "mollets", "tibial", "cou"
];

/* Couches, de la plus profonde a la plus haute. c = carte, d = domaine, h = relief en mm. */
export const ZONES = [
  { g: "obliques", c: "T", d: "tronc", h: 2, p: [[24, 0.700], [45, 0.697], [66, 0.684], [84, 0.672], [98, 0.655], [109, 0.630], [106, 0.613], [92, 0.606], [76, 0.597], [60, 0.577], [44, 0.556], [28, 0.541], [12, 0.533], [10, 0.60]] },
  { g: "abdos", c: "T", d: "tronc", h: 4, p: [[-24, 0.722], [6, 0.721], [22, 0.709], [33, 0.692], [37, 0.660], [37, 0.625], [34, 0.590], [26, 0.560], [15, 0.538], [4, 0.528], [-24, 0.526]] },
  { g: "dentele", c: "T", d: "tronc", h: 2, p: [[56, 0.722], [66, 0.742], [78, 0.756], [88, 0.750], [92, 0.722], [90, 0.694], [80, 0.683], [68, 0.692], [58, 0.704]] },
  { g: "pectoraux", c: "T", d: "tronc", h: 5, p: [[3.2, 0.806], [3.2, 0.765], [4, 0.735], [10, 0.7225], [22, 0.7150], [35, 0.7135], [47, 0.7195], [57, 0.7320], [66, 0.7465], [75, 0.7600], [82, 0.7720], [80, 0.7860], [66, 0.7930], [45, 0.8010], [20, 0.8080]] },
  { g: "pectoraux_haut", c: "T", d: "tronc", h: 4, p: [[3.2, 0.7900], [3.2, 0.812], [10, 0.8185], [26, 0.8200], [44, 0.8150], [58, 0.8060], [69, 0.7950], [80, 0.7810], [80, 0.7700], [66, 0.7715], [48, 0.7770], [28, 0.7835], [12, 0.7880]] },
  { g: "cou", c: "T", d: "tronc", h: 2, p: [[7, 0.8260], [12, 0.8350], [30, 0.8560], [50, 0.8780], [68, 0.8980], [84, 0.9080], [92, 0.9020], [82, 0.8840], [62, 0.8600], [40, 0.8410], [20, 0.8270]] },
  { g: "grand_dorsal", c: "T", d: "tronc", h: 4, p: [[96, 0.7700], [108, 0.7690], [122, 0.7640], [138, 0.7640], [152, 0.7600], [168, 0.7450], [204, 0.7300], [204, 0.6620], [172, 0.6480], [154, 0.6290], [140, 0.6130], [128, 0.6080], [117, 0.6170], [109, 0.6380], [101, 0.6680], [95, 0.6980], [91, 0.7300], [90, 0.7560]] },
  { g: "coiffe", c: "T", d: "tronc", h: 2, p: [[100, 0.8180], [116, 0.8240], [134, 0.8120], [150, 0.7820], [148, 0.7640], [132, 0.7580], [116, 0.7610], [104, 0.7700], [98, 0.7950]] },
  { g: "lombaires", c: "T", d: "tronc", h: 4, p: [[204, 0.6900], [176, 0.6880], [164, 0.6720], [154, 0.6500], [147, 0.6270], [146, 0.6050], [152, 0.5830], [163, 0.5660], [176, 0.5580], [204, 0.5560]] },
  { g: "trapezes_milieu", c: "T", d: "tronc", h: 3, p: [[204, 0.8450], [160, 0.8420], [130, 0.8330], [112, 0.8260], [122, 0.8170], [134, 0.8060], [144, 0.7880], [152, 0.7650], [160, 0.7360], [169, 0.7060], [177, 0.6840], [204, 0.6780]] },
  { g: "trapezes_haut", c: "T", d: "tronc", h: 3, p: [[204, 0.9080], [160, 0.9060], [132, 0.8980], [110, 0.8860], [92, 0.8740], [76, 0.8620], [64, 0.8490], [64, 0.8390], [78, 0.8360], [92, 0.8340], [108, 0.8270], [126, 0.8260], [146, 0.8310], [172, 0.8350], [204, 0.8360]] },

  { g: "avant_bras", c: "A", d: "bras", h: 2, p: [[-55, 0.86], [-20, 0.985], [20, 1.03], [55, 1.02], [90, 0.96], [120, 0.99], [150, 1.07], [180, 1.10], [215, 1.08], [250, 0.98], [275, 0.86], [305, 0.86], [340, 0.985], [380, 1.03], [380, 1.80], [330, 1.84], [270, 1.86], [180, 1.84], [90, 1.86], [0, 1.80], [-55, 1.85], [-90, 1.86], [-140, 1.85], [-180, 1.84], [-180, 1.10], [-145, 1.08], [-110, 0.98], [-85, 0.86]] },
  { g: "triceps", c: "A", d: "bras", h: 4, p: [[-178, 0.27], [-142, 0.36], [-108, 0.47], [-98, 0.62], [-99, 0.78], [-112, 0.90], [-140, 0.965], [-172, 0.965], [-205, 0.955], [-232, 0.90], [-250, 0.78], [-256, 0.62], [-248, 0.46], [-230, 0.33], [-205, 0.27]] },
  { g: "biceps", c: "A", d: "bras", h: 4, p: [[-66, 0.44], [-34, 0.30], [0, 0.20], [36, 0.20], [66, 0.28], [86, 0.42], [92, 0.60], [84, 0.78], [62, 0.90], [34, 0.965], [6, 0.955], [-28, 0.90], [-58, 0.83], [-82, 0.73], [-91, 0.60], [-84, 0.50]] },
  { g: "deltoide_avant", c: "A", d: "epaule", h: 4, p: [[-40, -0.27], [-10, -0.285], [20, -0.31], [42, -0.32], [46, -0.22], [39, -0.06], [27, 0.09], [6, 0.21], [-22, 0.31], [-48, 0.41], [-68, 0.50], [-80, 0.47], [-70, 0.20], [-60, -0.05]] },
  { g: "deltoide_arriere", c: "A", d: "epaule", h: 4, p: [[-140, -0.235], [-165, -0.22], [-190, -0.17], [-208, -0.06], [-212, 0.08], [-202, 0.20], [-180, 0.295], [-148, 0.37], [-115, 0.45], [-86, 0.52], [-76, 0.49], [-90, 0.25], [-105, 0.0]] },
  { g: "deltoide_moyen", c: "A", d: "epaule", h: 4, p: [[-44, -0.255], [-90, -0.265], [-138, -0.235], [-132, -0.06], [-121, 0.12], [-107, 0.29], [-92, 0.43], [-80, 0.515], [-70, 0.49], [-60, 0.36], [-51, 0.18], [-45, -0.04]] },

  { g: "adducteurs", c: "L", d: "jambe", h: 2, p: [[-4, 0.06], [18, 0.02], [45, 0.09], [75, 0.13], [105, 0.14], [128, 0.20], [122, 0.40], [116, 0.60], [106, 0.80], [88, 0.93], [64, 0.90], [48, 0.72], [32, 0.54], [18, 0.36], [6, 0.20]] },
  { g: "ischios", c: "L", d: "jambe", h: 3, p: [[-112, 0.24], [-160, 0.22], [-210, 0.22], [-236, 0.24], [-242, 0.42], [-248, 0.62], [-252, 0.80], [-246, 0.95], [-228, 1.03], [-208, 0.99], [-190, 0.90], [-172, 0.90], [-150, 0.99], [-130, 1.04], [-113, 0.98], [-106, 0.82], [-111, 0.60], [-114, 0.40]] },
  { g: "quadriceps", c: "L", d: "jambe", h: 4, p: [[-32, 0.03], [-12, 0.10], [6, 0.23], [21, 0.40], [36, 0.58], [51, 0.75], [62, 0.88], [56, 0.985], [36, 1.00], [15, 0.935], [-10, 0.920], [-32, 0.950], [-58, 0.935], [-86, 0.85], [-104, 0.70], [-111, 0.48], [-109, 0.28], [-94, 0.15], [-70, 0.08], [-48, 0.03]] },
  { g: "moyen_fessier", c: "L", d: "bassin", h: 3, p: [[-205, -0.22], [-170, -0.315], [-130, -0.335], [-95, -0.315], [-66, -0.255], [-49, -0.15], [-46, -0.02], [-58, 0.075], [-78, 0.105], [-104, 0.09], [-130, 0.02], [-170, -0.10]] },
  { g: "fessiers", c: "L", d: "bassin", h: 5, p: [[-250, -0.14], [-228, -0.235], [-203, -0.225], [-176, -0.155], [-150, -0.085], [-126, 0.015], [-110, 0.12], [-108, 0.225], [-124, 0.295], [-156, 0.325], [-192, 0.325], [-222, 0.295], [-246, 0.22], [-262, 0.10], [-262, -0.04]] },
  { g: "tibial", c: "L", d: "jambe", h: 2, p: [[-94, 1.13], [-62, 1.10], [-30, 1.14], [-12, 1.28], [-6, 1.48], [-10, 1.68], [-26, 1.82], [-58, 1.84], [-88, 1.74], [-103, 1.52], [-104, 1.28]] },
  { g: "mollets", c: "L", d: "jambe", h: 4, p: [[-180, 1.055], [-150, 1.055], [-124, 1.12], [-110, 1.28], [-112, 1.46], [-128, 1.60], [-155, 1.66], [-185, 1.68], [-220, 1.69], [-250, 1.63], [-272, 1.46], [-272, 1.28], [-256, 1.13], [-232, 1.055], [-206, 1.035]] }
];

/** Sillons interieurs, sans changement de zone : [carte, domaine, profondeur mm, points]. */
export const SILLONS = [
  ["T", "tronc", 3.0, [[0, 0.545], [0, 0.63], [0, 0.72], [0, 0.80]]],
  ["T", "tronc", 1.8, [[-10, 0.690], [16, 0.689], [31, 0.684]]],
  ["T", "tronc", 1.8, [[-10, 0.657], [18, 0.656], [34, 0.652]]],
  ["T", "tronc", 1.5, [[-10, 0.624], [18, 0.624], [34, 0.622]]],
  ["T", "tronc", 1.2, [[60, 0.722], [72, 0.720], [88, 0.732]]],
  ["T", "tronc", 1.2, [[60, 0.705], [74, 0.701], [89, 0.712]]],
  ["T", "tronc", 2.5, [[180, 0.57], [180, 0.65], [180, 0.75], [180, 0.84]]],
  ["L", "jambe", 1.8, [[-34, 0.12], [-37, 0.35], [-33, 0.62], [-20, 0.88]]],
  ["L", "jambe", 1.8, [[8, 0.34], [13, 0.55], [16, 0.75], [15, 0.90]]],
  ["L", "jambe", 1.8, [[-183, 0.36], [-182, 0.60], [-181, 0.86]]],
  ["L", "jambe", 1.8, [[-186, 1.08], [-188, 1.28], [-190, 1.50]]],
  ["A", "bras", 1.8, [[-172, 0.36], [-168, 0.55], [-160, 0.72], [-165, 0.90]]],
  ["A", "bras", 1.5, [[-84, 0.54], [-58, 0.66], [-32, 0.80], [-6, 0.92]]],
  ["A", "bras", 1.3, [[22, 1.05], [18, 1.25], [12, 1.50], [10, 1.75]]],
  ["A", "bras", 1.3, [[-100, 1.00], [-85, 1.25], [-78, 1.50], [-70, 1.75]]],
  ["A", "bras", 1.3, [[-190, 1.12], [-172, 1.35], [-160, 1.60], [-155, 1.80]]]
];

/** Courbe de Catmull-Rom (centripete adoucie) passant par les points. */
function courbe(p, ferme, pas = 14) {
  const n = p.length, out = [], g = (i) => (ferme ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (ferme ? n : n - 1); i++) {
    const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    for (let k = 0; k < pas; k++) {
      const t = k / pas, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)));
    }
  }
  if (!ferme) out.push(p[n - 1]);
  return out;
}
/** Distance signee (m) du point (u, v) a la courbe ; kx, ky = metres par unite. */
function distance(u, v, C, kx, ky, ferme) {
  let best = 1e9, dedans = false;
  const n = C.length;
  for (let i = 0; i < (ferme ? n : n - 1); i++) {
    const a = C[i], b = C[(i + 1) % n];
    const ax = (a[0] - u) * kx, ay = (a[1] - v) * ky, bx = (b[0] - u) * kx, by = (b[1] - v) * ky;
    const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    const d = (ax + t * dx) ** 2 + (ay + t * dy) ** 2;
    if (d < best) best = d;
    if (ferme && ay > 0 !== by > 0 && ax + ((0 - ay) * dx) / dy > 0) dedans = !dedans;
  }
  return (dedans ? 1 : -1) * Math.sqrt(best);
}
const doux = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TAILLE = 1.7507;
/** Demi-largeur (m) du fondu : large devant une arete du maillage, donc bien interpole. */
export const FONDU = 0.011;

export function dessiner(corps, membresBras) {
  const { P, os } = corps, n = P.length / 3, K = cartes(corps);
  const pos = Object.fromEntries(os.map((o) => [o.nom, o.p]));
  const dl = (a, b) => Math.hypot(...pos[a].map((x, i) => x - pos[b][i]));
  const lb = [dl("UpperArm_L", "ForeArm_L"), dl("ForeArm_L", "Hand_L")], lj = [dl("Thigh_L", "Shin_L"), dl("Shin_L", "Foot_L")];
  const coord = {
    T: (i) => [K.T[2 * i], K.T[2 * i + 1], Math.max(0.05, Math.hypot(P[3 * i], P[3 * i + 2] - 0.012)), TAILLE],
    A: (i) => [K.A[3 * i], K.A[3 * i + 1], Math.max(0.025, K.A[3 * i + 2]), K.A[3 * i + 1] < 1 ? lb[0] : lb[1]],
    L: (i) => [K.L[3 * i], K.L[3 * i + 1], Math.max(0.03, K.L[3 * i + 2]), K.L[3 * i + 1] < 1 ? lj[0] : lj[1]]
  };
  const domaine = {
    tronc: (i) => (Math.abs(P[3 * i]) > 0.32 ? 0 : 1 - doux(0.45, 0.85, membresBras[i])),
    bras: (i) => doux(0.20, 0.55, membresBras[i]),
    epaule: (i) => (K.A[3 * i + 2] > 0.13 ? 0 : 1),
    jambe: (i) => (P[3 * i + 1] > 1.0 || Math.abs(P[3 * i]) > 0.36 ? 0 : 1),
    bassin: (i) => (P[3 * i + 1] > 1.15 || Math.abs(P[3 * i]) > 0.30 ? 0 : 1)
  };
  const G = GROUPES.length, F = new Float32Array(n * G), H = new Float32Array(n);
  const mesure = (c, i, C, ferme) => {
    const [u, v, r, ky] = coord[c](i), kx = (r * Math.PI) / 180;
    if (c === "T") return distance(u, v, C, kx, ky, ferme);
    return [u - 360, u, u + 360].reduce((m, x) => { const d = distance(x, v, C, kx, ky, ferme); return ferme ? Math.max(m, d) : Math.max(m, d); }, -1e9);
  };
  for (const z of ZONES) {
    const C = courbe(z.p, true), g = GROUPES.indexOf(z.g);
    for (let i = 0; i < n; i++) {
      const dom = domaine[z.d](i); if (dom <= 0) continue;
      const d = mesure(z.c, i, C, true);
      if (d < -0.05) continue;
      const a = Math.max(0, Math.min(1, 0.5 + d / (2 * FONDU))) * dom;
      for (let q = 0; q < G; q++) F[i * G + q] *= 1 - a;
      F[i * G + g] += a;
      // Relief : le muscle bombe, son bord se creuse.
      H[i] = H[i] * (1 - a) + dom * 0.0014 * (d > 0 ? z.h * (1 - Math.exp(-d / 0.014)) : 0) * a - dom * 0.0026 * Math.exp(-((d / 0.0062) ** 2));
    }
  }
  for (const [c, dn, h, p] of SILLONS) {
    const C = courbe(p, false);
    for (let i = 0; i < n; i++) {
      const dom = domaine[dn](i); if (dom <= 0) continue;
      const d = Math.abs(mesure(c, i, C, false)); if (d > 0.04) continue;
      H[i] -= dom * 0.0014 * h * Math.exp(-((d / 0.0070) ** 2));
    }
  }
  return { F, H, K };
}

/** Short (0) et brassiere (1) : memes bords nets que les muscles. */
export function vetements(corps, K, bras) {
  const { P } = corps, n = P.length / 3, V = new Uint8Array(2 * n), l = 0.434;
  const a = (d) => Math.max(0, Math.min(1, 0.5 + d / (2 * FONDU)));
  for (let i = 0; i < n; i++) {
    const x = Math.abs(P[3 * i]), y = P[3 * i + 1], v = y / TAILLE, u = K.T[2 * i];
    if (x < 0.32) {
      const bas = (0.385 - K.L[3 * i + 1]) * l;
      V[2 * i] = Math.round(255 * a(Math.min((0.574 - v) * TAILLE, bas)));
    }
    if (x < 0.215) {
      const haut = u < 90 ? 0.752 + 0.020 * doux(12, 60, u) : 0.772 - 0.028 * doux(90, 150, u);
      const bande = Math.min((v - 0.686) * TAILLE, (haut - v) * TAILLE);
      const bretelle = v > 0.74 ? Math.min(0.013 - Math.abs(x - (0.108 - 0.018 * doux(100, 170, u))), 0.02) : -1;
      V[2 * i + 1] = Math.round(255 * a(Math.min(Math.max(bande, bretelle), (0.30 - bras[i]) * 0.09)));
    }
  }
  return V;
}
