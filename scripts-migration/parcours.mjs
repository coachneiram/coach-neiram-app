/**
 * Parcours communs aux fumées depuis la refonte du 22 décembre 2026 : le
 * Journal et l'onglet Séances rangent leurs cartes derrière des tuiles. Les
 * fumées ouvrent la tuile avant de lire la carte ; leurs vérifications ne
 * changent pas.
 */

/** Ouvre une ou plusieurs tuiles à la suite : ouvrirTuile(page, "progres", "trophees"). */
export async function ouvrirTuile(page, ...ids) {
  for (const id of ids) {
    await page.locator(`[data-tuile="${id}"]`).last().click();
    await page.waitForTimeout(350);
  }
}

/** Referme toutes les sous-pages ouvertes, la plus récente d'abord. */
export async function fermerTuiles(page) {
  for (let k = 0; k < 4 && (await page.locator("[data-sous-page-retour]").count()); k++) {
    await page.locator("[data-sous-page-retour]").last().click();
    await page.waitForTimeout(350);
  }
}

/** Ouvre un bloc replié s'il est fermé (« Ajouter un exercice », « Fin de séance »…). */
export async function ouvrirRepli(page, id) {
  const bouton = page.locator(`[data-repli="${id}"] button`).first();
  if ((await bouton.getAttribute("aria-expanded")) !== "true") await bouton.click();
  await page.waitForTimeout(250);
}

/** Déplie un repas du Journal pour voir ses aliments et ses actions. */
export async function ouvrirRepas(page, id) {
  const bouton = page.locator(`[data-repas="${id}"] button[aria-expanded]`).first();
  if ((await bouton.getAttribute("aria-expanded")) !== "true") await bouton.click();
  await page.waitForTimeout(250);
}

/** « Ajouter un exercice », depuis la séance en cours comme depuis une séance type. */
export async function ouvrirBibliotheque(page) {
  if (await page.locator('[data-repli="ajouter-exercice"]').count()) await ouvrirRepli(page, "ajouter-exercice");
  await page.getByRole("button", { name: "Ajouter un exercice", exact: true }).last().click();
  await page.waitForTimeout(400);
}

/** Séance en cours : ouvre l'exercice de rang i, un seul à la fois. */
export async function ouvrirExercice(page, i) {
  const ligne = page.locator(`[data-ouvrir-exercice="${i}"]`);
  if (await ligne.count()) await ligne.click();
  await page.waitForTimeout(350);
}

/** Applique `lire` à chaque tuile de l'écran, sous-tuiles comprises, et rend les résultats. */
export async function pourChaqueTuile(page, lire, dans = page) {
  const ids = await dans.locator("[data-tuile]").evaluateAll((l) => l.map((e) => e.dataset.tuile));
  const sortie = [];
  for (const id of ids) {
    const avant = await page.locator("[data-sous-page]").count();
    await dans.locator(`[data-tuile="${id}"]`).click();
    await page.waitForTimeout(350);
    const sousPage = page.locator("[data-sous-page]").last();
    sortie.push(await lire(id, sousPage));
    if (!avant) sortie.push(...(await pourChaqueTuile(page, lire, sousPage)));
    await page.locator("[data-sous-page-retour]").last().click();
    await page.waitForTimeout(350);
  }
  return sortie;
}

/** Tout le texte d'un écran : la page, puis chaque sous-page. */
export async function texteComplet(page) {
  const textes = await pourChaqueTuile(page, (id, sousPage) => sousPage.innerText());
  return [await page.locator("body").innerText(), ...textes].join("\n");
}

/** Historique : déplie la séance de rang i (0 = la plus récente) pour lire ses exercices. */
export async function ouvrirSeanceFaite(page, i = 0) {
  const bouton = page.locator("[data-seance-faite]").nth(i).locator("button[aria-expanded]").first();
  if ((await bouton.getAttribute("aria-expanded")) !== "true") await bouton.click();
  await page.waitForTimeout(250);
}
