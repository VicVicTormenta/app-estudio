{
  const $ = i => document.getElementById(i);
  const F = Formula, E = Envio, P = Preguntas, X = Examen, Z = Tiempo;
  const { num } = P;
  const TOPE = 15;
  const crea = (t, texto, clase) => { const e = document.createElement(t); if (texto !== undefined) e.textContent = texto; if (clase) e.className = clase; return e; };
  const pintaFormula = s => F.dibujar(F.leer(F.partir(s)));

  let etapa = null, origen = null, despues = 0, usados = new Map(), sesionDesde = 0, banco = null, cola = [], hechas = 0, total = 0, repHechas = 0, repTotal = 0, libre = false, extra = false, marcador;
  let q, fichas, cursor, ecs = [], unida = null, avisoLetras = [], puestos, resultado, elegida, inicio, porEnsenar = new Set(), ayuda, revisiones, primeraEleccion, fallo;

  // ---- Dibujos del banco: solo formas y texto ----
  const FORMAS = new Set(['svg', 'g', 'path', 'line', 'circle', 'ellipse', 'rect', 'text']);
  const ATRIB = new Set(['viewBox', 'class', 'd', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'fill', 'stroke', 'text-anchor']);
  function dibujo(texto, m = q.m) {
    const raiz = new DOMParser().parseFromString(P.rellena(texto, m), 'image/svg+xml').documentElement;
    const copia = n => {
      if (n.nodeType === 3) return document.createTextNode(n.data);
      if (n.nodeType !== 1 || !FORMAS.has(n.localName)) return document.createTextNode('');
      const e = document.createElementNS('http://www.w3.org/2000/svg', n.localName);
      for (const a of n.attributes) if (ATRIB.has(a.name)) e.setAttribute(a.name, a.value);
      e.append(...[...n.childNodes].map(copia));
      return e;
    };
    const s = copia(raiz);
    s.setAttribute('aria-hidden', 'true');
    return s;
  }

  // El número y su unidad, siempre en la misma línea. Solo al pintar: el enunciado guardado no cambia.
  const UNIDADES = /(\d) (?=(?:[kMGmµnp]?(?:Ω|VA|V|A|Wh|W|var|Hz|F|H|J|bit\/s|bits?|m|s)|mm²|cm|km|°C|%|min|h|rpm|r\/min)(?![\p{L}\d]))/gu;
  const junta = t => t.replace(UNIDADES, '$1\u00a0').replace(/cos φ/g, 'cos\u00a0φ');

  // ---- Inicio y sesión ----
  const META = () => (banco?.metaSemana || 600) * 60 / 7;
  const minutosDe = s => Math.max(1, Math.round(s / 60));
  // Lo que toca hoy, hasta llenar la meta: repasos, explicar, un tema por pasos, temas nuevos y, si sobra rato, práctica de lo que más falla.
  const MINIMO_NUEVAS = 3, MINIMO_PRACTICA = 4 * 60, MAXIMO_PRACTICA = 30, FALLA = 0.2, HORAS_RATO = 2 * 36e5, TOPE_RATO = 22;
  function sesionHoy(ev) {
    const ahora = new Date(), dias = Z.porDia(ev), cu = Z.costes(ev, ahora), escribir = Explica.deHoy(banco, ev, ahora), huecos = Explica.huecos(banco, ev, ahora);
    const partes = escribir.reduce((n, x) => n + (x.partes ? x.partes.length : 0), 0), segExplicar = partes * cu.parte + escribir.filter(x => !x.partes).length * cu.escrita + huecos.length * cu.hueco;
    let s = Repaso.sesion(banco, ev, ahora, TOPE);
    const segPasos = r => (r.pasos.length - hechos(r, ev)) * cu.paso + cu.escrita, primero = banco.recorridos.find(r => r.encargo && !ev.some(e => e.tipo === 'apunte' && e.recorrido === r.id));
    // Lo ya estudiado hoy también cuenta: el plan no crece al ir haciéndolo.
    // Al segundo rato irá lo ya apuntado, lo nuevo y lo que falle en los repasos (uno de cada cinco, según lleva).
    const alSegundo = (nuevas, repasos) => (s.segundo.length + nuevas + repasos * FALLA) * cu.rep;
    const queda = META() - hoySeg(dias) - s.repasos * cu.repaso - segExplicar - alSegundo(0, s.repasos);
    const pasos = Explica.pasosDeHoy(banco, ev, ahora, { atasco: s.atasco, cabe: !!primero && segPasos(primero) + MINIMO_NUEVAS * (cu.nueva + cu.rep) <= queda }), segPorPasos = pasos?.r ? segPasos(pasos.r) : 0;
    const dadas = new Set(ev.filter(e => e.tipo === 'respuesta').map(e => e.pregunta)), hoy = Repaso.dia(ahora), antes = new Set(ev.filter(e => e.tipo === 'respuesta' && Repaso.dia(e.hora) < hoy).map(e => e.pregunta));
    const porques = new Set(banco.conceptos.filter(c => c.recorrido).map(c => c.id)), nuevasHoy = [...dadas].filter(id => !antes.has(id) && !porques.has(id)).length;
    const caben = Math.max(MINIMO_NUEVAS, nuevasHoy + Math.max(0, Math.floor((queda - segPorPasos) / (cu.nueva + cu.rep))));
    if (caben < (banco.nuevasPorDia ?? 15)) s = Repaso.sesion({ ...banco, nuevasPorDia: caben }, ev, ahora, TOPE);
    const sobra = queda - segPorPasos - s.nuevas * (cu.nueva + cu.rep), flojas = sobra >= MINIMO_PRACTICA ? loMasFlojo(s, ev).slice(0, Math.min(MAXIMO_PRACTICA, Math.floor(sobra / cu.repaso))) : [];
    return { s, dias, cu, escribir, huecos, partes, segExplicar, pasos, segPorPasos, flojas, segSegundo: alSegundo(s.nuevas, s.repasos) };
  }
  // Lo que ha fallado o dudado en la última semana y hoy no ha visto. No cuenta para el repaso: es práctica.
  function loMasFlojo({ vivos, porEnsenar }, ev) {
    const hoy = Repaso.dia(new Date()), pesos = new Map(), deHoy = new Set();
    for (const e of ev) if (e.tipo === 'respuesta' && e.modo) {
      if (Repaso.dia(e.hora) === hoy) deHoy.add(e.pregunta);
      else if (hoy - Repaso.dia(e.hora) <= 7 * 864e5 && !e.ayuda && !e.libre && !(e.acierto && e.seguro)) pesos.set(e.pregunta, (pesos.get(e.pregunta) || 0) + (e.acierto ? 1 : 2));
    }
    return vivos.filter(c => pesos.has(c.id) && !deHoy.has(c.id) && !porEnsenar.has(c.id)).sort((a, b) => pesos.get(b.id) - pesos.get(a.id));
  }
  // El día en dos ratos: repasos, explicar y temas nuevos; y horas después, lo nuevo y lo fallado. Un solo botón lleva siempre a la primera que falte.
  function planDe(ev) {
    const { s, dias, cu, escribir, huecos, partes, segExplicar, pasos, segPorPasos, flojas, segSegundo } = sesionHoy(ev), ahora = new Date(), nuevas = correccionesNuevas(ev), porPasos = pasos?.r;
    const hoy = ev.filter(e => e.tipo === 'respuesta' && e.modo && !e.libre && !e.repeticion && Repaso.dia(e.hora) === Repaso.dia(ahora));
    const antes = new Set(ev.filter(e => e.tipo === 'respuesta' && Repaso.dia(e.hora) < Repaso.dia(ahora)).map(e => e.pregunta)), repasadas = hoy.filter(e => antes.has(e.pregunta)).length;
    const lista = [
      escribir.length && (escribir.every(x => x.partes) ? cuantos(partes, 'parte por escribir', 'partes por escribir') : cuantos(escribir.length, 'explicación por escribir', 'explicaciones por escribir')),
      huecos.length && cuantos(huecos.length, 'hueco por ver', 'huecos por ver'), !huecos.length && nuevas.length && 'una corrección nueva'].filter(Boolean);
    const espera = ev.some(e => e.tipo === 'apunte' || e.tipo === 'parte') && Explica.sinCorregir(ev).length;
    const etapas = [
      { id: 'repasos', titulo: 'Repasos', n: s.repasos, seg: s.repasos * cu.repaso, nota: s.repasos ? cuantos(s.repasos, 'pregunta', 'preguntas') : repasadas ? 'Hechos' : 'Hoy no hay' },
      { id: 'explicar', titulo: 'Lo que te faltó al explicar', n: lista.length, seg: segExplicar, nota: lista.length ? lista.join(' y ') : espera ? 'Gemini está corrigiendo tu explicación' : 'Hoy no hay' },
      { id: 'nuevas', titulo: 'Temas nuevos', porPasos, n: s.nuevas + (porPasos ? 1 : 0), seg: s.nuevas * cu.nueva + segPorPasos,
        nota: porPasos ? `${tituloDe(porPasos)}, por pasos${s.nuevas ? `, y ${cuantos(s.nuevas, 'tema', 'temas')}` : ''}` : s.nuevas ? cuantos(s.nuevas, 'tema', 'temas') : s.atasco ? 'Hoy no, para ponerte al día con los repasos' : 'Hechos' }];
    const practicadas = new Set(ev.filter(e => e.tipo === 'respuesta' && e.practica && Repaso.dia(e.hora) === Repaso.dia(ahora)).map(e => e.pregunta)).size;
    if (flojas.length || practicadas) etapas.push({ id: 'practica', titulo: 'Práctica de lo que más fallas', n: flojas.length, seg: flojas.length * cu.repaso, nota: flojas.length ? cuantos(flojas.length, 'pregunta', 'preguntas') : 'Hecha' });
    // Se queda solo para el final: si casi todo lo acaba de estudiar, se le propone dejarlo para dentro de unas horas. Si la mayoría es de hace rato, va seguido.
    const falta = etapas.some(x => x.n), n2 = s.segundo.length, frescas = s.segundo.filter(t => ahora - new Date(t.hora) < HORAS_RATO).length, hizo = ev.some(e => e.tipo === 'respuesta' && e.rato === 2 && Repaso.dia(e.hora) === Repaso.dia(ahora));
    const reciente = !hizo && !falta && !!n2 && frescas * 2 > n2;
    etapas.push({ id: 'segundo', titulo: 'Segundo rato: lo nuevo y lo fallado', n: falta ? 0 : n2, luego: falta, seg: segSegundo, nota: falta ? 'El último de hoy, unas horas después' : n2 ? cuantos(n2, 'pregunta', 'preguntas') : hizo ? 'Hecho' : 'Hoy no hay' });
    return { s, ev, dias, seg: cu.repaso, etapas, actual: etapas.find(x => x.n), total: etapas.reduce((n, x) => n + x.seg, 0), hoy, reciente };
  }
  const mapaDe = r => banco.mapas.find(m => m.partes.includes(r.id) || m.id === r.id);
  const tituloDe = r => { const m = mapaDe(r); return m.partes.length > 1 ? `${m.titulo}: ${r.parte.charAt(0).toLowerCase()}${r.parte.slice(1)}` : m.titulo; };
  const hoySeg = dias => (dias.get(Z.clave(new Date()))?.segundos || 0) + reloj.sin;
  async function pintarInicio() {
    pintarConexion();
    const vacio = (t, u) => { muestra('inicio'); $('saludo').textContent = t; $('plan').textContent = u; for (const x of ['fecha', 'tiempo-hoy', 'camino', 'empezar', 'mas', 'mas-nota', 'ver-avisos']) $(x).hidden = true; };
    // Dispositivo recién conectado: primero se junta el avance, para no empezar de cero.
    if (sinc.enMarcha && navigator.onLine && await E.ajuste('clave') && !await E.ajuste('ultimaSinc')) return vacio('Trayendo tu avance', 'Son unos segundos. No cierres la app.');
    if (!banco) return vacio('Faltan las preguntas', await E.ajuste('clave') ? 'Se están descargando. Hace falta conexión solo esta vez.' : 'Pon la clave de envío en Mi progreso y se descargarán solas.');
    const p = planDe(Repaso.corregidos(banco, await E.eventos())), { s, ev } = p, hechas = p.hoy.length;
    muestra('inicio'); origen = null;
    for (const x of ['fecha', 'tiempo-hoy', 'camino', 'empezar']) $(x).hidden = false;
    $('fecha').textContent = fecha(new Date()).replace(/^./, c => c.toUpperCase());
    $('saludo').textContent = p.actual ? `${hechas ? 'Te quedan' : 'Hoy,'} unos ${minutosDe(p.total)} min` : 'Hoy ya has terminado';
    $('plan').textContent = p.actual?.id === 'segundo' ? `Lo principal de hoy está hecho. Queda lo último: ${cuantos(p.actual.n, 'pregunta', 'preguntas')} de lo nuevo y lo que has fallado hoy.${p.reciente ? ' Rinde más dentro de unas horas, pero si no vas a volver, hazlo ahora.' : ''}` : p.actual ? (s.atasco ? 'Hoy no entra nada nuevo, para ponerte al día con los repasos.' : '') : s.proxima ? 'El próximo repaso es el ' + fecha(s.proxima) + '.' : '';
    $('tiempo-hoy').replaceChildren(...Progreso.tiempoHoy(hoySeg(p.dias), META(), Z.semana(p.dias, new Date()).esta + reloj.sin, META() * 7));
    $('camino').replaceChildren(...[...p.etapas, { id: 'resumen', titulo: 'Cómo ha ido el día', n: 0, nota: 'Tiempo, aciertos y qué vuelve mañana' }].map((x, i) => {
      const actual = p.actual === x || !p.actual && x.id === 'resumen', hecho = !x.n && !x.luego && x.id !== 'resumen', li = crea('li', '', actual ? 'ahora' : hecho ? 'hecho' : ''), d = crea('div');
      li.append(crea('i', hecho ? '✓' : i + 1), d); if (actual) li.setAttribute('aria-current', 'step');
      d.append(crea('b', x.titulo), crea('span', x.nota + (x.n || x.luego && x.seg ? `, unos ${minutosDe(x.seg)} min` : ''))); return li;
    }));
    $('empezar').textContent = !p.actual ? 'Ver cómo ha ido el día' : p.reciente ? 'Hacer ahora el segundo rato' : hechas ? 'Seguir' : 'Empezar';
    pintarMas(s, p.actual?.id !== 'segundo' && p.actual);
    const nr = Avisos.nuevas(banco, ev).length, hay = nr || ev.some(e => e.tipo === 'aviso' || e.tipo === 'mala');
    $('ver-avisos').hidden = !hay; $('ver-avisos').className = nr ? 'enlace nueva' : 'enlace'; $('ver-avisos').textContent = nr ? `Tienes ${cuantos(nr, 'respuesta nueva', 'respuestas nuevas')} a tus avisos` : 'Tus avisos';
  }
  async function continuar() {
    const { actual } = planDe(Repaso.corregidos(banco, await E.eventos()));
    if (!actual) return verResumen();
    return actual.id === 'explicar' ? irExplicar() : actual.porPasos ? empezarRec(actual.porPasos, true) : empezar(false, false, actual.id);
  }
  const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  // Pasado el tope del día, seguir es decisión suya: se avisa de lo que trae y ya está.
  function pintarMas({ mas, vivos, est }, n) {
    $('mas').hidden = !mas || !!n; $('mas-nota').hidden = !!n;
    if (n) return;
    if (!mas) { $('mas-nota').textContent = vivos.every(c => est.has(c.id)) ? 'Ya has visto todos los temas que hay.' : ''; return; }
    const k = mas.cola.length;
    if (mas.tipo === 'repasos') {
      $('mas').textContent = `Estudiar más: ${cuantos(k, 'repaso', 'repasos')}`;
      $('mas-nota').textContent = `Con el tope del día se ${mas.total === 1 ? 'ha' : 'han'} quedado fuera ${cuantos(mas.total, 'repaso', 'repasos')}. Si sigues, van antes que lo nuevo.`;
    } else {
      $('mas').textContent = `Estudiar más: ${cuantos(k, 'tema nuevo', 'temas nuevos')}`;
      $('mas-nota').textContent = `Si sigues, ${k === 1 ? 'este tema añade' : `estos ${k} temas añaden`} unos ${mas.repasos} repasos en los próximos 7 días. Mañana ya tienes ${cuantos(mas.manana, 'repaso', 'repasos')}.`;
    }
  }
  async function empezar(sinContar, seguir = false, cual = null) {
    await recordar();
    const ev = Repaso.corregidos(banco, await E.eventos()), { s, flojas } = sesionHoy(ev);
    if (cual === 'practica') sinContar = true;
    libre = sinContar; extra = seguir; etapa = cual; origen = null; sesionDesde = reloj.total; porEnsenar = s.porEnsenar;
    cola = (cual === 'practica' ? flojas.slice(0, TOPE) : cual === 'segundo' ? [] : libre ? P.mezcla(s.vivos.filter(c => !porEnsenar.has(c.id))).slice(0, TOPE) : seguir ? s.mas?.cola || [] : cual === 'repasos' ? s.cola.filter(c => s.est.has(c.id)) : cual === 'nuevas' ? s.cola.filter(c => !s.est.has(c.id)) : s.cola).map(c => turno(c, s));
    if (cual === 'segundo') cola = P.mezcla(s.segundo).slice(0, TOPE_RATO); // de una vez, sin partirlo en dos
    arrancar(cual === 'segundo' ? s.segundo.length - cola.length : cual === 'repasos' ? s.repasos - cola.length : cual === 'nuevas' ? s.nuevas - cola.length : 0);
  }
  // Cómo sale un tema: si debe una pregunta fallada, esa misma o la contraria; si no, un enunciado distinto del último.
  function turno(c, s) {
    const x = s.est.get(c.id), d = !libre && x?.dato;
    return { c, anterior: x?.variante, evitar: x?.aciertos.map(a => a.variante), test: !!x?.sabida, ...(d ? { fija: d.variante, reves: d.reves, soloDato: x.soloDato } : {}) };
  }
  function arrancar(quedan = 0) {
    usados = new Map(); hechas = 0; total = cola.filter(t => !t.repeticion).length; repHechas = repTotal = 0; despues = Math.max(0, quedan);
    marcador = { repBien: 0, luego: 0, bien: 0, dudas: 0, aprendiendo: 0, seguroMal: 0, fallos: {} };
    siguiente();
  }
  // Un tema elegido por él en el temario: la primera respuesta del día cuenta como cualquier otra; las demás, con otros enunciados, son práctica.
  async function empezarTema(c) {
    await recordar();
    const ev = Repaso.corregidos(banco, await E.eventos()), { s } = sesionHoy(ev), x = s.est.get(c.id), hoy = x && Repaso.dia(x.ultima) === Repaso.dia(new Date());
    libre = !!hoy; extra = true; etapa = null; origen = 'temario'; sesionDesde = reloj.total; porEnsenar = s.porEnsenar;
    cola = [turno(c, s), ...Array.from({ length: 2 }, () => ({ c, repeticion: true }))];
    ver('estudiar'); arrancar();
  }
  async function practicarCategoria(ids) {
    await recordar();
    const { s } = sesionHoy(Repaso.corregidos(banco, await E.eventos()));
    libre = true; extra = false; etapa = null; origen = 'temario'; sesionDesde = reloj.total; porEnsenar = s.porEnsenar;
    cola = P.mezcla(s.vivos.filter(c => ids.has(c.tras && !c.recorrido ? c.tras : c.id) && !porEnsenar.has(c.id) && (s.est.has(c.id) || !c.tras))).slice(0, TOPE).map(c => ({ c, anterior: s.est.get(c.id)?.variante, test: !!s.est.get(c.id)?.sabida }));
    ver('estudiar'); arrancar();
  }
  const volver = () => origen === 'temario' ? ver('temario') : pintarInicio();
  $('empezar').addEventListener('click', continuar);
  $('mas').addEventListener('click', () => empezar(false, true));

  const PASOS = ['leccion', 'eleccion', 'formula', 'unir', 'datos', 'resultado', 'escribir', 'opciones', 'final'];
  function muestra(s) { for (const x of ['inicio', 'pregunta', 'cierre', 'resumen', 'avisos', 'examen', 'entrega', 'nota', 'recorrido', 'mapa']) $(x).hidden = x !== s; $('nav').hidden = ['pregunta', 'examen', 'recorrido', 'cierre'].includes(s); }
  function paso(p) {
    for (const x of PASOS) $('paso-' + x).hidden = x !== p;
    $('confianza').hidden = p !== 'resultado'; $('abrir-borrador').hidden = !['escribir', 'opciones'].includes(p) || !conBorrador();
    // Puede cambiar de camino hasta que contesta.
    $('sin-formula').hidden = !q?.cuenta; $('mejor-formula').hidden = !['escribir', 'opciones'].includes(p) || !q?.cuenta;
    window.scrollTo(0, 0);
  }

  // Enunciados que ya le han salido de cada tema, para no repetirle los mismos números.
  const vistos = new Map();
  async function recordar() { vistos.clear(); for (const e of (await E.eventos()).filter(e => e.tipo === 'respuesta' && e.enunciado).sort((a, b) => a.hora < b.hora ? -1 : 1)) vistos.set(e.pregunta, [...vistos.get(e.pregunta) || [], e.enunciado]); }
  // Si hay números, puede hacer cuentas aparte, salga o no de una fórmula.
  const conBorrador = () => !!q.c.tras && !q.c.recorrido || !q.cuenta && !q.c.formula && /\d/.test(q.enunciado);
  function siguiente() {
    if (!cola.length) return cerrar();
    const t = cola.shift(); if (t.variante !== undefined) t.fija = t.variante;
    // Si se repite, con un enunciado que no haya salido en esta sesión.
    const salidos = usados.get(t.c.id) || [];
    if (t.repeticion && t.fija === undefined && salidos.length) { t.anterior = salidos.at(-1); t.evitar = salidos; }
    q = P.crear(t.c, { ...t, vistos: vistos.get(t.c.id) }); vistos.set(t.c.id, [...vistos.get(t.c.id) || [], q.enunciado]); usados.set(t.c.id, [...salidos, q.variante]);
    q.repeticion = !!t.repeticion; q.t = t;
    fichas = []; cursor = 0; puestos = null; resultado = null; elegida = null; ecs = []; unida = null; avisoLetras = []; revisiones = 0; fallo = null; primeraEleccion = null;
    inicio = Date.now();
    $('enunciado').textContent = junta(q.enunciado); $('enunciado').hidden = false;
    $('figura').replaceChildren(...(q.figura ? [dibujo(q.figura)] : []));
    $('pista').textContent = ''; $('motivo').value = '';
    if (q.repeticion && !repTotal) repTotal = cola.length + 1;
    pintarCuenta(false);
    ayuda = false;
    muestra('pregunta');
    $('no-la-se').hidden = !!t.c.tras;
    if (t.c.tras) { $('pista').textContent = t.c.recorrido ? '' : 'Nivel examen'; if (q.cuenta) paso('eleccion'); else aOpciones(); }
    else if ((q.conFormula || !t.c.formula) && porEnsenar.has(t.c.id)) ensenar('nueva');
    // Si el enunciado ya nombra las respuestas, no hay nada que elegir antes.
    else if (!t.c.formula && !q.escribe && !q.cuenta) aOpciones(); else paso('eleccion');
  }

  // Las que vuelven al final se cuentan aparte, para que el total no crezca.
  function pintarCuenta(contestada) {
    const vuelven = cola.filter(t => t.repeticion).length, [a, b] = $('cuenta').children, rep = q.repeticion;
    a.textContent = rep ? `${etapa === 'segundo' ? 'Pregunta' : 'Repetición'} ${repHechas + (contestada ? 0 : 1)} de ${repTotal}` : `Pregunta ${hechas + (contestada ? 0 : 1)} de ${total}${despues ? ` (y ${despues} después)` : ''}`;
    b.textContent = etapa === 'segundo' ? 'Lo nuevo y lo fallado hoy' : rep ? (origen === 'temario' && !libre ? 'Con otros enunciados' : 'Falladas o recién vistas') : vuelven ? (vuelven === 1 ? '1 se repetirá al final' : `${vuelven} se repetirán al final`) : marcador.luego && !libre && !extra ? `${marcador.luego} para luego` : '';
    $('avance').className = rep ? 'final' : '';
    $('avance').firstElementChild.style.transform = `scaleX(${rep ? repHechas / repTotal : hechas / total})`;
  }

  // ---- Enseñar una fórmula o un dato: se muestra, se tapa y lo escribe él desde cero ----
  async function ensenar(motivo) {
    const c = q.c, x = $('leccion');
    ayuda = true; porEnsenar.delete(c.id); empiezaALeer('ficha');
    $('leccion-titulo').textContent = (motivo === 'nueva' ? (c.formula ? 'Fórmula nueva: ' : 'Dato nuevo: ') : '') + c.nombre;
    $('tapar').textContent = c.formula ? 'Taparla y escribirla yo' : 'Taparlo y contestar';
    $('enunciado').hidden = $('figura').hidden = true; $('pista').textContent = '';
    if (!c.formula) {
      // Con un ejemplo distinto del que va a contestar.
      const m = c.generador ? P.crear(c).m : q.m, e = c.explicacion;
      x.replaceChildren(...queEs(c), ...(e.dibujo ? [dibujo(e.dibujo, m)] : []), crea('p', P.rellena(e.texto, m)), ...(e.piezas && c.generador ? [crea('h2', 'Ejemplo'), piezas(e.piezas, m)] : []), ...(e.tabla ? [tabla(e.tabla, m)] : []), ...ampliacion(c));
      paso('leccion');
      return registrar('leccion', { pregunta: c.id, motivo, formula: false, libre, repeticion: q.repeticion });
    }
    const g = crea('div', '', 'grande'); g.append(pintaFormula(c.formula));
    const l = crea('div', '', 'piezas');
    for (const [s, que, u] of c.simbolos) { const d = crea('div'); d.append(crea('b', s), crea('span', que), crea('i', u)); l.append(d); }
    let ej;
    if (c.ejemplo) ej = [crea('p', c.ejemplo.enunciado), pintaFormula(c.ejemplo.formula), crea('p', c.ejemplo.resultado, 'tuyo')];
    else {
      let o; for (let i = 0; i < 20 && (!o || o.verdad === q.verdad); i++) o = P.crear(c, { anterior: q.variante, vistos: vistos.get(c.id) });
      ej = [crea('p', o.enunciado), ...(c.explicacion.despeje !== c.formula ? [pintaFormula(c.explicacion.despeje)] : []), sustituida(o), crea('p', `${c.incognita} = ${o.correcta}`, 'tuyo')];
    }
    x.replaceChildren(...queEs(c), g, dibujo(c.explicacion.dibujo), l, crea('p', P.rellena(c.explicacion.texto, q.m)), ...derivada(c), crea('h2', 'Ejemplo'), ...ej, ...ampliacion(c));
    paso('leccion');
    await registrar('leccion', { pregunta: c.id, motivo, formula: true, libre, repeticion: q.repeticion });
  }
  $('no-la-se').addEventListener('click', () => ensenar('no-me-la-se'));
  $('no-lo-se').addEventListener('click', () => ensenar('no-me-la-se'));
  // De dónde sale una fórmula, partiendo de las base.
  const derivada = c => c.pasos ? [crea('p', 'No hace falta memorizarla. Sale de otras' + (c.tipo === 'calculo' ? ' que ya sabes:' : ', y puedes escribir esos pasos en vez de la fórmula final:')), ...c.pasos.map(([t, f]) => { const d = crea('div', '', 'derivada'); d.append(crea('span', t), pintaFormula(f)); return d; })] : [];
  // Lo que completa una explicación: más texto, otro dibujo y las siglas que han salido.
  function ampliacion(c) {
    const e = c.explicacion, cx = [];
    for (const [k, t] of [['origen', 'De dónde sale'], ['nombres', 'Con otros nombres']]) if (e[k]) { const d = crea('p', '', 'contexto'); d.append(crea('b', t + '. '), e[k]); cx.push(d); }
    const l = (c.siglas || []).map(([a, b]) => { const p = crea('p'); p.append(crea('b', a), ': ' + b + '.'); return p; }), d = crea('div', '', 'siglas');
    d.append(...l);
    return [...(e.dibujo2 && !c.tras ? [dibujo(e.dibujo2, {})] : []), ...(e.mas || []).map(t => crea('p', t)), ...cx, ...(l.length ? [d] : [])];
  }
  // Qué es y para qué sirve, antes de cualquier número.
  const queEs = c => c.explicacion.que ? [crea('p', c.explicacion.que, 'que')] : [];
  function piezas(lista, m) {
    const l = crea('div', '', 'piezas');
    for (const [a, b] of lista) { const d = crea('div'); d.append(crea('b', P.rellena(a, m)), crea('span', P.rellena(b, m))); l.append(d); }
    return l;
  }
  function tabla(x, m) {
    const t = crea('table'), fila = (cs, tag, n) => { const r = crea('tr'); cs.forEach(c => r.append(crea(tag, P.rellena(c, m), n !== undefined && n === x.marca ? 'marca' : ''))); t.append(r); };
    fila(x.cabeza, 'th'); x.filas.forEach((f, i) => fila(f, 'td', i));
    return t;
  }
  $('tapar').addEventListener('click', () => {
    apuntaLectura();
    $('enunciado').hidden = $('figura').hidden = false;
    if (!q.c.formula) return q.cuenta ? paso('eleccion') : aResponder();
    ecs = []; unida = null; avisoLetras = []; fichas = []; cursor = 0;
    teclas(); pintar(); paso('formula');
  });
  const sustituida = o => F.dibujar(F.leer(F.partir(o.c.explicacion.despeje).flatMap(t => t in o.datos ? [...P.cifras(o.datos[t])] : [t])));

  // ---- Elegir camino: no se avisa antes de si se deduce o es de memoria ----
  $('con-formula').addEventListener('click', () => {
    primeraEleccion = 'formula';
    if (q.c.formula || q.cuenta) { teclas(); pintar(); return paso('formula'); }
    aResponder();
    if (conBorrador()) return $('abrir-borrador').click();
    $('pista').textContent = 'Esta no sale de una fórmula: hay que saberla.';
  });
  $('con-opciones').addEventListener('click', () => {
    primeraEleccion = 'opciones';
    if (!q.conFormula) return aResponder();
    $('pista').textContent = 'Esta sí se deduce. Escribe primero la fórmula.';
    teclas(); pintar(); paso('formula');
  });
  const limpia = () => { ecs = []; unida = null; fichas = []; cursor = 0; puestos = null; resultado = null; elegida = null; avisoLetras = []; $('pista').textContent = ''; };
  $('sin-formula').addEventListener('click', () => { limpia(); aResponder(); });
  $('mejor-formula').addEventListener('click', () => { limpia(); teclas(); pintar(); paso('formula'); });
  const aResponder = () => q.escribe ? aEscribir() : aOpciones();

  // ---- Lienzo y teclado ----
  // El teclado es siempre el mismo, para que las letras no den pistas.
  const CIFRAS = [...'1234567890'], HOJAS = ['P Q S U I R X Z L f n s ρ η cosφ', 'E C p π senφ XL XC UL UF Um R1 R2 R3 R4 Rt N t', 'α β γ ΔT M U1 U2 I1 I2 IB IC N1 N2 n1 n2 P1 P2 C1 C2'].map(l => l.split(' ')), LETRAS = HOJAS.flat();
  const FIJAS = [',', '(', ')', '√', 'x²', '=', '+', '−', '×', '÷', '◀', '▶', '⌫', 'Listo'];
  const UNIDAD = { P: 'W', Q: 'var', S: 'VA', U: 'V', I: 'A', R: 'Ω', X: 'Ω', Z: 'Ω', XL: 'Ω', XC: 'Ω', L: 'H', C: 'F', f: 'Hz', E: 'kWh', t: 's', Um: 'V', UL: 'V', UF: 'V', R1: 'Ω', R2: 'Ω', R3: 'Ω', R4: 'Ω', Rt: 'Ω', ΔT: '°C', M: 'N·m', U1: 'V', U2: 'V', I1: 'A', I2: 'A', IB: 'A', IC: 'A', C1: 'F', C2: 'F' };
  const NOMBRE = { '⌫': 'Borrar', '◀': 'Mover a la izquierda', '▶': 'Mover a la derecha', '√': 'Raíz cuadrada', 'x²': 'Al cuadrado' };
  const teclas = () => ponTeclas($('teclado'), pulsar);
  // Las letras van en tres hojas, para que quepan teclas grandes. Nunca cambia de hoja sola: sería una pista.
  function ponTeclas(donde, f) {
    donde.dataset.hoja = 1;
    if (donde.childElementCount) return;
    const otra = (h, texto, nombre) => { const b = crea('button', texto, `otras h${h}`); b.type = 'button'; b.setAttribute('aria-label', nombre); b.addEventListener('click', () => { donde.dataset.hoja = h % 3 + 1; }); return b; };
    const tecla = t => {
      const b = crea('button', t, LETRAS.includes(t) ? 'v' : CIFRAS.includes(t) ? 'n' : t === 'Listo' ? 'listo' : t === '⌫' ? 'borra' : '');
      b.type = 'button'; if (LETRAS.includes(t)) b.classList.add('h' + (1 + HOJAS.findIndex(h => h.includes(t))));
      if (t.length > 2 && LETRAS.includes(t)) b.classList.add('largo');
      if (NOMBRE[t]) b.setAttribute('aria-label', NOMBRE[t]);
      b.addEventListener('click', () => f(t));
      return b;
    };
    donde.replaceChildren(...HOJAS[0].map(tecla), otra(1, 'más', 'Más letras'), ...HOJAS[1].map(tecla), otra(2, 'más', 'Más letras'), ...HOJAS[2].map(tecla), otra(3, '1.ª', 'Volver a las primeras letras'), ...[...CIFRAS, ...FIJAS].map(tecla));
  }
  function pulsar(t) {
    if (t === 'Listo') return trasFormula();
    cursor = edita(fichas, cursor, t);
    pintar();
  }
  // Aplica una tecla a la lista de fichas y devuelve dónde queda el cursor.
  function edita(f, c, t) {
    if (t === '⌫') { if (c) f.splice(--c, 1); return c; }
    if (t === '◀') return Math.max(0, c - 1);
    if (t === '▶') return Math.min(f.length, c + 1);
    f.splice(c, 0, t === 'x²' ? '²' : t);
    return c + 1;
  }
  addEventListener('keydown', e => {
    const enBorrador = $('borrador').open;
    if (enBorrador ? $('b-escribir').hidden : $('paso-formula').hidden || $('pregunta').hidden || $('estudiar').hidden) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.tagName === 'BUTTON' && e.key === 'Enter') return;
    const t = { Backspace: '⌫', ArrowLeft: '◀', ArrowRight: '▶', Enter: 'Listo', '*': '×', '/': '÷', '-': '−', '.': ',', '^': 'x²' }[e.key]
      || LETRAS.find(l => l === e.key) || LETRAS.find(l => l.toLowerCase() === e.key.toLowerCase()) || e.key;
    if (FIJAS.includes(t) || CIFRAS.includes(t) || LETRAS.includes(t)) { e.preventDefault(); (enBorrador ? pulsarB : pulsar)(t); }
  });
  function pintar() {
    $('pasos').replaceChildren(...ecs.map((e, i) => {
      const b = crea('button');
      b.type = 'button'; b.append(F.dibujar(e.ec), crea('span', '✕')); b.setAttribute('aria-label', `Quitar el paso ${i + 1}`);
      b.addEventListener('click', () => { ecs.splice(i, 1); pintar(); });
      return b;
    }));
    pintaLienzo($('lienzo'), $('lectura'), fichas, cursor, i => { cursor = i; pintar(); });
    $('aviso').textContent = '';
  }
  function pintaLienzo(l, lectura, f, c, mover) {
    l.replaceChildren();
    f.forEach((t, i) => {
      if (i === c) l.append(crea('i'));
      const b = crea('button', t);
      b.type = 'button'; b.tabIndex = -1;
      b.addEventListener('click', () => mover(i + 1));
      l.append(b);
    });
    if (c === f.length) l.append(crea('i'));
    lectura.replaceChildren();
    try { lectura.append(F.dibujar(F.leer(f))); } catch { /* a medio escribir */ }
  }

  // ---- Borrador: papel y calculadora. No sabe qué se pregunta, así que ni corrige ni da pistas ----
  const hojas = new Map();
  let hoja = null, quien = null, leida = null;
  const corto = n => Number(n.toPrecision(6)).toLocaleString('es-ES', { useGrouping: false, maximumFractionDigits: 12 });
  function abrirBorrador(datos, enunciado, fig) {
    quien = datos;
    if (!hojas.has(datos.pregunta)) hojas.set(datos.pregunta, { fichas: [], cursor: 0, lineas: [] });
    hoja = hojas.get(datos.pregunta);
    $('b-enunciado').textContent = enunciado;
    $('b-figura').replaceChildren(...(fig ? [dibujo(fig, {})] : []));
    ponTeclas($('b-teclado'), pulsarB);
    pintarHoja(); $('borrador').showModal(); $('b-arriba').scrollTop = 0;
  }
  function pintarHoja() {
    $('b-escribir').hidden = false; $('b-datos').hidden = true; $('b-aviso').textContent = '';
    pintaLienzo($('b-lienzo'), $('b-lectura'), hoja.fichas, hoja.cursor, i => { hoja.cursor = i; pintarHoja(); });
    $('b-lineas').replaceChildren(...hoja.lineas.map(x => {
      const d = crea('div'), b = crea('button', `${x.inc ? x.inc + ' = ' : '= '}${x.r}`);
      b.type = 'button'; b.setAttribute('aria-label', `Usar ${x.r}`);
      b.addEventListener('click', () => { for (const t of x.r.replace('-', '−')) hoja.cursor = edita(hoja.fichas, hoja.cursor, t); pintarHoja(); });
      d.append(F.dibujar(x.n), b); return d;
    }));
  }
  function pulsarB(t) {
    if (t !== 'Listo') { hoja.cursor = edita(hoja.fichas, hoja.cursor, t); return pintarHoja(); }
    try { leida = F.leer(hoja.fichas); } catch (e) { $('b-aviso').textContent = e.message; return; }
    const vs = [...F.variables(leida)];
    if (!vs.length) return leida.t === '=' ? void ($('b-aviso').textContent = 'No hay ninguna letra que calcular') : calculada(null, F.valor(leida, {}), {});
    $('b-pide').textContent = leida.t === '=' ? 'Deja vacío lo que quieras calcular.' : 'Pon el valor de cada letra.';
    $('b-campos').replaceChildren(...vs.map(v => { const l = crea('label', v), i = crea('input'); i.name = v; i.inputMode = 'decimal'; i.autocomplete = 'off'; l.append(i); return l; }));
    $('b-aviso-datos').textContent = ''; $('b-escribir').hidden = true; $('b-datos').hidden = false;
    $('b-campos').querySelector('input').focus();
  }
  $('b-datos').addEventListener('submit', e => {
    e.preventDefault();
    const d = {}, vacias = [], avisa = t => { $('b-aviso-datos').textContent = t; };
    for (const i of $('b-campos').querySelectorAll('input')) {
      if (!i.value.trim()) { vacias.push(i.name); continue; }
      d[i.name] = P.numero(i.value);
      if (Number.isNaN(d[i.name])) return avisa(`El valor de ${i.name} no es un número`);
    }
    if (leida.t !== '=') return vacias.length ? avisa('Falta el valor de ' + vacias[0]) : calculada(null, F.valor(leida, d), d);
    if (vacias.length !== 1) return avisa(vacias.length ? 'Solo puede quedar una letra vacía' : 'Deja vacía la letra que buscas');
    calculada(vacias[0], F.resolver(leida, vacias[0], d), d);
  });
  function calculada(inc, r, datos) {
    const vale = r !== null && Number.isFinite(r);
    registrar('borrador', { ...quien, formula: hoja.fichas.join(' '), datos, incognita: inc, resultado: vale ? r : null });
    if (!vale) { const a = $('b-datos').hidden ? 'b-aviso' : 'b-aviso-datos'; $(a).textContent = 'No sale ningún valor'; return; }
    document.activeElement?.blur();
    hoja.lineas.push({ n: leida, inc, r: corto(r) }); hoja.fichas = []; hoja.cursor = 0;
    pintarHoja(); $('b-arriba').scrollTop = $('b-arriba').scrollHeight;
  }
  $('b-cambiar').addEventListener('click', pintarHoja);
  $('b-cerrar').addEventListener('click', () => $('borrador').close());
  $('abrir-borrador').addEventListener('click', () => abrirBorrador({ pregunta: q.c.id }, junta(q.enunciado), q.figura));
  // Lee el lienzo, cambiando las letras confundidas con otra parecida.
  function leida1(inc) {
    const x = q.cuenta ? { fichas, avisos: [] } : P.arreglaLetras(q.c, fichas);
    const e = { s: x.fichas.join(' '), ec: F.comoEcuacion(F.leer(x.fichas), inc) };
    avisoLetras.push(...x.avisos.filter(t => !avisoLetras.includes(t)));
    return e;
  }
  const sinDato = ec => [...F.variables(ec)].filter(v => v !== q.c.incognita && !(v in q.mostrados));
  // La letra que se busca. En una cuenta suelta vale también la que él haya dejado sola en la última fórmula.
  function incognita() {
    if (!q.cuenta) return q.c.incognita;
    const k = q.cuenta.incognita, u = ecs.at(-1)?.ec;
    return !u || ecs.some(e => F.variables(e.ec).has(k)) ? k : u.a.t === 'var' ? u.a.v : u.b.t === 'var' ? u.b.v : k;
  }
  function trasCuenta() {
    try {
      if (fichas.length || !ecs.length) ecs = [...ecs, leida1(ecs.length || fichas.includes('=') ? null : q.cuenta.incognita)];
    } catch (e) { $('aviso').textContent = e.message; return; }
    $('pista').textContent = '';
    aDatos();
  }
  // Ha hecho la cuenta directamente con los números del enunciado, en uno o varios pasos: vale por el resultado.
  const conNumeros = () => q.c.tipo === 'calculo' && ecs.length > 0 && !unida && !ecs.some(e => [...F.variables(e.ec)].some(v => v in q.mostrados)) && F.resolverSistema(ecs.map(e => e.ec), q.c.incognita, {}) !== null;
  function trasFormula() {
    if (q.cuenta) return trasCuenta();
    const inc = q.c.incognita;
    try {
      if (q.c.tipo === 'calculo') {
        const antes = ecs; if (fichas.length) ecs = [...ecs, leida1(ecs.length ? undefined : inc)];
        if (conNumeros()) { $('pista').textContent = ''; return aDatos(); }
        ecs = antes;
      }
      if (!ecs.length) ecs = [leida1(inc)];
      else {
        const todas = fichas.length ? [...ecs, leida1()] : ecs;
        if (!todas.some(e => F.variables(e.ec).has(inc))) throw new Error(`No aparece ${inc}, que es lo que te piden. Añade otro paso`);
        ecs = todas;
        // Con varias fórmulas, unirlas es cosa suya. Si la última ya las une, sirve tal cual.
        if (q.c.tipo === 'calculo' && ecs.length > 1) {
          const u = ecs.at(-1);
          if (F.variables(u.ec).has(inc) && !sinDato(u.ec).length) { unida = u; ecs = ecs.slice(0, -1); } else return aUnir();
        }
      }
    } catch (e) { $('aviso').textContent = e.message; return; }
    $('pista').textContent = avisoLetras.join(' ');
    if (q.c.tipo === 'calculo') aDatos(); else aOpciones();
  }
  // Unirlas no es volver a escribir: mueve las piezas él. La app no dice si va bien hasta corregir.
  function aUnir() {
    unida = null; $('pista').textContent = avisoLetras.join(' ');
    Union.monta($('union'), { ecs: ecs.map(e => e.ec), inc: q.c.incognita, alTerminar: ec => { unida = { s: F.texto(ec), ec }; aDatos(); } });
    paso('unir');
  }
  const usadas = () => unida ? [unida] : ecs;
  $('sin-unir').addEventListener('click', () => { unida = null; aDatos(); });
  $('cambiar-formulas').addEventListener('click', () => { unida = null; aFormula(true); });
  $('otro-paso').addEventListener('click', () => {
    try { ecs.push(leida1()); }
    catch (e) { $('aviso').textContent = e.message; return; }
    fichas = []; cursor = 0; pintar();
  });
  // Al volver al lienzo, el último paso queda otra vez para editar.
  function aFormula(directo) {
    if (directo !== true && ecs.length > 1 && !q.cuenta && !conNumeros()) return aUnir();
    const u = unida || ecs.pop(); unida = null;
    fichas = u ? u.s.split(' ') : []; cursor = fichas.length;
    pintar(); paso('formula');
  }

  // ---- Datos y resultado ----
  function aDatos() {
    $('tu-formula').replaceChildren(...usadas().map(e => { const x = crea('span'); x.append(F.dibujar(e.ec)); return x; }));
    $('vacios').hidden = !q.cuenta && usadas().length < 2; $('vacios').textContent = q.cuenta ? 'Deja vacía la letra que buscas.' : 'Deja vacío lo que el enunciado no dé.';
    const f = $('datos');
    f.replaceChildren();
    // Lo que ya sale de sus propias fórmulas no se pregunta.
    const inc = incognita(), sale = q.cuenta || conNumeros() ? F.propagar(ecs.map(e => e.ec), {})?.d || {} : {};
    // En una cuenta suelta él dice cuál es la letra que busca, dejándola vacía: la I puede ser la de línea o la de la bobina.
    const letras = [...new Set(usadas().flatMap(e => [...F.variables(e.ec)]))].filter(v => v !== inc && !(v in sale));
    if (q.cuenta && letras.length && !(inc in sale)) letras.push(inc);
    for (const v of letras) {
      const l = crea('label', v), i = crea('input'), u = crea('span', q.c.vars?.[v]?.unidad === 'pares' ? '' : q.c.vars?.[v]?.unidad || UNIDAD[v] || '');
      i.name = v; i.inputMode = 'decimal'; i.autocomplete = 'off';
      if (puestos && v in puestos) i.value = P.cifras(puestos[v]);
      l.append(i, u); f.append(l);
    }
    $('aviso-datos').textContent = '';
    if (!f.childElementCount) return calcular({});
    paso('datos');
    f.querySelector('input')?.focus();
  }
  $('volver').addEventListener('click', () => aFormula());
  $('revisar').addEventListener('click', () => { revisiones++; aFormula(); });
  $('datos').addEventListener('submit', ev => {
    ev.preventDefault();
    const v = {}, campos = [...$('datos').querySelectorAll('input')];
    let busca = incognita();
    if (q.cuenta) {
      const vacias = campos.filter(i => !i.value.trim()).map(i => i.name);
      if (!vacias.length) { $('aviso-datos').textContent = 'Deja vacía la letra que buscas'; return; }
      if (!vacias.includes(busca) && campos.some(i => i.name === busca)) busca = vacias.at(-1);
      const falta = vacias.find(x => x !== busca);
      if (usadas().length < 2 && falta) { $('aviso-datos').textContent = 'Falta el valor de ' + falta; return; }
    }
    for (const i of campos) {
      if ((usadas().length > 1 || i.name === busca) && !i.value.trim()) continue;
      v[i.name] = P.numero(i.value);
      if (Number.isNaN(v[i.name])) { $('aviso-datos').textContent = 'Falta el valor de ' + i.name; i.focus(); return; }
    }
    calcular(v, busca);
  });
  function calcular(v, inc = incognita()) {
    const us = usadas(), r = us.length > 1 ? F.resolverSistema(us.map(e => e.ec), inc, v) : F.resolver(us[0].ec, inc, v);
    if (r === null && us.length > 1) { $('aviso-datos').textContent = `Con esto no se puede sacar ${inc}. Rellena algún dato más o añade otro paso.`; if ($('paso-datos').hidden) paso('datos'); return; }
    document.activeElement?.blur();
    puestos = v; resultado = r;
    $('resultado').textContent = resultado === null ? 'No sale ningún valor' : `${inc} = ${P.conUnidad(resultado, q.unidad)}`;
    paso('resultado');
  }

  // ---- Respuesta escrita: sin opciones no se puede sacar por descarte ----
  function aEscribir() {
    elegida = null; $('no-lo-se').hidden = ayuda; $('hueco').onkeydown = null;
    ponHueco(v => { elegida = v; $('confianza').hidden = !(v && v.length); });
    paso('escribir'); $('hueco').querySelector('input')?.focus({ preventScroll: true });
  }
  // El hueco donde se escribe. Avisa de cada cambio con la respuesta, o null si aún no se puede dar.
  function ponHueco(cambia) {
    const e = q.escribe, h = $('hueco'); let elegida = null; h.disabled = false;
    const lista = () => cambia(elegida);
    const boton = (t, clase, f) => { const b = crea('button', t, clase); b.type = 'button'; b.addEventListener('click', () => f(b)); return b; };
    if (e.modo === 'bandas') {
      const puestas = [null, null, null]; let i = 0;
      const cuerpo = crea('div'), colores = crea('div'); cuerpo.id = 'cuerpo'; colores.id = 'colores';
      const pinta = () => [...cuerpo.children].forEach((b, k) => {
        b.style.background = puestas[k] === null ? '' : P.COLORES[puestas[k]][1];
        b.className = puestas[k] === null ? '' : 'puesta'; b.setAttribute('aria-pressed', k === i);
        b.setAttribute('aria-label', `Banda ${k + 1}: ${puestas[k] === null ? 'vacía' : P.COLORES[puestas[k]][0]}`);
      });
      cuerpo.append(...[0, 1, 2].map(k => boton('', '', () => { i = k; pinta(); })));
      // Por orden alfabético: en el orden del código se podrían contar.
      colores.append(...P.COLORES.map((c, n) => [...c, n]).sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([nombre, tono, n]) => {
        const b = boton('', '', () => {
          puestas[i] = n;
          const hueco = puestas.indexOf(null); i = hueco < 0 ? Math.min(i + 1, 2) : hueco;
          elegida = hueco < 0 ? [...puestas] : null;
          pinta(); lista();
        });
        b.style.background = tono; b.setAttribute('aria-label', nombre); return b;
      }));
      h.replaceChildren(cuerpo, colores); return pinta();
    }
    const i = crea('input'), fila = crea('div', '', 'medida');
    i.autocomplete = 'off'; i.setAttribute('autocapitalize', e.modo === 'hex' ? 'characters' : 'none'); i.spellcheck = false;
    i.inputMode = e.modo === 'bin' ? 'numeric' : e.modo === 'numero' || e.modo === 'ohmios' ? 'decimal' : 'text';
    i.setAttribute('aria-label', 'Tu respuesta');
    let sufijo = e.modo === 'ohmios' ? null : '';
    const lee = () => { const t = i.value.trim(); elegida = t && /[\p{L}\d+]/u.test(t) && (sufijo !== null || /[kKM]/.test(t)) ? t + (/[kKM]/.test(t) && sufijo !== '' ? '' : sufijo) : null; lista(); };
    i.addEventListener('input', lee);
    i.addEventListener('keydown', ev => { if (ev.key === 'Enter') i.blur(); });
    if (e.modo === 'numero') fila.append(boton('±', 'suave', () => { i.value = /^[-−]/.test(i.value) ? i.value.slice(1) : '−' + i.value; lee(); }));
    fila.append(i);
    if (e.unidad) fila.append(crea('span', e.unidad));
    h.replaceChildren(fila);
    if (e.modo === 'ohmios') {
      const t = crea('div', '', 'trio');
      t.append(...[['Ω', ''], ['kΩ', 'k'], ['MΩ', 'M']].map(([u, x]) => boton(u, 'suave', b => { sufijo = x; for (const y of t.children) y.setAttribute('aria-pressed', y === b); lee(); })));
      h.append(t);
    }
  }

  // ---- Opciones ----
  function aOpciones() {
    $('mi-formula').replaceChildren(...ecs.map(e => F.dibujar(e.ec)));
    $('opciones').replaceChildren(...q.opciones.map(o => {
      const b = crea('button', o.t);
      b.type = 'button'; b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => {
        elegida = o;
        for (const x of $('opciones').children) x.setAttribute('aria-pressed', x === b);
        $('confianza').hidden = false;
      });
      return b;
    }));
    paso('opciones');
  }

  // ---- Respuesta ----
  $('seguro').addEventListener('click', () => responder(true));
  $('dudo').addEventListener('click', () => responder(false));
  async function responder(seguro) {
    if (!$('paso-final').hidden) return;
    const conFormula = !!ecs.length, escrita = !puestos && !!q.escribe;
    const formulaBien = conFormula && conNumeros() && Math.abs(resultado / q.verdad - 1) < 0.01 ? true : conFormula && !q.cuenta ? P.formulaBien(q.c, usadas().map(e => e.ec)) || P.otrasLetras(q, usadas(), puestos) : null;
    let acierto;
    if (puestos && q.cuenta) {
      acierto = P.cuentaBien(q.cuenta, resultado);
      if (!acierto) fallo = P.falloCuenta(q.cuenta, resultado);
    } else if (puestos) {
      acierto = formulaBien && resultado !== null && Math.abs(resultado / q.verdad - 1) < 0.01;
      if (!acierto) fallo = P.fallo(q, formulaBien, resultado, puestos);
      if (unida && !formulaBien && ecs.length > 1 && P.formulaBien(q.c, ecs.map(e => e.ec))) fallo = { tipo: 'union', porque: 'Tus fórmulas de partida están bien. El fallo está al despejar o al unirlas. Tú has llegado a esto:' };
    } else if (escrita) {
      document.activeElement?.blur();
      acierto = P.corrige(q, elegida);
      if (!acierto) fallo = P.falloEscrito(q, elegida);
      $('hueco').disabled = true; $('no-lo-se').hidden = true; $('pista').textContent = '';
    } else {
      acierto = !!elegida.ok && formulaBien !== false;
      const casi = formulaBien === false && ecs.length === 1 && P.casi(q.c, ecs[0].ec);
      if (casi) fallo = { tipo: 'formula', porque: casi.texto };
      else if (!elegida.ok) fallo = { tipo: elegida.tipo, porque: elegida.porque };
      else if (!acierto) fallo = { tipo: 'formula', porque: 'Has elegido bien, pero la fórmula que has escrito no es la correcta.' };
      $('pista').textContent = '';
      [...$('opciones').children].forEach((b, i) => {
        const o = q.opciones[i];
        b.disabled = true;
        if (o.ok) { b.className = 'ok'; b.append(crea('span', '✓')); }
        else if (o === elegida) { b.className = 'no'; b.append(crea('span', '✗')); }
      });
    }
    const v = $('veredicto');
    v.textContent = acierto ? (ayuda && !q.repeticion ? 'Correcto. Volverá a salir para que se te quede' : seguro ? 'Correcto' : 'Correcto, pero con dudas: volverá a salir pronto') : elegida?.ok ? 'La opción es buena, la fórmula no' : 'No es correcto';
    v.className = acierto ? 'bien' : 'mal';
    // Lo que no se ha acertado sale otra vez, la misma: en el segundo rato del día o, si es práctica o un tema elegido, al final de la sesión.
    const falla = !acierto || ayuda, alFinal = falla && (q.repeticion || libre || origen === 'temario' && !acierto) && (q.t.vez || 1) < VECES;
    $('porque').hidden = acierto; $('porque').open = false; $('explicacion').hidden = true; $('mala').hidden = false; $('ver').hidden = false;
    $('siguiente').textContent = cola.length || alFinal ? 'Siguiente' : 'Terminar';
    $('paso-final').hidden = false; $('confianza').hidden = $('abrir-borrador').hidden = $('mejor-formula').hidden = true; hojas.delete(q.c.id); $('revisar').hidden = $('creible').hidden = true;
    corregir(acierto, seguro, escrita);
    v.focus({ preventScroll: true });
    if (!q.repeticion) {
      hechas++;
      if (ayuda) marcador.aprendiendo++;
      else if (acierto && seguro) marcador.bien++;
      else if (acierto) marcador.dudas++;
      else { if (seguro) marcador.seguroMal++; marcador.fallos[fallo.tipo] = (marcador.fallos[fallo.tipo] || 0) + 1; }
      if (falla) marcador.luego++;
    } else { repHechas++; if (!falla) marcador.repBien++; if (alFinal) repTotal++; }
    if (alFinal) cola.push({ c: q.c, fija: q.reves ?? q.variante, reves: q.reves !== undefined, repeticion: true, vez: (q.t.vez || 1) + 1 });
    pintarCuenta(true);
    await registrar('respuesta', {
      pregunta: q.c.id, rev: q.c.rev, modo: puestos ? 'formula' : escrita ? 'escrita' : conFormula ? 'formula+opciones' : 'opciones', variante: q.variante, enunciado: q.enunciado, ...(q.c.variantes[q.variante].otros ? { mismo: true } : {}),
      primeraEleccion: primeraEleccion === null || q.c.formula && !q.conFormula ? null : primeraEleccion, seDeduce: !!q.c.formula, formula: conFormula ? ecs.map(e => e.s).join(' ; ') + (unida ? ' => ' + unida.s : '') : null, formulaBien, puestos, resultado,
      opciones: puestos || escrita ? null : q.opciones.map(o => o.t), elegida: puestos ? null : escrita ? (Array.isArray(elegida) ? elegida.map(i => P.COLORES[i][0]).join(', ') : elegida) : elegida.t, correcta: q.correcta,
      acierto, seguro, fallo: fallo?.tipo ?? null, ayuda, revisiones, segundos: Math.round((Date.now() - inicio) / 1000), libre, extra, repeticion: q.repeticion, ...(etapa === 'practica' ? { practica: true } : {}), ...(etapa === 'segundo' ? { rato: 2 } : {}), ...(q.reves !== undefined ? { reves: q.reves } : {}), ...(q.t.soloDato ? { soloDato: true } : {})
    });
  }
  // La cuenta resuelta: primero con letras, si hay fórmula, y luego con los números del enunciado.
  function cuentaHecha(k) {
    const d = crea('div', '', 'derivada'), pon = (t, l) => { if (l.length) d.append(crea('span', t), ...l.map(pintaFormula)); };
    pon('La fórmula', k.formulas); pon('Con los números', k.cuenta);
    return d;
  }
  // Lo que se le contestó sobre este tema, a mano por si vuelve la duda.
  const respuestasDe = id => (banco.avisos || []).filter(a => a.pregunta === id && a.texto && a.estado !== 'juntos').map(a => { const d = crea('details'); d.append(crea('summary', 'Respuesta a tu aviso'), ...a.texto.split('\n').map(t => crea('p', t))); return d; });
  function explicar() {
    const x = $('explicacion'), e = q.c.explicacion;
    x.replaceChildren();
    if (q.escribe || q.cuenta && puestos) x.append(crea('p', `Respuesta: ${q.correcta}`, 'tuyo'));
    x.append(...queEs(q.c)); if (e.dibujo) x.append(dibujo(e.dibujo));
    x.append(crea('p', q.v.explica || P.rellena(e.texto, q.m)));
    if (q.c.formula) x.append(pintaFormula(q.c.formula), ...(q.c.pasos && fallo ? derivada(q.c) : []));
    if (q.cuenta) x.append(cuentaHecha(q.cuenta));
    if (e.piezas) x.append(piezas(e.piezas, q.m));
    if (e.tabla) x.append(tabla(e.tabla, q.m));
    x.append(...ampliacion(q.c));
    if (e.despeje) {
      if (e.despeje !== q.c.formula) x.append(pintaFormula(e.despeje));
      x.append(sustituida(q));
      x.append(crea('p', `${q.c.incognita} = ${q.correcta}`, 'tuyo'));
    }
    x.append(...respuestasDe(q.c.id));
    x.hidden = false;
  }
  // ---- La corrección, según cómo haya respondido ----
  // Bien y seguro, nada. Con dudas, la clave. Mal, su respuesta junto a la buena, la diferencia y solo el trozo de explicación de esa pregunta.
  const VECES = 3;
  let leyendo = null;
  const frases = (t, n) => t.split(/(?<=[.?!])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/).slice(0, n).join(' ');
  function corregir(acierto, seguro, escrita) {
    const x = $('correccion'), c = q.c, pre = c.variantes[q.reves ?? q.variante], texto = q.v.explica || P.rellena(c.explicacion.texto, q.m), calculo = !!q.cuenta || c.tipo === 'calculo';
    const entender = pre.entender || c.tras || c.formula || calculo, clave = pre.clave || (calculo ? '' : frases(texto, 1)), p = (t, k) => crea('p', t, k);
    const cuenta = () => q.cuenta ? [cuentaHecha(q.cuenta)] : c.tipo === 'calculo' ? [...(c.explicacion.despeje !== c.formula ? [pintaFormula(c.explicacion.despeje)] : []), sustituida(q), p(`${c.incognita} = ${q.correcta}`, 'tuyo')] : [pintaFormula(c.formula)];
    x.replaceChildren(); $('copia').hidden = true; $('siguiente').hidden = false; $('tapar-buena').hidden = true;
    const caso = acierto && (seguro || ayuda) ? 'bien' : acierto ? 'dudas' : entender ? 'mal-entender' : 'mal-dato';
    if (caso === 'dudas') {
      if (escrita || q.cuenta && puestos) x.append(p(`Respuesta: ${q.correcta}`, 'tuyo'));
      if (clave) x.append(p(clave)); if (calculo || c.formula) x.append(...cuenta());
    } else if (!acierto) {
      if (escrita || puestos) {
        const d = crea('div', '', 'pareja'), suya = puestos ? resultado === null ? 'Ningún valor' : P.conUnidad(resultado, q.unidad) : Array.isArray(elegida) ? elegida.map(i => P.COLORES[i][0]).join(', ') : elegida;
        for (const [t, y, k] of [['La tuya', suya, 'no'], ['La buena', q.correcta, 'ok']]) { const z = crea('div', '', k); z.append(crea('small', t), crea('b', y)); d.append(z); }
        x.append(d);
      }
      if (fallo?.porque || clave) x.append(p(fallo?.porque || clave, 'tuyo'));
      if (fallo?.tipo === 'union') x.append(F.dibujar(unida.ec));
      // Una pregunta del revés usa el trozo de la original: la relación es la misma.
      const trozo = pre.trozo && P.rellena(pre.trozo, q.m);
      if (trozo) x.append(p(trozo), ...(pre.trozoDibujo && c.explicacion.dibujo && !q.figura ? [dibujo(c.explicacion.dibujo)] : [])); else if (entender) x.append(p(frases(texto, 3)));
      if (calculo || c.formula) x.append(...cuenta());
      // Lo que se contesta de memoria lo escribe él antes de seguir.
      if (!puestos && !ecs.length && !q.cuenta) { $('tapar-buena').hidden = false; $('siguiente').hidden = true; }
    }
    x.hidden = !x.childElementCount;
    empiezaALeer(caso, { trozo: !!pre.trozo });
  }
  $('tapar-buena').addEventListener('click', () => {
    paraDeLeer();
    let suya = null;
    const bien = ok => {
      const v = $('veredicto'); v.textContent = ok ? 'Eso es' : 'Todavía no. La buena es: ' + q.correcta; v.className = ok ? 'bien' : 'mal';
      leyendo.copia = [leyendo.copia, ok ? 'bien' : 'mal'].filter(Boolean).join(' ');
      if (!ok) return;
      $('copia').hidden = true; $('siguiente').hidden = $('ver').hidden = false; $('hueco').disabled = true; for (const b of $('opciones').children) b.disabled = true;
      $('siguiente').focus({ preventScroll: true });
    };
    for (const i of ['correccion', 'explicacion', 'ver', 'porque', 'tapar-buena']) $(i).hidden = true;
    $('veredicto').textContent = 'Ahora tú'; $('veredicto').className = ''; $('copia').hidden = false; $('comprobar').hidden = true;
    if (q.escribe) {
      ponHueco(v => { suya = v; $('comprobar').hidden = !(v && v.length); }); $('comprobar').onclick = () => bien(P.corrige(q, suya));
      $('hueco').onkeydown = e => { if (e.key === 'Enter' && !$('comprobar').hidden) { e.preventDefault(); $('comprobar').click(); } };
      $('hueco').querySelector('input')?.focus({ preventScroll: true });
    } else $('opciones').replaceChildren(...P.mezcla(q.opciones).map(o => { const b = crea('button', o.t); b.type = 'button'; b.addEventListener('click', () => { b.className = o.ok ? 'ok' : 'no'; bien(!!o.ok); }); return b; }));
    window.scrollTo(0, 0);
  });
  $('sin-copia').addEventListener('click', () => { leyendo.copia = 'saltada'; $('siguiente').click(); });
  $('ver').addEventListener('click', () => { document.activeElement?.blur(); $('ver').hidden = true; leyendo.antes = segundosLeidos(); leyendo.entera = true; explicar(); });
  // Cuánto lee: tiempo con la app a la vista, desde que sale la corrección hasta que sigue o la tapa.
  const ahoraLeido = () => { tic(); return reloj.total; };
  const segundosLeidos = () => leyendo.fin ?? ahoraLeido() - leyendo.desde;
  function empiezaALeer(caso, mas = {}) { leyendo = { caso, desde: ahoraLeido(), ...mas }; }
  function paraDeLeer() { if (leyendo) leyendo.fin = segundosLeidos(); }
  function apuntaLectura() {
    if (!leyendo) return;
    const l = leyendo, s = segundosLeidos(); leyendo = null;
    const motivo = l.caso === 'ficha' ? '' : $('motivo').value.trim();
    registrar('lectura', { pregunta: q.c.id, variante: q.variante, repeticion: q.repeticion, caso: l.caso, segundos: +s.toFixed(1), ...(l.trozo ? { trozo: true } : {}), entera: l.entera ? +Math.max(0, s - l.antes).toFixed(1) : null, ...(l.copia ? { copia: l.copia } : {}) });
    if (motivo && fallo) registrar('motivo', { pregunta: q.c.id, fallo: fallo.tipo, motivo, libre });
  }
  $('siguiente').addEventListener('click', () => { apuntaLectura(); $('revisar').hidden = $('creible').hidden = false; siguiente(); });
  $('mala').addEventListener('click', () => Avisos.abrir('fallo'));
  // ---- Avisos: dónde está y qué tenía delante ----
  const visible = l => l.find(x => $(x) && !$(x).hidden) || null;
  function dondeEsta() {
    const pantalla = !$('estudiar').hidden ? visible(['inicio', 'pregunta', 'cierre', 'resumen', 'avisos', 'examen', 'entrega', 'nota', 'recorrido', 'mapa']) : !$('temario').hidden ? 'temario' : 'progreso', d = { pantalla };
    if ($('tema').open) return { ...d, pantalla: 'tema', pregunta: abierto?.id, rev: abierto?.rev, titulo: $('tema-titulo').textContent };
    if (pantalla === 'pregunta' && q) Object.assign(d, { paso: visible(PASOS.map(x => 'paso-' + x).reverse()), pregunta: q.c.id, rev: q.c.rev, variante: q.variante, enunciado: q.enunciado, correcta: q.correcta, elegida: elegida?.t ?? elegida ?? null, formula: [...ecs.map(e => e.s), fichas.join(' ')].filter(Boolean).join(' ; ') || null, puestos, resultado });
    if (pantalla === 'recorrido' && rec) { const paso = visible(['rec-paso', 'rec-escribir', 'rec-espera', 'rec-comparar', 'rec-correccion', 'rec-hueco']), p = parteDe() || rec.r.pasos[rec.i]; Object.assign(d, { paso, recorrido: rec.r.id, escritos: rec.escritos, ...(['rec-paso', 'rec-hueco'].includes(paso) && p ? { pregunta: p.pregunta, rev: idConcepto(p.pregunta)?.rev } : {}), enunciado: paso === 'rec-paso' ? $('rec-pregunta').textContent : $('rec-titulo').textContent }); }
    if (pantalla === 'examen') d.enunciado = $('ex-enunciado').textContent;
    return d;
  }
  const versionApp = async () => (await caches.keys().catch(() => [])).filter(k => k.startsWith('app-estudio-')).join();
  Avisos.monta({ donde: dondeEsta, guardar: async d => {
    await registrar('aviso', { ...d, version: await versionApp(), ventana: innerWidth + '×' + innerHeight });
    // Con un fallo, esa pregunta ya no vuelve a salir en esta sesión.
    if (d.clase === 'fallo' && d.pregunta) cola = cola.filter(t => t.c.id !== d.pregunta);
    sincronizar('aviso'); if (!$('inicio').hidden && !$('estudiar').hidden) pintarInicio();
  } });
  async function verAvisos() {
    const ev = await E.eventos(), nuevas = Avisos.nuevas(banco, ev);
    $('avisos-lista').replaceChildren(...Avisos.lista(banco, ev, e => idConcepto(e.pregunta)?.nombre || banco.recorridos.find(r => r.id === e.recorrido)?.titulo || (e.tipo === 'cierre' ? 'Fin de sesión' : '')));
    muestra('avisos'); window.scrollTo(0, 0); $('avisos-titulo').focus({ preventScroll: true });
    for (const a of nuevas) await registrar('leida', { aviso: a.id });
  }
  $('ver-avisos').addEventListener('click', verAvisos); $('avisos-volver').addEventListener('click', () => { pintarInicio(); sincronizar('avisos'); });

  // ---- Un concepto por pasos: se contesta antes de ver cada explicación y al final se escribe entero ----
  // Cada paso contestado queda como pregunta de repaso y vuelve al día siguiente. Repetirlo entero no cuenta.
  let rec = null;
  const idConcepto = id => banco.conceptos.find(c => c.id === id);
  const apunte = (r, ev) => ev.filter(e => e.tipo === 'apunte' && e.recorrido === r.id).sort((a, b) => a.hora < b.hora ? 1 : -1)[0];
  const hechos = (r, ev) => r.pasos.filter(p => ev.some(e => e.tipo === 'respuesta' && e.pregunta === p.pregunta)).length;
  const terminada = (r, ev) => r.encargo ? !!apunte(r, ev) : hechos(r, ev) === r.pasos.length;
  const partesDe = m => m.partes.map(id => banco.recorridos.find(r => r.id === id));
  const puntosDe = m => [...m.datos, ...partesDe(m).flatMap(r => r.pasos)];

  // El mapa del concepto: todo lo preguntable, qué parte está vista y las preguntas finales.
  const ESTADO = { sabida: ['k1', 'te lo sabes'], vista: ['k2', 'en estudio'], nueva: ['k0', 'sin ver'] };
  // Las respuestas de la vuelta en curso y la última vuelta terminada.
  function vueltas(m, ev) {
    const o = ev.filter(e => e.recorrido === m.id && (e.tipo === 'final' || e.tipo === 'final-fin')).sort((a, b) => a.hora < b.hora ? -1 : 1);
    const fines = o.filter(e => e.tipo === 'final-fin'), ult = fines.at(-1);
    return { n: fines.length, ult, ahora: o.filter(e => e.tipo === 'final' && (!ult || e.hora > ult.hora)) };
  }
  let mapa = null;
  async function verMapa(m = mapa, destino) {
    mapa = m; origen = 'temario'; ver('estudiar');
    const ev = Repaso.corregidos(banco, await E.eventos()), est = Repaso.sesion(banco, ev, new Date(), TOPE).est, partes = partesDe(m), puntos = puntosDe(m);
    const como = id => est.get(id)?.sabida ? 'sabida' : ev.some(e => e.tipo === 'respuesta' && e.pregunta === id) ? 'vista' : 'nueva', cuenta = k => puntos.filter(p => como(p.pregunta) === k).length;
    const trozos = Object.keys(ESTADO).map(k => [cuenta(k), ESTADO[k][1], ESTADO[k][0]]);
    $('mapa-titulo').textContent = m.titulo;
    $('mapa-resumen').replaceChildren(crea('p', `${puntos.length} puntos preguntables, ${cuantos(puntos.length - cuenta('nueva'), 'visto', 'vistos')}`, 'cifra'), barra(puntos.length, trozos), leyenda(trozos));
    // Lo ya visto se puede abrir para releerlo; lo demás no enseña nada antes de contestarlo.
    const punto = (id, nombre) => {
      const k = como(id), li = crea('li'), marca = crea('i', '', ESTADO[k][0]);
      if (k === 'nueva') { const d = crea('div'); d.append(marca, nombre); li.append(d); return li; }
      const d = crea('details'), t = crea('summary'), c = idConcepto(id), e = c.explicacion; t.append(marca, nombre); d.append(t); li.append(d);
      d.addEventListener('toggle', () => { if (d.open && d.childElementCount === 1) { const x = crea('div', '', 'explica'); x.append(...(e.dibujo ? [dibujo(e.dibujo, {})] : []), crea('p', e.texto), ...(e.tabla ? [tabla(e.tabla, {})] : []), ...ampliacion(c)); d.append(x); } });
      return li;
    };
    const boton = (t, clase, f) => { const b = crea('button', t, clase); b.type = 'button'; b.addEventListener('click', f); return b; };
    const pendiente = partes.find(r => !terminada(r, ev)), costes = Z.costes(ev, new Date());
    $('mapa-partes').replaceChildren(...partes.map((r, i) => {
      const d = crea('div', '', 'parte'), l = crea('ul'), n = hechos(r, ev), listo = terminada(r, ev), datos = m.datos.filter(x => x.donde === r.id);
      l.append(...[...r.pasos, ...datos].map(p => punto(p.pregunta, p.nombre)));
      d.append(crea('h2', partes.length > 1 ? `${i + 1}. ${r.parte}` : r.parte), crea('p', `${r.nivel}. ${listo ? 'Hecha.' + (r.encargo ? ' ' + comoVa(Explica.estado(r, ev)) : '') : n ? `Llevas ${n} de ${r.pasos.length} pasos.` : `Unos ${minutosDe(r.pasos.length * costes.paso + costes.escrita)} minutos.`}`, 'nota'), l);
      if (!listo) d.append(boton((n ? 'Seguir' : 'Empezar') + (partes.length > 1 ? ' esta parte' : ''), r === pendiente ? 'fuerte' : 'suave', () => empezarRec(r)));
      else {
        const f = crea('div', '', 'fila'); if (r.encargo) f.append(boton('Mi explicación', 'suave', () => verApuntes(r)));
        f.append(boton('Repetirla', 'suave', () => empezarRec(r))); d.append(f);
      }
      return d;
    }));
    $('mapa-final').hidden = !m.final.length; $('mapa-fuera').hidden = !m.fuera.length;
    const v = vueltas(m, ev), abierta = partes.filter(r => r.nivel === 'Imprescindible').every(r => hechos(r, ev) === r.pasos.length), nuevos = m.final.filter(id => como(id) !== 'nueva'), N = m.final.length;
    const b = boton(v.ahora.length ? `Seguir: ${v.ahora.length} de ${N}` : v.n ? 'Repetirlas con otros enunciados' : 'Empezar las preguntas', abierta && !v.n ? 'fuerte' : 'suave', () => empezarFinal(m)); b.disabled = !abierta; b.id = 'ir-final';
    $('mapa-final').replaceChildren(crea('h2', 'Preguntas de nivel examen'),
      crea('p', abierta ? `${N} preguntas que mezclan lo anterior. Las que falles o contestes con dudas se quedan como pasos nuevos y vuelven en los repasos.` : `${N} preguntas que no has visto. Se abren al terminar los pasos de las partes imprescindibles.`, 'nota'),
      ...(v.ult ? [crea('p', `Última vez: ${v.ult.seguras} de ${N} bien y seguro${v.ult.dudas ? `, ${v.ult.dudas} con dudas` : ''}${v.ult.mal ? `, ${v.ult.mal} mal` : ''}.`, 'cifra')] : []), b);
    if (nuevos.length) { const l = crea('ul'); l.append(...nuevos.map(id => punto(id, idConcepto(id).nombre))); $('mapa-final').append(crea('h2', 'Pasos nuevos por tus fallos'), l); }
    $('mapa-fuera').querySelector('ul').replaceChildren(...m.fuera.map(t => crea('li', t))); $('mapa-alcance').textContent = m.alcance;
    muestra('mapa');
    if (destino === 'final') $('mapa-final').scrollIntoView(); else window.scrollTo(0, 0);
    $('mapa-titulo').focus({ preventScroll: true });
  }
  $('mapa-volver').addEventListener('click', () => ver('temario'));
  function parteRec(x) {
    for (const y of ['paso', 'escribir', 'espera', 'comparar', 'correccion', 'hueco']) $('rec-' + y).hidden = y !== x;
    muestra('recorrido'); window.scrollTo(0, 0); $('rec-titulo').focus({ preventScroll: true });
  }
  const barraRec = (texto, x) => { $('rec-cuenta').textContent = texto; $('rec-avance').firstElementChild.style.transform = `scaleX(${x})`; };
  const avanceRec = (texto, n) => { $('rec-cuenta').textContent = texto; $('rec-avance').firstElementChild.style.transform = `scaleX(${n / (rec.r.pasos.length + 1)})`; };
  async function empezarRec(r, inicioApp = false) {
    const ev = await E.eventos(), repite = terminada(r, ev);
    rec = { r, repite, i: 0, escritos: [], inicioApp };
    if (!repite) while (rec.i < r.pasos.length && ev.some(e => e.tipo === 'respuesta' && e.pregunta === r.pasos[rec.i].pregunta)) rec.i++;
    pasoRec();
  }
  // Preguntas finales: sin pasos previos a la vista, con dudas o seguro, y cada vuelta con otro enunciado.
  async function empezarFinal(m) {
    const v = vueltas(m, await E.eventos()), ya = new Map(v.ahora.map(e => [e.pregunta, e]));
    rec = { m, final: true, escritos: [], vuelta: v.n, i: 0, r: { id: m.id, pasos: P.mezcla(m.final.filter(id => !ya.has(id))).map(id => ({ pregunta: id, nombre: 'Nivel examen' })) }, hechas: [...ya.values()] };
    rec.total = m.final.length; pasoRec();
  }
  async function cerrarFinal() {
    const h = rec.hechas, bien = h.filter(e => e.acierto && e.seguro).length, dudas = h.filter(e => e.acierto && !e.seguro).length;
    await registrar('final-fin', { recorrido: rec.m.id, vuelta: rec.vuelta, seguras: bien, dudas, mal: h.length - bien - dudas });
    await verMapa(rec.m, 'final'); sincronizar('preguntas finales');
  }
  async function pasoRec() {
    const { r, i } = rec, p = r.pasos[i];
    if (!p) { if (rec.huecos) return salirRec(); if (rec.final) return cerrarFinal(); if (r.encargo) return escribirRec(); await verMapa(mapaDe(r)); return sincronizar('concepto por pasos'); }
    const c = idConcepto(p.pregunta), suya = rec.huecos && rec.preguntas[rec.k], k = rec.final ? rec.vuelta % c.variantes.length : suya ? suya.variante : 0, v = suya ? suya.v : c.variantes[k], opciones = [...P.mezcla([{ t: v.correcta, ok: true }, ...v.falsas]), { t: 'No lo sé', nose: true }];
    rec.inicio = Date.now(); rec.variante = k;
    if (rec.final) { const n = rec.hechas.length; avanceRec(`Pregunta ${n + 1} de ${rec.total}`, 0); $('rec-avance').firstElementChild.style.transform = `scaleX(${n / rec.total})`; }
    else if (rec.huecos) barraRec(`Hueco ${i + 1} de ${r.pasos.length}`, (i + (rec.k + 1) / (rec.preguntas.length + 1)) / r.pasos.length);
    else avanceRec(`Paso ${i + 1} de ${r.pasos.length}`, i);
    $('rec-titulo').textContent = p.nombre; $('rec-pregunta').textContent = junta(v.enunciado);
    $('rec-explica').replaceChildren(); $('rec-seguir').hidden = $('rec-confianza').hidden = true;
    $('rec-opciones').replaceChildren(...opciones.map(o => {
      const b = crea('button', '', o.nose ? 'nose' : ''); b.type = 'button'; b.append(crea('span', o.t));
      b.addEventListener('click', () => {
        if (!rec.final || o.nose) return contestaRec(c, v, opciones, o, false);
        for (const x of $('rec-opciones').children) x.setAttribute('aria-pressed', x === b);
        $('rec-confianza').hidden = false;
        $('rec-dudo').onclick = () => contestaRec(c, v, opciones, o, false); $('rec-seguro').onclick = () => contestaRec(c, v, opciones, o, true);
      });
      return b;
    }));
    // Donde hay que calcular, papel y calculadora a mano: la cuenta la escribe él y luego elige.
    $('rec-cuentas').hidden = !(v.cuenta || rec.final && /\d/.test(v.enunciado)); $('rec-cuentas').onclick = () => abrirBorrador({ pregunta: c.id }, v.enunciado);
    parteRec('paso');
  }
  async function contestaRec(c, v, opciones, o, seguro) {
    $('rec-confianza').hidden = $('rec-cuentas').hidden = true;
    [...$('rec-opciones').children].forEach((b, k) => {
      const x = opciones[k]; b.disabled = true;
      if (x.ok) { b.className = 'ok'; b.append('✓'); } else if (x === o && !o.nose) { b.className = 'no'; b.append('✗'); }
    });
    const e = c.explicacion;
    $('rec-explica').replaceChildren(...(rec.final ? [] : [crea('p', o.ok ? 'Correcto' : o.nose ? 'Se ve ahora' : 'No es correcto', 'tuyo ' + (o.ok ? 'bien' : 'mal'))]), ...(o.porque ? [crea('p', o.porque, 'tuyo')] : []), ...(rec.huecos ? [plegada(c)] : porque(c)));
    const masIdeas = rec.huecos && rec.k + 1 < rec.preguntas.length;
    $('rec-seguir').textContent = masIdeas ? 'Otra pregunta' : rec.i + 1 < rec.r.pasos.length ? (rec.final || rec.huecos ? 'Siguiente' : 'Siguiente paso') : rec.huecos ? 'Terminar' : rec.final ? 'Ver el resultado' : rec.r.encargo ? 'Ahora explícalo tú' : 'Terminar';
    $('rec-seguir').hidden = false;
    if (rec.final) {
      const dato = { recorrido: rec.m.id, vuelta: rec.vuelta, pregunta: c.id, variante: rec.variante, enunciado: v.enunciado, elegida: o.t, correcta: v.correcta, acierto: !!o.ok, seguro, segundos: Math.round((Date.now() - rec.inicio) / 1000) };
      rec.hechas.push(dato);
      const b = $('rec-explica'); b.prepend(crea('p', o.ok ? (seguro ? 'Correcto' : 'Correcto, pero con dudas: pasa a los repasos') : 'No es correcto: pasa a los repasos', 'tuyo ' + (o.ok ? 'bien' : 'mal')));
      await registrar('final', dato);
      // Bien y seguro no necesita más; lo demás entra en el repaso.
      if (o.ok && seguro) return;
    }
    await registrar('respuesta', {
      pregunta: c.id, rev: c.rev, modo: 'opciones', variante: rec.variante, enunciado: v.enunciado, seDeduce: false, opciones: opciones.filter(x => !x.nose).map(x => x.t), elegida: o.t, correcta: v.correcta,
      acierto: !!o.ok, seguro: false, fallo: o.tipo ?? null, ayuda: true, recorrido: rec.r.id, final: !!rec.final, ...(rec.huecos ? { hueco: true, idea: rec.preguntas[rec.k].idea } : {}), segundos: Math.round((Date.now() - rec.inicio) / 1000), libre: !!rec.repite, repeticion: !!rec.huecos && rec.k > 0
    });
  }
  const porque = c => [dibujo(c.explicacion.dibujo, {}), crea('p', c.explicacion.texto), ...ampliacion(c)];
  // La explicación que acaba de leer, plegada: que conteste de cabeza y la abra si la necesita.
  function plegada(c) { const d = crea('details'); d.append(crea('summary', 'Volver a ver la explicación'), ...porque(c)); return d; }
  $('rec-seguir').addEventListener('click', () => {
    if (rec.huecos && rec.k + 1 < rec.preguntas.length) { rec.k++; return pasoRec(); }
    rec.i++; if (rec.huecos && rec.i < rec.r.pasos.length) verHueco(); else pasoRec();
  });
  // Lo escrito se guarda según se escribe, por si hay que cerrar la app a medias.
  const parteDe = () => rec.partes?.[rec.n];
  const borradorRec = () => (parteDe() ? 'parte-' + parteDe().pregunta : (rec.memoria ? 'memoria-' : 'apunte-') + rec.r.id);
  const fecha = d => d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const nPartes = n => n === 1 ? 'una parte' : `${n} partes`;
  async function escribirRec() {
    const p = parteDe();
    rec.inicio = Date.now(); rec.guion = false;
    if (p) { avanceRec(rec.partes.length > 1 ? `Parte ${rec.n + 1} de ${rec.partes.length}` : 'La parte que faltó', 0); $('rec-avance').firstElementChild.style.transform = `scaleX(${rec.n / rec.partes.length})`; }
    else avanceRec(rec.memoria ? 'De memoria' : 'Con tus palabras', rec.r.pasos.length);
    $('rec-titulo').textContent = rec.r.titulo; $('rec-encargo').textContent = p ? (p.pide || p.nombre) + ' Una o dos frases, con los valores que recuerdes.' : rec.r.encargo;
    $('rec-texto').value = await E.ajuste(borradorRec()) || ''; $('rec-texto').rows = p ? 4 : 9;
    $('rec-guion').hidden = true; $('rec-ayuda').hidden = !!p; $('rec-guion').replaceChildren(...rec.r.pasos.map(p => crea('li', p.nombre)));
    $('rec-blanco').textContent = p ? 'No la recuerdo' : 'Me he quedado en blanco';
    // Escrita justo después de releer no demuestra que la recuerde: se dice antes de empezar.
    const s = !rec.memoria && Explica.estado(rec.r, await E.eventos());
    $('rec-aviso').hidden = !s; if (s) $('rec-aviso').textContent = 'Acabas de releer los pasos, así que esta sirve para practicar, pero no da ninguna parte por sabida.' + (s.toca ? ` La que cuenta es la de memoria, ${s.toca <= new Date() ? 'que te toca hoy' : 'el ' + fecha(s.toca)}.` : '');
    parteRec('escribir');
  }
  $('rec-texto').addEventListener('input', () => E.ponerAjuste(borradorRec(), $('rec-texto').value));
  $('rec-ayuda').addEventListener('click', () => { rec.guion = true; $('rec-guion').hidden = false; $('rec-ayuda').hidden = true; });
  $('rec-escribir').addEventListener('submit', e => { e.preventDefault(); if ($('rec-texto').value.trim()) guardarTexto(); else $('rec-texto').focus(); });
  $('rec-blanco').addEventListener('click', () => { $('rec-texto').value = ''; guardarTexto(); });
  // Se guarda y, con conexión, Gemini lo corrige en el momento. Con varias partes, cada una se manda al acabarla
  // y se corrige mientras escribe la siguiente. No se enseña nada hasta la última: una corrección podría darle pistas.
  async function guardarTexto() {
    document.activeElement?.blur();
    const p = parteDe(), clave = borradorRec(), texto = $('rec-texto').value.trim(), pasos = p ? [p] : rec.r.pasos;
    const e = await registrar(p ? 'parte' : 'apunte', { recorrido: rec.r.id, ...(p ? { pregunta: p.pregunta } : { guion: rec.guion, repite: !!rec.repite, memoria: !!rec.memoria }), texto, ...(texto ? {} : { sinIdeas: pasos.flatMap(Explica.ideasDe) }), segundos: Math.round((Date.now() - rec.inicio) / 1000) });
    await E.ponerAjuste(clave, '');
    rec.escritos.push(e.id);
    if (p && ++rec.n < rec.partes.length) { if (texto && banco.gemini) sincronizar('explicación'); return escribirRec(); }
    corregirAhora();
  }
  const ESPERA = 90e3, CADA = 4000;
  async function corregirAhora() {
    const esta = rec, ids = rec.escritos, faltan = async () => Explica.sinCorregir(await E.eventos()).filter(e => ids.includes(e.id)).length;
    if (!banco.gemini) return compararRec();
    if (await faltan() && navigator.onLine && await E.ajuste('clave')) {
      barraRec('Corrigiendo', 1); $('espera-texto').textContent = 'Gemini está corrigiendo lo que has escrito. Suele tardar menos de medio minuto.'; $('espera-dibujo').hidden = false; $('espera-mio').hidden = true; $('espera-seguir').textContent = 'No esperar';
      parteRec('espera'); esta.esperando = true;
      const fin = Date.now() + ESPERA;
      await sincronizar('explicación');
      // Las que van llegando se ven ya; las demás se añaden solas.
      let quedan = await faltan(), vistas = ids.length;
      const con = async () => ids.length - (quedan = await faltan());
      for (;;) {
        if (rec !== esta || !esta.esperando) return;
        if (quedan < vistas && quedan < esta.escritos.length) { vistas = quedan; await verCorreccion(ids, quedan); }
        if (!quedan || !navigator.onLine || Date.now() >= fin) break;
        await new Promise(k => setTimeout(k, CADA)); if (rec === esta && esta.esperando) await E.traer().catch(() => {});
        await con();
      }
      if (rec !== esta || !esta.esperando) return;
      esta.esperando = false;
      if (vistas < ids.length) return;
    }
    if (!await faltan()) return verCorreccion(ids);
    // Sin corrección todavía: puede compararse él mientras tanto. Lo suyo es provisional.
    barraRec('Pendiente', 1); $('espera-dibujo').hidden = true; $('espera-mio').hidden = false; $('espera-seguir').textContent = 'Seguir';
    $('espera-texto').textContent = (navigator.onLine ? 'Gemini no ha contestado todavía.' : 'Sin conexión no se puede corregir.') + ' Tu explicación está guardada y se corregirá sola. Te saldrá en el inicio.';
    parteRec('espera');
  }
  $('espera-seguir').addEventListener('click', () => { rec.esperando = false; salirRec(); });
  $('espera-mio').addEventListener('click', () => { rec.n = 0; compararRec(); });
  // Las ideas que debía llevar cada texto. Él toca solo las que le han faltado.
  async function compararRec() {
    const e = (await E.eventos()).find(x => x.id === rec.escritos[rec.n || 0]), pasos = rec.r.pasos.filter(q => e.tipo === 'apunte' || q.pregunta === e.pregunta);
    rec.faltan = new Set(e.texto ? [] : pasos.flatMap(Explica.ideasDe)); rec.marca = e; barraRec('Compara', 1);
    $('rec-mio-titulo').hidden = $('rec-mio').hidden = $('rec-instruccion').hidden = !e.texto; $('rec-mio').textContent = e.texto;
    $('rec-modelo').replaceChildren(...pasos.map(q => {
      const d = crea('div'), l = crea('div', '', 'ideas'); if (pasos.length > 1) d.append(crea('b', q.nombre)); d.append(l);
      l.append(...Explica.ideasDe(q).map(t => {
        const b = crea(e.texto ? 'button' : 'div'), m = crea('i', e.texto ? '' : '·'); b.append(m, crea('span', t));
        if (e.texto) { b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { const no = !rec.faltan.delete(t); if (no) rec.faltan.add(t); b.setAttribute('aria-pressed', no); m.textContent = no ? '✗' : ''; }); }
        return b;
      }));
      return d;
    }));
    parteRec('comparar');
  }
  $('rec-guardar').addEventListener('click', async () => {
    if (rec.marca.texto) await registrar('marca', { recorrido: rec.r.id, apunte: rec.marca.id, sinIdeas: [...rec.faltan] });
    if ((rec.n = (rec.n || 0) + 1) < rec.escritos.length) return compararRec();
    salirRec();
  });
  async function salirRec() {
    const inicio = rec.memoria || rec.inicioApp;
    if (rec.huecos || rec.memoria) { const { actual } = planDe(Repaso.corregidos(banco, await E.eventos())); if (inicio && actual?.id === 'explicar') { sincronizar('explicación'); return irExplicar(); } }
    if (inicio) await pintarInicio(); else await verMapa(mapaDe(rec.r));
    sincronizar('concepto por pasos');
  }

  // ---- La corrección: cuatro estados, lo peor primero, y el porqué de cada hueco ----
  const ESTADOS = { mal: ['✗', 'Mal'], medias: ['–', 'A medias'], falta: ['+', 'Falta'], bien: ['✓', 'Bien'] };
  // Su texto, con lo que Gemini ha citado marcado. Si la cita no es literal, no se marca.
  function conMarcas(texto, v) {
    const p = crea('p', '', 'mio'), m = [];
    for (const [t, c] of [...Object.entries(v?.citas || {}), ...Object.entries(v?.dijo || {})]) { const i = c ? texto.indexOf(c) : -1; if (i >= 0) m.push([i, i + c.length, v.estados?.[t] || 'mal']); }
    const peor = { mal: 0, medias: 1, bien: 2 }, cortes = [...new Set([0, texto.length, ...m.flatMap(x => x.slice(0, 2))])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cortes.length; i++) {
      const trozo = texto.slice(cortes[i], cortes[i + 1]), dentro = m.filter(x => x[0] <= cortes[i] && x[1] >= cortes[i + 1]).sort((a, b) => peor[a[2]] - peor[b[2]])[0];
      p.append(dentro ? crea('mark', trozo, 'e-' + dentro[2]) : trozo);
    }
    return p;
  }
  function filaIdea(c, x, otra) {
    const d = crea('div', '', 'idea e-' + x.estado), z = crea('div'), puso = c.v?.dijo?.[x.t] || (x.estado === 'medias' && c.v?.citas?.[x.t]);
    z.append(crea('span', x.t)); if (puso) z.append(crea('small', `Pusiste: «${puso}»`));
    if (c.v && c.e.texto && x.estado !== 'bien') { const b = crea('button', 'Sí lo puse', 'enlace'); b.type = 'button'; b.addEventListener('click', async () => { await registrar('discrepo', { recorrido: c.e.recorrido, apunte: c.e.id, idea: x.t }); otra(); }); z.append(b); }
    d.append(crea('i', ESTADOS[x.estado][0]), z, crea('b', ESTADOS[x.estado][1])); return d;
  }
  // Lo que ha escrito y no estaba en la lista. Se demuestra con una frase de la ficha; si no la hay, se dice.
  const ORDEN_EXTRA = ['mal', 'duda', 'bien'];
  function filaExtra(x) {
    const [clase, icono, t] = { bien: ['bien', '✓', 'Bien'], mal: ['mal', '✗', 'Mal'] }[x.estado] || ['falta', '?', 'Sin comprobar'], d = crea('div', '', 'idea e-' + clase), z = crea('div');
    z.append(crea('span', `«${x.cita}»`), crea('small', x.prueba ? `La ficha dice: «${x.prueba}»` : 'La ficha no lo aclara, así que no puedo decirte si es cierto.'));
    d.append(crea('i', icono), z, crea('b', t)); return d;
  }
  // Una corrección por texto. Al salir, los huecos se ven uno a uno.
  async function verCorreccion(ids, quedan = 0) {
    const ev = await E.eventos(), r = rec.r, s = Explica.estado(r, ev), cs = s.textos.filter(c => ids.includes(c.e.id) && !(quedan && c.e.texto && !c.v)), otra = () => verCorreccion(ids);
    for (const c of cs) if (c.v && !ev.some(e => e.tipo === 'visto' && e.apunte === c.e.id)) await registrar('visto', { apunte: c.e.id });
    barraRec('Corrección', 1);
    const n = {}; for (const c of cs) for (const x of c.pasos) for (const y of x.ideas) n[y.estado] = (n[y.estado] || 0) + 1;
    const total = Object.values(n).reduce((a, b) => a + b, 0), l = [];
    l.push(crea('p', n.bien === total ? 'Lo has puesto todo' : `${n.bien || 0} de ${total} ideas bien`, 'cifra'));
    l.push(barra(total, [[n.bien, '', 'k1'], [n.medias, '', 'k4'], [n.mal, '', 'k3']]));
    if (quedan) l.push(crea('p', quedan === 1 ? 'Gemini sigue con otra parte. Saldrá aquí en cuanto la acabe.' : `Gemini sigue con otras ${quedan} partes. Saldrán aquí según las acabe.`, 'nota'));
    for (const c of cs) {
      const orden = c.pasos.flatMap(x => x.ideas).sort((a, b) => Object.keys(ESTADOS).indexOf(a.estado) - Object.keys(ESTADOS).indexOf(b.estado)), bien = orden.filter(x => x.estado === 'bien');
      if (cs.length > 1) l.push(crea('h2', c.pasos[0].p.nombre));
      l.push(...orden.filter(x => x.estado !== 'bien').map(x => filaIdea(c, x, otra)));
      if (bien.length) { const d = crea('details'); d.append(crea('summary', `Lo que pusiste bien (${bien.length})`), ...bien.map(x => filaIdea(c, x, otra))); l.push(d); }
      if (c.v?.extras?.length) l.push(crea('h2', 'También has puesto'), ...[...c.v.extras].sort((a, b) => ORDEN_EXTRA.indexOf(a.estado) - ORDEN_EXTRA.indexOf(b.estado)).map(filaExtra));
      if (c.e.texto) { const d = crea('details'); d.append(crea('summary', 'Tu texto, con lo que ha encontrado'), conMarcas(c.e.texto, c.v)); l.push(d); }
      if (c.e.tipo === 'apunte' && !c.e.memoria && s.textos[0] !== c) l.push(crea('p', 'La escribiste justo después de releer: lo que está bien aquí no cierra ninguna parte hasta que lo escribas de memoria.', 'nota'));
    }
    const h = Explica.huecos(banco, ev, new Date()).filter(x => x.r.id === r.id);
    l.push(crea('p', comoVa(s), 'nota'));
    $('rec-correccion-lista').replaceChildren(...l);
    $('correccion-seguir').textContent = h.length ? `Ver el porqué de ${h.length === 1 ? 'lo que falta' : `${h.length} huecos`}` : 'Continuar';
    $('correccion-seguir').onclick = () => (rec.esperando = false, h.length) ? empezarHuecos(h) : salirRec();
    $('rec-titulo').textContent = r.titulo; parteRec('correccion');
  }
  // Cada hueco: qué faltó, el porqué con su dibujo y, sin verlo ya, una pregunta corta.
  function empezarHuecos(h) {
    rec = { ...rec, huecos: h, i: 0, r: { ...h[0].r, pasos: h.map(x => x.p) }, inicioApp: rec.memoria || rec.inicioApp, viendo: false };
    verHueco();
  }
  // Una pregunta por cada idea que faltó. Si una misma pregunta sirve para dos ideas, se hace una vez.
  async function preguntasDe(x) {
    const c = idConcepto(x.p.pregunta), todas = Explica.ideasDe(x.p), l = [];
    for (const y of x.ideas.filter(y => y.estado !== 'bien')) {
      const p = x.p.preguntas?.[todas.indexOf(y.t)];
      if (p !== undefined && !l.some(z => z.p === p)) l.push({ p, idea: y.t, variante: typeof p === 'number' ? p : null, v: typeof p === 'number' ? c.variantes[p] : p });
    }
    if (!l.length) { const k = await otroEnunciado(c); l.push({ variante: k, v: c.variantes[k] }); }
    return l;
  }
  async function verHueco() {
    const x = rec.huecos[rec.i], c = idConcepto(x.p.pregunta);
    rec.k = 0; rec.preguntas = await preguntasDe(x);
    barraRec(`Hueco ${rec.i + 1} de ${rec.huecos.length}`, rec.i / rec.huecos.length);
    $('rec-titulo').textContent = x.p.nombre;
    $('hueco-que').replaceChildren(...x.ideas.filter(y => y.estado !== 'bien').map(y => filaIdea({ v: x.c.v, e: {} }, y)), ...porque(c));
    $('hueco-pregunta').textContent = rec.preguntas.length > 1 ? `Ahora ${rec.preguntas.length} preguntas cortas` : 'Ahora pregúntame';
    parteRec('hueco');
  }
  $('hueco-pregunta').addEventListener('click', () => pasoRec());
  async function otroEnunciado(c) { const u = (await E.eventos()).filter(e => e.tipo === 'respuesta' && e.pregunta === c.id).sort((a, b) => a.hora < b.hora ? -1 : 1).at(-1); return ((u?.variante ?? -1) + 1) % c.variantes.length; }
  // La última corrección de cada explicación que no ha abierto en ningún dispositivo.
  function correccionesNuevas(ev) {
    const vistos = new Set(ev.filter(e => e.tipo === 'visto').map(e => e.apunte));
    return (banco.recorridos || []).filter(r => r.encargo).flatMap(r => { const c = Explica.estado(r, ev)?.textos.at(-1); return c?.v && !vistos.has(c.e.id) ? [{ r, c }] : []; });
  }
  async function irExplicar() {
    const ev = Repaso.corregidos(banco, await E.eventos()), [toca] = Explica.deHoy(banco, ev, new Date()), nuevas = correccionesNuevas(ev), h = Explica.huecos(banco, ev, new Date());
    if (toca) { rec = { r: toca.r, memoria: true, partes: toca.partes, n: 0, escritos: [] }; return escribirRec(); }
    const nueva = nuevas.find(x => x.r.id === h[0]?.r.id) || !h.length && nuevas[0];
    if (nueva) { rec = { r: nueva.r, inicioApp: true, escritos: [] }; return verCorreccion([nueva.c.e.id]); }
    if (h.length) { rec = { r: h[0].r, inicioApp: true, escritos: [] }; return empezarHuecos(h.filter(x => x.r.id === h[0].r.id)); }
    pintarInicio();
  }
  // En una frase, cómo va su explicación y cuándo vuelve.
  function comoVa(s) {
    const espera = s.ult.pendiente ? ' Falta la corrección de Gemini.' : '', cuando = d => d <= new Date() ? 'hoy' : `el ${fecha(d)}`;
    if (!s.fase) return espera.trim();
    if (s.fase === 'partes') return `${s.partes.size === 1 ? 'Queda' : 'Quedan'} ${nPartes(s.partes.size)} por explicar bien. ${s.partes.size === 1 ? 'Vuelve' : 'La primera vuelve'} ${cuando(s.toca)}.${espera}`;
    if (s.fase === 'semana') return `Te sabes todas las partes. La explicas entera ${cuando(s.toca)}.${espera}`;
    if (s.fase === 'mes') return `Te lo sabes. Lo compruebas entero otra vez ${cuando(s.toca)}.${espera}`;
    return 'Te lo sabes, también un mes después.' + espera;
  }
  // La última entera con su propia corrección. Lo que quede de otros días va aparte, con su fecha.
  async function verApuntes(r) {
    const s = Explica.estado(r, await E.eventos()), ultima = s.textos.filter(c => c.e.tipo === 'apunte').at(-1), dia1 = e => new Date(e.hora).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
    rec = { r, viendo: true, escritos: [ultima.e.id] };
    await verCorreccion([ultima.e.id]);
    $('rec-cuenta').textContent = 'Mi explicación del ' + dia1(ultima.e);
    const otros = [...s.partes.values()].filter(x => x.c !== ultima && x.faltan.length), viejos = s.textos.filter(c => c !== ultima).reverse();
    if (otros.length) $('rec-correccion-lista').append(crea('h2', 'Pendiente de otros días'), ...otros.flatMap(x => [crea('p', `${x.p.nombre}, ${dia1(x.c.e)}`, 'nota'), ...x.ideas.filter(y => y.estado !== 'bien').map(y => filaIdea(x.c, y, () => verApuntes(r)))]));
    $('rec-correccion-lista').append(...viejos.map(c => { const d = crea('details'); d.append(crea('summary', `${c.e.tipo === 'parte' ? r.pasos.find(p => p.pregunta === c.e.pregunta)?.nombre : 'Entera'}, ${dia1(c.e)}`), c.e.texto ? conMarcas(c.e.texto, c.v) : crea('p', 'En blanco.')); return d; }));
  }
  $('rec-salir').addEventListener('click', async () => { const inicio = rec.memoria || rec.inicioApp; rec.esperando = false; if (inicio) await pintarInicio(); else await verMapa(mapaDe(rec.r)); sincronizar('concepto por pasos'); });
  $('salir').addEventListener('click', async () => { apuntaLectura(); cola = []; await volver(); sincronizar('fin de sesión'); });

  // ---- Temario: todo lo que hay, por categorías y unidades. Desde aquí se empieza o se acaba cualquier tema ----
  let categoria = null, abierto = null;
  const mapaTema = c => banco.mapas?.find(m => m.tema === c.id);
  const contesto = (ev, id) => ev.some(e => e.tipo === 'respuesta' && e.pregunta === id);
  async function pintarTemario() {
    if (!banco?.categorias) { $('temario-lista').replaceChildren(crea('p', 'Faltan las preguntas. Se descargan solas al conectar.')); return; }
    const ev = Repaso.corregidos(banco, await E.eventos()), { s } = sesionHoy(ev), examen = banco.conceptos.filter(c => c.tras && !c.recorrido), cat = banco.categorias[categoria];
    const como = c => s.est.get(c.id)?.sabida ? 'sabida' : s.est.has(c.id) || mapaTema(c) && partesDe(mapaTema(c)).some(r => hechos(r, ev)) ? 'vista' : 'nueva';
    $('temario-titulo').textContent = cat ? cat.nombre : 'Temario'; $('temario-volver').hidden = !cat;
    $('temario-lista').replaceChildren(...(cat
      ? Temario.categoria(cat, { banco, como, tema: c => abrirTema(c, como(c), ev, s), porPasos: c => !!mapaTema(c), practicar: () => practicarCategoria(new Set(cat.unidades.flatMap(u => u.temas))) })
      : Temario.indice({ banco, como, abrir: i => { categoria = i; pintarTemario(); window.scrollTo(0, 0); $('temario-titulo').focus({ preventScroll: true }); }, examen: { total: examen.length, abiertas: examen.filter(c => s.vivos.includes(c)).length } })));
  }
  $('temario-volver').addEventListener('click', () => { categoria = null; pintarTemario(); window.scrollTo(0, 0); });
  // Un tema: cómo va y qué se puede hacer con él.
  function abrirTema(c, estado, ev, s) {
    const x = s.est.get(c.id), m = mapaTema(c), hoy = x && Repaso.dia(x.ultima) === Repaso.dia(new Date()), viva = s.vivos.includes(c), l = [];
    abierto = c;
    l.push(estado === 'sabida' ? 'Te lo sabes.' : estado === 'vista' ? 'En estudio.' : 'Sin empezar.');
    if (x && !x.sabida) l.push(`Llevas ${cuantos(x.aciertos.length, 'acierto seguro', 'aciertos seguros')} de 3.`);
    const due = x && (x.vence || x.carta.due);
    if (x?.fallos?.length) l.push(`${cuantos(x.fallos.length, 'pregunta fallada', 'preguntas falladas')} por recuperar.`);
    if (x) l.push(due <= new Date() || Repaso.dia(due) === Repaso.dia(new Date()) ? 'Te toca repasarlo hoy.' : `Vuelve el ${fecha(due)}.`);
    if (m) { const rs = partesDe(m).filter(r => r.encargo), n = rs.reduce((a, r) => a + (Explica.estado(r, ev)?.partes.size || 0), 0), p = rs.flatMap(r => r.pasos), h = p.filter(q => contesto(ev, q.pregunta)).length; l.push(h ? `Por pasos: ${h} de ${p.length} vistos${n ? `, ${n} por explicar bien` : ''}.` : `Por pasos son unos ${rs.reduce((a, r) => a + r.minutos, 0)} minutos.`); }
    if (!viva) l.push('Retiraste esta pregunta: no sale hasta que se revise.');
    $('tema-titulo').textContent = c.nombre; $('tema-estado').textContent = l.join(' ');
    $('tema-pasos').hidden = !m; $('tema-estudiar').hidden = !viva; $('tema-leer').hidden = false; $('tema-ficha').replaceChildren();
    $('tema-estudiar').className = m ? 'suave' : 'fuerte'; $('tema-estudiar').textContent = hoy ? 'Practicarlo otra vez' : estado === 'nueva' ? 'Empezar este tema' : m ? 'Preguntas del tema' : 'Estudiar ahora';
    $('tema').showModal(); $('tema').scrollTop = 0;
  }
  $('tema-cerrar').addEventListener('click', () => $('tema').close());
  $('tema').addEventListener('click', e => { if (e.target === $('tema')) $('tema').close(); });
  $('tema-pasos').addEventListener('click', () => { $('tema').close(); verMapa(mapaTema(abierto)); });
  $('tema-estudiar').addEventListener('click', () => { $('tema').close(); empezarTema(abierto); });
  $('tema-leer').addEventListener('click', () => {
    const c = abierto, e = c.explicacion, o = P.crear(c), g = crea('div', '', 'grande');
    if (c.formula) g.append(pintaFormula(c.formula));
    $('tema-ficha').replaceChildren(...queEs(c), ...(c.formula ? [g] : []), ...(e.dibujo ? [dibujo(e.dibujo, o.m)] : []), crea('p', P.rellena(e.texto, o.m)), ...(e.piezas ? [piezas(e.piezas, o.m)] : []), ...(e.tabla ? [tabla(e.tabla, o.m)] : []), ...ampliacion(c));
    $('tema-leer').hidden = true; $('tema').scrollTop = 0;
  });

  // ---- Prueba de nivel: seguida, sin corregir hasta entregar, y aparte del repaso ----
  let ex = null, pos = 0, desde = 0;
  const abc = 'abc', minutos = s => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  function pintarPrueba(ev) {
    const e = banco.examen;
    $('prueba').hidden = !e;
    if (!e) return;
    const x = X.estado(e, ev), n = e.preguntas.length;
    $('prueba-titulo').textContent = e.titulo;
    $('prueba-nota').textContent = x.terminado ? 'Ya está hecha. Puedes repasar la corrección cuando quieras.'
      : x.empezado ? `Llevas ${x.contestadas} de ${n} contestadas.` : `${n} preguntas con la dificultad del examen. No se corrige hasta el final y puedes parar cuando quieras. No cambia tus repasos.`;
    $('ir-prueba').textContent = x.terminado ? 'Ver el resultado' : x.empezado ? 'Seguir la prueba' : 'Empezar la prueba';
  }
  $('ir-prueba').addEventListener('click', async () => {
    ver('estudiar');
    const e = banco.examen;
    ex = X.estado(e, await E.eventos());
    if (ex.terminado) return pintarNota();
    if (!ex.empezado) {
      await registrar('examen-inicio', { examen: e.id, semilla: crypto.getRandomValues(new Uint32Array(1))[0] });
      ex = X.estado(e, await E.eventos());
    }
    if (ex.primera < ex.orden.length) verPregunta(ex.primera); else pintarEntrega();
  });
  const figura = (x, donde) => $(donde).replaceChildren(...(x.p.figura ? [dibujo(x.p.figura, {})] : []));
  function verPregunta(i) {
    pos = i; desde = Date.now();
    const x = ex.orden[i], n = ex.orden.length;
    $('ex-cuenta').textContent = `Pregunta ${i + 1} de ${n}`;
    $('ex-avance').firstElementChild.style.transform = `scaleX(${(i + 1) / n})`;
    $('ex-enunciado').textContent = junta(x.p.enunciado);
    figura(x, 'ex-figura');
    $('ex-opciones').replaceChildren(...[...x.opciones, 'nose'].map((k, j) => {
      const b = crea('button', '', k === 'nose' ? 'nose' : '');
      b.type = 'button';
      if (k !== 'nose') b.append(crea('b', abc[j]));
      b.append(crea('span', k === 'nose' ? 'No lo sé' : x.p.opciones[k].t));
      b.addEventListener('click', () => { x.elegida = k; if (k === 'nose') x.duda = false; pintarElegida(); guardarExamen(); });
      return b;
    }));
    $('ex-antes').disabled = !i;
    $('ex-despues').textContent = i + 1 < n ? 'Siguiente' : 'Terminar';
    pintarElegida(); muestra('examen'); window.scrollTo(0, 0);
    $('ex-enunciado').focus({ preventScroll: true });
  }
  function pintarElegida() {
    const x = ex.orden[pos];
    [...$('ex-opciones').children].forEach((b, j) => b.setAttribute('aria-pressed', x.elegida === (x.opciones[j] ?? 'nose')));
    $('ex-duda').setAttribute('aria-pressed', x.duda);
    $('ex-duda').disabled = x.elegida === null || x.elegida === 'nose';
  }
  // Cada toque se guarda al momento, con el tiempo que ha estado la pregunta en pantalla.
  function guardarExamen() {
    const x = ex.orden[pos], segundos = Math.round((Date.now() - desde) / 1000);
    desde = Date.now();
    return registrar('examen-respuesta', { examen: banco.examen.id, pregunta: x.p.id, elegida: x.elegida, duda: x.duda, nota: X.nota(x), segundos });
  }
  const dejarPregunta = () => { if (!$('examen').hidden && Date.now() - desde > 3000) return guardarExamen(); };
  $('ex-borrador').addEventListener('click', () => { const p = ex.orden[pos].p; abrirBorrador({ examen: banco.examen.id, pregunta: p.id }, p.enunciado, p.figura); });
  $('ex-duda').addEventListener('click', () => { const x = ex.orden[pos]; x.duda = !x.duda; pintarElegida(); guardarExamen(); });
  $('ex-antes').addEventListener('click', () => { dejarPregunta(); verPregunta(pos - 1); });
  $('ex-despues').addEventListener('click', () => { dejarPregunta(); if (pos + 1 < ex.orden.length) verPregunta(pos + 1); else pintarEntrega(); });
  $('ex-todas').addEventListener('click', () => { dejarPregunta(); pintarEntrega(); });
  async function pausar() { await dejarPregunta(); await pintarInicio(); sincronizar('pausa de la prueba'); }
  $('ex-pausa').addEventListener('click', pausar);
  $('ex-salir').addEventListener('click', pausar);
  function pintarEntrega() {
    const o = ex.orden, blanco = o.filter(x => x.elegida === null).length, nose = o.filter(x => x.elegida === 'nose').length, dudas = o.filter(x => x.duda).length;
    $('entrega-nota').textContent = blanco ? `${blanco === 1 ? 'Queda 1 sin contestar' : `Quedan ${blanco} sin contestar`}. Si entregas así, cuentan como «No lo sé».` : 'Todas contestadas. Toca un número si quieres volver a una. Después de entregar ya no se puede cambiar.';
    $('casillas').replaceChildren(...o.map((x, i) => {
      const e = x.elegida === null ? 'sin contestar' : x.elegida === 'nose' ? 'no lo sé' : x.duda ? 'con dudas' : 'contestada';
      const b = crea('button', i + 1, { 'sin contestar': 'k0', 'no lo sé': 'k5', 'con dudas': 'k4', contestada: 'k2' }[e]);
      b.type = 'button'; b.setAttribute('aria-label', `Pregunta ${i + 1}, ${e}`);
      b.addEventListener('click', () => verPregunta(i));
      return b;
    }));
    $('entrega-leyenda').replaceChildren(leyenda([[o.length - blanco - nose - dudas, 'contestadas', 'k2'], [dudas, 'con dudas', 'k4'], [nose, 'no lo sé', 'k5'], [blanco, 'sin contestar', 'k0']]));
    const i = o.findIndex(x => x.elegida === null);
    $('ex-seguir').hidden = i < 0; $('ex-seguir').textContent = `Ir a la ${i + 1}, sin contestar`; $('ex-seguir').onclick = () => verPregunta(i);
    muestra('entrega'); window.scrollTo(0, 0);
  }
  $('ex-entregar').addEventListener('click', async () => {
    const r = X.resultado(ex.orden);
    await registrar('examen-fin', { examen: banco.examen.id, ...r });
    ex = X.estado(banco.examen, await E.eventos());
    pintarNota(); sincronizar('fin de la prueba');
  });
  const TROZOS = r => [[r.bien, 'bien y seguro', 'k1'], [r.duda, 'bien con dudas', 'k4'], [r.mal, 'mal', 'k3'], [r.nose, 'no lo sé', 'k5']];
  function pintarNota() {
    const o = ex.orden, r = X.resultado(o);
    $('nota-titulo').textContent = `${r.bien + r.duda} de ${r.total} acertadas`;
    $('nota-resumen').replaceChildren(barra(r.total, TROZOS(r)), leyenda(TROZOS(r)),
      ...(r.malSeguro ? [crea('p', `${r.malSeguro === 1 ? 'Fallaste 1' : `Fallaste ${r.malSeguro}`} sin marcar dudas. Es lo primero que conviene mirar.`)] : []),
      crea('p', `Tiempo: ${minutos(ex.segundos)}, unos ${Math.round(ex.segundos / r.total)} segundos por pregunta.`, 'nota'));
    $('nota-bloques').replaceChildren(...r.bloques.map(b => {
      const d = crea('div', '', 'bloque'), f = crea('div');
      f.append(crea('span', b.nombre), crea('b', `${b.bien + b.duda} de ${b.total}`)); d.append(f, barra(b.total, TROZOS(b))); return d;
    }), crea('p', 'Los bloques con 3 o 4 preguntas son solo una orientación.', 'nota'));
    const GRUPOS = [['mal', 'Falladas'], ['nose', 'No lo sabías'], ['duda', 'Bien, con dudas'], ['bien', 'Bien y seguro']];
    $('nota-lista').replaceChildren(...GRUPOS.flatMap(([k, t]) => {
      const l = o.map((x, i) => [x, i]).filter(([x]) => X.nota(x) === k);
      return l.length ? [crea('h3', `${t} (${l.length})`), ...l.map(([x, i]) => corregida(x, i))] : [];
    }));
    muestra('nota'); window.scrollTo(0, 0);
  }
  function corregida(x, i) {
    const d = crea('details'), t = crea('summary', `${i + 1}. ${x.p.enunciado}`), c = crea('div', '', 'opciones');
    // El contenido se pinta al abrirla.
    d.addEventListener('toggle', () => {
      if (!d.open || c.childElementCount) return;
      if (x.p.figura) c.append(dibujo(x.p.figura, {}));
      x.opciones.forEach((k, j) => {
        const y = x.p.opciones[k], mia = x.elegida === k, b = crea('div', '', 'opcion' + (y.ok ? ' ok' : mia ? ' no' : '')), s = crea('span', y.t);
        if (mia) s.append(crea('small', 'Tu respuesta' + (x.duda ? ', con dudas' : '')));
        b.append(crea('b', abc[j]), s, ...(y.ok ? [crea('span', '✓')] : mia ? [crea('span', '✗')] : []));
        c.append(b);
      });
      const y = x.p.opciones[x.elegida];
      if (y?.porque) c.append(crea('p', y.porque, 'tuyo'));
      c.append(crea('p', x.p.explicacion));
    });
    d.append(t, c);
    return d;
  }
  $('nota-volver').addEventListener('click', () => ver('progreso'));

  // ---- Cierre ----
  const FALLOS = {
    unidades: 'unidades', datos: 'copiar mal un dato', formula: 'fórmula equivocada', 'raiz-de-3': '√3', 'factor-de-potencia': 'olvidar cos φ', parentesis: 'paréntesis',
    despeje: 'despejar', union: 'unir dos fórmulas', cuadrado: 'el cuadrado', 'ida-y-vuelta': 'ida y vuelta del cable', 'serie-paralelo': 'serie y paralelo', inversa: 'dejar la inversa', 'suma-directa': 'sumar R y X',
    'estrella-triangulo': 'estrella y triángulo', confundir: 'confundir dos conceptos', dato: 'dato de memoria', multiplicador: 'número de ceros', orden: 'cambiar el orden', conversion: 'pasar de base'
  };
  const mayor = f => Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => `${FALLOS[t] || t} (${n})`).join(', ');
  const fila = (t, v, s) => { const li = crea('li'), d = crea('div', t); if (s) d.append(crea('small', s)); li.append(d, crea('b', v)); return li; };
  function cerrar() {
    muestra('cierre');
    $('cierre-titulo').textContent = origen === 'temario' && !libre ? 'Tema estudiado' : libre && etapa !== 'practica' ? 'Práctica terminada' : etapa === 'segundo' ? 'Segundo rato hecho' : etapa === 'repasos' ? 'Repasos hechos' : etapa === 'nuevas' ? 'Temas nuevos vistos' : etapa === 'practica' ? 'Práctica hecha' : 'Sesión terminada';
    const t = [[marcador.bien, 'bien y seguro', 'k1'], [marcador.dudas, 'bien con dudas', 'k4'], [hechas - marcador.bien - marcador.dudas - marcador.aprendiendo, 'mal', 'k3'], [marcador.aprendiendo, 'recién aprendidas', 'k2']];
    if (etapa === 'segundo') $('cierre-datos').replaceChildren(crea('p', `${cuantos(repHechas, 'respuesta', 'respuestas')} en ${minutosDe(reloj.total - sesionDesde)} min`, 'cifra'), crea('p', `${cuantos(marcador.repBien, 'acertada', 'acertadas')} sin ver la ficha.`));
    else $('cierre-datos').replaceChildren(crea('p', `${cuantos(hechas, 'pregunta', 'preguntas')} en ${minutosDe(reloj.total - sesionDesde)} min`, 'cifra'), ...(hechas ? [barra(hechas, t), leyenda(t.filter(x => x[0]))] : []),
      ...(marcador.seguroMal ? [crea('p', `${marcador.seguroMal === 1 ? 'Una vez' : marcador.seguroMal + ' veces'} estabas seguro y era mal. Es lo más peligroso en el examen.`)] : []),
      ...(Object.keys(marcador.fallos).length ? [crea('p', 'Lo que has fallado: ' + mayor(marcador.fallos) + '.')] : []));
    $('comentario').open = false;
    planListo = E.eventos().then(ev => { const { actual, reciente } = planDe(Repaso.corregidos(banco, ev)), ultimo = actual?.id === 'segundo' && etapa !== 'segundo' && !extra && origen !== 'temario'; luego = reciente && etapa !== 'segundo' && !extra && origen !== 'temario'; $('cierre-queda').hidden = !ultimo; $('cierre-queda').textContent = ultimo ? `Hoy solo queda el segundo rato: ${cuantos(actual.n, 'pregunta', 'preguntas')}, unos ${minutosDe(actual.seg)} min, con lo nuevo y lo que has fallado hoy.${luego ? ' Rinde más dentro de unas horas.' : ''} Con eso acabas el día.` : ''; $('cierre-salir').textContent = luego ? 'Hacerlo ahora' : 'Dejarlo por ahora'; $('cierre-seguir').textContent = luego ? 'Dejar el segundo rato para luego' : origen === 'temario' ? 'Volver al temario' : libre && etapa !== 'practica' || extra ? 'Volver al inicio' : actual ? 'Seguir: ' + (actual.id === etapa ? 'quedan ' + actual.n : actual.titulo.toLowerCase()) : 'Ver cómo ha ido el día'; });
    $('atasco').value = $('pega').value = '';
    if (!libre) sincronizar('fin de sesión');
  }
  let planListo, luego = false;
  async function dejarCierre() { await registrar('cierre', { ...marcador, hechas, libre, extra, atasco: $('atasco').value.trim(), pega: $('pega').value.trim(), segundos: Math.round(reloj.total - sesionDesde) }); sincronizar('fin de sesión'); }
  $('form-cierre').addEventListener('submit', async e => { e.preventDefault(); await planListo; await dejarCierre(); if (luego || libre && etapa !== 'practica' || extra) volver(); else continuar(); });
  $('cierre-salir').addEventListener('click', async () => { await planListo; await dejarCierre(); if (luego) continuar(); else volver(); });

  // ---- Cómo ha ido el día ----
  async function verResumen() {
    tic(); const p = planDe(Repaso.corregidos(banco, await E.eventos()));
    $('resumen-datos').replaceChildren(...Progreso.resumen({ ...p, segHoy: hoySeg(p.dias), meta: META(), semana: Z.semana(p.dias, new Date()).esta + reloj.sin, mayor }));
    muestra('resumen'); window.scrollTo(0, 0); $('resumen-titulo').focus({ preventScroll: true });
  }
  $('resumen-volver').addEventListener('click', pintarInicio);

  // ---- Reloj de estudio: cuenta con la app a la vista y se para tras tres minutos sin tocar nada ----
  const QUIETO = 180e3, TIC = 5000, VOLCAR = 600;
  const reloj = { sin: 0, total: 0, tocado: Date.now(), antes: Date.now(), dia: Z.clave(new Date()) };
  for (const t of ['pointerdown', 'keydown', 'input', 'scroll']) addEventListener(t, () => { if (Date.now() - reloj.tocado > QUIETO) reloj.antes = Date.now(); reloj.tocado = Date.now(); }, { passive: true, capture: true });
  function tic() {
    const ahora = Date.now(), s = Math.min(ahora - reloj.antes, 3 * TIC) / 1000; reloj.antes = ahora;
    if (document.hidden || ahora - reloj.tocado > QUIETO || s <= 0) return;
    if (reloj.dia !== Z.clave(new Date())) { volcar(); reloj.dia = Z.clave(new Date()); }
    reloj.sin += s; reloj.total += s;
    if (reloj.sin >= VOLCAR) volcar(); else E.ponerAjuste('tiempoPend', { dia: reloj.dia, segundos: reloj.sin }).catch(() => {});
  }
  // Pasa a un registro lo contado hasta ahora, para que lo sumen los demás dispositivos.
  async function volcar(dia = reloj.dia, segundos = Math.round(reloj.sin)) {
    reloj.sin = 0; await E.ponerAjuste('tiempoPend', null).catch(() => {});
    if (segundos >= 5) await registrar('tiempo', { dia, segundos });
  }
  setInterval(tic, TIC);

  // ---- Guardado, sincronización y estado ----
  const fijo = async () => { try { return !!await navigator.storage?.persisted?.(); } catch { return false; } };
  const instalada = () => matchMedia('(display-mode: standalone)').matches;
  let ultimoError = '';

  async function registrar(tipo, d) {
    const e = await E.guardar(tipo, { conexion: navigator.onLine, instalada: instalada(), ...d });
    if (!navigator.onLine) segundoPlano();
    estado();
    return e;
  }
  async function segundoPlano() {
    try { await (await navigator.serviceWorker?.getRegistration())?.sync?.register('enviar'); } catch { /* queda el envío con la app abierta */ }
  }
  // Trae lo de los demás dispositivos y manda lo de este. Si una de las dos cosas falla, la otra se hace igual.
  const sinc = { enMarcha: false, otra: null, hechos: 0, total: 0 };
  async function sincronizar(origen) {
    if (!navigator.onLine) { segundoPlano(); pintarConexion(); return estado(); }
    if (sinc.enMarcha) { sinc.otra = origen; return; }
    sinc.enMarcha = true; sinc.total = 0; pintarConexion();
    let error = '';
    const prueba = async f => { try { return await f(); } catch (e) { error = e instanceof TypeError ? 'No se ha podido conectar. Se reintentará solo.' : e.message; return true; } };
    const conClave = !!await E.ajuste('clave'), nuevo = !await E.ajuste('ultimaSinc');
    if (conClave) {
      if (nuevo && !$('inicio').hidden) await pintarInicio();
      const cambios = await prueba(() => E.traer((n, total) => { sinc.hechos = n; sinc.total = total; pintarConexion(); }));
      sinc.total = 0;
      if (cambios) banco = await E.ajuste('banco') || banco;
      if (!error) await E.ponerAjuste('ultimaSinc', Date.now());
      sinc.enMarcha = false;
      if ((cambios || nuevo) && !$('inicio').hidden) await pintarInicio();
      if (cambios && !$('temario').hidden) await pintarTemario();
      sinc.enMarcha = true;
      await prueba(() => E.enviar(origen));
    }
    ultimoError = error; sinc.enMarcha = false;
    pintarConexion(); estado();
    if (sinc.otra) { const o = sinc.otra; sinc.otra = null; return sincronizar(o); }
  }
  const cuando = t => { const d = new Date(t), h = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); return (Repaso.dia(d) === Repaso.dia(new Date()) ? 'hoy' : 'el ' + d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })) + ' a las ' + h; };
  // La clave se guarda por duplicado: si una de las dos copias desaparece, se repone con la otra.
  const COPIA = 'app-estudio-clave';
  const copia = v => { try { if (v) localStorage.setItem(COPIA, v); return localStorage.getItem(COPIA); } catch { return null; } };
  async function cuidarClave() {
    const clave = await E.ajuste('clave');
    if (clave) { copia(clave); return 'puesta'; }
    const otra = copia();
    if (!otra) return 'falta';
    await E.ponerAjuste('clave', otra);
    return 'repuesta';
  }
  // Sin clave no se puede enviar nada: lo que hace falta para saber qué ha pasado se ve en pantalla.
  let diagRepetido = false;
  async function pintarDiagnostico(clave) {
    $('diagnostico').hidden = !!clave;
    if (clave) return;
    const suyas = (await E.eventos()).filter(e => !e.dispositivo && e.tipo !== 'apertura').length, v = (await caches.keys().catch(() => [])).map(k => k.match(/^app-estudio-v(\d+)$/)?.[1]).filter(Boolean).pop();
    // La primera vez, la versión no se sabe hasta que termina de instalarse.
    if (!v && !diagRepetido) { diagRepetido = true; navigator.serviceWorker?.ready.then(() => pintarConexion()); }
    const cual = navigator.userAgentData?.brands?.filter(b => !/not.*brand|^chromium$/i.test(b.brand)).map(b => b.brand + ' ' + b.version).join(', ') || navigator.userAgent.match(/(SamsungBrowser|Firefox|EdgA?|OPR|Chrome)\/\d+/)?.[0].replace('/', ' ') || 'navegador desconocido';
    $('diagnostico').textContent = `Datos para Claude: versión ${v || 'desconocida'}, abierta ${instalada() ? 'desde el icono' : 'en el navegador'}, ${cual}, ${suyas} registros guardados aquí, datos ${await fijo() ? 'protegidos' : 'sin proteger'}, ${await E.dispositivo()}.`;
  }
  // En la pantalla de inicio siempre se ve si este dispositivo comparte el avance con los demás.
  async function pintarConexion() {
    const clave = await E.ajuste('clave'), ult = await E.ajuste('ultimaSinc'), vez = ult ? ` Última vez al día: ${cuando(ult)}.` : '';
    // Sin clave: no es lo mismo un dispositivo nuevo que uno que ya la tenía.
    const propias = !clave && (await E.eventos()).some(e => e.tipo === 'respuesta' && !e.dispositivo);
    const sinClave = propias ? 'Falta la clave en este dispositivo. Tus respuestas siguen guardadas aquí y se enviarán cuando la pongas.'
      : 'Este dispositivo no está conectado: no ve lo que haces en los demás.' + (/Android/.test(navigator.userAgent) && !instalada() ? ' Si ya habías puesto la clave, abre la app desde su icono, no desde un enlace.' : '');
    const [texto, boton, clase] = !clave ? [sinClave, 'Poner la clave', 'mal']
      : !navigator.onLine ? ['Sin conexión. Lo que hagas se guarda aquí y se junta con lo demás al volver.' + vez, '', '']
      : sinc.total ? [`Trayendo lo que has hecho en otros dispositivos: ${sinc.hechos} de ${sinc.total}.`, '', '']
      : ultimoError ? [ultimoError + vez, /clave/i.test(ultimoError) ? 'Cambiar la clave' : 'Reintentar', 'mal']
      : ult ? [`Avance compartido con tus otros dispositivos. Comprobado ${cuando(ult)}.`, 'Actualizar', ''] : ['Conectando…', '', ''];
    pintarDiagnostico(clave);
    const [t, b] = $('conexion').children;
    $('conexion').className = clase; if (t.textContent !== texto) t.textContent = texto;
    b.textContent = boton; b.hidden = !boton;
  }
  $('conexion').lastElementChild.addEventListener('click', e => {
    if (!/clave/.test(e.target.textContent)) return sincronizar('botón');
    ver('progreso'); $('tecnico').open = true; $('form-clave').hidden = false; $('clave').focus();
  });
  async function estado() {
    const ev = Repaso.corregidos(banco, await E.eventos()), pend = ev.filter(e => !e.enviado).length;
    $('punto').textContent = /clave/.test(ultimoError) ? '!' : '';
    if ($('progreso').hidden) return;
    const ult = await E.ajuste('ultimoEnvio'), clave = await E.ajuste('clave');
    const lista = !!navigator.serviceWorker?.controller && (await caches.keys()).some(k => k.startsWith('app-estudio-'));
    const sin = ev.some(e => e.tipo === 'apertura' && !e.conexion && !e.dispositivo);
    const filas = [
      [instalada(), 'Instalada como app', instalada() ? '' : 'Ahora está abierta en el navegador.'],
      [lista && !!banco, 'Lista para usar sin conexión', lista && banco ? '' : banco ? 'Descargando la app.' : 'Faltan las preguntas.'],
      [sin, 'Abierta alguna vez sin conexión', sin ? '' : 'Pon el modo avión con el wifi apagado y ábrela.'],
      [!!clave, 'Clave de envío', clave ? 'Guardada en este dispositivo.' : 'Falta ponerla, abajo.'],
      [await fijo(), 'Datos protegidos', await fijo() ? 'El navegador no los borrará para hacer sitio. Sí se borran si vacías tú los datos.' : 'Si falta espacio, el navegador podría borrarlos. Lo ya enviado no se pierde.'],
      [!pend && !!ult, pend ? `${pend} registros esperando a enviarse` : 'Todo enviado', ultimoError || (ult ? `Último envío: ${new Date(ult.hora).toLocaleString('es-ES')}, ${ult.origen}.` : 'Todavía no se ha enviado nada.')]
    ];
    $('estado').replaceChildren(...filas.map(([ok, t, s]) => {
      const li = crea('li'), d = crea('div', t);
      d.append(crea('small', s)); li.append(crea('span', ok ? '✓' : '○', ok ? 'bien' : ''), d);
      return li;
    }));
    $('pasar').hidden = !clave || /clave/.test(ultimoError);
    $('form-clave').hidden = !!clave && !/clave/.test(ultimoError);

    const falta = !clave || /clave/.test(ultimoError);
    $('tecnico').firstElementChild.textContent = falta ? 'Conexión: hace falta la clave de envío' : pend ? 'Conexión: resultados pendientes de enviar' : 'Conexión: todo enviado';
    if (falta) $('tecnico').open = true;
    if (banco) { pintarProgreso(ev); pintarPrueba(ev); }
  }
  // Una barra partida en trozos, con su leyenda.
  function barra(total, trozos) {
    const b = crea('div', '', 'barra');
    for (const [n, , k] of trozos) if (n && k !== 'k0') { const i = crea('i', '', k); i.style.width = 100 * n / total + '%'; i.style.minWidth = '3px'; b.append(i); }
    return b;
  }
  function leyenda(trozos) {
    const l = crea('div', '', 'leyenda');
    for (const [n, t, k] of trozos) { const s = crea('span'); s.append(crea('i', '', k), `${n} ${t}`); l.append(s); }
    return l;
  }
  function pintarProgreso(ev) { const p = planDe(ev); Progreso.pinta($('graficos'), { ...p, banco, segHoy: hoySeg(p.dias), sin: reloj.sin, meta: META(), mayor }); }
  $('form-clave').addEventListener('submit', async e => {
    e.preventDefault();
    // Al pegar puede venir con comillas, espacios o el texto de alrededor.
    const pegado = $('clave').value.trim(), c = pegado.match(/github_pat_\w+|gh[a-z]_\w+/)?.[0] || pegado;
    try {
      if (!c) throw new Error('Pega la clave');
      if (!/^[\w-]+$/.test(c)) throw new Error('Eso no parece la clave. Empieza por github_pat_ y no lleva espacios.');
      $('aviso-clave').textContent = 'Comprobando…';
      await E.comprobarClave(c);
      await E.ponerAjuste('clave', c).catch(() => {}); copia(c);
      if (await E.ajuste('clave') !== c) throw new Error('La clave vale, pero el móvil no deja guardarla. Mira si queda espacio libre y vuelve a intentarlo.');
      // Chrome pregunta si guardarla en el gestor de contraseñas, que sobrevive a un borrado de datos.
      try { if (window.PasswordCredential) navigator.credentials.store(new PasswordCredential({ id: 'app-estudio', name: 'Clave de envío', password: c })).catch(() => {}); } catch { /* sin gestor de contraseñas */ }
      $('clave').value = ''; $('aviso-clave').textContent = ''; ultimoError = '';
      sincronizar('app abierta'); ver('estudiar');
    } catch (x) { $('aviso-clave').textContent = x instanceof TypeError ? 'Hace falta conexión para comprobar la clave' : x.message; }
  });
  $('enviar-ya').addEventListener('click', () => sincronizar('botón'));
  // Desde un dispositivo conectado: la clave en un código QR, solo texto, para no tener que mandarla por ningún sitio.
  $('ver-qr').addEventListener('click', async () => {
    const abrir = $('qr').hidden, clave = await E.ajuste('clave');
    $('qr').hidden = !abrir; $('ver-qr').textContent = abrir ? 'Ocultar la clave' : 'Pasar la clave a otro dispositivo'; $('aviso-qr').textContent = '';
    if (!abrir || !clave) return $('qr-dibujo').replaceChildren();
    const c = qrcode(0, 'M'); c.addData(clave); c.make();
    const n = c.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    $('qr-dibujo').replaceChildren(dibujo(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 8} ${n + 8}"><rect x="0" y="0" width="${n + 8}" height="${n + 8}" fill="#fff"/><path fill="#000" d="${d}"/></svg>`, {}));
  });
  $('copiar-clave').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(await E.ajuste('clave')); $('aviso-qr').textContent = 'Copiada.'; } catch { $('aviso-qr').textContent = 'El navegador no ha dejado copiarla. Usa el código.'; }
  });

  function ver(p) {
    if (p !== 'estudiar') { dejarPregunta(); $('nav').hidden = false; } else desde = Date.now();
    // El mapa de un tema se abre desde el temario, y sigue siendo temario.
    const marca = p === 'estudiar' && origen === 'temario' ? 'temario' : p;
    for (const x of ['estudiar', 'temario', 'progreso']) { $(x).hidden = x !== p; if (x === marca) $('ir-' + x).setAttribute('aria-current', 'page'); else $('ir-' + x).removeAttribute('aria-current'); }
    window.scrollTo(0, 0);
    if (p === 'progreso') { Progreso.alAbrir(); estado(); }
    if (p === 'temario') pintarTemario();
  }
  $('ir-temario').addEventListener('click', () => { categoria = null; ver('temario'); });
  $('ir-estudiar').addEventListener('click', () => { origen = null; ver('estudiar'); if (['mapa', 'resumen', 'avisos', 'nota', 'entrega'].some(x => !$(x).hidden)) pintarInicio(); });
  $('ir-progreso').addEventListener('click', () => ver('progreso'));

  addEventListener('online', () => sincronizar('app abierta'));
  addEventListener('offline', pintarConexion);
  // Con la app abierta en dos sitios a la vez, lo de uno aparece solo en el otro.
  setInterval(() => { if (!document.hidden && navigator.onLine && $('pregunta').hidden && $('examen').hidden && $('recorrido').hidden && !sinc.enMarcha) sincronizar('app abierta'); }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { reloj.sin += Math.min(Date.now() - reloj.antes, TIC) / 1000 * (Date.now() - reloj.tocado < QUIETO); volcar(); dejarPregunta(); return segundoPlano(); }
    reloj.antes = reloj.tocado = Date.now();
    desde = Date.now();
    if (!$('inicio').hidden) pintarInicio();
    sincronizar('app abierta');
  });
  navigator.serviceWorker?.addEventListener('message', estado);
  // Si llega una versión nueva y no hay sesión en marcha, se aplica al momento.
  const habia = !!navigator.serviceWorker?.controller;
  navigator.serviceWorker?.addEventListener('controllerchange', () => { if (habia && !$('inicio').hidden && !$('estudiar').hidden) location.reload(); else estado(); });

  (async () => {
    navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' });
    let clave;
    try { clave = await cuidarClave(); banco = await E.ajuste('banco') || null; }
    catch (e) { muestra('inicio'); $('saludo').textContent = 'No se puede leer lo guardado'; $('plan').textContent = `Cierra la app y vuelve a abrirla. No borres sus datos ni la desinstales. (${e?.name || 'error'})`; for (const x of ['fecha', 'tiempo-hoy', 'camino', 'empezar']) $(x).hidden = true; return; }
    // Lo que quedó sin apuntar si la app se cerró de golpe.
    const pend = await E.ajuste('tiempoPend').catch(() => null); if (pend) await volcar(pend.dia, Math.round(pend.segundos));
    await pintarInicio();
    await Promise.race([navigator.storage?.persist?.(), new Promise(k => setTimeout(k, 1500))]).catch(() => {});
    // Para saber qué ha pasado si vuelve a faltar algo.
    const version = await versionApp();
    // Que un fallo al apuntar la apertura no impida juntar y enviar lo demás.
    await registrar('apertura', { clave, fijo: await fijo(), version, navegador: navigator.userAgentData?.brands?.map(b => b.brand + ' ' + b.version).join(', ') || navigator.userAgent }).catch(() => {});
    sincronizar('app abierta');
  })();
}
