"""
Lettura completa di una tabella Supabase, a pagine.

Supabase (PostgREST) restituisce al massimo 1000 righe per richiesta e
tace il resto: una GET semplice su un catalogo di 1200 schede ne vede 1000,
senza errori. Qui si legge a blocchi finche' arriva una pagina vuota, cosi'
il numero di schede non ha un tetto.

Due accorgimenti:
  - l'ordine finisce sempre con id: con un ordine non univoco (anno, titolo)
    due pagine potrebbero scambiarsi righe "a pari merito" e una scheda
    saltare o comparire due volte;
  - ci si ferma solo davanti a una pagina vuota, non a una pagina corta: se
    il server abbassa il limite per richiesta, si continua lo stesso.
"""

import re

import requests

BLOCCO = 1000


def leggi_tutte(url, params, headers, timeout=30, blocco=BLOCCO):
    """Tutte le righe di una GET PostgREST, a blocchi di `blocco`."""
    params = dict(params)
    ordine = params.get("order", "")
    if not re.search(r"(^|,)id\.", ordine):
        params["order"] = (ordine + "," if ordine else "") + "id.asc"
    righe = []
    while True:
        r = requests.get(
            url,
            params={**params, "limit": blocco, "offset": len(righe)},
            headers=headers,
            timeout=timeout,
        )
        r.raise_for_status()
        pezzo = r.json()
        if not pezzo:
            return righe
        righe.extend(pezzo)
