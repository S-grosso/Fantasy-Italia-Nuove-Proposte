#!/usr/bin/env python3
"""
Copertine — Fantasy Italia, Nuove Proposte
==========================================

Porta le copertine sotto il nostro tetto: scarica l'immagine dall'indirizzo
attuale (quasi sempre Amazon o il sito dell'editore), la ridimensiona, la
carica su Supabase Storage e aggiorna la scheda.

Serve perche' un indirizzo altrui puo' sparire o rifiutare le richieste
esterne, e quando succede l'anteprima di un link condiviso resta senza
immagine proprio mentre l'autore la sta facendo girare.

Cosa scrive sulla scheda:
    cover_url         -> il nuovo indirizzo, sul nostro Storage
    cover_source_url  -> da dove veniva l'immagine (non si perde mai)
    cover_error       -> il motivo, se il download o il caricamento fallisce

Accanto a ogni copertina prepara due versioni ridotte e le salva nel
repository, servite da GitHub Pages: la miniatura alta MINI_ALTEZZA pixel
(copertine/mini/<slug>.jpg), per le card della home e i suggerimenti in fondo
alle schede, e la copertina media alta MEDIA_ALTEZZA (copertine/media/), per
la scheda del libro. A ogni giro crea quelle che mancano e toglie quelle dei
libri non piu' in catalogo; il workflow le committa insieme alle pagine.

Serve la service key: le scritture sul catalogo e sullo Storage non passano
dalla chiave pubblica.

Uso:
    python scripts/copertine.py                 # tutte le schede da migrare
    python scripts/copertine.py --limite 3      # prova su poche
    python scripts/copertine.py --dry-run       # scarica e misura, non scrive
    python scripts/copertine.py --rifai         # rifa' anche quelle gia' nostre
"""

import argparse
import io
import json
import os
import re
import sys
import time
from pathlib import Path

import requests
from PIL import Image

from supabase_rest import leggi_tutte

ROOT = Path(__file__).resolve().parent.parent
REPORT = ROOT / "data" / "copertine-report.json"

SUPABASE_URL = (os.environ.get("SUPABASE_URL") or "https://nncnhlbaqnfqtjwembii.supabase.co").rstrip("/")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_KEY") or ""

BUCKET = "copertine"
PREFISSO_NOSTRO = f"{SUPABASE_URL}/storage/v1/object/public/{BUCKET}/"

# Lato lungo massimo. Una copertina si guarda a 300 px sulla scheda e a poco
# piu' nell'anteprima di un messaggio: oltre mille pixel e' peso inutile, e
# i file troppo pesanti le anteprime li scartano.
LATO_MAX = 1000
QUALITA = 82

# La miniatura per le card della home, che mostrano la copertina alta 160 px
# (130 su telefono). Il doppio basta per gli schermi ad alta densita'.
# Dal 19 novembre 2026: la home caricava 191 copertine intere a ogni visita,
# in media 122 kB l'una, e in pochi giorni il traffico in uscita dallo
# Storage ha superato i 5 GB del piano gratuito. Una miniatura pesa ~17 kB.
# Dal 20 novembre 2026 le miniature stanno nel repository e le serve GitHub
# Pages: il traffico delle card non pesa piu' sulla quota di Supabase.
DIR_MINI = ROOT / "copertine" / "mini"
MINI_ALTEZZA = 320
MINI_QUALITA = 78

# La copertina media, per la scheda del libro: la pagina statica la mostra
# alta 230-240 px, la scheda aperta dalla home 210-220. Il doppio copre gli
# schermi ad alta densita'. Dal 4 dicembre 2026: fino ad allora la scheda
# caricava dallo Storage la copertina da 1000 px, in media 125 kB a visita
# sulla quota di Supabase; questa ne pesa ~36 e la serve GitHub Pages. Quella
# da 1000 px resta sullo Storage per le immagini dei social e per l'anteprima
# dei link condivisi (og:image), che la scaricano solo le piattaforme.
DIR_MEDIA = ROOT / "copertine" / "media"
MEDIA_ALTEZZA = 480
MEDIA_QUALITA = 80

# Le versioni ridotte che stanno nel repository: cartella, altezza, qualita'.
FORMATI = (
    ("miniature", DIR_MINI, MINI_ALTEZZA, MINI_QUALITA),
    ("copertine medie", DIR_MEDIA, MEDIA_ALTEZZA, MEDIA_QUALITA),
)

