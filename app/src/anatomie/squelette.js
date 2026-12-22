/**
 * Cinematique du corps : une pose (quelques nombres) -> positions des
 * articulations et quaternions duaux des os.
 *
 * Repere : y vers le haut, z vers l'avant, x vers la GAUCHE du corps.
 * Unites : metres pour une hanche a 0,947 m. Le corps feminin est ramene a
 * cette hauteur de hanche : les mouvements s'ecrivent une seule fois.
 *
 * Pose (tout est interpolable) :
 *   b [x,y,z]      centre des hanches
 *   o [tangage, roulis, lacet]  bassin, degres ; tangage + = penche en avant
 *   d [lombaires, thorax]       flexion du dos, + = enrouler
 *   r torsion du buste (+ = vers la gauche), i inclinaison laterale (+ = droite)
 *   t [tangage, lacet] tete par rapport au thorax
 *   Jambes : p [x,y,z] appui au sol sous la cheville (x vers l'exterieur) → jambe resolue ;
 *            a angle du pied (+ = talon leve), y pointe vers l'exterieur, w ecart du genou
 *     ou     c [flexion, ecart, rotation] cuisse, g flexion du genou, a extension de cheville
 *   Bras   : m [x,y,z] centre de la prise (x vers l'exterieur) et k vers ou pointe le coude
 *     ou     e [flexion, ecart] bras, n flexion du coude, f vers ou se plie l'avant-bras
 *            pr pronation (0 = marteau, 90 = paume vers le bas, −90 = supination)
 *     ou     u direction du pouce (prise imposee par une barre) ; h direction des doigts (main a plat) ; s poing ferme 0..1
 *            l [elevation, avancee] omoplate en plus du rythme automatique
 *   Suffixe G ou D pour un seul cote (pG, mD…), sinon les deux en miroir.
 */
import { D, add, sub, mul, aller, dot, cross, len, dist, norm, mid, clamp, ortho, qAxe, qMul, qInv, qRot, qSlerp, qVers, qAxePlan, torsion } from "./vecteurs.js";

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
export const COTES = [["G", "L", 1], ["D", "R", -1]];
/** Direction d'un segment : flexion (0 bas, 90 devant, 180 haut) puis ecart vers l'exterieur. */
export const dir = (fl, ec, s) => { const f = fl * D, a = ec * D; return [s * Math.sin(a), -Math.cos(f) * Math.cos(a), Math.sin(f) * Math.cos(a)]; };
const cote = (v, s) => [v[0] * s, v[1], v[2]];

export const HANCHE = 0.94687;

/** Prepare un corps : positions au repos, longueurs, reperes de chaque segment. */
export function creerSquelette({ nomsOs, repos, mesures }) {
  const k = HANCHE / repos.Pelvis[1], P = {};
  for (const n in repos) P[n] = mul(repos[n], k);
  const m = Object.fromEntries(Object.entries(mesures).map(([c, v]) => [c, c === "paume" ? v : Array.isArray(v) ? mul(v, k) : v * k]));
  const S = { k, P, m, noms: nomsOs, idx: Object.fromEntries(nomsOs.map((n, i) => [n, i])), L: {}, R: {} };
  S.L = {
    bras: dist(P.UpperArm_L, P.ForeArm_L), avbras: dist(P.ForeArm_L, P.Hand_L), cuisse: dist(P.Thigh_L, P.Shin_L), tibia: dist(P.Shin_L, P.Foot_L),
    cheville: P.Foot_L[1], epaule: P.UpperArm_L[0], hanche: P.Thigh_L[0]
  };
  S.origineBuste = mid(P.UpperArm_L, P.UpperArm_R);
  for (const [c, o, s] of COTES) {
    const J = (n) => P[n + "_" + o];
    const u = norm(sub(J("ForeArm"), J("UpperArm"))), f = norm(sub(J("Hand"), J("ForeArm"))), h = norm(cross(u, f));
    const hd = norm(sub(J("Fingers_Proximal"), J("Hand"))), t0 = ortho(sub(J("Thumb"), J("Hand")), hd);
    let pn = cote(m.paume, s);
    const attendu = mul(cross(hd, t0), s);
    if (dot(pn, attendu) < 0) pn = mul(pn, -1);
    pn = ortho(pn, hd);
    const pouce = mul(cross(pn, hd), s);
    const cu = norm(sub(J("Shin"), J("Thigh"))), ti = norm(sub(J("Foot"), J("Shin")));
    const av = (n) => norm(cross(ortho(Z, n), n));
    S.R[c] = {
      u, f, h, hd, pn, pouce, cu, ti,
      iBras: qInv(qAxePlan(u, h)), iAv: qInv(qAxePlan(f, h)), iMain: qInv(qAxePlan(hd, pouce)),
      iCu: qInv(qAxePlan(cu, av(cu))), iTi: qInv(qAxePlan(ti, av(ti))),
      prise: add(mul(hd, 0.083), mul(pn, 0.036)),
      pivot: [0, -J("Foot")[1], 0.118]
    };
  }
  return S;
}

