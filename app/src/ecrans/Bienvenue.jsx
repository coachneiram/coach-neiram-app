/**
 * Premier lancement.
 *
 * Portage de Onboarding (index.html 4744). C'est le seul ecran qu'un
 * nouveau client voit avant tout le reste, et le seul dont depend tout le
 * reste : sans age, taille et poids, aucun objectif calorique ne peut etre
 * calcule, et la moitie de l'application n'a rien a afficher.
 *
 * D'ou les trois seuls champs obligatoires : le strict necessaire au calcul.
 * Tout le reste a une valeur par defaut raisonnable et se corrige plus tard
 * dans les reglages — on ne retient pas quelqu'un a la porte pour lui
 * demander son type de metier.
 *
 * ─────────────────────────────────────────────────────────────────────
 * POURQUOI LA RESTAURATION EST ICI, ET PAS SEULEMENT DANS LES REGLAGES
 * ─────────────────────────────────────────────────────────────────────
 *
 * Quelqu'un qui change de telephone, ou qui reinstalle apres avoir vide son
 * navigateur, arrive precisement sur cet ecran. Tant que « Restaurer » ne
 * vivait que dans les reglages — inaccessibles sans profil — il devait
 * ressaisir a la main tout ce que son fichier de sauvegarde allait de toute
 * facon remplacer. Et rien ne lui disait que le fichier suffisait.
 *
 * Deux differences assumees avec l'ecran des reglages :
 *
 *   - aucune demande de confirmation : il n'y a rien a ecraser ici. La
 *     phrase « les donnees actuelles seront remplacees » serait fausse, et
 *     effrayante au pire moment ;
 *   - le bouton reste discret et second. La voie normale est de creer un
 *     profil ; la restauration ne concerne que ceux qui reviennent.
 *
 * ─────────────────────────────────────────────────────────────────────
 * « J'AI UN CODE FEU VERT » (25 novembre 2026)
 * ─────────────────────────────────────────────────────────────────────
 *
 * En tete : le membre Feu Vert entre le code donne par Marien, et rien
 * d'autre (prenom optionnel). Le code est active, le proxy renvoie la
 * cohorte, le parcours et le debut fixes par Marien, et le profil Feu Vert
 * est cree pre-regle. C'est desormais la SEULE facon de creer un profil
 * Feu Vert : le choix manuel de la formule a disparu, pour qu'un client
 * individuel ou un inconnu ne puisse pas se mettre en Feu Vert lui-meme.
 *
 * ─────────────────────────────────────────────────────────────────────
 * UN CODE AVANT TOUT NOUVEAU SUIVI (22 decembre 2026)
 * ─────────────────────────────────────────────────────────────────────
 *
 * « Creer mon suivi » et « J'ai deja une sauvegarde » demandent d'abord un
 * code (lib/entree.js), sauf si ce telephone en a deja un. Sans cela, le
 * lien seul ouvrait l'application a tout le monde.
 *
 * ─────────────────────────────────────────────────────────────────────
 * PAR ETAPES (22 decembre 2026)
 * ─────────────────────────────────────────────────────────────────────
 *
 * Le formulaire faisait 2 500 px d'un bloc. Une question par ecran : la
 * porte d'entree, puis les cinq groupes du profil. Memes champs, memes
 * valeurs enregistrees, memes trois champs obligatoires (etape 1).
 */

import { profilTailleEnCm } from "../lib/saisie-decimale.js";
import { useEffect, useRef, useState } from "react";
import { accesActuel } from "../lib/acces.js";
import { MSG_ENTREE, accesConnu, ouvrirAcces } from "../lib/entree.js";
import { MSG_REJOINDRE, profilFeuVert, reglagesDuServeur, rejoindreFeuVert } from "../lib/feu-vert.js";
import { TEXTES_ACCUEIL_FEU_VERT as TA } from "../lib/textes-feu-vert.js";
import { COLORS } from "../tokens.js";
import { PROFIL_PAR_DEFAUT } from "../lib/profil.js";
import { ChampsProfil, SECTIONS_PROFIL } from "./ChampsProfil.jsx";
import { Btn, Field, TextInput } from "../ui/primitives.jsx";
import { ChevronLeft, Dumbbell, Upload } from "../ui/icones.jsx";
import { FeuTricolore } from "../ui/icones-feu-vert.jsx";
import { TEXTE_SANS_PHOTOS, messageErreurRestauration, restaurerDepuisFichier, restaurerSansPhotos } from "../lib/sauvegarde-fichier.js";
import { TEXTES_DECLIC as TD, profilConverti, profilDeclic } from "../lib/carte-declic.js";
import { TEXTES_ACCUEIL as T } from "../lib/textes-ecrans.js";
import { FormulaireCodeDeclic } from "./Declic.jsx";