TIMEOUT = 30
PAUSA = 0.5  # cortesia verso i server da cui scarichiamo

UA = {"User-Agent": "FantasyItaliaBot/1.0 (+https://www.fantasyitalianuoveproposte.it)"}

CAMPI = "id,slug,title,cover_url,cover_source_url"


# --------------------------------------------------------------------------
# Supabase
# --------------------------------------------------------------------------

def testate():
    return {"apikey": SERVICE_KEY, "Authorization": "Bearer " + SERVICE_KEY}


def schede_approvate():
    # Tutte, a pagine: una GET sola si fermerebbe a 1000 schede.
    return leggi_tutte(
        SUPABASE_URL + "/rest/v1/books",
        {
            "select": CAMPI,
            "status": "eq.approved",
            "slug": "not.is.null",
            "order": "year.desc,title.asc",
        },
        testate(),
        timeout=TIMEOUT,
    )


def schede_da_migrare(schede, rifai=False):
    libri = []
    for b in schede:
        url = (b.get("cover_url") or "").strip()
        if not url:
            continue
        if url.startswith(PREFISSO_NOSTRO) and not rifai:
            continue
        libri.append(b)
    return libri


def carica_su_storage(nome, dati):
    """Carica (o sostituisce) il file nel bucket e restituisce l'indirizzo pubblico."""
    r = requests.post(
        f"{SUPABASE_URL}/storage/v1/object/{BUCKET}/{nome}",
        headers={
            **testate(),
            "Content-Type": "image/jpeg",
            "x-upsert": "true",
            "cache-control": "max-age=86400",
        },
        data=dati,
        timeout=TIMEOUT,
    )
    r.raise_for_status()
    return PREFISSO_NOSTRO + nome


def aggiorna_scheda(book_id, campi):
    r = requests.patch(
        SUPABASE_URL + "/rest/v1/books",
        params={"id": "eq." + book_id},
        headers={**testate(), "Content-Type": "application/json", "Prefer": "return=minimal"},
        data=json.dumps(campi),
        timeout=TIMEOUT,
    )
    r.raise_for_status()


# --------------------------------------------------------------------------
# Immagine
# --------------------------------------------------------------------------

def scarica(url):
    r = requests.get(url, headers=UA, timeout=TIMEOUT)
    r.raise_for_status()
    tipo = (r.headers.get("Content-Type") or "").lower()
    if "image" not in tipo:
        raise ValueError(f"la risposta non e' un'immagine ({tipo or 'tipo assente'})")
    return r.content


def apri_rgb(dati):
    img = Image.open(io.BytesIO(dati))
    img.load()
    # Le copertine arrivano anche in PNG con trasparenza: sotto ci mettiamo
    # il bianco, altrimenti in JPEG diventa nero.
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        fondo = Image.new("RGB", img.size, (255, 255, 255))
        fondo.paste(img, mask=img.split()[-1])
        img = fondo
    elif img.mode != "RGB":
        img = img.convert("RGB")
    return img


def ridimensiona(dati):
    """JPEG con lato lungo entro LATO_MAX. Restituisce (byte, larghezza, altezza)."""
    img = apri_rgb(dati)
    lato = max(img.size)
    if lato > LATO_MAX:
        scala = LATO_MAX / float(lato)
        nuova = (max(1, int(img.width * scala)), max(1, int(img.height * scala)))
        img = img.resize(nuova, Image.LANCZOS)

    uscita = io.BytesIO()
    img.save(uscita, format="JPEG", quality=QUALITA, optimize=True, progressive=True)
    return uscita.getvalue(), img.width, img.height


def riduci(dati, altezza, qualita):
    """JPEG alto al massimo `altezza`, larghezza in proporzione."""
    img = apri_rgb(dati)
    if img.height > altezza:
        scala = altezza / float(img.height)
        img = img.resize((max(1, round(img.width * scala)), altezza), Image.LANCZOS)
    uscita = io.BytesIO()
    img.save(uscita, format="JPEG", quality=qualita, optimize=True, progressive=True)
    return uscita.getvalue()


