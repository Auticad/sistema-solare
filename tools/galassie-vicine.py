"""Estrae dal Local Volume Database (Pace 2025, CC0) le galassie da mostrare sulla mappa delle distanze.
Uso:  git clone --depth 1 https://github.com/apace7/local_volume_database.git  e poi  python tools/galassie-vicine.py <cartella del clone>
Scrive src/data/galassie.json. Le distanze vengono dal modulo di distanza del catalogo: d[pc] = 10^(mu/5 + 1)."""
import csv, glob, json, os, sys, datetime, yaml

src = sys.argv[1]; out = os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'galassie.json')
mly = lambda mu: round(10 ** (mu / 5 + 1) * 3.2615638 / 1e6, 4)
NAMES = {'circinus': 'Circinus', 'maffei_1': 'Maffei 1', 'maffei_2': 'Maffei 2', 'm_081': 'M81', 'm_082': 'M82, Sigaro', 'ngc_0253': 'NGC 253, Scultore', 'm_083': 'M83, Girandola del Sud', 'm_094': 'M94', 'ngc_4258': 'M106', 'ngc_4826': 'M64, Occhio Nero', 'ngc_5055': 'M63, Girasole', 'ngc_0628': 'M74', 'ngc_3627': 'M66', 'm_096': 'M96', 'ngc_3379': 'M105', 'ic_0342': 'IC 342', 'ngc_6946': "NGC 6946, Fuochi d'artificio", 'ngc_4565': 'NGC 4565, Ago', 'ngc_3115': 'NGC 3115, Fuso', 'ngc_4631': 'NGC 4631, Balena', 'lmc': 'Grande Nube di Magellano', 'smc': 'Piccola Nube di Magellano', 'ngc_0205': 'M110', 'm_032': 'M32'}
# galassie grandi: le schede "misc" del catalogo (le galassie attorno a cui orbitano le nane)
big = []
for f in sorted(glob.glob(os.path.join(src, 'data_input', '*.yaml'))):
    y = yaml.safe_load(open(f, encoding='utf-8'))
    if y.get('table') != 'misc' or 'distance' not in y or 'distance_modulus' not in y['distance'] or y['key'] == 'mw': continue
    d = y['distance']; big.append([y['key'], NAMES.get(y['key'], y['name_discovery']['name']), round(y['location']['ra'], 4), round(y['location']['dec'], 4), mly(d['distance_modulus']), (y.get('m_v') or {}).get('apparent_magnitude_v'), d.get('ref_distance', ''), d.get('distance_measurement_method', '')])
keys = {b[0] for b in big}
# galassie nane: tutte quelle confermate con una distanza misurata
small = []
for r in csv.DictReader(open(os.path.join(src, 'data', 'dwarf_all.csv'), encoding='utf-8')):
    if not r['distance_modulus'] or r['key'] in keys or r.get('confirmed_real') == '0': continue
    small.append([NAMES.get(r['key'], r['name']), r['host'], round(float(r['ra']), 3), round(float(r['dec']), 3), mly(float(r['distance_modulus'])), round(float(r['M_V']), 1) if r['M_V'] else None, r['ref_distance']])
ver = open(os.path.join(src, 'code', 'release_version.txt')).read().strip()
json.dump({'fonte': 'Local Volume Database, A. B. Pace 2025, The Open Journal of Astrophysics 8', 'indirizzo': 'https://github.com/apace7/local_volume_database', 'versione': ver, 'estratte': datetime.date.today().isoformat(), 'grandi': big, 'nane': small}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(big), 'grandi,', len(small), 'nane, versione', ver)
