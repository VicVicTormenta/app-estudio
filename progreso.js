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
  const reparto = n => crea('div', 'reparto', ...porcentajes(n).map((x, i) => crea('div', '', crea('b', '', `${x}\u00a0%`), crea('span', '', crea('i', TIPOS[i][1]), TIPOS[i][0]), crea('small', '', String(n[i])))));
  const cuentas = l => { const n = [0, 0, 0]; l.forEach(e => n[tipo(e)]++); return n; };
  const enDia = (ev, d) => ev.filter(e => Z.clave(e.hora) === Z.clave(d));
  const serias = ev => ev.filter(e => e.tipo === 'respuesta' && e.modo && !e.libre && !e.repeticion && !e.ayuda);
  // Barras verticales por día. Al tocar una, se lee entera debajo.
  function columnas(dias, { alto = 150, linea, detalle, elegido }) {
    const max = Math.max(1, linea ? linea.valor * 1.15 : 0, ...dias.map(d => d.partes.reduce((a, x) => a + x[0], 0))), dice = p('', 'dice'), caja = crea('div', 'columnas');
    dice.setAttribute('role', 'status');
    const bs = dias.map((d, i) => {
      const tot = d.partes.reduce((a, x) => a + x[0], 0), pila = crea('span', 'pila', ...[...d.partes].reverse().filter(x => x[0]).map(([n, k]) => { const y = crea('i', k); y.style.height = Math.max(3, alto * n / max) + 'px'; return y; }));
      const b = crea('button', '', crea('span', 'arriba', tot ? String(Math.round(tot)) : ''), pila, crea('span', 'eje', corto(d.dia)));
      b.type = 'button'; b.setAttribute('aria-label', detalle(d)); b.addEventListener('click', () => elige(i)); return b;
    });
    const elige = i => { bs.forEach((b, k) => b.setAttribute('aria-pressed', k === i)); dice.textContent = detalle(dias[i]); };
    caja.append(...bs); caja.style.setProperty('--alto', alto + 'px');
    if (linea) { const l = crea('div', 'raya', crea('span', '', linea.texto)); l.style.bottom = `calc(1.9em + ${alto * linea.valor / max}px)`; caja.append(l); }
    elige(elegido ?? dias.length - 1);
    return [caja, dice];
  }
  const parte = (t, ...h) => crea('section', '', crea('h2', '', t), ...h);

  function tiempo({ s, dias, sin, meta: m, seg }) {
    const hoy = new Date(), sem = Z.semana(dias, hoy), l = Array.from({ length: 7 }, (_, i) => { const dia = Z.mas(hoy, i - 6), x = dias.get(Z.clave(dia)); return { dia, estimado: !!x?.estimado && i < 6, partes: [[Math.round(((x?.segundos || 0) + (i === 6 ? sin : 0)) / 60), 'k6']] }; });
    const vienen = Array.from({ length: 7 }, (_, i) => ({ dia: Z.mas(hoy, i), partes: [[(i ? s.porDia(i) : s.repasos) * seg / 60, 'k7']], n: i ? s.porDia(i) : s.repasos })), total = sem.esta + sin;
    const falta = Math.max(0, m * 7 - total), quedan = 7 - (hoy.getDay() + 6) % 7;
    return [
      crea('div', '', p(Z.enTexto(total), 'grande'), p(`esta semana, de ${Z.enTexto(m * 7)}${sem.pasada ? `. La pasada, ${Z.enTexto(sem.pasada)}` : ''}`, 'nota')), meta(total, m * 7),
      falta ? p(`Para llegar te faltan ${Z.enTexto(falta)}: ${Z.enTexto(falta / quedan)} al día${quedan > 1 ? ', contando hoy' : ''}.`) : p('Ya has llegado a la meta de la semana.'),
      parte('Minutos de estudio cada día', ...columnas(l, { linea: { valor: m / 60, texto: `meta ${min(m)}` }, detalle: d => `${largo(d.dia)}: ${Math.round(d.partes[0][0])} minutos${d.estimado ? ', calculados por la hora de tus respuestas' : ''}.` })),
      parte('Minutos de repaso que vienen', ...columnas(vienen, { alto: 100, elegido: 1, detalle: d => `${largo(d.dia)}: ${cuantos(d.n, 'repaso', 'repasos')}, unos ${Math.round(d.partes[0][0])} minutos. Los temas nuevos añadirán más.` }))];
  }
  function aciertos({ s, ev, banco, mayor }) {
    const hoy = new Date(), r = serias(ev), siete = Array.from({ length: 7 }, (_, i) => enDia(r, Z.mas(hoy, i - 6))).flat(), n = cuentas(siete), seguras = siete.filter(e => e.seguro), malSeguro = seguras.filter(e => !e.acierto).length, fallos = {};
    siete.forEach(e => { if (e.fallo) fallos[e.fallo] = (fallos[e.fallo] || 0) + 1; });
    if (!siete.length) return [p('Todavía no hay respuestas sin ayuda en los últimos 7 días.', 'nota')];
    const l = Array.from({ length: 7 }, (_, i) => { const dia = Z.mas(hoy, i - 6), c = cuentas(enDia(r, dia)); return { dia, c, partes: c.map((x, k) => [x, TIPOS[k][1]]) }; });
    // Lo que más se le resiste: fallos y dudas de las dos últimas semanas.
    const peso = new Map(); [...r, ...ev.filter(e => e.tipo === 'respuesta' && e.modo && e.libre && !e.acierto && !e.repeticion && !e.recorrido)].filter(e => hoy - new Date(e.hora) < 14 * 864e5).forEach(e => { const x = peso.get(e.pregunta) || { mal: 0, duda: 0 }; if (!e.acierto) x.mal++; else if (!e.seguro) x.duda++; peso.set(e.pregunta, x); });
    const atasco = [...peso].map(([id, x]) => [banco.conceptos.find(c => c.id === id), x]).filter(([c, x]) => c && x.mal * 2 + x.duda >= 2 && !s.est.get(id(c))?.sabida).sort((a, b) => b[1].mal * 2 + b[1].duda - a[1].mal * 2 - a[1].duda).slice(0, 5);
    return [
      crea('div', '', p(`${n[0]} de ${siete.length}`, 'grande'), p('bien y seguro en los últimos 7 días, sin ayuda', 'nota')), apilada(n), reparto(n),
      parte('Respuestas de cada día', ...columnas(l, { detalle: d => d.c.some(Boolean) ? `${largo(d.dia)}: ${d.c.map((x, i) => `${x} ${TIPOS[i][0]}`).join(', ')}.` : `${largo(d.dia)}: ninguna.` })),
      seguras.length && parte('Cuando estás seguro', p(`Aciertas ${seguras.length - malSeguro} de ${seguras.length}.${malSeguro ? ` ${malSeguro === 1 ? 'La que fallaste es' : 'Las que fallaste son'} lo más peligroso en el examen.` : ''}`)),
      Object.keys(fallos).length && parte('En qué fallas', p(mayor(fallos) + '.')),
      atasco.length && parte('Lo que más se te resiste', crea('ul', 'lista', ...atasco.map(([c, x]) => crea('li', '', crea('span', '', c.nombre), crea('small', '', [x.mal && cuantos(x.mal, 'fallo', 'fallos'), x.duda && cuantos(x.duda, 'duda', 'dudas')].filter(Boolean).join(', '))))))].filter(Boolean);
  }
  // Todo lo hecho desde el primer día: el total, y cada semana con sus días.
  function historial({ ev, dias, sin }) {
    const r = serias(ev), hoy = new Date(), n = cuentas(r), seg = d => (dias.get(Z.clave(d))?.segundos || 0) + (Z.clave(d) === Z.clave(hoy) ? sin : 0);
    const claves = [...new Set([...dias.keys(), ...r.map(e => Z.clave(e.hora))])].sort(); if (!claves.length) return [p('Todavía no hay nada que enseñar.', 'nota')];
    const [a, m, d] = claves[0].split('-').map(Number), primero = new Date(a, m - 1, d), porDia = new Map(); for (const e of r) { const k = Z.clave(e.hora); porDia.set(k, [...porDia.get(k) || [], e]); }
    const total = claves.reduce((t, k) => t + (dias.get(k)?.segundos || 0), 0) + sin, corta = f => f.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
    const linea = (t, c, s) => { const x = c[0] + c[1] + c[2], q = porcentajes(c); return [crea('div', 'linea', crea('b', '', t), crea('span', '', Z.enTexto(s))), ...(x ? [apilada(c), p(`${cuantos(x, 'respuesta', 'respuestas')}: ${q[0]}\u00a0% bien y seguro, ${q[1]}\u00a0% con dudas, ${q[2]}\u00a0% mal`, 'nota')] : [p('Sin respuestas de repaso', 'nota')])]; };
    const semanas = [];
    for (let l = Z.lunes(hoy); l >= Z.lunes(primero); l = Z.mas(l, -7)) {
      const ds = Array.from({ length: 7 }, (_, i) => Z.mas(l, 6 - i)).filter(x => x <= hoy && x >= primero && (porDia.has(Z.clave(x)) || seg(x))); if (!ds.length) continue;
      const c = cuentas(ds.flatMap(x => porDia.get(Z.clave(x)) || [])), s = crea('details', 'semana', crea('summary', '', ...linea(`${corta(l)} a ${corta(Z.mas(l, 6))}`, c, ds.reduce((t, x) => t + seg(x), 0))), crea('div', 'dias', ...ds.map(x => crea('div', '', ...linea(largo(x).replace(/^./, y => y.toUpperCase()), cuentas(porDia.get(Z.clave(x)) || []), seg(x))))));
      if (!semanas.length) s.open = true; semanas.push(s);
    }
    return [crea('div', '', p(Z.enTexto(total), 'grande'), p(`de estudio en ${cuantos(claves.filter(k => dias.get(k)?.segundos || porDia.has(k)).length, 'día', 'días')}, desde el ${primero.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`, 'nota')),
      parte(`${r.length} respuestas de repaso, sin ayuda`, apilada(n), reparto(n)), parte('Semana a semana', ...semanas)];
  }
  const id = c => c.id;
  let cual = 0;
  function pinta(caja, d) {
    const vistas = [['Tiempo', tiempo], ['Aciertos', aciertos], ['Historial', historial]], dentro = crea('div', 'vista');
    const bs = vistas.map(([t], i) => { const b = crea('button', '', t); b.type = 'button'; b.addEventListener('click', () => { cual = i; ve(); }); return b; });
    const ve = () => { bs.forEach((b, i) => b.setAttribute('aria-pressed', i === cual)); dentro.replaceChildren(...vistas[cual][1](d)); };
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
  g.Progreso = { tiempoHoy, pinta, resumen };
})(globalThis);
