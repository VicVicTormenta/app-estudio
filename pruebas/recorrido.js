// Uso: node pruebas/recorrido.js ruta/a/preguntas.json [carpeta de capturas]. El concepto por pasos, entero y sin conexión.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const A = path.join(__dirname, '..'), CAP = process.argv[3], banco = JSON.parse(fs.readFileSync(process.argv[2])), r = banco.recorridos[0], N = r.pasos.length;
const M = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const ok = (c, m) => { console.log(c ? 'ok ' : 'MAL', m); if (!c) process.exitCode = 1; };
(async () => {
  const s = http.createServer((q, z) => { const f = q.url.split('?')[0]; try { const b = fs.readFileSync(A + (f === '/' ? '/index.html' : f)); z.setHeader('content-type', M[f === '/' ? 'html' : f.split('.').pop()]); z.end(b); } catch { z.statusCode = 404; z.end(); } });
  await new Promise(k => s.listen(8140, k));
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 360, height: 720 }, hasTouch: true, timezoneId: 'Europe/Madrid' }), p = await c.newPage();
  p.setDefaultTimeout(4000); p.on('pageerror', e => ok(false, 'pageerror ' + e.message));
  await p.goto('http://localhost:8140/'); await p.waitForFunction(() => navigator.serviceWorker.controller);
  await p.evaluate(x => Envio.ponerAjuste('banco', x), banco);
  await c.setOffline(true); s.closeAllConnections(); s.close();
  const abre = async () => { await p.reload(); await p.waitForSelector('#guiado:visible'); };
  const foto = async n => { ok(await p.evaluate(() => document.documentElement.scrollWidth <= 360) && !/undefined|NaN/.test(await p.innerText('body')), 'pantalla ' + n); if (CAP) await p.screenshot({ path: `${CAP}/${n}.png`, fullPage: true }); };
  const eventos = t => p.evaluate(async t => (await Envio.eventos()).filter(e => e.tipo === t), t);
  await abre(); const plan = await p.textContent('#saludo') + await p.textContent('#plan'); await foto('g-inicio');
  await p.tap('#ir-guiado'); await p.waitForSelector('#recorrido:visible');
  for (let i = 0; i < N; i++) {
    if (i === 2) { await p.tap('#rec-salir'); await abre(); ok(/Llevas 2 de/.test(await p.textContent('#guiado-nota')), 'se puede salir a medias'); await p.tap('#ir-guiado'); await p.waitForSelector('#recorrido:visible'); }
    ok(await p.textContent('#rec-cuenta') === `Paso ${i + 1} de ${N}` && !(await p.isVisible('#rec-seguir')) && !(await p.innerText('#rec-explica')), 'primero contesta: paso ' + (i + 1));
    const v = banco.conceptos.find(x => x.id === r.pasos[i].pregunta).variantes[0];
    if (!i) await foto('g-pregunta');
    await p.locator('#rec-opciones button', { hasText: i === 1 ? v.falsas[0].t : i === 3 ? 'No lo sé' : v.correcta }).tap();
    ok(await p.isVisible('#rec-explica svg') && await p.locator('#rec-opciones .ok').count() === 1, 'explica: paso ' + (i + 1)); await foto('g-paso' + (i + 1));
    await p.tap('#rec-seguir');
  }
  await p.tap('#rec-ayuda'); await foto('g-escribir'); await p.fill('#rec-texto', 'Mide lo que se escapa\npor el aislante.'); await p.waitForTimeout(50);
  await abre(); await p.tap('#ir-guiado'); await p.waitForSelector('#recorrido:visible'); await p.waitForSelector('#rec-escribir:visible'); ok(/se escapa/.test(await p.inputValue('#rec-texto')), 'lo escrito sigue tras cerrar la app');
  await p.tap('#rec-escribir [type=submit]'); await p.locator('#rec-modelo button').first().tap(); await foto('g-comparar'); await p.tap('#rec-guardar');
  await p.waitForSelector('#ver-apuntes:visible'); await foto('g-hecho');
  const a = await eventos('apunte'), resp = await eventos('respuesta'); ok(a.length === 1 && a[0].faltan.length === N - 1 && resp.length === N && resp.every(e => !e.libre), 'queda registrado');
  ok(await p.textContent('#saludo') + (await p.textContent('#plan')).replace(/ Ya llevas.*/, '') === plan, 'el día no cambia: ' + await p.textContent('#plan'));
  await p.tap('#ver-apuntes'); await p.waitForSelector('#rec-comparar:visible'); ok(/se escapa/.test(await p.textContent('#rec-mio')) && await p.locator('#rec-modelo > div').count() === N, 'ver mis apuntes'); await p.tap('#rec-guardar');
  await p.tap('#ir-guiado'); await p.waitForSelector('#recorrido:visible'); await p.locator('#rec-opciones button').first().tap(); ok((await eventos('respuesta')).at(-1) && (await eventos('respuesta')).filter(e => e.libre).length === 1, 'repetirlo no cuenta'); await p.tap('#rec-salir');
  // Al día siguiente, los porqués están en los repasos, con otro enunciado.
  await p.evaluate(async () => { for (const e of await Envio.eventos()) await new Promise(k => { const q = indexedDB.open('app-estudio', 1); q.onsuccess = () => { const t = q.result.transaction('eventos', 'readwrite'); t.objectStore('eventos').put({ ...e, hora: new Date(new Date(e.hora) - 864e5).toISOString() }); t.oncomplete = k; }; }); });
  await abre(); ok(new RegExp(`${N} de repaso`).test(await p.textContent('#plan')), 'vuelven mañana: ' + await p.textContent('#plan'));
  await p.tap('#empezar'); await p.waitForSelector('#pregunta:visible'); ok(await p.textContent('#pista') === 'El porqué' && !(await p.isVisible('#abrir-borrador')), 'sale como repaso');
  const e = await p.textContent('#enunciado'); ok(!(await eventos('respuesta')).some(x => x.enunciado === e), 'con otro enunciado');
  const w = banco.conceptos.flatMap(x => x.variantes).find(v => v.enunciado === e); await p.locator('#opciones button', { hasText: w.correcta }).tap(); await p.tap('#seguro'); await p.waitForSelector('#explicacion svg'); await foto('g-repaso');
  await p.tap('#ir-progreso'); await p.waitForTimeout(100); ok(new RegExp(`de ${banco.conceptos.filter(x => x.tras && !x.recorrido).length} abiertas`).test(await p.innerText('#temario')), 'no se mezclan con nivel examen');
  await b.close();
})();
