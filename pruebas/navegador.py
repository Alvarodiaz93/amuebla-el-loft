"""Pruebas en un navegador de verdad: arrastres con el dedo y con el ratón, gestos, guardar y compartir.

    pip install playwright && playwright install chromium
    python3 pruebas/navegador.py              todo
    python3 pruebas/navegador.py --rapido     sin la matriz completa de arrastres
    python3 pruebas/navegador.py --url https://…   contra la web ya desplegada
"""
import argparse, functools, http.server, os, pathlib, sys, threading, time
from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parent.parent
BANDERAS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']
N = 'loft.D().muebles.length'
# dónde está en pantalla el mueble elegido (o el último) y cómo está la vista
CAJA = """() => { const m = loft.D().muebles.find(m => m.id === loft.E.sel) || loft.D().muebles.at(-1), q = loft.enPantalla(m, loft.vista()), r = document.querySelector('#lienzo').getBoundingClientRect();
  return { q: q && [q[0] + r.left, q[1] + r.top, q[2] + r.left, q[3] + r.top], x: m.x, z: m.z, g: m.giro, r: [r.left, r.top, r.right, r.bottom], cam: JSON.stringify([loft.Z, loft.ZF]) }; }"""
# altura de la pantalla en la que, a la izquierda, no hay ningún mueble ni botón bajo el dedo
LIBRE = """() => { const r = document.querySelector('#lienzo').getBoundingClientRect(); for (let y = r.height - 30; y > 80; y -= 20) if (!loft.tocado(40 - r.left, y, true) && document.elementFromPoint(40, y + r.top)?.tagName === 'CANVAS') return y + r.top; }"""
bien, mal = 0, []


def ver(nombre, ok, detalle=''):
    global bien
    if ok: bien += 1
    else: mal.append(f'{nombre}  {detalle}')
    print(('  ok   ' if ok else '  MAL  ') + nombre, '' if ok else detalle)


def abrir(b, url, w, h, dedo, contexto=None):
    c = contexto or b.new_context(viewport=dict(width=w, height=h), has_touch=dedo, is_mobile=dedo)
    p = c.new_page(); p.errores = []
    p.on('pageerror', lambda e: p.errores.append(str(e)))
    p.goto(url); p.wait_for_function('window.loft', timeout=90000)
    p.evaluate('loft.motor.fotograma = () => false')  # aquí se prueba el manejo, no la imagen: sin dibujar va mucho más rápido
    return p


def elige(p, toca, tipo):
    """Toca un mueble del catálogo, cambiando antes de grupo si hace falta."""
    for i in range(p.locator('#grupos button').count()):
        if p.locator(f'[data-nuevo={tipo}]').count(): break
        toca(f'#grupos [data-g="{i}"]')
    toca(f'[data-nuevo={tipo}]')


def dedo(p, a, b, pasos=9, fin='touchEnd'):
    cdp = p.context.new_cdp_session(p); punto = lambda x, y: [dict(x=x, y=y, radiusX=11, radiusY=11, force=1, id=1)]
    cdp.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=punto(*a))); time.sleep(.03)
    for i in range(1, pasos + 1):
        cdp.send('Input.dispatchTouchEvent', dict(type='touchMove', touchPoints=punto(a[0] + (b[0] - a[0]) * i / pasos, a[1] + (b[1] - a[1]) * i / pasos))); time.sleep(.02)
    cdp.send('Input.dispatchTouchEvent', dict(type=fin, touchPoints=[])); time.sleep(.08); cdp.detach()


def pellizco(p, a, b, c, d, pasos=8):
    cdp = p.context.new_cdp_session(p); puntos = lambda u, v: [dict(x=u[0], y=u[1], id=1), dict(x=v[0], y=v[1], id=2)]
    cdp.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=puntos(a, b)[:1])); cdp.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=puntos(a, b)))
    for i in range(1, pasos + 1):
        m = lambda u, v: (u[0] + (v[0] - u[0]) * i / pasos, u[1] + (v[1] - u[1]) * i / pasos); cdp.send('Input.dispatchTouchEvent', dict(type='touchMove', touchPoints=puntos(m(a, c), m(b, d)))); time.sleep(.02)
    cdp.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[])); time.sleep(.1); cdp.detach()


def raton(p, a, b, pasos=9):
    p.mouse.move(*a); p.mouse.down()
    for i in range(1, pasos + 1): p.mouse.move(a[0] + (b[0] - a[0]) * i / pasos, a[1] + (b[1] - a[1]) * i / pasos)
    p.mouse.up(); time.sleep(.05)


