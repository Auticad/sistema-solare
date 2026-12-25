# Sistema solare

Il sistema solare in 3D con proporzioni reali: Sole, otto pianeti e Plutone, 460 lune, comete, asteroidi, ISS e altri satelliti artificiali, sonde spaziali, alla posizione della data scelta. Con eclissi, sciami di meteore, confronto delle dimensioni e cielo visto dalla propria città.
React + TypeScript + Vite + Three.js, installabile come PWA, utilizzabile con mouse, tastiera e dito.

![Saturno con gli anelli e le lune interne](docs/img/saturno.jpg)

## Avvio

Serve Node.js 22.

```
npm install
npm run dev        # sviluppo, http://localhost:5176
npm run build      # build di produzione in dist/
npm run preview    # prova della build, http://localhost:4176
npm test           # 236 test, in gran parte confronti con JPL Horizons
npm run dati       # riscarica comete, passaggi di asteroidi e satelliti
```

Su Windows basta un doppio clic su `Sistema-Solare.bat`.

## Che cosa si vede

- Rotazione di Sole e pianeti attorno al proprio asse e rivoluzione attorno al Sole, a velocità regolabile da tempo reale a un anno al secondo, anche all'indietro, dal 1800 al 2050.
- Orbite, assi di rotazione, nomi, lune irregolari, satelliti e comete, ognuno attivabile da Mostra.
- Una scheda con i dati del corpo scelto: distanza, velocità, periodo, inclinazione dell'asse, quota e punto sorvolato per i satelliti.

- **Traiettorie interattive**: passando il mouse su un'orbita compaiono corpo, data del passaggio, distanza e velocità in quel punto; con un clic il riquadro resta fermo e permette di raggiungere il corpo o di andare a quella data.
- **Cerca** (tasto `/`): trova insieme corpi ed eventi, anche con più parole, per esempio «voyager nettuno» o «eclissi 2027».
- **Menu a voci**: Corpi ed Eventi mostrano solo le voci principali; se ne apre una alla volta e i titoli restano visibili.
- **Eventi**: sciami di meteore, eclissi di Sole e di Luna, ombre delle lune su Giove, incontri storici delle sonde, asteroidi in avvicinamento. Un clic porta nel posto e nel momento giusti.
- **Confronto**: Sole, pianeti, lune maggiori e pianeti nani affiancati nella stessa scala.
- **Cielo**: pianeti, costellazioni e passaggi visibili della ISS da 12 città italiane, da coordinate libere o dalla propria posizione, che resta sul dispositivo.
- **Asteroidi**: 81 con nome, tra cui i pianeti nani, e una nube di 2508 orbite reali fra fascia principale, troiani, vicini alla Terra e oltre Nettuno.
- **Sonde**: Voyager 1 e 2, Pioneer 10 e 11, New Horizons, Parker Solar Probe, Solar Orbiter, James Webb, Juice ed Europa Clipper, con modelli in scala, rotta e 12 incontri con i pianeti da rivivere.
- **Sciami**: Quadrantidi, Liridi, Eta Aquaridi, Perseidi, Orionidi, Leonidi e Geminidi, con la Terra che li attraversa.

![L'ombra della Luna sull'Egitto il 2 agosto 2027](docs/img/eclissi.jpg)

![Voyager 2 a Nettuno, 25 agosto 1989](docs/img/nettuno.jpg)

![La Terra attraversa lo sciame delle Geminidi](docs/img/geminidi.jpg)

![La ISS in scala reale](docs/img/iss.jpg)

## Superfici da vicino

Luna, Marte, Terra, Mercurio, Cerere, Vesta, Europa, Encelado e Plutone hanno mappe ad alta risoluzione, da 60 a 500 metri per punto. Si scaricano a riquadri mentre ti avvicini, da NASA Solar System Treks, NASA GIBS e USGS Astrogeology: serve internet, altrimenti resta la mappa di base. I nomi dei luoghi vengono dal Gazetteer of Planetary Nomenclature (IAU/USGS).

### Rilievo di Luna e Marte

Le altezze sono quelle misurate dalle sonde (LOLA per la Luna, MOLA e HRSC per Marte), con ombre portate dai monti. Tasto destro, o due dita, per inclinare e girare la vista; «Luce radente» porta il tempo all'alba o al tramonto di quel punto.

![Il cratere Tycho con luce radente](docs/img/tycho.jpg)

## Galassie e buchi neri

La voce «Galassie» mostra la Via Lattea in 3D, ricostruita dalle misure: bracci dalle distanze di Reid e altri (2019), Sole a 26.600 anni luce dal centro. Ci si arriva anche allontanandosi dal sistema solare oltre il limite. «Buchi neri» affianca le fotografie vere di Sagittarius A* e M87* (EHT Collaboration, CC BY 4.0) a una simulazione della luce piegata dalla gravità.

