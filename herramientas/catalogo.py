"""Dibuja las miniaturas del catálogo (public/catalogo.webp) con el propio motor de la app.
Hay que ejecutarlo al añadir o cambiar un tipo de mueble.

    pip install playwright opencv-python-headless && playwright install chromium
    python3 herramientas/catalogo.py [salida.webp]
"""
import base64, functools, http.server, os, pathlib, sys, threading
import cv2, numpy as np
from playwright.sync_api import sync_playwright

RAIZ, W, H, COLS = pathlib.Path(__file__).resolve().parent.parent, 264, 198, 4
# cómo se enseña cada separador; el resto sale con sus valores por defecto
MUESTRA = dict(zapatero=dict(abierto=True), lamparaTecho=dict(h=.7), aplique=dict(modelo='brazo', w=.2), cortina=dict(w=1.7, h=2.2, altura='medida'), biombo=dict(w=1.6), celosia=dict(w=1.7, h=2.1, altura='medida'), cristalera=dict(w=1.9, h=2.1, altura='medida', paso='corredera', hx=.55, abierto=True), tabique=dict(w=2.1, h=2.4, altura='medida', paso='hueco', hx=.75))


class Callado(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_): pass


s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Callado, directory=str(RAIZ / 'public')))
threading.Thread(target=s.serve_forever, daemon=True).start()
chrome = next((c for c in ('/usr/bin/google-chrome', '/usr/bin/chromium') if os.path.exists(c)), None)
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=chrome, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
    p = b.new_page(); p.goto(f'http://127.0.0.1:{s.server_port}/'); p.wait_for_function('window.loft', timeout=90000); p.evaluate('loft.motor.fotograma = () => false')
    orden = p.evaluate("import('./muebles.js').then(m => { window.mue = m; return m.ORDEN; })")
    hoja = np.zeros((H * -(-len(orden) // COLS), W * COLS, 4), np.uint8)
    for i, t in enumerate(orden):
        url = p.evaluate("([t, o, w, h]) => loft.motor.miniatura(t, mue.completar(t, o), w, h, 3, o.abierto ? 1 : undefined).toDataURL('image/png')", [t, MUESTRA.get(t, {}), W * 2, H * 2])
        im = cv2.imdecode(np.frombuffer(base64.b64decode(url.split(',')[1]), np.uint8), cv2.IMREAD_UNCHANGED).astype(np.float32); a = im[..., 3:] / 255
        pm = cv2.resize(np.dstack([im[..., :3] * a, a]), (W, H), interpolation=cv2.INTER_AREA); aa = pm[..., 3:]; c = np.where(aa > 0, pm[..., :3] / np.maximum(aa, 1e-4), 0)
        hoja[i // COLS * H:(i // COLS + 1) * H, i % COLS * W:(i % COLS + 1) * W] = np.dstack([c, aa * 255]).clip(0, 255)
    b.close()
salida = sys.argv[1] if len(sys.argv) > 1 else str(RAIZ / 'public/catalogo.webp')
cv2.imwrite(salida, hoja, [cv2.IMWRITE_WEBP_QUALITY, 88]); print(len(orden), 'miniaturas,', os.path.getsize(salida) // 1024, 'KB')
