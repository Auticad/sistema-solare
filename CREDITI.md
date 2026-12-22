# Dati e materiali di terzi

La licenza MIT copre il codice di questo progetto. Il resto ha licenze e fonti proprie.

| Materiale | File | Fonte | Condizioni |
| --- | --- | --- | --- |
| Mappe di Sole, pianeti, Luna, nubi e anelli | `public/textures/` | [Solar System Scope](https://www.solarsystemscope.com/textures/), da immagini NASA | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); le immagini JPEG sono state ricompresse |
| Elementi orbitali dei pianeti | `src/engine/planets.ts` | [NASA/JPL, Approximate Positions of the Planets](https://ssd.jpl.nasa.gov/planets/approx_pos.html) | dati pubblici |
| Orbite e raggi delle lune | `src/data/lune.json` | [NASA/JPL, Planetary Satellite Mean Elements](https://ssd.jpl.nasa.gov/sats/elem/) e [Horizons](https://ssd.jpl.nasa.gov/horizons/) | dati pubblici |
| Comete | `src/data/comete.json` | [NASA/JPL, Small-Body Database](https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html) | dati pubblici |
| Raggi, poli e rotazioni | `src/engine/planets.ts` | [NAIF, pck00011.tpc](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc) | dati pubblici |
| Satelliti artificiali | `src/data/satelliti.json` | [CelesTrak](https://celestrak.org/) | non riscaricare lo stesso gruppo più di una volta ogni due ore |
| Stelle fino alla magnitudine 6 | `src/data/stelle.json` | [d3-celestial](https://github.com/ofrohn/d3-celestial) | BSD a 3 clausole, testo qui sotto |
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
