// Uso: node pruebas/gemini.js ruta/a/preguntas.json [capturas]. Escribe una explicación con conexión y Gemini (simulado) la corrige en el momento.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const A = path.join(__dirname, '..'), banco = JSON.parse(fs.readFileSync(process.argv[2])), CAP = process.argv[3], r = banco.recorridos[0];
const M = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const ok = (c, m) => { console.log(c ? 'ok ' : 'MAL', m); if (!c) process.exitCode = 1; };
(async () => {
  const s = http.createServer((q, z) => { let f = q.url.split('?')[0]; if (f === '/') f = '/index.html'; try { const b = fs.readFileSync(A + f); z.setHeader('content-type', M[f.split('.').pop()]); z.end(b); } catch { z.statusCode = 404; z.end(); } });
  await new Promise(k => s.listen(8142, k));
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 360, height: 720 }, hasTouch: true }), p = await c.newPage(), subidos = {}, mensajes = [];
  p.setDefaultTimeout(15000); p.on('pageerror', e => ok(false, 'pageerror ' + e.message));
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  // A los tres segundos de llegar un texto aparece su corrección.
  const corrige = lote => { for (const e of lote.eventos.filter(e => (e.tipo === 'apunte' || e.tipo === 'parte') && e.texto)) setTimeout(() => { const t = r.pasos.filter(x => e.tipo === 'apunte' || x.pregunta === e.pregunta).flatMap(x => x.ideas || [x.modelo]), estados = Object.fromEntries(t.map((x, i) => [x, ['mal', 'bien', 'medias', 'falta'][i % 4]])); subidos['/contents/resultados/gemini/' + e.id + '.v4.json'] = { dispositivo: 'gemini', eventos: [{ id: 'v-' + e.id, tipo: 'veredicto', hora: new Date().toISOString(), recorrido: r.id, apunte: e.id, estados, faltan: t.filter(x => estados[x] !== 'bien'), dijo: { [t[0]]: 'megas' }, citas: { [t[1]]: 'continua' }, extras: [{ cita: 'Se mide en megas', estado: 'bien', prueba: 'El mínimo es 0,5 MΩ' }, { cita: 'y en continua', estado: 'duda' }] }] }; }, 3000); };
  await c.route('https://api.github.com/**', async x => {
    const q = x.request(), u = q.url().split('/app-estudio-resultados')[1], da = (status, y = {}) => x.fulfill({ status, headers: h, body: JSON.stringify(y) });
    if (q.method() === 'OPTIONS') return da(204);
    if (q.method() === 'PUT') { const d = JSON.parse(q.postData()); mensajes.push(d.message); subidos[u] = JSON.parse(Buffer.from(d.content, 'base64').toString()); corrige(subidos[u]); return da(201); }
    if (u.startsWith('/git/trees')) return da(200, { tree: [{ path: 'banco/preguntas.json', sha: 'b1' }, ...Object.keys(subidos).map(k => ({ path: k.replace('/contents/', ''), sha: 's' + k }))] });
    if (u === '/git/blobs/b1') return da(200, banco);
    if (u.startsWith('/git/blobs/s')) return da(200, subidos[u.slice(12)]);
    return da(/contents/.test(u) && !subidos[u] ? 404 : 200);
  });
  await p.goto('http://localhost:8142/'); await p.waitForSelector('#inicio:visible'); await p.evaluate(() => Envio.ponerAjuste('clave', 'buena')); await p.reload(); await p.waitForSelector('#camino:visible');
  await p.evaluate(async r => { for (const x of r.pasos) await Envio.guardar('respuesta', { pregunta: x.pregunta, modo: 'opciones', variante: 0, enunciado: 'v', acierto: true, seguro: false, ayuda: true, recorrido: r.id, libre: false, repeticion: false }); }, r);
  await p.reload(); await p.waitForSelector('#camino:visible'); await p.tap('#ir-temario'); await p.locator('.categoria', { hasText: 'Instalaciones' }).tap(); await p.locator('.temas button', { hasText: 'Resistencia de aislamiento' }).tap(); await p.tap('#tema-pasos'); await p.locator('#mapa-partes .parte button').first().tap();
  await p.waitForSelector('#rec-escribir:visible'); await p.fill('#rec-texto', 'Se mide en megas y en continua.'); const t0 = Date.now(); await p.tap('#rec-listo');
  await p.waitForSelector('#rec-espera:visible'); ok(/Gemini está corrigiendo/.test(await p.textContent('#espera-texto')), 'espera a la vista'); if (CAP) await p.screenshot({ path: CAP + '/j-espera.png' });
  await p.waitForSelector('#rec-correccion:visible'); ok(true, `corregido en ${Math.round((Date.now() - t0) / 1000)} s, sin salir de la pantalla`);
  const t = await p.innerText('#rec-correccion-lista'); ok(/Mal/.test(t) && /A medias/.test(t) && /Falta/.test(t) && /Pusiste: «megas»/.test(t), 'cuatro estados'); ok(/También has puesto/.test(t) && /La ficha dice: «El mínimo es 0,5 MΩ»/.test(t) && /Sin comprobar/.test(t), 'lo que ha puesto de más, con su prueba o sin comprobar');
  for (const x of await p.locator('#rec-correccion-lista summary').all()) await x.tap(); ok(await p.locator('mark.e-mal').count() === 1 && await p.locator('mark.e-bien').count() === 1, 'marca en su texto lo que ha encontrado'); if (CAP) await p.screenshot({ path: CAP + '/j-correccion.png', fullPage: true });
  ok(mensajes.some(m => /con explicación/.test(m)), 'el envío lanza la corrección'); ok(/Ver el porqué/.test(await p.textContent('#correccion-seguir')), 'lleva a los huecos');
  await p.tap('#correccion-seguir'); await p.waitForSelector('#rec-hueco:visible'); await p.tap('#hueco-pregunta'); await p.waitForSelector('#rec-paso:visible'); await p.locator('#rec-opciones button').first().tap(); await p.waitForTimeout(100);
  ok(await p.evaluate(async () => (await Envio.eventos()).some(e => e.tipo === 'respuesta' && e.hueco)) && await p.evaluate(async () => (await Envio.eventos()).some(e => e.tipo === 'visto')), 'hueco preguntado en el momento');
  // Días después, solo las partes que faltaron: cada una se manda al acabarla y no se enseña nada hasta la última.
  await p.evaluate(async D => { const ev = await Envio.eventos(), db = await new Promise(k => { const r = indexedDB.open('app-estudio'); r.onsuccess = () => k(r.result); }), t = db.transaction('eventos', 'readwrite'); for (const e of ev) t.objectStore('eventos').put({ ...e, hora: new Date(+new Date(e.hora) - 3 * D).toISOString()}); for (const x of ev.filter(e => e.tipo === 'respuesta')) t.objectStore('eventos').put({ ...x, id: 'hoy-' + x.pregunta, ayuda: false, seguro: true, acierto: true, hora: new Date().toISOString() }); await new Promise(k => { t.oncomplete = k; }); }, 864e5);
  for (const k of Object.keys(subidos)) for (const e of subidos[k].eventos) e.hora = new Date(+new Date(e.hora) - 3 * 864e5).toISOString();
  await p.reload(); await p.waitForSelector('#camino:visible'); const camino = await p.innerText('#camino'); mensajes.length = 0;
  await p.tap('#empezar'); await p.waitForSelector('#rec-escribir:visible'); let n = 0;
  for (; n < 9 && await p.isVisible('#rec-escribir'); n++) {
    if (n) { await p.waitForTimeout(3600); ok(mensajes.filter(m => /con explicación/.test(m)).length >= n && await p.isVisible('#rec-escribir') && !(await p.isVisible('#rec-correccion')), `parte ${n} enviada mientras escribe la siguiente, sin enseñar nada`); }
    await p.fill('#rec-texto', 'Se mide en megas, parte ' + n); await p.tap('#rec-listo'); await p.waitForTimeout(150);
  }
  await p.waitForSelector('#rec-correccion:visible'); await p.waitForFunction(() => !/Gemini sigue/.test(document.getElementById('rec-correccion').innerText)); ok(n > 1 && (await p.locator('#rec-correccion-lista > *').count()) >= n, `${n} partes corregidas`); if (CAP) await p.screenshot({ path: CAP + '/j-partes.png', fullPage: true });
  await b.close(); s.closeAllConnections(); s.close();
})();
