// Tiempo de estudio por día, sumando todos los dispositivos.
// La app apunta el tiempo real en eventos `tiempo`. Lo anterior al primero se estima con las horas de las respuestas.
(function (g) {
  const PAUSA = 5 * 60e3, clave = d => { d = new Date(d); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function porDia(eventos) {
    const dias = new Map(), suma = (k, s, estimado) => { const x = dias.get(k) || { segundos: 0, estimado: false }; x.segundos += s; x.estimado ||= estimado; dias.set(k, x); };
    const reales = eventos.filter(e => e.tipo === 'tiempo'), desde = reales.reduce((a, e) => { const i = new Date(new Date(e.hora) - e.segundos * 1000).toISOString(); return i < a ? i : a; }, '9');
    for (const e of reales) suma(e.dia, e.segundos, false);
    const viejos = eventos.filter(e => e.hora < desde && !['tiempo', 'veredicto', 'visto'].includes(e.tipo)).sort((a, b) => a.hora < b.hora ? -1 : 1);
    let ant = null;
    for (const e of viejos) {
      const h = +new Date(e.hora), propio = Math.min(PAUSA, (e.segundos || 0) * 1000), hueco = ant && h - ant <= PAUSA ? h - ant : propio;
      if (hueco) suma(clave(e.hora), hueco / 1000, true);
      ant = h;
    }
    return dias;
  }
  // El lunes de la semana de una fecha.
  const lunes = d => { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7); };
  const mas = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  function semana(dias, ahora) {
    const l = lunes(ahora), una = i => { let s = 0; for (let k = 0; k < 7; k++) s += dias.get(clave(mas(l, i + k)))?.segundos || 0; return s; };
    return { esta: una(0), pasada: una(-7) };
  }
  const enTexto = s => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
  // Lo que tarda él en cada actividad, en segundos, con lo de los últimos siete días.
  // Cada rato entre dos registros es de lo que se cierra al final de ese rato. Con pocos datos, pesa más el valor de partida.
  const PARTIDA = { repaso: 35, nueva: 75, parte: 95, hueco: 35, paso: 40, escrita: 400, rep: 25 }, PESO = { repaso: 10, nueva: 5, parte: 3, hueco: 5, paso: 5, escrita: 2, rep: 8 }, QUIETO = 180, CORTE = 20 * 60;
  function costes(eventos, ahora) {
    const desde = new Date(+new Date(ahora) - 7 * 864e5).toISOString(), suma = {}, n = {}, primera = new Map(), ultimo = {}, ultimoQue = {};
    let resto = 0, total = 0;
    for (const e of eventos.filter(e => !['tiempo', 'veredicto'].includes(e.tipo)).sort((a, b) => a.hora < b.hora ? -1 : 1)) {
      // Leer la ficha ya va dentro del tiempo de su respuesta.
      if (e.tipo === 'lectura' && e.caso === 'ficha') continue;
      const h = +new Date(e.hora) / 1000, ant = ultimo[e.dispositivo], pasa = ant ? h - ant : Infinity; ultimo[e.dispositivo] = h;
      const vista = primera.has(e.pregunta) && primera.get(e.pregunta) !== clave(e.hora);
      if (e.tipo === 'respuesta' && !primera.has(e.pregunta)) primera.set(e.pregunta, clave(e.hora));
      if (e.hora < desde) continue;
      const s = Math.max(pasa > CORTE ? 0 : Math.min(pasa, QUIETO), Math.min(e.segundos || 0, e.tipo === 'cierre' ? 0 : CORTE));
      const que = e.tipo === 'lectura' ? ultimoQue[e.dispositivo] : e.tipo === 'parte' ? 'parte' : e.tipo === 'apunte' ? 'escrita' : e.tipo === 'leccion' ? 'nueva' : e.tipo !== 'respuesta' ? null : e.hueco ? 'hueco' : e.recorrido ? 'paso' : e.repeticion ? 'rep' : vista ? 'repaso' : 'nueva';
      if (e.tipo !== 'lectura') ultimoQue[e.dispositivo] = que;
      total += s; if (!que) { resto += s; continue; }
      suma[que] = (suma[que] || 0) + s; if (e.tipo !== 'leccion' && e.tipo !== 'lectura') n[que] = (n[que] || 0) + 1;
    }
    // Abrir, cerrar y leer correcciones se reparte entre todo.
    const extra = total > resto ? Math.min(1.3, total / (total - resto)) : 1;
    return Object.fromEntries(Object.entries(PARTIDA).map(([k, v]) => [k, (v * PESO[k] + (suma[k] || 0) * extra) / (PESO[k] + (n[k] || 0))]));
  }
  g.Tiempo = { porDia, semana, enTexto, costes, clave, mas, lunes };
})(globalThis);
