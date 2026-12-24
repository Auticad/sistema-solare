/** Luoghi delle superfici: nomi, posizioni e diametri dal Gazetteer of Planetary Nomenclature (IAU/USGS), letti il 24 dicembre 2026.
 *  Una riga per luogo: nome | latitudine | longitudine | diametro in km | tipo. Un asterisco segna i luoghi elencati nella scheda.
 *  Le longitudini sono quelle del catalogo; places() le porta tutte a "est positivo, da -180 a 180" nel sistema delle mappe dell'app. */
const RAW: Record<string, string> = {
  'm:301': `Oceanus Procellarum|20.7|-56.7|2592|OC
Mare Frigoris|57.6|0|1446|ME
*Mare Imbrium|34.7|-14.9|1146|ME
Mare Australe|-47.8|92|997|ME
Montes Cordillera|-19.4|-94.9|964|MO
*Mare Tranquillitatis|8.3|30.8|876|ME
Mare Fecunditatis|-7.8|53.7|840|ME
Mare Nubium|-20.6|-17.3|715|ME
*Mare Serenitatis|27.3|18.4|674|ME
Vallis Snellius|-30.9|57.8|640|VA
*Montes Apenninus|19.9|0|600|MO
*Mare Crisium|16.2|59.1|556|ME
Rupes Altai|-24.3|23.1|545|RU
Hertzsprung|1.4|-128.7|536|AA
Apollo|-35.7|-151.5|524|AA
Mare Insularum|7.8|-30.6|512|ME
Vallis Rheita|-42.5|51.6|509|VA
Vallis Planck|-57.3|126.2|503|VA
Montes Caucasus|37.5|9.9|444|MO
Lacus Somniorum|37.6|30.8|425|LC
Korolev|-4.2|-157.4|423|AA
Montes Jura|47.5|-36.1|421|MO
Mare Humorum|-24.5|-38.6|420|ME
Rimae Sirsalis|-15|-61.4|405|RI
Montes Haemus|17.1|12|385|MO
Lorentz|34.6|-97.2|378|AA
Mare Smythii|-1.7|87|374|ME
Mare Marginis|12.7|86.5|358|ME
Mare Cognitum|-10.5|-22.3|350|ME
Poincaré|-56.9|164|346|AA
Montes Alpes|48.4|-0.6|334|MO
Schrödinger|-74.7|132.9|316|AA
*Mare Orientale|-19.9|-94.7|294|ME
*Mare Moscoviense|27.3|148.1|276|ME
Sinus Iridum|45|-31.7|249|SI
Grimaldi|-5.4|-68.4|235|AA
*Clavius|-58.6|-14.7|231|AA
Vallis Schröteri|26.2|-51.6|185|VA
*Tsiolkovskiy|-20.4|129|184|AA
Petavius|-25.4|60.8|184|AA
Vallis Alpes|49.2|3.6|155|VA
Ptolemaeus|-9.2|-1.8|154|AA
Langrenus|-8.9|61|132|AA
Rima Hadley|25.7|3.1|116|RI
Rupes Recta|-21.7|-7.7|116|RU
Gassendi|-17.6|-40|111|AA
*Plato|51.6|-9.4|101|AA
Theophilus|-11.4|26.3|99|AA
*Copernicus|9.6|-20.1|96|AA
Posidonius|31.9|30|95|AA
Daedalus|-5.8|179.4|94|AA
Aristoteles|50.2|17.3|88|AA
*Tycho|-43.3|-11.2|85|AA
Archimedes|29.7|-4|81|AA
Jackson|22.1|-163.3|71|AA
Eratosthenes|14.5|-11.3|59|AA
*Aristarchus|23.7|-47.5|40|AA
Kepler|8.1|-38|29|AA
Giordano Bruno|36|102.9|22|AA
*Shackleton|-89.7|129.8|21|AA
*Apollo 11|0.67|23.47|0|SBARCO
*Apollo 12|-3.01|-23.42|0|SBARCO
*Apollo 14|-3.65|-17.47|0|SBARCO
*Apollo 15|26.13|3.63|0|SBARCO
*Apollo 16|-8.97|15.5|0|SBARCO
*Apollo 17|20.19|30.77|0|SBARCO`,
  mars: `Terra Cimmeria|-32.7|147.8|5856|TA
Noachis Terra|-50.4|-5.2|5519|TA
Arabia Terra|21.3|5.7|4852|TA
Terra Sabaea|2.7|51.3|4688|TA
Aonia Terra|-60.2|-97|3873|TA
*Valles Marineris|-14|-58.6|3761|VA
Terra Sirenum|-39.5|-154.1|3635|TA
*Utopia Planitia|46.7|117.5|3560|PL
Acidalia Planitia|49.8|-20.7|3505|PL
Promethei Terra|-64.4|97|3244|TA
Elysium Planitia|3|154.7|3001|PL
Amazonis Planitia|25.8|-162.9|2809|PL
Margaritifer Terra|-1.9|-24.9|2733|TA
Tyrrhena Terra|-11.9|88.8|2470|TA
*Hellas Planitia|-42.4|70.5|2299|PL
Arcadia Planitia|49|-171.9|2245|PL
Tharsis Montes|1.6|-112.6|2059|MO
Claritas Fossae|-27.9|-104.2|2031|FO
Vastitas Borealis|87.7|32.5|2003|VS
Tempe Terra|38.7|-70.6|1955|TA
Xanthe Terra|1.6|-48|1868|TA
Lunae Planum|10.8|-65.5|1818|PM
Ares Vallis|10.3|-25.6|1758|VA
*Kasei Valles|25.1|-62.9|1580|VA
*Planum Australe|-83.3|157.7|1430|PM
*Syrtis Major Planum|9.2|67.1|1215|PM
*Noctis Labyrinthus|-6.4|-101.2|1190|LB
Meridiani Planum|0|-3.1|1059|PM
Coprates Chasma|-13.4|-60.7|958|CM
Ma'adim Vallis|-22|177.5|913|VA
*Argyre Planitia|-49.8|-43.3|893|PL
Candor Chasma|-6.5|-70.8|811|CM
Cydonia Mensae|34.6|-12.3|765|MN
Nili Fossae|22|76.7|728|FO
Mawrth Vallis|22.4|-17|635|VA
*Olympus Mons|18.6|-133.8|610|MO
Melas Chasma|-10.5|-72.5|564|CM
Alba Mons|41.1|-110.7|548|MO
*Arsia Mons|-8.3|-120.1|470|MO
Huygens|-13.9|55.6|467|AA
Schiaparelli|-2.7|16.8|459|AA
*Ascraeus Mons|11.9|-104.1|456|MO
Cassini|23.4|32.1|408|AA
*Elysium Mons|25|147.2|401|MO
*Pavonis Mons|1.5|-113|367|MO
*Planum Boreum|87.3|55|355|PM
Ophir Chasma|-4|-72.4|315|CM
Medusae Fossae|-2.2|-164.2|279|FO
Lowell|-52|-81.5|202|AA
Hecates Tholus|32.1|150.2|182|TH
Gusev|-14.5|175.5|158|AA
*Gale|-5.4|137.8|154|AA
*Korolev|72.8|164.6|81|AA
*Jezero|18.4|77.7|48|AA
Endeavour|-2.3|-5.2|22|AA`,
  earth: `*Alpi|46.4|9.5|900|MO
*Himalaya|28.5|85|2400|MO
*Ande|-20|-68|5000|MO
*Sahara|23.5|12|4500|DESERTO
*Delta del Nilo|30.9|31.1|240|DELTA
*Mar Rosso|20.5|38.3|1900|ME
*Gran Canyon|36.2|-112.6|440|VA
*Mar Mediterraneo|35.5|18.5|3700|ME
*Italia|42.5|12.8|1100|REGIONE
Mare Adriatico|42.8|15.3|800|ME
Pianura Padana|45.1|10.5|400|REGIONE
Sicilia|37.6|14.1|280|ISOLA
Sardegna|40.1|9.1|260|ISOLA
Islanda|64.9|-18.6|500|ISOLA
Groenlandia|73|-41|2600|ISOLA
Antartide|-85|20|4500|REGIONE
*Struttura di Richat|21.13|-11.4|45|ROCCIA
*Lago Ciad|13.1|14.4|200|LC
Lago Vittoria|-1|33|330|LC
*Delta dell'Okavango|-19.4|22.9|170|DELTA
Kilimangiaro|-3.07|37.35|60|MO
*Madagascar|-19.4|46.7|1500|ISOLA
Mar Caspio|41.8|50.6|1100|LC
Mar Nero|43.3|34.4|1100|ME
Altopiano del Tibet|33.5|88|2300|REGIONE
Lago Bajkal|53.5|108|640|LC
Deserto del Gobi|43|105|1400|DESERTO
*Delta del Gange|22.4|89.7|320|DELTA
Borneo|0.9|114.3|1200|ISOLA
*Giappone|36.8|138|2000|ISOLA
Monte Fuji|35.36|138.73|40|MO
*Grande barriera corallina|-18.3|147|2000|ROCCIA
Lago Eyre|-28.6|137.3|140|LC
Nuova Zelanda|-41.5|172.8|1500|ISOLA
*Hawaii|20.4|-157|600|ISOLA
Golfo del Messico|25.2|-90|1500|ME
*Bahama|24.3|-76.5|900|ISOLA
Grandi Laghi|45|-84.5|1100|LC
Gran Lago Salato|41.1|-112.5|110|LC
*Rio delle Amazzoni|-3|-60|3000|FIUME
Salar de Uyuni|-20.2|-67.5|130|DESERTO
*Patagonia|-46|-70.5|1700|REGIONE`,
  mercury: `Borealis Planitia|67.3|-32.6|3450|PL
Stilbon Planitia|57.5|-150.4|1550|PL
*Caloris Planitia|31.6|-162|1500|PL
Mearcair Planitia|31.4|-132.1|1175|PL
Sobkou Planitia|39|128|1128|PL
Apārangi Planitia|6.7|-70.6|1077|PL
Caloris Montes|31.5|174.1|1023|MO
Utaridi Planitia|-65.5|-89.8|930|PL
Altair Rupes|-70.5|-173.5|896|RU
*Enterprise Rupes|-36.5|-76.5|822|RU
Budh Planitia|19.5|150.5|816|PL
Papsukkal Planitia|-16.3|-88.4|810|PL
Tir Planitia|-1|176.7|754|PL
Catuilla Planum|-8.8|-114.2|735|PM
*Rembrandt|-32.9|-87.9|716|AA
*Beagle Rupes|-3.2|-100.8|630|RU
*Beethoven|-20.9|124.2|630|AA
Turms Planitia|-31.1|-9.2|622|PL
Lugus Planitia|-6.2|98.7|574|PL
Suisei Planitia|60.9|147.8|569|PL
Sihtu Planitia|-2.8|55.6|565|PL
*Discovery Rupes|-54.7|37.2|412|RU
Tolstoj|-16.2|164.6|355|AA
Homer|-1.3|36.6|319|AA
*Pantheon Fossae|30.2|-162.8|311|FO
*Rachmaninoff|27.7|-57.4|305|AA
Carnegie Rupes|58.5|53.3|267|RU
*Raditladi|27.1|-119.1|258|AA
Mozart|7.8|-169.4|241|AA
Bach|-69.9|103|214|AA
Praxiteles|27.1|60.3|198|AA
*Hokusai|57.8|-16.6|114|AA
Prokofiev|85.8|-62.9|112|AA
Brahms|58.3|177.4|100|AA
*Debussy|-34|-12.5|81|AA
*Kuiper|-11.3|31.3|62|AA
*Degas|37.1|127.3|54|AA
Apollodorus|30.5|-163.3|42|AA`,
  'a:1': `Vendimia Planitia|23|135|750|PL
*Samhain Catenae|-2.8|-107.1|715|CA
Hanami Planum|15|-130|555|PM
Homowo Regio|19.5|-110.2|360|RE
*Kerwan|-10.8|124|280|AA
*Yalode|-42.6|-67.5|260|AA
*Urvara|-45.7|-110.8|170|AA
Nabanna Fossa|1.7|-76|168|FO
Duginavi|39.2|4.3|155|AA
Vinotonus|43|95.1|140|AA
Coniraya|39.9|65.7|135|AA
Zadeni|-70.4|38.3|129|AA
*Dantu|24.3|138.2|126|AA
Ezinu|43.2|-164.3|116|AA
*Occator|19.8|-120.7|92|AA
Ernutet|52.9|45.5|53|AA
*Haulani|5.8|10.8|34|AA
*Ahuna Mons|-10.5|-43.8|20|MO
Juling|-35.9|168.5|20|AA
Vinalia Faculae|20.2|-118|19|FA
Cerealia Facula|19.7|-120.4|14|FA
Oxo|42.2|-0.4|10|AA`,
  'a:4': `*Divalia Fossae|-9.1|-163.8|549|FO
*Rheasilvia|-72|86.3|450|AA
*Veneneia|-47.9|-54.3|400|AA
*Saturnalia Fossae|28.1|37|345|FO
Vestalia Terra|-3.7|33.5|336|TA
Feralia Planitia|3|101.7|270|PL
Matronalia Rupes|-49.4|-127.2|210|RU
Postumia|33.8|33.8|196|AA
Albalonga Catena|-7.2|72.6|162|CA
Varronilla|29.6|179.6|158|AA
Agonium Rupes|-53.5|-43.9|111|RU
Caesonia|31.2|-110.1|104|AA
Parentatio Rupes|-73.8|107.6|99|RU
*Marcia|9|-20.5|68|AA
*Calpurnia|16.7|-10.9|50|AA
*Aricia Tholus|13.4|-48.5|39|TH
Oppia|-7.9|99.1|37|AA
Numisia|-7.5|37.3|30|AA
*Minucia|20.2|-2.8|23|AA
*Cornelia|-9.4|15.6|15|AA
Canuleia|-33.6|84.5|11|AA`,
  'm:502': `*Cadmus Linea|38.7|-168.3|3548|LI
Kennet Linea|-41|-48|3200|LI
Hyperenor Linea|-12.1|-35.6|2996|LI
Balgatan Regio|-50|30|2500|RE
Falga Regio|30|-150|2500|RE
Belus Linea|9.3|-128.6|2437|LI
Annwn Regio|20|-40|2300|RE
Chthonius Linea|-1.4|-55.8|2180|LI
*Minos Linea|47.2|-164.8|2170|LI
Udaeus Linea|48.6|-120.6|2050|LI
Phineus Linea|-29.8|-40.1|2004|LI
Powys Regio|0|145|2000|RE
Asterius Linea|14.9|-89.2|1943|LI
Rhadamanthys Linea|19.3|-159.5|1747|LI
*Agenor Linea|-43.8|-146.5|1496|LI
*Astypalaea Linea|-75.8|-147.9|817|LI
*Thrace Macula|-45.9|172.1|180|MA
*Tyre|33.6|146.6|149|LG
*Conamara Chaos|9.7|-87.3|144|CH
Murias Chaos|22.4|83.8|116|CH
*Callanish|-16.7|-25.5|107|LG
*Thera Macula|-46.7|-178.8|95|MA
Taliesin|-22.8|138|50|AA
*Pwyll|-25.2|-88.6|45|AA
Manannán|3.1|-120.3|30|AA
Cilix|2.6|-178.1|15|AA`,
  'm:602': `*Samarkand Sulci|30|-32.5|360|SU
*Diyar Planitia|-13.4|-108|325|PL
*Harran Sulci|26.4|-114.1|291|SU
Khorasan Fossa|-19|-123.1|290|FO
*Cashmere Sulci|-52.1|-63.9|260|SU
Daryabar Fossa|9.7|5.4|200|FO
Samaria Rupes|26.9|-134.9|193|RU
Al-Yaman Sulci|9.7|-168.2|178|SU
*Baghdad Sulcus|-86.9|-129.5|176|SU
Makran Sulci|-54.4|135.8|171|SU
Isbanir Fossa|11.3|-1.7|170|FO
Anbar Fossae|-8.8|-36.7|165|FO
*Cairo Sulcus|-81.6|154.5|165|SU
*Sarandib Planitia|10.2|-48.2|165|PL
Hamah Sulci|27.3|-54|164|SU
*Labtayt Sulci|-27.7|-73.9|162|SU
Láhej Sulci|-10.9|-58|150|SU
*Damascus Sulcus|-80.6|-74.1|125|SU
*Alexandria Sulcus|-75.6|137.6|111|SU
Camphor Sulcus|-70.8|149.4|77|SU
*Ali Baba|56.8|17.5|34|AA
Dunyazad|41.5|-158|31|AA
*Aladdin|62.7|22.1|31|AA
Shahryar|57.7|-133.3|24|AA
Shahrazad|46.5|-158.4|20|AA`,
  pluto: `Belton Regio|-9.2|91.4|3255|RE
*Tombaugh Regio|7.6|-176.8|2300|RE
Vega Terra|34|85.5|1614|TA
*Sputnik Planitia|19.5|178.7|1492|PL
Lowell Regio|86|-22|1215|RE
Viking Terra|12.3|151|1171|TA
Hayabusa Terra|46.1|-130.1|1115|TA
*Tartarus Dorsa|8.5|-126.9|850|DO
Voyager Terra|60.1|153.5|843|TA
Venera Terra|56.9|117.6|742|TA
Safronov Regio|-13.4|-150.5|740|RE
*Virgil Fossae|5.2|122.8|710|FO
Dumuzi Fossa|30.6|127.9|619|FO
Inanna Fossa|33|129.3|613|FO
Pioneer Terra|56.6|-167.6|598|TA
Djanggawul Fossae|41|84.3|585|FO
Lunokhod Planitia|30.8|109.6|557|PL
Piri Rupes|27.1|108.9|549|RU
Sleipnir Fossa|23.7|-125.5|508|FO
*Hillary Montes|3.3|169.6|388|MO
*Al-Idrisi Montes|34|156|383|MO
*Burney|45.7|133.8|296|AA
*Tenzing Montes|-15.6|177.4|283|MO
*Piccard Mons|-35.3|176.8|257|MO
*Wright Mons|-21.4|173.2|165|MO
*Elliot|12|138.9|96|AA`
};
const KINDS: Record<string, string> = { AA: 'cratere', MO: 'montagna', VA: 'valle', ME: 'mare', OC: 'oceano di lava', LC: 'lago', SI: 'baia di lava', RI: 'solco', RU: 'scarpata', PL: 'pianura', PM: 'altopiano', TA: 'grande regione', RE: 'regione', FO: 'fosse', CM: 'canyon', CA: 'catena di crateri', CH: 'terreno caotico', MA: 'macchia scura', LG: 'struttura ad anelli', LI: 'linea', SU: 'solchi', DO: 'dorsali', TH: 'rilievo', MN: 'mesa', LB: 'labirinto di valli', FA: 'macchie chiare', VS: 'grande pianura', SBARCO: 'luogo di sbarco', DESERTO: 'deserto', DELTA: 'delta fluviale', REGIONE: 'regione', ISOLA: 'isola', ROCCIA: 'formazione', FIUME: 'fiume' };
export interface Spot { name: string; lat: number; lon: number; /** km */ size: number; kind: string; top: boolean }
/** Corpi le cui longitudini nel catalogo crescono verso ovest. */
const WEST = new Set(['mercury', 'm:502', 'm:602']);
/** Vesta: catalogo e mosaici usano un meridiano spostato di 150 gradi rispetto alla mappa dell'app. */
export const VESTA_SHIFT = 150;
export const wrap180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
const cache = new Map<string, Spot[]>();
export function places(id: string): Spot[] {
  let l = cache.get(id); if (l) return l;
  l = (RAW[id] ?? '').split('\n').filter(Boolean).map((r) => { const top = r[0] === '*', [name, lat, lon, size, k] = r.slice(top ? 1 : 0).split('|'); return { name, lat: +lat, lon: wrap180(WEST.has(id) ? -lon : id === 'a:4' ? +lon - VESTA_SHIFT : +lon), size: +size, kind: /^Montes|Montes$|^(Alpi|Himalaya|Ande)$/.test(name) ? 'montagne' : / Sulcus$/.test(name) ? 'solco' : / Fossa$/.test(name) ? 'fossa' : / Valles$/.test(name) ? 'valli' : /^(Hawaii|Bahama|Giappone|Nuova Zelanda)$/.test(name) ? 'isole' : name === 'Grandi Laghi' ? 'laghi' : id === 'm:301' && k === 'ME' ? 'mare di lava' : id === 'm:301' && k === 'LC' ? 'piccolo mare di lava' : KINDS[k], top }; });
  cache.set(id, l); return l;
}
export const PLACED = Object.keys(RAW);