/** Valeur d'une cle pour un cote : pG l'emporte sur p. */
const cle = (o, k, c) => (o[k + c] !== undefined ? o[k + c] : o[k]);
export const DEBOUT = { b: [0, 0.945, 0], o: [0, 0, 0], d: [0, 0], r: 0, i: 0, t: [0, 0], p: [0.12, 0, -0.045], a: 0, y: 7, w: 0, e: [4, 11], n: 14, f: [0, 0, 1], s: 0.25, l: [0, 0] };

/** Articulation intermediaire d'une chaine a deux segments pliee vers `pole`. */
function deuxSegments(A, B, l1, l2, pole) {
  const v = sub(B, A), d0 = len(v), d = clamp(d0, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9995), n = mul(v, 1 / (d0 || 1));
  const k = ortho(pole, n), x = (l1 * l1 + d * d - l2 * l2) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const M = add(A, add(mul(n, x), mul(k, y))), F = aller(A, n, d);
  return { M, F, h: norm(cross(k, n)), manque: Math.abs(d0 - d) };
}

const NB = 20;
export function poser(S, pose0) {
  const o = pose0, { P, R, L, m } = S, q = {}, p = {};
  // ── Tronc
  const [ta, ro, la] = o.o;
  q.Pelvis = qMul(qMul(qAxe(Y, la), qAxe(X, ta)), qAxe(Z, ro));
  p.Pelvis = o.b;
  const suite = (n, parent, rot) => { p[n] = add(p[parent], qRot(q[parent], sub(P[n], P[parent]))); q[n] = rot ? qMul(q[parent], rot) : q[parent]; };
  suite("Spine_Lower", "Pelvis", qMul(qMul(qAxe(Y, o.r * 0.35), qAxe(X, o.d[0])), qAxe(Z, o.i * 0.5)));
  suite("Spine_Upper", "Spine_Lower", qMul(qMul(qAxe(Y, o.r * 0.65), qAxe(X, o.d[1])), qAxe(Z, o.i * 0.5)));
  suite("Neck", "Spine_Upper", qMul(qAxe(Y, o.t[1] * 0.45), qAxe(X, o.t[0] * 0.45)));
  suite("Head", "Neck", qMul(qAxe(Y, o.t[1] * 0.55), qAxe(X, o.t[0] * 0.55)));
  const QT = q.Spine_Upper;
  const buste = { q: QT, o: add(p.Spine_Upper, qRot(QT, sub(S.origineBuste, P.Spine_Upper))) };
  const J = { p, q, buste, prise: {}, pied: {}, manque: {}, angles: {} };
  J.versBuste = (v) => add(buste.o, qRot(QT, v));
  J.dirBuste = (v) => qRot(QT, v);

  for (const [c, cn, s] of COTES) {
    const r = R[c], nom = (n) => n + "_" + cn;
    // ── Jambe
    suite(nom("Thigh"), "Pelvis");
    const H = p[nom("Thigh")];
    let qPied, cu, ti, h;
    const pp = cle(o, "p", c), cc = cle(o, "c", c);
    if (pp && !(o["c" + c] !== undefined && o["p" + c] === undefined)) {
      const a = cle(o, "a", c) || 0, yaw = (cle(o, "y", c) || 0) * s, sol = cote(pp, s);
      qPied = qMul(qAxe(Y, yaw + (o.yp || 0)), qAxe(X, a));
      // Talon leve : le pied pivote sur l'avant-pied ; pointe levee : sur le talon ; sinon semelle fixe.
      const piv = o.plaque ? [0, 0, 0] : a > 0 || o.avantPied ? [0, 0, r.pivot[2]] : [0, 0, -0.045];
      const ch = add(sol, qRot(qAxe(Y, yaw + (o.yp || 0)), add(piv, qRot(qAxe(X, a), sub([0, L.cheville, 0], piv)))));
      const avant = qRot(qPied, Z), haut = qRot(qPied, Y), w = (cle(o, "w", c) || 0) * s;
      let pole = add(avant, mul(haut, o.plaque ? 0.35 : 0.6));
      if (o.genou) pole = cote(cle(o, "genou", c), s);
      if (w) pole = qRot(qAxe(norm(sub(ch, H)), -w), pole);
      const g = deuxSegments(H, ch, L.cuisse, L.tibia, pole);
      p[nom("Shin")] = g.M; p[nom("Foot")] = g.F; h = g.h; J.manque["pied" + c] = g.manque;
      cu = norm(sub(g.M, H)); ti = norm(sub(g.F, g.M));
    } else {
      const [fl, ec, rot] = cc, fg = cle(o, "g", c) || 0;
      cu = qRot(q.Pelvis, dir(fl, ec, s));
      // Axe du genou : perpendiculaire a la cuisse, dans le plan frontal du bassin, puis rotation de hanche.
      const lat = qRot(q.Pelvis, X);
      h = ortho(lat, cu); h = qRot(qAxe(cu, -(rot || 0) * s), h);
      ti = qRot(qAxe(h, fg), cu);
      p[nom("Shin")] = aller(H, cu, L.cuisse); p[nom("Foot")] = aller(p[nom("Shin")], ti, L.tibia);
      // Jambe libre : le genou plie juste assez pour que le pied ne traverse jamais le sol.
      for (let k = 0; k < 3; k++) {
        const C = p[nom("Foot")], qp = qMul(qAxe(h, cle(o, "a", c) || 0), qMul(qAxePlan(ti, h), r.iTi)), leve = Math.max(0.045 - C[1], -add(C, qRot(qp, [0, -L.cheville, 0]))[1], -add(C, qRot(qp, r.pivot))[1]);
        if (leve < 1e-4) break;
        const g = deuxSegments(H, add(C, [0, leve, 0]), L.cuisse, L.tibia, fg > 4 ? sub(p[nom("Shin")], H) : cross(h, cu));
        p[nom("Shin")] = g.M; p[nom("Foot")] = g.F; h = g.h; cu = norm(sub(g.M, H)); ti = norm(sub(g.F, g.M));
      }
    }
    const qCu = qMul(qAxePlan(cu, h), r.iCu), qTi = qMul(qAxePlan(ti, h), r.iTi);
    if (!qPied) qPied = qMul(qAxe(h, cle(o, "a", c) || 0), qTi);
    q[nom("Thigh")] = qCu; q[nom("Shin")] = qTi; q[nom("Foot")] = qPied;
    p[nom("CuisseHaut")] = H;
    const qSw = qMul(qVers(qRot(q.Pelvis, r.cu), cu), q.Pelvis);
    q[nom("CuisseHaut")] = qSlerp(qSw, qCu, 0.4);
    J.pied[c] = { q: qPied, cheville: p[nom("Foot")], sol: add(p[nom("Foot")], qRot(qPied, [0, -L.cheville, 0])), avant: add(p[nom("Foot")], qRot(qPied, r.pivot)), n: qRot(qPied, Y), z: qRot(qPied, Z) };
    J.angles["genou" + c] = Math.acos(clamp(dot(cu, ti), -1, 1)) / D;
    J.angles["hanche" + c] = Math.acos(clamp(dot(cu, qRot(q.Pelvis, [0, -1, 0])), -1, 1)) / D;

    // ── Bras : trois passes, car l'omoplate suit le bras et le poignet suit l'avant-bras
    const monde = !!(cle(o, "monde", c)), vd = (v) => (monde ? cote(v, s) : qRot(QT, cote(v, s)));
    const but = cle(o, "m", c), ee = cle(o, "e", c), ik = but && !(o["e" + c] !== undefined && o["m" + c] === undefined);
    const cible = ik ? (monde ? cote(but, s) : J.versBuste(cote(but, s))) : null;
    const lm = cle(o, "l", c) || [0, 0];
    const uv = cle(o, "u", c), hv = cle(o, "h", c);
    let u = ik ? norm(sub(cible, J.versBuste([s * L.epaule, 0, 0]))) : qRot(QT, dir(ee[0], ee[1], s)), f = u, hc, E, Wr, qMain, A;
    for (let it = 0; it < NB; it++) {
      // Rythme scapulo-humeral : la clavicule monte et avance avec le bras.
      const loc = qRot(qInv(QT), u), leve = Math.acos(clamp(-loc[1], -1, 1)) / D, av = loc[2];
      const el = clamp((leve - 40) * 0.29, 0, 37) + lm[0], pr = clamp(av * 14 * Math.sin(leve * D), -14, 16) + lm[1];
      const qc = qMul(qMul(QT, qAxe(Y, -s * pr)), qAxe(Z, s * el));
      suite(nom("Clavicle"), "Spine_Upper"); q[nom("Clavicle")] = qc;
      A = add(p[nom("Clavicle")], qRot(qc, sub(P[nom("UpperArm")], P[nom("Clavicle")])));
      p[nom("UpperArm")] = A;
      if (ik) {
        const g = deuxSegments(A, Wr || aller(cible, u, -0.09), L.bras, L.avbras, qRot(QT, cote(cle(o, "k", c), s)));
        E = g.M; hc = g.h; J.manque["main" + c] = g.manque;
        u = norm(sub(E, A)); f = norm(sub(g.F, E));
        if (it === NB - 1) Wr = g.F;
      } else {
        const pli = ortho(qRot(QT, cote(cle(o, "f", c), s)), u), n = (cle(o, "n", c) || 0) * D;
        hc = norm(cross(u, pli)); f = add(mul(u, Math.cos(n)), mul(pli, Math.sin(n)));
        E = aller(A, u, L.bras); Wr = aller(E, f, L.avbras);
      }
      // Main
      const qAv = qMul(qAxePlan(f, hc), r.iAv);
      if (hv) { const hm = norm(vd(hv)); qMain = qMul(qAxePlan(hm, vd(uv)), r.iMain); }
      else if (uv) { const g = norm(vd(uv)); qMain = qMul(qAxePlan(ortho(f, g), g), r.iMain); }
      else if (cle(o, "pr", c) !== undefined) { const a = cle(o, "pr", c) * D; qMain = qMul(qAxePlan(f, add(mul(cross(hc, f), Math.cos(a)), mul(hc, s * Math.sin(a)))), r.iMain); }
      else qMain = qMul(qAv, qVers(r.hd, norm(add(mul(r.f, 0.75), mul(r.hd, 0.25)))));
      if (ik && it < NB - 1) {
        // Point fixe amorti : main et omoplate dependent du poignet, et inversement.
        const w = sub(cible, qRot(qMain, r.prise));
        Wr = Wr && it > 1 ? aller(Wr, sub(w, Wr), 0.5) : w;
      }
    }
    p[nom("ForeArm")] = E; p[nom("Hand")] = Wr;
    const qBr = qMul(qAxePlan(u, hc), r.iBras), qAv = qMul(qAxePlan(f, hc), r.iAv), qc = q[nom("Clavicle")];
    q[nom("UpperArm")] = qBr; q[nom("ForeArm")] = qAv; q[nom("Hand")] = qMain;
    const sw = qMul(qVers(qRot(qc, r.u), u), qc), tb = torsion(qMul(qBr, qInv(sw)), u);
    p[nom("BrasHaut")] = A; q[nom("BrasHaut")] = qMul(qAxe(u, tb * 0.35), sw);
    // Pronation : l'avant-bras se vrille progressivement jusqu'au poignet.
    const hf = qRot(qMain, r.hd), droit = qMul(qVers(hf, f), qMain), tp = torsion(qMul(droit, qInv(qMul(qVers(qRot(qAv, r.hd), f), qAv))), f);
    p[nom("AvantBrasBas")] = E; q[nom("AvantBrasBas")] = qMul(qAxe(f, tp), qAv);
    J.angles["pronation" + c] = tp; J.angles["rotationBras" + c] = tb;
    J.angles["coude" + c] = Math.acos(clamp(dot(u, f), -1, 1)) / D;
    J.angles["poignet" + c] = Math.acos(clamp(dot(f, hf), -1, 1)) / D;
    // Doigts
    const serre = cle(o, "s", c) ?? 0.25, pouce = qRot(qMain, r.pouce), pn = qRot(qMain, r.pn), ax = norm(cross(hf, pn));
    // Pouce : ouvert au repos, il passe devant la barre et la referme quand le poing serre.
    const vPouce = (e) => norm(add(add(mul(hf, 0.64 + 0.10 * e), mul(pouce, 0.64 - 0.44 * e)), mul(pn, 0.41 + (e < 0 ? 0.9 : 0.11) * e)));
    suite(nom("Fingers_Proximal"), nom("Hand")); q[nom("Fingers_Proximal")] = qMul(qAxe(ax, 72 * serre), qMain);
    suite(nom("Fingers_Distal"), nom("Fingers_Proximal")); q[nom("Fingers_Distal")] = qMul(qAxe(ax, (serre < 0 ? 100 : 150) * serre), qMain);
    suite(nom("Thumb"), nom("Hand")); q[nom("Thumb")] = qMul(qVers(vPouce(0), vPouce(serre)), qMain);
    if (ik) J.manque["main" + c] = dist(add(Wr, qRot(qMain, r.prise)), cible);
    J.prise[c] = { p: add(Wr, qRot(qMain, r.prise)), axe: pouce, h: hf, n: pn, cible, poignet: cible && sub(cible, qRot(qMain, r.prise)) };
  }
  J.pose = o;
  return J;
}

