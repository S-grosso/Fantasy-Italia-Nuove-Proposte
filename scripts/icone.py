#!/usr/bin/env python3
"""
Icone del sito — Fantasy Italia, Nuove Proposte
===============================================

L'icona dell'app: una spada avvolta da una spirale di fiamme, incrociata con
una penna d'oca, dentro un cerchio magico su un cielo notturno. La spada e la
penna: il fantasy e chi lo scrive.

Il disegno e' l'SVG qui sotto. Lo converte in PNG Microsoft Edge (o Chrome)
in modalita' senza finestra, gia' presente su Windows: niente librerie in
piu'. Si disegna a 2048 px e si riduce con Pillow, cosi' i bordi restano
puliti anche a 16 px.

Dal 4 dicembre 2026. Prima la home non collegava ne' il manifest ne' una
favicon, e Chrome per Android, creando una scorciatoia, ripiegava su una "F"
bianca su fondo grigio.

Scrive nella radice del repository:
    icon-192.png, icon-512.png          purpose "any": riquadro arrotondato,
                                        angoli trasparenti
    maskable-192.png, maskable-512.png  purpose "maskable": a tutto campo, il
                                        disegno sta nel cerchio sicuro (raggio
                                        0,4 del lato) che Android ritaglia
    apple-touch-icon.png (180)          a tutto campo: iOS arrotonda da se'
    favicon.ico (16, 32, 48)            per le schede del browser
    icona.svg                           il disegno, per chi volesse ritoccarlo

Uso:
    python scripts/icone.py
"""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
LATO = 2048

BROWSER = [
    os.environ.get("BROWSER_ICONE", ""),
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    "google-chrome", "chromium", "chromium-browser", "microsoft-edge",
]

