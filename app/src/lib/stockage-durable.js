/**
 * Demande au navigateur de ne pas effacer le suivi de lui-meme.
 *
 * Quand le telephone manque de place, le navigateur peut vider les donnees
 * des sites. Ici, c'est la seule copie du suivi. La demande est silencieuse
 * sur Safari et Chrome ; Firefox pose la question. Le navigateur peut
 * refuser : la sauvegarde reste le vrai filet.
 */
export async function demanderStockageDurable(env = globalThis) {
  const s = env.navigator?.storage;
  if (!s?.persist) return false;
  try {
    return (await s.persisted?.()) || (await s.persist());
  } catch (e) {
    return false;
  }
}
