// Uso: node pruebas/e2e.js ruta/a/preguntas.json [carpeta de capturas]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const A = path.join(__dirname, '..'), CAP = process.argv[3], banco = JSON.parse(fs.readFileSync(process.argv[2]));
const M = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const servir = () => new Promise(k => { const s = http.createServer((q, r) => { let f = q.url.split('?')[0]; if (f === '/') f = '/index.html'; try { const b = fs.readFileSync(A + f); r.setHeader('content-type', M[f.split('.').pop()]); r.end(b); } catch { r.statusCode = 404; r.end(); } }); s.listen(8123, () => k(s)); });
const ok = (c, m) => { console.log(c ? 'ok ' : 'MAL', m); if (!c) process.exitCode = 1; };
(async () => {
  let s = await servir();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perfil-')), subidos = {};
  let corta = false, n = 0;
  const abrir = async (d = dir) => {
    const c = await chromium.launchPersistentContext(d, { viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, hasTouch: true, timezoneId: 'Europe/Madrid' });
    await c.route('https://api.github.com/**', async r => {
      const q = r.request(), u = q.url().split('/app-estudio-resultados')[1], h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const da = (status, x = {}) => r.fulfill({ status, headers: h, body: JSON.stringify(x) });
      if (q.method() === 'OPTIONS') return da(204);
      if ((await q.allHeaders()).authorization !== 'Bearer buena') return da(401);
      if (q.method() === 'PUT') { if (subidos[u]) return da(422); subidos[u] = JSON.parse(Buffer.from(JSON.parse(q.postData()).content, 'base64').toString()); if (corta) { corta = false; return r.abort(); } return da(201); }
      if (u.startsWith('/git/trees')) return da(200, { tree: [{ path: 'banco/preguntas.json', sha: 'b1' }, ...Object.keys(subidos).map(k => ({ path: k.replace('/contents/', ''), sha: 's' + k }))] });
      if (u === '/git/blobs/b1') return da(200, banco);
      if (u.startsWith('/git/blobs/s')) return da(200, subidos[u.slice(12)]);
      return da(/contents/.test(u) && !subidos[u] ? 404 : 200);
    });
    const p = c.pages()[0];
    p.setDefaultTimeout(4000);
    p.on('pageerror', e => ok(false, 'pageerror ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/status of 4|ERR_/.test(m.text())) ok(false, 'consola ' + m.text()); });
    await p.goto('http://localhost:8123/');
    return [c, p];
  };
  const foto = async (p, nombre) => { if (CAP) await p.screenshot({ path: `${CAP}/${nombre}.png`, fullPage: true }); };
  const eventos = p => p.evaluate(() => Envio.eventos());
  const pend = async p => (await eventos(p)).filter(e => !e.enviado).length;
  const escribe = async (p, f) => { for (const x of f.split(' ').flatMap(t => /^\d+$/.test(t) ? [...t] : [t])) await p.locator('#teclado button').filter({ hasText: new RegExp('^' + (x === '²' ? 'x²' : x.replace(/[()+]/g, '\\$&')) + '$') }).tap(); };
  const concepto = async p => { const e = await p.textContent('#enunciado'); return banco.conceptos.find(c => c.variantes.some(v => new RegExp('^' + v.enunciado.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '.+?') + '$').test(e))); };
  // Contesta la pregunta en pantalla. modo: bien, mal o duda.
  const contesta = async (p, modo, sufijo) => {
    const c = await concepto(p), info = await p.evaluate(() => document.querySelector('#figura').childElementCount);
    if (sufijo) await foto(p, sufijo + '-1-enunciado');
    await p.tap(c.formula ? '#con-formula' : '#con-opciones');
    if (c.formula) {
      const mala = c.errores?.[c.id === 'potencia-trifasica-i' ? 4 : 0];
      await escribe(p, modo === 'mal' && mala ? mala.formula : c.formula);
      if (sufijo) await foto(p, sufijo + '-2-formula');
      ok(await p.evaluate(() => document.documentElement.scrollHeight <= 720 && document.documentElement.scrollWidth <= 360), 'teclado cabe: ' + c.id);
      await escribe(p, 'Listo');
    }
    if (c.tipo === 'calculo') {
      const e = await p.textContent('#enunciado');
      for (const i of await p.locator('#datos input').all()) {
        const k = await i.getAttribute('name'), v = c.vars[k];
        const lista = v.valores || [...new Set(c.casos.map(x => x[k]))];
        // Reconstruye el dato a partir del enunciado.
        const val = c.variantes.map(x => { const ks = []; const re = new RegExp('^' + x.enunciado.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{([^}]+)\}/g, (_, a) => { ks.push(a); return '(.+?)'; }) + '$'); const m = e.match(re); return m && m[ks.indexOf(k) + 1]; }).find(Boolean);
        ok(lista.some(x => x.toLocaleString('es-ES', { maximumFractionDigits: 4 }) === val), 'dato leído ' + k + '=' + val);
        await i.fill(String(parseFloat(val.replace(',', '.')) * (v.factor || 1)).replace('.', ','));
      }
      await p.tap('text=Calcular');
      if (sufijo) await foto(p, sufijo + '-3-resultado');
    } else {
      const buenas = [c.correcta, ...c.variantes.map(v => v.correcta)].filter(Boolean);
      const bs = await p.locator('#opciones button').all();
      ok(bs.length === 3, 'tres opciones: ' + c.id);
      const textos = await Promise.all(bs.map(b => b.textContent()));
      let i;
      if (c.generador) i = null; else i = textos.findIndex(t => buenas.includes(t) && c.variantes.some(v => v.correcta === t && !(v.falsas || []).some(f => f.t === t)));
      if (!c.generador && modo === 'mal') i = (i + 1) % 3;
      await bs[i ?? 0].tap();
      if (sufijo) await foto(p, sufijo + '-3-opciones');
    }
    await p.tap(modo === 'duda' ? '#dudo' : '#seguro');
    await p.waitForTimeout(80);
    if (await p.isVisible('#porque')) { await p.fill('#motivo', 'No sé, ñ'); if (sufijo) await foto(p, sufijo + '-4-motivo'); await p.tap('#ver'); }
    await p.waitForTimeout(60);
    await foto(p, 'x-' + c.id);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= 360), 'sin desborde: ' + c.id);
    ok(!/[{}]|undefined|NaN/.test(await p.innerText('#explicacion')), 'explicación completa: ' + c.id);
    return c;
  };

  let [c, p] = await abrir();
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  ok(/Faltan/.test(await p.textContent('#saludo')), 'sin clave avisa');
  await p.tap('#ir-progreso'); await p.fill('#clave', 'mala'); await p.tap('text=Guardar clave'); await p.waitForTimeout(200);
  ok(/no vale/.test(await p.textContent('#aviso-clave')), 'clave mala avisada');
  await p.fill('#clave', 'buena'); await p.tap('text=Guardar clave'); await p.waitForTimeout(600);
  await p.tap('#ir-estudiar'); ok(/tocan 15/.test(await p.textContent('#saludo')), 'banco descargado, tocan 15'); await foto(p, '0-inicio');
  await c.close(); s.closeAllConnections(); s.close();

  // Sin conexión y con el servidor apagado: sesión entera.
  const seguirSin = async () => { const c = await chromium.launchPersistentContext(dir, { viewport: { width: 360, height: 720 }, offline: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: 'Europe/Madrid' }); const p = c.pages()[0]; p.on('pageerror', e => ok(false, 'pageerror ' + e.message)); p.setDefaultTimeout(4000); await p.goto('http://localhost:8123/'); await p.waitForSelector('#empezar:visible'); return [c, p]; };
  [c, p] = await seguirSin();
  ok(/tocan 15/.test(await p.textContent('#saludo')), 'abre sin conexión con las preguntas');
  await p.tap('#empezar'); await p.waitForSelector('#pregunta:visible');
  const orden = [];
  while (await p.isVisible('#pregunta') && n < 40) {
    const modo = n === 0 ? 'mal' : n === 4 ? 'mal' : n === 2 ? 'duda' : 'bien';
    orden.push((await contesta(p, n < 15 ? modo : 'bien', n === 0 ? 'a' : n === 4 ? 'b' : n === 13 ? 'c' : ''))?.id); n++;
    if (n === 12) { await p.tap('#mala'); await p.fill('#motivo-mala', 'prueba'); await p.tap('text=Retirar la pregunta'); } else await p.tap('#siguiente');
    await p.waitForTimeout(40);
  }
  ok(orden[0] && orden[0] === orden[15], 'lo fallado vuelve al final'); console.log('preguntas vistas', orden.length);
  await foto(p, '8-cierre');
  await p.fill('#atasco', 'nada'); await p.tap('#form-cierre button'); await p.waitForTimeout(200);
  ok(/terminado/.test(await p.textContent('#saludo')), 'día terminado: ' + await p.textContent('#plan'));
  await p.tap('#ir-progreso'); await p.waitForTimeout(150); await foto(p, '9-progreso');
  const r = (await eventos(p)).filter(e => e.tipo === 'respuesta' && !e.repeticion).sort((a, b) => a.hora < b.hora ? -1 : 1);
  ok(r.length === 15 && r[0].fallo === 'parentesis' && !r[0].acierto && r[1].acierto, 'respuestas registradas: ' + r.map(e => e.acierto ? (e.seguro ? '1' : 'd') : '0:' + e.fallo).join(' '));
  ok(r.filter(e => e.seDeduce && !e.acierto).length === 2, 'fórmulas buenas dadas por buenas');
  await c.close();

  s = await servir(); corta = true;
  [c, p] = await abrir(); await p.waitForTimeout(700);
  await p.tap('#ir-progreso'); await p.tap('#enviar-ya'); await p.waitForTimeout(700);
  const mios = await eventos(p), ids = Object.values(subidos).flatMap(x => x.eventos.map(e => e.id));
  ok(await pend(p) === 0 && new Set(ids).size === ids.length && ids.length === mios.length, 'todo enviado una vez, incluso con corte: ' + ids.length);
  ok(/Pregunta mala|mala/.test(JSON.stringify(mios.map(e => e.tipo))) , 'pregunta retirada registrada');
  await c.close();
  // Segundo dispositivo: ve lo hecho en el primero.
  [c, p] = await abrir(fs.mkdtempSync(path.join(os.tmpdir(), 'perfil-')));
  await p.tap('#ir-progreso'); await p.fill('#clave', 'buena'); await p.tap('text=Guardar clave'); await p.waitForTimeout(900); await p.tap('#ir-estudiar');
  ok(/terminado/.test(await p.textContent('#saludo')), 'el otro dispositivo sabe lo ya estudiado');
  // Dominada: pasa a test directo.
  await p.evaluate(async id => { for (const d of [40, 30, 15]) await Envio.guardar('respuesta', { modo: 'formula', pregunta: id, enunciado: 'e' + d, variante: 0, acierto: true, seguro: true, enviado: 1, hora: new Date(Date.now() - d * 864e5).toISOString() }); const bd = await Envio.eventos(); return bd.length; }, 'joule-intensidad');
  await c.close(); s.closeAllConnections(); s.close();
})().catch(e => { console.log(e); process.exitCode = 1; }).finally(() => setTimeout(() => process.exit(), 300));