/** Quaternions duaux (8 nombres par os) pour le nuanceur ; positions du maillage en unites d'origine. */
export function palette(S, J, sortie = new Float32Array(8 * 32)) {
  S.noms.forEach((n, i) => {
    const src = n.replace("BrasHaut", "UpperArm").replace("AvantBrasBas", "ForeArm").replace("CuisseHaut", "Thigh");
    const q = J.q[n], t = sub(J.p[n], qRot(q, S.P[src]));
    const d = qMul([t[0] * 0.5, t[1] * 0.5, t[2] * 0.5, 0], q);
    sortie.set(q, 8 * i); sortie.set(d, 8 * i + 4);
  });
  return sortie;
}

/* ───────────── Centre de gravite (Dempster, repris par Winter) ───────────── */
const SEG = [["Pelvis", "Neck", 0.497, 0.5], ["Neck", "Head", 0.081, 1.4]].concat(...["L", "R"].map((c) => [["UpperArm_" + c, "ForeArm_" + c, 0.028, 0.436], ["ForeArm_" + c, "Hand_" + c, 0.022, 0.6], ["Thigh_" + c, "Shin_" + c, 0.1, 0.433], ["Shin_" + c, "Foot_" + c, 0.0465, 0.433], ["Foot_" + c, "Foot_" + c, 0.0145, 0]]));
export function centreGravite(J, charge = 0, ou = null) {
  let c = [0, 0, 0], t = 0;
  for (const [a, b, ms, f] of SEG) { c = aller(c, aller(J.p[a], sub(J.p[b], J.p[a]), f), ms); t += ms; }
  if (charge) { const pt = ou || mid(J.prise.G.p, J.prise.D.p); c = aller(c, pt, charge); t += charge; }
  return mul(c, 1 / t);
}

/* ───────────── Interpolation des poses ───────────── */
export function melanger(a, b, t) {
  const o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k] !== undefined ? a[k] : b[k], y = b[k] !== undefined ? b[k] : a[k];
    if (typeof x === "number" && typeof y === "number") o[k] = x + (y - x) * t;
    else if (Array.isArray(x) && Array.isArray(y)) o[k] = x.map((v, i) => v + (y[i] - v) * t);
    else o[k] = t < 0.5 ? x : y;
  }
  return o;
}