def arrastres(b, url, w, h, tactil):
    """Cada tipo de mueble, en cada vista, recién añadido y sin elegir: tiene que moverse él y no la cámara."""
    p = abrir(b, url, w, h, tactil); toca = p.tap if tactil else p.click; fallos, n = [], 0; tipos = p.evaluate("import('./muebles.js').then(m => m.ORDEN)")
    for v in p.evaluate("[...document.querySelectorAll('#modos button:not([hidden])')].map(b => b.dataset.m)"):
        toca(f'[data-m="{v}"]')
        for t in tipos:
            for suelto in (False, True):
                p.evaluate("() => { loft.elegir(null); loft.D().muebles.length = 0; loft.motor.vaciar(); document.querySelector('#pista').innerHTML = ''; }")
                if p.locator('#bAdd').is_visible(): toca('#bAdd')
                elige(p, toca, t); time.sleep(.05)
                if suelto: toca('#fX'); time.sleep(.05)
                n += 1; A = p.evaluate(CAJA); q, r = A['q'], A['r']; vis = q and [max(q[0], r[0]), max(q[1], r[1] + 64), min(q[2], r[2]), min(q[3], r[3])]
                if not vis or any(vis[k + 2] - vis[k] < min(8, (q[k + 2] - q[k]) / 2) for k in (0, 1)): fallos.append((v, t, 'aparece fuera de la vista')); continue
                a = ((vis[0] + vis[2]) / 2, (vis[1] + vis[3]) / 2); d = (70 if a[0] < (r[0] + r[2]) / 2 else -70, 55 if a[1] < (r[1] + r[3]) / 2 else -55)
                (dedo if tactil else raton)(p, a, (a[0] + d[0], a[1] + d[1])); B = p.evaluate(CAJA); m = ((A['x'] - B['x']) ** 2 + (A['z'] - B['z']) ** 2) ** .5
                if m < .2 or A['cam'] != B['cam']: fallos.append((v, t, 'sin elegir' if suelto else 'elegido', f'se mueve {m:.2f} m', 'y se mueve la cámara' if A['cam'] != B['cam'] else ''))
    ver(f'{n} arrastres con {"el dedo" if tactil else "el ratón"} a {w}x{h}', not fallos and not p.errores, f'{len(fallos)} fallan: {fallos[:6]} {p.errores[:2]}'); p.context.close()


FUERA = "import('./sitio.js').then(s => loft.D().muebles.filter(m => !s.cabe(m)).map(m => m.tipo))"


def vaciar(p, *tipos):
    p.evaluate("t => { loft.modo('3d'); loft.elegir(null); loft.D().muebles.length = 0; loft.motor.vaciar(); t.forEach(t => loft.anadir(t)); loft.elegir(null); document.querySelector('#pista').innerHTML = ''; }", list(tipos))


def limites(p):
    """Se tira de cada mueble hacia los cuatro lados de la pantalla: nunca sale del piso."""
    mal = []
    for t in ('armario', 'cama', 'mesa', 'celosia', 'planta'):
        for v in ('3d', 'plano'):
            vaciar(p, t); p.tap(f'[data-m="{v}"]')
            for x, y in ((8, 400), (382, 400), (200, 66), (200, 630)):
                q = p.evaluate(CAJA)['q']; dedo(p, ((q[0] + q[2]) / 2, (q[1] + q[3]) / 2), (x, y), 6)
                if p.evaluate(FUERA): mal.append((t, v, x, y))
    ver('ningún mueble sale del piso', not mal, mal)
    vaciar(p, 'armario'); p.evaluate('loft.elegir(loft.D().muebles[0].id)'); p.tap('#bEditar'); p.fill('#c-h', '999'); p.dispatch_event('#c-h', 'change'); H = p.evaluate("import('./piso.js').then(m => m.LOFT.H)")
    ver('un armario llega al techo y no avisa', abs(p.evaluate('loft.D().muebles[0].p.h') - H) < 1e-6 and not p.evaluate("loft.comprobar(loft.D().muebles).avisos.filter(a => /alto|techo/.test(a.txt)).length"))
    p.fill('#c-w', '400'); p.dispatch_event('#c-w', 'change'); ver('una medida que no cabe se queda en lo más que cabe', not p.evaluate(FUERA)); p.tap('#bEditar'); p.tap('#fX')


