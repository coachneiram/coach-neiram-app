/**
 * Écrans de la carte cadeau DÉCLIC (4 décembre 2026).
 *
 *   - FormulaireCodeDeclic : saisie du code (accueil et écran bloquant) ;
 *   - EcranAccesDeclic     : écran plein, seul affiché quand l'accès est
 *                            bloqué (code à ressaisir, connexion requise) ;
 *   - EcranFinDeclic       : après la date de fin, SEUL écran de l'app ;
 *   - BandeauDeclic        : « Accès DÉCLIC : X jours restants » ;
 *   - ProgrammeDeclic      : onglet Séances (8 séances A/B, pointage) ;
 *   - ReglagesDeclic       : réglages réduits (prénom, carte, rappels).
 *
 * Tous les textes viennent de lib/carte-declic.js (TEXTES_DECLIC).
 */

import { useEffect, useState } from "react";
import { COLORS, POLICES } from "../tokens.js";
import { MSG_ACTIVATION } from "../lib/acces.js";
import { todayISO } from "../lib/dates.js";
import { envoyerEvenement } from "../lib/synchro-coach.js";
import {
  CONSIGNE_CHARGE,
  REPERES_ALIMENTAIRES,
  LIEN_WHATSAPP,
  MSG_DECLIC,
  SEANCES_DECLIC,
  TEXTES_DECLIC as T,
  activerCodeDeclic,
  activerCodeSuivi,
  compteurDeclic,
  normaliserCodeDeclic,
  debutCarte,
  pointageDeclic,
  pointeeLe,
  resumeDeclic,
  seanceDeclic,
  seancesDeclic
} from "../lib/carte-declic.js";
import { Btn, Card, Field, Modal, NumberInput, SectionTitle, TextArea, TextInput } from "../ui/primitives.jsx";
import { Dumbbell, Loader2, Send, X } from "../ui/icones.jsx";
import { LienAide, RappelsAppFermee } from "../ui/Annonces.jsx";
import { EffacerDonnees } from "../ui/EffacerDonnees.jsx";
import { PortionsDuJour } from "./Journal.jsx";
import { BoutonMouvement, FicheExercice } from "../ui/FicheExercice.jsx";

const VERSION_APP = typeof __VERSION_APP__ === "string" ? __VERSION_APP__ : "développement";

const styleAide = { fontSize: 12, color: COLORS.textMuted, lineHeight: 1.5, margin: "0 0 12px" };
const styleErreur = { fontSize: 12, color: COLORS.bad, margin: "8px 0 0", lineHeight: 1.5 };
const styleLigne = {
  display: "flex",
  justifyContent: "space-between",
  gap: 12,
  fontSize: 13,
  padding: "6px 0",
  borderBottom: "1px solid " + COLORS.border
};

