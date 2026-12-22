/**
 * Planches de controle : node scripts-migration/outils/anatomie-planches.mjs <dossier> [id,id…] [--sexe=femme] [--lignes=4] [--w=235] [--h=250] [--vues=0,90] [--temps=0,.25,.5] [--zoom=2] [--suivre=main|Chest]
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { ouvrirBanc } from "./anatomie-serveur.mjs";
import { IDS_MOUVEMENTS } from "../../app/src/anatomie/correspondance.js";
const opt = Object.fromEntries(process.argv.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("="))), arg = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const dossier = arg[0], ids = arg[1] ? arg[1].split(",") : IDS_MOUVEMENTS, L = +(opt.lignes || 4), w = +(opt.w || 235), h = +(opt.h || 250), nb = (x) => x && x.split(",").map(Number);
mkdirSync(dossier, { recursive: true });
const { page, fermer } = await ouvrirBanc();
await page.evaluate(([w, h, s]) => window.init(w, h, s), [w, h, opt.sexe || "homme"]);
for (let i = 0, k = 1; i < ids.length; i += L, k++) {
  const nom = `${dossier}/${opt.nom || "planche"}-${String(k).padStart(2, "0")}.jpg`;
  try { const u = await page.evaluate(([a, w, h, o]) => window.planche(a, w, h, o), [ids.slice(i, i + L), w, h, { vues: nb(opt.vues), temps: nb(opt.temps), sexe: opt.sexe || "homme", zoom: +(opt.zoom || 1), suivre: opt.suivre || "" }]); writeFileSync(nom, Buffer.from(u.split(",")[1], "base64")); }
  catch (e) { console.log(nom, ids.slice(i, i + L).join(","), e.message.split("\n")[0]); }
}
await fermer();
