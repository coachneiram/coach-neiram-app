/**
 * Bibliothèque d'exercices (sortie de ConstructeurSeances.jsx le 22
 * décembre 2026) : chercher, filtrer par matériel ou par muscle, regarder
 * le mouvement, choisir. Une ligne aérée par exercice.
 */

import { useMemo, useState } from "react";
import { CARDIO_FIELD_DEFS } from "../lib/catalogues.js";
import { cleExercice, filtrerBibliotheque } from "../lib/constructeur-seances.js";
import { modeleTrouve } from "../lib/machines-marques.js";
import { famillesPresentes, filtrerGroupes, musclePrincipal, musclesPresents, TEXTES_BIBLIOTHEQUE as T } from "../lib/bibliotheque-exercices.js";
import { TEXTES_DEBUTANT } from "../lib/seance-du-jour.js";
import { BoutonMouvement } from "./FicheExercice.jsx";
import { Plus, Trash2 } from "./icones.jsx";
import { Btn, IconBtn, LienTuto, Modal, SelectInput, TextInput } from "./primitives.jsx";

const detailDe = (item) => {
  if (item.mode === "cardio") return (item.fields || []).map((f) => CARDIO_FIELD_DEFS[f].label).join(" · ");
  // Exercice perso sans répétitions connues : pas de « 3× » orphelin.
  return item.defaults?.reps ? `${item.defaults?.sets || 3} × ${item.defaults.reps}${item.defaults?.repUnit === "sec" ? " s" : ""}` : "";
};

function Contenu({ groupes, recherche, onRecherche, onChoisir, onCreer, onOublier, onVoir }) {
  const [famille, setFamille] = useState("tous");
  const [muscle, setMuscle] = useState("");
  const muscles = useMemo(() => musclesPresents(groupes), [groupes.length]);
  const familles = famillesPresentes(groupes);
  const texte = recherche.trim();
  const visibles = filtrerGroupes(filtrerBibliotheque(groupes, recherche), { famille, muscle });
  const exact = texte && groupes.some((g) => g.items.some((it) => cleExercice(it.name) === cleExercice(texte)));
  const filtre = famille !== "tous" || !!muscle;

  return (
    <div className="biblio">
      <form
        data-exercice-tape=""
        onSubmit={(e) => {
          e.preventDefault();
          onCreer();
        }}
      >
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <TextInput
            aria-label={T.nomExercice}
            placeholder={TEXTES_DEBUTANT.chercher}
            value={recherche}
            maxLength={80}
            onChange={(e) => onRecherche(e.target.value)}
            style={{ flex: 1, minWidth: 0, minHeight: 48 }}
          />
          <LienTuto id="bibliotheque-exercices" />
        </div>
        {/* TEXTE-NOUVEAU
            Ajout d'un exercice absent de la bibliotheque directement depuis
            celle-ci, demande du coach du 2 octobre 2026. Depuis le 22
            decembre, la proposition n'apparait qu'une fois un nom tape. */}
        {texte && !exact && (
          <div className="biblio-creer">
            <span>Ton exercice n'est pas dans la liste ?</span>
            <Btn variant="ghost" icon={Plus} style={{ flexShrink: 0 }}>
              Ajouter
            </Btn>
          </div>
        )}
        {/* FIN-TEXTE-NOUVEAU */}
      </form>

      <div className="puces" role="group" aria-label={T.filtreMateriel}>
        {familles.map((f) => (
          <button key={f.id} type="button" data-famille={f.id} aria-pressed={famille === f.id} onClick={() => setFamille(f.id)}>
            {f.libelle}
          </button>
        ))}
      </div>
      {muscles.length > 0 && (
        <SelectInput
          aria-label={T.filtreMuscle}
          value={muscle}
          onChange={(e) => setMuscle(e.target.value)}
          options={[{ id: "", label: T.tousMuscles }, ...muscles.map((m) => ({ id: m, label: m }))]}
        />
      )}

      {!visibles.length && <p className="texte-doux">{filtre ? T.rien : TEXTES_DEBUTANT.rienTrouve}</p>}
      {!visibles.length && filtre && (
        <Btn
          variant="ghost"
          onClick={() => {
            setFamille("tous");
            setMuscle("");
          }}
        >
          {T.toutAfficher}
        </Btn>
      )}

      {visibles.map((groupe) => (
        <section key={groupe.group} data-groupe-exercices={groupe.group}>
          <h4 className="biblio-groupe">{groupe.group}</h4>
          {groupe.custom && groupe.note && <p className="texte-doux">{groupe.note}</p>}
          {groupe.items.map((item) => {
            const principal = musclePrincipal(item.name);
            const modele = modeleTrouve(item.name, recherche);
            const detail = [principal, detailDe(item)].filter(Boolean).join(" · ");
            return (
              <div key={item.name} className="biblio-ligne">
                <button type="button" className="biblio-choix" onClick={() => onChoisir(item)}>
                  <span className="ligne-titre">{item.name}</span>
                  {detail && <span className="ligne-detail">{detail}</span>}
                  {modele && <span className="ligne-detail" data-modele="">{modele}</span>}
                </button>
                <BoutonMouvement nom={item.name} onVoir={onVoir} court />
                {groupe.custom && (
                  <IconBtn libelle="Oublier cet exercice" onClick={() => onOublier(item.name)}>
                    <Trash2 size={16} />
                  </IconBtn>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

export function BibliothequeExercices({ open, onClose, ...reste }) {
  return (
    <Modal open={open} onClose={onClose} title={T.titre}>
      <Contenu {...reste} />
    </Modal>
  );
}