def sillas(p):
    vaciar(p, 'mesa'); p.evaluate("loft.modo('plano')"); centro = "n => { const m = loft.D().muebles[0], q = loft.enPantalla(m, loft.vista(), n), r = document.querySelector('#lienzo').getBoundingClientRect(); return [(q[0] + q[2]) / 2 + r.left, (q[1] + q[3]) / 2 + r.top]; }"
    a = p.evaluate(centro, 0); sitio = "JSON.stringify([loft.D().muebles[0].x, loft.D().muebles[0].z])"; antes = p.evaluate(sitio)
    p.touchscreen.tap(*a); time.sleep(.1); una = p.evaluate('loft.E.silla'); p.touchscreen.tap(*a); time.sleep(.1); ver('el primer toque elige la mesa y el segundo, la silla', una is None and p.evaluate('loft.E.silla') == 0)
    dedo(p, a, (a[0] + 30, a[1] + 45)); d = p.evaluate(centro, 0); ver('una silla se mueve sin mover la mesa', p.evaluate(sitio) == antes and abs(d[0] - a[0]) + abs(d[1] - a[1]) > 25, (a, d))
    p.tap('[data-a=quitar]'); ver('quitar solo esa silla', p.evaluate('loft.D().muebles[0].p.sillas') == 3 and p.evaluate(N) == 1); p.tap('#deshacer'); ver('y deshacerlo', p.evaluate('loft.D().muebles[0].p.sillas') == 4)
    p.evaluate("loft.elegir(loft.D().muebles[0].id, 0)"); p.tap('[data-a=recolocar]'); ver('devolver las sillas a su sitio', p.evaluate('loft.D().muebles[0].p.sil') == '')


def modo_ver(p):
    vaciar(p, 'sofa', 'armario'); datos = 'JSON.stringify(loft.D().muebles.map(m => [m.x, m.z, m.giro]))'; antes = p.evaluate(datos); p.tap('.quehacer [data-v="1"]'); q = p.evaluate(CAJA)['q']; a = ((q[0] + q[2]) / 2, (q[1] + q[3]) / 2)
    z = p.evaluate("loft.Z['3d'].az"); dedo(p, a, (a[0] + 90, a[1])); ver('en Ver, arrastrar un mueble gira la vista', p.evaluate(datos) == antes and abs(p.evaluate("loft.Z['3d'].az") - z) > .2)
    p.touchscreen.tap(*a); time.sleep(.5); ver('y no hay nada que añadir ni que elegir', p.evaluate('loft.E.sel') is None and p.locator('#bAdd').is_hidden() and p.locator('#ficha').is_hidden()); p.tap('.quehacer [data-v="0"]'); ver('Editar vuelve a dejar cambiarlo', p.locator('#bAdd').is_visible())


def luz(p):
    hora = lambda h: p.evaluate("h => { const e = document.querySelector('#luz input[type=range]'); e.value = h; e.oninput(); e.onchange(); }", h)
    luxes = lambda: p.evaluate("[...document.querySelectorAll('.zona span')].map(e => parseInt(e.textContent.replace(/\\D*$/, '')))")
    vaciar(p); p.tap('#bLuz'); ver('«Luz» abre su panel', p.locator('#luz').is_visible() and p.evaluate('loft.motor.lux') > 0); hora(13); a = luxes(); hora(2); b = luxes(); ver('de noche se queda a oscuras', len(a) and all(x > 5 * y for x, y in zip(a, b)), [a, b])
    p.tap('[data-l=anda]'); time.sleep(1.2); p.tap('[data-l=anda]'); h = p.evaluate("+document.querySelector('#luz input[type=range]').value"); time.sleep(.4); ver('el día pasa solo y se puede parar', h > 5 and h == p.evaluate("+document.querySelector('#luz input[type=range]').value"), h); hora(2)
    p.tap('[data-l=mas]'); elige(p, p.tap, 'lamparaTecho'); ver('la lámpara nueva cuelga del techo', p.evaluate("import('./sitio.js').then(s => { const m = loft.D().muebles[0]; return Math.abs(m.p.y + m.p.h - s.techoSobre(m)) < .002 })")); p.tap('#fX'); c = luxes(); ver('y se nota en los números', max(c) > max(b) + 10, [b, c])
    p.tap('#luz .sw'); ver('se apaga desde el panel', luxes() == b and p.evaluate('loft.D().muebles[0].p.on') is False); p.tap('#luz .sw')
    p.tap('[data-l=quita]'); ver('y se vuelve a la luz normal', p.evaluate('loft.motor.lux') is None and not p.locator('#luz').is_visible())
    p.tap('#bAdd'); elige(p, p.tap, 'aplique'); q = p.evaluate(CAJA); y0 = p.evaluate('loft.D().muebles.at(-1).p.y'); c = ((q['q'][0] + q['q'][2]) / 2, (q['q'][1] + q['q'][3]) / 2); dedo(p, c, (c[0] + 6, c[1] - 26)); m = p.evaluate('loft.D().muebles.at(-1)'); ver('una lámpara de pared se arrastra sin despegarse', p.evaluate("import('./sitio.js').then(s => { const m = loft.D().muebles.at(-1), q = s.coloca(m); return q.x === m.x && q.z === m.z && q.giro === m.giro })") and (m['p']['y'] != y0 or m['x'] != q['x'] or m['z'] != q['z']), m)
    p.evaluate('loft.elegir(null)'); p.tap('.quehacer [data-v="1"]'); q = p.evaluate("(() => { const m = loft.D().muebles[0], q = loft.enPantalla(m, loft.vista()), r = document.querySelector('#lienzo').getBoundingClientRect(); return [(q[0] + q[2]) / 2 + r.left, (q[1] + q[3]) / 2 + r.top]; })()"); a = p.evaluate('loft.D().muebles[0].p.on'); dedo(p, q, q, 1); ver('en Ver, tocar una lámpara la enciende o la apaga', p.evaluate('loft.D().muebles[0].p.on') != a); p.tap('.quehacer [data-v="0"]'); vaciar(p, 'mesa')


