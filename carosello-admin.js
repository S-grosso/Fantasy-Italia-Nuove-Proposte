/* Carosello Instagram — solo per i pannelli di moderazione.

   Lo includono soltanto catalogo-admin.html e news-admin.html: nessuna
   pagina pubblica lo richiama. Contiene solo codice di disegno: niente dati,
   indirizzi email o chiavi, perche' e' un file statico che chiunque ne
   conosca l'indirizzo puo' scaricare. I dati arrivano dai pannelli, dopo
   l'accesso.

   Per un articolo (news-admin.html, piu' sotto) prepara un'apertura e le
   slide del testo. Per un libro disegna nel browser tre immagini 1080x1350
   per un carosello:
     1. il gancio: il libro in una frase e "Per chi ha amato: ...", sui
        colori della copertina sfocata;
     2. la scheda: l'immagine che scripts/immagini_social.py prepara per ogni
        libro (social_url), cosi' com'e';
     3. le prime righe: l'incipit in tipografia da citazione.
   Non salva niente sullo Storage: le immagini si condividono dal telefono o
   si scaricano, e basta.

   Palette, margini e marchio in basso sono gli stessi di immagini_social.py,
   perche' le tre slide devono sembrare della stessa mano della card che sta
   in mezzo. Se cambia il disegno della card, va riportato qui. */
