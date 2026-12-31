// Mi progreso: tiempo y aciertos, con gráficos hechos con cajas. Cada barra lleva su número o lo enseña al tocarla.
(function (g) {
  const Z = g.Tiempo;
  const crea = (t, clase, ...h) => { const e = document.createElement(t); if (clase) e.className = clase; e.append(...h.filter(x => x !== null && x !== undefined && x !== false)); return e; };
  const corto = d => d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }).replace(/[.,]/g, ''), largo = d => d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' });
  const min = s => Math.round(s / 60), p = (t, c) => crea('p', c, t), cuantos = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const meta = (hecho, total) => { const b = crea('div', 'barra'), i = crea('i', 'k6'); i.style.width = Math.min(100, 100 * hecho / total) + '%'; b.append(i); return b; };
  // Lo de hoy y lo de la semana frente a la meta.
  function tiempoHoy(hoy, metaDia, semana, metaSemana) {
    const linea = (t, a, b) => crea('div', 'linea', crea('b', '', t), crea('span', '', `${Z.enTexto(a)} de ${Z.enTexto(b)}`));
    return [linea('Tiempo de hoy', hoy, metaDia), meta(hoy, metaDia), linea('Esta semana', semana, metaSemana), meta(semana, metaSemana)];
  }
  const TIPOS = [['bien y seguro', 'k6'], ['con dudas', 'k7'], ['mal', 'k8']];
  const tipo = e => e.acierto && e.seguro ? 0 : e.acierto ? 1 : 2;
  const leyenda = () => crea('div', 'leyenda', ...TIPOS.map(([t, k]) => crea('span', '', crea('i', k), t)));
  const apilada = n => { const t = n[0] + n[1] + n[2], b = crea('div', 'barra'); n.forEach((x, i) => { if (x) { const y = crea('i', TIPOS[i][1]); y.style.width = 100 * x / t + '%'; b.append(y); } }); return b; };
  // Los tres porcentajes, redondeados para que sumen 100.
  function porcentajes(n) {
    const t = n[0] + n[1] + n[2]; if (!t) return [0, 0, 0];
    const x = n.map(v => 100 * v / t), y = x.map(Math.floor); let falta = 100 - y[0] - y[1] - y[2];
    for (const i of [0, 1, 2].sort((a, b) => x[b] - y[b] - x[a] + y[a])) if (falta-- > 0) y[i]++;
    return y;
  }
  const reparto = (n, enPct) => { const q = porcentajes(n).map(x => `${x}\u00a0%`); return crea('div', 'reparto', ...n.map((x, i) => crea('div', '', crea('b', '', enPct ? q[i] : String(x)), crea('span', '', crea('i', TIPOS[i][1]), TIPOS[i][0]), crea('small', '', enPct ? String(x) : q[i])))); };
  const cuentas = l => { const n = [0, 0, 0]; l.forEach(e => n[tipo(e)]++); return n; };
  const enDia = (ev, d) => ev.filter(e => Z.clave(e.hora) === Z.clave(d));
  const serias = ev => ev.filter(e => e.tipo === 'respuesta' && e.modo && !e.libre && !e.repeticion && !e.ayuda);
  // Barras verticales por día. Al pulsar una, se lee entera debajo; con `alPulsar`, además cambia entre número y porcentaje.
  const alto = d => d.partes.reduce((a, x) => a + x[0], 0);
  function columnas(dias, { alto: A = 150, max, linea, detalle, elegido, alPulsar, dice = p('', 'dice') }) {
    max = max || Math.max(1, linea ? linea.valor * 1.15 : 0, ...dias.map(alto)); const caja = crea('div', 'columnas');
    dice.setAttribute('role', 'status');
    const bs = dias.map((d, i) => {
      const tot = alto(d), pila = crea('span', 'pila', ...[...d.partes].reverse().filter(x => x[0]).map(([n, k]) => { const y = crea('i', k); y.style.height = Math.max(3, A * n / max) + 'px'; return y; }));
      const b = crea('button', '', crea('span', 'arriba', tot ? d.texto ?? String(Math.round(tot)) : ''), pila, crea('span', 'eje', corto(d.dia)));
      b.type = 'button'; b.disabled = !!d.luego; b.setAttribute('aria-label', detalle(d)); b.addEventListener('click', () => { elige(i); alPulsar?.(d); }); return b;
    });
    const elige = i => { bs.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); dice.textContent = detalle(dias[i]); };
    caja.append(...bs); caja.style.setProperty('--alto', A + 'px');
    if (linea) { const l = crea('div', 'raya', crea('span', '', linea.texto)); l.style.bottom = `calc(1.9em + ${A * linea.valor / max}px)`; caja.append(l); }
    if (elegido !== -1) elige(elegido ?? dias.length - 1);
    return [caja, dice];
  }
  const parte = (t, ...h) => crea('section', '', crea('h2', '', t), ...h);

  // ---- Una semana por pantalla, de lunes a domingo. Se desliza el gráfico para ir a las anteriores y se pulsa para cambiar entre número y porcentaje ----
  const MODO = 'progreso-modo', modo = { tiempo: false, aciertos: true }; try { Object.assign(modo, JSON.parse(localStorage.getItem(MODO))); } catch { /* sin memoria */ }
  let atras = null, tocado = ''; // semanas hacia atrás de la que se ve, y último día pulsado
  const fecha = d => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', ''), dia1 = d => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  function semanas({ ev, dias, sin }) {
    const hoy = new Date(), H = Z.clave(hoy), porDia = new Map(); for (const e of serias(ev)) { const k = Z.clave(e.hora); if (!porDia.has(k)) porDia.set(k, []); porDia.get(k).push(e); }
    const claves = [...new Set([H, ...dias.keys(), ...porDia.keys()])].sort(), [a, m, d] = claves[0].split('-').map(Number), primero = new Date(a, m - 1, d), l = [];
    for (let x = Z.lunes(hoy); x >= Z.lunes(primero); x = Z.mas(x, -7)) l.unshift(Array.from({ length: 7 }, (_, i) => { const dia = Z.mas(x, i), k = Z.clave(dia), y = dias.get(k); return { dia, k, luego: k > H, seg: (y?.segundos || 0) + (k === H ? sin : 0), estimado: !!y?.estimado && k !== H, r: porDia.get(k) || [] }; }));
    return l;
  }
  // `cabeza(semana)` y `pie(semana)` cambian con la semana a la vista. `vale(día)`: tiene algo que enseñar.
  function deslizable({ l, cual, titulo, dia, linea, detalle, cabeza, pie = () => [], vale, repinta }) {
    const n = l.length, hay = l.map(s => s.some(vale)), ultima = Math.max(0, hay.lastIndexOf(true)); let ver = atras === null ? ultima : Math.max(0, n - 1 - atras);
    const enPct = modo[cual], todas = l.map(s => s.map(dia)), max = enPct && !linea ? 100 : Math.max(1, linea ? linea.valor * 1.15 : 0, ...todas.flat().map(alto)), dice = p('', 'dice');
    const cambia = d => { if (d) tocado = d.k; atras = n - 1 - ver; modo[cual] = !enPct; modo.visto = true; try { localStorage.setItem(MODO, JSON.stringify(modo)); } catch { /* sin memoria */ } repinta(); };
    const elegido = s => { const i = s.findIndex(d => d.k === tocado && !d.luego); if (i >= 0) return i; const j = s.findLastIndex(vale); return j >= 0 ? j : s.findLastIndex(d => !d.luego); };
    const paginas = todas.map(s => columnas(s, { max, linea, detalle, elegido: elegido(s), alPulsar: cambia, dice })[0]), tira = crea('div', 'tira', ...paginas);
    const flecha = (t, x, d) => { const b = crea('button', 'flecha'); b.type = 'button'; b.setAttribute('aria-label', t); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; b.addEventListener('click', () => { const i = Math.min(n - 1, Math.max(0, ver + x)); tira.scrollTo({ left: i * tira.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }); }); return b; };
    const antes = flecha('Semana anterior', -1, 'M15 5l-7 7 7 7'), luego = flecha('Semana siguiente', 1, 'M9 5l7 7-7 7'), rotulo = crea('b'), arriba = crea('div', 'cabeza'), abajo = crea('div', 'pie');
    rotulo.setAttribute('aria-live', 'polite');
    const pon = () => {
      const s = l[ver]; antes.disabled = !ver; luego.disabled = ver === n - 1; rotulo.textContent = ver === n - 1 ? 'Esta semana' : ver === n - 2 ? 'La semana pasada' : `${fecha(s[0].dia)} a ${fecha(s[6].dia)}`;
      arriba.replaceChildren(...cabeza(s, ver === n - 1).filter(Boolean)); abajo.replaceChildren(...pie(s).filter(Boolean)); dice.textContent = detalle(todas[ver][elegido(s)]);
      paginas.forEach((x, i) => { x.inert = i !== ver; }); // el tabulador no se va a semanas que no se ven
    };
    tira.addEventListener('scroll', () => { if (!tira.clientWidth) return; const i = Math.min(n - 1, Math.max(0, Math.round(tira.scrollLeft / tira.clientWidth))); if (i !== ver) { ver = i; atras = n - 1 - i; pon(); } }, { passive: true });
    new ResizeObserver(() => { tira.scrollLeft = ver * tira.clientWidth; }).observe(tira);
    const boton = crea('button', 'enlace', enPct ? 'En número' : 'En porcentaje'); boton.type = 'button'; boton.addEventListener('click', () => cambia());
    pon();
    return [crea('div', 'semana', antes, rotulo, luego), arriba, crea('section', '', crea('div', 'titulo', crea('h2', '', titulo), boton), tira, dice, !modo.visto && p('Desliza el gráfico para ver otras semanas. Púlsalo para cambiar entre número y porcentaje.', 'nota')), abajo];
  }

  function tiempo(d, repinta) {
    const { s, meta: m, seg } = d, hoy = new Date(), l = semanas(d), enPct = modo.tiempo, suma = x => x.reduce((t, y) => t + y.seg, 0), todo = suma(l.flat()), con = l.flat().filter(x => x.seg);
    const vienen = Array.from({ length: 7 }, (_, i) => ({ dia: Z.mas(hoy, i), partes: [[(i ? s.porDia(i) : s.repasos) * seg / 60, 'k7']], n: i ? s.porDia(i) : s.repasos }));
    return [
      ...deslizable({ l, cual: 'tiempo', titulo: enPct ? 'Meta de cada día' : 'Minutos cada día', repinta, vale: x => x.seg > 0,
        dia: x => ({ ...x, partes: [[Math.round(x.seg / 60), 'k6']], texto: enPct ? `${pct(x.seg, m)}\u202f%` : undefined }), linea: { valor: m / 60, texto: enPct ? 'meta 100\u202f%' : `meta ${min(m)}` },
        detalle: x => `${largo(x.dia)}: ${cuantos(min(x.seg), 'minuto', 'minutos')}, el ${pct(x.seg, m)}\u00a0% de la meta${x.estimado ? '. Calculados por la hora de tus respuestas' : ''}.`,
        cabeza: (x, esta) => {
          const t = suma(x), falta = Math.max(0, m * 7 - t), quedan = 7 - (hoy.getDay() + 6) % 7;
          return [crea('div', '', p(enPct ? `${pct(t, m * 7)}\u00a0%` : Z.enTexto(t), 'grande'), p(enPct ? `de la meta de ${Z.enTexto(m * 7)}: ${Z.enTexto(t)}` : `de ${Z.enTexto(m * 7)}`, 'nota')), meta(t, m * 7),
            !falta ? p('Has llegado a la meta de la semana.') : esta ? p(`Para llegar te faltan ${Z.enTexto(falta)}: ${Z.enTexto(falta / quedan)} al día${quedan > 1 ? ', contando hoy' : ''}.`) : null];
        } }),
      parte('Minutos de repaso que vienen', ...columnas(vienen, { alto: 100, elegido: 1, detalle: x => `${largo(x.dia)}: ${cuantos(x.n, 'repaso', 'repasos')}, unos ${Math.round(x.partes[0][0])} minutos. Los temas nuevos añadirán más.` })),
      con.length > 0 && parte('Desde el principio', p(`${Z.enTexto(todo)} de estudio en ${cuantos(con.length, 'día', 'días')}, desde el ${dia1(con[0].dia)}.`))].filter(Boolean);
  }
  function aciertos(d, repinta) {
    const { s, ev, banco, mayor } = d, hoy = new Date(), l = semanas(d), r = l.flat().flatMap(x => x.r), enPct = modo.aciertos;
    if (!r.length) return [p('Todavía no hay respuestas sin ayuda.', 'nota')];
    // Lo que más se le resiste: fallos y dudas de las dos últimas semanas.
    const peso = new Map(); [...r, ...ev.filter(e => e.tipo === 'respuesta' && e.modo && e.libre && !e.acierto && !e.repeticion && !e.recorrido)].filter(e => hoy - new Date(e.hora) < 14 * 864e5).forEach(e => { const x = peso.get(e.pregunta) || { mal: 0, duda: 0 }; if (!e.acierto) x.mal++; else if (!e.seguro) x.duda++; peso.set(e.pregunta, x); });
    const atasco = [...peso].map(([id, x]) => [banco.conceptos.find(c => c.id === id), x]).filter(([c, x]) => c && x.mal * 2 + x.duda >= 2 && !s.est.get(id(c))?.sabida).sort((a, b) => b[1].mal * 2 + b[1].duda - a[1].mal * 2 - a[1].duda).slice(0, 5);
    const lista = n => { const q = porcentajes(n); return n.map((x, i) => `${x} ${TIPOS[i][0]} (${q[i]}\u00a0%)`).join(', '); }, todo = cuentas(r);
    return [
      ...deslizable({ l, cual: 'aciertos', titulo: 'Respuestas cada día', repinta, vale: x => x.r.length > 0,
        dia: x => { const c = cuentas(x.r), v = enPct ? porcentajes(c) : c; return { ...x, c, partes: v.map((y, k) => [y, TIPOS[k][1]]), texto: enPct ? `${v[0]}\u202f%` : undefined }; },
        detalle: x => x.r.length ? `${largo(x.dia)}: ${lista(x.c)}.` : `${largo(x.dia)}: ninguna respuesta.`,
        cabeza: x => { const c = cuentas(x.flatMap(y => y.r)), t = c[0] + c[1] + c[2]; return t ? [crea('div', '', p(enPct ? `${porcentajes(c)[0]}\u00a0%` : `${c[0]} de ${t}`, 'grande'), p(`bien y seguro, sin ayuda${enPct ? `: ${c[0]} de ${t}` : ''}`, 'nota')), apilada(c), reparto(c, enPct)] : [p('Ninguna respuesta sin ayuda esta semana.', 'nota')]; },
        pie: x => {
          const y = x.flatMap(z => z.r), seguras = y.filter(e => e.seguro), mal = seguras.filter(e => !e.acierto).length, fallos = {}; y.forEach(e => { if (e.fallo) fallos[e.fallo] = (fallos[e.fallo] || 0) + 1; });
          return [seguras.length && parte('Cuando estás seguro', p(`Aciertas ${seguras.length - mal} de ${seguras.length}, el ${pct(seguras.length - mal, seguras.length)}\u00a0%.${mal ? ` ${mal === 1 ? 'La que fallaste es' : 'Las que fallaste son'} lo más peligroso en el examen.` : ''}`)),
            Object.keys(fallos).length && parte('En qué fallas', p(mayor(fallos) + '.'))];
        } }),
      atasco.length && parte('Lo que más se te resiste', p('En las dos últimas semanas', 'nota'), crea('ul', 'lista', ...atasco.map(([c, x]) => crea('li', '', crea('span', '', c.nombre), crea('small', '', [x.mal && cuantos(x.mal, 'fallo', 'fallos'), x.duda && cuantos(x.duda, 'duda', 'dudas')].filter(Boolean).join(', ')))))),
      parte('Desde el principio', p(`${cuantos(r.length, 'respuesta', 'respuestas')} sin ayuda: ${lista(todo)}.`))].filter(Boolean);
  }
  const id = c => c.id;
  let cual = 0;
  const alAbrir = () => { atras = null; tocado = ''; }; // al abrir la pantalla, la última semana
  function pinta(caja, d) {
    const vistas = [['Tiempo', tiempo], ['Aciertos', aciertos]], dentro = crea('div', 'vista');
    const bs = vistas.map(([t], i) => { const b = crea('button', '', t); b.type = 'button'; b.addEventListener('click', () => { cual = i; ve(); }); return b; });
    const ve = () => { bs.forEach((b, i) => b.setAttribute('aria-pressed', i === cual)); dentro.replaceChildren(...vistas[cual][1](d, ve)); };
    caja.replaceChildren(crea('div', 'pestanas', ...bs), dentro); ve();
  }
  // Cierre del día: tiempo, aciertos y lo que vuelve mañana.
  const enMin = s => s < 60 ? 'Menos de 1 minuto' : cuantos(min(s), 'minuto', 'minutos');
  function resumen({ s, ev, seg, segHoy, meta: m, semana, mayor }) {
    const l = serias(enDia(ev, new Date())), n = cuentas(l), nuevos = new Set(enDia(ev, new Date()).filter(e => e.tipo === 'leccion' && e.motivo === 'nueva').map(e => e.pregunta)).size, fallos = {}, manana = s.porDia(1), leido = enDia(ev, new Date()).filter(e => e.tipo === 'lectura'), leer = f => leido.filter(f).reduce((n, e) => n + e.segundos, 0), ficha = leer(e => e.caso === 'ficha'), corr = leer(e => e.caso !== 'ficha');
    l.forEach(e => { if (e.fallo) fallos[e.fallo] = (fallos[e.fallo] || 0) + 1; });
    return [
      crea('div', 'tarjeta', ...tiempoHoy(segHoy, m, semana, m * 7)),
      l.length ? parte(`${n[0]} de ${l.length} bien y seguro`, apilada(n), leyenda(), !!Object.keys(fallos).length && p('Fallos: ' + mayor(fallos) + '.')) : parte('Hoy no has contestado nada sin ayuda'),
      nuevos ? parte(cuantos(nuevos, 'tema nuevo', 'temas nuevos'), p('Vuelven mañana.')) : null,
      leido.length ? parte('Lo que has leído', p(`${enMin(ficha)} en las fichas de temas nuevos y ${enMin(corr).toLowerCase()} en las correcciones.`)) : null,
      parte('Mañana', p(manana ? `${cuantos(manana, 'repaso', 'repasos')}, unos ${Math.max(1, min(manana * seg))} minutos, y los temas nuevos.` : 'Ningún repaso. Solo temas nuevos.'))].filter(Boolean);
  }
  g.Progreso = { tiempoHoy, alAbrir, pinta, resumen };
})(globalThis);
