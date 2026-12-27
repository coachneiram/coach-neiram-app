/**
 * Saisie décimale « à la française » (5 décembre 2026).
 *
 * Dans Chromium (Android comme l'émulation iPhone), un champ
 * `type="number"` JETTE la virgule : « 62,5 » kg devient 625 kg, un RPE
 * « 6,5 » devient 65. Constaté sur la carte DÉCLIC (PR #133) puis vérifié
 * sur tous les champs décimaux. Un champ texte au clavier décimal garde la
 * virgule ; elle est convertie ici en point, une seule fois, avant que la
 * valeur n'atteigne l'écran qui la lit : tout le reste de l'application
 * (parseFloat, Number, num) continue de lire un point.
 *
 * Seuls les chiffres et un séparateur passent (pas de signe : aucun champ
 * décimal de l'application n'accepte de valeur négative). La
 * valeur gardée est toujours un nombre bien écrit (27 décembre 2026) :
 * « 70, » donne 70, « ,5 » donne 0.5, et un séparateur seul ne vaut rien.
 */
export function saisieDecimale(brut) {
  let s = String(brut ?? "").replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const i = s.indexOf(".");
  if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, "");
  s = s.replace(/\.$/, "");
  return s.startsWith(".") ? `0${s}` : s;
}

/** Un pas non entier (« 0.1 », « 0.5 », « 0.25 ») désigne un champ décimal. */
export const pasDecimal = (step) => step != null && step !== "" && !Number.isInteger(Number(step));

/**
 * Ce que le champ affiche pendant la frappe : chiffres et UN séparateur,
 * tel que tapé (virgule ou point). « 62,5 » reste « 62,5 ».
 */
export function brouillonDecimal(brut) {
  let s = String(brut ?? "").replace(/[^0-9.,]/g, "");
  const i = s.search(/[.,]/);
  if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/[.,]/g, "");
  return s;
}

/** Le brouillon correspond-il à la valeur enregistrée par l'écran ? */
export function memeValeur(brouillon, valeur) {
  const vide = valeur == null || valeur === "";
  if (brouillon === "") return vide;
  // Séparateur seul (« , » tapé en premier) : vaut un champ vide, on le laisse affiché.
  if (/^[.,]$/.test(brouillon)) return vide;
  if (vide) return false;
  const b = Number(saisieDecimale(brouillon));
  const v = Number(String(valeur).replace(",", "."));
  return Number.isFinite(b) && b === v;
}

/** Valeur enregistrée affichée à la française : 70.4 → « 70,4 ». */
export const afficherDecimal = (valeur) => (valeur == null ? "" : String(valeur).replace(".", ","));

/**
 * Taille lue a la sortie du champ, en centimetres : « 1,78 » (metres) donne
 * 178 et non 18. Pendant la frappe, le nombre tape reste tel quel.
 */
export function tailleEnCm(valeur) {
  const n = Number(valeur);
  if (valeur === "" || valeur == null || !Number.isFinite(n)) return "";
  return Math.round(n >= 1 && n < 3 ? n * 100 : n);
}

/** Le meme calcul au moment d'enregistrer, si le champ n'a pas perdu le focus. */
export const profilTailleEnCm = (profil) => (profil && profil.heightCm ? { ...profil, heightCm: tailleEnCm(profil.heightCm) } : profil);
