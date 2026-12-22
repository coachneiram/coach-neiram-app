/**
 * Titre d'un rayon de la liste de courses : l'emoji en tete du libelle du
 * catalogue (« 🍎 Fruits ») devient l'icone de la section, le reste son nom.
 * Un libelle sans emoji garde son texte entier, sans icone.
 */
export function titreRayon(libelle) {
  const m = String(libelle || "").match(/^(\p{Extended_Pictographic}[\p{Extended_Pictographic}\u200d\ufe0f\p{Emoji_Modifier}]*)\s+(.+)$/u);
  return m ? { icone: m[1], nom: m[2] } : { icone: null, nom: String(libelle || "") };
}
