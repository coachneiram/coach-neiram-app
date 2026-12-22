/**
 * Pile des fenetres ouvertes (sous-pages et fenetres modales), et le geste
 * « retour ». Repris de l'app publique Neiram, adapte a une application web.
 *
 * Sur Android, le retour quittait l'application meme avec une fenetre
 * ouverte. Desormais il ferme la fenetre du dessus. Echap fait pareil.
 *
 * UNE SEULE entree d'historique (« sentinelle ») est posee, a la premiere
 * fenetre ouverte. On ne la retire jamais par programme : history.back()
 * est asynchrone, et fermer une fenetre pour en ouvrir une autre aussitot
 * fermerait la seconde. Le prix : apres une fermeture au doigt, un retour
 * peut ne rien faire. Un retour sans effet vaut mieux qu'une saisie perdue.
 */

const pile = [];
let sentinelle = false;
let branche = false;

function poserSentinelle() {
  if (typeof window === "undefined" || !window.history || typeof window.history.pushState !== "function" || sentinelle) return;
  try {
    window.history.pushState({ neiramFenetre: true }, "");
    sentinelle = true;
  } catch (e) {
    // Historique refuse par le navigateur : le bouton Retour de l'ecran suffit.
  }
}

function brancher() {
  if (branche || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  branche = true;
  window.addEventListener("popstate", () => {
    sentinelle = false;
    if (!pile.length) return;
    // Une autre fenetre reste dessous : le prochain retour doit la viser.
    if (pile.length > 1) poserSentinelle();
    fermerFenetreDuDessus();
    // Fermeture refusee (« Annuler ») : la fenetre est encore la une fois
    // l'ecran redessine, le prochain retour doit donc la viser aussi.
    setTimeout(() => { if (pile.length) poserSentinelle(); }, 80);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && pile.length) fermerFenetreDuDessus();
  });
}

/**
 * Inscrit une fenetre ouverte. `fermer` est appele si le retour la vise.
 * Rend la fonction qui la desinscrit (a appeler a la fermeture).
 */
export function inscrireFenetre(fermer) {
  brancher();
  poserSentinelle();
  const entree = { fermer };
  pile.push(entree);
  return () => {
    const i = pile.indexOf(entree);
    if (i !== -1) pile.splice(i, 1);
  };
}

export const fenetresOuvertes = () => pile.length;

/** Ferme la fenetre du dessus. Rend true si une fenetre a ete fermee. */
export function fermerFenetreDuDessus() {
  const entree = pile[pile.length - 1];
  if (!entree) return false;
  try {
    entree.fermer();
  } catch (e) {
    // Une fenetre qui echoue a se fermer ne doit pas bloquer le retour.
  }
  return true;
}
