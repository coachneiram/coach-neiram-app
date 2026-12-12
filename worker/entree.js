/**
 * Point d'entree du Worker « coach-neiram-proxy » (12/12/2026).
 *
 * - export default : le proxy public, inchange (coach-neiram-proxy.js).
 * - PlateformeEntrypoint : entree nommee, joignable SEULEMENT par une liaison
 *   de service declaree dans le Worker coach-neiram-os du meme compte
 *   Cloudflare ([[services]] binding = "APPLI", entrypoint =
 *   "PlateformeEntrypoint"). Aucune route publique, aucun secret. Elle ne
 *   propose que deux operations, limitees aux clients que la plateforme a
 *   elle-meme crees : voir plateformeAcces / plateformeRevoquer.
 *
 * Fichier separe : « cloudflare:workers » n'existe pas sous Node, les tests
 * importent coach-neiram-proxy.js directement.
 */
import { WorkerEntrypoint } from "cloudflare:workers";
import proxy, { plateformeAcces, plateformeRevoquer } from "./coach-neiram-proxy.js";

export default proxy;

export class PlateformeEntrypoint extends WorkerEntrypoint {
  async acces(demande) {
    return plateformeAcces(this.env, demande);
  }
  async revoquer(demande) {
    return plateformeRevoquer(this.env, demande);
  }
}