def file_nostro(url):
    """
    Il nome del file di una copertina sul nostro Storage ('<slug>.jpg'),
    o None se l'indirizzo e' altrui. La home ricava la miniatura dallo stesso
    nome (/copertine/mini/<nome>), quindi le due regole devono restare
    uguali. Il nome finisce in un percorso su disco: solo lettere minuscole,
    cifre e trattini.
    """
    url = (url or "").strip()
    if not url.startswith(PREFISSO_NOSTRO):
        return None
    nome = url[len(PREFISSO_NOSTRO):]
    return nome if re.fullmatch(r"[a-z0-9][a-z0-9-]*\.jpg", nome) else None


def scrivi_ridotta(cartella, nome, dati):
    cartella.mkdir(parents=True, exist_ok=True)
    percorso = cartella / nome
    if percorso.exists() and percorso.read_bytes() == dati:
        return False
    percorso.write_bytes(dati)
    return True


def scrivi_ridotte(nome, grezza):
    """Tutte le versioni ridotte di una copertina appena (ri)fatta."""
    for _, cartella, altezza, qualita in FORMATI:
        scrivi_ridotta(cartella, nome, riduci(grezza, altezza, qualita))


def sistema_miniature(schede, dry_run=False):
    """
    Allinea copertine/mini/ e copertine/media/ al catalogo: crea le versioni
    che mancano (dalla copertina sul nostro Storage, scaricata una volta sola
    anche se ne mancano due) e toglie quelle dei libri non piu' approvati.
    Restituisce (create, rimosse, fallite), contando i file.
    """
    attese = {}
    for b in schede:
        nome = file_nostro(b.get("cover_url"))
        if nome:
            attese[nome] = b["cover_url"]

    mancanti = {n: [f for f in FORMATI if not (f[1] / n).exists()] for n in attese}
    mancanti = {n: f for n, f in mancanti.items() if f}
    if mancanti:
        conteggio = {f[0]: sum(1 for fs in mancanti.values() if f in fs) for f in FORMATI}
        print("Da creare: " + ", ".join(f"{k} {v}" for k, v in conteggio.items() if v))

    create, fallite = 0, 0
    pesi = {f[0]: [0, 0, 0] for f in FORMATI}  # originale, ridotta, quante
    for nome, formati in mancanti.items():
        try:
            r = requests.get(attese[nome], timeout=TIMEOUT)
            r.raise_for_status()
            for etichetta, cartella, altezza, qualita in formati:
                ridotta = riduci(r.content, altezza, qualita)
                p = pesi[etichetta]
                p[0] += len(r.content)
                p[1] += len(ridotta)
                p[2] += 1
                if not dry_run:
                    scrivi_ridotta(cartella, nome, ridotta)
                create += 1
        except Exception as errore:
            fallite += 1
            print(f"  RIDUZIONE FALLITA {nome}: {type(errore).__name__}: {errore}"[:300])
    for etichetta, (prima, dopo, quante) in pesi.items():
        if quante:
            print(f"{etichetta.capitalize()} {'misurate' if dry_run else 'create'}: {quante} — "
                  f"in media {prima // quante // 1024} kB -> {dopo // quante // 1024} kB")

    # Le rimozioni solo con un catalogo vero davanti: una lettura a vuoto
    # non deve cancellare tutte le copertine ridotte.
    rimosse = 0
    if attese:
        for etichetta, cartella, _, _ in FORMATI:
            if not cartella.exists():
                continue
            via = 0
            for f in cartella.glob("*.jpg"):
                if f.name not in attese:
                    if not dry_run:
                        f.unlink()
                    via += 1
            if via:
                print(f"{etichetta.capitalize()} {'da togliere' if dry_run else 'tolte'}: {via}")
            rimosse += via
    if not mancanti and not rimosse:
        print("Miniature e copertine medie: tutte allineate al catalogo.")
    return create, rimosse, fallite


def scrivi_report(dati):
    """
    Scrive il report solo se e' cambiato qualcosa oltre all'orario.

    Prima lo riscriveva a ogni giro con il solo 'quando' aggiornato, e il
    workflow committava ogni sei ore un file identico nella sostanza: tredici
    commit vuoti in quattro giorni, ognuno con il suo nuovo deploy del sito.
    """
    try:
        precedente = json.loads(REPORT.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        precedente = None

    def sostanza(d):
        return {k: v for k, v in (d or {}).items() if k != "quando"}

    if precedente is not None and sostanza(precedente) == sostanza(dati):
        return False
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(dati, ensure_ascii=False, indent=2), encoding="utf-8")
    return True


