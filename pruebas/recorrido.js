// Uso: node pruebas/recorrido.js ruta/a/preguntas.json [carpeta de capturas]. Un concepto por pasos entero, sin conexión.
// Empieza con la primera parte ya hecha en otra versión: tiene que seguir por lo nuevo sin perder nada.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const A = path.join(__dirname, '..'), CAP = process.argv[3], banco = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/\u00a0/g, ' ')), m = banco.mapas[0], [r, ...resto] = banco.recorridos = banco.recorridos.filter(x => m.partes.includes(x.id)), N = r.pasos.length;
const M = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
banco.mapas = [m];
const ok = (c, m) => { console.log(c ? 'ok ' : 'MAL', m); if (!c) process.exitCode = 1; };
(async () => {
  const s = http.createServer((q, z) => { const f = q.url.split('?')[0]; try { const b = fs.readFileSync(A + (f === '/' ? '/index.html' : f)); z.setHeader('content-type', M[f === '/' ? 'html' : f.split('.').pop()]); z.end(b); } catch { z.statusCode = 404; z.end(); } });
  await new Promise(k => s.listen(8140, k));
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 360, height: 720 }, hasTouch: true, timezoneId: 'Europe/Madrid' }), p = await c.newPage();
  for (const m of ['textContent', 'innerText']) { const f = p[m].bind(p); p[m] = async (...a) => (await f(...a))?.replace(/\u00a0/g, ' '); }
  p.setDefaultTimeout(4000); p.on('pageerror', e => ok(false, 'pageerror ' + e.message));
  await p.goto('http://localhost:8140/'); await p.waitForFunction(() => navigator.serviceWorker.controller);
  await p.evaluate(x => Envio.ponerAjuste('banco', x), banco);
  await c.setOffline(true); s.closeAllConnections(); s.close();
  const abre = async () => { await p.reload(); await p.waitForSelector('#camino:visible'); };
  const guiado = async () => { await p.tap('#ir-temario'); await p.locator('.categoria', { hasText: 'Instalaciones' }).tap(); await p.locator('.temas button', { hasText: 'Resistencia de aislamiento' }).tap(); await p.tap('#tema-pasos'); };
  const camino = async () => (await p.innerText('#camino')).replace(/, unos \d+ min/g, '').split(/\n+/), etapa = async i => (await p.locator('#camino li').nth(i).innerText()).replace(/, unos \d+ min/, '').split(/\n+/).at(-1), dia1 = async () => [await etapa(0), await etapa(2)].join();
  const compara = async (falta = []) => { await p.waitForSelector('#rec-espera:visible'); await p.tap('#espera-mio'); await p.waitForSelector('#rec-comparar:visible'); for (const f of falta) await p.locator('#rec-modelo button', { hasText: f }).tap(); };
  const foto = async n => { ok(await p.evaluate(() => document.documentElement.scrollWidth <= 360) && !/undefined|NaN/.test(await p.innerText('body')), 'pantalla ' + n); if (CAP) await p.screenshot({ path: `${CAP}/${n}.png`, fullPage: true }); };
  const eventos = t => p.evaluate(async t => (await Envio.eventos()).filter(e => e.tipo === t), t);
  const conc = id => banco.conceptos.find(x => x.id === id), total = m.datos.length + banco.recorridos.reduce((n, x) => n + x.pasos.length, 0);
  await p.evaluate(async r => { for (const x of r.pasos) await Envio.guardar('respuesta', { pregunta: x.pregunta, modo: 'opciones', variante: 0, enunciado: 'v13 ' + x.pregunta, acierto: true, seguro: false, ayuda: true, recorrido: r.id, libre: false, repeticion: false }); await Envio.guardar('apunte', { recorrido: r.id, texto: 'Lo que ya había escrito', puestas: [r.pasos[0].pregunta], faltan: r.pasos.slice(1).map(x => x.pregunta) }); }, r);
  const parte = i => p.locator('#mapa-partes .parte').nth(i), mapa = () => p.waitForSelector('#mapa:visible'), pasoVisible = () => p.waitForSelector('#rec-paso:visible');
  await abre(); const plan = await dia1(); await foto('g-inicio');
  await guiado(); await mapa(); await foto('g-mapa');
  ok(new RegExp(`${total} puntos preguntables, ${N} vistos`).test(await p.textContent('#mapa-resumen')) && /Hecha/.test(await parte(0).innerText()) && await p.isDisabled('#ir-final'), 'reconoce lo ya hecho');
  await parte(0).getByText('Mi explicación').tap(); await p.waitForSelector('#rec-correccion:visible'); ok(/ya había escrito/.test(await p.textContent('#rec-correccion-lista')) && /Falta la corrección de Gemini/.test(await p.innerText('#rec-correccion-lista')), 'conserva los apuntes y dice que falta corregirlos'); await foto('g-mia'); await p.tap('#rec-salir'); await mapa();
  await parte(0).locator('summary').first().tap(); await p.waitForSelector('#mapa-partes .explica svg:visible'); ok(await parte(0).locator('.explica svg').isVisible(), 'lo visto se puede releer'); ok(await parte(1).locator('summary').count() === 0, 'lo nuevo no se enseña antes');
  for (const [k, x] of resto.entries()) {
    await parte(k + 1).locator('button').tap(); await pasoVisible();
    for (let i = 0; i < x.pasos.length; i++) {
      if (k === 0 && i === 1) { await p.tap('#rec-salir'); await mapa(); await abre(); await guiado(); await mapa(); ok(/Llevas 1 de/.test(await parte(1).innerText()), 'se puede salir a medias'); await parte(1).getByText('Seguir esta parte').tap(); await pasoVisible(); }
      await p.waitForFunction(t => document.querySelector('#rec-cuenta').textContent === t, `Paso ${i + 1} de ${x.pasos.length}`);
      const v = conc(x.pasos[i].pregunta).variantes[0]; ok(await p.textContent('#rec-pregunta') === v.enunciado && !(await p.innerText('#rec-explica')), 'contesta antes: ' + x.pasos[i].nombre);
      await p.locator('#rec-opciones button', { hasText: i === 1 ? 'No lo sé' : v.correcta }).first().tap(); ok(await p.isVisible('#rec-explica svg'), 'explica'); await foto(`g-${k + 2}-${i + 1}`);
      await p.tap('#rec-seguir');
    }
    if (x.encargo) { await p.waitForSelector('#rec-escribir:visible'); if (!k) { await p.fill('#rec-texto', 'A medias'); await p.waitForTimeout(50); await abre(); await guiado(); await mapa(); await parte(1).locator('button').tap(); await p.waitForSelector('#rec-escribir:visible'); ok(await p.inputValue('#rec-texto') === 'A medias', 'lo escrito sigue tras cerrar la app'); }
      await p.fill('#rec-texto', 'Mis palabras'); await p.tap('#rec-escribir [type=submit]'); await p.waitForSelector('#rec-espera:visible'); if (!k) { ok(/Sin conexión no se puede corregir/.test(await p.textContent('#espera-texto')), 'sin conexión lo dice'); await foto('g-espera'); } await compara(); await p.locator('#rec-modelo button').first().tap(); if (!k) await foto('g-comparar');
      await p.tap('#rec-guardar');
      if (!k) { await mapa(); const [a] = await eventos('marca'); ok(a.sinIdeas.length === 1, 'guarda solo lo que faltó'); ok(/Queda una parte por explicar bien. Vuelve el/.test(await parte(1).innerText()), 'dice cuándo vuelve'); } }
    await mapa();
  }
  ok(/Hecha/.test(await parte(3).innerText()) && !(await p.isDisabled('#ir-final')), 'se abren las preguntas finales'); await foto('g-mapa2');
  // Finales: una mal, una con dudas, una sin saber y el resto bien; con salida a medias.
  await p.tap('#ir-final'); await pasoVisible(); const F = m.final.length, malas = [];
  for (let i = 0; i < F; i++) {
    if (i === 4) { await p.tap('#rec-salir'); await mapa(); await p.tap('#ir-final'); await pasoVisible(); }
    await p.waitForFunction(t => document.querySelector('#rec-cuenta').textContent === t, `Pregunta ${i + 1} de ${F}`);
    const e = await p.textContent('#rec-pregunta'), x = m.final.map(conc).find(x => x.variantes[0].enunciado === e), t = i === 0 ? x.variantes[0].falsas[0].t : i === 2 ? 'No lo sé' : x.variantes[0].correcta;
    if (i < 3) malas.push(x.id);
    await p.locator('#rec-opciones button').filter({ has: p.getByText(t, { exact: true }) }).tap();
    if (i !== 2) { ok(!(await p.innerText('#rec-explica')), 'pide si está seguro'); await p.tap(i === 1 ? '#rec-dudo' : '#rec-seguro'); }
    await p.waitForSelector('#rec-seguir:visible'); await foto('g-f' + (i + 1)); await p.waitForTimeout(40); await p.tap('#rec-seguir');
  }
  await mapa(); const fin = await p.innerText('#mapa-final'); ok(new RegExp(`${F - 3} de ${F} bien y seguro, 1 con dudas, 2 mal`).test(fin) && malas.every(id => fin.includes(conc(id).nombre)), 'resultado y pasos nuevos'); await foto('g-fin');
  await p.tap('#ir-final'); await pasoVisible(); { const e = await p.textContent('#rec-pregunta'); ok(m.final.some(id => conc(id).variantes[1].enunciado === e), 'segunda vuelta con otros enunciados'); } await p.tap('#rec-salir'); await mapa();
  await p.tap('#mapa-volver'); await p.waitForSelector('#temario:visible'); await p.tap('#ir-estudiar'); await p.waitForSelector('#inicio:visible'); ok((await dia1()).split(',')[0] === plan.split(',')[0] && /^[3-7] temas/.test(await etapa(2)), 'los repasos no cambian, y tres partes en un día no se quedan sin temas sueltos: ' + await etapa(2));
  // Al día siguiente están en los repasos, con otro enunciado.
  await p.evaluate(async () => { for (const e of await Envio.eventos()) await new Promise(k => { const q = indexedDB.open('app-estudio', 1); q.onsuccess = () => { const t = q.result.transaction('eventos', 'readwrite'); t.objectStore('eventos').put({ ...e, hora: new Date(new Date(e.hora) - 864e5).toISOString() }); t.oncomplete = k; }; }); });
  await abre(); const toca = total - m.datos.length + 3; ok(await etapa(0) === `${toca} preguntas`, 'vuelven mañana: ' + await etapa(0));
  await p.tap('#empezar'); await p.waitForSelector('#pregunta:visible'); const e = await p.textContent('#enunciado'); ok(await p.textContent('#pista') === '' && !(await eventos('respuesta')).some(x => x.enunciado === e), 'sale como repaso, con otro enunciado');
  const w = banco.conceptos.flatMap(x => x.variantes.flatMap(v => [v, ...(v.otros || [])])).find(v => v.enunciado === e); if (await p.isVisible('#con-opciones')) await p.tap('#con-opciones'); await p.locator('#opciones button').filter({ hasText: w.correcta }).first().tap(); await p.tap('#seguro'); await p.waitForTimeout(80); ok(!(await p.isVisible('#explicacion')) && !(await p.isVisible('#correccion')), 'bien y seguro: sin explicación'); await p.tap('#ver'); await p.waitForSelector('#explicacion svg'); await foto('g-repaso');
  await p.tap('#salir'); await p.waitForSelector('#inicio:visible'); await p.tap('#ir-temario'); await p.waitForSelector('.categoria'); ok(new RegExp(`de ${banco.conceptos.filter(x => x.tras && !x.recorrido).length} abiertas`).test(await p.innerText('#temario-lista')), 'no se mezclan con nivel examen');
  await p.tap('#ir-estudiar');
  // Lo que faltó se ve primero como hueco: el porqué, y luego una pregunta corta.
  const estado = id => p.evaluate(async r => { const s = Explica.estado(r, await Envio.eventos()); return { fase: s.fase, n: s.partes.size, sabida: s.sabida, dias: s.toca && Math.round((s.toca - new Date().setHours(0, 0, 0, 0)) / 864e5) }; }, banco.recorridos.find(x => x.id === id)), es = async (id, x) => ok(JSON.stringify(await estado(id)) === JSON.stringify(x), id + ': ' + JSON.stringify(await estado(id)));
  const atrasa = async n => { while (n--) await p.evaluate(async () => { for (const e of await Envio.eventos()) await new Promise(k => { const q = indexedDB.open('app-estudio', 1); q.onsuccess = () => { const t = q.result.transaction('eventos', 'readwrite'); t.objectStore('eventos').put({ ...e, hora: new Date(new Date(e.hora) - 864e5).toISOString() }); t.oncomplete = k; }; }); }); await abre(); };
  const inicio = () => p.waitForSelector('#inicio:visible'), ir = () => p.evaluate(() => 0).then(async () => { // Con los repasos hechos, el botón lleva a las explicaciones.
    await p.evaluate(async cs => { const b = await Envio.ajuste('banco'); for (let v = 0; v < 4; v++) for (const c of Repaso.sesion(b, await Envio.eventos(), new Date(), 15).cola) if (cs.includes(c.id)) await Envio.guardar('respuesta', { pregunta: c.id, modo: 'opciones', acierto: true, seguro: true, enunciado: 'r' + Math.random(), variante: 0, libre: false, repeticion: false }); }, [...new Set((await eventos('respuesta')).map(e => e.pregunta))]); await abre(); await p.tap('#empezar'); });
  const huecos = async () => { let n = 0; while (await p.isVisible('#rec-hueco')) { if (!n) await foto('g-hueco'); const t = await p.textContent('#rec-titulo'); await p.tap('#hueco-pregunta'); await pasoVisible(); ok(!(await p.innerText('#rec-explica')), 'pregunta sin el porqué delante: ' + t); await p.locator('#rec-opciones button').first().tap(); await p.waitForSelector('#rec-seguir:visible'); if (!n) await foto('g-hueco2'); n++; await p.tap('#rec-seguir'); await p.waitForTimeout(80); } return n; };
  const texto = async t => { await p.waitForSelector('#rec-escribir:visible'); ok(await p.inputValue('#rec-texto') === '', 'empieza en blanco'); await p.fill('#rec-texto', t); await p.tap('#rec-listo'); await p.waitForTimeout(60); };
  ok(/3 huecos por ver/.test(await etapa(1)), 'huecos en el camino, tres como mucho: ' + await etapa(1)); await ir(); await p.waitForSelector('#rec-hueco:visible'); ok(await huecos() >= 1, 'huecos vistos'); await abre();
  // A los dos días vuelven solo las partes que faltaron, de dos explicaciones como mucho.
  await atrasa(2); ok(/partes? por escribir/.test(await etapa(1)), 'vuelven las partes: ' + await etapa(1)); await foto('g-explicar'); await ir();
  for (let v = 0; v < 2; v++) { await p.waitForSelector('#rec-escribir:visible'); if (!v) await foto('g-parte'); while (await p.isVisible('#rec-escribir')) await texto('Mi parte ' + v); await p.waitForSelector('#rec-espera:visible'); await p.tap('#espera-seguir'); await p.waitForTimeout(150); if (!await p.isVisible('#rec-escribir')) break; }
  await inicio(); ok(/Gemini está corrigiendo/.test(await etapa(1)) || !/por escribir/.test(await etapa(1)), 'no se piden dos veces el mismo día: ' + await etapa(1));
  // Llega la corrección de Gemini con los cuatro estados.
  const suyos = await p.evaluate(async ([rs]) => { const ev = await Envio.eventos(), h = []; for (const e of Explica.sinCorregir(ev)) { const r = rs.find(r => r.id === e.recorrido), t = r.pasos.filter(p => e.tipo === 'apunte' || p.pregunta === e.pregunta).flatMap(Explica.ideasDe), est = Object.fromEntries(t.map((x, i) => [x, e.tipo === 'parte' ? 'bien' : ['mal', 'medias', 'falta', 'bien'][i % 4]])); await Envio.guardar('veredicto', { recorrido: r.id, apunte: e.id, estados: est, faltan: t.filter(x => est[x] !== 'bien'), dijo: e.tipo === 'parte' ? {} : { [t[0]]: e.texto }, citas: e.tipo === 'parte' ? Object.fromEntries(t.map(x => [x, 'Mi parte'])) : {} }); h.push(e.tipo); } return h; }, [banco.recorridos]);
  ok(suyos.includes('parte') && suyos.includes('apunte'), 'corregidos: ' + suyos.length); await abre(); await foto('g-aviso');
  ok(/hueco|corrección/.test(await etapa(1)), 'avisa de lo nuevo: ' + await etapa(1));
  await guiado(); await mapa(); await parte(1).getByText('Mi explicación').tap(); await p.waitForSelector('#rec-correccion:visible'); await foto('g-veredicto');
  { const t = await p.innerText('#rec-correccion-lista'); ok(/Mal/.test(t) && /A medias/.test(t) && /Falta/.test(t) && /Pusiste: «Mis palabras»/.test(t), 'cuatro estados y lo que puso'); const n = await p.locator('#rec-correccion-lista .enlace').count(); await p.locator('#rec-correccion-lista .enlace').first().tap(); await p.waitForFunction(n => document.querySelectorAll('#rec-correccion-lista .enlace').length < n, n); ok((await eventos('discrepo')).length === 1, '«Sí lo puse» manda'); }
  await p.tap('#rec-salir'); await mapa(); await p.tap('#mapa-volver'); await p.tap('#ir-estudiar');
  // Fechas de cada fase, con textos y correcciones de prueba.
  const x = resto[0], id = x.id, manda = (tipo, d) => p.evaluate(([t, d]) => Envio.guardar(t, d), [tipo, d]), todas = async (memoria, mal = []) => { const e = await manda('apunte', { recorrido: id, memoria, texto: 'Entera' }), t = x.pasos.flatMap(p => p.ideas || [p.modelo]); await manda('veredicto', { recorrido: id, apunte: e.id, faltan: mal, estados: Object.fromEntries(t.map(y => [y, mal.includes(y) ? 'mal' : 'bien'])), dijo: {}, citas: {} }); await p.waitForTimeout(10); };
  await p.evaluate(async id => { for (const e of await Envio.eventos()) if (e.recorrido === id && ['apunte', 'parte', 'veredicto', 'marca'].includes(e.tipo)) await new Promise(k => { const q = indexedDB.open('app-estudio', 1); q.onsuccess = () => { const t = q.result.transaction('eventos', 'readwrite'); t.objectStore('eventos').delete(e.id); t.oncomplete = k; }; }); }, id);
  const malo = (x.pasos[0].ideas || [x.pasos[0].modelo])[0];
  await todas(false, [malo]); await es(id, { fase: 'partes', n: 1, sabida: false, dias: 1 });
  await todas(false); await es(id, { fase: 'partes', n: 1, sabida: false, dias: 1 });
  await todas(true); await es(id, { fase: 'semana', n: 0, sabida: false, dias: 7 });
  await atrasa(7); await todas(true); await es(id, { fase: 'mes', n: 0, sabida: true, dias: 30 });
  await manda('respuesta', { pregunta: x.pasos[0].pregunta, modo: 'opciones', acierto: false, seguro: true, enunciado: 'q', libre: false, repeticion: false, ayuda: false }); await es(id, { fase: 'partes', n: 1, sabida: false, dias: 2 });
  await b.close();
})();
