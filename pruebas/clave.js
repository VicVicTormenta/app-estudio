// Uso: node pruebas/clave.js. Pegar la clave con texto alrededor, pasarla con el QR y móvil sin espacio.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const A = path.join(__dirname, '..'), CLAVE = 'github_pat_' + '11ABCDEFG0123456789abc_' + 'x9Y8z7W6v5'.repeat(6);
const M = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const ok = (c, m) => { console.log(c ? 'ok ' : 'MAL', m); if (!c) process.exitCode = 1; };
(async () => {
  const s = http.createServer((q, z) => { let f = q.url.split('?')[0]; if (f === '/') f = '/index.html'; try { const b = fs.readFileSync(A + f); z.setHeader('content-type', M[f.split('.').pop()]); z.end(b); } catch { z.statusCode = 404; z.end(); } });
  await new Promise(k => s.listen(8141, k));
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 360, height: 720 }, hasTouch: true, deviceScaleFactor: 2 }), p = await c.newPage();
  p.on('pageerror', e => ok(false, 'pageerror ' + e.message)); p.setDefaultTimeout(4000);
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await c.route('https://api.github.com/**', async r => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: h }) : r.fulfill({ status: (await r.request().allHeaders()).authorization === 'Bearer ' + CLAVE ? 200 : 401, headers: h, body: JSON.stringify({ tree: [] }) }));
  await p.goto('http://localhost:8141/'); await p.waitForFunction(() => /versión \d+/.test(document.querySelector('#diagnostico').textContent) || document.querySelector('#diagnostico').textContent);
  if (process.argv[2]) await p.screenshot({ path: process.argv[2] + '/c-sin.png' });
  const pon = async t => { if (!await p.isVisible('#clave')) await p.locator('#conexion button').tap(); await p.fill('#clave', t); await p.tap('text=Guardar clave'); await p.waitForTimeout(300); };
  // Sin espacio: no puede decir que la ha guardado.
  await p.evaluate(() => { const g = Envio.ponerAjuste; Envio.ponerAjuste = (k, v) => k === 'clave' ? Promise.reject(new DOMException('', 'QuotaExceededError')) : g(k, v); });
  await pon(CLAVE); ok(/no deja guardarla/.test(await p.textContent('#aviso-clave')), 'avisa si no se guarda');
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await pon(`Clave:  "${CLAVE}" `); ok(await p.evaluate(() => Envio.ajuste('clave')) === CLAVE && await p.isHidden('#diagnostico'), 'se pega con comillas y texto alrededor');
  await p.reload(); await p.waitForTimeout(400); ok(await p.evaluate(() => Envio.ajuste('clave')) === CLAVE, 'sigue tras cerrar');
  await p.tap('#ir-progreso'); await p.locator('#tecnico summary').tap(); await p.tap('#ver-qr'); await p.waitForSelector('#qr-dibujo svg');
  if (process.argv[2]) { await p.screenshot({ path: process.argv[2] + '/c-qr.png', fullPage: true }); await p.locator('#qr-dibujo svg').screenshot({ path: process.argv[2] + '/c-solo.png' }); }
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 360), 'cabe'); await p.tap('#ver-qr'); await p.waitForTimeout(100); ok(await p.locator('#qr-dibujo svg').count() === 0, 'se oculta');
  await b.close(); s.close();
})();