def aire(p):
    def espera():
        for _ in range(300):
            if p.evaluate("!document.querySelector('#aire').hasAttribute('data-calcula') && !!document.querySelector('#aire .zona u')"): return True
            time.sleep(.2)
    largos = lambda: p.evaluate("[...document.querySelectorAll('#aire .barra i')].map(e => parseFloat(e.style.width))")
    vaciar(p); p.tap('#bAire'); ver('«Aire» calcula los minutos de cada zona', espera() and len(largos()) > 0 and p.evaluate('!!loft.motor.aire?.min'), p.inner_text('#aire .cab')); a = largos()
    while p.locator('#aire [data-hueco][aria-pressed=true]').count(): p.locator('#aire [data-hueco][aria-pressed=true]').first.tap()
    espera(); time.sleep(.3); espera(); ver('con todo cerrado no se renueva', min(largos()) > max(a) and 'cerrado' in p.inner_text('#aire .dice'), largos())
    antes = p.evaluate('[...loft.motor.aire.p.slice(0, 3)]'); p.evaluate('for (let i = 0; i < 30; i++) loft.motor.aire.paso(.04)'); ver('las motas están dentro del loft', p.evaluate("(() => { const a = loft.motor.aire, c = a.campo; for (let i = 0; i < a.n; i++) if (a.usados[i]) { const [x, y, z] = a.p.slice(i * 39, i * 39 + 3); if (x < 0 || y < 0 || z < 0 || x > c.nx * c.dx || y > c.ny * c.dy || z > c.nz * c.dz || c.muro[a._celda(x, y, z)] === 63) return false; } return true; })()"), antes)
    p.tap('#aire [data-l=quita]'); ver('y se quita', p.evaluate('loft.motor.aire') is None and not p.locator('#aire').is_visible()); vaciar(p, 'mesa')


def fotos(b, url):
    """Cada foto, sin muebles, tiene que salir en pantalla igual que el archivo."""
    p = abrir(b, url, 390, 760, True)
    for f, d in p.evaluate("""async () => { const r = []; loft.modo('foto'); for (const b of document.querySelectorAll('[data-f]')) { b.click(); const f = loft.motor.fotos[loft.E.foto], q = f.peq, W = q.width, H = q.height;
        const c = loft.motor.fija(loft.vista('foto', W, H, { k: 1, x: 0, y: 0 }), W, H, 2).getContext('2d').getImageData(0, 0, W, H).data; let s = 0; for (let i = 0; i < c.length; i++) s += Math.abs(c[i] - q.data[i]); r.push([loft.E.foto, s / c.length]); } return r; }"""): ver(f'la foto «{f}» sale bien', d < 6, d)
    p.context.close()


