/**
 * Mouvements des machines et barres rencontrees en club (22 decembre 2026) :
 * Technogym, Matrix, Panatta, gym80, Hammer Strength, Eleiko. Un mouvement
 * par geste distinct ; les noms de modeles sont dans lib/machines-marques.js.
 * Memes regles et memes reperes que mouvements.js, qui appelle ce fichier.
 */
import { add, sub, aller, mid, norm, lerp, D, qAxe, qRot } from "./vecteurs.js";
import {
  C, cyl, sph, boite, disque, tube, arc, barre, barreMains, barreEZ, barreCable, cable, elastique, dossier, appuiPoitrine, siege, banc, rouleau, caisse, levier, montant, rails, tapisSol
} from "./materiel.js";

export function ajouterMarques(M, { P, tirer, descendre, tenir, couche, PIEDS, DEB, HAUT }) {
  const cotes = (f) => [1, -1].flatMap((s) => f(s, s > 0 ? "G" : "D", s > 0 ? "L" : "R"));
  const poignee = (pr, l = 0.075) => cyl(aller(pr.p, pr.axe, l), aller(pr.p, pr.axe, -l), 0.0165, C.mousse);
  /** Deux bras de levier independants, un pivot et un disque par cote. */
  const bras = (J, x, y, z, { coude, charge = true, pose = true } = {}) => cotes((s, c) => { const pr = J.prise[c], pv = [s * x, y, z]; return [...levier(pr, pv, { coude: coude ? coude(pr, s) : null }), ...(pose ? montant([s * x, 0, z], y + 0.05) : []), ...(charge ? [disque([s * (x + 0.075), y, z], [1, 0, 0], 0.17, 0.05)] : [])]; });
  /** Reprend les poses d'un mouvement en les corrigeant. */
  const depuis = (id, corr, o = {}) => ({ ...M[id], cles: M[id].cles.map((c, i) => ({ ...c, p: P(c.p, typeof corr === "function" ? corr(c.p, i) : corr) })), ...o });
  const COTE1 = "Pousse", LR = "Reviens en 2 secondes", LRD = "Redescends en 2 secondes";
  const epaulieres = (J) => [1, -1].map((s) => boite(J.versBuste([s * 0.140, 0.115, 0]), J.buste.q, [0.10, 0.07, 0.24], C.mousse, 0.025));
  const POIG = { m: [0.25, 0.03, 0.245], k: [0.45, -1, 0], u: [0, 1, 0.2], s: 1, monde: false };
  const versPoignees = (J) => cotes((s, c) => [poignee(J.prise[c]), ...tube([J.versBuste([s * 0.19, 0.115, 0.10]), aller(J.prise[c].p, J.prise[c].axe, 0.075)], 0.0155)]);

  /* ═════════ POUSSER ═════════ */
  {
    const as = { b: [0, 0.53, 0], p: [0.20, 0, 0.38], y: 14, o: [-10, 0, 0], d: [0, 0], t: [6, 0], s: 1, l: [-2, -6], u: [0, 1, 0] };
    const ec = (a, b, vue) => ({ ...tirer(P(as, { e: a, n: 20, f: [0, 0, 1] }), P(as, { e: b, n: 24, f: [-1, 0, 0.2] }), "Rapproche les mains", "Ouvre en 2 secondes"), vue,
      mat: (J, S) => [...siege(J), dossier(J, S, { bas: -0.42, haut: 0.10 }), ...bras(J, 0.30, 0.86, -0.34, { coude: (pr, s) => [pr.p[0] + s * 0.04, Math.max(0.80, pr.p[1] - 0.26), pr.p[2] - 0.02] })] });
    M["ecarte-convergent"] = ec([84, 76], [84, 8], [24, 14]);
    M["ecarte-convergent-haut"] = ec([52, 68], [112, 6], [24, 12]);
    M["ecarte-convergent-bas"] = ec([96, 72], [54, 8], [24, 14]);
    const DEC = { angle: -106, y: 0.66, basY: -0.17, basZ: 0.150 };
    M["dev-decline-barre"] = { ...descendre(...couche(-106, DEC), "Descends vers la poitrine", "Pousse"), vue: [60, 14], mat: (J, S) => [...banc(J, S), ...barreMains(J), ...rouleau(add(mid(J.p.Shin_L, J.p.Shin_R), [0, -0.05, -0.085]), 0.2, 0.045)] };
    const db = P(DEB, { p: [0.13, 0, -0.06], o: [2, 0, 0], d: [0, -3], t: [-2, 0], s: 1, u: [0, 0, -1], k: [0.45, -1, 0.35] });
    M["viking-press"] = { ...tirer(P(db, { b: [0, 0.915, -0.07], m: [0.25, 0.05, 0.19] }), P(db, { m: [0.24, 0.60, 0.13] }), "Pousse au-dessus de la tête", LRD), vue: [48, 8],
      mat: (J) => cotes((s, c) => { const q = J.prise[c], pv = [s * 0.36, 0.95, 1.35], a = [s * 0.36, q.p[1] - 0.02, q.p[2] + 0.12]; return [poignee(q), ...tube([aller(q.p, q.axe, -0.075), a, pv], 0.02, C.cadre), disque(add(lerp(a, pv, 0.18), [s * 0.06, 0, 0]), [1, 0, 0], 0.18, 0.05), ...montant(pv, 1.0)]; }) };
  }

  /* ═════════ TIRER ═════════ */
  {
    const rm = { b: [0, 0.54, 0], p: [0.20, 0, 0.20], y: 12, o: [6, 0, 0], d: [0, 0], t: [-4, 0], s: 1 };
    const row = (m1, m2, o, pv, vue, coude, lib = "Tire les coudes vers l'arrière") => ({ ...tirer(P(rm, { m: m1, ...o }), P(rm, { m: m2, ...o, l: [-4, -11] }), lib, LR), vue,
      mat: (J, S) => [...siege(J), appuiPoitrine(J, S, { bas: -0.38, haut: -0.04 }), ...montant([0, 0, pv[2]], 1.1), boite([0, 0.92, (0.24 + pv[2]) / 2], null, [0.06, 0.06, pv[2] - 0.24], C.cadre), ...bras(J, ...pv, { coude })] });
    M["tirage-haut-convergent"] = row([0.24, 0.34, 0.45], [0.27, -0.10, 0.17], { k: [0.7, -0.9, -0.5], u: [-1, 0.35, 0] }, [0.32, 1.72, 0.80], [136, 12], null, "Tire vers le haut du ventre");
    M["tirage-bas-convergent"] = row([0.17, -0.32, 0.46], [0.22, -0.30, 0.11], { k: [0.35, -0.3, -1], u: [0, 1, 0.3] }, [0.32, 1.42, 0.72], [136, 12], (pr, s) => [s * 0.32, pr.p[1] + 0.12, pr.p[2] + 0.10], "Tire les coudes vers les hanches");
    M["tirage-supination-convergent"] = row([0.20, 0.26, 0.49], [0.21, -0.24, 0.16], { k: [0.2, -1, -0.6], u: [1, 0, 0] }, [0.32, 1.72, 0.78], [132, 12], (pr, s) => [s * 0.32, pr.p[1] + 0.03, pr.p[2] + 0.10], "Tire vers le nombril, paumes en haut");
    M["tirage-vertical-large-convergent"] = depuis("tirage-vertical-convergent", (p, i) => (i ? { m: [0.43, 0.0, 0.14], k: [1, -0.8, -0.1] } : { m: [0.47, 0.52, 0.08], k: [1, -0.8, -0.1] }));
    // Seal row : a plat ventre sur un banc haut, la barre part du sol libre.
    { const sr = P({ b: [0, 0.98, -0.30], o: [90, 0, 0], d: [-2, -4], t: [-14, 0], c: [2, 5, 0], g: 6, a: 40, s: 1, u: [-1, 0, 0], k: [0.8, -0.3, -1] }), h = HAUT(90);
      M["seal-row"] = { ...tirer(P(sr, { m: [0.33, 0, -h[2] * 0.56] }), P(sr, { m: [0.33, -0.20, 0.235], l: [-2, -11] }), "Tire la barre sous le banc", LRD), vue: [126, 10],
        mat: (J) => [boite([0, 0.838, 0.0], null, [0.26, 0.055, 1.14], C.mousse, 0.022), ...[-0.46, 0.10].flatMap((z) => [boite([0, 0.40, z], null, [0.07, 0.80, 0.07], C.cadre, 0.012), boite([0, 0.02, z], null, [0.5, 0.04, 0.08], C.cadre, 0.012)]), ...barreMains(J, { rayon: 0.19 })] }; }
    // T-bar avec appui poitrine.
    M["t-bar-appui"] = depuis("rowing-appui", (p, i) => ({ u: [-1, 0, 0], k: [0.9, -0.4, -1], m: [0.27, p.m[1], i ? 0.185 : p.m[2]] }), { vue: [130, 14],
      mat: (J, S) => { const m = mid(J.prise.G.p, J.prise.D.p), pv = [0, 0.10, 1.05], v = norm(sub(pv, m)), x = aller(m, v, 0.20), a = J.versBuste([0, -0.05, S.m.torse + 0.03]), b = J.versBuste([0, -0.44, S.m.torse + 0.02]); return [appuiPoitrine(J, S, { bas: -0.46, haut: -0.03 }), ...tube([a, [0, 0.03, a[2] + 0.05]], 0.03, C.cadre), ...tube([b, [0, 0.03, b[2] + 0.05]], 0.03, C.cadre), boite([0, 0.03, 0.0], null, [0.10, 0.06, 1.9], C.cadre, 0.012), boite([0, 0.03, -0.74], null, [0.6, 0.06, 0.34], C.cadre, 0.012), cyl(add(m, [0.40, 0, 0]), add(m, [-0.40, 0, 0]), 0.0155), ...cotes((s) => tube([add(m, [s * 0.16, 0, 0]), add(x, [s * 0.16, 0, 0]), [s * 0.16, pv[1], pv[2]]], 0.018, C.cadre)), ...cotes((s) => [cyl(add(x, [s * 0.16, 0, 0]), add(x, [s * 0.34, 0, 0]), 0.02), disque(add(x, [s * 0.25, 0, 0]), [1, 0, 0], 0.17, 0.05), disque(add(x, [s * 0.30, 0, 0]), [1, 0, 0], 0.13, 0.035)]), cyl([0.2, pv[1], pv[2]], [-0.2, pv[1], pv[2]], 0.03, C.cadre)]; } });
    // Rowing aux sangles : le corps pivote sur les talons, gaine.
    { const L = 0.872 + 0.459, base = (hs) => { const th = Math.asin((hs - 0.075) / L); return { b: [0, 0.075 + 0.872 * Math.sin(th), -0.872 * Math.cos(th)], o: [-90 + th / D, 0, 0], p: [0.10, 0, 0], a: -30, y: 6, d: [0, 0], t: [10, 0] }; };
      const h = { monde: true, u: [0, 0.75, -0.7], k: [0.4, -0.6, -1], s: 1 }, q = [0.12, 2.35, 0.30];
      M["rowing-sangles"] = { ...tirer(P(base(0.86), h, { m: [0.15, 1.24, -0.70] }), P(base(1.10), h, { m: [0.21, 1.22, -0.70], l: [-2, -10] }), "Tire la poitrine vers les poignées", LRD), vue: [112, 8],
        mat: (J) => [...cotes((s, c) => { const pr = J.prise[c], loin = [s * q[0], q[1], q[2]], v = norm(sub(loin, pr.p)), n = aller(pr.p, v, 0.13); return [poignee(pr, 0.062), cyl(aller(pr.p, pr.axe, 0.06), n, 0.005, C.or), cyl(aller(pr.p, pr.axe, -0.06), n, 0.005, C.or), cyl(n, loin, 0.007, C.or)]; }), cyl([0.75, 2.36, q[2]], [-0.75, 2.36, q[2]], 0.022), ...cotes((s) => montant([s * 0.75, 0, q[2]], 2.40))] }; }
    M["tractions-supination"] = depuis("tractions", (p) => ({ m: [0.19, p.m[1], p.m[2]], u: [1, 0, 0], k: [0.2, -1, 0.1] }));
    M["tractions-neutre"] = depuis("tractions", (p) => ({ m: [0.26, p.m[1], p.m[2]], u: [0, 0, -1], k: [0.45, -1, 0] }), { mat: (J) => [...M["tractions"].mat(J).map((o) => o), ...[1, -1].map((s) => cyl([s * 0.26, J.prise.G.p[1], 0.11], [s * 0.26, J.prise.G.p[1], -0.11], 0.0165, C.mousse)), ...[1, -1].flatMap((s) => [0.11, -0.11].map((z) => cyl([s * 0.26, J.prise.G.p[1], z], [s * 0.26, J.prise.G.p[1], 0], 0.0165))) ] });
    { const a = P({ b: [0, 0.54, 0], p: [0.12, 0, 0.40], y: 6, o: [-3, 0, 0], d: [0, 0], t: [0, 0], s: 1, u: [0, 0, 1], k: [0.4, 0, -1] });
      M["shrug-assis"] = { ...tirer(P(a, { m: [0.30, -0.555, 0.02] }), P(a, { m: [0.30, -0.470, 0.02], l: [24, -3] }), "Hausse les épaules", "Relâche en 2 secondes", { aller: 0.9, retour: 1.6, pause: 0.7 }), vue: [146, 8],
        mat: (J, S) => [...siege(J), dossier(J, S, { bas: -0.42, haut: -0.10, large: 0.24 }), ...bras(J, 0.42, 0.52, -0.72, { coude: (pr, s) => [s * 0.42, pr.p[1], pr.p[2] - 0.16], charge: false }), ...cotes((s, c) => [disque([s * 0.49, J.prise[c].p[1], J.prise[c].p[2] - 0.16], [1, 0, 0], 0.17, 0.05)])] }; }
  }

  /* ═════════ BRAS, AVANT-BRAS, COU ═════════ */
  {
    const pupitre = (J) => { const a = mid(J.p.UpperArm_L, J.p.UpperArm_R), b = mid(J.p.ForeArm_L, J.p.ForeArm_R), v = norm(sub(b, a)), n = norm([0, -v[2], v[1]]), q = qAxe([1, 0, 0], Math.atan2(-v[1], v[2]) / D), m = aller(aller(a, v, 0.19), n, n[1] < 0 ? 0.075 : -0.075); return { b, pieces: [...siege(J), boite(m, q, [0.52, 0.05, 0.24], C.mousse, 0.02), cyl(m, [0, 0.03, m[2] + 0.12], 0.035, C.cadre)] }; };
    M["curl-pupitre"] = { ...M["curl-machine"], mat: (J) => [...pupitre(J).pieces, ...barreEZ(J)] };
    { const [a, b] = M["curl-machine"].cles.map((c) => c.p), N = P(a, { nG: a.n, nD: a.n });
      M["curl-pupitre-alterne"] = { cles: [{ p: N, d: 1.7, h: 0.15, l: LRD }, { p: P(N, { nG: b.n }), d: 1.0, h: 0.3, l: "Plie un bras" }, { p: N, d: 1.7, h: 0.15, l: LRD }, { p: P(N, { nD: b.n }), d: 1.0, h: 0.3, l: "Plie l'autre bras" }], vue: M["curl-machine"].vue,
        mat: (J) => { const q = pupitre(J); return [...q.pieces, ...cotes((s, c, o) => { const e = J.p["ForeArm_" + o], x = s * 0.33, pr = J.prise[c]; return [poignee(pr), ...tube([aller(pr.p, [s, 0, 0], 0.06), [x, pr.p[1], pr.p[2]], [x, e[1], e[2]]], 0.016, C.cadre), disque([s * 0.38, pr.p[1], pr.p[2]], [1, 0, 0], 0.11, 0.04)]; }), cyl([0.33, q.b[1], q.b[2]], [-0.33, q.b[1], q.b[2]], 0.02, C.cadre)]; } }; }
    { const as = { b: [0, 0.54, 0], p: [0.20, 0, 0.36], y: 14, o: [-4, 0, 0], d: [0, 0], t: [2, 0], s: 1, f: [0, 0.35, -1], u: [-0.35, 0, -1] };
      M["triceps-nuque-machine"] = { ...tirer(P(as, { e: [128, 6], n: 112 }), P(as, { e: [122, 6], n: 12 }), "Tends les bras", LR), vue: [116, 10],
        mat: (J, S) => [...siege(J), dossier(J, S, { bas: -0.42, haut: -0.06 }), ...cotes((s, c, o) => { const e = J.p["ForeArm_" + o], h = J.p["UpperArm_" + o], x = s * 0.34, pr = J.prise[c], v = norm(sub(e, h)); return [poignee(pr), ...tube([aller(pr.p, pr.axe, 0.075), [x, pr.p[1], pr.p[2]], [x, e[1], e[2]]], 0.016, C.cadre), boite(aller(aller(h, v, 0.21), norm([0, -v[2], v[1]]), v[2] > 0 ? 0.075 : -0.075), qAxe([1, 0, 0], Math.atan2(-v[1], v[2]) / D), [0.13, 0.04, 0.16], C.mousse, 0.018), ...tube([[x, e[1], e[2]], [x, e[1] - 0.10, 0.62], [x, 0.03, 0.62]], 0.022, C.cadre)]; }), cyl([0.34, 0.9, 0.62], [-0.34, 0.9, 0.62], 0.022, C.cadre)] }; }
    // Poignets : avant-bras poses sur les cuisses, seule la main bouge.
    { const W = [0.135, 0.665, 0.42], pose = (f) => { const hd = [0, Math.sin(f * D), Math.cos(f * D)], pn = [0, Math.cos(f * D), -Math.sin(f * D)]; return { b: [0, 0.54, 0], p: [0.14, 0, 0.36], y: 4, o: [34, 0, 0], d: [4, 6], t: [-4, 0], monde: true, h: hd, u: [1, 0, 0], k: [0.35, -1, -0.8], s: 0.95, m: [0, 1, 2].map((i) => W[i] + hd[i] * 0.083 + pn[i] * 0.036) }; };
      M["flexion-poignets"] = { ...tirer(pose(-52), pose(38), "Enroule les poignets", LRD), vue: [58, 12], mat: (J) => [...siege(J, { avant: 0.18 }), ...barre(J.prise.G.p, J.prise.D.p, { rayon: 0.115, demi: 0.55, ouverture: 0.36 })] }; }
    { const c = { b: [0, 0.54, 0], p: [0.16, 0, 0.36], y: 8, o: [-2, 0, 0], d: [0, 0], s: 1, m: [0.24, -0.36, 0.34], u: [0, 1, 0.2], k: [0.6, -0.4, -1] };
      const tete = (t1, t2, devant, l) => ({ ...tirer(P(c, { t: [t1, 0] }), P(c, { t: [t2, 0] }), l, LR, { aller: 1.4, retour: 2.4 }), vue: [devant ? 62 : 118, 8],
        mat: (J, S) => { const q = J.q.Head, h = add(J.p.Head, qRot(q, [0, devant ? 0.115 : 0.105, devant ? 0.155 : -0.125])), pv = [0.24, J.p.Neck[1] + 0.02, J.p.Neck[2]]; return [...siege(J), devant ? dossier(J, S, { bas: -0.42, haut: -0.04 }) : appuiPoitrine(J, S, { bas: -0.36, haut: -0.06 }), boite(h, q, [0.17, 0.10, 0.045], C.mousse, 0.02), ...tube([h, add(h, qRot(q, [0.24, 0, devant ? 0.03 : -0.03])), pv], 0.017, C.cadre), ...tube([pv, [0.40, pv[1], pv[2]], [0.40, 0.03, pv[2]]], 0.025, C.cadre), ...cotes((s, k) => [poignee(J.prise[k]), ...tube([aller(J.prise[k].p, J.prise[k].axe, -0.075), [s * 0.24, 0.03, J.prise[k].p[2]]], 0.014, C.cadre)])]; } });
      M["cou-flexion"] = tete(-26, 30, true, "Baisse le menton vers la poitrine");
      M["cou-extension"] = tete(32, -24, false, "Pousse la tête vers l'arrière"); }
  }

  /* ═════════ JAMBES : pousser ═════════ */
  {
    const pl = { p: [0.17, 0.10, 0.0], y: 16, ...POIG, d: [0, 0] };
    const plateau = (z) => boite([0, 0.055, z], null, [0.76, 0.09, 0.52], C.cadre, 0.012);
    M["v-squat-inverse"] = { ...descendre(P(pl, { b: [0, 1.015, -0.06], o: [10, 0, 0], t: [-4, 0] }), P(pl, { b: [0, 0.56, -0.33], o: [34, 0, 0], t: [-14, 0] }), "Descends en 2 secondes", "Pousse la plateforme"), vue: [128, 10],
      mat: (J, S) => [appuiPoitrine(J, S, { bas: -0.42, haut: 0.0, large: 0.28 }), ...epaulieres(J), ...versPoignees(J), plateau(0.02), ...cotes((s) => { const a = J.versBuste([s * 0.20, 0.06, 0.22]), pv = [s * 0.32, 0.72, 1.15]; return [...tube([J.versBuste([s * 0.10, -0.10, 0.20]), a, pv], 0.022, C.cadre), ...montant(pv, 0.76), disque(add(lerp(a, pv, 0.12), [s * 0.14, 0, 0]), [1, 0, 0], 0.19, 0.05)]; })] };
    M["squat-levier"] = { ...descendre(P(pl, { p: [0.18, 0.02, -0.03], b: [0, 0.945, -0.05], o: [4, 0, 0], t: [-2, 0] }), P(pl, { p: [0.18, 0.02, -0.03], b: [0, 0.47, -0.27], o: [28, 0, 0], t: [-10, 0] }), "Descends en 2 secondes", "Pousse le sol"), vue: [50, 10],
      mat: (J) => [...epaulieres(J), ...versPoignees(J), boite([0, 0.01, 0.02], null, [0.86, 0.02, 0.60], C.cadre, 0.01), ...cotes((s) => { const a = J.versBuste([s * 0.24, 0.13, 0.10]), pv = [s * 0.40, 0.62, 1.30]; return [...tube([J.versBuste([s * 0.14, 0.14, 0]), a, pv], 0.022, C.cadre), ...montant(pv, 0.66), disque(add(lerp(a, pv, 0.15), [s * 0.10, 0, 0]), [1, 0, 0], 0.19, 0.05)]; })] };
    { const d = { b: [0, 0.27, 0], o: [-92, 0, 0], d: [2, 0], t: [8, 0], y: 8, plaque: true, a: -180, genou: [0.30, 0.2, -1], m: [0.27, -0.40, 0.02], u: [0, 1, 0], k: [0.5, 0, -1], s: 1 };
      M["presse-verticale"] = { ...descendre(P(d, { p: [0.155, 1.17, 0.10] }), P(d, { p: [0.155, 0.80, 0.06] }), "Descends en 2 secondes", "Pousse sans verrouiller"), vue: [74, 12],
        mat: (J, S) => { const y = J.pied.G.sol[1] + 0.03; return [dossier(J, S, { bas: -0.52, haut: 0.18, large: 0.36, e: 0.07 }), boite([0, 0.05, -0.15], null, [0.44, 0.10, 0.9], C.cadre, 0.012), boite([0, y, 0.08], null, [0.62, 0.05, 0.42], C.cadre, 0.012), ...cotes((s, c) => [cyl([s * 0.40, 0.03, 0.10], [s * 0.40, 1.75, 0.10], 0.02), boite([s * 0.40, 0.02, 0.10], null, [0.10, 0.04, 0.8], C.cadre), cyl([s * 0.30, y, 0.10], [s * 0.60, y, 0.10], 0.022), disque([s * 0.50, y, 0.10], [1, 0, 0], 0.19, 0.05), poignee(J.prise[c])]), cyl([0.40, 1.75, 0.10], [-0.40, 1.75, 0.10], 0.025, C.cadre)]; } }; }
    { const o = M["presse-inclinee"];
      M["presse-inclinee-unilaterale"] = { ...depuis("presse-inclinee", (p) => ({ pG: p.p, aG: p.a, genouG: p.genou, pD: [0.24, 0, 0.44], aD: 0, genouD: [0.2, 1, 0.6], yD: 10 })), mat: (J, S) => o.mat({ ...J, pied: { G: J.pied.G, D: { ...J.pied.G, sol: [-J.pied.G.sol[0], J.pied.G.sol[1], J.pied.G.sol[2]] } } }, S) }; }
    M["squat-safety"] = depuis("squat-barre", { m: [0.135, 0.0, 0.225], u: [0, -0.35, -1], k: [0.35, -1, 0], s: 1 }, { vue: [46, 10], mat: (J) => [...M["squat-barre"].mat(J), ...cotes((s, c) => { const h = J.versBuste([s * 0.135, 0.085, -0.09]), pr = J.prise[c]; return [cyl(h, J.versBuste([s * 0.135, 0.095, 0.10]), 0.034, C.mousse), ...tube([J.versBuste([s * 0.135, 0.095, 0.10]), aller(pr.p, pr.axe, 0.075)], 0.015), poignee(pr)]; }), boite(J.versBuste([0, 0.075, -0.125]), J.buste.q, [0.30, 0.07, 0.07], C.mousse, 0.03)] });
    { const m = M["fente-smith"], pt = [0, 0.115, 0];
      M["fente-machine"] = depuis("fente-smith", POIG, { eq: undefined, mat: (J) => [...epaulieres(J), ...versPoignees(J), ...cotes((s) => { const a = J.versBuste([s * 0.22, 0.13, 0]); return [cyl(J.versBuste([s * 0.12, 0.14, 0]), [s * 0.42, a[1], a[2]], 0.022, C.cadre), disque([s * 0.50, a[1], a[2]], [1, 0, 0], 0.19, 0.05)]; }), ...rails(J.versBuste(pt)[2], 0.42, 2.0)] }); if (!m.eq) delete M["fente-machine"].eq; }
    // Sissy squat au banc : tibias verticaux, bloques par les rouleaux.
    { const s = { p: [0.10, 0, -0.045], y: 4, e: [82, 6], n: 12, f: [0, 0.3, 1], pr: 40, s: 0.3 };
      M["sissy-squat"] = { ...descendre(P(s, { b: [0, 0.935, -0.05], o: [0, 0, 0], e: [20, 8] }), P(s, { b: [0, 0.53, -0.455], o: [8, 0, 0] }), "Descends vers l'arrière", "Remonte en poussant dans les cuisses"), vue: [62, 10],
        mat: () => [...rouleau([0, 0.36, -0.13], 0.20, 0.05), ...rouleau([0, 0.115, 0.055], 0.20, 0.042), ...cotes((q) => [...tube([[q * 0.24, 0.03, 0.055], [q * 0.24, 0.115, 0.055]], 0.018, C.cadre), ...tube([[q * 0.24, 0.03, -0.13], [q * 0.24, 0.36, -0.13]], 0.018, C.cadre), boite([q * 0.24, 0.02, -0.05], null, [0.06, 0.04, 0.60], C.cadre)])] }; }
    // Power runner : appui aux epaules, une jambe pousse pendant que l'autre remonte.
    { const f = (t) => { const w = (1 - Math.cos(2 * Math.PI * t)) / 2, pos = (k) => [0.10, 0.10 + 0.22 * k, -0.42 + 0.42 * k]; return { b: [0, 0.94, -0.10], o: [30, 0, 0], d: [0, 0], t: [-14, 0], pG: pos(w), pD: pos(1 - w), aG: 24 - 14 * w, aD: 24 - 14 * (1 - w), y: 2, m: [0.24, 0.0, 0.27], u: [0, 1, 0.1], k: [0.5, -1, 0], s: 1 }; };
      M["power-runner"] = { dyn: f, periode: 1.5, label: "Pousse une jambe, puis l'autre", vue: [66, 10], mat: (J, S) => [appuiPoitrine(J, S, { bas: -0.36, haut: -0.02 }), ...epaulieres(J), ...versPoignees(J), ...tube([J.versBuste([0, -0.18, 0.18]), [0, 1.0, 0.75], [0, 0.03, 0.75]], 0.035, C.cadre), ...cotes((s, c) => { const p = J.pied[c], a = aller(mid(p.sol, p.avant), p.n, -0.05), pv = [s * 0.30, 0.85, 0.75]; return [boite(a, p.q, [0.17, 0.04, 0.34], C.cadre, 0.012), ...tube([a, [s * 0.30, a[1], a[2]], pv], 0.018, C.cadre), disque([s * 0.36, a[1], a[2]], [1, 0, 0], 0.14, 0.04)]; }), cyl([0.30, 0.85, 0.75], [-0.30, 0.85, 0.75], 0.025, C.cadre)] }; }
  }

  /* ═════════ JAMBES : isolation ═════════ */
  /** Tibias a plat (genoux au sol ou sur un coussin) : cuisse penchee de `th`, buste de `inc`. */
  const genoux = (th, inc, y, z, o = {}) => ({ b: [0, y + 0.434 * Math.cos(th * D), z + 0.434 * Math.sin(th * D)], o: [inc, 0, 0], c: [inc - th, 3, 0], g: 90 - th, a: 38, ...o });
  {
    const tige = (J, o, devant, k = 0.37, e = 0.095) => { const ch = J.p["Foot_" + o], ge = J.p["Shin_" + o], v = norm(sub(ch, ge)), n = [0, v[2], -v[1]]; return aller(aller(ge, v, k), n, devant ? e : -e); };
    const axeGenou = (J, p, x = 0.30) => { const ge = J.p.Shin_L; return [...rouleau(p, 0.09, 0.05), ...tube([[p[0] + 0.11, p[1], p[2]], [x, p[1], p[2]], [x, ge[1], ge[2]]], 0.02, C.cadre), sph([x, ge[1], ge[2]], 0.035, C.cadre), ...montant([x, 0, ge[2]], ge[1]), disque([x + 0.07, p[1], p[2]], [1, 0, 0], 0.14, 0.04)]; };
    const app = { b: [0, 0.930, -0.03], pD: [0.09, 0, -0.045], yD: 4, o: [2, 0, 0], d: [0, 0], t: [-2, 0], s: 1, monde: true, m: [0.24, 1.02, 0.42], u: [0, 1, 0], k: [0.6, -1, -0.2] };
    const guidon = (J) => cotes((s, c) => [poignee(J.prise[c]), ...tube([aller(J.prise[c].p, J.prise[c].axe, -0.075), [s * 0.24, 0.90, 0.60], [0, 0.90, 0.66]], 0.016, C.cadre)]).concat(montant([0, 0, 0.66], 1.35));
    M["leg-extension-debout"] = { ...tirer(P(app, { cG: [52, 3, 0], gG: 104, aG: -4 }), P(app, { cG: [52, 3, 0], gG: 10, aG: -8 }), "Tends la jambe", LRD, { pause: 0.7 }), vue: [58, 10], mat: (J) => { const h = J.p.Thigh_L, g = J.p.Shin_L, v = norm(sub(g, h)); return [...guidon(J), ...axeGenou(J, tige(J, "L", true)), boite(aller(aller(h, v, 0.33), norm([0, v[2], -v[1]]), v[2] > 0 ? -0.095 : 0.095), qAxe([1, 0, 0], Math.atan2(-v[1], v[2]) / D), [0.17, 0.05, 0.14], C.mousse, 0.02)]; } };
    { const k = { b: [0, 0.905, -0.12], o: [52, 0, 0], d: [0, 0], t: [-20, 0], cD: [52, 2, 0], gD: 88, aD: 34, m: [0.23, -0.12, 0.36], u: [0, 0.6, 0.8], k: [0.7, -1, 0], s: 1 };
      M["leg-curl-genoux"] = { ...tirer(P(k, { cG: [50, 4, 0], gG: 8, aG: 14 }), P(k, { cG: [52, 4, 0], gG: 108, aG: 0 }), "Ramène le talon vers la fesse", LRD), vue: [118, 10],
        mat: (J, S) => { const g = J.p.Shin_R; return [...axeGenou(J, tige(J, "L", false), 0.34), boite([-0.11, g[1] - 0.085, g[2] - 0.12], null, [0.20, 0.07, 0.44], C.mousse, 0.022), boite([-0.11, (g[1] - 0.12) / 2, g[2] - 0.06], null, [0.08, g[1] - 0.12, 0.08], C.cadre), appuiPoitrine(J, S, { bas: -0.42, haut: -0.02 }), ...tube([J.versBuste([0, -0.22, 0.17]), [0, 0.60, 0.50], [0, 0.03, 0.50]], 0.035, C.cadre), boite([-0.05, 0.02, 0.15], null, [0.10, 0.04, 0.9], C.cadre), ...cotes((s, c) => poignee(J.prise[c]))]; } }; }
    const mainsTorse = { m: [0.13, -0.20, 0.22], k: [0.6, -1, 0], h: [-0.5, 0.75, 0.2], u: [0.3, 0.3, -0.9], s: 0.35 };
    M["nordic-curl"] = { ...descendre(P(genoux(4, 4, 0.165, 0.10), mainsTorse, { d: [0, 0], t: [-2, 0] }), P(genoux(58, 58, 0.165, 0.10), mainsTorse, { d: [0, 0], t: [-10, 0] }), "Descends en 2 secondes", "Remonte avec les ischios", { descente: 3, remontee: 1.6 }), vue: [112, 12],
      mat: (J, S) => { const p = J.versBuste([0, -0.12, S.m.torse + 0.02]), pv = [0.42, 0.16, 0.16]; return [boite([0, 0.055, -0.10], null, [0.46, 0.09, 0.62], C.mousse, 0.022), ...rouleau(add(mid(J.p.Foot_L, J.p.Foot_R), [0, 0.085, 0.03]), 0.21, 0.05), ...cotes((s) => tube([[s * 0.23, 0.03, J.p.Foot_L[2] + 0.03], [s * 0.23, J.p.Foot_L[1] + 0.085, J.p.Foot_L[2] + 0.03]], 0.016, C.cadre)), ...rouleau(p, 0.20, 0.045), ...tube([add(p, [0.22, 0, 0]), [0.42, p[1], p[2]], pv, [0.42, 0.03, 0.16]], 0.02, C.cadre), ...tube([pv, [0.42, 0.16, -0.40]], 0.02, C.cadre), disque([0.48, 0.20, -0.40], [1, 0, 0], 0.16, 0.05)]; } };
    const ghd = (J, y, z) => [cyl([0.20, y - 0.10, z + 0.13], [-0.20, y - 0.10, z + 0.13], 0.125, C.mousse), ...rouleau(add(mid(J.p.Foot_L, J.p.Foot_R), [0, 0.085, 0.03]), 0.19, 0.045), ...rouleau(add(mid(J.p.Foot_L, J.p.Foot_R), [0, -0.085, 0.0]), 0.19, 0.045), boite([0, 0.03, z - 0.15], null, [0.10, 0.06, 1.15], C.cadre), ...tube([[0, y - 0.18, z + 0.13], [0, 0.03, z + 0.13]], 0.035, C.cadre), ...cotes((s) => tube([[s * 0.21, y - 0.10, z + 0.13], [s * 0.21, y - 0.24, z + 0.05]], 0.016, C.cadre)), ...tube([[0, J.p.Foot_L[1] - 0.085, J.p.Foot_L[2]], [0, 0.03, J.p.Foot_L[2]]], 0.03, C.cadre)];
    M["glute-ham-raise"] = { ...descendre(P(genoux(8, 8, 0.92, 0), mainsTorse, { d: [0, 0], t: [-2, 0], a: 0 }), P(genoux(84, 86, 0.92, 0), mainsTorse, { d: [0, 0], t: [-8, 0], a: 0 }), "Descends en 2 secondes", "Remonte avec les ischios", { descente: 2.6, remontee: 1.5 }), vue: [112, 8], mat: (J) => ghd(J, 0.92, -0.02) };
    { const g = { b: [0, 1.02, 0.02], p: [0.10, 0.99, 0.905], a: -90, plaque: true, y: 0, genou: [0.05, 1, 0], ...mainsTorse };
      M["ghd-sit-up"] = { ...tirer(P(g, { o: [-104, 0, 0], d: [-6, -4], t: [2, 0] }), P(g, { o: [-14, 0, 0], d: [12, 14], t: [6, 0] }), "Remonte le buste", "Descends en 2 secondes", { aller: 1.3, retour: 2.4 }), vue: [66, 8],
        mat: (J) => { const f = mid(J.p.Foot_L, J.p.Foot_R); return [cyl([0.20, 0.80, 0.10], [-0.20, 0.80, 0.10], 0.125, C.mousse), ...rouleau(add(f, [0, 0.085, -0.03]), 0.19, 0.045), ...rouleau(add(f, [0, -0.085, -0.03]), 0.19, 0.045), boite([0, 0.03, 0.45], null, [0.10, 0.06, 1.2], C.cadre), ...tube([[0, 0.70, 0.10], [0, 0.03, 0.10]], 0.035, C.cadre), ...tube([add(f, [0, -0.085, -0.03]), [0, 0.03, f[2] - 0.03]], 0.03, C.cadre)]; } }; }
    { const r = { b: [0, 1.05, 0], o: [88, 0, 0], d: [-2, -4], t: [-14, 0], g: 6, a: 20, m: [0.24, 0.10, 0.27], u: [-0.9, 0.4, 0], k: [1, -0.4, 0], s: 1 };
      M["reverse-hyper"] = { ...tirer(P(r, { c: [78, 4, 0] }), P(r, { c: [0, 4, 0] }), "Monte les jambes à l'horizontale", "Laisse redescendre en 2 secondes"), vue: [118, 10],
        mat: (J) => { const f = mid(J.p.Foot_L, J.p.Foot_R), g = mid(J.p.Shin_L, J.p.Shin_R), v = norm(sub(f, g)), n = [0, v[2], -v[1]], a = aller(aller(g, v, 0.36), n, 0.0), pv = [0.33, 0.86, -0.02]; return [boite([0, 0.905, 0.27], null, [0.30, 0.07, 0.66], C.mousse, 0.022), ...rouleau(aller(a, n, -0.09), 0.17, 0.04), ...cotes((s, c) => [...tube([aller(add(a, [s * 0.33, 0, 0]), n, -0.09), [s * 0.33, pv[1], pv[2]]], 0.018, C.cadre), cyl(aller(add(a, [s * 0.17, 0, 0]), n, -0.09), aller(add(a, [s * 0.33, 0, 0]), n, -0.09), 0.016), boite([s * 0.33, 0.43, 0.30], null, [0.07, 0.86, 0.07], C.cadre), ...tube([[s * 0.33, 0.86, -0.02], [s * 0.33, 0.86, 0.55]], 0.022, C.cadre), poignee(J.prise[c]), disque(aller(add(a, [s * 0.40, 0.04, 0]), n, -0.09), [1, 0, 0], 0.15, 0.05)])]; } }; }
    // Avant du tibia : le talon reste pose, la pointe remonte contre le rouleau.
    { const t = { b: [0, 0.56, 0], o: [-4, 0, 0], d: [0, 0], t: [4, 0], p: [0.10, 0.12, 0.42], y: 2, m: [0.24, -0.44, 0.10], u: [0, 0.2, 1], k: [0.6, 0, -1], s: 1 };
      M["tibial-machine"] = { ...tirer(P(t, { a: -2 }), P(t, { a: -30 }), "Remonte la pointe des pieds", LRD, { aller: 0.9, pause: 0.6, retour: 1.8 }), vue: [52, 8],
        mat: (J, S) => { const a = mid(J.pied.G.avant, J.pied.D.avant), n = J.pied.G.n, r = aller(a, n, 0.105), pv = [0.26, 0.19, J.p.Foot_L[2]]; return [...siege(J), dossier(J, S, { bas: -0.42, haut: -0.06 }), caisse([0, 0.055, 0.43], [0.42, 0.11, 0.20]), ...rouleau(r, 0.20, 0.04), ...cotes((s, c) => [...tube([add(r, [s * 0.22, 0, 0]), [s * 0.26, r[1], r[2]], [s * 0.26, pv[1], pv[2]]], 0.016, C.cadre), poignee(J.prise[c])]), cyl(add(r, [0.24, 0, 0]), add(r, [0.44, 0, 0]), 0.018), disque(add(r, [0.36, 0, 0]), [1, 0, 0], 0.13, 0.05), ...montant([0.26, 0, pv[2] - 0.0], 0.2)]; } }; }
    M["mollets-donkey"] = depuis("mollets-debout", { o: [72, 0, 0], d: [-2, 0], t: [-22, 0], m: [0.19, 0.0, 0.34], u: [0, 1, 0.1], k: [0.6, -1, -0.4], s: 1 }, { vue: [122, 8],
      mat: (J) => { const p = add(J.p.Pelvis, qRot(J.q.Pelvis, [0, 0.10, -0.165])), pv = [0, 1.30, -0.95]; return [caisse([0, 0.05, 0.135], [0.60, 0.10, 0.20]), boite(p, J.q.Pelvis, [0.32, 0.20, 0.06], C.mousse, 0.022), ...tube([p, add(p, [0, 0.10, -0.02]), pv], 0.03, C.cadre), ...montant([0, 0, -0.95], 1.35), ...cotes((s) => disque(add(lerp(p, pv, 0.45), [s * 0.10, 0.08, 0]), [1, 0, 0], 0.17, 0.05)), ...cotes((s, c) => [poignee(J.prise[c]), ...tube([aller(J.prise[c].p, J.prise[c].axe, -0.075), [s * 0.22, 0.55, 0.62], [s * 0.22, 0.03, 0.62]], 0.018, C.cadre)])]; } });
    /* Multi-hanche : debout sur une jambe, le bras de la machine tourne autour de la hanche. */
    const hanche = (c1, c2, dir, l, vue, o = {}, o1 = {}) => ({ ...tirer(P(app, o, { aG: 0, gG: 6, ...o1, cG: c1 }), P(app, o, { aG: 0, gG: 6, ...o1, cG: c2, ...(o1.gG2 !== undefined ? { gG: o1.gG2 } : {}) }), l, LR), vue,
      mat: (J) => { const h = J.p.Thigh_L, g = J.p.Shin_L, v = norm(sub(g, h)), lat = dir === "dehors" || dir === "dedans", n = lat ? norm([-v[1], v[0], 0]) : norm([0, v[2], -v[1]]), k = dir === "dehors" ? 0.10 : dir === "dedans" ? -0.10 : dir === "devant" ? 0.115 : -0.115, nn = n[lat ? 0 : 2] < 0 ? -1 : 1, p = aller(aller(h, v, 0.35), n, nn * k), pv = lat ? [h[0], h[1], h[2] - 0.34] : [0.42, h[1], h[2]];
        const bout = lat ? [p[0], p[1], pv[2]] : [pv[0], p[1], p[2]];
        return [...guidon(J), cyl(add(p, lat ? [0, 0, 0.10] : [0.10, 0, 0]), add(p, lat ? [0, 0, -0.10] : [-0.10, 0, 0]), 0.05, C.mousse), ...tube([p, bout, pv], 0.02, C.cadre), sph(pv, 0.04, C.cadre), ...montant([pv[0], 0, pv[2]], pv[1]), ...(lat ? [disque(add(pv, [0, 0, -0.08]), [0, 0, 1], 0.16, 0.05)] : [disque(add(pv, [0.08, 0, 0]), [1, 0, 0], 0.16, 0.05)])]; } });
    M["abduction-debout-machine"] = hanche([2, -2, 0], [2, 36, 0], "dehors", "Écarte la jambe", [24, 8]);
    M["adduction-debout-machine"] = hanche([4, 34, 0], [10, -8, 0], "dedans", "Resserre la jambe", [18, 8]);
    M["flexion-hanche-machine"] = hanche([-12, 3, 0], [84, 3, 0], "devant", "Monte le genou", [52, 8], {}, { gG: 26, gG2: 88 });
    M["extension-hanche-machine"] = hanche([68, 3, 0], [-10, 4, 0], "derriere", "Pousse la cuisse vers l'arrière", [122, 8], { o: [12, 0, 0] }, { gG: 62, gG2: 24 });
    { const q = { b: [0, 0.90, -0.10], o: [72, 0, 0], d: [0, 0], t: [-24, 0], cD: [72, 2, 0], gD: 88, aD: 34, monde: true, m: [0.19, 0.505, 0.42], h: [0, 0, 1], u: [-1, 0, 0.1], k: [0.5, 0, -1], s: 0.02 };
      M["kickback-genoux-machine"] = { ...tirer(P(q, { cG: [92, 3, 0], gG: 104, aG: 0 }), P(q, { cG: [4, 5, 0], gG: 26, aG: 0 }), "Pousse la plateforme vers l'arrière", LR), vue: [122, 10],
        mat: (J) => { const p = J.pied.G, c = aller(mid(p.sol, p.avant), p.n, -0.03), pv = [0.36, 0.92, -0.05]; return [boite([-0.04, 0.42, 0.10], null, [0.32, 0.07, 0.95], C.mousse, 0.022), boite([-0.04, 0.20, 0.10], null, [0.09, 0.38, 0.5], C.cadre), boite([-0.04, 0.02, 0.10], null, [0.5, 0.04, 0.9], C.cadre), boite(c, p.q, [0.24, 0.035, 0.30], C.cadre, 0.012), ...tube([c, [0.36, c[1], c[2]], pv], 0.02, C.cadre), ...montant([0.36, 0, -0.05], 0.95), disque([0.43, pv[1], pv[2]], [1, 0, 0], 0.16, 0.05)]; } }; }
    { const h = { p: [0.16, 0, -0.05], y: 10, d: [0, 0], monde: true, m: [0.25, 1.05, 0.34], u: [0, 1, 0], k: [0.6, -1, -0.3], s: 1 };
      M["hip-thrust-debout"] = { ...tirer(P(h, { b: [0, 0.845, -0.30], o: [44, 0, 0], t: [-14, 0] }), P(h, { b: [0, 0.925, -0.02], o: [-3, 0, 0], t: [2, 0] }), "Pousse les hanches vers l'avant", LR, { pause: 0.8 }), vue: [112, 8],
        mat: (J) => { const p = add(J.p.Pelvis, qRot(J.q.Pelvis, [0, 0.0, 0.165])), pv = [0.40, 0.12, 0.30]; return [...rouleau(p, 0.24, 0.055), ...cotes((s, c) => [...tube([add(p, [s * 0.25, 0, 0]), [s * 0.40, p[1], p[2]], [s * 0.40, pv[1], pv[2]]], 0.022, C.cadre), disque([s * 0.47, p[1], p[2]], [1, 0, 0], 0.17, 0.05), poignee(J.prise[c]), ...tube([aller(J.prise[c].p, J.prise[c].axe, -0.075), [s * 0.25, 0.92, 0.62], [s * 0.25, 0.03, 0.62]], 0.018, C.cadre), boite([s * 0.40, 0.03, 0.15], null, [0.08, 0.06, 1.1], C.cadre)]), boite([0, 0.03, 0.62], null, [0.86, 0.06, 0.08], C.cadre)]; } }; }
  }

  /* ═════════ TRONC ═════════ */
  {
    const tempes = { m: [0.065, 0.27, -0.085], k: [1, 0.25, 0.1], h: [-0.86, 0.5, 0], u: [-0.5, -0.86, 0], s: 0.15 };
    M["crunch-oblique-machine"] = depuis("crunch-machine", (p, i) => (i ? { d: [24, 24], r: 26, i: 6 } : { r: 0, i: 0 }), { vue: [32, 12] });
    M["crunch-oblique-machine"].cles[1].l = "Enroule et tourne le buste";
    { const a = { b: [0, 0.60, 0], g: 84, a: 0, m: [0.13, 0.17, 0.16], u: [0, 1, 0], k: [0.6, -1, 0.5], s: 1 };
      M["crunch-total-machine"] = { ...tirer(P(a, { o: [-24, 0, 0], d: [0, 0], t: [2, 0], c: [58, 4, 0] }), P(a, { o: [-14, 0, 0], d: [24, 24], t: [10, 0], c: [104, 4, 0] }), "Rapproche buste et genoux", LR), vue: [58, 10],
        mat: (J, S) => { const g = mid(J.p.Foot_L, J.p.Foot_R), pv = [0.32, 0.72, -0.05]; return [boite([0, 0.49, 0.02], null, [0.34, 0.06, 0.30], C.mousse, 0.022), boite([0, 0.84, -0.27], qAxe([1, 0, 0], -22), [0.32, 0.42, 0.06], C.mousse, 0.022), ...montant([0, 0, -0.30], 0.75), boite([0, 0.24, 0.02], null, [0.09, 0.46, 0.09], C.cadre), ...rouleau(add(g, [0, 0.06, 0.09]), 0.19, 0.045), ...cotes((s, c) => [poignee(J.prise[c]), ...tube([aller(J.prise[c].p, J.prise[c].axe, 0.075), J.versBuste([s * 0.26, 0.22, -0.02]), [s * 0.32, pv[1], pv[2]]], 0.018, C.cadre), ...tube([add(g, [s * 0.20, 0.06, 0.09]), [s * 0.32, g[1] + 0.06, g[2] + 0.09], [s * 0.32, pv[1], pv[2]]], 0.018, C.cadre), ...montant([s * 0.32, 0, pv[2]], pv[1])])]; } }; }
    { const d = { b: [0, 0.60, 0], p: [0.11, 0.33, 0.50], a: 10, y: 2, genou: [0.05, 1, 0.3], ...tempes };
      M["crunch-decline"] = { ...tirer(P(d, { o: [-112, 0, 0], d: [2, 4], t: [6, 0] }), P(d, { o: [-52, 0, 0], d: [18, 22], t: [10, 0] }), "Enroule puis remonte le buste", "Descends en 2 secondes"), vue: [62, 12],
        mat: (J) => { const a = -22, g = mid(J.p.Foot_L, J.p.Foot_R); return [boite([0, 0.375, -0.33], qAxe([1, 0, 0], a), [0.30, 0.06, 1.0], C.mousse, 0.022), ...rouleau(add(g, [0, 0.03, 0.10]), 0.20, 0.045), ...rouleau(add(mid(J.p.Shin_L, J.p.Shin_R), [0, -0.085, -0.04]), 0.20, 0.045), ...tube([add(g, [0, 0.03, 0.10]), [0, 0.03, g[2] + 0.12]], 0.03, C.cadre), ...tube([[0, 0.10, -0.62], [0, 0.03, -0.62]], 0.03, C.cadre), ...tube([[0, 0.52, 0.08], [0, 0.03, 0.08]], 0.03, C.cadre), boite([0, 0.03, -0.02], null, [0.09, 0.06, 1.35], C.cadre)]; } }; }
    { const r = { monde: true, u: [-1, 0, 0], k: [0.4, 0.4, -1], s: 1 };
      M["roue-abdominale"] = { ...descendre(P(genoux(14, 72, 0.06, 0), r, { d: [8, 14], t: [-6, 0], m: [0.13, 0.10, 0.66] }), P(genoux(56, 74, 0.06, 0), r, { d: [0, -4], t: [-14, 0], m: [0.13, 0.10, 1.30] }), "Laisse rouler, ventre serré", "Ramène la roue vers les genoux", { descente: 2.4, remontee: 1.6 }), vue: [66, 12],
        mat: (J) => { const m = mid(J.prise.G.p, J.prise.D.p); return [tapisSol(-0.55, 0.30), cyl(add(m, [0.20, 0, 0]), add(m, [-0.20, 0, 0]), 0.014, C.mousse), cyl(add(m, [0.03, 0, 0]), add(m, [-0.03, 0, 0]), 0.092, C.fonte), cyl(add(m, [0.031, 0, 0]), add(m, [-0.031, 0, 0]), 0.045, C.or)]; } }; }
    { const h = M["tractions"].cles[0].p, a = P(h, { c: [0, 3, 0], g: 8, a: 20, o: [0, 0, 0] });
      M["releve-jambes-suspendu"] = { ...tirer(a, P(a, { c: [92, 3, 0], g: 22, o: [-14, 0, 0], d: [18, 6], b: [h.b[0], h.b[1] + 0.02, h.b[2] + 0.12] }), "Monte les jambes, enroule le bassin", LRD), mat: M["tractions"].mat, vue: [64, 6] }; }
    { const c = { b: [0, 1.16, 0], e: [10, 8], n: 82, f: [0, 0, 1], pr: 0, s: 1, d: [0, 0], t: [0, 0] };
      M["releve-genoux-chaise"] = { ...tirer(P(c, { o: [0, 0, 0], c: [2, 3, 0], g: 12, a: 20 }), P(c, { o: [-6, 0, 0], d: [16, 2], c: [96, 4, 0], g: 96, a: 10 }), "Monte les genoux, enroule le bassin", LRD), vue: [52, 8],
        mat: (J) => [boite([0, 1.38, -0.165], null, [0.32, 0.62, 0.06], C.mousse, 0.022), ...montant([0, 0, -0.24], 1.72), ...cotes((s, k, o) => { const a = J.p["ForeArm_" + o], b = J.p["Hand_" + o]; return [boite(add(mid(a, b), [0, -0.075, 0]), qAxe([1, 0, 0], Math.atan2(a[1] - b[1], b[2] - a[2]) / D), [0.11, 0.05, 0.34], C.mousse, 0.02), poignee(J.prise[k], 0.06), ...tube([add(mid(a, b), [0, -0.10, 0]), [s * 0.30, 1.05, -0.20], [0, 1.0, -0.24]], 0.022, C.cadre)]; })] }; }
  }

  /* ═════════ HALTEROPHILIE (barre et plateau) ═════════ */
  {
    /** Reception aux epaules, passage des coudes, retour d'en haut : reglages trouves par recherche, mains exactes et coudes sous 155 degres pour les deux corps. */
    const R0 = { x: 0.304, y: 0.058, z: 0.122, k: [-0.127, -0.381, 0.904], py: -0.081, pz: 0.235, pk: [1.237, -0.746, -0.4], ry: 0.145, rz: 0.138, rk: [0.586, -0.477, 0.328], ay: -0.013, az: 0.132, ak: [0.522, -0.118, -0.649], au: [-1, 0.261, 0.043] };
    const F = { p: [0.12, 0, -0.065], y: 12 }, R = { p: [0.17, 0, -0.065], y: 18 };
    const haut = (b, lean, dy, dz) => { const c = Math.cos(lean * D), s = Math.sin(lean * D); return [b[1] + 0.459 * c + dy * c - dz * s, b[2] + 0.459 * s + dy * s + dz * c]; };
    const E = P(F, { monde: true, u: [-1, 0, 0], s: 1, d: [-2, -2] });
    /** Poses communes ; `x` : demi-prise (epaule 0,27 ; arrache 0,42). */
    const T = (x) => { const y0 = x > 0.35 ? 0.05 : 0;
      const sol = P(E, { b: [0, 0.515 - y0, -0.235], o: [54, 0, 0], t: [-18, 0], m: [x, 0.225, 0.02], k: [0.5, 0, -1] });
      const genou = P(E, { b: [0, 0.755 - y0, -0.275], o: [50, 0, 0], t: [-14, 0], m: [x, 0.505, 0.03], k: [0.5, 0, -1] });
      const cuisse = P(E, { b: [0, 0.86, -0.11], o: [16, 0, 0], t: [-6, 0], m: [x, 0.77 + y0 * 1.6, 0.05], k: [0.5, 0, -1] });
      const ext = P(E, { b: [0, 1.0, -0.03], o: [-5, 0, 0], a: 34, d: [0, 0], t: [2, 0], m: [x, 0.95 + y0 * 1.9, 0.10], k: [0.7, 0.4, -0.5], l: [20, 0] });
      const tire = P(E, { b: [0, 0.97, -0.04], o: [0, 0, 0], a: 24, d: [0, 0], t: [0, 0], m: [x, 1.24 + y0 * 1.6, 0.14], k: [1, 0.35, 0], l: [16, 0] });
      return { sol, genou, cuisse, ext, tire }; };
    const rack = (b, lean, o = {}) => { const [y, z] = haut(b, lean, R0.y, R0.z); return P(E, R, { b, o: [lean, 0, 0], d: [0, 0], t: [-lean * 0.4, 0], m: [R0.x, y, z], k: R0.k, s: 0.6, l: [6, 4], ...o }); };
    const dessus = (b, lean, x, o = {}) => { const h = x > 0.35 ? 0.485 : 0.60; return P(E, R, { b, o: [lean, 0, 0], d: [0, 0], t: [-lean * 0.3, 0], m: [x, b[1] + 0.459 * Math.cos(lean * D) + h, Math.max(-0.04, b[2] + 0.459 * Math.sin(lean * D) - 0.06)], k: [1, -0.4, 0.3], l: [8, 0], ...o }); };
    const k = (p, d, h, l) => ({ p, d, h, l }), bar = (J) => barreMains(J, { rayon: 0.225 }), V = [58, 8];
    /** Passage des coudes : la barre contourne le menton au lieu de le traverser. */
    const passe = (b, lean, dy = R0.py, dz = R0.pz, o = {}) => { const [y, z] = haut(b, lean, dy, dz); return rack(b, lean, { m: [R0.x, y, z], k: R0.pk, s: 0.85, ...o }); };
    const passeA = (b, lean) => { const [y, z] = haut(b, lean, R0.ay, R0.az); return rack(b, lean, { m: [0.42, y, z], k: R0.ak, u: R0.au, s: 0.9 }); };
    const DEBR = [0, 0.93, -0.055], POSE = "Repose la barre en contrôle";
    const c = T(R0.x), a = T(0.42);
    const montee = (t) => [k(t.sol, 0.8, 0.5, POSE), k(t.genou, 0.7, 0, "Pousse le sol, dos fixe"), k(t.cuisse, 0.4, 0, "Garde la barre près du corps"), k(t.ext, 0.24, 0.02, "Étends tout le corps")];
    const redesc = (t) => [k(t.tire, 0.8, 0, "Redescends la barre près du corps"), k(t.cuisse, 0.7, 0.15, "Redescends sur les cuisses"), k(t.genou, 0.7, 0, POSE)];
    const epaule = (creux, depart = montee(c)) => [...depart, k(c.tire, 0.22, 0, "Tire les coudes vers le haut"), k(passe(lerp(c.tire.b, creux.b, 0.45), creux.o[0] * 0.4), 0.16, 0, "Passe dessous, coudes devant"), k(creux, 0.22, 0.25, "Passe dessous, coudes devant"), k(rack(DEBR, 2), 0.9, 0.5, "Relève-toi")];
    const arrache = (creux, depart = montee(a)) => [...depart, k(a.tire, 0.22, 0, "Tire les coudes vers le haut"), k(passeA(lerp(a.tire.b, creux.b, 0.4), creux.o[0] * 0.3), 0.15, 0, "Passe dessous, bras tendus"), k(creux, 0.22, 0.3, "Passe dessous, bras tendus"), k(dessus(DEBR, 0, 0.42), 0.9, 0.5, "Relève-toi")];
    const demi = rack([0, 0.79, -0.13], 12), bas = rack([0, 0.445, -0.20], 20), demiA = dessus([0, 0.79, -0.13], 10, 0.42), basA = dessus([0, 0.445, -0.22], 24, 0.42);
    const suspendu = (t) => [k(t.cuisse, 0.8, 0.4, "Redescends sur les cuisses"), k(t.genou, 0.6, 0.1, "Recule les hanches"), k(P(t.cuisse), 0.35, 0, "Pousse le sol, dos fixe"), k(t.ext, 0.22, 0.02, "Étends tout le corps")];
    const seq = (cles, vue = V) => ({ cles, mat: bar, vue });
    const quitte = k(passe(DEBR, 2), 0.45, 0, "Redescends la barre près du corps");
    M["epaule-debout"] = seq([...epaule(demi), quitte, ...redesc(c)]);
    M["epaule-squat"] = seq([...epaule(bas), quitte, ...redesc(c)]);
    M["epaule-suspendu"] = seq([...epaule(demi, suspendu(c)), quitte, redesc(c)[0]]);
    const quitteA = k(passeA(DEBR, 0), 0.6, 0, "Redescends la barre près du corps");
    M["arrache-debout"] = seq([...arrache(demiA), quitteA, ...redesc(a)]);
    M["arrache"] = seq([...arrache(basA), quitteA, ...redesc(a)]);
    M["arrache-suspendu"] = seq([...arrache(demiA, suspendu(a)), quitteA, redesc(a)[0]]);
    const tir = (t) => seq([...montee(t), k(t.tire, 0.25, 0.15, "Tire les coudes vers le haut"), k(t.cuisse, 0.8, 0.1, "Redescends sur les cuisses"), k(t.genou, 0.7, 0, POSE)]);
    M["tirage-epaule"] = tir(c); M["tirage-arrache"] = tir(a);
    const flechi = rack([0, 0.845, -0.075], 1), fin = dessus(DEBR, 0, R0.x);
    const revient = k(passe(DEBR, 0, R0.ry, R0.rz, { k: R0.rk }), 0.8, 0, "Redescends sur les épaules"), part = (b, a) => k(passe(b, 0, R0.ry, R0.rz, { a, k: R0.rk }), 0.2, 0, "Pousse au-dessus de la tête");
    M["developpe-pousse"] = seq([revient, k(rack(DEBR, 1), 0.5, 0.4, "Redescends sur les épaules"), k(flechi, 0.45, 0, "Descends un peu, buste droit"), k(rack([0, 0.985, -0.03], 0, { a: 28 }), 0.25, 0, "Pousse dans les jambes"), part([0, 0.965, -0.035], 20), k(fin, 0.5, 0.5, "Pousse au-dessus de la tête")]);
    const fente = dessus([0, 0.735, -0.04], 0, R0.x, { p: undefined, y: 4, pG: [0.12, 0, 0.36], aG: 0, pD: [0.12, 0, -0.50], aD: 42 });
    const jete = [k(flechi, 0.45, 0, "Descends un peu, buste droit"), k(rack([0, 0.985, -0.03], 0, { a: 28 }), 0.24, 0, "Pousse dans les jambes"), part([0, 0.955, -0.035], 20), k(fente, 0.32, 0.35, "Fends-toi sous la barre"), k(P(fin, { m: [R0.x, fin.m[1], fin.m[2]] }), 1.0, 0.5, "Ramène les pieds, bras tendus")];
    M["jete-fendu"] = seq([revient, k(rack(DEBR, 1), 0.5, 0.4, "Redescends sur les épaules"), ...jete], [66, 8]);
    M["epaule-jete"] = seq([...epaule(bas), ...jete, revient, k(rack(DEBR, 2), 0.5, 0.1, "Redescends sur les épaules"), quitte, ...redesc(c)], [60, 8]);
    // Squat bras tendus : la barre reste a l'aplomb du pied.
    { const up = (lean) => { const h = HAUT(lean); return { monde: false, u: [-1, 0, 0], k: [1, -0.3, 0.2], s: 1, m: [0.42, h[1] * 0.49, h[2] * 0.49], l: [8, 0] }; };
      M["squat-bras-tendus"] = { ...descendre(P(R, { b: [0, 0.93, 0], o: [2, 0, 0], d: [0, 0], t: [0, 0] }, up(2)), P(R, { b: [0, 0.44, -0.2], o: [26, 0, 0], d: [-3, -4], t: [-8, 0] }, up(19)), "Descends en 2 secondes", "Pousse le sol"), eq: (J) => (J.prise.G.p[2] + J.prise.D.p[2]) / 2, mat: bar, vue: [44, 8] }; }
  }

  /* ═════════ FONCTIONNEL, CARDIO ═════════ */
  {
    const deb = P(PIEDS, { s: 1, u: [0, 1, 0], k: [0.6, -1, -0.2], d: [0, 0] });
    M["skierg"] = { cles: [{ p: P(deb, { b: [0, 0.945, -0.10], o: [6, 0, 0], a: 8, t: [-4, 0], m: [0.13, 0.42, 0.36], u: [0, 0.4, -1] }), d: 1.1, h: 0.05, l: "Reviens bras vers le haut" }, { p: P(deb, { b: [0, 0.80, -0.26], o: [48, 0, 0], d: [6, 6], t: [-14, 0], m: [0.20, -0.44, 0.04], u: [0, 0.3, 1] }), d: 0.62, h: 0.08, l: "Tire vers les cuisses, plie les hanches" }], vue: [70, 8],
      mat: (J) => { const z = 0.62; return [boite([0, 1.05, z + 0.06], null, [0.16, 2.1, 0.08], C.cadre, 0.012), boite([0, 0.02, z - 0.10], null, [0.6, 0.04, 0.6], C.cadre, 0.012), cyl([0, 1.98, z + 0.02], [0, 1.98, z + 0.16], 0.20, C.fonte), boite([0, 1.42, z - 0.02], qAxe([1, 0, 0], -12), [0.16, 0.12, 0.03], C.mousse), ...cotes((s, c) => [poignee(J.prise[c], 0.06), cable(J.prise[c].p, [s * 0.10, 2.04, z - 0.04])])]; } };
    { const f = (t) => { const w = Math.sin(2 * Math.PI * t), bras = (k) => [0.19, -0.20 + 0.22 * k, 0.42 - 0.03 * Math.abs(k)]; return { p: [0.17, 0, -0.06], y: 14, b: [0, 0.78, -0.18], o: [26, 0, 0], d: [0, 0], t: [-10, 0], mG: bras(w), mD: bras(-w), u: [0, 1, 0.2], k: [0.5, -1, -0.3], s: 1 }; };
      M["corde-ondulatoire"] = { dyn: f, periode: 0.8, label: "Bats les cordes, bras alternés", vue: [58, 10], mat: (J, S, t) => [...cotes((s, c) => { const a = J.prise[c].p, b = [s * 0.10, 0.04, 3.0], ph = s > 0 ? 0 : 0.5; const pts = Array.from({ length: 19 }, (_, i) => { const u = i / 18, q = lerp(a, b, u); return [q[0], Math.max(0.03, a[1] * (1 - u) ** 2.2 + 0.03 + 0.26 * Math.sin(2 * Math.PI * (t + ph - u * 2.2)) * Math.sin(Math.PI * u) * (1 - u * 0.5)), q[2]]; }); return tube([a, ...pts.slice(1)], 0.019, C.corde); }), boite([0, 0.05, 3.06], null, [0.4, 0.10, 0.10], C.cadre)] }; }
    const ballon = (J, r, c) => sph(mid(J.p.Hand_L, J.p.Hand_R).map((v, i) => v + (J.prise.G.h[i] + J.prise.D.h[i]) * 0.055), r, c);
    { const b = (o) => P(PIEDS, { p: [0.17, 0, -0.06], y: 14, h: [0.05, 0.1, 1], u: [0, 1, 0], k: [0.6, -1, 0], s: 0.05, d: [0, 0], ...o });
      M["slam-ball"] = { cles: [{ p: b({ b: [0, 0.56, -0.28], o: [54, 0, 0], d: [6, 8], t: [-18, 0], m: [0.125, -0.20, 0.47], h: [0, -0.6, 0.8], u: [0, 0.8, 0.6] }), d: 0.32, h: 0.35, l: "Écrase la balle au sol" }, { p: b({ b: [0, 0.90, -0.08], o: [8, 0, 0], t: [-4, 0], m: [0.125, -0.12, 0.34], h: [0, 0.2, 1] }), d: 0.8, h: 0, l: "Ramasse, dos plat" }, { p: b({ b: [0, 0.985, -0.03], a: 24, o: [-4, 0, 0], d: [-4, -4], t: [2, 0], m: [0.125, 0.50, 0.12], h: [0, 1, 0.1], u: [0, 0.1, -1] }), d: 0.6, h: 0.12, l: "Monte la balle au-dessus de la tête" }], vue: [58, 8], mat: (J) => [ballon(J, 0.125, C.fonte)] };
      const bas = b({ b: [0, 0.46, -0.22], o: [24, 0, 0], t: [-10, 0], m: [0.14, -0.04, 0.27], h: [0, 0.75, 0.6], u: [0, 0.6, -0.75], k: [0.45, -1, 0.1] });
      M["wall-ball"] = { cles: [{ p: bas, d: 1.0, h: 0.1, l: "Amortis et descends en squat" }, { p: P(bas, { b: [0, 0.96, -0.06], a: 18, o: [2, 0, 0], t: [-10, 0], m: [0.14, 0.50, 0.20], h: [0, 1, 0.15], u: [0, 0.1, -1], k: [0.8, -1, 0.3] }), d: 0.6, h: 0.25, l: "Pousse et lance vers la cible" }], vue: [56, 8], mat: (J) => [ballon(J, 0.15, C.mousse)] }; }
  }
}
