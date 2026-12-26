// Uso: node pruebas/recorrido.js ruta/a/preguntas.json [carpeta de capturas]. Un concepto por pasos entero, sin conexión.
// Empieza con la primera parte ya hecha en otra versión: tiene que seguir por lo nuevo sin perder nada.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const A = path.join(__dirname, '..'), CAP = process.argv[3], banco = JSON.parse(fs.readFileSync(process.argv[2])), m = banco.mapas[0], [r, ...resto] = banco.recorridos, N = r.pasos.length;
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
  const conc = id => banco.conceptos.find(x => x.id === id), total = m.datos.length + banco.recorridos.reduce((n, x) => n + x.pasos.length, 0);
  await p.evaluate(async r => { for (const x of r.pasos) await Envio.guardar('respuesta', { pregunta: x.pregunta, modo: 'opciones', variante: 0, enunciado: 'v13 ' + x.pregunta, acierto: true, seguro: false, ayuda: true, recorrido: r.id, libre: false, repeticion: false }); await Envio.guardar('apunte', { recorrido: r.id, texto: 'Lo que ya había escrito', puestas: [r.pasos[0].pregunta], faltan: [] }); }, r);
  const parte = i => p.locator('#mapa-partes .parte').nth(i), mapa = () => p.waitForSelector('#mapa:visible'), pasoVisible = () => p.waitForSelector('#rec-paso:visible');
  await abre(); const plan = await p.textContent('#saludo'); await foto('g-inicio');
  await p.tap('#ir-guiado'); await mapa(); await foto('g-mapa');
  ok(new RegExp(`${total} puntos preguntables, ${N} vistos`).test(await p.textContent('#mapa-resumen')) && /Hecha/.test(await parte(0).innerText()) && await p.isDisabled('#ir-final'), 'reconoce lo ya hecho');
  await parte(0).getByText('Mi explicación').tap(); await p.waitForSelector('#rec-comparar:visible'); ok(/ya había escrito/.test(await p.textContent('#rec-mio')), 'conserva los apuntes'); await p.tap('#rec-guardar'); await mapa();
  await parte(0).locator('summary').first().tap(); await p.waitForSelector('#mapa-partes .explica svg:visible'); ok(await parte(0).locator('.explica svg').isVisible(), 'lo visto se puede releer'); ok(await parte(1).locator('summary').count() === 0, 'lo nuevo no se enseña antes');
  for (const [k, x] of resto.entries()) {
    await parte(k + 1).locator('button').tap(); await pasoVisible();
    for (let i = 0; i < x.pasos.length; i++) {
      if (k === 0 && i === 1) { await p.tap('#rec-salir'); await mapa(); await abre(); await p.tap('#ir-guiado'); await mapa(); ok(/Llevas 1 de/.test(await parte(1).innerText()), 'se puede salir a medias'); await parte(1).getByText('Seguir esta parte').tap(); await pasoVisible(); }
      await p.waitForFunction(t => document.querySelector('#rec-cuenta').textContent === t, `Paso ${i + 1} de ${x.pasos.length}`);
      const v = conc(x.pasos[i].pregunta).variantes[0]; ok(await p.textContent('#rec-pregunta') === v.enunciado && !(await p.innerText('#rec-explica')), 'contesta antes: ' + x.pasos[i].nombre);
      await p.locator('#rec-opciones button', { hasText: i === 1 ? 'No lo sé' : v.correcta }).first().tap(); ok(await p.isVisible('#rec-explica svg'), 'explica'); await foto(`g-${k + 2}-${i + 1}`);
      await p.tap('#rec-seguir');
    }
    if (x.encargo) { await p.waitForSelector('#rec-escribir:visible'); if (!k) { await p.fill('#rec-texto', 'A medias'); await p.waitForTimeout(50); await abre(); await p.tap('#ir-guiado'); await mapa(); await parte(1).locator('button').tap(); await p.waitForSelector('#rec-escribir:visible'); ok(await p.inputValue('#rec-texto') === 'A medias', 'lo escrito sigue tras cerrar la app'); }
      await p.fill('#rec-texto', 'Mis palabras'); await p.tap('#rec-escribir [type=submit]'); await p.locator('#rec-modelo button').first().tap(); if (!k) await foto('g-comparar');
      if (k) await p.tap('#rec-guardar');
      else {
        // Corregir tapa el modelo, dice solo los puntos flojos y guarda las dos versiones.
        await p.tap('#rec-corregir'); await p.waitForSelector('#rec-escribir:visible'); ok(await p.isHidden('#rec-modelo') && await p.inputValue('#rec-texto') === 'Mis palabras' && await p.locator('#rec-guion li').count() === x.pasos.length, 'corrige sin ver el modelo'); await foto('g-corregir');
        await p.fill('#rec-texto', 'Mis palabras y lo que faltaba'); await p.tap('#rec-listo'); await p.waitForSelector('#rec-comparar:visible'); await p.locator('#rec-modelo button').nth(1).tap(); await foto('g-queda'); await p.tap('#rec-guardar'); await mapa();
        const [a] = (await eventos('apunte')).filter(e => e.recorrido === x.id), [co] = await eventos('correccion'); ok(a.texto === 'Mis palabras' && a.conIdeas.length === 1 && co.apunte === a.id && /faltaba/.test(co.texto) && co.conIdeas.length === 2, 'guarda las dos versiones');
        ok(/incompleta. Vuelve el/.test(await parte(1).innerText()), 'dice cuándo vuelve'); await parte(1).getByText('Mi explicación').tap(); await p.waitForSelector('#rec-comparar:visible'); await foto('g-mia'); await p.tap('#rec-guardar');
      } }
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
  await p.tap('#mapa-volver'); await p.waitForSelector('#inicio:visible'); ok(await p.textContent('#saludo') === plan, 'el día no cambia');
  // Al día siguiente están en los repasos, con otro enunciado.
  await p.evaluate(async () => { for (const e of await Envio.eventos()) await new Promise(k => { const q = indexedDB.open('app-estudio', 1); q.onsuccess = () => { const t = q.result.transaction('eventos', 'readwrite'); t.objectStore('eventos').put({ ...e, hora: new Date(new Date(e.hora) - 864e5).toISOString() }); t.oncomplete = k; }; }); });
  await abre(); const toca = total - m.datos.length + 3; ok(new RegExp(`${toca} de repaso`).test(await p.textContent('#plan')), 'vuelven mañana: ' + await p.textContent('#plan'));
  await p.tap('#empezar'); await p.waitForSelector('#pregunta:visible'); const e = await p.textContent('#enunciado'); ok(await p.textContent('#pista') === 'El porqué' && !(await eventos('respuesta')).some(x => x.enunciado === e), 'sale como repaso, con otro enunciado');
  const w = banco.conceptos.flatMap(x => x.variantes).find(v => v.enunciado === e); await p.locator('#opciones button').filter({ hasText: w.correcta }).first().tap(); await p.tap('#seguro'); await p.waitForSelector('#explicacion svg'); await foto('g-repaso');
  await p.tap('#ir-progreso'); await p.waitForTimeout(100); ok(new RegExp(`de ${banco.conceptos.filter(x => x.tras && !x.recorrido).length} abiertas`).test(await p.innerText('#temario')), 'no se mezclan con nivel examen');
  // Dos días después de escribirlas vuelven las explicaciones, dos al día como mucho.
  const atrasa = () => p.evaluate(async () => { for (const e of await Envio.eventos()) await new Promise(k => { const q = indexedDB.open('app-estudio', 1); q.onsuccess = () => { const t = q.result.transaction('eventos', 'readwrite'); t.objectStore('eventos').put({ ...e, hora: new Date(new Date(e.hora) - 864e5).toISOString() }); t.oncomplete = k; }; }); });
  await p.tap('#ir-estudiar'); await abre(); ok(await p.isHidden('#explicar'), 'al día siguiente aún no'); await atrasa(); await abre(); ok(/tocan 2/.test(await p.textContent('#explicar-nota')), 'a los dos días, dos'); await foto('g-explicar');
  const explica = async todas => { await p.tap('#ir-explicar'); await p.waitForSelector('#rec-escribir:visible'); ok(await p.inputValue('#rec-texto') === '' && await p.isHidden('#rec-guion'), 'empieza en blanco'); await p.fill('#rec-texto', 'De memoria'); await p.tap('#rec-listo'); await p.waitForSelector('#rec-comparar:visible'); if (todas) for (const q of await p.locator('#rec-modelo button').all()) await q.tap(); await p.tap('#rec-guardar'); await p.waitForSelector('#inicio:visible'); };
  await explica(true); ok(/toca una/.test(await p.textContent('#explicar-nota')), 'queda una'); await explica(false); ok(await p.isHidden('#explicar'), 'dos al día como mucho');
  // Un veredicto de Gemini manda sobre lo que marcó él, y puede no estar de acuerdo.
  const [m1] = (await eventos('apunte')).filter(e => e.memoria && !e.sinIdeas.length); await p.evaluate(a => Envio.guardar('veredicto', { recorrido: a.recorrido, apunte: a.id, sabido: false, faltan: [a.conIdeas[0]], errores: [{ frase: 'De memoria', correccion: 'Esto no es así.' }] }), m1);
  await p.tap('#ir-guiado'); await mapa(); const q1 = parte(banco.recorridos.findIndex(x => x.id === m1.recorrido)); ok(/Gemini: todavía no te lo sabes/.test(await q1.innerText()), 'manda el veredicto'); await q1.getByText('Mi explicación').tap(); await p.waitForSelector('#rec-discrepo:visible'); await foto('g-veredicto');
  await p.tap('#rec-discrepo'); await p.waitForSelector('#rec-discrepo', { state: 'hidden' }); ok(/entera de memoria/.test(await p.innerText('#rec-estado')), 'puede discrepar');
  await b.close();
})();