function PageCentree({ children }) {
  return (
    <div style={{ minHeight: "100vh", background: COLORS.bg, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <Card style={{ maxWidth: 480, width: "100%" }}>{children}</Card>
    </div>
  );
}

function Titre({ children }) {
  return (
    <div style={{ textAlign: "center", marginBottom: 16 }}>
      <Dumbbell size={28} color={COLORS.gold} style={{ transform: "rotate(-20deg)" }} />
      <h1 style={{ fontFamily: POLICES.titre, fontSize: 22, fontWeight: 800, color: COLORS.text, textTransform: "uppercase", margin: "6px 0 0", letterSpacing: 0.5 }}>
        {children}
      </h1>
    </div>
  );
}

/** Saisie et activation d'un code. onResultat reçoit la réponse de activerCodeDeclic. */
export function FormulaireCodeDeclic({ onResultat, avecPrenom = false, onPrenom, accepteCodeClassique = false }) {
  const [code, setCode] = useState("");
  const [prenom, setPrenom] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(null);
  const activer = async () => {
    setEnCours(true);
    setErreur(null);
    // Écran de fin : Marien peut aussi donner un code de suivi classique
    // (8 caractères) ; il remplace alors la carte sur ce téléphone.
    const r = accepteCodeClassique && !normaliserCodeDeclic(code) ? await activerCodeSuivi(code) : await activerCodeDeclic(code);
    setEnCours(false);
    if (!r.ok && r.erreur !== "acces_expire") {
      setErreur(r.erreur);
      return;
    }
    if (onPrenom && prenom.trim()) onPrenom(prenom.trim());
    onResultat(r);
  };
  return (
    <div data-formulaire-declic>
      <p style={styleAide}>{T.explicationCode}</p>
      <Field label={T.champCode}>
        <TextInput
          data-code-declic
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={T.exempleCode}
          autoCapitalize="characters"
          autoComplete="one-time-code"
          maxLength={20}
        />
      </Field>
      {avecPrenom && (
        <Field label={T.prenom}>
          <TextInput data-prenom-declic value={prenom} maxLength={40} onChange={(e) => setPrenom(e.target.value)} />
        </Field>
      )}
      <div data-activer-declic>
        <Btn onClick={activer} disabled={enCours || code.replace(/[\s-]/g, "").length < 6} style={{ width: "100%" }}>
          {enCours ? T.enCours : T.activer}
        </Btn>
      </div>
      {erreur && (
        <p data-erreur-declic={erreur} style={styleErreur}>
          {MSG_DECLIC[erreur] || MSG_ACTIVATION[erreur] || MSG_DECLIC.indisponible}
        </p>
      )}
    </div>
  );
}

/**
 * Écran plein quand l'accès est bloqué : « code » (carte activée ailleurs,
 * retirée, état perdu) ou « connexion » (plus de 24 h sans vérification).
 * « verification » : vérification en cours, rien d'autre à faire.
 */
export function EcranAccesDeclic({ motif, remplace, onResultat, onReessayer }) {
  return (
    <PageCentree>
      <div data-ecran-acces-declic={motif}>
        <Titre>{motif === "connexion" ? T.connexionTitre : T.titreCode}</Titre>
        {motif === "verification" && (
          <p style={{ ...styleAide, textAlign: "center" }}>
            <Loader2 size={18} className="spin" color={COLORS.gold} /> {T.verification}
          </p>
        )}
        {motif === "connexion" && (
          <>
            <p style={styleAide}>{T.connexion}</p>
            <div data-reessayer-declic>
              <Btn onClick={onReessayer} style={{ width: "100%" }}>
                {T.reessayer}
              </Btn>
            </div>
          </>
        )}
        {motif === "code" && (
          <>
            {remplace && (
              <p data-declic-remplace style={{ ...styleAide, color: COLORS.warn }}>
                {T.remplace}
              </p>
            )}
            <FormulaireCodeDeclic onResultat={onResultat} accepteCodeClassique />
          </>
        )}
      </div>
    </PageCentree>
  );
}

/** Après la date de fin : résumé en lecture seule et contact de Marien. */
export function EcranFinDeclic({ seances, etat, onResultat }) {
  const r = resumeDeclic(seances, etat && etat.seancesServeur, debutCarte(etat));
  const [codeOuvert, setCodeOuvert] = useState(false);
  return (
    <PageCentree>
      <div data-ecran-fin-declic>
        <Titre>{T.finTitre}</Titre>
        <div data-resume-declic style={{ fontSize: 16, fontWeight: 700, color: COLORS.gold, textAlign: "center", marginBottom: 12 }}>
          {T.finResume(r.faites)}
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.text, marginBottom: 6 }}>{T.finCharges}</div>
        <div data-charges-declic style={{ marginBottom: 14 }}>
          {r.charges.length ? (
            r.charges.map((c) => (
              <div key={c.id} style={styleLigne}>
                <span style={{ color: COLORS.text }}>{T.ligneCharge(c)}</span>
              </div>
            ))
          ) : (
            <p style={styleAide}>{T.aucuneCharge}</p>
          )}
        </div>
        <p data-texte-fin-declic style={{ fontSize: 13.5, color: COLORS.text, lineHeight: 1.55, margin: "0 0 16px" }}>
          {T.finTexte}
        </p>
        <a
          data-whatsapp-declic
          href={LIEN_WHATSAPP}
          target="_blank"
          rel="noreferrer"
          style={{
            display: "block",
            textAlign: "center",
            background: COLORS.gold,
            color: COLORS.bg,
            fontWeight: 700,
            borderRadius: 12,
            padding: "13px 16px",
            textDecoration: "none",
            fontSize: 14.5
          }}
        >
          <Send size={16} style={{ verticalAlign: "-3px", marginRight: 6 }} />
          {T.ecrire}
        </a>
        <div style={{ marginTop: 18 }}>
          {!codeOuvert ? (
            <Btn variant="ghost" onClick={() => setCodeOuvert(true)} style={{ width: "100%" }}>
              {T.nouveauCode}
            </Btn>
          ) : (
            <FormulaireCodeDeclic onResultat={onResultat} accepteCodeClassique />
          )}
        </div>
      </div>
    </PageCentree>
  );
}

export function BandeauDeclic({ jours }) {
  if (jours == null) return null;
  return (
    <div
      data-bandeau-declic
      role="status"
      style={{
        background: COLORS.gold,
        color: COLORS.bg,
        fontWeight: 700,
        fontSize: 13,
        textAlign: "center",
        padding: "8px 12px",
        borderRadius: 10,
        margin: "0 0 12px"
      }}
    >
      {T.bandeau(jours)}
    </div>
  );
}

