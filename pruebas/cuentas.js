// Uso: node pruebas/cuentas.js ruta/a/preguntas.json [carpeta de capturas]. Preguntas de cálculo sueltas: se resuelven con fórmulas o directamente.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const A = path.join(__dirname, '..'), CAP = process.argv[3], banco = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/\u00a0/g, ' '));
const M = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const ok = (c, m) => { console.log(c ? 'ok ' : 'MAL', m); if (!c) process.exitCode = 1; };
// Cada cuenta, como una pregunta aparte que ya toca repasar.
const lista = banco.conceptos.flatMap(c => c.variantes.filter(v => v.cuenta).map((v, i) => ({ ...c, id: `${c.id}#${i}`, variantes: [{ ...v, otros: undefined }] })));
Object.assign(banco, { conceptos: lista, mapas: [], recorridos: [], categorias: [], repasosPorDia: 200, nuevasPorDia: 0, examenPorDia: 0 });
(async () => {
  const s = http.createServer((q, z) => { const f = q.url.split('?')[0]; try { const b = fs.readFileSync(A + (f === '/' ? '/index.html' : f)); z.setHeader('content-type', M[f === '/' ? 'html' : f.split('.').pop()]); z.end(b); } catch { z.statusCode = 404; z.end(); } });
  await new Promise(k => s.listen(8146, k));
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 360, height: 720 }, hasTouch: true, timezoneId: 'Europe/Madrid' }), p = await c.newPage();
  p.setDefaultTimeout(4000); p.on('pageerror', e => ok(false, 'pageerror ' + e.message));
  await p.goto('http://localhost:8146/'); await p.evaluate(x => Envio.ponerAjuste('banco', x), banco);
  await p.evaluate(async ids => { for (const id of ids) await Envio.guardar('respuesta', { pregunta: id, rev: 1, modo: 'opciones', variante: 0, enunciado: 'v', acierto: false, seguro: false, libre: false, repeticion: false, hora: new Date(Date.now() - 5 * 864e5).toISOString() }); }, lista.map(c => c.id));
  await p.reload(); await p.waitForSelector('#camino:visible');
  const tecla = async x => { const b = p.locator('#teclado button').filter({ hasText: new RegExp('^' + (x === '²' ? 'x²' : x.replace(/[()+]/g, '\\$&')) + '$') }); for (let i = 0; i < 2 && !await b.isVisible(); i++) await p.locator('#teclado .otras:visible').tap(); await b.tap(); };
  const escribe = async f => { for (const x of f.split(' ').flatMap(t => /^[\d,]+$/.test(t) ? [...t] : [t])) await tecla(x); };
  const foto = async n => { ok(await p.evaluate(() => document.documentElement.scrollWidth <= 360), 'cabe ' + n); if (CAP) await p.screenshot({ path: `${CAP}/${n}.png`, fullPage: true }); };
  const ultima = () => p.evaluate(async () => (await Envio.eventos()).filter(e => e.tipo === 'respuesta').sort((a, b) => a.hora < b.hora ? -1 : 1).at(-1));
  const hechas = new Set(), LETRAS = await p.evaluate(() => document.querySelectorAll('#teclado button').length);
  while (hechas.size < lista.length) {
    if (!await p.isVisible('#pregunta')) { if (await p.isVisible('#cierre')) { await p.reload(); await p.waitForSelector('#camino:visible'); } await p.tap('#empezar'); await p.waitForSelector('#pregunta:visible'); }
    const e = await p.textContent('#enunciado'), t = lista.find(c => c.variantes[0].enunciado === e.replace(/\u00a0/g, ' ')), k = t.variantes[0].cuenta, n = hechas.size; hechas.add(t.id);
    const vista = await p.isVisible('#con-formula') && !(await p.isVisible('#paso-opciones')) && !/porqué/.test(await p.textContent('#pista')); if (!vista) ok(false, t.id + ' deja elegir fórmula');
    if (t.id === 'impedancia-que-es#0') await foto('c-eleccion');
    if (t.id === 'impedancia-triangulo#0') { // mal: ha sumado sin más
      await p.tap('#con-formula'); await foto('c-lienzo'); await tecla('XL'); await foto('c-letras'); await tecla('⌫'); await escribe('Z = 6 + 8 Listo'); await p.waitForSelector('#paso-resultado:visible'); await p.tap('#revisar'); ok(await p.locator('#lienzo button').count() === 5, 'al revisar, su fórmula sigue ahí'); await tecla('Listo'); await p.tap('#seguro');
      ok(await p.textContent('#veredicto') === 'No es correcto', 'suma directa, mal'); await p.tap('#ver'); ok(/36 \+ 64/.test(await p.textContent('#explicacion')), 'explica ese fallo'); await foto('c-mal'); const u = await ultima(); ok(!u.acierto && u.modo === 'formula' && u.formula === 'Z = 6 + 8' && u.fallo === 'formula', 'queda guardado'); await p.tap('#siguiente'); continue;
    }
    if (n % 9 === 8) { // empieza con fórmula, cambia de idea y responde directamente
      await p.tap('#con-formula'); await escribe('U = 1'); await p.tap('#sin-formula'); if (n % 2) { await p.tap('#mejor-formula'); ok(await p.locator('#lienzo button').count() === 0, 'lienzo limpio al volver'); await p.tap('#sin-formula'); } const op = await p.isVisible('#paso-opciones');
      if (op) await p.locator('#opciones button').filter({ hasText: t.variantes[0].correcta }).first().tap(); else await p.fill('#hueco input', String(t.variantes[0].escribe.valor).replace('.', ','));
    } else {
      await p.tap('#con-formula');
      const letras = t.id === 'impedancia-que-es#0' ? { fs: ['I = U ÷ Z'], d: { U: '230', Z: '46' } } : t.id === 'impedancia-serie-ex#1' ? { fs: ['X = XL − XC', 'Z ² = R ² + X ²'], d: { XL: '10', XC: '4', R: '8' } } : null, fs = letras ? letras.fs : k.cuenta;
      for (const [i, f] of fs.entries()) { if (i) await p.tap('#otro-paso'); await escribe(f.replace(/^M = /, '')); }
      if (t.id === 'impedancia-serie-ex#0') await foto('c-pasos');
      await tecla('Listo');
      if (letras) { ok(await p.isVisible('#paso-datos'), 'pide los datos'); const v = await p.locator('#datos input').evaluateAll(l => l.map(x => x.name)); for (const x of v) if (letras.d[x]) await p.fill(`#datos [name=${x}]`, letras.d[x]); await foto('c-datos' + fs.length); await p.tap('button:text-is("Calcular"):visible'); }
      if (!await p.isVisible('#paso-resultado')) { ok(false, t.id + ' no calcula: ' + await p.textContent('#aviso') + await p.textContent('#aviso-datos')); await foto('c-fallo'); return process.exit(1); }
    }
    await p.tap('#seguro'); if (n % 9 === 8) { const u = await ultima(); ok(!u.formula && u.modo !== 'formula' && !(await p.isVisible('#mejor-formula')), 'cuenta como respuesta directa: ' + u.modo); } const v = await p.textContent('#veredicto'); ok(v === 'Correcto', `${t.id}: ${v} ${await p.textContent('#resultado')}`);
    if (['impedancia-serie-ex#0', 'impedancia-que-es#0', 'deslizamiento#0'].includes(t.id)) await foto('c-bien-' + t.id.split('#')[0]);
    await p.tap('#siguiente'); await p.waitForTimeout(30);
  }
  ok(hechas.size === lista.length, `${hechas.size} cuentas resueltas`);
  await b.close(); s.close();
})().catch(e => { console.error(e); process.exit(1); });
