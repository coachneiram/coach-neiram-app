/** Geste retour : il ferme la fenetre du dessus, et reste actif apres un « Annuler ». */
import { test } from "node:test";
import assert from "node:assert/strict";

test("après un refus de fermer, le retour suivant vise encore la fenêtre", async () => {
  const ecoute = {}; let posees = 0;
  globalThis.window = { history: { pushState: () => { posees++; } }, addEventListener: (n, f) => { ecoute[n] = f; } };
  const { inscrireFenetre, fenetresOuvertes } = await import("../app/src/ui/pile-fenetres.js");
  let accepte = false, demandes = 0, sortir;
  sortir = inscrireFenetre(() => { demandes++; if (accepte) sortir(); });
  assert.equal(posees, 1);
  ecoute.popstate();
  await new Promise((k) => setTimeout(k, 120));
  assert.equal(demandes, 1);
  assert.equal(fenetresOuvertes(), 1);
  assert.equal(posees, 2, "l'entrée d'historique est reposée");
  accepte = true; ecoute.popstate();
  await new Promise((k) => setTimeout(k, 120));
  assert.equal(demandes, 2);
  assert.equal(fenetresOuvertes(), 0);
  assert.equal(posees, 2, "rien n'est reposé quand la fenêtre est fermée");
});