![La Via Lattea ricostruita](docs/img/galassia.jpg)

«Galassie» aggiunge nove galassie vicine in 3D: Andromeda, Triangolo, Centaurus A, Girandola, Vortice, Sombrero, M87, NGC 1300 e Antenne. Sono ricostruzioni dalle caratteristiche osservate (tipo, dimensioni, inclinazione, bracci, barra, polvere), con la fotografia vera di Hubble accanto (ESA/Hubble, CC BY 4.0). «Mappa» le colloca attorno alla Via Lattea, ciascuna nella sua direzione e alla sua distanza.

![Le nove galassie ricostruite](docs/img/galassie-vicine.jpg)

## Viaggi fra pianeti ed eclissi sulla carta

In «Eventi», «Viaggi fra pianeti» calcola le finestre di lancio fra due pianeti (problema di Lambert), disegna la rotta e il diagramma dei costi: per Marte la prossima partenza è a novembre 2028. «Percorso sulla Terra», fra le eclissi di Sole, disegna la fascia di totalità sulla carta e dà gli orari per la città scelta.

![Rotta Terra-Marte e diagramma dei costi](docs/img/viaggi.jpg)

La mappa delle galassie include 43 galassie luminose e 766 nane del Local Volume Database (Pace 2025, CC0), più gli ammassi della Vergine e della Fornace.

## Puntare il telefono verso il cielo

In «Cielo», «Punta il cielo» mostra la porzione di cielo nella direzione in cui guarda il telefono, usando i sensori di orientamento: stelle, pianeti, ISS, sonde e galassie, con un mirino e una freccia verso l'oggetto cercato. Sul computer si trascina. Su iPhone serve concedere il permesso ai sensori; la bussola del telefono può sbagliare di 10-20 gradi e si corregge trascinando di lato.

## Dati aggiornati da soli

I satelliti si aggiornano dall'app (CelesTrak). Comete e passaggi di asteroidi arrivano dal JPL, che non accetta richieste dal browser: li scarica ogni lunedì il flusso `.github/workflows/dati.yml`, che esegue i test e ripubblica il sito. Prima di lavorare in locale: `git pull --rebase`.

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
| Terra, Luna | Astronomy Engine | 0,002 e 0,01 gradi |
| Io, Europa, Ganimede, Callisto | Astronomy Engine | sotto 0,05 gradi |
| Altri pianeti | elementi JPL 1800-2050 | sotto 0,2 gradi |
| 19 lune principali | elementi medi, quasi tutti riadattati a Horizons 2024-2030 | da 0,01 a 3 gradi |
| Iperione | come sopra, ma il moto è irregolare | circa 6,5 gradi |
| Altre lune | elementi medi JPL | orbita reale, posizione sull'orbita indicativa |
| Comete | due corpi, elementi JPL | sotto lo 0,5% della distanza |
| Asteroidi, 9 passaggi ravvicinati | traiettorie Horizons | distanza minima entro l'1% |
| Altri asteroidi | due corpi, elementi JPL | lo scarto cresce con gli anni |
| Sonde in viaggio | nodi Horizons e moto a due corpi | sotto 60.000 km |
| Sonde presso i pianeti | come sopra, rispetto al pianeta | circa 150 km dalla rotta Horizons |
| Satelliti artificiali | SGP4, dati CelesTrak | validi entro 30 giorni |

Il numero di meteore all'ora degli sciami è un modello indicativo. Le superfici senza foto ravvicinate (Eris, Haumea, lune minori) sono inventate: la scheda di Eris e Haumea lo segnala.

## Struttura

```
src/engine/   calcolo puro: Keplero, pianeti, lune, comete, asteroidi, satelliti, sonde, eclissi, sciami, cielo, tempo
src/data/     lune, comete, asteroidi, satelliti, sonde, stelle e costellazioni in JSON
src/render/   scena Three.js, shader, aspetto delle lune, modelli dei satelliti
src/ui/       menu e ricerca, corpi, eventi, confronto, cielo, sciami e aiuto
tests/        test del motore; horizons.json contiene le posizioni di riferimento
e2e/          prove nel browser (Python + Playwright)
tools/        icone e aggiornamento dei dati
docs/         guida HTML
```

## Pubblicazione su GitHub Pages

I flussi sono in `.github/workflows/`: ogni push su `main` esegue i test e pubblica. La build per Pages usa la base `/sistema-solare/` (vedi `vite.config.ts`): se il repository ha un altro nome va cambiata. In Settings → Pages scegliere "GitHub Actions". A ogni nuova versione va aumentato il numero di `CACHE` in `public/sw.js`.

## Licenza

Codice MIT. Mappe di [Solar System Scope](https://www.solarsystemscope.com/textures/) e degli autori di Stellarium, con licenza CC BY 4.0. Fonti e condizioni complete in [CREDITI.md](CREDITI.md).