def movil(b, url):
    p = abrir(b, url, 390, 760, True); ejemplos = p.locator('#pie [data-ej]').count() > 0
    ver('abre con el loft vacío', p.evaluate(N) == 0 and 'vacío' in p.inner_text('#pieT'))
    p.tap('#bAdd'); p.tap('[data-nuevo=sofa]'); ver('añadir', p.evaluate(N) == 1 and p.locator('#ficha').is_visible() and p.locator('#cat').is_hidden())
    A = p.evaluate(CAJA); p.tap('[data-a=girar]'); B = p.evaluate(CAJA); ver('girar', (B['g'] - A['g']) % 360 == 90)
    p.tap('#deshacer'); ver('deshacer', p.evaluate(CAJA)['g'] == A['g']); p.tap('#rehacer'); ver('rehacer', p.evaluate(CAJA)['g'] == B['g'])
    p.tap('[data-a=copiar]'); ver('duplicar', p.evaluate(N) == 2); p.tap('[data-a=quitar]'); ver('quitar', p.evaluate(N) == 1); p.tap('#deshacer')
    p.evaluate('loft.elegir(loft.D().muebles[0].id)'); q = p.evaluate(CAJA)['q']; c = ((q[0] + q[2]) / 2, (q[1] + q[3]) / 2)
    dedo(p, c, (c[0] + 60, c[1] + 60), fin='touchCancel'); time.sleep(.2); ver('si el sistema corta el arrastre, propone tocar el suelo', 'Toca el suelo' in p.inner_text('#pista'))
    p.evaluate('loft.elegir(null)'); z0 = p.evaluate("({...loft.Z['3d']})"); y = p.evaluate(LIBRE); dedo(p, (40, y), (140, y)); z1 = p.evaluate("({...loft.Z['3d']})"); ver('un dedo gira la vista', abs(z0['az'] - z1['az']) > .3)
    pellizco(p, (150, 400), (240, 400), (100, 400), (290, 400)); z2 = p.evaluate("({...loft.Z['3d']})"); ver('dos dedos amplían', z2['k'] > z1['k'] * 1.5); p.tap('#todo'); ver('«Ver entero» vuelve al principio', abs(p.evaluate("loft.Z['3d'].k") - 1) < .01)
    p.evaluate('loft.elegir(loft.D().muebles[0].id)'); p.tap('#bEditar'); p.fill('#c-w', '180'); p.dispatch_event('#c-w', 'change'); ver('cambiar una medida', abs(p.evaluate('loft.D().muebles[0].p.w') - 1.8) < 1e-6); p.tap('#bEditar'); p.tap('#fX')
    p.tap('#bAdd'); elige(p, p.tap, 'tabique'); p.tap('#bEditar'); antes = p.evaluate('loft.D().muebles.at(-1).p.w'); p.tap('#bEntre'); m = p.evaluate('loft.D().muebles.at(-1)'); ver('un tabique se ajusta de pared a pared', m['p']['w'] > .2 and m['p']['w'] != antes and not any('choca' in a['txt'] or 'pared' in a['txt'] for a in p.evaluate('loft.comprobar([loft.D().muebles.at(-1)]).avisos')), m)
    p.tap('#campos [data-k=paso][data-v=corredera]'); p.tap('[data-a=abrir]'); time.sleep(.6); ver('y su puerta se abre', p.evaluate('loft.D().muebles.at(-1).p.abierto') is True); p.tap('#bEditar'); p.tap('#fX')
    limites(p); sillas(p); modo_ver(p); luz(p); aire(p)
    p.tap('#bDis'); p.tap('#nVacio'); ver('nuevo diseño vacío', p.evaluate(N) == 0 and p.evaluate('loft.E.dis.length') == 2)
    p.tap('#bDis'); p.tap('[data-nom]'); p.keyboard.type('Prueba ñ "x"'); p.keyboard.press('Enter'); time.sleep(.2); ver('cambiar el nombre', p.evaluate('loft.D().nombre') == 'Prueba ñ "x"'); p.tap('[data-dup]'); ver('duplicar un diseño', p.evaluate('loft.E.dis.length') == 3)
    p.tap('#bDis'); p.tap('[data-bor]'); ver('borrar pide confirmar', p.evaluate('loft.E.dis.length') == 3); p.tap('[data-bor]'); ver('borrar', p.evaluate('loft.E.dis.length') == 2); p.tap('#dDis [data-x]')
    antes = p.evaluate('JSON.stringify(loft.E.dis)'); p.reload(); p.wait_for_function('window.loft', timeout=90000); ver('todo sigue ahí al recargar', p.evaluate('JSON.stringify(loft.E.dis)') == antes); p.evaluate('loft.motor.fotograma = () => false')
    if ejemplos: p.tap('#bDis'); p.tap('#bEj2'); time.sleep(.3)
    else: p.evaluate("['cama','sofa','mesa'].forEach(t => loft.anadir(t))")
    datos = 'JSON.stringify(loft.D().muebles.map(m => [m.tipo, m.x, m.z, m.giro, m.p]))'; mio, enlace = p.evaluate(datos), p.evaluate('loft.codificar(loft.D())'); ver('el enlace es corto', len(enlace) < 1800, len(enlace))
    o = abrir(b, url + '#d=' + enlace, 390, 760, True); ver('otra persona abre el enlace y ve lo mismo', o.evaluate(datos) == mio and o.evaluate('loft.E.dis.length') == 1 and '#' not in o.url); ver('y entra en modo Ver', o.evaluate('loft.E.ver') is True); o.goto('about:blank'); o.goto(url + '#d=' + enlace); o.wait_for_function('window.loft', timeout=90000); ver('abrirlo dos veces no lo repite', o.evaluate('loft.E.dis.length') == 1)
    o.goto('about:blank'); o.goto(url + '#d=zXXXX'); o.wait_for_function('window.loft', timeout=90000); ver('un enlace roto avisa y no rompe nada', 'incompleto' in o.inner_text('#pista')); o.context.close(); ver('sin errores', not p.errores, p.errores[:3]); p.context.close()


