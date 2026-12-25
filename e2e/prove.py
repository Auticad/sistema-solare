"""Prove nel browser vero. Prima: npm run build e npm run preview. Poi: python e2e/prove.py [indirizzo]
Richiede: pip install playwright, playwright install chromium"""
import asyncio, re, struct, sys
from pathlib import Path
from playwright.async_api import async_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:4176/'
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
S = 'window.spazio'
fails = 0
# punto dello schermo su una traiettoria, lontano da corpi, nomi e pannelli
ON_LINE = """([id,fs])=>{const s=window.spazio,L=[s.focusLine,s.planetLines,s.lunaLine,s.satLines,s.nearLines,s.probeLines,s.cometLines,...[...s.moonLines.values()].map(m=>m.regular)];for(const l of L){if(!l||!l.visible)continue;const q=(l.userData.spans||[]).find(q=>q.b.id===id);if(!q)continue;for(const f of fs){const i=q.from+2*Math.floor((q.to-q.from)/2*f),p=l.geometry.attributes.position.array,K=l.scale.x,o=l.position,r=[p[i*3]*K+o.x,-(p[i*3+2]*K+o.z),p[i*3+1]*K+o.y],v=s.project(r);if(v.z<=0||v.x<s.left+20||v.x>s.left+s.free.w-20||v.y<120||v.y>s.free.y*s.h+s.free.h/2-20)continue;if(s.pick(v.x,v.y,14)||s.nameBoxes.some(b=>v.x>b[0]-6&&v.x<b[0]+b[2]+4&&v.y>b[1]-9&&v.y<b[1]+27)||document.elementFromPoint(v.x,v.y)?.tagName!=='CANVAS')continue;const h=s.pickLine(v.x,v.y,6);if(!h||h.b.id!==id)continue;return [v.x,v.y]}}return null}"""
WHERE = [.3, .35, .25, .62, .66, .7, .2, .75, .15, .8, .4, .58]

def Date_UTC(y, m, d, h=0, mi=0):
    import datetime; return datetime.datetime(y, m, d, h, mi, tzinfo=datetime.timezone.utc).timestamp() / 86400 + 2440587.5
def check(name, ok, extra=''):
    global fails
    fails += not ok
    print(('ok   ' if ok else 'NO   ') + name, extra)

async def land(p):
    await p.wait_for_function(f'() => !{S}.fly', timeout=60000); await p.wait_for_timeout(400)

# le mappe delle superfici arrivano da NASA e USGS: qui le sostituisce un'immagine locale, cosi' le prove valgono anche senza rete
TILE = (Path(__file__).parent / 'riquadro.jpg').read_bytes(); tiles = []
async def fake(r): tiles.append(r.request.url); await r.fulfill(body=TILE, content_type='image/jpeg', headers={'Access-Control-Allow-Origin': '*'})

# altezze di Marte: un riquadro LERC tutto a 3000 metri
FLAT = b'CntZImage ' + struct.pack('<iiiid', 11, 8, 513, 513, .5) + struct.pack('<iiif', 0, 0, 0, 1.) + struct.pack('<iiif', 1, 1, 1 + 513 * 513 * 4, 30000.) + b'\0' + struct.pack('<f', 3000.) * (513 * 513)
async def fake_dem(r): await r.fulfill(body=FLAT, content_type='application/octet', headers={'Access-Control-Allow-Origin': '*'})

async def open_page(b, errors, **k):
    c = await b.new_context(locale='it-IT', timezone_id='Europe/Rome', **k); await c.route(re.compile(r'trek\.nasa\.gov|gibs\.earthdata|planetarymaps\.usgs'), fake); await c.route(re.compile(r'astro\.arcgis'), fake_dem); p = await c.new_page()
    p.on('pageerror', lambda e: errors.append(str(e)))
    await p.goto(URL); await p.wait_for_function(f'() => {S}'); return c, p

