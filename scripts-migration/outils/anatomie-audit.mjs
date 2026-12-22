/** Controle chiffre de tous les mouvements : node scripts-migration/outils/anatomie-audit.mjs [id,…] */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assembler } from "../../app/src/anatomie/corps.js";
import { creerSquelette } from "../../app/src/anatomie/squelette.js";
import { preparer, etat, objets, ecartMain } from "../../app/src/anatomie/animation.js";
import { IDS_MOUVEMENTS } from "../../app/src/anatomie/correspondance.js";
const lire = (n) => new Uint8Array(gunzipSync(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../app/public/anatomie", n + ".bin"))));
export const corps = (sexe) => assembler(lire("maillage"), lire(sexe));
/** Butees articulaires, en degres (main posee a plat exceptee : le poignet y porte le poids du corps). */
export const BUTEES = { genou: 155, coude: 155, poignet: 83, hanche: 165, pronation: 128 };
export function controler(S, id, n = 24) {
  const A = preparer(S, id), R = { pied: 0, main: 0, sol: 0, angles: {} };
  for (let i = 0; i < n; i++) {
    const t = (i / n) * A.duree, J = etat(A, t);
    R.main = Math.max(R.main, ecartMain(J));
    for (const c of ["G", "D"]) { R.pied = Math.max(R.pied, J.manque["pied" + c] || 0); for (const k of ["sol", "avant"]) R.sol = Math.min(R.sol, J.pied[c][k][1]); }
    for (const k in J.p) R.sol = Math.min(R.sol, J.p[k][1]);
    for (const k in J.angles) { const b = k.replace(/[GD]$/, ""), c = k.slice(-1); if (b === "poignet" && J.pose["h" + c] && J.pose["monde" + c] && (J.pose["s" + c] ?? 1) < 0.4) continue; if (Math.abs(J.angles[k]) > Math.abs(R.angles[b] || 0)) R.angles[b] = Math.round(J.angles[k]); }
    if (objets(A, J, t).some((o) => o.m.some((x) => !Number.isFinite(x)))) R.nan = true;
  }
  return R;
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  for (const sexe of ["homme", "femme"]) {
    const S = creerSquelette(corps(sexe));
    for (const id of process.argv[2] ? process.argv[2].split(",") : IDS_MOUVEMENTS) {
      let r; try { r = controler(S, id); } catch (e) { console.log(sexe, id, "ERREUR", e.message); continue; }
      const pb = [];
      if (r.pied > 0.005) pb.push(`pied ${(r.pied * 100).toFixed(1)}cm`);
      if (r.main > 0.006) pb.push(`main ${(r.main * 100).toFixed(1)}cm`);
      if (r.sol < -0.012) pb.push(`sol ${(r.sol * 100).toFixed(1)}cm`);
      if (r.nan) pb.push("NaN");
      for (const k in BUTEES) if (Math.abs(r.angles[k]) > BUTEES[k]) pb.push(`${k} ${r.angles[k]}`);
      if (pb.length) console.log(sexe, id, pb.join(" · "));
    }
  }
}
