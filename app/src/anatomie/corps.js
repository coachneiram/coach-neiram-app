/**
 * Lecture des corps 3D (app/public/anatomie/*.bin, produits par
 * scripts-migration/outils/anatomie-convertir.mjs).
 *
 * Corps : MakeHuman, CC0. Carte des muscles : Z-Anatomy / BodyParts3D, CC BY-SA 4.0.
 */
import { HANCHE } from "./squelette.js";

export const VERSION_CORPS = 1;
export const CREDIT_CORPS = "Carte des muscles : Z-Anatomy / BodyParts3D, CC BY-SA 4.0. Corps : MakeHuman, CC0.";

/** Decompression gzip : celle du navigateur, sinon un petit lecteur maison. */
export async function degzip(u8) {
  if (typeof DecompressionStream === "function") {
    try {
      const flux = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
      return new Uint8Array(await new Response(flux).arrayBuffer());
    } catch (e) { /* on tente le lecteur maison */ }
  }
  return gonfler(u8);
}

/** RFC 1951/1952, sans dependance. Pour les navigateurs sans DecompressionStream. */
export function gonfler(src) {
  if (src[0] !== 0x1f || src[1] !== 0x8b) throw new Error("fichier 3D illisible");
  let p = 10;
  const drap = src[3];
  if (drap & 4) p += 2 + src[p] + (src[p + 1] << 8);
  if (drap & 8) while (src[p++]);
  if (drap & 16) while (src[p++]);
  if (drap & 2) p += 2;
  const L = src.length, taille = (src[L - 4] | (src[L - 3] << 8) | (src[L - 2] << 16) | (src[L - 1] << 24)) >>> 0;
  const out = new Uint8Array(taille);
  let o = 0, bits = 0, nb = 0;
  const lire = (n) => { while (nb < n) { bits |= src[p++] << nb; nb += 8; } const v = bits & ((1 << n) - 1); bits >>>= n; nb -= n; return v; };
  const table = (lg) => {
    const c = new Uint16Array(16), d = new Uint16Array(16), s = new Uint16Array(lg.length);
    for (const l of lg) c[l]++;
    c[0] = 0;
    for (let i = 1; i < 16; i++) d[i] = d[i - 1] + c[i - 1];
    lg.forEach((l, i) => { if (l) s[d[l]++] = i; });
    return { c, s };
  };
  const symbole = (t) => { let code = 0, prem = 0, idx = 0; for (let l = 1; l < 16; l++) { code |= lire(1); const n = t.c[l]; if (code - n < prem) return t.s[idx + (code - prem)]; idx += n; prem = (prem + n) << 1; code <<= 1; } throw new Error("fichier 3D abîmé"); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  let fin = 0;
  while (!fin) {
    fin = lire(1);
    const type = lire(2);
    if (type === 0) {
      bits = 0; nb = 0;
      const n = src[p] | (src[p + 1] << 8); p += 4;
      out.set(src.subarray(p, p + n), o); p += n; o += n;
      continue;
    }
    let tl, td;
    if (type === 1) {
      tl = table(Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)));
      td = table(new Array(30).fill(5));
    } else {
      const nl = lire(5) + 257, nd = lire(5) + 1, nc = lire(4) + 4, cl = new Array(19).fill(0);
      [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15].slice(0, nc).forEach((k) => { cl[k] = lire(3); });
      const tc = table(cl), lg = [];
      while (lg.length < nl + nd) {
        const s = symbole(tc);
        if (s < 16) lg.push(s);
        else { const v = s === 16 ? lg[lg.length - 1] : 0, n = s === 16 ? 3 + lire(2) : s === 17 ? 3 + lire(3) : 11 + lire(7); for (let i = 0; i < n; i++) lg.push(v); }
      }
      tl = table(lg.slice(0, nl)); td = table(lg.slice(nl));
    }
    for (;;) {
      const s = symbole(tl);
      if (s < 256) out[o++] = s;
      else if (s === 256) break;
      else { const n = LB[s - 257] + lire(LX[s - 257]), k = symbole(td), d = DB[k] + lire(DX[k]); for (let i = 0; i < n; i++, o++) out[o] = out[o - d]; }
    }
  }
  return out;
}

function ouvrir(u8) {
  const l = u8[0] | (u8[1] << 8) | (u8[2] << 16) | (u8[3] << 24);
  const tete = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + l)));
  if (tete.version !== VERSION_CORPS) throw new Error("version de corps inattendue");
  return { tete, bloc: (nom) => { const [o, n] = tete.blocs[nom]; return u8.subarray(4 + l + o, 4 + l + o + n); } };
}
function lireDeltas16(b, pas) {
  const n = b.length / 2, v = new Uint16Array(n);
  for (let i = 0; i < n; i++) { const z = b[i] | (b[n + i] << 8), d = (z >>> 1) ^ -(z & 1); v[i] = (i >= pas ? v[i - pas] : 0) + d; }
  return v;
}
function lireIndex(b, I, debut) {
  const n = b.length / 3;
  for (let i = 0; i < n; i++) { const z = b[i] | (b[n + i] << 8) | (b[2 * n + i] << 16), d = z & 1 ? -(z + 1) / 2 : z / 2; I[debut + i] = (i >= 6 ? I[debut + i - 6] : 0) + d; }
}

