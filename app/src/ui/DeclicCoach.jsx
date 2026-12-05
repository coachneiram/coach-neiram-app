/**
 * Espace coach — cartes cadeau DÉCLIC (4 décembre 2026).
 *
 * Créer un code, voir où en est chaque carte (activée, jours restants,
 * séances), terminer, convertir en suivi (présentiel ou en
 * ligne : l'application du client redevient complète, historique gardé).
 * Routes : POST /admin/declic/* (secret du coach en en-tête).
 */

import { useEffect, useState } from "react";
import { COLORS } from "../tokens.js";
import {
  ERREURS_ESPACE_COACH,
  TEXTES_DECLIC_COACH as T,
  declicConvertir,
  declicCreer,
  declicFin,
  declicListe,
  libelleValide
} from "../lib/espace-coach.js";
import { Btn, Card, SectionTitle, TextInput } from "./primitives.jsx";

const sDetail = { fontSize: 11.5, color: COLORS.textMuted, lineHeight: 1.45 };
const sLigne = { padding: "8px 0", borderBottom: `1px solid ${COLORS.border}` };
const sActions = { display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 };
const sCreation = {
  display: "flex",
  gap: 8,
  margin: "10px 0"
};

export function CarteDeclicCoach({ secret, tour = 0, agir, onErreur }) {
  const [cartes, setCartes] = useState([]);
  // Ventes Stripe payées dont l'e-mail n'est pas parti : code à transmettre.
  const [enAttente, setEnAttente] = useState([]);
  const [libelle, setLibelle] = useState("");
  const [nouveau, setNouveau] = useState(null);
  const recharger = async () => {
    const r = await agir(() => declicListe(secret));
    if (r) {
      setCartes(r.cartes || []);
      setEnAttente(r.ventesEnAttente || []);
    }
  };
  useEffect(() => {
    recharger();
  }, [secret, tour]);

  const creer = async () => {
    if (!libelleValide(libelle)) return onErreur(ERREURS_ESPACE_COACH["libelle-invalide"]);
    const r = await agir(() => declicCreer(libelle.trim(), secret));
    if (r) {
      setNouveau(r.code);
      setLibelle("");
      recharger();
    }
  };
  const action = async (fn, confirmation) => {
    if (confirmation && !window.confirm(confirmation)) return;
    if (await agir(fn, T.ok)) recharger();
  };

  return (
    <Card style={{ marginBottom: 16 }}>
      <div data-cartes-declic>
        <SectionTitle>{T.titre}</SectionTitle>
        <p style={sDetail}>{T.aide}</p>
        <div style={sCreation}>
          <TextInput data-libelle-declic value={libelle} maxLength={40} placeholder={T.libelle} onChange={(e) => setLibelle(e.target.value)} />
          <Btn onClick={creer}>{T.creer}</Btn>
        </div>
        {nouveau && (
          <div data-nouveau-code-declic style={{ fontSize: 14, fontWeight: 700, color: COLORS.gold, margin: "6px 0 10px", fontFamily: "IBM Plex Mono" }}>
            {T.nouveau(nouveau)}
          </div>
        )}
        {enAttente.length > 0 && (
          <div data-ventes-en-attente style={{ border: `1px solid ${COLORS.bad}`, borderRadius: 10, padding: "8px 10px", margin: "8px 0 12px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: COLORS.bad }}>{T.attenteTitre}</div>
            <p style={sDetail}>{T.attenteAide}</p>
            {enAttente.map((v, i) => (
              <div key={v.cree_le + "-" + i} data-vente-en-attente style={{ fontSize: 13, color: COLORS.text, fontFamily: "IBM Plex Mono", padding: "3px 0" }}>
                {T.attenteLigne(v)}
              </div>
            ))}
          </div>
        )}
        {cartes.length === 0 ? (
          <p style={sDetail}>{T.aucune}</p>
        ) : (
          cartes.map((c) => (
            <div key={c.client} data-carte-declic={c.statut} style={sLigne}>
              <div style={{ fontSize: 13, color: COLORS.text }}>{T.ligne(c)}</div>
              {c.statut !== "converti" && (
                <div style={sActions}>
                  {c.statut === "actif" && (
                    <Btn variant="ghost" onClick={() => action(() => declicFin(c.client, secret), T.confirmerFin(c.libelle))}>
                      {T.terminer}
                    </Btn>
                  )}
                  <Btn variant="ghost" onClick={() => action(() => declicConvertir(c.client, "en_ligne", secret), T.confirmerConversion(c.libelle, "en ligne"))}>
                    {T.enLigne}
                  </Btn>
                  <Btn variant="ghost" onClick={() => action(() => declicConvertir(c.client, "presentiel", secret), T.confirmerConversion(c.libelle, "présentiel"))}>
                    {T.presentiel}
                  </Btn>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
