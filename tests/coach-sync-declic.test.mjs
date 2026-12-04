/**
 * Script Google v2.8 : carte cadeau DÉCLIC.
 *  - « declic » : une séance pointée → ligne Journal (Type declic, Statut tenu), aucun mail ;
 *  - « alerte_declic_fin » : ligne Alertes + un mail ⚠️, puis anti-doublon 12 h.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { creerScript } from "./doublure-apps-script.mjs";

const CLASSEUR_DU_COACH = {
  Journal: ["Reçu le", "Client", "Type", "Date séance", "Créneau", "Lieu", "Heure réelle", "Retard", "Durée", "RPE", "Détail", "Statut", "Motif", "Message", "Brut"],
  Erreurs: ["Recu le", "Erreur", "Donnees brutes"],
  Adherence: ["Reçu le", "Client", "Semaine", "Tenus", "Résolus", "Manqués", "Décalés/Rattrapés", "% respect"],
  Alertes: ["Reçu le", "Client", "Type", "Détail", "Traité"]
};

describe("v2.8 : carte DÉCLIC", () => {
  test("une séance DÉCLIC s'écrit au Journal, Type declic, Statut tenu, sans mail", () => {
    const s = creerScript({ entetesExistants: CLASSEUR_DU_COACH });
    const r = s.poster({ type: "declic", client: "Client test", date: "2026-12-04", dureeMin: 45, rpe: 7, note: "Séance A 3/8" });
    assert.notEqual(r.statut, "erreur", JSON.stringify(r));
    const j = s.lignes("Journal");
    assert.equal(j.length, 1);
    assert.equal(j[0].Type, "declic");
    assert.equal(j[0].Statut, "tenu");
    assert.equal(String(j[0]["Durée"]), "45");
    assert.equal(String(j[0].RPE), "7");
    assert.equal(s.lignes("Alertes").length, 0);
    assert.equal(s.mails.length, 0);
    assert.equal(s.lignes("Erreurs").length, 0);
  });

  test("alerte_declic_fin : Alertes + un mail, le second dans les 12 h est retenu", () => {
    const s = creerScript({ entetesExistants: CLASSEUR_DU_COACH });
    s.poster({ type: "alerte_declic_fin", client: "Client test", niveau: "attention", message: "DÉCLIC : programme terminé (8/8 séances)." });
    assert.equal(s.lignes("Alertes").length, 1);
    assert.equal(s.mails.length, 1);
    assert.match(s.mails[0].sujet, /fin de carte DÉCLIC/);
    assert.match(s.mails[0].corps, /99 €/);
    assert.doesNotMatch(s.mails[0].corps, /undefined|NaN/);
    s.poster({ type: "alerte_declic_fin", client: "Client test", niveau: "attention", message: "DÉCLIC : J+21." });
    assert.equal(s.lignes("Alertes").length, 2);
    assert.equal(s.mails.length, 1, "anti-doublon 12 h");
  });

  test("le niveau par défaut d'alerte_declic_fin est attention (mail même sans niveau)", () => {
    const s = creerScript({ entetesExistants: CLASSEUR_DU_COACH });
    s.poster({ type: "alerte_declic_fin", client: "Autre", message: "DÉCLIC : J+21." });
    assert.equal(s.mails.length, 1);
  });
});