# Coordinate su 512 px, centro (256, 256). Il cerchio sicuro delle maskable
# ha raggio 204: tutto il disegno sta entro ~190.
SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="{lato}" height="{lato}" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="cielo" cx="50%" cy="42%" r="70%">
      <stop offset="0" stop-color="#33246e"/>
      <stop offset="0.55" stop-color="#171338"/>
      <stop offset="1" stop-color="#090a14"/>
    </radialGradient>
    <radialGradient id="brace" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#ff8a2a" stop-opacity="0.55"/>
      <stop offset="0.5" stop-color="#ff5a1f" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="lama" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#dfe6f3"/>
      <stop offset="0.48" stop-color="#ffffff"/>
      <stop offset="0.52" stop-color="#b9c3d6"/>
      <stop offset="1" stop-color="#7d88a3"/>
    </linearGradient>
    <linearGradient id="oro" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stop-color="#fff0a8"/>
      <stop offset="0.45" stop-color="#f2c14e"/>
      <stop offset="1" stop-color="#a8701e"/>
    </linearGradient>
    <linearGradient id="oroLato" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#a8701e"/>
      <stop offset="0.5" stop-color="#ffe38a"/>
      <stop offset="1" stop-color="#a8701e"/>
    </linearGradient>
    <linearGradient id="fuoco" x1="0" x2="0" y1="1" y2="0">
      <stop offset="0" stop-color="#d9361a"/>
      <stop offset="0.45" stop-color="#ff7a1a"/>
      <stop offset="1" stop-color="#ffd23f"/>
    </linearGradient>
    <linearGradient id="fuocoDietro" x1="0" x2="0" y1="1" y2="0">
      <stop offset="0" stop-color="#7a1a10"/>
      <stop offset="1" stop-color="#c8461a"/>
    </linearGradient>
    <linearGradient id="piuma" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#d9def2"/>
      <stop offset="0.5" stop-color="#f6f7fd"/>
      <stop offset="1" stop-color="#bcc3e4"/>
    </linearGradient>
    <radialGradient id="gemma" cx="40%" cy="35%" r="65%">
      <stop offset="0" stop-color="#e3d1ff"/>
      <stop offset="0.5" stop-color="#9b6bff"/>
      <stop offset="1" stop-color="#4a2a99"/>
    </radialGradient>
    <filter id="alone" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="7"/>
    </filter>
    <filter id="aloneLieve" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="3"/>
    </filter>
    <path id="fiamma" d="M-16 56
             C -42 42, -30 20, -46 2
             C -30 6, -28 -12, -38 -32
             C -26 -28, -26 -48, -42 -74
             C -24 -64, -22 -88, -30 -112
             C -18 -104, -16 -128, -22 -152
             C -10 -142, -6 -168, 0 -194
             C 6 -170, 12 -158, 22 -168
             C 18 -146, 22 -128, 32 -118
             C 22 -98, 26 -82, 42 -74
             C 28 -54, 30 -38, 46 -26
             C 32 -8, 34 10, 48 24
             C 30 30, 34 46, 16 56 Z"/>
  </defs>

  <!-- Cielo e brace dietro l'incrocio -->
  <rect width="512" height="512" fill="url(#cielo)"/>
  <circle cx="256" cy="262" r="185" fill="url(#brace)"/>

  <!-- Cerchio magico, appena accennato -->
  <g fill="none" stroke="#f2c14e" stroke-opacity="0.32">
    <circle cx="256" cy="256" r="186" stroke-width="2.2"/>
    <circle cx="256" cy="256" r="174" stroke-width="1" stroke-opacity="0.55"/>
  </g>
  <g fill="#f2c14e" fill-opacity="0.45">
    <path d="M256 66 l5 9 -5 9 -5 -9z"/>
    <path d="M256 428 l5 9 -5 9 -5 -9z"/>
    <path d="M66 256 l9 5 9 -5 -9 -5z"/>
    <path d="M428 256 l9 5 9 -5 -9 -5z"/>
  </g>

  <!-- Penna d'oca: punta in basso a destra, piuma in alto a sinistra -->
  <g transform="translate(256 262) rotate(-34)">
    <!-- rachide sotto la piuma -->
    <path d="M0 150 C 1 60, 2 -60, 4 -178" stroke="#efe6cf" stroke-width="4" fill="none" stroke-linecap="round"/>
    <!-- vessillo: lato sinistro piu' largo, con due tacche -->
    <path d="M3 -182
             C -14 -160, -34 -120, -38 -70
             L -30 -64 L -40 -52
             C -42 -18, -32 22, -14 52
             L -6 46 L -8 66
             L 1 74
             C 14 46, 26 4, 27 -38
             L 20 -44 L 28 -54
             C 28 -104, 18 -150, 3 -182 Z"
          fill="url(#piuma)"/>
    <!-- barbe, curve verso l'alto -->
    <g stroke="#a7aed0" stroke-width="1.5" stroke-linecap="round" fill="none" opacity="0.7">
      <path d="M2 -150 Q -8 -146 -16 -134"/><path d="M2 -124 Q -12 -118 -26 -102"/>
      <path d="M2 -96 Q -14 -90 -30 -74"/><path d="M2 -42 Q -16 -34 -32 -16"/>
      <path d="M2 -14 Q -12 -6 -26 10"/><path d="M2 16 Q -6 22 -16 34"/>
      <path d="M3 -140 Q 10 -136 16 -126"/><path d="M3 -112 Q 13 -106 22 -94"/>
      <path d="M3 -80 Q 13 -74 23 -64"/><path d="M2 -28 Q 12 -22 22 -10"/>
      <path d="M2 2 Q 10 8 18 18"/>
    </g>
    <!-- piumino alla base -->
    <g stroke="#e9ecf8" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.85">
      <path d="M1 76 Q -10 80 -16 92"/><path d="M1 84 Q -8 90 -12 102"/>
      <path d="M2 78 Q 12 82 16 94"/><path d="M2 88 Q 9 92 12 102"/>
    </g>
    <!-- rachide sopra la piuma -->
    <path d="M1 70 C 2 0, 3 -90, 4 -176" stroke="#f7f0dc" stroke-width="2.4" fill="none"/>
    <!-- calamo e pennino d'oro -->
    <path d="M-4 74 L 4 74 L 5 132 L -5 132 Z" fill="#efe6cf"/>
    <path d="M-7 130 L 7 130 L 6 150 L 0 178 L -6 150 Z" fill="url(#oroLato)"/>
    <path d="M0 152 L 0 176" stroke="#6b4512" stroke-width="1.4"/>
    <circle cx="0" cy="150" r="2" fill="#6b4512"/>
  </g>

  <!-- Spada: punta in alto a destra, pomolo in basso a sinistra -->
  <g transform="translate(256 262) rotate(34)">
    <!-- fuoco che avvolge la lama: tre strati, dal rosso al giallo -->
    <use href="#fiamma" fill="#c8301a"/>
    <path d="M0 40 L 0 -170" stroke="#ff7a1a" stroke-width="80" stroke-linecap="round" opacity="0.35" filter="url(#alone)"/>
    <use href="#fiamma" transform="translate(0 10) scale(0.74 0.9)" fill="#ff7a1a"/>
    <use href="#fiamma" transform="translate(0 22) scale(0.46 0.78)" fill="#ffd23f"/>
    <!-- lama -->
    <path d="M-13 58 L -13 -138 L 0 -184 L 13 -138 L 13 58 Z" fill="url(#lama)"/>
    <path d="M0 52 L 0 -150" stroke="#8d98b3" stroke-width="3" opacity="0.7"/>
    <!-- la spirale che risale la lama, davanti -->
    <g stroke="#ffd23f" fill="none" stroke-linecap="round" opacity="0.7" filter="url(#aloneLieve)">
      <path d="M-30 22 C -12 8, 12 -6, 30 -24" stroke-width="9"/>
      <path d="M-26 -62 C -10 -74, 10 -86, 24 -100" stroke-width="8"/>
      <path d="M-17 -128 C -6 -138, 6 -146, 13 -156" stroke-width="6"/>
    </g>
    <g stroke="#fffbe0" fill="none" stroke-linecap="round" opacity="0.95">
      <path d="M-30 22 C -12 8, 12 -6, 30 -24" stroke-width="3.2"/>
      <path d="M-26 -62 C -10 -74, 10 -86, 24 -100" stroke-width="2.8"/>
      <path d="M-17 -128 C -6 -138, 6 -146, 13 -156" stroke-width="2.2"/>
    </g>
    <g stroke="#ff9a2a" fill="none" stroke-linecap="round" opacity="0.9">
      <path d="M30 -24 C 36 -32, 32 -44, 24 -48" stroke-width="4.5"/>
      <path d="M24 -100 C 29 -106, 26 -116, 20 -118" stroke-width="3.5"/>
    </g>
    <!-- guardia -->
    <path d="M-66 62 C -70 54, -62 48, -54 54 L 54 54 C 62 48, 70 54, 66 62 C 70 70, 62 76, 54 70 L -54 70 C -62 76, -70 70, -66 62 Z" fill="url(#oro)"/>
    <circle cx="0" cy="62" r="10" fill="url(#gemma)" stroke="#a8701e" stroke-width="2"/>
    <!-- impugnatura -->
    <rect x="-9" y="71" width="18" height="70" rx="4" fill="#3a2418"/>
    <g stroke="#6b4530" stroke-width="3" stroke-linecap="round">
      <path d="M-8 82 L 8 76"/><path d="M-8 96 L 8 90"/><path d="M-8 110 L 8 104"/><path d="M-8 124 L 8 118"/><path d="M-8 138 L 8 132"/>
    </g>
    <!-- pomolo -->
    <circle cx="0" cy="155" r="16" fill="url(#oro)"/>
    <circle cx="0" cy="155" r="6.5" fill="url(#gemma)"/>
  </g>

  <!-- Scintille -->
  <g fill="#ffd23f">
    <circle cx="352" cy="150" r="3.2"/><circle cx="378" cy="188" r="2.2"/>
    <circle cx="318" cy="112" r="2.4"/><circle cx="208" cy="132" r="2"/>
    <circle cx="396" cy="142" r="1.8"/>
  </g>
  <g fill="#ff8a2a" opacity="0.8">
    <circle cx="338" cy="176" r="2"/><circle cx="300" cy="140" r="1.6"/>
  </g>