async def main():
    async with async_playwright() as w:
        b = await w.chromium.launch(args=ARGS); errors = []
        c, p = await open_page(b, errors, viewport={'width': 1440, 'height': 860})
        t0 = await p.evaluate(f'{S}.jd'); await p.wait_for_timeout(1500)
        check('il tempo scorre', await p.evaluate(f'{S}.jd') > t0)
        check('si vedono i nomi dei pianeti', all([await p.locator('.tag:visible', has_text=n).count() for n in ('Sole', 'Venere', 'Terra', 'Marte', 'Giove')]))
        check('comete entro Giove', 100 < await p.evaluate(f'{S}.cometsShown') < 300, str(await p.evaluate(f'{S}.cometsShown')))
        await p.get_by_role('button', name='Pausa').click(); t = await p.evaluate(f'{S}.jd'); await p.wait_for_timeout(500)
        check('la pausa ferma il tempo', await p.evaluate(f'{S}.jd') == t)

        sec = lambda n: p.locator('.fold h3 button', has_text=n).click()
        check('menu: solo le voci principali', await p.locator('.fold').count() == 5 and await p.locator('.fold.on').count() == 0)
        await sec('Sole e pianeti'); await p.locator('.planet > button', has_text='Terra').click(); await land(p)
        check('scheda della Terra', '23,4°' in await p.locator('.card').inner_text())
        check('tempo rallentato da vicino', await p.evaluate(f'{S}.speed') == 3)
        await p.get_by_label('Cerca corpi, luoghi, eventi').fill('iss'); await p.locator('.scroll button', has_text='ISS').first.click(); await land(p)
        text = await p.locator('.card').inner_text(); check('scheda della ISS con quota', 'Quota' in text and '4' in text.split('Quota')[1][:6], text.split('Quota')[1][:12].strip())
        await p.get_by_role('button', name="Vedi l'orbita").click(); await land(p)
        await p.get_by_label('Cerca corpi, luoghi, eventi').fill('encelado'); await p.locator('.scroll button', has_text='Encelado').first.click(); await land(p)
        check('luna di Saturno', 'Luna di Saturno' in await p.locator('.card').inner_text())
        await p.get_by_role('button', name='Vai a Saturno').click(); await land(p); check('ritorno al pianeta', await p.evaluate(f'{S}.focus') == 'saturn')
        await p.get_by_label('Cerca corpi, luoghi, eventi').fill('encke'); await p.locator('.scroll button', has_text='Encke').first.click(); await land(p)
        check('scheda della cometa', 'perielio' in (await p.locator('.card').inner_text()).lower())

        await p.get_by_role('button', name='Vista generale').click(); await land(p)
        # un pianeta qualsiasi nella zona libera dai pannelli
        q = await p.evaluate(f"(() => {{ const m = {S}.marks.find(m => m.b.planet && m.x > 300 && m.x < 1100 && m.y > 80 && m.y < 740); return [m.x, m.y, m.b.id]; }})()"); await p.mouse.click(*q[:2]); await land(p)
        check('clic su un pianeta nella scena', await p.evaluate(f'{S}.focus') == q[2], q[2])
        y = await p.evaluate(f'{S}.yaw'); await p.mouse.move(700, 300); await p.mouse.down(); await p.mouse.move(820, 330, steps=6); await p.mouse.up(); check('trascinare gira la vista', abs(await p.evaluate(f'{S}.yaw') - y) > 0.3)
        d = await p.evaluate(f'{S}.dist'); await p.mouse.wheel(0, 400); await p.wait_for_timeout(300); check('la rotella allontana', await p.evaluate(f'{S}.dist') > d)
        await p.get_by_role('button', name='Mostra').click(); d = await p.evaluate(f'{S}.dist'); await p.get_by_role('button', name='× 10').click(); await p.wait_for_timeout(300)
        check('ingrandimento uguale per tutti', await p.evaluate(f'{S}.prefs.scale') == 10 and abs(await p.evaluate(f'{S}.dist') / d - 10) < 0.01); await p.get_by_role('button', name='Reali').click()
        for n in ('Orbite e traiettorie', 'Assi di rotazione', 'Nomi', 'Lune irregolari', 'Satelliti artificiali', 'Sonde spaziali'):
            await p.get_by_label(n).click(); await p.wait_for_timeout(150)
        check('senza nomi resta solo quello scelto', await p.locator('.tag:visible').count() <= 1)
        await p.reload(); await p.wait_for_function(f'() => {S}'); check('le scelte restano dopo il ricaricamento', not await p.evaluate(f'{S}.prefs.names'))
        await p.evaluate('localStorage.clear()'); await p.reload(); await p.wait_for_function(f'() => {S}')

        await p.keyboard.press('6'); await land(p); check('tasto 6: Saturno', await p.evaluate(f'{S}.focus') == 'saturn')
        await p.keyboard.press('r'); await p.wait_for_timeout(200); t = await p.evaluate(f'{S}.jd'); await p.wait_for_timeout(600); check('tasto R: il tempo torna indietro', await p.evaluate(f'{S}.jd') < t)
        await p.locator('.date').click(); await p.get_by_label('Data e ora').fill('1986-02-09T12:00'); await p.get_by_role('button', name='Vai', exact=True).click(); await p.wait_for_timeout(300)
        check('salto a una data', '1986' in await p.locator('.date').inner_text())
        await p.evaluate(f"{S}.go('s:25544')"); await p.wait_for_timeout(500); check('la ISS nel 1986 non viene inventata', 'valgono solo' in await p.locator('.toast').inner_text())
        await p.get_by_role('button', name='Adesso').click(); await p.wait_for_timeout(200)
        # novità della 1.1
        eye = f"(() => {{ const s = {S}; return [s.focus, s.jd]; }})()"
        await p.get_by_role('button', name='Eventi').click(); await sec('Eclissi di Sole'); await p.locator('.evs button', has_text='Totale, 2 agosto 2027').click(); await land(p)
        f, t = await p.evaluate(eye); check('eclissi del 2 agosto 2027', f == 'earth' and 2461619.8 < t < 2461620)
        await sec('Asteroidi in avvicinamento'); await p.locator('.evs button', has_text='Apophis').click(); await land(p); f, t = await p.evaluate(eye); check('passaggio di Apophis', f == 'a:99942' and 2462239 < t < 2462241 and 'Apophis' in await p.locator('.card').inner_text())
        await sec('Sciami di meteore'); await p.locator('.evs button', has_text='Perseidi,').click(); await land(p); check('Perseidi: pannello e particelle', await p.locator('.pers').is_visible() and await p.evaluate(f'{S}.streamDots.visible'))
        await p.locator('.pers').get_by_role('button', name='Da vicino').click(); await land(p); check('Perseidi: scie presso la Terra', await p.evaluate(f'{S}.streaks.visible'))
        await p.locator('.pers').get_by_role('button', name='Dal cielo di casa').click(); await p.wait_for_timeout(400); check('cielo: notte delle Perseidi', '2027' in await p.locator('.date').inner_text() and await p.get_by_label('Il cielo da casa').is_visible())
        await p.get_by_label('Luogo', exact=True).select_option('Palermo'); check('cielo: cambio di città', 'Palermo' in await p.locator('.sky2 h2').inner_text())
        await p.get_by_role('button', name='Adesso, dal vivo').click(); await p.wait_for_timeout(400); check('cielo: elenco della notte', await p.locator('.skyside .evs li').count() >= 2); await p.keyboard.press('Escape')
        await p.get_by_role('button', name='Confronto').click(); await p.get_by_role('button', name='Rocciosi').click(); await p.wait_for_timeout(1500); check('confronto delle dimensioni', 'raggio 6378 km' in await p.locator('.fullfoot').inner_text())
        await p.get_by_role('button', name='Raggiungi nello spazio').click(); await land(p); check('dal confronto alla Terra', await p.evaluate(f'{S}.focus') == 'earth')
        await p.locator('.pers').get_by_label('Chiudi sciame').click()
        # novità della 1.2
        check('sette sciami in elenco', await p.locator('.evs').first.locator('li').count() == 7)
        for n in ('Quadrantidi', 'Geminidi'):
            await p.locator('.evs button', has_text=n + ',').click(); await land(p); check(f'sciame: {n}', await p.evaluate(f'{S}.streamDots.visible') and n in await p.locator('.pers h2').inner_text())
        await p.get_by_label('Scegli lo sciame').select_option('LEO'); await land(p); check('cambio di sciame dal pannello', 'Leonidi' in await p.locator('.pers h2').inner_text()); await p.get_by_label('Chiudi sciame').click()
        await sec('Incontri storici'); await p.locator('.evs button', has_text='Voyager 2 e Nettuno').click(); await land(p); f, t = await p.evaluate(eye); check('Voyager 2 a Nettuno', f == 'neptune' and 2447763 < t < 2447764.5 and await p.evaluate(f'{S}.nearLines.visible'))
        await p.get_by_role('button', name='Adesso').click(); await p.get_by_role('button', name='Corpi').click(); await p.get_by_label('Cerca corpi, luoghi, eventi').fill('voyager 1'); await p.locator('.scroll button', has_text='Voyager 1').first.click(); await land(p)
        text = await p.locator('.card').inner_text(); check('scheda di Voyager 1: oltre un giorno luce', '24,1 ore' in text or '24,0 ore' in text or '23,9 ore' in text, text.split('impiega')[1][:10].strip()); await p.get_by_role('button', name='Vedi la rotta').click(); await land(p); check('rotta di Voyager 1', await p.evaluate(f'{S}.probeLines.visible'))
        await p.get_by_label('Cerca corpi, luoghi, eventi').fill(''); await p.evaluate(f"{S}.setJd(2440000)"); await p.evaluate(f"{S}.go('v:-31')"); await p.wait_for_timeout(300); check('Voyager 1 prima del lancio non esiste', 'è partita il' in await p.locator('.toast').inner_text()); await p.get_by_role('button', name='Adesso').click(); await p.get_by_role('button', name='Vista generale').click(); await land(p)
        # dati sulle traiettorie
        gap = f"(() => {{ const s = {S}, h = s.hit, k = s.stateAt(h.b, h.host, h.t); return Math.hypot(...k.map((v, i) => v - h.rel[i])) / Math.hypot(...k); }})()"
        await p.evaluate(f"(() => {{ const s = {S}; s.now(); s.playing = false; s.overview(); }})()"); await land(p)
        for who, go in (('mars', 's.overview()'), ('c:2P/Encke', "s.go('c:2P/Encke', 9 * 149597870)"), ('m:502', "s.system('jupiter')"), ('v:-32', "s.route('v:-32')"), ('s:25544', "s.go('s:25544', 21000)")):
            await p.evaluate(f"(() => {{ const s = {S}; {go}; }})()"); await land(p); await p.mouse.move(720, 90); await p.wait_for_timeout(900); q = await p.evaluate(ON_LINE, [who, WHERE]); await p.mouse.move(*q); await p.wait_for_timeout(450)
            tip = (await p.locator('.tip').inner_text()).split('\n'); d = await p.evaluate(gap); check(f'traiettoria: dati di {tip[0]}', 'Velocità' in tip and ('Era qui' in tip or 'Sarà qui' in tip) and d < 0.003, f'scarto {d * 100:.2f}%')
        await p.evaluate(f"{S}.overview()"); await land(p); q = await p.evaluate(ON_LINE, ['mars', WHERE]); await p.mouse.click(*q); tip = p.locator('.tip.pinned'); await tip.wait_for(); await p.mouse.move(q[0] - 60, q[1] + 90); await p.wait_for_timeout(400); check('clic: il riquadro resta fermo', 'Marte' in await tip.inner_text())
        await tip.get_by_role('button', name='Vai a questa data').click(); await p.wait_for_timeout(400); away = await p.evaluate(f"(() => {{ const s = {S}, h = s.hit, m = s.position('mars'); return Math.hypot(...m.map((v, i) => v - h.rel[i])) / Math.hypot(...m); }})()"); check('Vai a questa data: Marte e\' in quel punto', away < 0.003 and 'È qui' in await tip.inner_text(), f'scarto {away * 100:.2f}%')
        await p.keyboard.press('Escape'); check('Esc chiude il riquadro', await p.locator('.tip.pinned').count() == 0)
        await p.get_by_role('button', name='Mostra', exact=True).click(); box = p.get_by_label('Dati al passaggio del mouse'); await box.uncheck(); await p.get_by_role('button', name='Mostra', exact=True).click(); await p.evaluate(f'{S}.overview()'); await land(p); q = await p.evaluate(ON_LINE, ['mars', WHERE]); await p.mouse.move(q[0] - 40, q[1] + 60); await p.mouse.move(*q); await p.wait_for_timeout(700); check('passaggio del mouse spento: nessun riquadro', await p.locator('.tip').count() == 0)
        await p.mouse.click(*q); await p.wait_for_timeout(500); check('passaggio del mouse spento: il clic apre ancora il riquadro', await p.locator('.tip.pinned').count() == 1); await p.keyboard.press('Escape'); await p.get_by_role('button', name='Mostra', exact=True).click(); await box.check(); await p.get_by_role('button', name='Mostra', exact=True).click(); await p.evaluate(f'{S}.overview()'); await land(p)
        await p.evaluate(f"{S}.now()"); await p.wait_for_timeout(200); q = await p.evaluate(ON_LINE, ['mars', WHERE]); await p.mouse.click(*q); await p.get_by_role('button', name='Raggiungi', exact=True).click(); await land(p); check('Raggiungi porta al corpo', await p.evaluate(f'{S}.focus') == 'mars' and await p.locator('.tip.pinned').count() == 0)
        # menu a voci e ricerca unica
        await sec('Sonde spaziali'); await sec('Comete in viaggio'); check('menu: una sola voce aperta', await p.locator('.fold.on').count() == 1 and await p.locator('.fold.on h3', has_text='Comete').count() == 1)
        check('menu: i titoli restano visibili', await p.evaluate("(() => { const n = document.querySelector('.bodies').getBoundingClientRect(); return [...document.querySelectorAll('.fold h3')].every(h => { const r = h.getBoundingClientRect(); return r.top >= n.top && r.bottom <= n.bottom + 1; }); })()"))
        await p.get_by_role('button', name='Chiudi menu').click(); await p.keyboard.press('/'); find = p.get_by_label('Cerca corpi, luoghi, eventi'); check('tasto /: ricerca pronta', await find.evaluate('e => e === document.activeElement'))
        for text, want in (('geminidi', 'Geminidi,'), ('eclissi 2027', 'agosto 2027'), ('nettuno voyager', 'Voyager 2 e Nettuno'), ('iss', 'ISS'), ('titano', 'Titano'), ('perche', '')):
            await find.fill(text); await p.wait_for_timeout(120); l = await p.locator('.found li b').all_inner_texts(); check(f'ricerca: {text}', (text != 'iss' or not any('27' in x for x in l)) and any(want in x for x in l) if want else not l and await p.locator('.none').is_visible(), '; '.join(l[:3]))
        await find.fill('saturno'); await find.press('Enter'); await land(p); check('Invio apre il primo risultato', await p.evaluate(f'{S}.focus') == 'saturn'); await find.fill('')
        await p.get_by_role('button', name='Aiuto').click(); check('aiuto', await p.get_by_role('dialog').is_visible()); await p.keyboard.press('Escape')

        await p.evaluate('navigator.serviceWorker.ready'); await p.wait_for_timeout(2500); files = await p.evaluate("fetch('precache.json').then(r => r.json())"); await c.set_offline(True); await p.reload(); await p.wait_for_function(f'() => {S}', timeout=30000)
        tex = await p.evaluate("l => Promise.all(l.filter(f => f.startsWith('textures/')).map(f => fetch(f).then(r => r.ok, () => false))).then(r => r.filter(Boolean).length)", files)
        check('offline: app e texture disponibili', tex == 45, str(tex)); await c.close()

        # superfici da vicino
        c, p = await open_page(b, errors, viewport={'width': 1000, 'height': 600}); G = f"(() => {{ const s = {S}, f = s.surfaces.get(s.focus); return {{ g: s.ground, d: s.dist, near: s.close, full: s.full, shown: f ? [...f.patches.values()].filter(q => q.mesh.visible).length : 0 }}; }})()"
        await p.evaluate(f"{S}.go('m:301')"); await land(p); check('superficie: da lontano non scarica nulla', not tiles, str(len(tiles)))
        await p.get_by_role('button', name='Cerca', exact=True).click() if not await p.locator('.bodies').count() else None; find = p.get_by_label('Cerca corpi, luoghi, eventi'); await find.fill('tycho'); await p.locator('.found button', has_text='Tycho').first.click(); await land(p); await p.wait_for_function(f"() => {S}.surfaces.get('m:301')?.finest >= 6", timeout=60000); g = await p.evaluate(G)
        check('superficie: la ricerca scende su Tycho', abs(g['g']['lat'] + 43.3) < .01 and abs(g['g']['lon'] + 11.2) < .01 and g['shown'] > 5 and g['d'] - 1737.4 < 400, str(g))
        await p.evaluate(f'{S}.setSpeed(3)'); await p.wait_for_timeout(2500); q = await p.evaluate(f"(() => {{ const s = {S}, b = s.bodies.get('m:301'), n = s.toward(b, -43.3, -11.2), r = s.posOf(b).map((v, i) => v + n[i] * (b.radius + s.soil(n)) - s.cam[i]), v = s.project(r); return [v.x - s.cx * s.w, v.y - s.cy * s.h]; }})()")
        check('superficie: la vista segue il suolo mentre il tempo scorre', max(map(abs, q)) < 6, str([round(v, 1) for v in q]))
        await p.evaluate(f'{S}.playing = false'); await p.mouse.click(520, 330); await p.wait_for_timeout(400); check('superficie: un clic sul suolo non riporta in alto', (await p.evaluate(G))['near'])
        for _ in range(40): await p.mouse.wheel(0, -120)
        await p.wait_for_timeout(500); g = await p.evaluate(G); check('superficie: la quota minima e\' rispettata', 20 < g['d'] - 1737.4 < 40, str(round(g['d'] - 1737.4)))
        before = g['g']; await p.mouse.move(520, 300); await p.mouse.down(); await p.mouse.move(520, 380, steps=5); await p.mouse.up(); await p.wait_for_timeout(300); g = await p.evaluate(G); check('superficie: trascinare in basso porta a nord, di poco', .02 < g['g']['lat'] - before['lat'] < 2 and abs(g['g']['lon'] - before['lon']) < .5, str([before, g['g']]))
        # rilievo di Luna e Marte
        SKY = f"(() => {{ const s = {S}, q = s.relief, n = s.camDir, at = s.posOf(s.bodies.get(s.focus)), o = s.cam.map((v, i) => v - at[i]), D = Math.hypot(...o), R = s.bodies.get(s.focus).radius; const sun = Math.hypot(...at); return {{ amp: q?.r.amp, soil: s.surface?.soil, tilt: s.tilt, head: s.heading, boost: s.boost, el: Math.asin(-n.reduce((a, v, i) => a + v * at[i], 0) / sun) * 180 / Math.PI, clear: D - R - s.soil(o.map((v) => v / D)) * s.boost }}; }})()"
        await p.evaluate(f"{S}.go('m:301')"); await land(p); await p.locator('.ground select').select_option(label='Copernicus, cratere'); await land(p); await p.wait_for_function(f'() => {S}.relief?.r.amp >= 1', timeout=120000); r = await p.evaluate(SKY)
        check('rilievo: altezze della Luna caricate, vista inclinata', r['tilt'] > 50 and r['soil'].startswith('-3'), str(r))
        await p.get_by_role('button', name='Luce radente').click(); await p.wait_for_timeout(600); r = await p.evaluate(SKY); check('rilievo: luce radente, Sole a 9 gradi', abs(r['el'] - 9) < .3, str(round(r['el'], 2)))
        await p.get_by_label('Inclinazione della vista').fill('82'); await p.evaluate(f"(() => {{ const s = {S}; s.zoom(.01); }})()"); low = 1e9
        for _ in range(8): await p.evaluate(f"{S}.nudge(.6, .5)"); await p.wait_for_timeout(250); low = min(low, (await p.evaluate(SKY))['clear'])
        check('rilievo: la camera non entra mai nel terreno', low > 1.5, str(round(low, 2)))
        await p.get_by_role('button', name='× 4').click(); await p.wait_for_timeout(500); r = await p.evaluate(SKY); check('rilievo: ingrandito 4 volte, ancora sopra il terreno', r['boost'] == 4 and r['clear'] > 1.5, str(round(r['clear'], 2))); await p.evaluate(f"{S}.setBoost(1); {S}.setTilt(60); {S}.zoom(4)")
        t0 = (await p.evaluate(SKY)); await p.mouse.move(500, 250); await p.mouse.down(button='right'); await p.mouse.move(560, 330, steps=4); await p.mouse.up(button='right'); await p.wait_for_timeout(300); r = await p.evaluate(SKY); check('rilievo: tasto destro inclina e gira', r['tilt'] < t0['tilt'] - 10 and abs(r['head']) > 10, str([r['tilt'], r['head']]))
        await p.get_by_role('button', name='Nord in alto').click(); await p.wait_for_timeout(300); check('rilievo: nord in alto', abs((await p.evaluate(SKY))['head']) < .1)
        await p.evaluate(f"{S}.go('mars')"); await land(p); await p.locator('.ground select').select_option(label='Gale, cratere'); await land(p); await p.wait_for_function(f"() => {S}.relief?.id === 'mars' && {S}.relief.r.amp >= 1", timeout=120000); check('rilievo: altezze di Marte lette dal servizio', (await p.evaluate(SKY))['soil'] == '+3000 m', str((await p.evaluate(SKY))['soil']))

        for id in ('mars', 'earth', 'mercury', 'pluto', 'a:1', 'a:4', 'm:502', 'm:602'):
            await p.evaluate(f"{S}.go('{id}')"); await land(p); await p.locator('.ground select').select_option(index=1); await land(p); await p.wait_for_function(f"() => {S}.surfaces.get('{id}')?.finest > 0", timeout=60000); g = await p.evaluate(G); check(f'superficie: {id}', g['shown'] > 0 and g['near'], str(g['shown']))
        await p.get_by_label('Luce uniforme').set_checked(True); await p.wait_for_timeout(300); check('superficie: luce uniforme', (await p.evaluate(G))['full'])
        await p.evaluate(f"{S}.go('jupiter')"); await land(p); g = await p.evaluate(G); check('superficie: Giove non ha riquadri, la luce torna quella del Sole', not g['near'] and not g['full'] and await p.locator('.ground').count() == 0)
        await c.unroute(re.compile(r'trek\.nasa\.gov|gibs\.earthdata|planetarymaps\.usgs')); await c.route(re.compile(r'trek\.nasa\.gov'), lambda r: r.abort()); await p.evaluate(f"{S}.go('mars')"); await land(p); await p.locator('.ground select').select_option(index=2); await p.wait_for_selector('.toast:has-text("dettaglio")', timeout=60000); check('superficie: se le mappe non arrivano lo dice, e resta quella di base', True); await c.close()

        # puntamento del cielo: a mano, poi con i sensori simulati
        c, p = await open_page(b, errors, viewport={'width': 1000, 'height': 700}); await p.evaluate("window.spazio.setJd(Date.UTC(2026,11,25,20,30)/86400000+2440587.5); window.spazio.setSpeed(0)")
        await p.get_by_role('button', name='Cielo', exact=True).click(); await p.get_by_role('button', name='Punta il cielo').click(); await p.wait_for_function('window.punta'); await p.wait_for_timeout(500); s = await p.evaluate('window.punta')
        check('puntamento: si apre guardando a sud, con pianeti, sonde e galassie', s['sensori'] is False and abs(s['az'] - 180) < 1 and abs(s['alt'] - 25) < 1 and s['oggetti'] > 25 and 'Altezza +25°' in await p.locator('.aimread').inner_text(), str(s)[:160])
        bb = await p.locator('canvas.aim').bounding_box(); mx, my = bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2; await p.mouse.move(mx, my); await p.mouse.down(); await p.mouse.move(mx + 150, my + 60, steps=6); await p.mouse.up(); await p.wait_for_timeout(300); s2 = await p.evaluate('window.punta')
        check('puntamento: trascinando ci si guarda attorno', s2['az'] < 172 and s2['alt'] > 28, str((s2['az'], s2['alt'])))
        for k in range(14): await p.evaluate("window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', {alpha: 270, beta: 135, gamma: 0, absolute: true}))"); await p.wait_for_timeout(50)
        await p.wait_for_timeout(600); s3 = await p.evaluate('window.punta'); check('puntamento: con i sensori il telefono rivolto a est e inclinato di 45 gradi guarda lì', s3['sensori'] and abs(s3['az'] - 90) < 2 and abs(s3['alt'] - 45) < 2 and await p.locator('.aimbar').get_by_role('button', name='Sensori').get_attribute('aria-pressed') == 'true', str((s3['az'], s3['alt'], s3['sensori'])))
        await p.locator('.aimbar select').select_option('Luna'); await p.wait_for_timeout(300); s4 = await p.evaluate('window.punta'); check('puntamento: «Trova» indica verso dove girare', s4['indizio'].startswith('Luna:') and 'Luna' in await p.locator('.aimread').inner_text(), s4['indizio'])
        n0 = s4['oggetti']; await p.locator('.aimbar').get_by_label('Galassie').uncheck(); await p.locator('.aimbar').get_by_label('Sonde').uncheck(); await p.wait_for_timeout(400); n1 = (await p.evaluate('window.punta'))['oggetti']; check('puntamento: sonde e galassie si possono nascondere', n1 <= n0 - 15, f'{n0} -> {n1}')
        await p.get_by_role('button', name='Punta il cielo').click(); await p.wait_for_timeout(300); check('puntamento: si torna alla mappa del cielo', await p.locator('canvas.aim').count() == 0 and await p.evaluate('window.punta === undefined') and await p.locator('.sky2 .stagebox canvas').is_visible()); await c.close()
        # viaggi fra pianeti e percorso delle eclissi
        c, p = await open_page(b, errors, viewport={'width': 1100, 'height': 700}); await p.evaluate("window.spazio.setJd(Date.UTC(2026,11,25,12)/86400000+2440587.5); window.spazio.setSpeed(0)")
        await p.get_by_role('button', name='Eventi', exact=True).click(); await p.get_by_role('button', name='Viaggi fra pianeti').click(); await p.get_by_role('button', name='Quando partire per Marte').click(); await p.wait_for_function('window.viaggi'); await p.wait_for_timeout(600); v = await p.evaluate('window.viaggi'); tool = p.locator('.tool .skyside'); txt = await tool.inner_text()
        check('viaggi: finestre per Marte, la prossima a fine 2028, con velocità realistiche', len(v['finestre']) >= 3 and 'Partenza 23 novembre 2028' in txt and '(già passata)' in txt and 2.8 < v['finestre'][1]['v'] < 3.3 and "Spinta dall'orbita bassa" in txt and '780 giorni' in txt, txt[:160].replace('\n', ' '))
        z = v['zona']; bb = await p.locator('.tool canvas').bounding_box(); await p.mouse.click(bb['x'] + z['x'] + z['w'] * 0.52, bb['y'] + z['y'] + z['h'] * 0.3); await p.wait_for_timeout(400); v2 = await p.evaluate('window.viaggi')
        check('viaggi: un tocco sul diagramma sceglie un\'altra rotta', abs(v2['scelta']['partenza'] - v['scelta']['partenza']) > 20 and 'Rotta scelta sul diagramma' in await tool.inner_text(), str(v2['scelta']))
        d0 = await tool.locator('.range').inner_text(); await tool.locator('input[type=range]').fill('0.5'); await p.wait_for_timeout(200); check('viaggi: il cursore sposta la sonda lungo la rotta', await tool.locator('.range').inner_text() != d0)
        await tool.get_by_label('Pianeta di arrivo').select_option('jupiter'); await p.wait_for_timeout(1500); v3 = await p.evaluate('window.viaggi'); txt = await tool.inner_text(); check('viaggi: anche verso Giove, senza frenata in orbita bassa', len(v3['finestre']) >= 1 and 'Giove' in await p.locator('.tool h2').inner_text() and 'Frenata' not in txt and 8 < v3['finestre'][0]['v'] < 10.5, txt[:120].replace('\n', ' '))
        await p.locator('.tool').get_by_role('button', name='Chiudi', exact=True).click(); await p.wait_for_timeout(300)
        await p.get_by_role('button', name='Eclissi di Sole').click(); await p.get_by_role('button', name='Percorso sulla Terra').click(); await p.wait_for_function('window.eclisse && window.eclisse.mappa'); await p.wait_for_timeout(400); e = await p.evaluate('window.eclisse'); tool = p.locator('.tool .skyside')
        check('eclissi: la prossima è l\'anulare del 6 febbraio 2027, non visibile da Mantova', e['totale'] is False and 440 < e['secondi'] < 500 and e['punti'] > 100 and 'febbraio 2027' in await p.locator('.tool h2').inner_text() and 'non si vede' in await tool.inner_text(), str(e)[:160])
        await tool.get_by_label('Quale eclisse').select_option(label='2 agosto 2027, totale'); await p.wait_for_timeout(700); e = await p.evaluate('window.eclisse'); txt = await tool.inner_text()
        check('eclissi: 2 agosto 2027 totale, 6 minuti e 28 secondi, fascia di circa 260 km', e['totale'] and 370 < e['secondi'] < 400 and 240 < e['larghezza'] < 280 and '6 min 2' in txt and e['vista'][0] > -60 and e['vista'][1] < 110, str(e)[:200])
        check('eclissi: da Mantova è parziale, con orari e altezza del Sole', e['luogo']['tipo'] == 'partial' and 0.55 < e['luogo']['coperto'] < 0.7 and 'Parziale: Sole coperto al 62%' in txt and await tool.locator('.steps tr').count() == 3 and 'Sole a ' in txt, txt[txt.find('Da Mantova'):][:200].replace('\n', ' '))
        await tool.get_by_role('button', name='Mondo intero').click(); await p.wait_for_timeout(300); check('eclissi: si può vedere il mondo intero', (await p.evaluate('window.eclisse'))['vista'] == [-180, 180, -90, 90])
        await tool.get_by_role('button', name='Guarda dallo spazio').click(); await p.wait_for_timeout(500); check('eclissi: dallo spazio si vede l\'ombra sulla Terra', await p.locator('.tool').count() == 0 and abs(await p.evaluate('window.spazio.jd') - (Date_UTC(2027, 8, 2, 10, 6) - 0.045)) < 0.05); await c.close()
        # galassie e buchi neri
        from PIL import Image; import io
        async def lit(p, box): im = Image.open(io.BytesIO(await p.screenshot(type='png'))).convert('L').crop(box); h = im.histogram(); n = im.size[0] * im.size[1]; return sum(h[70:]) / n, sum(i * v for i, v in enumerate(h)) / n
        tagsG = "[...document.querySelectorAll('.tag.gal:not([hidden])')].map(e => [e.textContent, e.getBoundingClientRect().x, e.getBoundingClientRect().y])"
        c, p = await open_page(b, errors, viewport={'width': 1000, 'height': 600}); await p.get_by_role('button', name='Galassie', exact=True).click(); await p.wait_for_function('window.galassia'); await p.wait_for_timeout(2500); t = await p.evaluate(tagsG)
        check('galassie: si apre la Via Lattea, con il Sole e il centro', any(x[0] == 'Sole: sei qui' for x in t) and any(x[0].startswith('Centro') for x in t) and await p.evaluate(f'{S}.hold'), str([x[0] for x in t]))
        frac, _ = await lit(p, (0, 60, 640, 600)); check('galassie: la galassia e\' disegnata', frac > .02, str(round(frac, 3)))
        await p.get_by_role('button', name="Dall'alto").click(); await p.evaluate('window.galassia.fly.t = 99'); await p.wait_for_timeout(1500); t = {x[0]: x for x in await p.evaluate(tagsG)}; sun, cen = t['Sole: sei qui'], next(v for k, v in t.items() if k.startswith('Centro'))
        check('galassie: dall\'alto il Sole sta sotto il centro, a 26.600 anni luce', abs(sun[1] - cen[1]) < 12 and 60 < sun[2] - cen[2] < 220 and any(k.startswith('Braccio') for k in t), str([sun, cen]))
        await p.get_by_label('Nomi dei bracci').uncheck(); await p.wait_for_timeout(600); t = [x[0] for x in await p.evaluate(tagsG)]; check('galassie: senza nomi restano Sole e centro', len(t) == 2, str(t)); await p.get_by_label('Nomi dei bracci').check()
        await p.get_by_role('button', name='Buchi neri').click(); await p.wait_for_timeout(5000); g = await p.evaluate("(() => { const s = document.querySelector('.galaxies .stagebox').getBoundingClientRect(), q = document.querySelector('.gside').getBoundingClientRect(); return [(q.left + s.left) / 2, (s.top + s.bottom) / 2]; })()")
        _, mid = await lit(p, (int(g[0]) - 10, int(g[1]) - 10, int(g[0]) + 10, int(g[1]) + 10)); frac, _ = await lit(p, (0, 60, 640, 600)); check('buco nero: ombra scura al centro, disco luminoso attorno', mid < 30 and frac > .03 and await p.locator('.stagenote').count() == 1, str([round(mid), round(frac, 3)]))
        await p.get_by_role('button', name='M87*').click(); txt = await p.locator('.gside').inner_text(); check('buco nero: dati di M87* e crediti della foto', '6,5 miliardi di Soli' in txt and '128 au' in txt and 'EHT Collaboration' in txt, txt[:160].replace('\n', ' '))
        G = "window.galassia"; side = p.locator('.gside')
        await side.get_by_role('button', name='Galassie', exact=True).click(); await p.wait_for_timeout(2500); txt = await side.inner_text(); frac, _ = await lit(p, (0, 60, 640, 600))
        check('galassie vicine: si apre Andromeda, ricostruita e dichiarata come tale', await p.evaluate(f'{G}.mode') == 'galassia' and 'M31' in txt and '2,5 milioni di anni luce' in txt and frac > .02 and 'Ricostruzione' in await p.locator('.stagenote').inner_text() and await side.get_by_role('button', name='Andromeda').get_attribute('aria-pressed') == 'true', txt[:120].replace('\n', ' ') + str(round(frac, 3)))
        check('galassie vicine: nove galassie fra cui scegliere', await side.locator('.chips button').count() == 9)
        await side.get_by_role('button', name='Sombrero').click(); await p.wait_for_timeout(2500); txt = await side.inner_text(); t = [x[0] for x in await p.evaluate(tagsG)]
        check('galassie vicine: Sombrero con dati, crediti della foto e nome dell\'anello', '31,1 milioni di anni luce' in txt and 'Hubble Heritage' in txt and 'CC BY 4.0' in txt and '84°' in txt and t == ['Anello di polvere'], str(t) + txt[-200:].replace('\n', ' '))
        d0 = await p.evaluate(f'{G}.dist'); await side.get_by_role('button', name="Dall'alto").click(); await p.evaluate(f'{G}.fly.t = 99'); await p.wait_for_timeout(1200); frac, _ = await lit(p, (0, 60, 640, 600))
        check('galassie vicine: i punti di vista funzionano', frac > .02 and abs(await p.evaluate(f'{G}.pose.pitch') - 1.553) < .01 and abs(await p.evaluate(f'{G}.dist') - d0) < 1, str(round(frac, 3)))
        await side.get_by_role('button', name='M87', exact=True).click(); await p.wait_for_timeout(2200); await side.get_by_role('button', name='Guarda il suo buco nero').click(); await p.wait_for_timeout(1500)
        check('galassie vicine: da M87 si passa al suo buco nero', await p.evaluate(f'{G}.mode') == 'buco' and await side.get_by_role('button', name='M87*').get_attribute('aria-pressed') == 'true')
        await side.get_by_role('button', name='Mappa', exact=True).click(); await p.wait_for_timeout(3000); t = [x[0] for x in await p.evaluate(tagsG)]; note = await p.locator('.stagenote').inner_text(); frac, _ = await lit(p, (0, 60, 640, 600))
        check('mappa: Via Lattea al centro, galassie lontane e cerchi con le distanze', 'Via Lattea' in t and 'M87' in t and 'Antenne' in t and any('milioni di anni luce' in x for x in t) and 'ingrandite' in note and frac > .003 and await side.locator('.far').first.locator('li').count() == 9, str(t) + note)
        check('mappa: altre galassie e ammassi dal catalogo', 'Ammasso della Vergine' in t and len([x for x in t if x.startswith(('NGC ', 'IC ', 'M8', 'M9', 'M6'))]) >= 3 and 'Local Volume Database' in await side.inner_text(), str(t))
        await side.get_by_label('Ammassi').uncheck(); await side.get_by_label('Altre galassie').uncheck(); await p.wait_for_timeout(500); t2 = [x[0] for x in await p.evaluate(tagsG)]; check('mappa: si possono nascondere', 'Ammasso della Vergine' not in t2 and 'M81' not in t2 and 'M87' in t2, str(t2)); await side.get_by_label('Ammassi').check(); await side.get_by_label('Altre galassie').check()
        await side.locator('summary', has_text='galassie luminose').click(); await side.locator('.far button', has_text='M81').click(); await p.evaluate(f'{G}.fly.t = 99'); await p.wait_for_timeout(900); tg = await p.evaluate(f'{G}.pose.target'); t3 = [x[0] for x in await p.evaluate(tagsG)]; check('mappa: un clic su M81 centra la mappa lì', abs(tg[0]) + abs(tg[1]) + abs(tg[2]) > 2000 and 'M81' in t3, str(tg) + str(t3))
        await side.get_by_role('button', name='Gruppo Locale').click(); await p.evaluate(f'{G}.fly.t = 99'); await p.wait_for_timeout(1200); t = [x[0] for x in await p.evaluate(tagsG)]; check('mappa: nel Gruppo Locale compaiono Andromeda e Triangolo', 'Andromeda' in t and 'Triangolo' in t, str(t))
        await p.evaluate("[...document.querySelectorAll('.tag.gal.vai:not([hidden])')].find(e => e.textContent === 'Andromeda').click()"); await p.wait_for_timeout(2200); check('mappa: un clic sul nome porta alla galassia', await p.evaluate(f'[{G}.mode, {G}.galaxy]') == ['galassia', 'm31'])
        await side.get_by_role('button', name='Mappa', exact=True).click(); await p.wait_for_timeout(800); await side.locator('.far button', has_text='Vortice').click(); await p.wait_for_timeout(2200); t = [x[0] for x in await p.evaluate(tagsG)]; check('mappa: dall\'elenco si visita il Vortice con la compagna', await p.evaluate(f'{G}.galaxy') == 'm51' and t == ['NGC 5195'], str(t))
        await side.get_by_role('button', name='Via Lattea', exact=True).click(); await p.wait_for_timeout(1200); t = [x[0] for x in await p.evaluate(tagsG)]; check('galassie vicine: si torna alla Via Lattea', 'Sole: sei qui' in t, str(t))
        await p.get_by_role('button', name='Sistema solare').click(); await p.wait_for_timeout(400); check('galassie: si torna al sistema solare', await p.locator('.galaxies').count() == 0 and not await p.evaluate(f'{S}.hold'))
        await p.evaluate(f"(() => {{ const s = {S}; s.zoom(1e9); s.zoom(1.3); s.zoom(1.3); s.zoom(1.3); }})()"); await p.wait_for_timeout(300); check('al limite un solo gesto non basta per uscire', await p.locator('.galaxies').count() == 0 and 'Via Lattea' in (await p.locator('.toast').inner_text())); await p.wait_for_timeout(500); await p.evaluate(f"(() => {{ for (let i = 0; i < 4; i++) {S}.zoom(1.3); }})()"); await p.wait_for_function('document.querySelector(".galaxies") && window.galassia', timeout=20000); await p.wait_for_timeout(700)
        check('allontanandosi oltre il limite si esce verso la Via Lattea, partendo dal Sole', await p.evaluate('window.galassia.dist < 3000 && window.galassia.moving'), str(await p.evaluate('window.galassia.dist')))
        await p.evaluate("(() => { const v = window.galassia; v.zoom(1e-9); v.zoom(.7); })()"); await p.wait_for_timeout(800); await p.evaluate("(() => { for (let i = 0; i < 5; i++) window.galassia.zoom(.7); })()"); await p.wait_for_timeout(900); check('avvicinandosi al Sole fino in fondo si rientra nel sistema solare', await p.locator('.galaxies').count() == 0 and await p.evaluate(f"{S}.focus") == 'sun'); await c.close()

        for name, vw, vh in (('telefono', 390, 844), ('telefono in orizzontale', 844, 390)):
            c, p = await open_page(b, errors, viewport={'width': vw, 'height': vh}, has_touch=True, is_mobile=True, device_scale_factor=2)
            over = await p.evaluate('document.documentElement.scrollWidth - innerWidth'); check(f'{name}: nessuno scorrimento laterale', over <= 0)
            await p.evaluate(f'{S}.playing = false'); await p.wait_for_timeout(600)
            for who in ('mars', 'jupiter', 'venus', 'earth', 'mercury'):
                q = await p.evaluate(ON_LINE, [who, WHERE + [.05, .1, .45, .5, .55, .85, .9, .95]])
                if q: break
            await p.touchscreen.tap(*q); await p.wait_for_timeout(400); r = await p.evaluate("(() => { const r = document.querySelector('.tip')?.getBoundingClientRect(); return r ? [r.left, r.right, r.top, r.bottom, innerWidth, innerHeight] : null; })()"); check(f'{name}: un tocco apre i dati della traiettoria', bool(r) and r[0] >= 0 and r[1] <= r[4] and r[2] >= 0 and r[3] <= r[5], str(r and [round(v) for v in r])); await p.evaluate(f'{S}.unpin()'); q = await p.evaluate(f"(() => {{ const b = {S}.nameBoxes.find(b => !/^sun/.test(b[4]) && document.elementFromPoint(b[0] + b[2] / 2, b[1] + 9)?.tagName === 'CANVAS'); return [b[0] + b[2] / 2, b[1] + 9, b[4]]; }})()"); await p.touchscreen.tap(*q[:2]); await land(p); check(f'{name}: un tocco sul nome raggiunge il corpo', await p.evaluate(f'{S}.focus') == q[2]); await p.evaluate(f'{S}.overview()'); await land(p)
            await p.get_by_role('button', name='Corpi').tap(); await p.locator('.fold h3 button', has_text='Sole e pianeti').tap(); await p.locator('.planet > button', has_text='Marte').tap(); await land(p); await p.wait_for_timeout(1200)
            m = await p.evaluate(f"(() => {{ const m = {S}.marks.find(m => m.b.id === 'mars'), c = document.querySelector('.side > *').getBoundingClientRect(); return [m.x, m.y, m.px, c.left, c.top]; }})()")
            check(f'{name}: il pianeta non e\' coperto dalla scheda', m[1] + m[2] < m[4] + 8 or m[0] + m[2] < m[3] + 8, str([round(v) for v in m]))
            await p.get_by_role('button', name='Cerca', exact=True).tap(); await p.get_by_label('Cerca corpi, luoghi, eventi').fill('voyager 2 nettuno'); await p.locator('.found button').first.tap(); await land(p); check(f'{name}: ricerca e chiusura del menu', await p.evaluate(f'{S}.focus') == 'neptune' and await p.locator('.bodies').count() == 0)
            await p.evaluate(f"{S}.go('m:301')"); await land(p); await p.locator('.ground select').select_option(index=3); await land(p); await p.wait_for_timeout(1500); r = await p.evaluate(f"(() => {{ const s = {S}, c = document.querySelector('.side > *').getBoundingClientRect(); return [s.close, c.top, c.left, innerHeight, innerWidth, document.documentElement.scrollWidth - innerWidth]; }})()"); check(f'{name}: superficie, resta spazio per la mappa', r[0] and r[5] <= 0 and (r[1] > r[3] * .42 or r[2] > r[4] * .5), str(r)); await p.screenshot(path=f'/tmp/tel_{vw}.jpg', type='jpeg', quality=80)
            for n, box in (('Confronto', '.compare'), ('Cielo', '.sky2')):
                await p.get_by_role('button', name=n, exact=True).tap(); await p.wait_for_timeout(500); r = await p.evaluate(f"(() => {{ const r = document.querySelector('{box} .stagebox').getBoundingClientRect(); return [r.width, r.height, document.documentElement.scrollWidth - innerWidth]; }})()")
                check(f'{name}: {n} ha spazio', min(r[:2]) > 180 and r[2] <= 0, str([round(v) for v in r])); await p.get_by_role('button', name='Chiudi', exact=True).tap()
            await c.close()
        check('nessun errore nella pagina', not errors, '; '.join(errors[:3])); await b.close()
    print(f'\n{fails} prove non riuscite' if fails else '\nTutte le prove riuscite'); sys.exit(bool(fails))

asyncio.run(main())
