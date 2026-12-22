// Banc d'essai 3D : ce module tourne dans le navigateur, servi par anatomie-serveur.mjs.
import { chargerCorps } from "/src/anatomie/corps.js";
import { creerMoteur } from "/src/anatomie/moteur.js";
const cv = document.getElementById("c"); let M, corpsCourant;
window.init = async (w, h, sexe, base) => { cv.style.width = w + "px"; cv.style.height = h + "px"; M = M || creerMoteur(cv, { conserver: true }); M.redimensionner(w, h, 1); const c = await chargerCorps(sexe, base || "/public/anatomie/"); M.poserCorps(c); corpsCourant = c; return c.groupes; };
window.statique = (opt) => { M.cibler(opt.p || [], opt.s || [], opt.bra); const os = new Float32Array(64 * 4); for (let i = 0; i < 32; i++) os[8 * i + 3] = 1; M.dessiner({ os, camera: { lacet: opt.lacet || 0, tangage: opt.tangage ?? 6, distance: opt.d || 4.4, cible: opt.cible || [0, 0.9, 0], champ: opt.champ }, debug: opt.debug || 0 }); };

/* Planches : chaque mouvement sur une ligne, 3 instants × 2 vues. */
import { creerSquelette, palette } from "/src/anatomie/squelette.js";
import { preparer, etat, objets, camera, instants } from "/src/anatomie/animation.js";
import { activite, preparerActivation } from "/src/anatomie/activation.js";
import { mouvementPour, musclesDe } from "/src/anatomie/correspondance.js";
let S;
window.planche = (ids, w, h, { vues = null, temps = null, sexe = "homme", zoom = 1, suivre = "" } = {}) => {
  S = creerSquelette(corpsCourant);
  const out = document.createElement("canvas"), n = temps ? temps.length : 3; out.width = w * n * (vues ? vues.length : 2); out.height = h * ids.length; const g = out.getContext("2d"); g.font = "14px sans-serif"; g.fillStyle = "#fff";
  M.redimensionner(w, h, 1);
  ids.forEach((id, l) => {
    const A = preparer(S, id), X = preparerActivation(A, (t) => etat(A, t)), mu = musclesDe(id); M.cibler(mu[0], mu[1], sexe === "femme");
    const V = vues || [A.lacet, Math.abs(A.lacet) > 60 && Math.abs(A.lacet) < 120 ? 20 : A.lacet > 100 || A.lacet < -100 ? 90 : 90];
    const T = temps ? temps.map((x) => x * A.duree) : instants(A);
    V.forEach((lac, v) => T.forEach((t, k) => { const J = etat(A, t), cam = camera(A, lac, A.tangage, w / h); cam.distance /= zoom; if (suivre) cam.cible = suivre === "main" ? (J.prise.L || J.prise.G).p : J.p[suivre]; M.dessiner({ os: palette(S, J), objets: objets(A, J, t), camera: cam, activite: activite(X, J, t) }); g.drawImage(cv, (v * n + k) * w, l * h, w, h); }));
    g.fillText(id, 6, l * h + 16);
  });
  return out.toDataURL("image/jpeg", 0.85);
};
/* Part du corps et des muscles principaux visibles, avec et sans materiel, a chaque phase. Un pixel = un comptage exact (debug 2). */
window.mesurer = (id, vues, sexe = "homme", c = 96) => {
  S = creerSquelette(corpsCourant); M.redimensionner(c, c, 1);
  const A = preparer(S, id), mu = musclesDe(id), T = instants(A), gl = M.gl, px = new Uint8Array(4 * c * c); M.cibler(mu[0], mu[1], sexe === "femme");
  // Un seul cote travaille : lui seul compte.
  const X = preparerActivation(A, (t) => etat(A, t)), b = X.fixe[X.membres[0]] || 0, cotes = [b < 0 ? 0 : 1, b > 0 ? 0 : 1, 1, 1];
  const E = T.map((t) => { const J = etat(A, t); return { os: palette(S, J), ob: objets(A, J, t) }; });
  const compte = (os, objets, camera) => { M.dessiner({ os, objets, camera, activite: cotes, debug: 2 }); gl.readPixels(0, 0, c, c, gl.RGBA, gl.UNSIGNED_BYTE, px); let p = 0, b = 0; for (let i = 0; i < px.length; i += 4) { const r = px[i], v = px[i + 1], l = px[i + 2]; if (r === 255 && !v && !l) { p++; b++; } else if ((!r && v === 255 && !l) || (r === 255 && !v && l === 255)) b++; } return [p, b]; };
  return { depart: [A.lacet, A.tangage], vues: (vues || [[A.lacet, A.tangage]]).map(([l, t]) => { const cam = camera(A, l, t, 1); return { l, t, m: E.map((e) => [...compte(e.os, [], cam), ...compte(e.os, e.ob, cam)]) }; }) };
};
/* Videos : la scene du composant, plein cadre, titre en haut et muscles en bas. */
let V;
window.preparerVideo = async (m, titre, muscles, sexe, w, h) => {
  S = creerSquelette(corpsCourant); M.redimensionner(w, h, 1); M.cibler(m.principaux, m.secondaires, sexe === "femme");
  const out = document.createElement("canvas"); out.width = w; out.height = h;
  const A = preparer(S, m.id); V = { A, X: preparerActivation(A, (t) => etat(A, t)), titre, muscles, w, h, out, g: out.getContext("2d") };
  return V.A.duree;
};
window.imageVideo = (t) => {
  const { A, g, w, h } = V, utile = h - 330, J = etat(A, t), cam = camera(A, A.lacet, A.tangage, w / utile);
  cam.champ = (2 * Math.atan((Math.tan((cam.champ * Math.PI) / 360) * h) / utile) * 180) / Math.PI;
  M.dessiner({ os: palette(S, J), objets: objets(A, J, t), camera: cam, activite: activite(V.X, J, t) }); g.drawImage(cv, 0, 0, w, h);
  for (const [y, k] of [[0, 1], [h - 190, -1]]) { const d = g.createLinearGradient(0, y, 0, y + 190); d.addColorStop(k > 0 ? 0.55 : 0.45, "rgba(11,11,12,0.92)"); d.addColorStop(k > 0 ? 1 : 0, "rgba(11,11,12,0)"); g.fillStyle = d; g.fillRect(0, y, w, 190); }
  const ligne = (s, y, t, gras, x = w / 2) => { g.textAlign = "center"; g.textBaseline = "middle"; do g.font = `${gras} ${t}px "Liberation Sans", Arial, sans-serif`; while (g.measureText(s).width > w - 100 && (t -= 2)); g.fillText(s, x, y); return g.measureText(s).width; };
  g.fillStyle = "#F5F5F2"; ligne(V.titre, 78, 64, 700);
  const l = ligne("Muscles ciblés : " + V.muscles, h - 72, 44, 600, w / 2 + 18); g.fillStyle = "#EB1F22"; g.beginPath(); g.arc(w / 2 - l / 2 - 14, h - 73, 13, 0, 7); g.fill();
  return out_(V.out);
};
const out_ = (c) => c.toDataURL("image/jpeg", 0.95);
window.pret = true;
