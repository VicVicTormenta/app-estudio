// Uso: node pruebas/avisos.js ruta/a/preguntas.json [carpeta de capturas]. Avisos: botón, pulsación larga, captura, toques, sin conexión y respuestas. También el tiempo por actividad y la práctica.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const A = path.join(__dirname, '..'), CAP = process.argv[3], banco = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const M = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const ok = (c, m) => { console.log(c ? 'ok ' : 'MAL', m); if (!c) process.exitCode = 1; };
require('../tiempo.js');
{ // Un repaso no cuesta lo que un tema nuevo.
  const ahora = new Date(2027, 0, 20, 10), ev = []; let t = +ahora - 2 * 864e5; for (let i = 0; i < 120; i++) ev.push({ id: 'r' + i, tipo: 'respuesta', pregunta: 'x' + i % 40, modo: 'opciones', acierto: true, seguro: true, segundos: 20, hora: new Date(t += 25e3).toISOString() });
  const Z = globalThis.Tiempo, c = Z.costes(ev, ahora), v = Z.costes([], ahora); ok(v.repaso === 35 && v.nueva === 75, 'sin datos, los de partida'); ok(Object.values(c).every(x => x > 0 && x < 900), 'costes razonables ' + JSON.stringify(c));
}
(async () => {
  const s = http.createServer((q, z) => { const f = q.url.split('?')[0]; try { const b = fs.readFileSync(A + (f === '/' ? '/index.html' : f)); z.setHeader('content-type', M[f === '/' ? 'html' : f.split('.').pop()]); z.end(b); } catch { z.statusCode = 404; z.end(); } });
  await new Promise(k => s.listen(8149, k));
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 360, height: 720 }, hasTouch: true, isMobile: true, timezoneId: 'Europe/Madrid' }), p = await c.newPage();
  p.setDefaultTimeout(5000); p.on('pageerror', e => ok(false, 'pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && /Content Security/.test(m.text())) ok(false, m.text()); });
  await p.goto('http://localhost:8149/');
  const texto = 'Marca es la memoria interna.\nMW10 ocupa dos bytes.', X = structuredClone(banco); X.avisos = [];
  await p.evaluate(x => Envio.ponerAjuste('banco', x), X);
  const eventos = t => p.evaluate(async t => (await Envio.eventos()).filter(e => e.tipo === t), t), foto = async n => { ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !/undefined|NaN/.test(await p.innerText('body')), 'pantalla ' + n); if (CAP) await p.screenshot({ path: `${CAP}/${n}.png` }); };
  const captura = async (e, n) => { ok(/^data:image\/(webp|png)/.test(e.captura || ''), `${n}: con captura, ${Math.round((e.captura || '').length / 1370)} KB`); if (CAP && e.captura) fs.writeFileSync(`${CAP}/${n}.webp`, Buffer.from(e.captura.split(',')[1], 'base64')); };
  await p.reload(); await p.waitForSelector('#camino:visible'); ok(!(await p.isVisible('#ver-avisos')), 'sin avisos no hay lista');
  const cdp = await c.newCDPSession(p), larga = async (x, y, ms = 750) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await p.waitForTimeout(ms); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  // En una pregunta, con el botón.
  await p.tap('#empezar'); await p.waitForSelector('#recorrido:visible'); await larga(180, 300); await p.waitForSelector('#aviso-foto img'); await foto('a-por-pasos'); await p.tap('#aviso-cerrar'); await p.tap('#rec-salir');
  await p.waitForSelector('#inicio:visible'); await p.tap('#ir-temario'); await p.locator('.categoria').first().tap(); await p.locator('.temas button').nth(4).tap(); await p.tap('#tema-estudiar'); await p.waitForSelector('#pregunta:visible'); if (await p.isVisible('#tapar')) { await foto('a-leccion'); await p.tap('#tapar'); }
  await p.tap('#avisar'); await p.waitForSelector('#aviso-nuevo[open]'); await p.waitForSelector('#aviso-foto img'); await foto('a-aviso');
  await p.fill('#aviso-texto', 'No entiendo la M'); await p.tap('text=Enviar aviso'); ok(/Elige/.test(await p.textContent('#aviso-falta')), 'pide si es fallo o duda');
  await p.tap('text=Tengo una duda'); await p.tap('text=Enviar aviso'); await p.waitForSelector('#aviso-hecho:visible');
  let [e] = await eventos('aviso'); ok(e.clase === 'duda' && e.texto === 'No entiendo la M' && e.pantalla === 'pregunta' && e.pregunta && e.rev && e.enunciado && e.paso, 'dice dónde estaba: ' + JSON.stringify({ ...e, captura: 0, toques: e.toques.map(t => t.que) }).slice(0, 700)); ok(e.toques.length >= 1 && e.toques.some(t => /tema-estudiar/.test(t.que)) && !e.toques.some(t => /Avisar/.test(t.que)), 'con los últimos toques'); await captura(e, 'a-cap-pregunta');
  ok(!(await p.evaluate(async ([b, x]) => Repaso.retiradas(x, b.conceptos).has(x[0].pregunta), [X, [e]])), 'una duda no retira la pregunta'); ok(await p.isVisible('#pregunta'), 'sigue en la pregunta');
  // Manteniendo pulsado. Al soltar no pulsa lo de debajo, y un toque normal no lo abre.
  const caja = await p.locator('#enunciado').boundingBox(); await larga(caja.x + 40, caja.y + 10, 150); ok(!(await p.isVisible('#aviso-nuevo')), 'un toque corto no lo abre');
  await larga(caja.x + 40, caja.y + 10); await p.waitForSelector('#aviso-nuevo[open]'); ok(true, 'manteniendo pulsado se abre'); await p.tap('text=Hay un fallo'); ok(/dejará de salir/.test(await p.textContent('#aviso-retira')), 'avisa de que se retira');
  await c.setOffline(true); await p.fill('#aviso-texto', 'Está mal'); await p.tap('text=Enviar aviso'); await p.waitForSelector('#aviso-hecho:visible'); await p.waitForFunction(() => /guardado/.test(document.getElementById('aviso-hecho').textContent)); ok(true, 'sin conexión se guarda');
  const dos = await eventos('aviso'), f = dos.find(x => x.clase === 'fallo'); await captura(f, 'a-cap-sin-red'); ok(await p.evaluate(async ([b, x]) => Repaso.retiradas(x, b.conceptos).has(x[0].pregunta), [X, [f]]), 'un fallo retira la pregunta'); await c.setOffline(false);
  await p.tap('#salir').catch(() => {}); await p.reload(); await p.waitForSelector('#camino:visible');
  // Con la ficha de un tema abierta, y con el botón de empezar debajo del dedo.
  const em = await p.locator('#empezar').boundingBox(); await larga(em.x + 60, em.y + 20); await p.waitForSelector('#aviso-nuevo[open]'); await p.tap('#aviso-cerrar'); ok(await p.isVisible('#inicio') && (await eventos('aviso')).length === 2, 'mantener pulsado un botón no lo pulsa, y cerrar no envía nada');
  await p.tap('#ir-temario'); await p.locator('.categoria').first().tap(); await p.locator('.temas button').first().tap(); await p.waitForSelector('#tema[open]'); await p.tap('#tema-leer'); await p.waitForSelector('#tema-ficha svg'); await p.tap('#tema .avisar'); await p.waitForSelector('#aviso-nuevo[open]'); await p.tap('#aviso-cerrar'); await p.evaluate(() => { document.getElementById('tema').scrollTop = 120; });
  await larga(120, 500); await p.waitForSelector('#aviso-nuevo[open]'); await p.waitForSelector('#aviso-foto img'); await foto('a-sobre-ficha'); await p.tap('text=Tengo una duda'); await p.fill('#aviso-texto', 'Falta contenido'); await p.tap('text=Enviar aviso'); await p.waitForSelector('#aviso-nuevo', { state: 'hidden' });
  await p.waitForFunction(async () => (await Envio.eventos()).filter(e => e.tipo === 'aviso').length === 3); const g = (await eventos('aviso')).find(x => x.pantalla === 'tema'); ok(g?.pregunta && g.titulo, 'desde la ficha de un tema'); await captura(g, 'a-cap-tema');
  // Respuestas: llegan con el banco.
  X.avisos = [{ id: e.id, pregunta: e.pregunta, estado: 'respondido', texto, hora: '2026-12-29' }, { id: g.id, pregunta: g.pregunta, estado: 'juntos', hora: '2026-12-29' }];
  await p.evaluate(x => Envio.ponerAjuste('banco', x), X); await p.reload(); await p.waitForSelector('#ver-avisos:visible'); ok(/1 respuesta nueva/.test(await p.textContent('#ver-avisos')), 'el inicio dice que hay respuesta'); await foto('a-inicio');
  await p.tap('#ver-avisos'); await p.waitForSelector('.aviso'); const l = await p.innerText('#avisos-lista'); ok(await p.locator('.aviso').count() === 3 && /MW10 ocupa dos bytes/.test(l) && /Respondido/.test(l) && /Para verlo juntos/.test(l) && /Pendiente de enviar/.test(l), 'lista con su estado'); await foto('a-lista');
  await p.tap('#avisos-volver'); await p.waitForFunction(() => document.getElementById('ver-avisos').textContent === 'Tus avisos'); ok((await eventos('leida')).length === 1, 'leída una vez');
  await b.close(); s.close();
})();