def ordenador(b, url):
    p = abrir(b, url, 1280, 800, False); r = p.locator('[data-nuevo=silla]').bounding_box(); t = p.evaluate("(() => { const c = loft.centro, q = loft.pt(...c), r = document.querySelector('#lienzo').getBoundingClientRect(); return [q.x + r.left, q.y + r.top, ...c]; })()")
    raton(p, (r['x'] + 60, r['y'] + 50), t[:2], 12); time.sleep(.2); A = p.evaluate(CAJA); ver('arrastrar del catálogo al loft', p.evaluate(N) == 1 and abs(A['x'] - t[2]) < .4 and abs(A['z'] - t[3]) < .4, A)
    p.keyboard.press('ArrowRight'); p.keyboard.press('ArrowRight'); time.sleep(.5); B = p.evaluate(CAJA); ver('las flechas mueven', B['q'][0] > A['q'][0]); p.keyboard.press('r'); ver('R gira', p.evaluate(CAJA)['g'] != B['g'])
    p.keyboard.press('Control+d'); ver('Ctrl+D duplica', p.evaluate(N) == 2); p.keyboard.press('Delete'); ver('Supr quita', p.evaluate(N) == 1); p.keyboard.press('Control+z'); ver('Ctrl+Z deshace', p.evaluate(N) == 2); p.keyboard.press('Escape'); ver('Esc suelta', p.evaluate('loft.E.sel') is None)
    p.click('#campos [data-ir] >> nth=-1'); ver('la lista selecciona', p.evaluate('!!loft.E.sel')); k = p.evaluate("loft.Z['3d'].k"); p.mouse.move(600, 400); p.mouse.wheel(0, -300); time.sleep(.3); ver('la rueda amplía', p.evaluate("loft.Z['3d'].k") > k * 1.2)
    p.evaluate("document.querySelector('#nVacio').click()"); ver('Comparar sale con dos diseños', p.locator('#bCmp').is_visible()); ver('sin errores', not p.errores, p.errores[:3]); p.context.close()


if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('--url'); a.add_argument('--rapido', action='store_true'); a.add_argument('--carpeta', default=RAIZ / 'public'); a = a.parse_args(); url = a.url
    if not url:
        class Callado(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *_): pass
        s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Callado, directory=str(a.carpeta))); threading.Thread(target=s.serve_forever, daemon=True).start(); url = f'http://127.0.0.1:{s.server_port}/'
    chrome = next((c for c in ('/usr/bin/google-chrome', '/usr/bin/chromium') if os.path.exists(c)), None)
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=chrome, args=BANDERAS); fotos(b, url); movil(b, url); ordenador(b, url)
        for w, h, t in [(390, 760, True)] if a.rapido else [(390, 760, True), (360, 640, True), (844, 390, True), (1280, 800, False)]: arrastres(b, url, w, h, t)
        b.close()
    print(f'\n{bien} bien, {len(mal)} mal'); sys.exit(bool(mal))
