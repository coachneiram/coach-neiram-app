/**
 * Trois chiffres au plus, sans cadre : la reponse a la question de l'ecran.
 * `chiffres` : [{ id, valeur, unite, libelle }].
 */
export function ChiffresCles({ chiffres }) {
  return (
    <div className="chiffres-cles" data-chiffres-cles>
      {chiffres.map((c) => (
        <div key={c.id} className="chiffre-cle" data-chiffre={c.id}>
          <div className="chiffre-cle-valeur">
            {c.valeur}
            {c.unite && c.valeur !== "—" ? <small> {c.unite}</small> : null}
          </div>
          <div className="chiffre-cle-libelle">{c.libelle}</div>
        </div>
      ))}
    </div>
  );
}
