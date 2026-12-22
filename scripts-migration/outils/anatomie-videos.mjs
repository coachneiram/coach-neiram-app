/**
 * Videos de validation des mouvements, image par image, avec le moteur, la
 * camera de depart, les couleurs et le tempo du composant Mouvement3D.
 *
 *   node scripts-migration/outils/anatomie-videos.mjs <dossier> [cle,cle…]
 *
 * 5 s, 30 images/s, 1080 × 1350, H.264. Une repetition complete au tempo
 * reel ; le temps restant prolonge la pose de depart, pour que la lecture en
 * boucle ne saute pas. A cote de chaque video : une planche de 6 images.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import { once } from "node:events";
import { ouvrirBanc } from "./anatomie-serveur.mjs";
import { LIBELLES_MUSCLES, mouvementPour } from "../../app/src/anatomie/correspondance.js";

/** cle : [nom reconnu par l'appli, titre affiche, corps] */
export const VIDEOS = {
  "01-developpe-couche-homme": ["Développé couché (barre)", "Développé couché barre", "homme"],
  "02-developpe-couche-femme": ["Développé couché (barre)", "Développé couché barre", "femme"],
  "03-developpe-epaules-halteres-homme": ["Développé épaules haltères", "Développé épaules haltères", "homme"],
  "04-rowing-haltere-homme": ["Rowing haltère", "Rowing haltère un bras", "homme"],
  "05-tirage-vertical-femme": ["Tirage vertical", "Tirage vertical", "femme"],
  "06-squat-barre-homme": ["Squat barre", "Squat barre", "homme"],
  "07-souleve-de-terre-roumain-homme": ["Soulevé de terre roumain", "Soulevé de terre roumain", "homme"],
  "08-hip-thrust-femme": ["Hip thrust barre", "Hip thrust barre", "femme"],
  "09-fente-femme": ["Fentes statiques haltères", "Fente avec haltères", "femme"],
  "10-curl-biceps-homme": ["Curl haltères", "Curl biceps haltères", "homme"],
  "11-crunch-homme": ["Crunch", "Crunch au sol", "homme"]
};
const L = 1080, H = 1350, IPS = 30, N = 150;

if ((process.argv[1] || "").endsWith("anatomie-videos.mjs")) {
  const dossier = process.argv[2], cles = process.argv[3] ? process.argv[3].split(",") : Object.keys(VIDEOS);
  mkdirSync(dossier, { recursive: true });
  const { page, fermer } = await ouvrirBanc();
  for (const cle of cles) {
    const [exercice, titre, sexe] = VIDEOS[cle], m = mouvementPour(exercice), fichier = `${dossier}/${cle}.mp4`;
    if (!m) throw new Error("exercice inconnu : " + exercice);
    const muscles = m.principaux.map((c, i) => (i ? LIBELLES_MUSCLES[c].toLowerCase() : LIBELLES_MUSCLES[c])).join(", ");
    await page.evaluate(([l, h, s]) => window.init(l, h, s), [L, H, sexe]);
    const duree = await page.evaluate(([m, t, mu, s, l, h]) => window.preparerVideo(m, t, mu, s, l, h), [m, titre, muscles, sexe, L, H]);
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(IPS), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "slow", "-crf", "19", "-maxrate", "7M", "-bufsize", "10M", "-movflags", "+faststart", "-r", String(IPS), fichier], { stdio: ["pipe", "inherit", "inherit"] });
    const attente = Math.max(0, N / IPS - duree), vitesse = Math.max(1, duree / (N / IPS));
    for (let i = 0; i < N; i++) {
      const t = i / IPS < attente / 2 ? 0 : Math.min(duree, (i / IPS - attente / 2) * vitesse);
      const u = await page.evaluate((t) => window.imageVideo(t), t % duree);
      if (!ff.stdin.write(Buffer.from(u.split(",")[1], "base64"))) await once(ff.stdin, "drain");
    }
    ff.stdin.end(); await once(ff, "close");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", fichier, "-vf", "select=not(mod(n\\,25)),scale=432:-1,tile=6x1", "-frames:v", "1", "-q:v", "3", `${dossier}/${cle}-planche.jpg`]);
    console.log(cle, m.id, `cycle ${duree.toFixed(2)} s`, vitesse > 1 ? `accéléré ×${vitesse.toFixed(2)}` : "tempo réel", (statSync(fichier).size / 1e6).toFixed(2) + " Mo");
  }
  await fermer();
}