(function(){
  'use strict';

  const L = 1080, A = 1350, MARGINE = 70;
  const UTILE = L - 2 * MARGINE;
  const CENTRO = L / 2;

  // Gli stessi colori di immagini_social.py (FONDO, INCHIOSTRO, SPENTO,
  // ACCENTO, BORDO), scritti in esadecimale.
  const FONDO = '#0f1013';
  const INCHIOSTRO = '#e7e9ee';
  const SPENTO = '#a9adbb';
  const ACCENTO = '#7aa6ff';
  const BORDO = '#2a2e40';

  const SITO = 'www.fantasyitalianuoveproposte.it';
  // Gli stessi hashtag di IG_ETICHETTE in index.html e in genera_pagine.py:
  // il sito non ha un passaggio di build, quindi una modifica va riportata
  // in tutti e tre i posti.
  const IG_ETICHETTE = '#fantasyitaliano #fantasy #librifantasy #libridaleggere #bookstagramitalia';

  /* ---------------- caratteri ----------------
     DejaVu Sans, come la card, da fonts/ nel repository: nessun servizio
     esterno. Si carica al primo carosello e non a ogni apertura del pannello,
     perche' i due file pesano 1,4 MB. Il nome di famiglia e' proprio, cosi'
     un DejaVu installato sul computer non si mescola con questo. */
  const FAMIGLIA = 'DejaVu Sans Carosello';
  let caratteriPronti = null;

  function caricaCaratteri(){
    if(!caratteriPronti){
      caratteriPronti = (async () => {
        const facce = [
          new FontFace(FAMIGLIA, 'url(/fonts/DejaVuSans.ttf)', { weight: '400' }),
          new FontFace(FAMIGLIA, 'url(/fonts/DejaVuSans-Bold.ttf)', { weight: '700' })
        ];
        await Promise.all(facce.map(f => f.load().then(() => document.fonts.add(f))));
        // Un canvas non aspetta i caratteri: se si disegna prima, il testo
        // esce nel carattere di ripiego e le misure degli a capo sono sbagliate.
        await document.fonts.ready;
      })().catch(e => { caratteriPronti = null; throw e; });
    }
    return caratteriPronti;
  }

  // Verdana come ripiego, come fa immagini_social.py in locale: ha
  // larghezze simili a DejaVu, quindi gli a capo cambiano poco.
  function font(peso, misura){
    return (peso === 700 ? 'bold ' : '') + misura + 'px "' + FAMIGLIA + '", Verdana, sans-serif';
  }

  function altezzaRiga(misura, interlinea){
    return Math.floor(misura * (interlinea || 1.22));
  }

  /* ---------------- testo ---------------- */

  // Come a_capo() di immagini_social.py: si va a capo il piu' tardi
  // possibile; una parola piu' larga della riga resta da sola.
  function aCapo(ctx, testo, larghezza){
    const righe = [];
    let corrente = '';
    for(const parola of String(testo || '').split(/\s+/).filter(Boolean)){
      const prova = corrente ? corrente + ' ' + parola : parola;
      if(!corrente || ctx.measureText(prova).width <= larghezza) corrente = prova;
      else { righe.push(corrente); corrente = parola; }
    }
    if(corrente) righe.push(corrente);
    return righe;
  }

  // Come bilanciate(): lo stesso numero di righe, ma di lunghezza simile,
  // cosi' la frase non finisce con una parola sola sull'ultima riga.
  function bilanciate(ctx, testo, larghezza){
    const n = aCapo(ctx, testo, larghezza).length;
    let basso = Math.max(...String(testo).split(/\s+/).filter(Boolean).map(p => ctx.measureText(p).width));
    let alto = larghezza;
    while(alto - basso > 1){
      const medio = (basso + alto) / 2;
      if(aCapo(ctx, testo, medio).length <= n) alto = medio; else basso = medio;
    }
    return aCapo(ctx, testo, alto);
  }

  // Le righe di un testo con i capoversi (l'incipit): ogni riga sa se dopo
  // di lei comincia un paragrafo nuovo, che ha un po' di stacco in piu'.
  function righeConCapoversi(ctx, testo, larghezza, bilancia){
    const paragrafi = String(testo || '').split(/\n+/).map(p => p.trim()).filter(Boolean);
    const righe = [];
    paragrafi.forEach((p, i) => {
      const spezzate = bilancia ? bilanciate(ctx, p, larghezza) : aCapo(ctx, p, larghezza);
      spezzate.forEach((t, j) => righe.push({ t, stacco: j === spezzate.length - 1 && i < paragrafi.length - 1 }));
    });
    return righe;
  }

  function altezzaBlocco(righe, misura, interlinea){
    const stacchi = righe.filter(r => r.stacco).length;
    return righe.length * altezzaRiga(misura, interlinea) + stacchi * Math.round(misura * 0.6);
  }

  // La misura piu' grande, fra max e min, a cui il testo sta nello spazio
  // dato. E' il "testo che si adatta da solo": corto e grande, lungo e piu'
  // piccolo. Se non sta nemmeno alla misura minima, si tronca con i puntini
  // invece di uscire dall'immagine.
  function adatta(ctx, testo, o){
    for(let m = o.max; m >= o.min; m -= 2){
      ctx.font = font(o.peso, m);
      const righe = righeConCapoversi(ctx, testo, o.larghezza, o.bilancia);
      if(altezzaBlocco(righe, m, o.interlinea) <= o.altezza && (!o.maxRighe || righe.length <= o.maxRighe)){
        return { misura: m, righe, alto: altezzaBlocco(righe, m, o.interlinea) };
      }
    }
    const m = o.min;
    ctx.font = font(o.peso, m);
    const tutte = righeConCapoversi(ctx, testo, o.larghezza, false);
    const righe = [];
    for(const r of tutte){
      const prova = righe.concat([r]);
      if(altezzaBlocco(prova, m, o.interlinea) > o.altezza || (o.maxRighe && prova.length > o.maxRighe)) break;
      righe.push(r);
    }
    if(!righe.length) return { misura: m, righe: [], alto: 0 };
    const ultima = righe[righe.length - 1];
    ultima.stacco = false;
    while(ultima.t.includes(' ') && ctx.measureText(ultima.t + '…').width > o.larghezza){
      ultima.t = ultima.t.slice(0, ultima.t.lastIndexOf(' '));
    }
    ultima.t = ultima.t.replace(/[\s,;:.]+$/, '') + '…';
    return { misura: m, righe, alto: altezzaBlocco(righe, m, o.interlinea) };
  }

  // Come che_sta(): una riga sola, il carattere si stringe invece di andare
  // a capo, e sotto la misura minima si accorcia con i puntini.
  function rigaCheSta(ctx, testo, peso, max, min, larghezza){
    let t = String(testo || '');
    for(let m = max; m >= min; m -= 2){
      ctx.font = font(peso, m);
      if(ctx.measureText(t).width <= larghezza) return { t, misura: m };
    }
    ctx.font = font(peso, min);
    while(t.length > 1 && ctx.measureText(t + '…').width > larghezza) t = t.slice(0, -1);
    return { t: t.trimEnd() + '…', misura: min };
  }

  /* ---------------- disegno ---------------- */

  // L'altezza cambia col formato: 1350 per il post (4:5), 1920 per storie e
  // Reel (9:16). La larghezza resta 1080 in entrambi.
  function nuovaTela(altezza){
    const c = document.createElement('canvas');
    c.width = L; c.height = altezza || A;
    const ctx = c.getContext('2d');
    ctx.textBaseline = 'top';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    return { c, ctx };
  }

  // Lo sfondo della card: la copertina sfocata e coperta all'80% dal colore
  // del sito. La sfocatura si ottiene rimpicciolendo e ringrandendo, non con
  // ctx.filter, che Safari non supporta: il carosello si fa anche dal telefono.
  function sfondo(ctx, img, velo){
    const H = ctx.canvas.height;
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, L, H);
    if(!img) return;
    // La miniatura ha le proporzioni della tela, cosi' la sfocatura e' la
    // stessa nel formato del post e in quello verticale.
    const pw = 27, ph = Math.round(27 * H / L);
    const piccola = document.createElement('canvas');
    piccola.width = pw; piccola.height = ph;
    const p = piccola.getContext('2d');
    const r = Math.max(pw / img.width, ph / img.height);
    p.drawImage(img, (pw - img.width * r) / 2, (ph - img.height * r) / 2, img.width * r, img.height * r);
    // Un passaggio intermedio rende la sfumatura morbida invece che a quadretti.
    const media = document.createElement('canvas');
    media.width = pw * 4; media.height = ph * 4;
    const mctx = media.getContext('2d');
    mctx.imageSmoothingQuality = 'high';
    mctx.drawImage(piccola, 0, 0, media.width, media.height);
    ctx.drawImage(media, 0, 0, L, H);
    ctx.globalAlpha = velo;
    ctx.fillStyle = FONDO;
    ctx.fillRect(0, 0, L, H);
    ctx.globalAlpha = 1;
  }

  // Il marchio in basso, identico a quello della card: tre righe centrate e
  // un filo sopra. Restituisce dove sta il filo, cioe' il limite del contenuto.
  // fondo e' dove finisce l'ultima riga: nel formato verticale sta piu' in
  // alto, fuori dalla fascia che Instagram copre con didascalia e pulsanti.
  function marchio(ctx, fondo){
    const righe = [
      ['Nel catalogo di', 400, 26, SPENTO],
      ['Fantasy Italia — Nuove proposte', 700, 32, INCHIOSTRO],
      ['fantasyitalianuoveproposte.it', 400, 26, ACCENTO]
    ];
    const alto = righe.reduce((s, r) => s + altezzaRiga(r[2]), 0);
    let y = (fondo || ctx.canvas.height - MARGINE) - alto;
    const filo = y - 28;
    ctx.strokeStyle = BORDO; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(CENTRO - 60, filo); ctx.lineTo(CENTRO + 60, filo); ctx.stroke();
    ctx.textAlign = 'center';
    for(const [t, peso, misura, colore] of righe){
      ctx.font = font(peso, misura); ctx.fillStyle = colore;
      ctx.fillText(t, CENTRO, y);
      y += altezzaRiga(misura);
    }
    return filo;
  }

  // Il gancio e' solo testo, sui colori della copertina sfocata: la
  // copertina si vede intera nella slide dopo, che diventa la "rivelazione".
  // Un ritaglio della copertina e' stato provato (al 60% e poi a tutta
  // larghezza) e scartato: tagliava il titolo stampato e l'illustrazione
  // in punti che nessuno avrebbe scelto.
  // zona: ZONA_POST o ZONA_VERTICALE (definite piu' sotto). Nel formato
  // verticale il testo e' centrato, quindi il margine della colonna di icone
  // dei Reel si lascia da entrambi i lati.
  function slideGancio(copertina, d, zona){
    const verticale = zona === ZONA_VERTICALE;
    zona = zona || ZONA_POST;
    const { c, ctx } = nuovaTela(verticale ? A_VERTICALE : A);
    const larghezza = verticale ? L - 2 * zona.destra : UTILE;
    // Lo stesso velo della card: provato al 72%, su una copertina chiara lo
    // sfondo diventava grigio medio e "Per chi ha amato" si leggeva male.
    sfondo(ctx, copertina, 0.80);
    const limite = marchio(ctx, zona.fondo) - 28;   // come y_blocco nella card: 56 px sopra il marchio
    const STACCO = 40;

    const affini = d.affini ? 'Per chi ha amato: ' + d.affini : '';
    const bAff = affini
      ? adatta(ctx, affini, { peso: 400, max: 36, min: 24, larghezza, altezza: 3 * altezzaRiga(36), maxRighe: 3 })
      : null;
    const spazioFrase = limite - zona.alto - (bAff ? bAff.alto + STACCO : 0);
    const bFrase = adatta(ctx, d.pitch, { peso: 700, max: 76, min: 40, larghezza, altezza: spazioFrase, bilancia: true });
    const altoTesto = bFrase.alto + (bAff ? bAff.alto + STACCO : 0);

    // Il testo sta al centro dello spazio sopra il marchio.
    let y = zona.alto + (limite - zona.alto - altoTesto) / 2;

    ctx.textAlign = 'center';
    if(bFrase){
      ctx.font = font(700, bFrase.misura); ctx.fillStyle = INCHIOSTRO;
      for(const r of bFrase.righe){ ctx.fillText(r.t, CENTRO, y); y += altezzaRiga(bFrase.misura); }
      y += STACCO;
    }
    if(bAff){
      ctx.font = font(400, bAff.misura);
      const PREFISSO = 'Per chi ha amato:';
      bAff.righe.forEach((r, i) => {
        // "Per chi ha amato:" nel colore d'accento, i titoli in grigio: la
        // riga si centra per intero e si scrive in due pezzi.
        if(i === 0 && r.t.startsWith(PREFISSO)){
          const x0 = CENTRO - ctx.measureText(r.t).width / 2;
          ctx.textAlign = 'left';
          ctx.fillStyle = ACCENTO; ctx.fillText(PREFISSO, x0, y);
          ctx.fillStyle = SPENTO; ctx.fillText(r.t.slice(PREFISSO.length), x0 + ctx.measureText(PREFISSO).width, y);
          ctx.textAlign = 'center';
        } else {
          ctx.fillStyle = SPENTO; ctx.fillText(r.t, CENTRO, y);
        }
        y += altezzaRiga(bAff.misura);
      });
    }
    return c;
  }

  function slideScheda(card){
    const { c, ctx } = nuovaTela();
    ctx.drawImage(card, 0, 0, L, A);
    return c;
  }

  // Oltre questa lunghezza l'incipit va su due slide: su una sola, 600
  // caratteri scendono sotto i 40 px e al telefono si leggono a fatica.
  // Sotto, una seconda slide resterebbe mezza vuota.
  const INCIPIT_SU_DUE = 300;

  // Divide l'incipit in due parti di lunghezza simile. Prima si cerca la fine
  // di un paragrafo vicina alla meta', poi la fine di una frase: tagliando
  // solo a fine frase, la prova ha separato "«Ascolta» disse." da "«Lo senti
  // il battito?»", spezzando un dialogo. Se il testo non ha punti fermi, si
  // taglia fra due parole e si mettono i puntini.
  function spezzaIncipit(testo){
    const meta = testo.length / 2;
    const vicini = re => {
      const tagli = [];
      let m;
      while((m = re.exec(testo))) tagli.push(m.index + m[0].length);
      return tagli.filter(i => i > testo.length * 0.25 && i < testo.length * 0.75);
    };
    let buoni = vicini(/\n+/g);
    if(!buoni.length) buoni = vicini(/[.!?…]["»”’)]*(?=\s)/g);
    if(buoni.length){
      const i = buoni.reduce((a, b) => Math.abs(b - meta) < Math.abs(a - meta) ? b : a);
      return [testo.slice(0, i).trim(), testo.slice(i).trim()];
    }
    const spazio = testo.lastIndexOf(' ', meta);
    const i = spazio > 0 ? spazio : Math.floor(meta);
    return [testo.slice(0, i).trim() + '…', '…' + testo.slice(i).trim()];
  }

  /* La zona in cui sta il contenuto. Nel post e' tutta la tela meno i
     margini. Nel formato verticale Instagram copre la fascia alta (nome del
     profilo), quella bassa (didascalia, pulsanti) e, nei Reel, una colonna
     di icone a destra: il contenuto resta fuori da queste tre fasce. */
  const ZONA_POST = { alto: MARGINE, fondo: A - MARGINE, destra: MARGINE, max: 48 };
  const A_VERTICALE = 1920;
  const ZONA_VERTICALE = { alto: 250, fondo: A_VERTICALE - 330, destra: 150, max: 58 };

  // parte e totale numerano le slide dell'incipit ("1/2"), quando sono piu' d'una.
  function slidePrimeRighe(copertina, d, testo, parte, totale, zona){
    zona = zona || ZONA_POST;
    const { c, ctx } = nuovaTela(zona === ZONA_POST ? A : A_VERTICALE);
    const larghezza = L - MARGINE - zona.destra;
    const destra = L - zona.destra;
    // Velo piu' fitto che nella card: qui c'e' un testo lungo da leggere.
    sfondo(ctx, copertina, 0.88);
    const filo = marchio(ctx, zona.fondo);

    // Titolo e autore piccoli, allineati a destra come la firma di una
    // citazione, sopra il marchio.
    const autore = d.autore ? rigaCheSta(ctx, d.autore, 400, 26, 20, larghezza) : null;
    const titolo = rigaCheSta(ctx, d.titolo, 700, 30, 22, larghezza);
    let y = filo - 44 - (autore ? altezzaRiga(autore.misura) : 0) - altezzaRiga(titolo.misura);
    const yFirma = y;
    ctx.textAlign = 'right';
    ctx.font = font(700, titolo.misura); ctx.fillStyle = INCHIOSTRO;
    ctx.fillText(titolo.t, destra, y); y += altezzaRiga(titolo.misura);
    if(autore){ ctx.font = font(400, autore.misura); ctx.fillStyle = SPENTO; ctx.fillText(autore.t, destra, y); }
    ctx.strokeStyle = ACCENTO; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(destra - 60, yFirma - 22); ctx.lineTo(destra, yFirma - 22); ctx.stroke();

    // Le virgolette grandi e l'etichetta, in alto a sinistra.
    ctx.textAlign = 'left';
    ctx.font = font(700, 200); ctx.fillStyle = ACCENTO;
    ctx.fillText('“', MARGINE - 8, zona.alto - 30);
    ctx.font = font(700, 24);
    ctx.fillText('LE PRIME RIGHE' + (totale > 1 ? '  ·  ' + parte + '/' + totale : ''), MARGINE + 120, zona.alto + 46);

    const alto = zona.alto + 150;
    const basso = yFirma - 60;
    const b = adatta(ctx, testo, { peso: 400, max: zona.max, min: 24, larghezza, altezza: basso - alto, interlinea: 1.5 });
    y = alto + (basso - alto - b.alto) / 2;
    ctx.font = font(400, b.misura); ctx.fillStyle = INCHIOSTRO;
    for(const r of b.righe){
      ctx.fillText(r.t, MARGINE, y);
      y += altezzaRiga(b.misura, 1.5) + (r.stacco ? Math.round(b.misura * 0.6) : 0);
    }
    return c;
  }

  /* ---------------- formato storia/Reel ---------------- */

  // Nelle storie e nei Reel ogni immagine resta pochi secondi: l'incipit si
  // divide in parti di circa 200 caratteri, due o tre, che si leggono nel
  // tempo di una schermata.
  const INCIPIT_PER_SCHERMATA = 200;

  // Divide il testo in n parti (due o tre), tagliando a fine frase o a fine
  // paragrafo. Si provano tutte le combinazioni di tagli e vince quella in cui
  // la parte piu' lunga e' la piu' corta possibile: ogni schermata deve
  // leggersi in pochi secondi. Scegliendo per ogni taglio il punto piu' vicino
  // a un terzo del testo, una frase lunga poteva lasciare una parte enorme.
  // Senza punti fermi si taglia fra due parole, con i puntini.
  function spezzaInParti(testo, n){
    if(n < 2) return [testo];
    const fine = /[.!?…]["»”’)]*(?=\s)|\n+/g;
    const punti = [];
    let m;
    while((m = fine.exec(testo))) punti.push(m.index + m[0].length);
    // Ogni parte deve avere almeno un po' di testo.
    const ammessi = punti.filter(i => i >= 40 && i <= testo.length - 40);
    const combinazioni = n === 2
      ? ammessi.map(i => [i])
      : ammessi.flatMap((i, k) => ammessi.slice(k + 1).filter(j => j - i >= 40).map(j => [i, j]));
    let tagli = null, migliore = Infinity;
    for(const c of combinazioni){
      const lunghezze = [0, ...c].map((da, i) => (c[i] ?? testo.length) - da);
      // La parte piu' lunga decide; a parita', le parti piu' uguali fra loro.
      const voto = Math.max(...lunghezze) * 1e6 + lunghezze.reduce((s, x) => s + x * x, 0);
      if(voto < migliore){ migliore = voto; tagli = c; }
    }
    if(tagli){
      return [0, ...tagli].map((da, i) => testo.slice(da, tagli[i] ?? testo.length).trim());
    }
    // Ripiego senza frasi: tagli fra due parole, con i puntini a segnare la continuazione.
    const parti = [];
    let da = 0;
    for(let k = 1; k <= n; k++){
      let a = k === n ? testo.length : testo.lastIndexOf(' ', Math.round(testo.length * k / n));
      if(a <= da) a = Math.round(testo.length * k / n);
      parti.push((k > 1 ? '…' : '') + testo.slice(da, a).trim() + (k < n ? '…' : ''));
      da = a;
    }
    return parti;
  }

  function rettangoloTondo(ctx, x, y, w, h, r){
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // La copertina intera su fondo verticale, come nella card: sfondo sfocato,
  // ombra morbida, angoli arrotondati e filo, marchio sotto. Larga al massimo
  // 760 px e centrata, cosi' resta fuori dalla colonna di icone dei Reel.
  function slideCopertinaVerticale(copertina){
    const zona = ZONA_VERTICALE;
    const { c, ctx } = nuovaTela(A_VERTICALE);
    sfondo(ctx, copertina, 0.80);
    const filo = marchio(ctx, zona.fondo);
    const spazio = filo - 70 - zona.alto;
    const scala = Math.min(760 / copertina.width, spazio / copertina.height);
    const w = Math.round(copertina.width * scala), h = Math.round(copertina.height * scala);
    const x = Math.round(CENTRO - w / 2), y = Math.round(zona.alto + (spazio - h) / 2);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = 44; ctx.shadowOffsetX = 6; ctx.shadowOffsetY = 18;
    rettangoloTondo(ctx, x, y, w, h, 18); ctx.fillStyle = FONDO; ctx.fill();
    ctx.restore();
    ctx.save();
    rettangoloTondo(ctx, x, y, w, h, 18); ctx.clip();
    ctx.drawImage(copertina, x, y, w, h);
    ctx.restore();
    rettangoloTondo(ctx, x + 1, y + 1, w - 2, h - 2, 18);
    ctx.strokeStyle = BORDO; ctx.lineWidth = 2; ctx.stroke();
    return c;
  }

  /* ---------------- carosello del mese ----------------
     Un post per gli esordi (o le uscite) di un mese: prima tutte le
     copertine insieme, poi per ogni libro la sua card (social_url), la stessa
     del kit autore. La card ha sempre le stesse parti: una slide con la
     frase e una senza, una accanto all'altra, facevano sembrare il carosello
     montato a caso (novembre 2026: 7 libri su 11 avevano la frase). */

  const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio',
                'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

  function titoloMese(o){
    return (o.soloEsordi ? 'Esordi di ' : 'Uscite di ') + MESI[o.mese - 1] + ' ' + o.anno;
  }

  // Colonne per riga della griglia, secondo quante copertine ci sono: righe
  // piene e, quando non si puo', l'ultima piu' corta e centrata (5 = 3+2).
  function righeGriglia(n){
    const colonne = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : n === 9 ? 3 : 4;
    const righe = [];
    for(let i = 0; i < n; i += colonne) righe.push(Math.min(colonne, n - i));
    return righe;
  }

  // Una copertina intera in un riquadro, con ombra, angoli arrotondati e filo
  // come nella card. Restituisce il rettangolo occupato.
  function copertinaIn(ctx, img, x, y, w, h, raggio){
    const s = Math.min(w / img.width, h / img.height);
    const cw = Math.round(img.width * s), ch = Math.round(img.height * s);
    const cx = Math.round(x + (w - cw) / 2), cy = Math.round(y + (h - ch) / 2);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
    rettangoloTondo(ctx, cx, cy, cw, ch, raggio); ctx.fillStyle = FONDO; ctx.fill();
    ctx.restore();
    ctx.save();
    rettangoloTondo(ctx, cx, cy, cw, ch, raggio); ctx.clip();
    ctx.drawImage(img, cx, cy, cw, ch);
    ctx.restore();
    rettangoloTondo(ctx, cx + 1, cy + 1, cw - 2, ch - 2, raggio);
    ctx.strokeStyle = BORDO; ctx.lineWidth = 2; ctx.stroke();
    return { x: cx, y: cy, w: cw, h: ch };
  }

  // L'immagine d'insieme. Lo sfondo e' neutro con un alone d'accento: le
  // copertine di un mese hanno colori diversi, e sfocarne una sola farebbe
  // sembrare il post dedicato a quel libro.
  // totale: i titoli del mese, che possono essere piu' delle copertine
  // disegnabili (una copertina esterna senza CORS resta fuori dalla griglia).
  // Dove si disegna, secondo il formato: nel post la tela 4:5 meno i margini;
  // in storie e Reel la zona sicura, con lo stesso margine ai due lati
  // perche' qui tutto e' centrato e a destra ci sono le icone dei Reel.
  function areaMese(o){
    if(o.verticale) return { H: A_VERTICALE, zona: ZONA_VERTICALE, larghezza: L - 2 * ZONA_VERTICALE.destra };
    return { H: A, zona: ZONA_POST, larghezza: UTILE };
  }

  function slideInsieme(copertine, o, totale){
    const { H, zona, larghezza } = areaMese(o);
    const { c, ctx } = nuovaTela(H);
    ctx.fillStyle = FONDO; ctx.fillRect(0, 0, L, H);
    const alone = ctx.createRadialGradient(CENTRO, H * 0.4, 50, CENTRO, H * 0.4, 760);
    alone.addColorStop(0, 'rgba(122,166,255,0.16)');
    alone.addColorStop(1, 'rgba(122,166,255,0)');
    ctx.fillStyle = alone; ctx.fillRect(0, 0, L, H);
    const limite = marchio(ctx, zona.fondo) - 28;

    // Il titolo sotto la griglia: "Esordi di ottobre 2026" e quanti sono.
    const n = totale;
    const titolo = rigaCheSta(ctx, titoloMese(o), 700, 66, 40, larghezza);
    const sotto = n + (o.soloEsordi ? (n === 1 ? ' romanzo d\'esordio' : ' romanzi d\'esordio') : (n === 1 ? ' romanzo' : ' romanzi'))
      + ' nel catalogo';
    const altoTitoli = altezzaRiga(titolo.misura) + 10 + altezzaRiga(30);
    let y = limite - altoTitoli;
    ctx.textAlign = 'center';
    ctx.font = font(700, titolo.misura); ctx.fillStyle = INCHIOSTRO;
    ctx.fillText(titolo.t, CENTRO, y);
    ctx.font = font(400, 30); ctx.fillStyle = ACCENTO;
    ctx.fillText(sotto, CENTRO, y + altezzaRiga(titolo.misura) + 10);

    // La griglia prende lo spazio sopra. Tutte le copertine hanno lo stesso
    // riquadro, in proporzione 2:3: quelle piu' larghe o piu' strette ci
    // stanno dentro intere, senza tagli.
    if(!copertine.length) return c;
    const righe = righeGriglia(copertine.length);
    const colonne = Math.max(...righe);
    const SPAZIO = copertine.length <= 3 ? 40 : 28;
    const altoGriglia = y - 60 - zona.alto;
    const w = Math.min((larghezza - SPAZIO * (colonne - 1)) / colonne,
                       (altoGriglia - SPAZIO * (righe.length - 1)) / righe.length * 2 / 3,
                       copertine.length === 1 ? 560 : 1000);
    const h = w * 3 / 2;
    let gy = zona.alto + (altoGriglia - (h * righe.length + SPAZIO * (righe.length - 1))) / 2;
    let k = 0;
    for(const quante of righe){
      let gx = CENTRO - (w * quante + SPAZIO * (quante - 1)) / 2;
      for(let i = 0; i < quante; i++, k++){
        if(copertine[k]) copertinaIn(ctx, copertine[k], gx, gy, w, h, copertine.length <= 3 ? 14 : 10);
        gx += w + SPAZIO;
      }
      gy += h + SPAZIO;
    }
    return c;
  }

  // Nelle storie e nei Reel la card 4:5 sta intera al centro, sui colori
  // della sua copertina. E' grande quanto basta perche' il suo contenuto
  // (largo al massimo UTILE) cada fra le due fasce laterali: i suoi margini
  // sono solo fondo e possono finirci sotto. Larga quanto la zona sicura,
  // la copertina risultava piccola. Il marchio e' gia' nella card.
  function slideCardVerticale(card, copertina){
    const zona = ZONA_VERTICALE;
    const { c, ctx } = nuovaTela(A_VERTICALE);
    sfondo(ctx, copertina, 0.80);
    const w = Math.round(L * (L - 2 * zona.destra) / UTILE), h = Math.round(w * A / L);
    copertinaIn(ctx, card, CENTRO - w / 2, zona.alto + (zona.fondo - zona.alto - h) / 2, w, h, 18);
    return c;
  }

  // Il ripiego quando la card manca (scheda appena pubblicata, prima del
  // giro di pagine.yml): copertina, titolo e autore, le stesse parti della
  // card, cosi' la slide non stona accanto alle altre.
  function slideLibroDelMese(copertina, b, o){
    const { H, zona, larghezza } = areaMese(o);
    const { c, ctx } = nuovaTela(H);
    sfondo(ctx, copertina, 0.80);
    const limite = marchio(ctx, zona.fondo) - 28;
    const STACCO = 30;
    const titolo = adatta(ctx, b.title || '', { peso: 700, max: 56, min: 36, larghezza, altezza: 3 * altezzaRiga(56), maxRighe: 3, bilancia: true });
    const autore = b.author ? rigaCheSta(ctx, b.author, 400, 34, 24, larghezza) : null;
    let y = limite - titolo.alto - (autore ? STACCO + altezzaRiga(autore.misura) : 0);
    if(copertina){
      const spazio = y - 50 - zona.alto;
      copertinaIn(ctx, copertina, (L - larghezza) / 2, zona.alto, larghezza, Math.min(spazio, o.verticale ? 1000 : 820), 14);
    }
    ctx.textAlign = 'center';
    ctx.font = font(700, titolo.misura); ctx.fillStyle = INCHIOSTRO;
    for(const r of titolo.righe){ ctx.fillText(r.t, CENTRO, y); y += altezzaRiga(titolo.misura); }
    if(autore){
      y += STACCO;
      ctx.font = font(400, autore.misura); ctx.fillStyle = SPENTO;
      ctx.fillText(autore.t, CENTRO, y);
    }
    return c;
  }

  // libri: schede approvate del mese (title, author, cover_url, social_url,
  // instagram, slug). o: { anno, mese, soloEsordi, verticale }:
  // verticale da' immagini 1080x1920 per storie e Reel, altrimenti 1080x1350.
  async function preparaMese(libri, o){
    const avvisi = [];
    try{ await caricaCaratteri(); }
    catch(e){ avvisi.push('Il carattere DejaVu Sans non si è caricato: le immagini usano un carattere di ripiego, controllale prima di pubblicarle.'); }
    if(!libri.length) return { immagini: [], avvisi: ['Nessun titolo per ' + titoloMese(o).toLowerCase() + '.'] };
    if(libri.length === 1 && o.soloEsordi) avvisi.push('Un esordio solo: l\'immagine d\'insieme è una copertina sola. Togliendo «solo esordi» si fa il carosello di tutte le uscite del mese.');
    // Instagram accetta al massimo 20 immagini per carosello: l'insieme piu' 19 libri.
    if(libri.length > 19){
      avvisi.push('Più di 19 titoli: Instagram accetta 20 immagini per carosello, quindi le slide dei singoli libri si fermano al diciannovesimo.');
    }
    if(libri.length > 12) avvisi.push('Più di 12 copertine nell\'immagine d\'insieme: diventano piccole, controllale.');

    const copertine = await Promise.all(libri.map(async b => {
      if(!b.cover_url) return null;
      try{ return await caricaImmagine(b.cover_url); }
      catch(e){ avvisi.push('Copertina non utilizzabile per «' + b.title + '» (' + dominio(b.cover_url) + ').'); return null; }
    }));
    const card = await Promise.all(libri.slice(0, 19).map(async b => {
      if(!b.social_url) return null;
      try{ return await caricaImmagine(b.social_url); }
      catch(e){ return null; }
    }));
    const senzaCard = libri.slice(0, 19).filter((b, i) => !card[i]).map(b => '«' + b.title + '»');
    if(senzaCard.length){
      avvisi.push('Manca la card di ' + senzaCard.join(', ') + ': la slide ha solo copertina, titolo e autore. '
        + 'La card si prepara al prossimo giro delle pagine («Pubblica le pagine»); finito il giro, rifai il carosello.');
    }

    const slide = [['insieme', titoloMese(o), slideInsieme(copertine.filter(Boolean), o, libri.length)]];
    libri.slice(0, 19).forEach((b, i) => {
      const disegno = !card[i] ? slideLibroDelMese(copertine[i], b, o)
        : o.verticale ? slideCardVerticale(card[i], copertine[i])
        : slideScheda(card[i]);
      slide.push([b.slug || ('libro-' + (i + 1)), b.title || 'Libro ' + (i + 1), disegno]);
    });
    if(slide.length > MAX_FILE_CONDIVISI){
      avvisi.push(slide.length + ' immagini: dal telefono se ne possono condividere al massimo ' + MAX_FILE_CONDIVISI
        + ' alla volta, quindi il pulsante le scarica. In Instagram le scegli poi dalla galleria, fino a 20 per carosello.');
    }
    const base = (o.soloEsordi ? 'esordi-' : 'uscite-') + o.anno + '-' + String(o.mese).padStart(2, '0')
      + (o.verticale ? '-verticale' : '');
    return { immagini: await esporta(slide, base), avvisi };
  }

  // La didascalia del mese: un titolo per riga, con il profilo da taggare
  // quando c'e', perche' ogni autore taggato puo' ricondividere il post.
  function didascaliaMese(libri, o){
    const righe = [titoloMese(o) + ' nel catalogo di Fantasy Italia — Nuove Proposte:', ''];
    libri.forEach(b => righe.push('«' + (b.title || '') + '»' + (b.author ? ' di ' + b.author : '') + (b.instagram ? ' @' + b.instagram : '')));
    righe.push('', 'Tutte le schede: ' + SITO + '/libri/', '', IG_ETICHETTE + (o.soloEsordi ? ' #esordio' : ''));
    return righe.join('\n');
  }

  /* ---------------- articoli: dal testo alle slide ----------------
     Il carosello di un articolo e' fatto soprattutto di slide di testo. Qui
     c'e' solo la logica: dall'HTML dell'editor si ricavano i blocchi
     (paragrafi, titoletti, voci di elenco) con i loro tratti di stile, e i
     blocchi si dividono in slide. Il disegno sta piu' sotto. */

  // Circa 300 caratteri per slide, fino a 330 pur di non spezzare un
  // paragrafo o una frase: e' la misura che si legge senza fermarsi.
  const ARTICOLO_SLIDE = 300;
  const ARTICOLO_MASSIMO = 330;

  // Gli elementi che nell'HTML mandano a capo; tutto il resto e' testo in linea.
  const TAG_BLOCCO = /^(P|DIV|H[1-6]|LI|UL|OL|BLOCKQUOTE|PRE|SECTION|ARTICLE|HEADER|FOOTER|FIGURE|FIGCAPTION|TABLE|THEAD|TBODY|TR|TD|TH|DL|DT|DD|HR)$/;

  // Gli spazi come li tratta l'HTML: ogni sequenza di spazi, a capo e spazi
  // fissi vale uno spazio solo, anche a cavallo di due stili ("<b>parola </b>
  // altra" non deve dare due spazi); niente spazi in testa e in coda al blocco.
  // I tratti vicini con lo stesso stile si uniscono.
  function ripulisciTratti(tratti){
    const out = [];
    let dopoSpazio = true;   // in testa al blocco lo spazio si scarta
    for(const r of tratti){
      let t = r.t.replace(/\s+/g, ' ');
      if(dopoSpazio) t = t.replace(/^ /, '');
      if(!t) continue;
      dopoSpazio = t.endsWith(' ');
      const ultimo = out[out.length - 1];
      if(ultimo && ultimo.grassetto === r.grassetto && ultimo.corsivo === r.corsivo) ultimo.t += t;
      else out.push({ t, grassetto: r.grassetto, corsivo: r.corsivo });
    }
    while(out.length){
      const u = out[out.length - 1];
      u.t = u.t.replace(/ $/, '');
      if(u.t) break;
      out.pop();
    }
    return out;
  }

  function testoDi(tratti){
    return tratti.map(r => r.t).join('');
  }

  // html: il corpo dell'editor, gia' passato da ripulisciHtml.
  // Restituisce i blocchi nell'ordine dell'articolo, ognuno
  // { tipo: 'paragrafo' | 'titoletto' | 'voce', tratti: [{ t, grassetto, corsivo }] }.
  // Dei link resta il testo; il sottolineato e' testo normale; le immagini
  // non entrano nel carosello, e un avviso lo dice.
  function blocchiArticolo(html){
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    const blocchi = [];
    let immagini = 0;
    let corrente = null;

    const chiudi = () => {
      if(corrente){
        const tratti = ripulisciTratti(corrente.tratti);
        if(tratti.length) blocchi.push({ tipo: corrente.tipo, tratti });
      }
      corrente = null;
    };
    const scrivi = (tipo, t, stile) => {
      if(!corrente) corrente = { tipo, tratti: [] };
      corrente.tratti.push({ t, grassetto: stile.grassetto, corsivo: stile.corsivo });
    };

    function visita(nodo, tipo, stile){
      for(const n of nodo.childNodes){
        if(n.nodeType === Node.TEXT_NODE){ scrivi(tipo, n.nodeValue, stile); continue; }
        if(n.nodeType !== Node.ELEMENT_NODE) continue;
        const tag = n.tagName;
        if(tag === 'IMG'){ immagini++; continue; }
        if(tag === 'BR'){
          // In un paragrafo un a capo ne comincia un altro. In un titoletto o
          // in una voce vale come spazio: la voce deve restare una.
          if(tipo === 'paragrafo') chiudi(); else scrivi(tipo, ' ', stile);
          continue;
        }
        if(TAG_BLOCCO.test(tag)){
          // Un <p> dentro un <li> (succede incollando da un documento) resta
          // una voce: il tipo passa ai blocchi annidati.
          const figlio = /^H[1-6]$/.test(tag) ? 'titoletto' : tag === 'LI' ? 'voce' : tipo;
          chiudi();
          visita(n, figlio, stile);
          chiudi();
          continue;
        }
        visita(n, tipo, {
          grassetto: stile.grassetto || tag === 'B' || tag === 'STRONG',
          corsivo: stile.corsivo || tag === 'I' || tag === 'EM'
        });
      }
    }
    visita(doc.body, 'paragrafo', { grassetto: false, corsivo: false });
    chiudi();

    const avvisi = [];
    if(immagini) avvisi.push(immagini === 1
      ? 'L\'articolo ha un\'immagine: nel carosello non compare.'
      : 'L\'articolo ha ' + immagini + ' immagini: nel carosello non compaiono.');
    return { blocchi, avvisi };
  }

  // Abbreviazioni il cui punto non chiude la frase: "vol. II", "pag. 12",
  // "dott. Rossi". Le iniziali ("Jessica D. Otto") e le sigle con i punti
  // ("a.C.") si riconoscono a parte. "ecc." non c'e': chiude la frase quando
  // dopo viene una maiuscola, come ogni altro punto.
  const ABBREVIAZIONI = new Set(['vol', 'voll', 'pag', 'pagg', 'p', 'pp', 'cap', 'capp', 'n', 'nn', 'nr',
    'ed', 'edd', 'trad', 'cfr', 'es', 'fig', 'tab', 'art', 'sez', 'cit', 'op', 'ca', 'dott', 'dr', 'sig',
    'sigg', 'prof', 'ing', 'avv', 'arch', 'mons', 'sen', 'on', 'st', 'sr', 'jr', 'mr', 'mrs', 'ms', 'vs']);

  function eAbbreviazione(parola){
    if(!parola) return false;
    if(/^\p{Lu}$/u.test(parola)) return true;                     // un'iniziale
    if(/^(\p{L}{1,3}\.)+\p{L}{1,3}$/u.test(parola)) return true;  // a.C., U.S.A.
    return ABBREVIAZIONI.has(parola.toLowerCase());
  }

  // Le virgolette aperte e non ancora chiuse fino a quel punto del testo.
  function dentroVirgolette(testo){
    const conta = re => (testo.match(re) || []).length;
    return conta(/[«“]/g) > conta(/[»”]/g) || conta(/"/g) % 2 === 1;
  }

  // Dove finiscono le frasi di un blocco: le posizioni subito dopo il segno
  // che le chiude (con le virgolette o la parentesi che lo seguono). Non sono
  // fine frase: i punti delle abbreviazioni e delle iniziali; un punto, un
  // "?" o un "!" seguiti da una minuscola («Vieni.» disse); i punti dentro
  // virgolette ancora aperte. I punti dei numeri ("3.5") non hanno uno spazio
  // dopo, quindi non sono candidati. Se nel blocco le virgolette non sono in
  // pari, la regola delle virgolette si salta: una virgoletta dimenticata
  // renderebbe il resto del blocco una frase sola.
  function finiFrase(testo){
    const conta = re => (testo.match(re) || []).length;
    const pari = conta(/[«“]/g) === conta(/[»”]/g) && conta(/"/g) % 2 === 0;
    const fini = [];
    const re = /[.!?…]+["»”’)\]]*(?=\s)/g;
    let m;
    while((m = re.exec(testo))){
      const fine = m.index + m[0].length;
      const dopo = testo.slice(fine).replace(/^\s+["«“'(\[]*/, '');
      if(/^\p{Ll}/u.test(dopo)) continue;
      if(m[0].startsWith('.') && !/^\.{2,}/.test(m[0])){
        const parola = /[\p{L}\p{N}.]*$/u.exec(testo.slice(0, m.index))[0];
        if(eAbbreviazione(parola)) continue;
      }
      if(pari && dentroVirgolette(testo.slice(0, fine))) continue;
      fini.push(fine);
    }
    return fini;
  }

  // Le frasi di un blocco come intervalli [inizio, fine) del testo; fra una
  // frase e l'altra resta solo lo spazio.
  function frasiDi(testo){
    const frasi = [];
    let da = 0;
    for(const fine of finiFrase(testo)){
      frasi.push([da, fine]);
      da = fine + /^\s*/.exec(testo.slice(fine))[0].length;
    }
    frasi.push([da, testo.length]);
    return frasi;
  }

  // Divide una sequenza in gruppi consecutivi: prima il numero piu' piccolo
  // di gruppi, poi, a parita', i gruppi di lunghezza piu' simile (la somma
  // dei quadrati piu' bassa). Un gruppo e' ammesso se non supera
  // ARTICOLO_MASSIMO o se e' fatto di un elemento solo, che non si puo'
  // dividere. lunghezza(i, j): quella del gruppo dagli elementi i a j-1.
  // Restituisce gli intervalli [i, j).
  function gruppiMigliori(n, lunghezza){
    const migliore = [{ costo: 0, da: -1 }];
    for(let j = 1; j <= n; j++){
      migliore[j] = null;
      for(let i = 0; i < j; i++){
        if(!migliore[i]) continue;
        const l = lunghezza(i, j);
        if(j - i > 1 && l > ARTICOLO_MASSIMO) continue;
        // Il numero di gruppi pesa piu' di qualunque differenza di lunghezza.
        const costo = migliore[i].costo + 1e12 + l * l;
        if(!migliore[j] || costo < migliore[j].costo) migliore[j] = { costo, da: i };
      }
    }
    const gruppi = [];
    for(let j = n; j > 0; j = migliore[j].da) gruppi.unshift([migliore[j].da, j]);
    return gruppi;
  }

  // Il pezzo [da, a) del testo di un blocco, con i suoi stili.
  function tagliaTratti(tratti, da, a){
    const out = [];
    let pos = 0;
    for(const r of tratti){
      const i = Math.max(da, pos), f = Math.min(a, pos + r.t.length);
      if(i < f) out.push({ t: r.t.slice(i - pos, f - pos), grassetto: r.grassetto, corsivo: r.corsivo });
      pos += r.t.length;
    }
    return out;
  }

  // Un blocco che introduce il successivo e deve restare con lui, come un
  // titoletto. Nell'editor molti titoletti sono paragrafi in grassetto
  // ("Le motivazioni") o semplici ("Introduzione"), e le liste si aprono con
  // una riga che finisce con i due punti ("Sono obbligatori:"): trattati come
  // paragrafi, restavano in fondo a una slide con il loro seguito nella
  // successiva. Si riconoscono cosi': finiscono con i due punti, oppure sono
  // brevi e senza punteggiatura finale.
  const INTRODUZIONE_BREVE = 80;
  function introduce(testo){
    if(/:["»”’)\]]*$/.test(testo)) return true;
    return testo.length <= INTRODUZIONE_BREVE && !/[.!?…;,]["»”’)\]]*$/.test(testo);
  }

  // Divide i blocchi dell'articolo (tutti o quelli scelti) in slide di
  // testo. Un paragrafo lungo si divide in parti di lunghezza simile, a fine
  // frase; i blocchi brevi vicini stanno nella stessa slide se ci entrano; un
  // titoletto sta sempre con il testo che lo segue. Una frase piu' lunga di
  // ARTICOLO_MASSIMO resta intera, e la sua slide e' segnata troppoLunga.
  // Ogni slide: { pezzi: [{ blocco, tipo, tratti, parte, parti }], lunghezza, troppoLunga }.
  // parte e parti dicono quale pezzo di un blocco diviso e': la parte 2 di
  // una voce d'elenco, per esempio, non ha di nuovo il pallino.
  function dividiArticolo(blocchi){
    const pezzi = [];
    let apertura = 0;   // i caratteri dei blocchi appena passati che apriranno la stessa slide
    blocchi.forEach((b, k) => {
      const testo = testoDi(b.tratti);
      if(b.tipo === 'titoletto'){
        pezzi.push({ blocco: k, tipo: b.tipo, tratti: b.tratti, parte: 1, parti: 1, lunghezza: testo.length, apre: true });
        apertura += testo.length;
        return;
      }
      const frasi = frasiDi(testo);
      // Cio' che apre il blocco (un titoletto, per esempio) conta con la
      // prima parte: insieme devono stare in una slide.
      const parti = gruppiMigliori(frasi.length, (i, j) => frasi[j - 1][1] - frasi[i][0] + (i === 0 ? apertura : 0));
      const apre = introduce(testo);
      parti.forEach(([i, j], p) => {
        const da = frasi[i][0], a = frasi[j - 1][1];
        pezzi.push({ blocco: k, tipo: b.tipo, tratti: tagliaTratti(b.tratti, da, a), parte: p + 1, parti: parti.length,
                     lunghezza: a - da, apre: apre && p === parti.length - 1 });
      });
      apertura = !apre ? 0 : parti.length === 1 ? apertura + testo.length : pezzi[pezzi.length - 1].lunghezza;
    });

    // Le unita' che non si separano: cio' che apre (uno o piu' titoletti,
    // una riga che introduce) con il pezzo che lo segue.
    const unita = [];
    let inAttesa = [];
    for(const p of pezzi){
      inAttesa.push(p);
      if(!p.apre){ unita.push(inAttesa); inAttesa = []; }
    }
    // I titoletti in fondo, senza testo dopo, restano fuori: da soli o in
    // fondo a una slide non introdurrebbero niente. Una riga normale che
    // finisce con i due punti resta, perche' e' testo dell'articolo.
    let titolettoFinale = false;
    while(inAttesa.length && inAttesa[inAttesa.length - 1].tipo === 'titoletto'){ inAttesa.pop(); titolettoFinale = true; }
    if(inAttesa.length) unita.push(inAttesa);

    const lunghezzaUnita = u => u.reduce((s, p) => s + p.lunghezza, 0);
    const somme = [0];
    unita.forEach((u, i) => { somme[i + 1] = somme[i] + lunghezzaUnita(u); });
    const gruppi = gruppiMigliori(unita.length, (i, j) => somme[j] - somme[i]);

    const slide = gruppi.map(([i, j]) => {
      const scelti = unita.slice(i, j).flat();
      const lunghezza = somme[j] - somme[i];
      return {
        pezzi: scelti.map(p => ({ blocco: p.blocco, tipo: p.tipo, tratti: p.tratti, parte: p.parte, parti: p.parti })),
        lunghezza,
        troppoLunga: lunghezza > ARTICOLO_MASSIMO
      };
    });

    const avvisi = [];
    slide.forEach((s, i) => {
      if(s.troppoLunga) avvisi.push('Slide ' + (i + 1) + ': ' + s.lunghezza + ' caratteri, oltre il limite di ' + ARTICOLO_MASSIMO
        + ', per una frase che non si può dividere: resta intera.');
    });
    if(titolettoFinale) avvisi.push('Il testo finisce con un titoletto senza niente dopo: nel carosello non compare.');
    return { slide, avvisi };
  }

  /* ---------------- articoli: il disegno ---------------- */

  // La dicitura in alto nella slide di apertura: una costante sola, da
  // cambiare qui.
  const ARTICOLO_DICITURA = 'NUOVO ARTICOLO';

  // I colori della pastiglia del sottogenere: GENERE e GENERE_BORDO in
  // immagini_social.py, .tag.genre nel sito.
  const GENERE = '#c9a0ff';
  const GENERE_BORDO = '#5a3d8a';

  // Corsivo e grassetto corsivo, dalla stessa release 2.37 degli altri due.
  // Servono solo agli articoli e si caricano solo per loro: gli altri
  // caroselli non hanno corsivi. Senza queste facce il browser inclinerebbe
  // il tondo da se', con lettere diverse da quelle del sito.
  let corsiviPronti = null;

  function caricaCorsivi(){
    if(!corsiviPronti){
      corsiviPronti = (async () => {
        const facce = [
          new FontFace(FAMIGLIA, 'url(/fonts/DejaVuSans-Oblique.ttf)', { weight: '400', style: 'italic' }),
          new FontFace(FAMIGLIA, 'url(/fonts/DejaVuSans-BoldOblique.ttf)', { weight: '700', style: 'italic' })
        ];
        await Promise.all(facce.map(f => f.load().then(() => document.fonts.add(f))));
        await document.fonts.ready;
      })().catch(e => { corsiviPronti = null; throw e; });
    }
    return corsiviPronti;
  }

  function fontTratto(r, misura){
    return (r.corsivo ? 'italic ' : '') + (r.grassetto ? 'bold ' : '') + misura + 'px "' + FAMIGLIA + '", Verdana, sans-serif';
  }

  // Le misure del carattere delle slide di testo: la piu' grande con cui ci
  // stanno tutte, fra 48 e 34. Sotto i 34 si scende solo per la slide che
  // non ci sta, fino a 24, con un avviso: troncare il testo dell'articolo
  // non e' mai ammesso.
  const ARTICOLO_MISURA_MAX = 48;
  const ARTICOLO_MISURA_MIN = 34;
  const ARTICOLO_MISURA_ULTIMA = 24;
  const ARTICOLO_INTERLINEA = 1.45;

  // Lo spazio del testo nelle slide: sotto la testata (titolo e numero) e
  // sopra il marchio. ALTO_MARCHIO ripete i conti di marchio(): tre righe
  // da 26, 32 e 26 px, e il filo 28 px sopra.
  const ALTO_MARCHIO = altezzaRiga(26) + altezzaRiga(32) + altezzaRiga(26);
  const TESTO_ALTO = MARGINE + 100;
  const TESTO_BASSO = A - MARGINE - ALTO_MARCHIO - 28 - 50;

  // Le parole di un pezzo di testo. Una parola e' tutto cio' che sta fra
  // due spazi, anche a cavallo di due stili: in "**Sud**," la virgola in
  // tondo resta attaccata al grassetto e non puo' finire a capo da sola.
  // spazio e' il tratto dello spazio che precede la parola, misurato con il
  // suo stile.
  function paroleDi(tratti){
    const parole = [];
    let corrente = null, spazio = null;
    for(const r of tratti){
      for(const t of r.t.split(/( )/)){
        if(!t) continue;
        if(t === ' '){
          if(corrente){ parole.push(corrente); corrente = null; }
          spazio = r;
          continue;
        }
        if(!corrente) corrente = { frammenti: [], spazio: parole.length ? spazio : null };
        corrente.frammenti.push({ t, grassetto: r.grassetto, corsivo: r.corsivo });
      }
    }
    if(corrente) parole.push(corrente);
    return parole;
  }

  function larghezzaDi(ctx, r, t, misura){
    ctx.font = fontTratto(r, misura);
    return ctx.measureText(t).width;
  }

  // Le righe di un pezzo: a capo il piu' tardi possibile, misurando ogni
  // frammento con il suo stile. Una parola piu' larga della riga resta da sola.
  function righeDi(ctx, parole, misura, larghezza){
    const righe = [];
    let riga = [], occupato = 0;
    for(const p of parole){
      const w = p.frammenti.reduce((s, f) => s + larghezzaDi(ctx, f, f.t, misura), 0);
      const spazio = p.spazio ? larghezzaDi(ctx, p.spazio, ' ', misura) : 0;
      if(riga.length && occupato + spazio + w > larghezza){ righe.push(riga); riga = []; occupato = 0; }
      const prima = riga.length ? spazio : 0;
      riga.push({ parola: p, prima });
      occupato += prima + w;
    }
    if(riga.length) righe.push(riga);
    return righe;
  }

  // L'impaginazione di una slide a una data misura: le righe di ogni pezzo,
  // con rientro e distanza dal pezzo prima, e l'altezza totale. I titoletti
  // sono sempre in grassetto; le voci d'elenco rientrano, e solo la prima
  // parte di una voce divisa ha il pallino.
  function impagina(ctx, s, misura){
    const passo = Math.round(misura * ARTICOLO_INTERLINEA);
    const elementi = [];
    let alto = 0;
    s.pezzi.forEach((p, i) => {
      const tratti = p.tipo === 'titoletto' ? p.tratti.map(r => ({ t: r.t, grassetto: true, corsivo: r.corsivo })) : p.tratti;
      const rientro = p.tipo === 'voce' ? Math.round(misura * 1.1) : 0;
      const prima = !i ? 0
        : s.pezzi[i - 1].tipo === 'titoletto' || (p.tipo === 'voce' && s.pezzi[i - 1].tipo === 'voce') ? Math.round(misura * 0.3)
        : Math.round(misura * 0.6);
      const righe = righeDi(ctx, paroleDi(tratti), misura, UTILE - rientro);
      elementi.push({ pezzo: p, righe, rientro, prima });
      alto += prima + righe.length * passo;
    });
    return { misura, passo, elementi, alto };
  }

  function slideTestoArticolo(copertina, titolo, imp, n, totale){
    const { c, ctx } = nuovaTela();
    // Lo stesso velo fitto delle prime righe: c'e' un testo lungo da leggere.
    sfondo(ctx, copertina, 0.88);
    marchio(ctx);

    // La testata: il titolo dell'articolo in piccolo e il numero della slide.
    ctx.textAlign = 'right';
    ctx.font = font(700, 26); ctx.fillStyle = ACCENTO;
    const numero = n + '/' + totale;
    ctx.fillText(numero, L - MARGINE, MARGINE);
    const spazioTitolo = UTILE - ctx.measureText(numero).width - 30;
    const t = rigaCheSta(ctx, titolo, 700, 26, 20, spazioTitolo);
    ctx.textAlign = 'left';
    ctx.font = font(700, t.misura); ctx.fillStyle = SPENTO;
    ctx.fillText(t.t, MARGINE, MARGINE + (26 - t.misura) / 2);
    ctx.strokeStyle = ACCENTO; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(MARGINE, MARGINE + 52); ctx.lineTo(MARGINE + 60, MARGINE + 52); ctx.stroke();

    // Il testo, al centro dello spazio fra la testata e il marchio.
    let y = TESTO_ALTO + Math.max(0, (TESTO_BASSO - TESTO_ALTO - imp.alto) / 2);
    for(const el of imp.elementi){
      y += el.prima;
      const titoletto = el.pezzo.tipo === 'titoletto';
      el.righe.forEach((riga, k) => {
        if(!k && el.pezzo.tipo === 'voce' && el.pezzo.parte === 1){
          ctx.font = font(700, imp.misura); ctx.fillStyle = ACCENTO;
          ctx.fillText('•', MARGINE, y);
        }
        let x = MARGINE + el.rientro;
        ctx.fillStyle = titoletto ? ACCENTO : INCHIOSTRO;
        for(const { parola, prima } of riga){
          x += prima;
          for(const f of parola.frammenti){
            ctx.font = fontTratto(f, imp.misura);
            ctx.fillText(f.t, x, y);
            x += ctx.measureText(f.t).width;
          }
        }
        y += imp.passo;
      });
    }
    return c;
  }

  // Le pastiglie della card (sottogenere, esordio), come in
  // immagini_social.py: contorno e testo colorati, a capo se non stanno su
  // una riga. Con disegna falso misura soltanto. Restituisce l'altezza.
  function pastiglie(ctx, voci, x, y, larghezza, disegna){
    if(!voci.length) return 0;
    const MISURA = 22, ALTO = altezzaRiga(MISURA) + 14, SPAZIO = 12;
    ctx.font = font(700, MISURA);
    ctx.textAlign = 'left';
    let cx = x, cy = y;
    for(const [testo0, colore, bordo] of voci){
      let testo = testo0;
      while(ctx.measureText(testo).width + 36 > larghezza && testo.length > 4) testo = testo.slice(0, -2).trimEnd() + '…';
      const w = ctx.measureText(testo).width + 36;
      if(cx > x && cx + w > x + larghezza){ cx = x; cy += ALTO + SPAZIO; }
      if(disegna){
        rettangoloTondo(ctx, cx, cy, w, ALTO, ALTO / 2);
        ctx.strokeStyle = bordo; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = colore; ctx.fillText(testo, cx + 18, cy + 7);
      }
      cx += w + SPAZIO;
    }
    return cy + ALTO - y;
  }

  // La book-card orizzontale dell'apertura, disegnata da capo con i dati
  // della scheda: la copertina intera a sinistra; a destra titolo, autore,
  // editore e anno, sottogenere ed esordio. Non si usa l'immagine di
  // social_url: ripeterebbe il marchio, e ridotta a questa misura i suoi
  // testi non si leggerebbero. Il riquadro sta con il fondo appena sopra
  // fondo; restituisce dove comincia in alto.
  function cardOrizzontale(ctx, libro, copertina, fondo){
    const PAD = 32, ALTO_COPERTINA = 360;
    let wCop = 0;
    if(copertina) wCop = Math.min(260, Math.round(ALTO_COPERTINA * copertina.width / copertina.height));
    const x0 = MARGINE, xTesto = x0 + PAD + (wCop ? wCop + 36 : 0);
    const larghezza = x0 + UTILE - PAD - xTesto;

    const titolo = adatta(ctx, libro.titolo || '', { peso: 700, max: 40, min: 28, larghezza, altezza: 3 * altezzaRiga(40), maxRighe: 3, bilancia: true });
    const autore = libro.autore ? rigaCheSta(ctx, libro.autore, 400, 30, 22, larghezza) : null;
    const edizione = [libro.editore, libro.anno].filter(Boolean).join(', ');
    const riga2 = edizione ? rigaCheSta(ctx, edizione, 400, 26, 20, larghezza) : null;
    const voci = [];
    const genere = String(libro.genere || '').trim().toLowerCase();
    if(genere) voci.push([genere, GENERE, GENERE_BORDO]);
    if(libro.esordio) voci.push(['ESORDIO', ACCENTO, ACCENTO]);
    const altoPastiglie = pastiglie(ctx, voci, 0, 0, larghezza, false);
    const altoTesto = titolo.alto + (autore ? 14 + altezzaRiga(autore.misura) : 0)
      + (riga2 ? 6 + altezzaRiga(riga2.misura) : 0) + (altoPastiglie ? 24 + altoPastiglie : 0);
    const alto = Math.max(wCop ? ALTO_COPERTINA : 0, altoTesto) + 2 * PAD;
    const y0 = fondo - alto;

    // Il riquadro: fondo scuro semitrasparente e filo, come un ritaglio della card.
    ctx.save();
    rettangoloTondo(ctx, x0, y0, UTILE, alto, 24);
    ctx.fillStyle = 'rgba(15,16,19,0.72)'; ctx.fill();
    ctx.strokeStyle = BORDO; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    if(wCop) copertinaIn(ctx, copertina, x0 + PAD, y0 + (alto - ALTO_COPERTINA) / 2, wCop, ALTO_COPERTINA, 12);

    let y = y0 + (alto - altoTesto) / 2;
    ctx.textAlign = 'left';
    ctx.font = font(700, titolo.misura); ctx.fillStyle = INCHIOSTRO;
    for(const r of titolo.righe){ ctx.fillText(r.t, xTesto, y); y += altezzaRiga(titolo.misura); }
    if(autore){
      y += 14;
      ctx.font = font(400, autore.misura); ctx.fillStyle = INCHIOSTRO;
      ctx.fillText(autore.t, xTesto, y); y += altezzaRiga(autore.misura);
    }
    if(riga2){
      y += 6;
      ctx.font = font(400, riga2.misura); ctx.fillStyle = SPENTO;
      ctx.fillText(riga2.t, xTesto, y); y += altezzaRiga(riga2.misura);
    }
    if(altoPastiglie) pastiglie(ctx, voci, xTesto, y + 24, larghezza, true);
    return y0;
  }

  // La slide di apertura: deve dire subito "articolo" e non confondersi con
  // la card del libro, che ha la copertina grande al centro. In alto la
  // dicitura in una pastiglia piena; sotto il titolo dell'articolo in
  // grande, a sinistra; in basso la book-card orizzontale, piccola; il
  // marchio in fondo. Senza libro: sfondo neutro con l'alone d'accento,
  // come l'immagine d'insieme del mese, e il titolo prende lo spazio.
  function slideAperturaArticolo(titolo, libro, copertina){
    const { c, ctx } = nuovaTela();
    if(copertina) sfondo(ctx, copertina, 0.80);
    else {
      ctx.fillStyle = FONDO; ctx.fillRect(0, 0, L, A);
      const alone = ctx.createRadialGradient(CENTRO, A * 0.4, 50, CENTRO, A * 0.4, 760);
      alone.addColorStop(0, 'rgba(122,166,255,0.16)');
      alone.addColorStop(1, 'rgba(122,166,255,0)');
      ctx.fillStyle = alone; ctx.fillRect(0, 0, L, A);
    }
    const filo = marchio(ctx);

    // La dicitura: pastiglia piena nel colore d'accento, testo scuro.
    const MISURA = 30, ALTO = altezzaRiga(MISURA) + 26;
    ctx.font = font(700, MISURA);
    const w = ctx.measureText(ARTICOLO_DICITURA).width + 56;
    rettangoloTondo(ctx, MARGINE, MARGINE, w, ALTO, ALTO / 2);
    ctx.fillStyle = ACCENTO; ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = FONDO;
    ctx.fillText(ARTICOLO_DICITURA, MARGINE + 28, MARGINE + 13);

    const basso = libro ? cardOrizzontale(ctx, libro, copertina, filo - 50) - 50 : filo - 60;
    const alto = MARGINE + ALTO + 50;
    const t = adatta(ctx, titolo || '', { peso: 700, max: libro ? 84 : 96, min: 48, larghezza: UTILE, altezza: basso - alto, bilancia: true });
    let y = alto + (basso - alto - t.alto) / 2;
    ctx.textAlign = 'left';
    ctx.font = font(700, t.misura); ctx.fillStyle = INCHIOSTRO;
    for(const r of t.righe){ ctx.fillText(r.t, MARGINE, y); y += altezzaRiga(t.misura); }
    return c;
  }

  // d: titolo (dell'articolo), blocchi (quelli scelti, nell'ordine
  // dell'articolo), libro (null o { titolo, autore, editore, anno, genere,
  // esordio, copertina }), nomeBase.
  // Le immagini sono l'apertura e una per slide di testo: il limite di 10
  // lo fa rispettare il pannello, scegliendo i blocchi.
  async function preparaArticolo(d){
    const avvisi = [];
    try{ await caricaCaratteri(); }
    catch(e){ avvisi.push('Il carattere DejaVu Sans non si è caricato: le immagini usano un carattere di ripiego, controllale prima di pubblicarle.'); }
    try{ await caricaCorsivi(); }
    catch(e){ avvisi.push('Il corsivo di DejaVu Sans non si è caricato: il browser inclina il tondo da sé. Controlla le immagini prima di pubblicarle.'); }

    const divise = dividiArticolo(d.blocchi || []);
    avvisi.push(...divise.avvisi);
    if(!divise.slide.length) avvisi.push('Non c\'è testo da mettere nelle slide: resta solo l\'apertura.');

    let copertina = null;
    if(d.libro && d.libro.copertina){
      try{ copertina = await caricaImmagine(d.libro.copertina); }
      catch(e){
        avvisi.push('Copertina non utilizzabile (' + dominio(d.libro.copertina) + '): il dominio non concede il permesso CORS o l\'indirizzo non risponde. '
          + 'Le slide hanno lo sfondo neutro e la card è senza copertina.');
      }
    } else if(d.libro){
      avvisi.push('Il libro collegato non ha l\'indirizzo della copertina: le slide hanno lo sfondo neutro.');
    }

    // La misura comune: la piu' grande a cui stanno tutte le slide normali.
    // Le slide con una frase troppo lunga non la abbassano per le altre.
    const { ctx } = nuovaTela();
    const spazio = TESTO_BASSO - TESTO_ALTO;
    const sta = (s, m) => impagina(ctx, s, m).alto <= spazio;
    const normali = divise.slide.filter(s => !s.troppoLunga);
    let comune = ARTICOLO_MISURA_MIN;
    for(let m = ARTICOLO_MISURA_MAX; m >= ARTICOLO_MISURA_MIN; m -= 2){
      if(normali.every(s => sta(s, m))){ comune = m; break; }
    }
    const impaginate = divise.slide.map((s, i) => {
      let m = comune;
      while(m > ARTICOLO_MISURA_ULTIMA && !sta(s, m)) m -= 2;
      if(!sta(s, m)) avvisi.push('Slide ' + (i + 1) + ': il testo non ci sta nemmeno a ' + m + ' px ed esce dallo spazio. Accorcialo nell\'articolo o togli quel blocco.');
      else if(m < comune) avvisi.push('Slide ' + (i + 1) + ': il testo non ci sta a ' + comune + ' px come nelle altre, è a ' + m + ' px.');
      return impagina(ctx, s, m);
    });

    const immagini = [['apertura', 'Apertura', slideAperturaArticolo(d.titolo, d.libro, copertina)]];
    impaginate.forEach((imp, i) => {
      const n = (i + 1) + '/' + impaginate.length;
      immagini.push(['testo-' + (i + 1), 'Testo ' + n, slideTestoArticolo(copertina, d.titolo, imp, i + 1, impaginate.length)]);
    });
    return { immagini: await esporta(immagini, d.nomeBase), avvisi, misura: comune };
  }

  /* ---------------- immagini di partenza ----------------
     Con fetch in modalita' CORS invece di <img crossOrigin>: il requisito e'
     lo stesso (senza il permesso del dominio il canvas resterebbe "sporco" e
     non si potrebbe esportare), ma cosi' si puo' chiedere cache 'no-cache',
     come fa il sito: card e copertine si rifanno allo stesso indirizzo, e la
     copia in memoria del browser sarebbe quella vecchia. */
  async function caricaImmagine(url){
    const r = await fetch(url, { mode: 'cors', cache: 'no-cache' });
    if(!r.ok) throw new Error('HTTP ' + r.status);
    const blob = await r.blob();
    // createImageBitmap e non img.decode(): decode() aspetta che la pagina
    // venga disegnata, e con la finestra in secondo piano non finiva mai
    // (provato: il carosello restava su "Preparo le immagini…").
    if(window.createImageBitmap){
      try{ return await createImageBitmap(blob); }catch(e){ /* si ripiega sotto */ }
    }
    return new Promise((ok, ko) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => ko(new Error('immagine illeggibile'));
      img.src = URL.createObjectURL(blob);
    });
  }

  function dominio(url){
    try{ return new URL(url).hostname; }catch(e){ return url; }
  }

  /* ---------------- interfaccia per il pannello ---------------- */

  // d: titolo, autore, editore, anno, copertina, socialUrl, pitch, affini,
  // incipit, consenso, esordio, instagram, slug, nomeBase.
  // formato: 'post' (1080x1350, il carosello del feed) o 'verticale'
  // (1080x1920, per storie e Reel: copertina intera e incipit a schermate).
  async function prepara(d, formato){
    if(formato === 'verticale') return preparaVerticale(d);
    const avvisi = [];
    try{ await caricaCaratteri(); }
    catch(e){ avvisi.push('Il carattere DejaVu Sans non si è caricato: le immagini usano un carattere di ripiego, controllale prima di pubblicarle.'); }

    let copertina = null;
    if(d.copertina){
      try{ copertina = await caricaImmagine(d.copertina); }
      catch(e){
        avvisi.push('Copertina non utilizzabile (' + dominio(d.copertina) + '): il dominio non concede il permesso CORS o l\'indirizzo non risponde. '
          + 'Succede alle copertine non ancora migrate sullo Storage: le slide hanno lo sfondo neutro.');
      }
    } else {
      avvisi.push('La scheda non ha l\'indirizzo della copertina: le slide hanno lo sfondo neutro.');
    }

    let card = null;
    if(d.socialUrl){
      try{ card = await caricaImmagine(d.socialUrl); }
      catch(e){ avvisi.push('Manca la slide della scheda: l\'immagine per Instagram non si scarica (' + e.message + ').'); }
    } else {
      avvisi.push('Manca la slide della scheda: l\'immagine per Instagram non è ancora pronta. La prepara pagine.yml entro quattro ore dalla pubblicazione.');
    }

    const slide = [];
    // Il gancio regge senza le letture affini, non senza la frase: una riga
    // di titoli da sola su un fondo vuoto non aggancia nessuno, e la slide
    // si omette.
    if(d.pitch){
      slide.push(['gancio', 'Gancio', slideGancio(copertina, d)]);
      if(!d.affini) avvisi.push('Il gancio è senza «Per chi ha amato»: la scheda non ha le letture affini.');
    } else {
      avvisi.push('Manca la slide del gancio: la scheda non ha «Il libro in una frase».');
    }
    if(card) slide.push(['scheda', 'Scheda', slideScheda(card)]);
    // L'incipit e' un testo protetto: senza il consenso registrato non si
    // prepara nemmeno l'immagine.
    if(d.incipit && d.consenso){
      const parti = d.incipit.length > INCIPIT_SU_DUE ? spezzaIncipit(d.incipit) : [d.incipit];
      parti.forEach((testo, i) => {
        const n = parti.length > 1 ? ' ' + (i + 1) + '/' + parti.length : '';
        slide.push(['prime-righe' + (n ? '-' + (i + 1) : ''), 'Le prime righe' + n, slidePrimeRighe(copertina, d, testo, i + 1, parti.length)]);
      });
    }
    else if(d.incipit) avvisi.push('Manca la slide delle prime righe: l\'incipit c\'è, ma non il consenso a pubblicarlo.');
    else avvisi.push('Manca la slide delle prime righe: la scheda non ha l\'incipit.');

    return { immagini: await esporta(slide, d.nomeBase), avvisi };
  }

  // Il numero nel nome tiene l'ordine del carosello anche fra i file scaricati.
  // JPEG e non PNG: sugli sfondi sfocati un PNG pesava qualche MB contro le
  // centinaia di KB della card, e Instagram ricomprime comunque in JPEG.
  // Tutte le tele sono opache, quindi la trasparenza non serve.
  function esporta(slide, base){
    return Promise.all(slide.map(async ([tipo, etichetta, c], i) => {
      const blob = await new Promise((ok, ko) => c.toBlob(b => b ? ok(b) : ko(new Error('toBlob')), 'image/jpeg', 0.92));
      return { nome: base + '-' + (i + 1) + '-' + tipo + '.jpg', etichetta, blob, url: URL.createObjectURL(blob) };
    }));
  }

  async function preparaVerticale(d){
    const avvisi = [];
    try{ await caricaCaratteri(); }
    catch(e){ avvisi.push('Il carattere DejaVu Sans non si è caricato: le immagini usano un carattere di ripiego, controllale prima di pubblicarle.'); }

    let copertina = null;
    if(d.copertina){
      try{ copertina = await caricaImmagine(d.copertina); }
      catch(e){
        avvisi.push('Manca l\'immagine della copertina: il dominio della copertina (' + dominio(d.copertina) + ') non concede il permesso CORS o non risponde. '
          + 'Succede alle copertine non ancora migrate sullo Storage; le prime righe hanno lo sfondo neutro.');
      }
    } else {
      avvisi.push('Manca l\'immagine della copertina: la scheda non ne ha l\'indirizzo.');
    }

    // Lo stesso ordine del post: prima il gancio, che incuriosisce piu' della
    // sola copertina, poi la copertina come "rivelazione", poi l'incipit.
    const slide = [];
    if(d.pitch){
      slide.push(['gancio', 'Gancio', slideGancio(copertina, d, ZONA_VERTICALE)]);
      if(!d.affini) avvisi.push('Il gancio è senza «Per chi ha amato»: la scheda non ha le letture affini.');
    } else {
      avvisi.push('Manca il gancio: la scheda non ha «Il libro in una frase».');
    }
    if(copertina) slide.push(['copertina', 'Copertina', slideCopertinaVerticale(copertina)]);
    if(d.incipit && d.consenso){
      const n = Math.min(3, Math.max(1, Math.ceil(d.incipit.length / INCIPIT_PER_SCHERMATA)));
      const parti = spezzaInParti(d.incipit, n);
      parti.forEach((testo, i) => {
        const num = parti.length > 1 ? ' ' + (i + 1) + '/' + parti.length : '';
        slide.push(['prime-righe' + (num ? '-' + (i + 1) : ''), 'Le prime righe' + num,
          slidePrimeRighe(copertina, d, testo, i + 1, parti.length, ZONA_VERTICALE)]);
      });
    }
    else if(d.incipit) avvisi.push('Mancano le prime righe: l\'incipit c\'è, ma non il consenso a pubblicarlo.');
    else avvisi.push('Mancano le prime righe: la scheda non ha l\'incipit.');

    return { immagini: await esporta(slide, d.nomeBase + '-verticale'), avvisi };
  }

  // La didascalia da incollare nel post, come quella del sito, con in piu'
  // il profilo da taggare. L'indirizzo e' senza https:// perche' nelle
  // didascalie di Instagram i link non si cliccano.
  function didascalia(d){
    const righe = ['«' + (d.titolo || '') + '»' + (d.autore ? ' di ' + d.autore : '')];
    const edizione = [d.editore, d.anno].filter(Boolean).join(', ');
    if(edizione) righe.push(edizione);
    if(d.esordio) righe.push('Un esordio.');
    if(d.instagram) righe.push('@' + d.instagram);
    if(d.slug) righe.push('', 'La scheda completa è nel catalogo di Fantasy Italia — Nuove Proposte:', SITO + '/libri/' + d.slug + '/');
    righe.push('', IG_ETICHETTE + (d.esordio ? ' #esordio' : ''));
    return righe.join('\n');
  }

  // La didascalia del carosello di un articolo: il titolo, il libro collegato
  // con il profilo da taggare, l'indirizzo dell'articolo senza https:// e gli
  // hashtag. d: { titolo, libro (null o { titolo, autore, instagram }), slug }.
  // slug vuoto (una bozza): niente indirizzo, perche' la pagina non e' online.
  function didascaliaArticolo(d){
    const righe = [d.titolo || ''];
    if(d.libro){
      righe.push('', '«' + (d.libro.titolo || '') + '»' + (d.libro.autore ? ' di ' + d.libro.autore : ''));
      if(d.libro.instagram) righe.push('@' + d.libro.instagram);
    }
    if(d.slug) righe.push('', 'L\'articolo completo è nel sito di Fantasy Italia — Nuove Proposte:', SITO + '/articoli/' + d.slug + '/');
    righe.push('', IG_ETICHETTE);
    return righe.join('\n');
  }

  // Il link per l'adesivo «Link» delle storie, l'unico che li' si tocca. Con
  // ref=ig-storia la visita si riconosce nel riquadro "Provenienza".
  // sezione: 'libri' o 'articoli'.
  function linkStoria(sezione, slug){
    return 'https://' + SITO + '/' + sezione + '/' + slug + '/?ref=ig-storia';
  }

  // Chrome rifiuta una condivisione con piu' di 10 file, con lo stesso errore
  // di un tocco non valido (NotAllowedError), e canShare non lo segnala:
  // il carosello di novembre 2026, 12 immagini, non apriva mai il pannello.
  const MAX_FILE_CONDIVISI = 10;

  function fileDa(immagini){
    return immagini.map(i => new File([i.blob], i.nome, { type: i.blob.type }));
  }

  function puoCondividere(immagini){
    // Solo su telefono e tablet, come nel sito: dal computer il pannello di
    // condivisione esiste, ma Instagram non c'e', e i file scaricati servono di piu'.
    const suTelefono = window.matchMedia && window.matchMedia('(pointer:coarse)').matches;
    if(!suTelefono || !navigator.canShare || immagini.length > MAX_FILE_CONDIVISI) return false;
    return navigator.canShare({ files: fileDa(immagini) });
  }

  // Le serie di immagini gia' rifiutate una volta: al secondo rifiuto non si
  // chiede un terzo tocco, si scarica.
  const rifiutate = new WeakSet();

  // La stessa logica di pulsanteInstagram in index.html: la didascalia negli
  // appunti subito, finche' il tocco e' "fresco"; poi il pannello di
  // condivisione con i soli file; e lo scaricamento come ripiego.
  // Con perStoria il testo e' il link di linkStoria: Instagram non accetta
  // l'adesivo da fuori, quindi si copia e si dice dove incollarlo.
  async function consegna(immagini, testo, perStoria){
    let copiata = false;
    const appunti = navigator.clipboard && testo
      ? navigator.clipboard.writeText(testo).then(() => { copiata = true; }).catch(() => {})
      : Promise.resolve();
    const nota = () => perStoria
      ? (copiata ? ' Il link è negli appunti: nella storia aggiungi l\'adesivo «Link» e incollalo.'
                 : ' Il link non si è copiato, copialo da qui per l\'adesivo «Link»: ' + testo)
      : (copiata ? ' La didascalia è negli appunti: incollala nel post.' : '');

    if(puoCondividere(immagini)){
      const file = fileDa(immagini);
      // Solo i file: se insieme si passa del testo, alcune app prendono
      // quello e lasciano cadere le immagini.
      const [esito] = await Promise.allSettled([navigator.share({ files: file }), appunti]);
      if(esito.status === 'fulfilled') return { testo: 'Nel pannello scegli Instagram' + (perStoria ? ', poi Storie' : '')
        + (immagini.length > 1 ? ': le immagini arrivano nell\'ordine dell\'anteprima.' : '.') + nota() };
      const nome = esito.reason && esito.reason.name;
      if(nome === 'AbortError') return { testo: '' };
      // Safari a volte rifiuta il primo tocco: le immagini sono pronte, il
      // secondo parte subito. Se rifiuta anche quello, il motivo e' un
      // altro e un terzo tocco non servirebbe: si scarica.
      if(nome === 'NotAllowedError' && !rifiutate.has(immagini)){
        rifiutate.add(immagini);
        return { testo: 'Immagini pronte: tocca ancora il pulsante.', ritocca: true };
      }
      // Qualunque altro errore: si ripiega sullo scaricamento.
    }

    await appunti;
    for(const i of immagini){
      const a = document.createElement('a');
      a.href = i.url; a.download = i.nome;
      document.body.appendChild(a); a.click(); a.remove();
      // Una pausa fra un file e l'altro: alcuni browser, a scaricamenti
      // troppo ravvicinati, tengono solo il primo.
      await new Promise(ok => setTimeout(ok, 400));
    }
    return { testo: (immagini.length > 1
      ? 'Immagini scaricate (' + immagini.length + '). Se il browser chiede il permesso per più file, concedilo.'
      : 'Immagine scaricata.') + nota() };
  }

  function libera(immagini){
    (immagini || []).forEach(i => URL.revokeObjectURL(i.url));
  }

  window.CaroselloInstagram = { prepara, consegna, didascalia, linkStoria, puoCondividere, libera, preparaMese, didascaliaMese,
    blocchiArticolo, dividiArticolo, preparaArticolo, didascaliaArticolo };
})();