# --------------------------------------------------------------------------
# Programma
# --------------------------------------------------------------------------

def main():
    ap = argparse.ArgumentParser(description="Porta le copertine su Supabase Storage.")
    ap.add_argument("--limite", type=int, default=0, help="quante schede trattare (0 = tutte)")
    ap.add_argument("--dry-run", action="store_true", help="scarica e misura, non scrive niente")
    ap.add_argument("--rifai", action="store_true", help="rifa' anche le copertine gia' nostre")
    args = ap.parse_args()

    if not SERVICE_KEY and not args.dry_run:
        print("Manca SUPABASE_SERVICE_KEY: senza non si scrive ne' sul catalogo ne' sullo Storage.")
        return 1

    schede = schede_approvate()
    libri = schede_da_migrare(schede, rifai=args.rifai)
    if args.limite:
        libri = libri[: args.limite]

    fatte, falliti = 0, []
    risparmio = 0

    if libri:
        print(f"Copertine da migrare: {len(libri)}")
    else:
        print("Nessuna copertina da migrare.")

    for b in libri:
        titolo = b.get("title") or b["slug"]
        origine = (b.get("cover_url") or "").strip()
        try:
            grezza = scarica(origine)
            leggera, w, h = ridimensiona(grezza)
            risparmio += max(0, len(grezza) - len(leggera))

            if args.dry_run:
                print(f"  [prova] {titolo}: {len(grezza)//1024} kB -> {len(leggera)//1024} kB ({w}x{h})")
            else:
                nuovo = carica_su_storage(b["slug"] + ".jpg", leggera)
                # Miniatura e copertina media si rifanno insieme alla
                # copertina: con --rifai o con una copertina corretta, quelle
                # vecchie resterebbero nelle card e nella scheda. Se non
                # riesce, le ricrea il passaggio delle mancanti, e nel
                # frattempo il sito ripiega sulla copertina intera.
                try:
                    scrivi_ridotte(b["slug"] + ".jpg", grezza)
                except Exception as errore:
                    print(f"  versioni ridotte non scritte per {titolo}: {type(errore).__name__}: {errore}"[:300])
                # La provenienza si scrive una volta sola: se lo script gira di
                # nuovo non deve sovrascriverla col nostro stesso indirizzo.
                campi = {"cover_url": nuovo, "cover_error": None}
                if not b.get("cover_source_url"):
                    campi["cover_source_url"] = origine
                aggiorna_scheda(b["id"], campi)
                print(f"  {titolo}: {len(grezza)//1024} kB -> {len(leggera)//1024} kB ({w}x{h})")
            fatte += 1

        except Exception as errore:
            motivo = f"{type(errore).__name__}: {errore}"[:300]
            print(f"  FALLITA {titolo}: {motivo}")
            falliti.append({"slug": b["slug"], "titolo": titolo, "origine": origine, "motivo": motivo})
            if not args.dry_run:
                try:
                    aggiorna_scheda(b["id"], {"cover_error": motivo})
                except Exception:
                    pass

        time.sleep(PAUSA)

    if libri:
        scrivi_report({"quando": time.strftime("%Y-%m-%d %H:%M"), "migrate": fatte, "falliti": falliti})
        print(f"Migrate: {fatte} — non riuscite: {len(falliti)} — peso risparmiato: {risparmio//1024} kB")
        if falliti:
            print("Da sistemare a mano dalla moderazione:")
            for f in falliti:
                print("  -", f["titolo"], "->", f["motivo"])
    else:
        scrivi_report({"falliti": [], "quando": time.strftime("%Y-%m-%d %H:%M")})

    # Le miniature non toccano il report. Se il passaggio non riesce, la home
    # usa le copertine intere dallo Storage, come prima.
    try:
        if fatte and not args.dry_run:
            schede = schede_approvate()  # ora con gli indirizzi appena migrati
        sistema_miniature(schede, dry_run=args.dry_run)
    except Exception as errore:
        print(f"Miniature non controllate: {type(errore).__name__}: {errore}"[:300])
    return 0


if __name__ == "__main__":
    sys.exit(main())
