/**
 * Fumée : corps 3D, second lot (contexte graphique perdu, vingt ouvertures,
 * animations réduites, hors ligne, sans WebGL, écran de 320 px). Le scénario et la liste des points sont dans
 * fumee-anatomie.mjs.
 */
process.env.ANATOMIE_LOT = "cas";
await import("./fumee-anatomie.mjs");