/** Onglet Séances d'un client DÉCLIC. */
export function ProgrammeDeclic({ profile, sessionsApi, etat, onToast }) {
  const seances = sessionsApi.items;
  const depuis = debutCarte(etat);
  const faites = compteurDeclic(seances, etat && etat.seancesServeur, depuis);
  const termine = faites >= SEANCES_DECLIC;
  const numero = Math.min(SEANCES_DECLIC, faites + 1);
  const s = seanceDeclic(numero);
  const aujourdhui = todayISO();
  const dejaPointee = pointeeLe(seances, aujourdhui, depuis);
  const [charges, setCharges] = useState({});
  const [duree, setDuree] = useState("");
  const [rpe, setRpe] = useState("");
  const [note, setNote] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [fiche, setFiche] = useState(null);

  const pointer = async () => {
    if (enCours || dejaPointee || termine) return;
    setEnCours(true);
    const maintenant = new Date();
    const heure = String(maintenant.getHours()).padStart(2, "0") + ":" + String(maintenant.getMinutes()).padStart(2, "0");
    const p = pointageDeclic({ numero, date: aujourdhui, heure, dureeMin: duree, rpe, note, charges });
    await sessionsApi.add(p.seance);
    // Le pointage part au coach (file d'attente si hors ligne).
    envoyerEvenement(profile, p.evenement).catch(() => null);
    setCharges({});
    setDuree("");
    setRpe("");
    setNote("");
    setEnCours(false);
    onToast && onToast(T.pointageOk(Math.min(SEANCES_DECLIC, faites + 1)));
  };

  const historique = seancesDeclic(seances, depuis).slice().reverse();

  return (
    <div data-programme-declic className="zone-seances">
      <FicheExercice nom={fiche} onFermer={() => setFiche(null)} />
      <Card style={{ marginBottom: 16 }}>
        <SectionTitle>{T.titreProgramme}</SectionTitle>
        <p style={styleAide}>{T.sousTitre}</p>
        <div data-compteur-declic style={{ fontSize: 20, fontWeight: 800, color: COLORS.gold, fontFamily: POLICES.titre }}>
          {T.compteur(faites)}
        </div>
      </Card>

      {termine ? (
        <Card style={{ marginBottom: 16 }}>
          <p data-declic-termine style={{ fontSize: 14, color: COLORS.text, lineHeight: 1.55, margin: 0 }}>
            {T.termine}
          </p>
        </Card>
      ) : (
        <Card style={{ marginBottom: 16 }}>
          <div data-seance-declic={s.lettre} data-numero-declic={s.numero}>
            <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.text, marginBottom: 2 }}>{T.prochaine(s.numero, s.lettre)}</div>
            <div style={{ fontSize: 12, color: COLORS.textMuted, marginBottom: 10 }}>{T.bloc(s.numero)}</div>
            <p style={{ ...styleAide, color: COLORS.text }}>{s.echauffement}</p>
            {s.exercices.map((e) => (
              <div key={e.id} data-exercice-declic={e.id} style={{ borderTop: "1px solid " + COLORS.border, padding: "10px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: COLORS.text }}>{e.nom}</span>
                  <span style={{ fontSize: 12.5, color: COLORS.gold, textAlign: "right" }}>{e.prescription}</span>
                </div>
                <BoutonMouvement nom={e.video || e.nom} onVoir={setFiche} style={{ margin: "10px 12px 0 0" }} />
                {e.lienVideo && (
                  <a href={e.lienVideo} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontSize: 13, color: COLORS.blue }}>
                    {T.video}
                  </a>
                )}
                {e.avecCharge && (
                  <div style={{ marginTop: 6 }}>
                    <Field label={T.charge}>
                      <TextInput
                        data-charge-declic={e.id}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        value={charges[e.id] ?? ""}
                        onChange={(ev) => setCharges({ ...charges, [e.id]: ev.target.value })}
                      />
                    </Field>
                  </div>
                )}
              </div>
            ))}
            <p style={{ ...styleAide, marginTop: 8 }}>{s.repos}</p>
            <p data-consigne-charge style={{ ...styleAide, color: COLORS.text }}>
              {CONSIGNE_CHARGE}
            </p>
          </div>

          {dejaPointee ? (
            <p data-declic-pointee style={{ ...styleAide, color: COLORS.good, margin: 0 }}>
              {T.pointeeAujourdhui}
            </p>
          ) : (
            <div data-pointage-declic>
              {/* RPE (et charges plus haut) en champ texte au clavier décimal :
                  un champ type="number" jette la virgule sur certains claviers,
                  « 62,5 » kg devenait 625 kg et un RPE « 6,5 » devenait 10
                  (constaté le 4 décembre 2026). pointageDeclic lit « , » et « . ». */}
              <Field label={T.duree}>
                <NumberInput data-duree-declic inputMode="numeric" value={duree} onChange={(e) => setDuree(e.target.value)} />
              </Field>
              <Field label={T.rpe}>
                <TextInput data-rpe-declic type="text" inputMode="decimal" autoComplete="off" value={rpe} onChange={(e) => setRpe(e.target.value)} />
              </Field>
              <Field label={T.note}>
                <TextArea data-note-declic value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <div data-pointer-declic>
                <Btn onClick={pointer} disabled={enCours} style={{ width: "100%" }}>
                  {T.pointer}
                </Btn>
              </div>
            </div>
          )}
        </Card>
      )}

      <Card style={{ marginBottom: 16 }}>
        <SectionTitle>{T.historique}</SectionTitle>
        <div data-historique-declic>
          {historique.length ? (
            historique.map((h, i) => (
              <div key={h.date + i} style={styleLigne}>
                <span style={{ color: COLORS.text }}>{T.ligneHistorique(h)}</span>
                <span style={{ color: COLORS.textMuted }}>{h.date.split("-").reverse().join("/")}</span>
              </div>
            ))
          ) : (
            <p style={styleAide}>{T.aucune}</p>
          )}
        </div>
      </Card>
    </div>
  );
}

