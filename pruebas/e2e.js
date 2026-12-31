// Uso: node pruebas/e2e.js ruta/a/preguntas.json [carpeta de capturas]
// Con TODO=1, 2, 3 y 4 recorre en un día una cuarta parte de los conceptos cada vez, para revisar pantallas y respuestas escritas.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const A = path.join(__dirname, '..'), CAP = process.argv[3], banco = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/\u00a0/g, ' '));
banco.mapas = []; // los temas por pasos y el temario se prueban en recorrido.js y temario.js
const TOD = banco.conceptos; const total = TOD.filter(c => !c.tras).length;
const TODO = +process.env.TODO || 0, PUERTO = 8123 + TODO;
if (TODO) { banco.conceptos = banco.conceptos.filter((c, i) => !c.recorrido && i % 4 === TODO - 1); if (TODO === 1) banco.conceptos.push(...['codigo-colores', 'resistencia-de-un-receptor'].map(id => TOD.find(c => c.id === id)).filter(c => !banco.conceptos.includes(c))); banco.nuevasPorDia = banco.formulasNuevasPorDia = banco.examenPorDia = 99; for (const c of banco.conceptos) if (c.tras) c.tras = 'semilla'; }
const M = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const servir = () => new Promise(k => { const s = http.createServer((q, r) => { let f = q.url.split('?')[0]; if (f === '/') f = '/index.html'; try { const b = fs.readFileSync(A + f); r.setHeader('content-type', M[f.split('.').pop()]); r.end(b); } catch { r.statusCode = 404; r.end(); } }); s.listen(PUERTO, () => k(s)); });
const ok = (c, m) => { console.log(c ? 'ok ' : 'MAL', m); if (!c) process.exitCode = 1; };
(async () => {
  let s = await servir();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'perfil-')), subidos = {};
  let corta = false, retraso = 0, conflicto = 0, n = 0, noSe = false; const lecciones = [];
  const abrir = async (d = dir) => {
    const c = await chromium.launchPersistentContext(d, { viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, hasTouch: true, timezoneId: 'Europe/Madrid' });
    await c.route('https://api.github.com/**', async r => {
      const q = r.request(), u = q.url().split('/app-estudio-resultados')[1], h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const da = (status, x = {}) => r.fulfill({ status, headers: h, body: JSON.stringify(x) });
      if (q.method() === 'OPTIONS') return da(204);
      if ((await q.allHeaders()).authorization !== 'Bearer buena') return da(401);
      if (retraso && u.startsWith('/git/blobs/s')) await new Promise(k => setTimeout(k, retraso));
      if (q.method() === 'PUT' && conflicto) { conflicto--; return da(409); }
      if (q.method() === 'PUT') { if (subidos[u]) return da(422); subidos[u] = JSON.parse(Buffer.from(JSON.parse(q.postData()).content, 'base64').toString()); if (corta) { corta = false; return r.abort(); } return da(201); }
      if (u.startsWith('/git/trees')) return da(200, { tree: [{ path: 'banco/preguntas.json', sha: 'b1' }, ...Object.keys(subidos).map(k => ({ path: k.replace('/contents/', ''), sha: 's' + k }))] });
      if (u === '/git/blobs/b1') return da(200, banco);
      if (u.startsWith('/git/blobs/s')) return da(200, subidos[u.slice(12)]);
      return da(/contents/.test(u) && !subidos[u] ? 404 : 200);
    });
    const p = llana(c.pages()[0]);
    p.setDefaultTimeout(4000);
    p.on('pageerror', e => ok(false, 'pageerror ' + e.message));
    p.on('console', m => { if (m.type() === 'error' && !/status of 4|ERR_/.test(m.text())) ok(false, 'consola ' + m.text()); });
    await p.goto(`http://localhost:${PUERTO}/`);
    return [c, p];
  };
  const foto = async (p, nombre) => { if (CAP) await p.screenshot({ path: `${CAP}/${nombre}.png`, fullPage: true }); };
  // Lo que toca hoy, sin los minutos, que cambian con su ritmo.
  const plan = async p => (await p.innerText('#camino')).replace(/, unos \d+ min/g, '').replace(/\n+/g, ' ');
  const prueba = async p => { await p.tap('#ir-progreso'); await p.tap('#ir-prueba'); await p.waitForSelector('#examen:visible'); };
  // El espacio fijo entre número y unidad se compara como uno normal.
  const llana = p => { for (const m of ['textContent', 'innerText']) { const f = p[m].bind(p); p[m] = async (...a) => (await f(...a))?.replace(/\u00a0/g, ' '); } return p; };
  // Una tecla: si es una letra de la otra hoja, cambia de hoja.
  const tecla = async (p, donde, x) => { const b = p.locator(`${donde} button`).filter({ hasText: new RegExp('^' + (x === '²' ? 'x²' : x.replace(/[()+]/g, '\\$&')) + '$') }); for (let i = 0; i < 2 && !await b.isVisible(); i++) await p.locator(`${donde} .otras:visible`).tap(); await b.tap(); };
  const terminado = async p => /terminado/.test(await p.textContent('#saludo'));
  const progreso = async p => { await p.tap('#ir-progreso'); await p.waitForTimeout(120); const t = []; for (const b of await p.locator('.pestanas button').all()) { await b.tap(); t.push(await p.innerText('#graficos .vista')); const dia = p.locator('.tira .columnas:not([inert]) button:not(:disabled)').first(); if (await dia.count()) { const modo = () => p.innerText('.titulo .enlace'), m = await modo(); await dia.tap(); ok(await modo() !== m, 'pulsar el gráfico no cambia entre número y porcentaje'); await p.locator('.tira .columnas:not([inert]) button:not(:disabled)').first().tap(); ok(await modo() === m, 'el gráfico no vuelve al modo de antes'); } await foto(p, '9-progreso-' + t.length); ok(!/NaN|undefined/.test(t.at(-1)) && await p.evaluate(() => document.documentElement.scrollWidth <= 360), 'progreso ' + t.length); } await p.tap('#ir-temario'); await p.waitForSelector('.categoria'); await p.waitForTimeout(150); t.push(await p.innerText('#temario-lista')); await p.tap('#ir-estudiar'); return t; };
  const todas = c => c.variantes.flatMap(v => [v, ...(v.otros || []), ...(v.reves?.enunciado ? [v.reves] : [])]); // con todos sus juegos de datos y sus preguntas del revés
  const eventos = p => p.evaluate(() => Envio.eventos());
  const pend = async p => (await eventos(p)).filter(e => !e.enviado).length;
  const escribe = async (p, f) => { for (const x of f.split(' ').flatMap(t => /^\d+$/.test(t) ? [...t] : [t])) await tecla(p, '#teclado', x); };
  const concepto = async p => { const e = await p.textContent('#enunciado'); return banco.conceptos.find(c => todas(c).some(v => new RegExp('^' + v.enunciado.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '.+?') + '$').test(e))); };
  // Borrador: calcula sin letras, con letras, despejando y con el teclado físico, y no juzga nada.
  let probado = false;
  const borrador = async (p, boton, nombre) => {
    const t = async f => { for (const x of f.split(' ')) await tecla(p, '#b-teclado', x); };
    const e = await p.textContent(boton === '#ex-borrador' ? '#ex-enunciado' : '#enunciado');
    await p.tap(boton); await p.waitForSelector('#borrador[open]');
    ok(await p.textContent('#b-enunciado') === e && await p.locator('#b-lienzo button').count() === 0, 'borrador en blanco con el enunciado');
    await foto(p, nombre + '-1');
    await t('Listo'); ok(await p.textContent('#b-aviso') !== '', 'vacío avisa: ' + await p.textContent('#b-aviso'));
    await t('1 2 × 2 , 5 Listo'); ok(/= 30/.test(await p.innerText('#b-lineas')), 'cuenta sin letras');
    await t('U = R × I'); await foto(p, nombre + '-2'); await t('Listo'); await p.fill('#b-campos [name=U]', '24'); await p.fill('#b-campos [name=R]', '1,5'); await foto(p, nombre + '-3');
    await p.tap('#b-datos [type=submit]'); ok(/I = 16/.test(await p.innerText('#b-lineas')), 'despeja sola: ' + (await p.innerText('#b-lineas')).replace(/\n/g, ' '));
    await p.locator('#b-lineas button').nth(1).tap(); await p.keyboard.type('/4'); await t('Listo'); ok(await p.locator('#b-lineas > div').count() === 3 && /= 4$/.test((await p.innerText('#b-lineas')).trim()), 'usa el resultado anterior y el teclado físico');
    await foto(p, nombre + '-4');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= 360 && document.querySelector('#borrador').scrollHeight <= 721), 'borrador cabe');
    ok(!/correct|bien|mal\b/i.test((await p.innerText('#borrador')).replace(e, '')), 'no juzga');
    await p.tap('#b-cerrar'); ok(!(await p.isVisible('#borrador')) && (await eventos(p)).filter(x => x.tipo === 'borrador').length >= 3, 'cierra y queda registrado');
    await p.tap(boton); ok(await p.locator('#b-lineas > div').count() === 3, 'al volver a abrir sigue ahí'); await p.tap('#b-cerrar');
  };
  // Contesta la pregunta en pantalla. modo: bien, mal o duda.
  const contesta = async (p, modo, sufijo) => {
    const c = await concepto(p), info = await p.evaluate(() => document.querySelector('#figura').childElementCount);
    const cu = await p.innerText('#cuenta'); ok(/^(Pregunta|Repetición) (\d+) de (\d+)/.test(cu) && +RegExp.$2 <= +RegExp.$3, 'contador: ' + cu.replace(/\n/g, ' · '));
    if (/Repetición 1 de/.test(cu)) await foto(p, 'r-repeticion');
    if (sufijo) await foto(p, sufijo + '-1-enunciado');
    const leccion = await p.isVisible('#paso-leccion');
    if (leccion) { lecciones.push(c.id); await foto(p, 'l-' + c.id); ok(!(await p.isVisible('#enunciado')) && !/[{}]|undefined|NaN/.test(await p.innerText('#leccion')), 'lección: ' + c.id); await p.tap('#tapar'); if (c.formula) ok((await p.locator('#lienzo button').count()) === 0, 'lienzo vacío tras la lección'); }
    else if (c.tras) { if (await p.isVisible('#paso-eleccion')) { ok(todas(c).some(v => v.cuenta) && !(await p.isVisible('#no-la-se')), 'de cálculo, deja elegir fórmula: ' + c.id); await p.tap('#con-opciones'); } ok(await p.isVisible('#paso-opciones') && await p.isVisible('#abrir-borrador') && await p.textContent('#pista') === 'Nivel examen', 'nivel examen directo: ' + c.id); if (!probado) { probado = true; await borrador(p, '#abrir-borrador', 'b-repaso'); } }
    else if (await p.isVisible('#paso-eleccion')) await p.tap(c.formula ? '#con-formula' : '#con-opciones');
    else ok(!c.formula && await p.isVisible('#paso-opciones'), 'el enunciado ya nombra las respuestas: ' + c.id);
    if (leccion && !c.formula && await p.isVisible('#paso-eleccion')) await p.tap('#con-opciones');
    if (leccion && !c.formula) ok(await p.isVisible('#enunciado') && (await p.isVisible('#paso-escribir') || await p.isVisible('#paso-opciones')), 'tras la ficha se contesta: ' + c.id);
    if (!leccion && noSe && c.formula) { noSe = false; await p.tap('#no-la-se'); ok(await p.isVisible('#paso-leccion'), 'no me la sé'); await p.tap('#tapar'); }
    if (c.formula) {
      const mala = c.errores?.[0];
      const porPasos = modo !== 'mal' && c.pasos && c.id !== 'resistencias-paralelo';
      if (porPasos) { await escribe(p, c.pasos[0][1]); await p.tap('#otro-paso'); await escribe(p, c.pasos[1][1]); ok(await p.locator('#pasos button').count() === 1, 'paso apuntado'); await foto(p, 'p-' + c.id); }
      else await escribe(p, modo === 'mal' && mala ? mala.formula : c.id === 'resistencia-conductor' ? c.formula.replace('S', 's') : c.formula);
      if (sufijo) await foto(p, sufijo + '-2-formula');
      ok(await p.evaluate(() => document.documentElement.scrollHeight <= 720 + document.querySelector('#pasos').offsetHeight + 60 * !!document.querySelector('#pasos').offsetHeight && document.documentElement.scrollWidth <= 360), 'teclado cabe: ' + c.id + ' ' + await p.evaluate(() => document.documentElement.scrollHeight));
      await escribe(p, 'Listo');
      if (c.id === 'resistencia-conductor' && modo !== 'mal') { ok(/cambiado/.test(await p.textContent('#pista')), 'cambia la s por la S y lo dice'); await foto(p, 'u-4'); }
      // U = R2 × I e I = E ÷ (R1 + R2): aquí basta con cambiar la I, no hay que despejar.
      if (porPasos && c.id === 'divisor-tension') {
        await p.locator('#union [data-v="I"]').last().tap(); await p.locator('#union .u-cambio').first().tap(); await p.waitForTimeout(600); ok(await p.locator('#union .u-ec').count() === 1, 'divisor: queda una sola fórmula');
        await p.locator('#union .fuerte').tap(); ok(await p.locator('#datos input').count() === 3, 'divisor: pide los tres datos'); await foto(p, 'u-divisor');
      } else if (porPasos && c.tipo === 'calculo') {
        const pieza = (v, n = 0) => p.locator(`#union [data-v="${v}"]`).nth(n), usa = t => p.locator('#union .u-ops button').filter({ hasText: new RegExp('^\\' + t + ' ') }).tap(), pon = () => p.locator('#union .fuerte').tap();
        ok(await p.isVisible('#paso-unir') && !(await p.isVisible('#paso-datos')) && await p.locator('#union .u-ec').count() === 2, 'pide unirlas, tal como las escribió'); await foto(p, 'u-1');
        await p.tap('#sin-unir'); ok(await p.isVisible('#paso-datos') && await p.locator('#datos input').count() === 3, 'se puede seguir sin unirlas'); await p.tap('#volver'); await p.tap('#cambiar-formulas'); await escribe(p, 'Listo'); ok(await p.isVisible('#paso-unir'), 'vuelve a unir');
        // P = U × I y U = R × I: despeja I él, con la operación que elija, y la cambia en la otra.
        await pieza('R').tap(); await foto(p, 'u-2'); ok(await p.locator('#union .u-ops button').count() === 6 && !/bien|mal|error|correct/i.test(await p.innerText('#union')), 'deja elegir la operación y no dice nada');
        await usa('÷'); ok(/^I/.test(await p.locator('#union .u-ec').nth(1).innerText()) && !/bien|mal|error|correct/i.test(await p.innerText('#union')), 'hace lo que él dice, aunque esté mal, sin avisar'); await p.locator('#union button', { hasText: 'Deshacer' }).tap();
        await pieza('I').tap(); const cambia = p.locator('#union .u-cambio'); await cambia.tap(); await p.waitForTimeout(600); ok(await p.locator('#union .u-ec').count() === 1, 'queda una sola fórmula'); await foto(p, 'u-5');
        await pon(); ok(/R tiene que quedar sola/.test(await p.innerText('#union')), 'sin despejar no calcula');
        await pieza('R').tap(); await usa('×'); await pieza('P').tap(); await usa('÷'); await p.waitForTimeout(500); await foto(p, 'u-6'); await pon();
        ok(await p.locator('#datos input').count() === 2, 'solo pide los datos del enunciado'); await foto(p, 'u-3');
      }
    }
    if (c.tipo === 'calculo') {
      const e = await p.textContent('#enunciado');
      for (const i of await p.locator('#datos input').all()) {
        const k = await i.getAttribute('name'), v = c.vars[k];
        if (!v) continue;
        const lista = v.valores || [...new Set(c.casos.map(x => x[k]))];
        // Reconstruye el dato a partir del enunciado.
        const val = todas(c).map(x => { const ks = []; const re = new RegExp('^' + x.enunciado.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{([^}]+)\}/g, (_, a) => { ks.push(a); return '(.+?)'; }) + '$'); const m = e.match(re); return m && m[ks.indexOf(k) + 1]; }).find(Boolean);
        ok(lista.some(x => x.toLocaleString('es-ES', { maximumFractionDigits: 4 }) === val), 'dato leído ' + k + '=' + val);
        await i.fill(String(parseFloat(val.replace(',', '.')) * (v.factor || 1)).replace('.', ','));
      }
      await p.tap('button:text-is("Calcular"):visible');
      if (sufijo) await foto(p, sufijo + '-3-resultado');
    } else if (await p.isVisible('#paso-escribir')) {
      const e = await p.textContent('#enunciado');
      if (c.id === 'codigo-colores') {
        const col = await p.evaluate(() => Preguntas.COLORES);
        const fig = await p.evaluate(() => [...document.querySelectorAll('#figura rect')].map(r => r.getAttribute('fill')));
        const b = fig.map(f => col.findIndex(c => c[1] === f)).filter(n => n >= 0);
        if (await p.isVisible('#colores')) {
          const m = e.match(/([\d.,]+) (k|M)?Ω/), v = Math.round(parseFloat(m[1].replace('.', '').replace(',', '.')) * ({ k: 1e3, M: 1e6 }[m[2]] || 1)), t = String(v);
          await foto(p, 'e-bandas');
          for (const n of [+t[0], +t[1], t.length - 2]) await p.tap(`#colores [aria-label="${col[n][0]}"]`);
        } else {
          const v = (10 * b[0] + b[1]) * 10 ** b[2], [u, d] = v >= 1e6 ? ['MΩ', 1e6] : v >= 1e3 ? ['kΩ', 1e3] : ['Ω', 1];
          await p.fill('#hueco input', String(v / d).replace('.', ',')); ok(!(await p.isVisible('#confianza')), 'pide la unidad'); await p.locator('.trio button', { hasText: new RegExp('^' + u + '$') }).tap(); await foto(p, 'e-ohmios');
        }
      } else if (c.generador) {
        const bin = e.match(/[01]{4} [01]{4}/), dec = e.match(/ decimal (\d+)/), hex = e.match(/hexadecimal ([0-9A-F]{2})\./);
        await p.fill('#hueco input', bin ? parseInt(bin[0].replace(' ', ''), 2).toString(16) : dec ? (+dec[1]).toString(16) : parseInt(hex[1], 16).toString(2)); await foto(p, 'e-hex');
      } else {
        const v = todas(c).find(v => v.enunciado === e);
        await p.fill('#hueco input', modo === 'mal' ? v.falsas[0]?.t || '999' : String(v.escribe.valor ?? v.correcta).replace('.', ',')); if (c.id === 'conductividad-cobre') await foto(p, 'e-numero');
      }
      ok(await p.evaluate(() => document.documentElement.scrollHeight <= 720), 'escribir cabe: ' + c.id);
    } else {
      const bs = await p.locator('#opciones button').all();
      { const e = await p.textContent('#enunciado'), w = todas(c).find(v => v.enunciado === e); ok(bs.length === (w?.falsas ? Math.min(3, 1 + w.falsas.length) : 3), 'opciones: ' + c.id); }
      const textos = await Promise.all(bs.map(b => b.textContent()));
      let i;
      if (c.generador) i = null; else { const e = await p.textContent('#enunciado'); i = textos.indexOf(todas(c).find(v => v.enunciado === e)?.correcta || c.correcta); }
      if (!c.generador && modo === 'mal') i = (i + 1) % bs.length;
      await bs[i ?? 0].tap();
      if (sufijo) await foto(p, sufijo + '-3-opciones');
    }
    await p.tap(modo === 'duda' ? '#dudo' : '#seguro');
    await p.waitForTimeout(80);
    await foto(p, (modo === 'bien' ? 'x-' : modo + '-') + c.id);
    const seguroBien = await p.textContent('#veredicto') === 'Correcto' || /^Correcto\. Vol/.test(await p.textContent('#veredicto'));
    ok(seguroBien === !(await p.isVisible('#correccion')) && !/[{}]|undefined|NaN/.test(await p.innerText('#correccion')), 'corrección a su medida: ' + c.id);
    if (await p.isVisible('#porque')) {
      if (await p.isVisible('#porque summary')) { await p.tap('#porque summary'); await p.fill('#motivo', 'No sé, ñ'); }
      if (await p.isVisible('#tapar-buena')) {
        ok(!(await p.isVisible('#siguiente')), 'antes de seguir la contesta él'); const e = await p.textContent('#enunciado'), v = todas(c).find(v => v.enunciado === e); await p.tap('#tapar-buena');
        ok(!(await p.isVisible('#correccion')) && !(await p.isVisible('.pareja')), 'la buena queda tapada'); await foto(p, 'copia-' + c.id);
        if (!v) await p.tap('#sin-copia');
        else { if (v.escribe) { await p.fill('#hueco input', 'zzz 9'); await p.tap('#comprobar'); ok(/^Todavía no/.test(await p.textContent('#veredicto')) && !(await p.isVisible('#siguiente')), 'copia mal'); await p.fill('#hueco input', String(v.escribe.valor ?? v.correcta).replace('.', ',')); await p.tap('#comprobar'); } else await p.locator('#opciones button').filter({ hasText: v.correcta }).first().tap(); ok(await p.textContent('#veredicto') === 'Eso es' && await p.isVisible('#siguiente'), 'copia bien'); }
      }
    }
    if (await p.isVisible('#ver')) await p.tap('#ver');
    await p.waitForTimeout(60);
    ok(modo === 'mal' || /^(Correcto|Eso es)/.test(await p.textContent('#veredicto')) || !!c.generador && !(await p.isVisible('#paso-escribir')), 'la buena vale: ' + c.id + ' / ' + await p.textContent('#enunciado'));
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= 360), 'sin desborde: ' + c.id);
    if (await p.isVisible('#pregunta')) ok(!/[{}]|undefined|NaN/.test(await p.innerText('#explicacion')), 'explicación completa: ' + c.id);
    return c;
  };

  let [c, p] = await abrir();
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  ok(/Faltan/.test(await p.textContent('#saludo')), 'sin clave avisa');
  ok(/no está conectado/.test(await p.innerText('#conexion')), 'inicio: sin conectar'); await foto(p, 's-sin-clave'); await p.locator('#conexion button').tap(); ok(await p.isVisible('#clave'), 'lleva a poner la clave');
  await p.tap('#ir-progreso'); await p.fill('#clave', 'mala'); await p.tap('text=Guardar clave'); await p.waitForTimeout(200);
  ok(/no vale/.test(await p.textContent('#aviso-clave')), 'clave mala avisada');
  await p.waitForFunction(() => /versión \d/.test(document.querySelector('#diagnostico').textContent), null, { timeout: 5000 }).catch(() => {});
  ok(/versión \d+, abierta en el navegador, .*registros guardados aquí/.test(await p.evaluate(() => document.querySelector('#diagnostico').textContent)), 'diagnóstico sin clave: ' + await p.evaluate(() => document.querySelector('#diagnostico').textContent));
  await p.fill('#clave', '“una frase cualquiera…”'); await p.tap('text=Guardar clave'); await p.waitForTimeout(100); ok(/no parece la clave/.test(await p.textContent('#aviso-clave')), 'texto que no es la clave');
  await p.fill('#clave', 'buena'); await p.tap('text=Guardar clave'); await p.waitForTimeout(600);
  // Si se pierde la clave guardada, se repone sola con la copia; sin copia, avisa de que las respuestas siguen ahí.
  await p.evaluate(() => Envio.ponerAjuste('clave', '')); await p.reload(); await p.waitForSelector('#inicio:visible'); await p.waitForFunction(async () => await Envio.ajuste('clave') === 'buena'); await p.waitForTimeout(400);
  ok((await eventos(p)).some(e => e.tipo === 'apertura' && e.clave === 'repuesta') && /compartido/.test(await p.innerText('#conexion')), 'la clave se repone sola');
  await p.tap('#ir-estudiar'); ok(TODO || /7 temas/.test(await plan(p)), 'banco descargado: ' + await plan(p)); await foto(p, '0-inicio');
  await c.close(); s.closeAllConnections(); s.close();

  // Sin conexión y con el servidor apagado: sesión entera.
  const seguirSin = async () => { const c = await chromium.launchPersistentContext(dir, { viewport: { width: 360, height: 720 }, offline: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: 'Europe/Madrid' }); const p = llana(c.pages()[0]); p.on('pageerror', e => ok(false, 'pageerror ' + e.message)); p.setDefaultTimeout(4000); await p.goto(`http://localhost:${PUERTO}/`); await p.waitForSelector('#empezar:visible'); return [c, p]; };
  [c, p] = await seguirSin();
  { const t = await plan(p); ok(TODO || /7 temas/.test(t), 'abre sin conexión con las preguntas: ' + t); }
  // Prueba de nivel: sin conexión, con pausa y cierre a medias, y sin tocar el repaso.
  if (banco.examen && !TODO) {
    const ex = banco.examen, antes = await plan(p), ancho = () => p.evaluate(() => document.documentElement.scrollWidth <= 360);
    await prueba(p);
    const vistas = [], cual = async () => { const e = await p.textContent('#ex-enunciado'); return ex.preguntas.find(x => x.enunciado === e); };
    const toca = async t => p.locator('#ex-opciones button').filter({ has: p.locator('span', { hasText: new RegExp('^' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }) }).tap();
    let alta = 0;
    for (let i = 0; i < 40; i++) {
      const x = await cual(); vistas.push(x.id);
      ok(await p.textContent('#ex-cuenta') === `Pregunta ${i + 1} de 40` && await p.locator('#ex-opciones button').count() === 4 && await ancho(), 'prueba: ' + x.id);
      alta = Math.max(alta, await p.evaluate(() => document.documentElement.scrollHeight));
      if (x.figura || i < 2) await foto(p, 'n-' + x.id);
      if (x.figura && !probado) { probado = true; await borrador(p, '#ex-borrador', 'b-examen'); ok((await cual()).id === x.id, 'sigue en la misma'); }
      if (i === 5) { /* en blanco */ } else if (i % 10 === 1) { await toca('No lo sé'); ok(await p.isDisabled('#ex-duda'), 'no lo sé no lleva duda'); }
      else { await toca(x.opciones[i % 10 === 2 ? 1 : 0].t); if (i % 10 === 3) await p.tap('#ex-duda'); if (i === 3) await foto(p, 'n-elegida'); }
      ok(!/[✓✗]/.test(await p.innerText('#examen')), 'sin corregir');
      if (i === 12) {
        await p.tap('#ex-pausa'); await p.waitForSelector('#inicio:visible'); await p.tap('#ir-progreso'); await p.waitForTimeout(150); ok(/12 de 40/.test(await p.textContent('#prueba-nota')), 'pausa: ' + await p.textContent('#prueba-nota')); await foto(p, 'n-pausa'); await p.tap('#ir-estudiar'); await p.waitForTimeout(100);
        ok(await plan(p) === antes, 'la prueba no cambia lo que toca hoy');
        await c.close(); [c, p] = await seguirSin(); await prueba(p);
        ok((await cual()).id === vistas[5], 'al volver, va a la que quedó en blanco'); await p.tap('#ex-todas'); await foto(p, 'n-entrega'); await p.locator('#casillas button').nth(12).tap();
        ok((await cual()).id === x.id && await p.locator('#ex-opciones [aria-pressed=true]').count() === 1, 'mismo orden y respuesta guardada tras cerrar');
      }
      await p.tap('#ex-despues');
    }
    console.log('   pantalla más alta', alta);
    ok(new Set(vistas).size === 40 && /Queda 1 sin/.test(await p.textContent('#entrega-nota')), 'entrega: ' + await p.textContent('#entrega-nota'));
    await p.tap('#ex-seguir'); ok((await cual()).id === vistas[5], 'ir a la que falta'); await p.tap('#ex-antes'); ok((await cual()).id === vistas[4], 'anterior'); await p.tap('#ex-todas');
    await p.tap('#ex-entregar'); await p.waitForSelector('#nota:visible');
    ok(await p.textContent('#nota-titulo') === '31 de 40 acertadas' && /27 bien y seguro.*4 bien con dudas.*4 mal.*5 no lo sé/s.test(await p.innerText('#nota-resumen')), 'resultado: ' + (await p.innerText('#nota-resumen')).replace(/\n/g, ' '));
    await foto(p, 'n-nota');
    ok(await p.locator('#nota-bloques .bloque').count() === 7 && await p.locator('#nota-lista details').count() === 40, 'por bloques y corrección');
    for (const d of await p.locator('#nota-lista summary').all()) await d.evaluate(e => e.click());
    await p.waitForTimeout(100); ok(await p.locator('#nota-lista .ok').count() === 40 && await p.locator('#nota-lista .no').count() === 4 && await ancho() && !/undefined|NaN/.test(await p.innerText('#nota')), 'corrección completa'); await foto(p, 'n-correccion');
    await p.tap('#nota-volver'); await p.waitForSelector('#progreso:visible'); await p.waitForTimeout(150); ok(/Ver el resultado/.test(await p.textContent('#ir-prueba')), 'el resultado queda en Progreso'); await p.tap('#ir-estudiar'); await p.waitForSelector('#inicio:visible'); ok(!(await p.isVisible('#ir-prueba')) && await plan(p) === antes, 'tras entregar, el día sigue igual'); await foto(p, 'n-inicio');
  { const [, a, t] = await progreso(p); ok(/Todavía no hay respuestas/.test(a) && t.startsWith(`0 de ${total} `), 'el progreso no la cuenta: ' + a + t.slice(0, 60)); }
  }
  if (TODO) { await p.evaluate(async () => { for (const d of [3, 2]) await Envio.guardar('respuesta', { pregunta: 'semilla', modo: 'opciones', acierto: true, seguro: true, enunciado: 'x' + d, hora: new Date(Date.now() - d * 864e5).toISOString() }); }); await p.reload(); await p.waitForSelector('#empezar:visible'); }
  await p.tap('#empezar'); await p.waitForSelector('#pregunta:visible');
  const sesion = async modos => {
    const orden = [];
    for (let k = 0; await p.isVisible('#pregunta') && k < 40; k++) {
      orden.push((await contesta(p, modos[k] || 'bien', modos.foto === k ? 'a' : '')).id);
      if (modos.retira === k) { await p.tap('#mala'); await p.fill('#aviso-texto', 'prueba'); await p.tap('text=Enviar aviso'); await p.waitForSelector('#aviso-nuevo', { state: 'hidden' }); await p.tap('#siguiente'); } else await p.tap('#siguiente');
      await p.waitForTimeout(30);
    }
    await foto(p, '8-cierre'); await p.tap('#comentario summary'); await p.fill('#atasco', 'nada'); await p.waitForTimeout(80);
    // Seguir pasa a la etapa siguiente sin volver al inicio.
    if (await p.isVisible('#pregunta')) return orden;
    const luego = /para luego/.test(await p.textContent('#cierre-seguir')); if (luego) await foto(p, '8-cierre-luego');
    if (luego || /^Seguir/.test(await p.textContent('#cierre-seguir'))) { await p.tap(luego ? '#cierre-salir' : '#cierre-seguir'); await p.waitForSelector('#pregunta:visible'); return [...orden, ...await sesion({})]; }
    await p.tap('#cierre-salir'); await p.waitForSelector('#inicio:visible'); return orden;
  };
  if (TODO) {
    const vistos = new Set(await sesion({}));
    while (!await terminado(p)) { await p.tap('#empezar'); await p.waitForSelector('#pregunta:visible'); (await sesion({})).forEach(x => vistos.add(x)); }
    ok(vistos.size === banco.conceptos.length, 'todos los conceptos: ' + vistos.size);
    const ev = (await eventos(p)).filter(e => e.tipo === 'respuesta' && e.pregunta !== 'semilla');
    ok(ev.every(e => e.acierto), 'todo acertado; fallos: ' + ev.filter(e => !e.acierto).map(e => e.pregunta + ' ' + e.elegida));
    ok(TODO !== 1 || ev.some(e => / ; /.test(e.formula)), 'pasos registrados');
    return c.close();
  }
  const orden = await sesion({ 0: 'mal', foto: 0 });
  await p.waitForTimeout(100); ok(lecciones.length === 7 && lecciones.filter(l => TOD.find(c => c.id === l).formula).length === 3 && orden.length > 13 && (await eventos(p)).filter(e => e.rato === 2).length >= 7 && (await eventos(p)).some(e => e.tipo === 'lectura' && e.caso === 'ficha') && (await eventos(p)).some(e => e.tipo === 'motivo'), 'primer día: 7 fichas, 3 de ellas fórmulas, y las enseñadas vuelven al final');
  ok(/terminado/.test(await p.textContent('#saludo')) && /\d+ de/.test(await p.textContent('#plan')), 'día terminado: ' + await p.textContent('#plan'));
  await p.tap('#empezar'); await p.waitForSelector('#resumen:visible'); await foto(p, '8-resumen'); ok(/7 temas nuevos/.test(await p.innerText('#resumen')) && /Mañana\n+\d+ repasos/.test(await p.innerText('#resumen')) && !/NaN|undefined/.test(await p.innerText('#resumen')), 'cómo ha ido el día: ' + (await p.innerText('#resumen')).replace(/\n+/g, ' ')); await p.tap('#resumen-volver');
  { const [, a, t] = await progreso(p); ok(/Todavía no hay/.test(a) && t.startsWith(`7 de ${total} `), 'progreso al día: ' + a.slice(0, 40) + t.slice(0, 40)); }
  const r = (await eventos(p)).filter(e => e.tipo === 'respuesta' && !e.repeticion).sort((a, b) => a.hora < b.hora ? -1 : 1);
  ok(r.length === 7 && r.every(e => e.ayuda) && r[0].acierto === false, 'respuestas registradas');
  for (const dias of [1, 2]) {
    await p.clock.setFixedTime(new Date(Date.now() + dias * 864e5)); await p.reload(); await p.waitForSelector('#empezar:visible');
    console.log('   día', dias + 1, await p.textContent('#plan'));
    noSe = dias === 2; await p.tap('#empezar'); await p.waitForSelector('#pregunta:visible'); await sesion(dias === 2 ? { retira: 1 } : {});
    console.log('   lecciones', lecciones.join(' '));
  }
  ok(new Set(lecciones).size === lecciones.length && lecciones.some(l => banco.conceptos.find(c => c.id === l).ficha), 'cada lección una vez, con datos');
  // «Estudiar más», con el día terminado.
  while (!await terminado(p)) { ok(!(await p.isVisible('#mas')), 'sin terminar no se ofrece'); await p.tap('#empezar'); await p.waitForSelector('#pregunta:visible'); await sesion({}); }
  for (const vez of [1, 2]) {
    const antes = (await eventos(p)).filter(e => e.extra && e.tipo === 'respuesta' && !e.repeticion).length;
    ok(/Estudiar más: 5 temas nuevos/.test(await p.textContent('#mas')) && /añaden unos \d+ repasos.*Mañana ya tienes \d+ repaso/.test(await p.textContent('#mas-nota')), await p.textContent('#mas-nota')); await foto(p, 'm-mas-' + vez);
    await p.tap('#mas'); await p.waitForSelector('#pregunta:visible'); await sesion({});
    ok((await eventos(p)).filter(e => e.extra && e.tipo === 'respuesta' && !e.repeticion && !e.libre).length === antes + 5 && !await terminado(p), 'tanda extra de 5, y queda para el segundo rato');
  }
  await progreso(p);
  const todos = await eventos(p);
  ok(todos.some(e => e.tipo === 'leccion' && e.motivo === 'no-me-la-se'), 'botón no me la sé registrado');
  ok(todos.filter(e => e.tipo === 'respuesta' && e.seDeduce && e.formulaBien === false).length === 1, 'fórmulas buenas dadas por buenas');
  await c.close();

  s = await servir(); corta = true;
  [c, p] = await abrir(); await p.waitForTimeout(700);
  await p.tap('#ir-progreso'); await p.tap('#tecnico summary'); await p.tap('#enviar-ya'); await p.waitForTimeout(700);
  const mios = await eventos(p), ids = Object.values(subidos).flatMap(x => x.eventos.map(e => e.id));
  ok(await pend(p) === 0 && new Set(ids).size === ids.length && ids.length === mios.length, 'todo enviado una vez, incluso con corte: ' + ids.length);
  ok(/aviso/.test(JSON.stringify(mios.map(e => e.tipo))) , 'pregunta retirada registrada');
  await c.close();
  // Segundo dispositivo: ve lo hecho en el primero.
  [c, p] = await abrir(fs.mkdtempSync(path.join(os.tmpdir(), 'perfil-')));
  await p.tap('#ir-progreso'); await p.fill('#clave', 'buena'); retraso = 400; await p.tap('text=Guardar clave');
  await p.waitForFunction(() => /Trayendo lo que/.test(document.querySelector('#conexion').innerText));
  ok(await p.textContent('#saludo') === 'Trayendo tu avance' && !(await p.isVisible('#empezar')) && !(await p.isVisible('#mas')), 'mientras junta el avance no deja empezar: ' + await p.innerText('#conexion')); await foto(p, 's-trayendo');
  await p.waitForFunction(() => /Avance compartido/.test(document.querySelector('#conexion').innerText)); retraso = 0;
  ok((await eventos(p)).filter(e => e.dispositivo).length === mios.length, 'el otro dispositivo sabe lo ya estudiado');
  // Los dos abiertos a la vez: lo mismo en pantalla, y lo que se hace en uno llega al otro.
  const [c1, p1] = await abrir(); await p1.waitForFunction(() => /Avance compartido/.test(document.querySelector('#conexion').innerText));
  const resumen = async x => (await progreso(x)).slice(1).join() + await plan(x);
  ok(await resumen(p) === await resumen(p1), 'mismo avance en los dos'); await foto(p, 's-segundo');
  const n0 = (await eventos(p)).length; conflicto = 1;
  for (const [de, a, quien] of [[p, p1, 'del segundo al primero'], [p1, p, 'del primero al segundo']]) {
    await de.evaluate(id => Envio.guardar('respuesta', { pregunta: id, modo: 'opciones', acierto: true, seguro: true, enunciado: 'z', libre: false }), banco.conceptos[quien[4] === 's' ? 60 : 61].id);
    await de.locator('#conexion button').tap(); await de.waitForTimeout(1500); await a.locator('#conexion button').tap(); await a.waitForTimeout(400);
    ok(await resumen(p) === await resumen(p1), quien);
  }
  ok((await eventos(p)).length >= n0 + 2 && await pend(p) === 0 && await pend(p1) === 0, 'nada perdido ni pendiente, con un choque al guardar');
  await c1.close();
  await c.close(); s.closeAllConnections(); s.close();
})().catch(e => { console.log(e); process.exitCode = 1; }).finally(() => setTimeout(() => process.exit(), 300));
