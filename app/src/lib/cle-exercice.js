/** Nom d'exercice reduit a sa forme comparable (sans accents ni ponctuation). */
export const cleExercice = (nom) =>
  String(nom || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