/** Assemble maillage.bin (commun) et homme.bin ou femme.bin, deja decompresses. */
export function assembler(maillage, corps) {
  const A = ouvrir(maillage), B = ouvrir(corps);
  const n = B.tete.sommets, nc = A.tete.sommets;
  if (B.tete.commun !== nc) throw new Error("corps et maillage ne correspondent pas");
  const index = new Uint32Array(B.tete.triangles * 3);
  const ib = A.bloc("index");
  lireIndex(ib, index, 0);
  lireIndex(B.bloc("suite"), index, ib.length / 3);
  const q = lireDeltas16(B.bloc("positions"), 3), positions = new Float32Array(3 * n), { min, max } = B.tete;
  for (let i = 0; i < 3 * n; i++) { const d = i % 3; positions[i] = min[d] + (q[i] / 16383) * (max[d] - min[d]); }
  // Meme hauteur de hanche pour les deux corps : les mouvements s'ecrivent une seule fois.
  const ech = HANCHE / B.tete.os.Pelvis[1];
  for (let i = 0; i < 3 * n; i++) positions[i] *= ech;
  const repos = Object.fromEntries(Object.entries(B.tete.os).map(([k, v]) => [k, v.map((x) => x * ech)]));
  const mesures = Object.fromEntries(Object.entries(B.tete.mesures).map(([k, v]) => [k, k === "paume" ? v : Array.isArray(v) ? v.map((x) => x * ech) : v * ech]));
  const ent = (b, k, m, delta) => { const o = new Uint8Array(k * n); for (let c = 0; c < k; c++) { let s = 0; for (let i = 0; i < m; i++) { s = delta ? (s + b[c * m + i]) & 255 : b[c * m + i]; o[i * k + c] = s; } } return o; };
  const normales = new Float32Array(3 * n);
  for (let k = 0; k < index.length; k += 3) {
    const a = 3 * index[k], b = 3 * index[k + 1], c = 3 * index[k + 2], P = positions;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    normales[a] += x; normales[a + 1] += y; normales[a + 2] += z;
    normales[b] += x; normales[b + 1] += y; normales[b + 2] += z;
    normales[c] += x; normales[c + 1] += y; normales[c + 2] += z;
  }
  for (let i = 0; i < 3 * n; i += 3) { const l = Math.hypot(normales[i], normales[i + 1], normales[i + 2]) || 1; normales[i] /= l; normales[i + 1] /= l; normales[i + 2] /= l; }
  return {
    n, index, positions, normales,
    osSommets: ent(B.bloc("os"), 4, n), poids: ent(B.bloc("poids"), 4, n), relief: B.bloc("relief"),
    groupes: A.tete.groupes, champs: ent(A.bloc("champs"), A.tete.groupes.length, nc, true), vetements: ent(A.bloc("vetements"), 2, nc, true),
    nomsOs: A.tete.os, repos, mesures
  };
}

/* Chargement : memoire, puis Cache API (hors ligne), puis reseau. */
const CACHE = "cn-anatomie-v" + VERSION_CORPS;
const memoire = new Map();
const oublier = async (nom, base) => { try { await (await caches.open(CACHE)).delete(new URL(base + nom + ".bin?v=" + VERSION_CORPS, document.baseURI).href); } catch (e) { /* pas de cache : rien a oublier */ } };
/** Les corps d'une version precedente ne servent plus : place rendue au telephone. */
const menage = async () => { try { for (const c of await caches.keys()) if (c.startsWith("cn-anatomie-") && c !== CACHE) await caches.delete(c); } catch (e) { /* sans importance */ } };
async function octets(nom, base) {
  const url = new URL(base + nom + ".bin?v=" + VERSION_CORPS, document.baseURI).href;
  let cache = null;
  try { cache = await caches.open(CACHE); const r = await cache.match(url); if (r) return new Uint8Array(await r.arrayBuffer()); } catch (e) { cache = null; }
  const r = await fetch(url);
  if (!r.ok) throw new Error("corps 3D indisponible (" + r.status + ")");
  // Une page d'erreur ou la page d'accueil servie a la place du fichier ne doit jamais entrer en cache.
  const u8 = new Uint8Array(await r.arrayBuffer());
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) throw new Error("corps 3D illisible");
  if (cache) try { await cache.put(url, new Response(u8, { headers: { "Content-Type": "application/octet-stream" } })); } catch (e) { /* stockage plein : le corps reste en memoire */ }
  return u8;
}
export function chargerCorps(sexe, base = "anatomie/") {
  const nom = sexe === "femme" ? "femme" : "homme";
  if (!memoire.has(nom)) {
    // Fichier abime dans le cache : on le retire et on le redemande une fois.
    const lire = (f) => octets(f, base).then((u) => degzip(u).catch(async () => { await oublier(f, base); return degzip(await octets(f, base)); }));
    if (!memoire.size) menage();
    if (!memoire.has("maillage")) memoire.set("maillage", lire("maillage"));
    const p = Promise.all([memoire.get("maillage"), lire(nom)]).then(([m, c]) => assembler(m, c));
    memoire.set(nom, p);
    p.catch(() => { memoire.delete(nom); memoire.delete("maillage"); });
  }
  return memoire.get(nom);
}
