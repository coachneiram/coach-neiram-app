/**
 * Mesure : dans la vue de depart, les muscles principaux se voient-ils a chaque phase ?
 *   node scripts-migration/outils/anatomie-visibilite.mjs [id,…] [--sexe=femme] [--chercher] [--json=fichier]
 * rouge  = pixels du muscle principal visibles / pixels du corps (sans materiel), pire des 3 phases ;
 * libre  = pixels du muscle principal avec materiel / sans materiel, pire des 3 phases ;
 * masque = part du corps cachee par le materiel, pire des 3 phases.
 */
import { writeFileSync } from "node:fs";
import { ouvrirBanc } from "./anatomie-serveur.mjs";
import { IDS_MOUVEMENTS } from "../../app/src/anatomie/correspondance.js";
const opt = Object.fromEntries(process.argv.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("="))), arg = process.argv.slice(2).filter((a) => !a.startsWith("--"));
export const SEUILS = { rouge: 0.015, libre: 0.7, masque: 0.15 };
export const resumer = (m) => ({ rouge: Math.min(...m.map((x) => x[2] / x[1])), libre: Math.min(...m.map((x) => x[2] / Math.max(1, x[0]))), masque: Math.max(...m.map((x) => 1 - x[3] / x[1])) });
const ids = arg[0] ? arg[0].split(",") : IDS_MOUVEMENTS, sexe = opt.sexe || "homme", grille = [];
if ("chercher" in opt) for (const l of [0, 25, 50, 75, 105, 130, 155, 180]) for (const t of [10, 30, 42]) if (t < 42 || l > 100 || l < 50) grille.push([l, t]);
const { page, fermer } = await ouvrirBanc();
await page.evaluate((s) => window.init(96, 96, s), sexe);
const R = {}; let mauvais = 0;
for (const id of ids) {
  const r = await page.evaluate(([id, s]) => window.mesurer(id, null, s), [id, sexe]), d = resumer(r.vues[0].m), f = (x) => `rouge ${x.rouge.toFixed(3)} libre ${x.libre.toFixed(2)} masque ${x.masque.toFixed(2)}`;
  R[id] = { depart: r.depart, ...d };
  const ko = d.rouge < SEUILS.rouge || d.libre < SEUILS.libre || d.masque > SEUILS.masque;
  if (!ko) continue;
  mauvais++; let suite = "";
  if (grille.length) {
    const g = (await page.evaluate(([id, v, s]) => window.mesurer(id, v, s), [id, grille, sexe])).vues.map((v) => ({ ...v, ...resumer(v.m) }));
    const note = (v) => Math.min(v.rouge, 0.14) * 6 + Math.min(v.libre, 0.95) * 0.7 - Math.max(0, v.masque - 0.05) * 2.2 - Math.abs((((v.l - r.depart[0]) % 360) + 540) % 360 - 180) * 0.0015 - Math.max(0, v.t - 18) * 0.004;
    suite = g.sort((a, b) => note(b) - note(a)).slice(0, 3).map((v) => `\n      [${v.l}, ${v.t}] ${f(v)}`).join("");
  }
  console.log(`${id} [${r.depart}] ${f(d)}${suite}`);
}
if (opt.json) writeFileSync(opt.json, JSON.stringify(R));
console.log(`${sexe} : ${ids.length} mouvements, ${mauvais} hors seuils (rouge >= ${SEUILS.rouge}, libre >= ${SEUILS.libre}, masque <= ${SEUILS.masque})`);
await fermer();