</svg>
"""


def trova_browser():
    for b in BROWSER:
        if not b:
            continue
        percorso = shutil.which(b) or (b if Path(b).exists() else None)
        if percorso:
            return percorso
    sys.exit("Serve Microsoft Edge o Chrome per convertire l'SVG (oppure BROWSER_ICONE=<percorso>).")


def rasterizza(svg, lato):
    """L'SVG in PNG con il browser senza finestra, a `lato` pixel."""
    with tempfile.TemporaryDirectory() as cartella:
        sorgente = Path(cartella) / "icona.svg"
        uscita = Path(cartella) / "icona.png"
        sorgente.write_text(svg, encoding="utf-8")
        subprocess.run([
            trova_browser(), "--headless=new", "--disable-gpu", "--hide-scrollbars",
            "--force-device-scale-factor=1", f"--window-size={lato},{lato}",
            f"--user-data-dir={Path(cartella) / 'profilo'}",
            f"--screenshot={uscita}", sorgente.as_uri(),
        ], check=True, capture_output=True, timeout=120)
        return Image.open(uscita).convert("RGBA").copy()


def riquadro(img, raggio=0.22):
    """Versione "any": riquadro arrotondato, angoli trasparenti."""
    maschera = Image.new("L", img.size, 0)
    ImageDraw.Draw(maschera).rounded_rectangle([0, 0, img.width - 1, img.height - 1],
                                               radius=int(img.width * raggio), fill=255)
    fuori = img.copy()
    fuori.putalpha(maschera)
    return fuori


def riduci(img, lato):
    return img.resize((lato, lato), Image.LANCZOS)


def main():
    (ROOT / "icona.svg").write_text(SVG.format(lato=512), encoding="utf-8")
    pieno = rasterizza(SVG.format(lato=LATO), LATO)
    if pieno.size != (LATO, LATO):
        sys.exit(f"Il browser ha prodotto {pieno.size}, non {LATO}x{LATO}.")
    arrotondato = riquadro(pieno)
    uscite = {
        "maskable-512.png": riduci(pieno, 512),
        "maskable-192.png": riduci(pieno, 192),
        "icon-512.png": riduci(arrotondato, 512),
        "icon-192.png": riduci(arrotondato, 192),
        "apple-touch-icon.png": riduci(pieno, 180).convert("RGB"),
    }
    for nome, immagine in uscite.items():
        immagine.save(ROOT / nome, optimize=True)
        print(f"{nome}: {(ROOT / nome).stat().st_size // 1024} kB")
    riduci(arrotondato, 256).save(ROOT / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print(f"favicon.ico: {(ROOT / 'favicon.ico').stat().st_size // 1024} kB")


if __name__ == "__main__":
    main()
