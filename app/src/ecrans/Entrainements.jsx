/**
 * Ecran Entrainements.
 *
 * Portage de EntrainementsTab (index.html, ligne 4386) : c'est un
 * aiguillage, pas un ecran a lui seul. Ce qu'il affiche depend de deux
 * reglages du profil :
 *
 *  - le MODE D'ENTRAINEMENT : « sheets » quand le programme vit dans un
 *    Google Sheets prepare par le coach, « app » quand le client construit
 *    ses seances dans l'application ;
 *  - le MODE DE COACHING : en ligne ou en presentiel. Le coaching en ligne
 *    ajoute les creneaux, la semaine difficile et la bibliotheque de
 *    seances sans materiel.
 *
 * Le mode « powerlifting » (plOn) s'active sur l'objectif « performance ».
 * Il n'ajoute pas d'ecran : il ouvre des champs supplementaires dans le
 * constructeur de seances (type de serie, %1RM, semaine de deload).
 */

import { enLigne, getWeekKey, normaliserCreneaux } from "../lib/semaine.js";
import { SEANCE_TEMPLATES } from "../lib/catalogues.js";
import { CONSEILS_FORME, scoreForme } from "../lib/forme.js";
import { ligneActivites, ligneCreneaux, ligneProgres, ligneTrophees, TEXTES_SEANCES } from "../lib/textes-seances.js";
import { lireCodePlateforme } from "../lib/plateforme.js";
import { cleJustification, semaineCreneaux } from "../lib/creneaux.js";
import { etatTrophees, nombreAFeter } from "../lib/trophees-vus.js";
import { construireRecords } from "../lib/records.js";
import { ESPACE } from "../tokens.js";
import { ForceAthletique } from "./ForceAthletique.jsx";
import { Batterie, Calendrier, Coupe, Groupe, ListeCochee, Velo } from "../ui/icones-seances.jsx";
import { Dumbbell, Star, TrendingUp } from "../ui/icones.jsx";
import { TuilesSousPages } from "../ui/SousPage.jsx";
import { ConstructeurSeances } from "./ConstructeurSeances.jsx";
import { ImportSeancesSheets } from "./ImportSeancesSheets.jsx";
import { CarteImporterProgramme } from "./ImporterProgramme.jsx";
import { Seances } from "./Seances.jsx";
import { Trophees } from "./Trophees.jsx";
import { Creneaux } from "./Creneaux.jsx";
import { SemaineDifficile } from "./SemaineDifficile.jsx";
import { SeancesCoach } from "./SeancesCoach.jsx";
import { ProgressionCharges } from "./ProgressionCharges.jsx";
import { Records } from "./Records.jsx";
import { CarteForme } from "../ui/CarteForme.jsx";
import { CartePerformances } from "../ui/CartePerformances.jsx";
import { CarteCommunaute } from "../ui/EcranCommunaute.jsx";
import { todayISO } from "../lib/dates.js";
import { useState } from "react";
import { ModaleActivite } from "./ModaleActivite.jsx";
import { CarteActivite } from "../ui/CarteActivite.jsx";
import { CarteMesSports } from "../ui/CarteMesSports.jsx";
import { CarteProgrammes } from "../ui/CarteProgrammes.jsx";
import { CartePasseport } from "../ui/CartePasseport.jsx";
import { CarteCalendrier } from "../ui/CarteCalendrier.jsx";
import { CarteBilanAnnee } from "../ui/CarteBilanAnnee.jsx";
import {
  activiteDeSeance,
  ajouterTermine,
  avancement,
  CLE_PROGRAMME_SPORT,
  CLE_PROGRAMMES_TERMINES,
  demarrer,
  marquerFaite,
  normaliserEtat,
  programmeParId
} from "../lib/programmes-sport.js";
import { charger, enregistrer } from "../lib/stockage.js";
import { envoyerEvenement, pointageDepuisSeance } from "../lib/synchro-coach.js";
import { evenementActivite, TEXTES_SPORTS } from "../lib/textes-sports.js";