export function Bienvenue({ onSave, declicEnAttente = false, onEtatDeclic }) {
  const [valeur, setValeur] = useState(PROFIL_PAR_DEFAUT);
  // 0 : la porte d'entree ; 1 a 5 : les groupes du profil.
  const [etape, setEtape] = useState(0);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [etape]);
  // Carte DÉCLIC (4/12/2026) : le code, puis le prénom ; rien d'autre (programme
  // en autonomie et repères de base : ni calories ni objectifs à calculer).
  // Carte déjà activée sur ce téléphone sans profil : directement l'étape profil.
  const [etapeDeclic, setEtapeDeclic] = useState(declicEnAttente ? "profil" : null);
  const [profilD, setProfilD] = useState({ ...PROFIL_PAR_DEFAUT });
  const resultatDeclic = (r) => {
    if (onEtatDeclic) onEtatDeclic();
    if (!r.ok) return; // carte terminée : l'application affiche l'écran de fin
    if (r.type === "declic") setEtapeDeclic("profil");
    else {
      // Carte déjà convertie par Marien : profil complet, coaching choisi par lui.
      setEtapeDeclic(null);
      setValeur(profilConverti(valeur, r.type));
      setEtape(1);
    }
  };
  const [erreur, setErreur] = useState(null);
  const champFichier = useRef(null);

  // Age, taille et poids : sans eux, computeTargets n'a rien a calculer.
  const peutEnregistrer = valeur.age && valeur.heightCm && valeur.startWeightKg;

  // « J'ai un code Feu Vert » : formulaire ouvert, code, prenom, envoi, erreur.
  const [codeOuvert, setCodeOuvert] = useState(false);
  const [code, setCode] = useState("");
  const [prenom, setPrenom] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreurCode, setErreurCode] = useState(null);

  // Porte d'entree : ce que la personne voulait faire (« creer » ou « sauvegarde »).
  const [porte, setPorte] = useState(null);
  const [accesOk, setAccesOk] = useState(false);

  const demander = (suite) => {
    if (accesConnu()) return suite === "creer" ? setEtape(1) : champFichier.current?.click();
    setCode("");
    setErreurCode(null);
    setAccesOk(false);
    setPorte(suite);
  };

  const entrer = async (evenement) => {
    evenement.preventDefault();
    if (enCours) return;
    setEnCours(true);
    setErreurCode(null);
    const r = await ouvrirAcces(code);
    setEnCours(false);
    if (!r.ok) {
      // Code d'une carte DÉCLIC : son propre formulaire, qui ouvre la carte.
      if (r.erreur === "carte-non-convertie") {
        setPorte(null);
        setEtapeDeclic("code");
        return;
      }
      setErreurCode(r.message || MSG_ENTREE[r.erreur] || MSG_ENTREE.indisponible);
      return;
    }
    if (porte === "sauvegarde") {
      setAccesOk(true); // le choix du fichier demande un nouveau geste
      return;
    }
    const feuVert = r.feuVert ? reglagesDuServeur(r) : null;
    if (feuVert) {
      onSave(profilFeuVert({ ...PROFIL_PAR_DEFAUT }, feuVert));
      return;
    }
    setPorte(null);
    setEtape(1);
  };

  const rejoindre = async (avecCode) => {
    setEnCours(true);
    setErreurCode(null);
    const r = await rejoindreFeuVert(avecCode ? code : null);
    setEnCours(false);
    if (!r.ok) {
      setErreurCode(r.erreur);
      return;
    }
    const nom = prenom.trim();
    onSave(profilFeuVert({ ...PROFIL_PAR_DEFAUT, ...(nom ? { name: nom } : {}) }, r.reglages));
  };

  // Fichier qui ne tient pas a cause de ses photos : second essai propose.
  const [tropGros, setTropGros] = useState(null);
  const restaurer = async (evenement) => {
    const fichier = evenement.target.files[0];
    // Le champ est vide APRES lecture : sans cela, rechoisir le meme
    // fichier ne declenche aucun evenement et l'ecran semble bloque.
    evenement.target.value = "";
    if (!fichier) return;
    if (!accesConnu()) return demander("sauvegarde");
    await lancerRestauration(fichier, restaurerDepuisFichier);
  };

  const lancerRestauration = async (fichier, restaurerFichier) => {
    setErreur(null);
    setTropGros(null);
    try {
      await restaurerFichier(fichier);
      // Rechargement plutot que remontee d'etat : la restauration a
      // reecrit TOUT le stockage, et l'application doit repartir de la.
      window.location.reload();
    } catch (e) {
      setTropGros(e.photos ? fichier : null);
      setErreur(messageErreurRestauration(e.code, e.photos));
    }
  };

  const retour = (action) => (
    <button type="button" className="accueil-retour" onClick={action}>
      <ChevronLeft size={18} /> {T.retour}
    </button>
  );

  if (etape > 0) {
    const section = SECTIONS_PROFIL[etape - 1];
    const derniere = etape === SECTIONS_PROFIL.length;
    return (
      <div className="accueil" data-etape-accueil={section}>
        <div className="accueil-haut">
          {retour(() => setEtape(etape - 1))}
          <span>{T.etape(etape, SECTIONS_PROFIL.length)}</span>
        </div>
        <div className="accueil-progression" aria-hidden="true">
          {SECTIONS_PROFIL.map((id, i) => (
            <span key={id} className={i < etape ? "fait" : undefined} />
          ))}
        </div>
        <div className="accueil-corps">
          <h1>{T.etapes[section].titre}</h1>
          <p className="accueil-aide">{T.etapes[section].aide}</p>
          <ChampsProfil key={section} value={valeur} onChange={setValeur} sections={[section]} />
        </div>
        <div className="accueil-bas">
          {!peutEnregistrer && <p>{T.manque}</p>}
          {derniere ? (
            <Btn onClick={() => onSave(profilTailleEnCm(valeur))} disabled={!peutEnregistrer} style={{ width: "100%" }}>
              Commencer le suivi
            </Btn>
          ) : (
            <Btn onClick={() => setEtape(etape + 1)} disabled={!peutEnregistrer} style={{ width: "100%" }}>
              {T.continuer}
            </Btn>
          )}
        </div>
      </div>
    );
  }

  const champSauvegarde = (
    <input
      type="file"
      accept="application/json,.json"
      ref={champFichier}
      style={{ display: "none" }}
      onChange={restaurer}
    />
  );

  // L'erreur s'affiche a deux endroits (code entre, ou deja connu) : le bouton aussi.
  const boutonSansPhotos = tropGros && (
    <Btn variant="ghost" onClick={() => lancerRestauration(tropGros, restaurerSansPhotos)} style={{ width: "100%", marginTop: 10 }}>
      {TEXTE_SANS_PHOTOS}
    </Btn>
  );

  if (porte) {
    return (
      <div className="accueil porte" data-etape-accueil="code">
        <div className="accueil-haut">
          {retour(() => {
            setPorte(null);
            setErreurCode(null);
          })}
        </div>
        <div className="accueil-marque">
          <Dumbbell size={34} color={COLORS.gold} style={{ transform: "rotate(-20deg)" }} />
          <h1>{accesOk ? T.codeReconnu : T.codeTitre}</h1>
          <p className="accueil-aide">{accesOk ? T.codeReconnuAide : T.codeAide}</p>
        </div>
        {accesOk ? (
          <>
            {champSauvegarde}
            <Btn icon={Upload} onClick={() => champFichier.current?.click()} style={{ width: "100%" }}>
              {T.choisirSauvegarde}
            </Btn>
            {erreur && (
              <p role="alert" className="accueil-erreur">
                {erreur}
              </p>
            )}
            {boutonSansPhotos}
          </>
        ) : (
          <form data-porte-code onSubmit={entrer}>
            <Field label={T.codeChamp}>
              <TextInput
                data-code-entree
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={T.codeExemple}
                autoCapitalize="characters"
                autoComplete="one-time-code"
              />
            </Field>
            <Btn disabled={enCours || code.replace(/[\s-]/g, "").length < 8} style={{ width: "100%" }}>
              {enCours ? T.codeEnCours : T.continuer}
            </Btn>
            {erreurCode && (
              <p data-erreur-code-entree role="alert" className="accueil-erreur">
                {erreurCode}
              </p>
            )}
            <p className="accueil-note">{T.codeSans}</p>
          </form>
        )}
      </div>
    );
  }

  // Un code en cours de saisie occupe tout l'ecran : une question a la fois.
  const saisieCode = codeOuvert || etapeDeclic !== null;
  return (
    <div className="accueil porte" data-etape-accueil="entree">
      {(codeOuvert || etapeDeclic === "code") && (
        <div className="accueil-haut">
          {retour(() => {
            setCodeOuvert(false);
            setErreurCode(null);
            setEtapeDeclic(null);
          })}
        </div>
      )}
      <div className="accueil-marque">
        <Dumbbell size={34} color={COLORS.gold} style={{ transform: "rotate(-20deg)" }} />
        <h1>Coach Neiram</h1>
        {!saisieCode && <p className="accueil-aide">{T.accroche}</p>}
      </div>

      {!saisieCode && (
        <>
          <Btn onClick={() => demander("creer")} style={{ width: "100%", minHeight: 52 }}>
            {T.creer}
          </Btn>
          <div className="accueil-deja">{T.dejaCode}</div>
        </>
      )}

      {etapeDeclic === null && (
        <div data-accueil-feu-vert>
          {!codeOuvert ? (
            <Btn variant="ghost" icon={FeuTricolore} onClick={() => setCodeOuvert(true)} style={{ width: "100%" }}>
              {TA.bouton}
            </Btn>
          ) : (
            <div data-formulaire-code-feu-vert>
              <Field label={TA.code}>
                <TextInput
                  data-code-feu-vert
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={TA.code}
                  autoCapitalize="characters"
                  autoComplete="one-time-code"
                />
              </Field>
              <Field label={TA.prenom}>
                <TextInput data-prenom-feu-vert value={prenom} maxLength={40} onChange={(e) => setPrenom(e.target.value)} />
              </Field>
              <Btn onClick={() => rejoindre(true)} disabled={enCours || code.replace(/[\s-]/g, "").length < 8} style={{ width: "100%" }}>
                {enCours ? TA.enCours : TA.activer}
              </Btn>
              {erreurCode === "non-inscrit" && accesActuel() && (
                <Btn variant="ghost" onClick={() => rejoindre(false)} disabled={enCours} style={{ width: "100%", marginTop: 12 }}>
                  {TA.reessayer}
                </Btn>
              )}
              {erreurCode && (
                <p data-erreur-code-feu-vert role="alert" className="accueil-erreur">
                  {MSG_REJOINDRE[erreurCode] || MSG_REJOINDRE.indisponible}
                </p>
              )}
              <p className="accueil-note">{TA.aide}</p>
            </div>
          )}
        </div>
      )}

      {!codeOuvert && (
        <div data-accueil-declic>
          {etapeDeclic === null && (
            <Btn variant="ghost" onClick={() => setEtapeDeclic("code")} style={{ width: "100%" }}>
              {TD.boutonAccueil}
            </Btn>
          )}
          {etapeDeclic === "code" && <FormulaireCodeDeclic avecPrenom onPrenom={(n) => setProfilD((p) => ({ ...p, name: n }))} onResultat={resultatDeclic} />}
          {etapeDeclic === "profil" && (
            <div data-profil-declic>
              <h2>{TD.profilTitre}</h2>
              <p className="accueil-aide">{TD.profilAide}</p>
              <Field label={TD.prenom}>
                <TextInput data-prenom-profil-declic value={profilD.name || ""} maxLength={40} onChange={(e) => setProfilD({ ...profilD, name: e.target.value })} />
              </Field>
              <div data-commencer-declic>
                <Btn onClick={() => onSave(profilDeclic(profilD))} style={{ width: "100%" }}>
                  {TD.commencer}
                </Btn>
              </div>
            </div>
          )}
        </div>
      )}

      {!saisieCode && (
        <>
          {/* TEXTE-NOUVEAU
              Tout ce bloc est nouveau : l'application d'origine n'offrait
              aucune restauration avant la creation d'un profil. C'est le
              correctif lui-meme, il ne peut donc pas exister dans l'original.
              « J'ai déjà une sauvegarde » est formule du point de vue de la
              cliente qui revient, pas du mecanisme. */}
          {champSauvegarde}
          <Btn variant="ghost" icon={Upload} onClick={() => demander("sauvegarde")} style={{ width: "100%" }}>
            J'ai déjà une sauvegarde
          </Btn>
          <p className="accueil-note">
            Tu changes de téléphone ? Reprends ton fichier de sauvegarde, rien ne sera perdu.
          </p>
          {erreur ? (
            <p role="alert" className="accueil-erreur">
              {erreur}
            </p>
          ) : null}
          {boutonSansPhotos}
          {/* FIN-TEXTE-NOUVEAU */}
        </>
      )}
    </div>
  );
}