/** Réglages réduits d'un client DÉCLIC. */
export function ReglagesDeclic({ open, onClose, profile, onSave, etat, seances, onOuvrirAide }) {
  const [prenom, setPrenom] = useState(profile?.name || "");
  // Réouverture : le prénom enregistré, pas une saisie abandonnée.
  useEffect(() => setPrenom(profile?.name || ""), [profile, open]);
  if (!profile) return null;
  const fin = etat && etat.expiresAt ? new Date(etat.expiresAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "—";
  return (
    <Modal open={open} onClose={onClose} title={T.reglagesTitre} iconeFermer={X}>
      <div data-reglages-declic>
        {onOuvrirAide && <LienAide onOuvrir={onOuvrirAide} />}
        <Field label={T.prenom}>
          <TextInput data-prenom value={prenom} maxLength={40} onChange={(e) => setPrenom(e.target.value)} />
        </Field>
        <div style={{ borderTop: "1px solid " + COLORS.border, paddingTop: 14, marginBottom: 14 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: COLORS.text, marginBottom: 6 }}>{T.maCarte}</div>
          <div style={styleLigne}>
            <span style={{ color: COLORS.textMuted }}>{T.finLe}</span>
            <span style={{ color: COLORS.text, fontWeight: 600 }}>{fin}</span>
          </div>
          <div style={styleLigne}>
            <span style={{ color: COLORS.textMuted }}>{T.joursRestants}</span>
            <span style={{ color: COLORS.text, fontWeight: 600 }}>{etat && etat.joursRestants != null ? etat.joursRestants : "—"}</span>
          </div>
          <div style={styleLigne}>
            <span style={{ color: COLORS.textMuted }}>{T.seancesFaites}</span>
            <span style={{ color: COLORS.text, fontWeight: 600 }}>{compteurDeclic(seances, etat && etat.seancesServeur, debutCarte(etat)) + "/" + SEANCES_DECLIC}</span>
          </div>
          <p style={{ ...styleAide, marginTop: 8 }}>{T.aideReglages}</p>
          <RappelsAppFermee profil={profile} seances={seances} enLigne={false} declic />
        </div>
        <Btn
          onClick={() => {
            onSave({ ...profile, name: prenom });
            onClose();
          }}
          style={{ width: "100%" }}
        >
          {T.enregistrer}
        </Btn>
        <EffacerDonnees />
        <p style={{ fontSize: 12, color: COLORS.textFaint, textAlign: "center", fontFamily: POLICES.chiffres, margin: "14px 0 0" }}>{VERSION_APP}</p>
      </div>
    </Modal>
  );
}

/**
 * Onglet Nutrition d'un client DÉCLIC : les repères de base de Marien et
 * le compteur des portions du jour (le même que celui du Journal), sans
 * calories, ni repas à noter, ni IA.
 */
export function ReperesDeclic({ form, onChanger }) {
  return (
    <div data-reperes-declic>
      <Card style={{ marginBottom: 16 }}>
        <SectionTitle>{T.reperesTitre}</SectionTitle>
        {REPERES_ALIMENTAIRES.map((r) => (
          <p key={r} style={{ ...styleAide, color: COLORS.text, fontSize: 13.5 }}>
            {r}
          </p>
        ))}
      </Card>
      <PortionsDuJour form={form} onChanger={onChanger} />
    </div>
  );
}