export function Entrainements({
  routinesApi,
  sessionsApi,
  profile,
  raisonsCreneaux,
  onDefinirRaisonCreneau,
  semainesDifficiles,
  onDefinirSemaineDifficile,
  planSemaine,
  onAssignerJour,
  maxisForce,
  onDefinirMaxiForce,
  onEnregistrerLienSheets,
  onDebutCoaching,
  onSeancesAvantApp,
  onContrat,
  formDuJour,
  poidsKg,
  journal,
  corps,
  repas
}) {
  // Autres sports, programmes guides et « Mon annee » (repris de l'app
  // Neiram, 24/10/2026). Une activite est une seance avec un champ
  // `activite` ; elle part au Journal du coach (coaching en ligne).
  const [, rafraichir] = useState(0);
  const [activite, setActivite] = useState({ ouverte: false, seance: null });
  const ouvrirActivite = (seance = null) => setActivite({ ouverte: true, seance });
  const [programme, setProgramme] = useState(() => normaliserEtat(charger(CLE_PROGRAMME_SPORT, null)));
  const changerProgramme = (suivant) => {
    setProgramme(suivant);
    enregistrer(CLE_PROGRAMME_SPORT, suivant);
  };
  const enregistrerActivite = async (donnees) => {
    const cle = activite.seance && activite.seance.programmeCle;
    if (cle) {
      const suivant = marquerFaite(programme, cle);
      changerProgramme(suivant);
      if (avancement(suivant)?.termine && !avancement(programme)?.termine) {
        enregistrer(CLE_PROGRAMMES_TERMINES, ajouterTermine(charger(CLE_PROGRAMMES_TERMINES, []), suivant.id));
      }
    }
    if (donnees.id) {
      const { id, ...reste } = donnees;
      await sessionsApi.update(id, reste);
      return;
    }
    await sessionsApi.add(donnees);
    // Nouvelle activite seulement : une modification ne repart pas.
    const evenement = evenementActivite(profile, donnees);
    if (evenement) envoyerEvenement(profile, evenement);
  };
  // Jour coche dans « Mon annee » : une seance sans detail, comme une seance
  // notee dans le constructeur (elle part au Journal du coach en ligne).
  const cocherJour = async (seance) => {
    await sessionsApi.add(seance);
    const pointage = pointageDepuisSeance(profile, seance, { aujourdhui: todayISO() });
    if (pointage) envoyerEvenement(profile, pointage);
  };
  const actionsActivite = {
    onModifierActivite: (s) => ouvrirActivite(s),
    onRefaireActivite: (s) => ouvrirActivite({ date: todayISO(), activite: s.activite, notes: s.notes })
  };
  // Trophees et serie de semaines : ajout posterieur a la bascule, affiche
  // dans les deux modes. En ligne, juste apres les creneaux ; sinon, en tete.
  const trophees = (
    <Trophees
      seances={sessionsApi.items}
      profile={profile}
      semainesDifficiles={semainesDifficiles}
      avecJoker={enLigne(profile)}
      onDebutCoaching={onDebutCoaching}
      onSeancesAvantApp={onSeancesAvantApp}
      onContrat={onContrat}
      maxisForce={maxisForce}
      poidsKg={poidsKg}
      onVus={() => rafraichir((n) => n + 1)}
    />
  );

  const plOn = profile?.goal === "performance";
  const seances = sessionsApi.items;
  const sheets = profile?.trainingMode === "sheets";
  const T = TEXTES_SEANCES.tuiles;
  const forme = scoreForme({ form: formDuJour || {}, seances, date: todayISO() });
  const suiviProgramme = avancement(programme);
  const records = construireRecords(seances);
  const aFeter = nombreAFeter(etatTrophees({ seances, profile, semainesDifficiles, maxisForce, poidsKg, date: todayISO() }).liste);
  const aJustifier = enLigne(profile)
    ? semaineCreneaux(normaliserCreneaux(profile), seances, getWeekKey(todayISO()), todayISO()).lignes.filter(
        (l) => l.status === "manque" && !(raisonsCreneaux || {})[cleJustification(l)]
      ).length
    : 0;

  // Refonte du 22 decembre 2026 : l'onglet s'arrete a l'essentiel (seance
  // du jour, semaine, mes seances, dernieres seances). Tout le reste vit
  // derriere ces tuiles, six au plus ; une tuile sans contenu n'existe pas.
  const tuiles = [
    {
      id: "progres",
      icone: <TrendingUp size={22} />,
      titre: T.progres.titre,
      detail: ligneTrophees(aFeter) || ligneProgres(seances, todayISO()),
      contenu: (
        <>
          <ProgressionCharges sessions={seances} />
          {/* Un niveau de plus plutot qu'une page de quatre ecrans. */}
          <TuilesSousPages
            tuiles={[
              { id: "records", icone: <TrendingUp size={22} />, titre: T.records.titre, detail: T.records.detail(records.length), contenu: records.length > 0 && <Records sessions={seances} /> },
              { id: "trophees", icone: <Coupe />, titre: T.trophees.titre, detail: ligneTrophees(aFeter) || T.trophees.detail, contenu: trophees },
              {
                id: "force",
                icone: <Dumbbell size={22} />,
                titre: T.force.titre,
                detail: T.force.detail,
                contenu: plOn && <ForceAthletique maxis={maxisForce} onDefinirMaxi={onDefinirMaxiForce} sessions={seances} profil={profile} poidsKg={poidsKg} />
              },
              {
                id: "performances",
                icone: <Star size={22} />,
                titre: T.performances.titre,
                detail: T.performances.detail,
                contenu: <CartePerformances profil={profile} poidsKg={poidsKg} maxisForce={maxisForce} onDefinirMaxiForce={onDefinirMaxiForce} seances={seances} />
              },
              {
                // « Mon année Neiram » (repris de l'app Neiram, 24/10/2026).
                id: "annee",
                icone: <Calendrier />,
                titre: T.annee.titre,
                detail: T.annee.detail,
                contenu: <CarteBilanAnnee seances={seances} journal={journal} corps={corps} profil={profile} maxis={maxisForce} />
              },
              {
                // Passeport 4 Gestes et AUTONOME 90 (12/12/2026) : lu sur la
                // plateforme, rien n'est copié dans l'appli. Rien sans code.
                id: "passeport",
                icone: <ListeCochee />,
                titre: T.passeport.titre,
                detail: T.passeport.detail,
                contenu: lireCodePlateforme() && <CartePasseport />
              }
            ]}
          />
        </>
      )
    },
    {
      id: "programmes",
      icone: <ListeCochee />,
      titre: T.programmes.titre,
      detail: suiviProgramme && !suiviProgramme.termine ? `${suiviProgramme.programme.titre} : ${suiviProgramme.faites}/${suiviProgramme.total}` : T.programmes.detail,
      contenu: (
        <>
          {sheets && <ImportSeancesSheets routinesApi={routinesApi} profile={profile} onEnregistrerLien={onEnregistrerLienSheets} />}
          <CarteProgrammes
            etat={programme}
            onDemarrer={(id) => changerProgramme(demarrer(id))}
            onArreter={() => changerProgramme(null)}
            onNoter={(s) => {
              const p = programmeParId(programme.id);
              ouvrirActivite({ date: todayISO(), activite: activiteDeSeance(p, s), notes: TEXTES_SPORTS.noteProgramme(p.titre, s), programmeCle: s.cle });
            }}
          />
          {enLigne(profile) && <SeancesCoach routinesApi={routinesApi} modeles={SEANCE_TEMPLATES} />}
          <CarteImporterProgramme routinesApi={routinesApi} />
        </>
      )
    },
    {
      id: "bouger",
      icone: <Velo />,
      titre: T.bouger.titre,
      detail: ligneActivites(seances),
      contenu: (
        <>
          <CarteActivite seances={seances} journal={journal} onAjouter={() => ouvrirActivite()} />
          <CarteCalendrier
            seances={seances}
            objectifParSemaine={Number(profile?.sessionsPerWeek) || 0}
            onAjouter={cocherJour}
            onRetirer={(ids) => sessionsApi.removeMany(ids)}
          />
          {seances.some((s) => s.activite) && <CarteMesSports seances={seances} />}
        </>
      )
    },
    {
      id: "organiser",
      icone: <Calendrier />,
      titre: T.organiser.titre,
      detail: ligneCreneaux(aJustifier),
      contenu: enLigne(profile) && (
        <>
          <Creneaux profile={profile} sessionsApi={sessionsApi} raisons={raisonsCreneaux} onDefinirRaison={onDefinirRaisonCreneau} />
          <SemaineDifficile
            profile={profile}
            sessionsApi={sessionsApi}
            semainesDifficiles={semainesDifficiles}
            onDefinirSemaineDifficile={onDefinirSemaineDifficile}
            routines={routinesApi.items}
            planSemaine={planSemaine}
          />
        </>
      )
    },
    {
      // Seulement si le client a note sa forme aujourd'hui (Journal).
      id: "forme",
      icone: <Batterie />,
      titre: T.forme.titre,
      detail: forme ? `${CONSEILS_FORME[forme.niveau].titre} (${forme.score}/100)` : "",
      contenu: forme && <CarteForme form={formDuJour} seances={seances} date={todayISO()} />
    },
    {
      id: "communaute",
      icone: <Groupe />,
      titre: T.communaute.titre,
      detail: T.communaute.detail,
      contenu: <CarteCommunaute seances={sessionsApi.items} repas={repas || []} journal={journal || []} corps={corps || []} profil={profile} maxis={maxisForce} />
    }
  ];

  // Hors des tuiles : elle s'ouvre aussi depuis l'historique.
  const modaleActivite = (
    <ModaleActivite
      open={activite.ouverte}
      seance={activite.seance}
      seances={seances}
      poidsKg={poidsKg}
      onClose={() => setActivite({ ouverte: false, seance: null })}
      onEnregistrer={enregistrerActivite}
    />
  );

  // Mode « Google Sheets » : le programme vit ailleurs, le pointage est le
  // geste quotidien et reste affiche en premier. Le constructeur n'apparait
  // qu'une fois des seances importees depuis le tableau du coach ; avant,
  // l'import attend dans « Programmes et idées ».
  const importees = routinesApi.items.some((r) => r.source === "sheets");
  if (sheets && !importees) {
    return (
      <div className="zone-seances">
        <Seances sessionsApi={sessionsApi} profile={profile} />
        <div style={{ marginTop: ESPACE.entreCartes }}>
          <TuilesSousPages titre={TEXTES_SEANCES.explorer} tuiles={tuiles} />
        </div>
        {modaleActivite}
      </div>
    );
  }

  return (
    <>
      <ConstructeurSeances
        routinesApi={routinesApi}
        sessionsApi={sessionsApi}
        profile={profile}
        plOn={plOn}
        planSemaine={planSemaine}
        onAssignerJour={onAssignerJour}
        maxisForce={maxisForce}
        avecSeanceDuJour={!sheets}
        avant={sheets && <Seances sessionsApi={sessionsApi} profile={profile} />}
        tuiles={tuiles}
        {...actionsActivite}
      />
      {modaleActivite}
    </>
  );
}
