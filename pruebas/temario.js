// Uso: node pruebas/temario.js ruta/a/preguntas.json [carpeta de capturas]. El temario y los temas por pasos dentro del día.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const A = path.join(__dirname, '..'), CAP = process.argv[3], banco = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/\u00a0/g, ' '));
const M = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
const ok = (c, m) => { console.log(c ? 'ok ' : 'MAL', m); if (!c) process.exitCode = 1; };
// Cuándo entra un tema por pasos.
require('../explica.js');
{
  const D = 864e5, hoy = new Date(2027, 0, 20, 10), h = (d, m = 0) => new Date(+hoy + d * D + m * 6e4).toISOString(), libre = { atasco: false, cabe: true }, toca = (ev, x = {}) => Explica.pasosDeHoy(banco, ev, hoy, { ...libre, ...x });
  const rs = banco.mapas.flatMap(m => m.partes.map(id => banco.recorridos.find(r => r.id === id))).filter(r => r.encargo);
  const empieza = (r, d, n = r.pasos.length) => r.pasos.slice(0, n).map((p, i) => ({ id: r.id + i, tipo: 'respuesta', pregunta: p.pregunta, hora: h(d, i) })), escrito = (r, d, bien = true) => [{ id: 'a' + r.id, tipo: 'apunte', recorrido: r.id, texto: 'x', memoria: true, hora: h(d, 20) }, { id: 'v' + r.id, tipo: 'veredicto', apunte: 'a' + r.id, hora: h(d, 21), faltan: bien ? [] : r.pasos[0].ideas, estados: {}, dijo: {} }];
  const entero = (r, d, bien) => [...empieza(r, d), ...escrito(r, d, bien)], ids = (n, d, bien) => rs.slice(0, n).flatMap(r => entero(r, d, bien));
  ok(toca([])?.r === rs[0], 'sin nada hecho, el primero');
  ok(toca(ids(1, -3))?.r === rs[1], 'a los tres días, el siguiente'); ok(!toca(ids(1, -1)), 'al día siguiente no'); ok(toca(ids(1, -2))?.r === rs[1], 'a los dos días sí');
  ok(!toca(ids(1, -3), { cabe: false }), 'con el día lleno, no'); ok(toca(ids(1, -7), { cabe: false })?.r === rs[1], 'a la semana, aunque esté lleno'); ok(!toca(ids(1, -9), { atasco: true }), 'con atasco de repasos, nunca');
  // Aislamiento son tres partes: no se queda con los dos huecos del día.
  const dos = [...ids(3, -4, false), ...entero(rs[3], -3, false)]; ok(toca(ids(3, -3, false))?.r === rs[3], 'con uno sin aprender, entra otro'); ok(toca([...dos, ...entero(rs[4], -3, false)])?.r === rs[5], 'con tres sin aprender también, si cabe');
  { const q = Explica.deHoy(banco, dos, hoy).map(x => banco.mapas.find(m => m.partes.includes(x.r.id)).id); ok(q.length === 2 && new Set(q).size === 2, 'dos explicaciones al día, de conceptos distintos: ' + q); }
  ok(toca(empieza(rs[0], -1, 2))?.r === rs[0], 'el empezado se sigue al día siguiente');
  const medio = empieza(rs[0], -0.02, 2); ok(toca(medio, { cabe: false, atasco: true })?.r === rs[0], 'el empezado hoy sigue hasta acabarlo'); const hecho = toca(entero(rs[0], -0.02)); ok(hecho && !hecho.r && hecho.minutos === rs[0].minutos, 'acabado hoy, no entra otro y el día sigue descontándolo');
}
(async () => {
  const s = http.createServer((q, z) => { const f = q.url.split('?')[0]; try { const b = fs.readFileSync(A + (f === '/' ? '/index.html' : f)); z.setHeader('content-type', M[f === '/' ? 'html' : f.split('.').pop()]); z.end(b); } catch { z.statusCode = 404; z.end(); } });
  await new Promise(k => s.listen(8144, k));
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 360, height: 720 }, hasTouch: true, timezoneId: 'Europe/Madrid' }), p = await c.newPage();
  for (const m of ['textContent', 'innerText']) { const f = p[m].bind(p); p[m] = async (...a) => (await f(...a))?.replace(/\u00a0/g, ' '); }
  p.setDefaultTimeout(4000); p.on('pageerror', e => ok(false, 'pageerror ' + e.message));
  await p.goto('http://localhost:8144/'); await p.evaluate(x => Envio.ponerAjuste('banco', x), banco);
  // Quita de en medio el primer concepto: hecho hace tres días y con todo bien.
  await p.evaluate(async ([rs, D]) => { for (const r of rs) { const t = Date.now() - 3 * D; for (const x of r.pasos) await Envio.guardar('respuesta', { pregunta: x.pregunta, modo: 'opciones', variante: 0, enunciado: 'v', acierto: true, seguro: false, ayuda: true, recorrido: r.id, libre: false, repeticion: false, hora: new Date(t).toISOString() }); const e = await Envio.guardar('apunte', { recorrido: r.id, texto: 'x', memoria: true, hora: new Date(t + 6e4).toISOString() }); await Envio.guardar('veredicto', { recorrido: r.id, apunte: e.id, faltan: [], estados: {}, dijo: {}, citas: {} }); await Envio.guardar('visto', { apunte: e.id }); } }, [banco.recorridos.filter(r => banco.mapas[0].partes.includes(r.id) && r.encargo), 864e5]);
  const abre = async () => { await p.reload(); await p.waitForSelector('#camino:visible'); }, foto = async n => { ok(await p.evaluate(() => document.documentElement.scrollWidth <= 360) && !/undefined|NaN/.test(await p.innerText('body')), 'pantalla ' + n); if (CAP) await p.screenshot({ path: `${CAP}/${n}.png`, fullPage: true }); };
  const eventos = t => p.evaluate(async t => (await Envio.eventos()).filter(e => e.tipo === t), t), nuevos = async () => p.locator('#camino li').nth(2).innerText();
  await abre(); ok(/Impedancia, por pasos, y \d temas?, unos \d+ min/.test(await nuevos()), 'el día trae un tema por pasos: ' + (await nuevos()).replace(/\n/g, ' ')); await foto('t-inicio');
  // Temario: categorías, unidades y un tema.
  await p.tap('#ir-temario'); await p.waitForSelector('.categoria'); ok(await p.locator('.categoria').count() === banco.categorias.length && (await p.innerText('#temario-lista')).includes(`1 de ${banco.conceptos.filter(c => !c.tras).length} temas empezados`), 'categorías'); await foto('t-temario');
  await p.locator('.categoria').first().tap(); await p.waitForSelector('.unidades'); ok(await p.locator('.unidades section').count() === banco.categorias[0].unidades.length && await p.textContent('#temario-titulo') === banco.categorias[0].nombre, 'unidades'); await foto('t-unidades');
  const id = 'mejor-conductor', tema = banco.conceptos.find(x => x.id === id); await p.locator(`.temas button[aria-label^="${tema.nombre},"]`).tap(); ok(/Sin empezar/.test(await p.textContent('#tema-estado')) && !(await p.isVisible('#tema-pasos')), 'hoja del tema'); await foto('t-hoja');
  await p.tap('#tema-leer'); await p.waitForSelector('#tema-ficha svg'); ok((await eventos('leccion')).length === 0, 'leer la ficha no cuenta'); await foto('t-ficha');
  await p.tap('#tema-estudiar'); await p.waitForSelector('#paso-leccion:visible'); await p.tap('#tapar');
  const vistos = new Set();
  for (let i = 0; i < 8 && await p.isVisible('#pregunta'); i++) {
    const e = await p.textContent('#enunciado'), v = tema.variantes.find(v => v.enunciado === e); vistos.add(e); if (await p.isVisible('#hueco input')) await p.fill('#hueco input', String(v.escribe.valor ?? v.correcta).replace('.', ',')); else await p.locator('#opciones button').filter({ hasText: v.correcta }).first().tap();
    await p.tap('#seguro'); await p.tap('#siguiente'); await p.waitForTimeout(60); if (await p.isVisible('#paso-eleccion')) await p.tap('#con-opciones');
  }
  const suyas = (await eventos('respuesta')).filter(e => e.pregunta === id); ok(vistos.size === tema.variantes.length && suyas.filter(e => !e.repeticion && !e.libre).length === 1, `estudiado con ${vistos.size} enunciados y solo cuenta la primera respuesta`);
  await p.tap('#cierre-seguir'); await p.waitForSelector('#temario:visible'); await p.locator(`.temas button[aria-label^="${tema.nombre},"]`).tap(); ok(/En estudio/.test(await p.textContent('#tema-estado')) && /Practicarlo otra vez/.test(await p.textContent('#tema-estudiar')), 'vuelve al temario, ya en estudio'); await p.tap('#tema-cerrar');
  // Por pasos desde el temario: se empieza y se sale; el día lo recoge.
  await p.locator('.temas button', { hasText: 'por pasos' }).last().tap(); await p.tap('#tema-pasos'); await p.waitForSelector('#mapa:visible'); ok(await p.textContent('#mapa-titulo') === 'Factor de potencia' && !(await p.isVisible('#mapa-final')) && !(await p.isVisible('#mapa-fuera')), 'su propio mapa'); await foto('t-mapa');
  await p.locator('#mapa-partes button').first().tap(); await p.waitForSelector('#rec-paso:visible'); await p.locator('#rec-opciones button').first().tap(); await p.tap('#rec-seguir'); await p.tap('#rec-salir'); await p.waitForSelector('#mapa:visible');
  await p.tap('#mapa-volver'); await p.waitForSelector('#temario:visible'); await p.tap('#ir-estudiar'); await p.waitForSelector('#camino:visible'); ok(/Factor de potencia, por pasos/.test(await nuevos()), 'el que ha empezado él pasa a ser el de hoy');
  // Desde el inicio se acaba: pasos, texto y vuelta al inicio.
  await p.evaluate(async () => { const b = await Envio.ajuste('banco'); for (let v = 0; v < 9; v++) for (const c of Repaso.sesion(b, await Envio.eventos(), new Date(), 15).cola.filter(c => c.recorrido || c.id === 'resistencia-aislamiento')) await Envio.guardar('respuesta', { pregunta: c.id, modo: 'opciones', acierto: true, seguro: true, enunciado: 'r' + Math.random(), variante: 0, libre: false, repeticion: false }); }); await abre();
  await p.tap('#empezar'); await p.waitForSelector('#rec-paso:visible'); ok(await p.textContent('#rec-cuenta') === 'Paso 2 de 5', 'sigue por donde iba');
  for (let i = 1; i < 5; i++) { await p.locator('#rec-opciones button').first().tap(); await foto('t-paso-' + i); await p.tap('#rec-seguir'); await p.waitForTimeout(50); }
  await p.waitForSelector('#rec-escribir:visible'); await p.fill('#rec-texto', 'El cos fi es P entre S.'); await p.tap('#rec-listo'); await p.waitForSelector('#rec-espera:visible'); await p.tap('#espera-seguir'); await p.waitForSelector('#inicio:visible'); ok(!/por pasos/.test(await nuevos()), 'acabado, el día sigue con los temas sueltos: ' + (await nuevos()).replace(/\n/g, ' '));
  // Una pregunta por idea que faltó, sin contar dos veces para el repaso.
  await p.evaluate(async r => { const e = (await Envio.eventos()).find(e => e.tipo === 'apunte' && e.recorrido === r.id), t = r.pasos.flatMap(x => x.ideas), mal = r.pasos[0].ideas; await Envio.guardar('veredicto', { recorrido: r.id, apunte: e.id, faltan: mal, estados: Object.fromEntries(t.map(x => [x, mal.includes(x) ? 'falta' : 'bien'])), dijo: {}, citas: {} }); }, banco.recorridos.find(r => r.id === 'pasos-factor-potencia'));
  await abre(); await p.tap('#empezar'); await p.waitForSelector('#rec-correccion:visible'); await p.tap('#correccion-seguir'); await p.waitForSelector('#rec-hueco:visible'); ok(/3 preguntas cortas/.test(await p.textContent('#hueco-pregunta')), 'tres ideas, tres preguntas'); await p.tap('#hueco-pregunta');
  const q3 = new Set(); for (let i = 0; i < 3; i++) { await p.waitForSelector('#rec-opciones button:not([disabled])'); q3.add(await p.textContent('#rec-pregunta')); await p.locator('#rec-opciones button').first().tap(); await p.waitForSelector('#rec-explica details'); if (!i) await foto('t-hueco'); await p.waitForTimeout(60); await p.tap('#rec-seguir'); await p.waitForTimeout(60); }
  const hs = (await eventos('respuesta')).filter(e => e.hueco); ok(q3.size === 3 && hs.length === 3 && new Set(hs.map(e => e.idea)).size === 3 && hs.filter(e => !e.repeticion).length === 1, 'cada idea, su pregunta'); ok(await p.isVisible('#inicio'), 'y vuelve al inicio');
  // Practicar una categoría no cuenta.
  await p.tap('#ir-temario'); await p.locator('.categoria').first().tap(); const n = (await eventos('respuesta')).length; await p.locator('#temario-lista .suave').tap(); await p.waitForSelector('#pregunta:visible'); await p.tap('#salir'); await p.waitForSelector('#temario:visible'); ok(await p.isVisible('#nav') && (await eventos('respuesta')).length === n, 'practicar desde el temario y volver a él');
  // En el ordenador, dos columnas.
  await p.setViewportSize({ width: 1280, height: 800 }); await p.tap('#temario-volver'); await p.waitForSelector('.categoria'); ok(await p.evaluate(() => { const [a, b] = document.querySelectorAll('.categoria'); return a.getBoundingClientRect().top === b.getBoundingClientRect().top; }), 'dos columnas en el ordenador'); if (CAP) await p.screenshot({ path: CAP + '/t-ordenador.png' });
  await b.close(); s.closeAllConnections(); s.close();
})();
