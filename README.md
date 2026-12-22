# Sistema solare

Il sistema solare in 3D con proporzioni reali: Sole, otto pianeti e Plutone, 461 lune, comete in viaggio, ISS e altri satelliti artificiali, alla posizione della data scelta.
React + TypeScript + Vite + Three.js, installabile come PWA, utilizzabile con mouse, tastiera e dito.

![Saturno con gli anelli e le lune interne](docs/img/saturno.jpg)

## Avvio

Serve Node.js 22.

```
npm install
npm run dev        # sviluppo, http://localhost:5176
npm run build      # build di produzione in dist/
npm run preview    # prova della build, http://localhost:4176
npm test           # 130 test, in gran parte confronti con JPL Horizons
npm run dati       # riscarica comete e satelliti artificiali
```

Su Windows basta un doppio clic su `Sistema-Solare.bat`.

## Che cosa si vede

- Rotazione di Sole e pianeti attorno al proprio asse e rivoluzione attorno al Sole, a velocità regolabile da tempo reale a un anno al secondo, anche all'indietro, dal 1800 al 2050.
- Orbite, assi di rotazione, nomi, lune irregolari, satelliti e comete, ognuno attivabile da Mostra.
- Una scheda con i dati del corpo scelto: distanza, velocità, periodo, inclinazione dell'asse, quota e punto sorvolato per i satelliti.

![La ISS in scala reale](docs/img/iss.jpg)

## Proporzioni

Dimensioni e distanze sono nella stessa scala. Da lontano i corpi sarebbero invisibili, perciò un puntino ne segna la posizione finché la sfera reale non diventa più grande. In Mostra si possono ingrandire tutti i corpi di 10 o 50 volte, con le orbite delle loro lune: i rapporti fra i corpi restano reali.

## Comandi

| Azione | Mouse o dito | Tastiera |
| --- | --- | --- |
| Girare la vista | trascinare | frecce |
| Avvicinarsi | rotella o due dita | + e - |
| Raggiungere un corpo | clic sul corpo, sul nome o nell'elenco | 0 Sole, da 1 a 9 i pianeti |
| Pausa, velocità, verso | pulsanti e cursore | Spazio; , e .; R |
| Adesso, vista generale | pulsanti | N; Home |

## Precisione

| Corpi | Metodo | Scarto misurato su Horizons |
| --- | --- | --- |
| Pianeti | elementi JPL 1800-2050 | sotto 0,2 gradi |
| Luna | serie dell'Astronomical Almanac | sotto 0,5 gradi |
| 23 lune principali | elementi medi, in 18 casi riadattati a Horizons 2024-2030 | da 0,01 a 3 gradi |
| Iperione | come sopra, ma il moto è irregolare | circa 6,5 gradi |
| Altre lune | elementi medi JPL | orbita reale, posizione sull'orbita indicativa |
| Comete | due corpi, elementi JPL | sotto lo 0,5% della distanza |
| Satelliti artificiali | SGP4, dati CelesTrak | validi entro 30 giorni |

Le superfici di Plutone e delle lune diverse dalla Luna sono generate, con colori indicativi.

## Struttura

```
src/engine/   calcolo puro: Keplero, pianeti, lune, comete, satelliti, tempo
src/data/     lune, comete, satelliti e stelle in JSON
src/render/   scena Three.js, shader, aspetto delle lune, modelli dei satelliti
src/ui/       elenco dei corpi e aiuto
tests/        test del motore; horizons.json contiene le posizioni di riferimento
e2e/          prove nel browser (Python + Playwright)
tools/        icone e aggiornamento dei dati
docs/         guida HTML
```

## Pubblicazione su GitHub Pages

I flussi sono in `.github/workflows/`: ogni push su `main` esegue i test e pubblica. La build per Pages usa la base `/sistema-solare/` (vedi `vite.config.ts`): se il repository ha un altro nome va cambiata. In Settings → Pages scegliere "GitHub Actions". A ogni nuova versione va aumentato il numero di `CACHE` in `public/sw.js`.

## Licenza

Codice MIT. Mappe di [Solar System Scope](https://www.solarsystemscope.com/textures/) con licenza CC BY 4.0. Fonti e condizioni complete in [CREDITI.md](CREDITI.md).
