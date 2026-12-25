# Dati e materiali di terzi

La licenza MIT copre il codice di questo progetto. Il resto ha licenze e fonti proprie.

| Materiale | File | Fonte | Condizioni |
| --- | --- | --- | --- |
| Mappe di Sole, pianeti, Luna, nubi e anelli | `public/textures/` | [Solar System Scope](https://www.solarsystemscope.com/textures/), da immagini NASA | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); le immagini JPEG sono state ricompresse |
| Mappe di lune, Plutone, Cerere, Vesta, Eris e Haumea | `public/textures/lune/` | [Stellarium](https://github.com/Stellarium/stellarium/tree/master/textures): Oleg Pluton (Helleformer), Kexitt, Snowfall, MrSpace43, FarGetaNik, Magenta Meteorite; David Seal (NASA/JPL) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) per gli autori, pubblico dominio per NASA/JPL; mappe ridimensionate, ricompresse e in parte combinate |
| Mappa di Callisto | `public/textures/lune/504.jpg` | John van Vliet, da immagini NASA/JPL/USGS, tramite Stellarium | CC BY-SA: anche la versione ricompressa resta con questa licenza |
| Mappe di Dione ed Encelado | `public/textures/lune/` | NASA/JPL/SSI, CICLOPS, tramite Stellarium | pubblico dominio |
| Mappe di Giapeto e Bennu, dettaglio di Io, Europa, Ganimede e Fobos | `public/textures/lune/` | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | libere, senza copyright secondo NASA |
| Posizioni di Terra, Luna e lune galileiane, eclissi | libreria `astronomy-engine` | [Astronomy Engine](https://github.com/cosinekitty/astronomy), Don Cross | MIT |
| Asteroidi e passaggi ravvicinati | `src/data/asteroidi.json` | [NASA/JPL, SBDB](https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html), [Close Approach Data](https://ssd-api.jpl.nasa.gov/doc/cad.html) e Horizons | dati pubblici |
| Elementi orbitali dei pianeti | `src/engine/planets.ts` | [NASA/JPL, Approximate Positions of the Planets](https://ssd.jpl.nasa.gov/planets/approx_pos.html) | dati pubblici |
| Orbite e raggi delle lune | `src/data/lune.json` | [NASA/JPL, Planetary Satellite Mean Elements](https://ssd.jpl.nasa.gov/sats/elem/) e [Horizons](https://ssd.jpl.nasa.gov/horizons/) | dati pubblici |
| Comete | `src/data/comete.json` | [NASA/JPL, Small-Body Database](https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html) | dati pubblici |
| Raggi, poli e rotazioni | `src/engine/planets.ts` | [NAIF, pck00011.tpc](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc) | dati pubblici |
| Satelliti artificiali | `src/data/satelliti.json` | [CelesTrak](https://celestrak.org/) | non riscaricare lo stesso gruppo più di una volta ogni due ore |
| Stelle fino alla magnitudine 6 | `src/data/stelle.json` | [d3-celestial](https://github.com/ofrohn/d3-celestial) | BSD a 3 clausole, testo qui sotto |
| Costellazioni | `src/data/costellazioni.json` | [d3-celestial](https://github.com/ofrohn/d3-celestial), nomi in italiano | BSD a 3 clausole, testo qui sotto |
| Rotte delle sonde | `src/data/sonde.json` | [NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) | dati pubblici, ridotti ai nodi necessari |
| Sciami: radiante, velocità, massimo, attività | `src/engine/showers.ts` | [International Meteor Organization, calendario 2027](https://www.imo.net/resources/calendar/) | valori pubblicati |
| Orbite dei progenitori degli sciami | `src/engine/showers.ts` | [NASA/JPL, Small-Body Database](https://ssd-api.jpl.nasa.gov/doc/sbdb.html) | dati pubblici |
| Caratteri Barlow | pacchetti `@fontsource` | Barlow | OFL 1.1 |

## Licenza di d3-celestial

```
Copyright (c) 2015, Olaf Frohn
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.```

## Superfici da vicino (scaricate durante l'uso, non incluse nel progetto)

- Luna: LRO WAC Global Mosaic, 303 punti per grado, NASA/GSFC/Arizona State University, da NASA Moon Trek.
- Marte: Viking MDIM 2.1 a colori, 232 m, NASA/JPL/USGS, da NASA Mars Trek.
- Terra: Blue Marble con rilievo e batimetria, 500 m. We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS).
- Mercurio (MESSENGER), Cerere e Vesta (Dawn), Europa (Voyager e Galileo), Encelado (Cassini), Plutone (New Horizons): mosaici NASA/USGS Astrogeology Science Center, dal servizio WMS di USGS.
- Nomi e posizioni dei luoghi: Gazetteer of Planetary Nomenclature, IAU e USGS Astrogeology Science Center, letto il 24 dicembre 2026.
- La mappa di base di Plutone (Stellarium, CC BY 4.0) è stata spostata di 2,8 gradi in longitudine per farla coincidere con il mosaico di New Horizons.

## Altezze del suolo

- Luna: Lunar Orbiter Laser Altimeter (LOLA), NASA/GSFC, modello a 64 punti per grado, dati pubblici. I riquadri in `public/rilievo/luna` sono ricavati da quelli preparati da jaspertrp per il progetto mars-truesize (https://github.com/jaspertrp/mars-truesize), ricodificati a passi di 6 metri. Quel progetto non indica una licenza: i dati di partenza sono della NASA.
- Marte: Mars HRSC and MOLA Blended DEM Global Mosaic v2, 200 m, NASA, ESA, DLR, FU Berlin, USGS, dal servizio pubblico di Esri. Non incluso nel progetto.
- Lettore LERC 2.0.0 di Esri in `src/vendor/lerc.js`, licenza Apache 2.0.

## Catalogo delle galassie vicine

- Posizioni e distanze di 43 galassie luminose e 766 galassie nane, e le distanze di Andromeda, Triangolo, Centaurus A, Girandola e Sombrero: Local Volume Database, A. B. Pace, 2025, The Open Journal of Astrophysics 8, versione v1.1.3, licenza CC0 1.0. https://github.com/apace7/local_volume_database
- Ammassi della Vergine e della Fornace: centro, distanza e raggio da letteratura (Mei et al. 2007; Blakeslee et al. 2009), citati a memoria e da ricontrollare. I punti disegnati sono indicativi.
- Viaggi fra pianeti: algoritmo di Lambert da H. D. Curtis, Orbital Mechanics for Engineering Students. Costanti gravitazionali dei pianeti: valori correnti NASA/JPL.
- Percorso delle eclissi: posizioni di Sole e Luna e circostanze locali dalla libreria astronomy-engine (Don Cross, licenza MIT); geometria dell'ombra calcolata dall'app.

## Formato delle mappe

Dalla versione 1.9 le mappe in `public/textures/` sono convertite da JPEG e PNG a WebP (qualità 84), senza altre modifiche. I nomi `.jpg` citati in questo file indicano gli stessi contenuti, ora con estensione `.webp`.

## Galassie e buchi neri

- Bracci della Via Lattea, distanza e velocità del Sole: M. J. Reid e altri, "Trigonometric Parallaxes of High-mass Star-forming Regions: Our View of the Milky Way", The Astrophysical Journal 885, 131 (2019), tabella 2.
- Incurvatura del disco: legge di potenza da X. Chen e altri, Nature Astronomy 3, 320 (2019). Valori ripresi a memoria, da ricontrollare. Lo stesso vale per barra centrale e Nubi di Magellano.
- Fotografie di Sagittarius A* e M87*: EHT Collaboration, dal sito dell'ESO (eso2208-eht-mwa, eso1907a), licenza CC BY 4.0. Caricate durante l'uso, non incluse nel progetto e non modificate.
- La simulazione del buco nero è calcolata dall'app. Non è una fotografia.
- Fotografie delle nove galassie: archivio ESA/Hubble (esahubble.org), licenza CC BY 4.0. Caricate durante l'uso, non incluse nel progetto e non modificate. Crediti, come indicati nelle schede:
  - Andromeda (heic1502a): NASA, ESA, J. Dalcanton, B. F. Williams, L. C. Johnson (University of Washington), the PHAT team, R. Gendler
  - Triangolo (heic1901a): NASA, ESA, M. Durbin, J. Dalcanton, B. F. Williams (University of Washington)
  - Centaurus A (heic1110a): NASA, ESA, the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration; R. O'Connell (University of Virginia), WFC3 Scientific Oversight Committee
  - Girandola (heic0602a): ESA e NASA; K. D. Kuntz (GSFC), F. Bresolin (University of Hawaii), J. Trauger (JPL), J. Mould (NOAO), Y.-H. Chu (University of Illinois)
  - Vortice (heic0506a): NASA, ESA, S. Beckwith (STScI), The Hubble Heritage Team (STScI/AURA)
  - Sombrero (opo0328a): NASA/ESA, The Hubble Heritage Team (STScI/AURA)
  - M87 (heic0815f): NASA, ESA, the Hubble Heritage Team (STScI/AURA); P. Cote (Herzberg Institute of Astrophysics), E. Baltz (Stanford University)
  - NGC 1300 (opo0501a): NASA, ESA, The Hubble Heritage Team (STScI/AURA)
  - Antenne (heic0615a): NASA, ESA, the Hubble Heritage Team (STScI/AURA)-ESA/Hubble Collaboration; B. Whitmore (STScI)
- Modelli 3D delle galassie: ricostruzioni calcolate dall'app, non derivate dai pixel delle fotografie.
- Distanze di Centaurus A, Girandola, Vortice, Sombrero, M87, NGC 1300 e Antenne, e diametri di Sombrero e M87: schede ESA/Hubble delle stesse immagini, arrotondate. Distanze di Andromeda e Triangolo, altri diametri, inclinazioni e coordinate: valori correnti in letteratura ripresi a memoria, da ricontrollare.
