{
  const $ = i => document.getElementById(i);
  const F = Formula, E = Envio, P = Preguntas;
  const { num } = P;
  const TOPE = 15;
  const crea = (t, texto, clase) => { const e = document.createElement(t); if (texto !== undefined) e.textContent = texto; if (clase) e.className = clase; return e; };
  const pintaFormula = s => F.dibujar(F.leer(F.partir(s)));

  let banco = null, cola = [], hechas = 0, total = 0, libre = false, marcador;
  let q, fichas, cursor, ecuacion, puestos, resultado, elegida, inicio, porEnsenar = new Set(), ayuda, revisiones, primeraEleccion, fallo;

  // ---- Dibujos del banco: solo formas y texto ----
  const FORMAS = new Set(['svg', 'g', 'path', 'line', 'circle', 'ellipse', 'rect', 'text']);
  const ATRIB = new Set(['viewBox', 'class', 'd', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'fill', 'stroke', 'text-anchor']);
  function dibujo(texto) {
    const raiz = new DOMParser().parseFromString(P.rellena(texto, q.m), 'image/svg+xml').documentElement;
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

  // ---- Inicio y sesión ----
  async function pintarInicio() {
    muestra('inicio');
    if (!banco) {
      const clave = await E.ajuste('clave');
      $('saludo').textContent = 'Faltan las preguntas';
      $('plan').textContent = clave ? 'Se están descargando. Hace falta conexión solo esta vez.' : 'Pon la clave de envío en Progreso y se descargarán solas.';
      $('empezar').hidden = $('practicar').hidden = true;
      return;
    }
    const s = Repaso.sesion(banco, await E.eventos(), new Date(), TOPE);
    const n = s.cola.length, rep = Math.min(s.repasos, TOPE), form = s.cola.filter(c => s.porEnsenar.has(c.id)).length;
    $('empezar').hidden = !n; $('practicar').hidden = s.porEnsenar.size === s.vivos.length;
    $('practicar').className = n ? 'suave' : 'fuerte';
    $('saludo').textContent = n ? (n === 1 ? 'Hoy toca 1 pregunta' : `Hoy tocan ${n} preguntas`) : 'Hoy ya has terminado';
    $('plan').textContent = n
      ? [rep && `${rep} de repaso`, n - rep && `${n - rep} ${n - rep === 1 ? 'nueva' : 'nuevas'}`].filter(Boolean).join(' y ') + '.' + (form ? ` Hoy te enseño ${form === 1 ? 'una fórmula' : form + ' fórmulas'}.` : '') + (s.repasos > TOPE ? ` Son las ${TOPE} que más valen de ${s.repasos} pendientes.` : '')
      : s.proxima ? 'El próximo repaso es el ' + s.proxima.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }) + '.' : '';
  }
  async function empezar(sinContar) {
    const ev = await E.eventos(), s = Repaso.sesion(banco, ev, new Date(), TOPE);
    libre = sinContar; porEnsenar = s.porEnsenar;
    cola = (libre ? P.mezcla(s.vivos.filter(c => !porEnsenar.has(c.id))).slice(0, TOPE) : s.cola).map(c => ({ c, anterior: s.est.get(c.id)?.variante, test: !!s.est.get(c.id)?.sabida }));
    hechas = 0; total = cola.length;
    marcador = { bien: 0, dudas: 0, aprendiendo: 0, seguroMal: 0, fallos: {} };
    siguiente();
  }
  $('empezar').addEventListener('click', () => empezar(false));
  $('practicar').addEventListener('click', () => empezar(true));

  const PASOS = ['leccion', 'eleccion', 'formula', 'datos', 'resultado', 'opciones', 'final'];
  function muestra(s) { for (const x of ['inicio', 'pregunta', 'cierre']) $(x).hidden = x !== s; }
  function paso(p) {
    for (const x of PASOS) $('paso-' + x).hidden = x !== p;
    $('confianza').hidden = p !== 'resultado';
    window.scrollTo(0, 0);
  }

  function siguiente() {
    if (!cola.length) return cerrar();
    const t = cola.shift();
    q = P.crear(t.c, t);
    q.repeticion = !!t.repeticion;
    fichas = []; cursor = 0; puestos = null; resultado = null; elegida = null; ecuacion = null; revisiones = 0; fallo = null; primeraEleccion = null;
    inicio = Date.now();
    $('enunciado').textContent = q.enunciado; $('enunciado').hidden = false;
    $('figura').replaceChildren(...(t.c.figura ? [dibujo(t.c.figura)] : []));
    $('pista').textContent = ''; $('motivo').value = ''; $('motivo-mala').value = '';
    $('form-mala').hidden = true;
    $('avance').firstElementChild.style.transform = `scaleX(${hechas / total})`;
    ayuda = false;
    muestra('pregunta');
    if (q.conFormula && porEnsenar.has(t.c.id)) ensenar('nueva'); else paso('eleccion');
  }

  // ---- Enseñar una fórmula: se muestra entera, se tapa y la escribe él desde cero ----
  async function ensenar(motivo) {
    const c = q.c, x = $('leccion');
    ayuda = true; porEnsenar.delete(c.id);
    $('leccion-titulo').textContent = (motivo === 'nueva' ? 'Fórmula nueva: ' : '') + c.nombre;
    const g = crea('div', '', 'grande'); g.append(pintaFormula(c.formula));
    const l = crea('div', '', 'piezas');
    for (const [s, que, u] of c.simbolos) { const d = crea('div'); d.append(crea('b', s), crea('span', que), crea('i', u)); l.append(d); }
    let ej;
    if (c.ejemplo) ej = [crea('p', c.ejemplo.enunciado), pintaFormula(c.ejemplo.formula), crea('p', c.ejemplo.resultado, 'tuyo')];
    else {
      let o; for (let i = 0; i < 20 && (!o || o.verdad === q.verdad); i++) o = P.crear(c, { anterior: q.variante });
      ej = [crea('p', o.enunciado), ...(c.explicacion.despeje !== c.formula ? [pintaFormula(c.explicacion.despeje)] : []), sustituida(o), crea('p', `${c.incognita} = ${o.correcta}`, 'tuyo')];
    }
    x.replaceChildren(g, dibujo(c.explicacion.dibujo), l, crea('p', P.rellena(c.explicacion.texto, q.m)), crea('h2', 'Ejemplo'), ...ej);
    $('enunciado').hidden = true; $('pista').textContent = '';
    paso('leccion');
    await registrar('leccion', { pregunta: c.id, motivo, libre, repeticion: q.repeticion });
  }
  $('no-la-se').addEventListener('click', () => ensenar('no-me-la-se'));
  $('tapar').addEventListener('click', () => {
    $('enunciado').hidden = false;
    fichas = []; cursor = 0;
    teclas(); pintar(); paso('formula');
  });
  const sustituida = o => F.dibujar(F.leer(F.partir(o.c.explicacion.despeje).flatMap(t => t in o.datos ? [...P.cifras(o.datos[t])] : [t])));

  // ---- Elegir camino: no se avisa antes de si se deduce o es de memoria ----
  $('con-formula').addEventListener('click', () => {
    primeraEleccion = 'formula';
    if (q.c.formula) { teclas(); pintar(); return paso('formula'); }
    $('pista').textContent = 'Esta no sale de una fórmula: hay que saberla.';
    aOpciones();
  });
  $('con-opciones').addEventListener('click', () => {
    primeraEleccion = 'opciones';
    if (!q.conFormula) return aOpciones();
    $('pista').textContent = 'Esta sí se deduce. Escribe primero la fórmula.';
    teclas(); pintar(); paso('formula');
  });

  // ---- Lienzo y teclado ----
  const FIJAS = ['7', '8', '9', '(', ')', '⌫', '4', '5', '6', '×', '÷', '√', '1', '2', '3', '+', '−', 'x²', '0', ',', '=', '◀', '▶', 'Listo'];
  const NOMBRE = { '⌫': 'Borrar', '◀': 'Mover a la izquierda', '▶': 'Mover a la derecha', '√': 'Raíz cuadrada', 'x²': 'Al cuadrado' };
  let letras = [];
  function teclas() {
    letras = [...Object.keys(q.c.vars), ...q.c.extra].slice(0, 6).sort((a, b) => a.localeCompare(b, 'es'));
    $('teclado').replaceChildren(...[...letras, ...FIJAS].map(t => {
      const b = crea('button', t, letras.includes(t) ? 'v' : t === 'Listo' ? 'listo' : '');
      b.type = 'button';
      if (t === 'cosφ') b.classList.add('largo');
      if (NOMBRE[t]) b.setAttribute('aria-label', NOMBRE[t]);
      b.addEventListener('click', () => pulsar(t));
      return b;
    }));
  }
  function pulsar(t) {
    if (t === 'Listo') return trasFormula();
    if (t === '⌫') { if (cursor) fichas.splice(--cursor, 1); }
    else if (t === '◀') cursor = Math.max(0, cursor - 1);
    else if (t === '▶') cursor = Math.min(fichas.length, cursor + 1);
    else fichas.splice(cursor++, 0, t === 'x²' ? '²' : t);
    pintar();
  }
  addEventListener('keydown', e => {
    if ($('paso-formula').hidden || $('pregunta').hidden || $('estudiar').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.tagName === 'BUTTON' && e.key === 'Enter') return;
    const t = { Backspace: '⌫', ArrowLeft: '◀', ArrowRight: '▶', Enter: 'Listo', '*': '×', '/': '÷', '-': '−', '.': ',', '^': 'x²', c: 'cosφ' }[e.key]
      || letras.find(l => l === e.key) || letras.find(l => l.toLowerCase() === e.key.toLowerCase()) || e.key;
    if (FIJAS.includes(t) || letras.includes(t)) { e.preventDefault(); pulsar(t); }
  });
  function pintar() {
    const l = $('lienzo');
    l.replaceChildren();
    fichas.forEach((t, i) => {
      if (i === cursor) l.append(crea('i'));
      const b = crea('button', t);
      b.type = 'button'; b.tabIndex = -1;
      b.addEventListener('click', () => { cursor = i + 1; pintar(); });
      l.append(b);
    });
    if (cursor === fichas.length) l.append(crea('i'));
    $('aviso').textContent = '';
    $('lectura').replaceChildren();
    try { $('lectura').append(F.dibujar(F.leer(fichas))); } catch { /* a medio escribir */ }
  }
  function trasFormula() {
    try { ecuacion = F.comoEcuacion(F.leer(fichas), q.c.incognita); }
    catch (e) { $('aviso').textContent = e.message; return; }
    $('pista').textContent = '';
    if (q.c.tipo === 'calculo') aDatos(); else aOpciones();
  }

  // ---- Datos y resultado ----
  function aDatos() {
    $('tu-formula').replaceChildren(F.dibujar(ecuacion));
    const f = $('datos');
    f.replaceChildren();
    for (const v of F.variables(ecuacion)) if (v !== q.c.incognita) {
      const l = crea('label', v), i = crea('input'), u = crea('span', q.c.vars[v]?.unidad === 'pares' ? '' : q.c.vars[v]?.unidad || '');
      i.name = v; i.inputMode = 'decimal'; i.autocomplete = 'off';
      if (puestos && v in puestos) i.value = P.cifras(puestos[v]);
      l.append(i, u); f.append(l);
    }
    $('aviso-datos').textContent = '';
    paso('datos');
    f.querySelector('input')?.focus();
  }
  function aNumero(s) {
    s = s.trim().replace(/\s/g, '');
    if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
  }
  $('volver').addEventListener('click', () => paso('formula'));
  $('revisar').addEventListener('click', () => { revisiones++; paso('formula'); });
  $('datos').addEventListener('submit', ev => {
    ev.preventDefault();
    const v = {};
    for (const i of $('datos').querySelectorAll('input')) {
      v[i.name] = aNumero(i.value);
      if (Number.isNaN(v[i.name])) { $('aviso-datos').textContent = 'Falta el valor de ' + i.name; i.focus(); return; }
    }
    document.activeElement?.blur();
    puestos = v;
    resultado = F.resolver(ecuacion, q.c.incognita, puestos);
    $('resultado').textContent = resultado === null ? 'No sale ningún valor' : `${q.c.incognita} = ${P.conUnidad(resultado, q.unidad)}`;
    paso('resultado');
  });

  // ---- Opciones ----
  function aOpciones() {
    $('mi-formula').replaceChildren(...(ecuacion ? [F.dibujar(ecuacion)] : []));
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
    const conFormula = !!ecuacion;
    const formulaBien = conFormula ? P.formulaBien(q.c, ecuacion) : null;
    let acierto;
    if (puestos) {
      acierto = formulaBien && resultado !== null && Math.abs(resultado / q.verdad - 1) < 0.01;
      if (!acierto) fallo = P.fallo(q, formulaBien, resultado, puestos);
    } else {
      acierto = !!elegida.ok && formulaBien !== false;
      const casi = formulaBien === false && P.casi(q.c, ecuacion);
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
    v.textContent = acierto ? (ayuda ? 'Correcto. Volverá a salir para que se te quede' : seguro ? 'Correcto' : 'Correcto, pero con dudas: volverá a salir pronto') : elegida?.ok ? 'La opción es buena, la fórmula no' : 'No es correcto';
    v.className = acierto ? 'bien' : 'mal';
    $('porque').hidden = acierto; $('explicacion').hidden = true; $('siguiente').hidden = !acierto; $('mala').hidden = false;
    $('siguiente').textContent = cola.length || ((!acierto || ayuda) && !q.repeticion) ? 'Siguiente' : 'Terminar';
    $('paso-final').hidden = false; $('confianza').hidden = true; $('revisar').hidden = $('creible').hidden = true;
    if (acierto) explicar();
    v.focus({ preventScroll: true });
    if (!q.repeticion) {
      hechas++;
      if (ayuda) marcador.aprendiendo++;
      else if (acierto && seguro) marcador.bien++;
      else if (acierto) marcador.dudas++;
      else { if (seguro) marcador.seguroMal++; marcador.fallos[fallo.tipo] = (marcador.fallos[fallo.tipo] || 0) + 1; }
      // Lo fallado o recién enseñado vuelve al final de la sesión, con otro enunciado, sin contar para el repaso.
      if (!acierto || ayuda) cola.push({ c: q.c, anterior: q.variante, repeticion: true });
    }
    await registrar('respuesta', {
      pregunta: q.c.id, rev: q.c.rev, modo: puestos ? 'formula' : conFormula ? 'formula+opciones' : 'opciones', variante: q.variante, enunciado: q.enunciado,
      primeraEleccion: q.c.formula && !q.conFormula ? null : primeraEleccion, seDeduce: !!q.c.formula, formula: conFormula ? fichas.join(' ') : null, formulaBien, puestos, resultado,
      opciones: puestos ? null : q.opciones.map(o => o.t), elegida: puestos ? null : elegida.t, correcta: q.correcta,
      acierto, seguro, fallo: fallo?.tipo ?? null, ayuda, revisiones, segundos: Math.round((Date.now() - inicio) / 1000), libre, repeticion: q.repeticion
    });
  }
  function explicar() {
    const x = $('explicacion'), e = q.c.explicacion;
    x.replaceChildren();
    if (fallo) x.append(crea('p', fallo.porque, 'tuyo'));
    if (e.dibujo) x.append(dibujo(e.dibujo));
    x.append(crea('p', P.rellena(e.texto, q.m)));
    if (q.c.formula) x.append(pintaFormula(q.c.formula));
    if (e.piezas) {
      const l = crea('div', '', 'piezas');
      for (const [a, b] of e.piezas) { const d = crea('div'); d.append(crea('b', P.rellena(a, q.m)), crea('span', P.rellena(b, q.m))); l.append(d); }
      x.append(l);
    }
    if (e.tabla) {
      const t = crea('table'), fila = (cs, tag, n) => { const r = crea('tr'); cs.forEach(c => r.append(crea(tag, P.rellena(c, q.m), n === e.tabla.marca ? 'marca' : ''))); t.append(r); };
      fila(e.tabla.cabeza, 'th'); e.tabla.filas.forEach((f, i) => fila(f, 'td', i));
      x.append(t);
    }
    if (e.despeje) {
      if (e.despeje !== q.c.formula) x.append(pintaFormula(e.despeje));
      x.append(sustituida(q));
      x.append(crea('p', `${q.c.incognita} = ${q.correcta}`, 'tuyo'));
    }
    x.hidden = false; $('porque').hidden = true; $('siguiente').hidden = false;
  }
  $('ver').addEventListener('click', async () => {
    const motivo = $('motivo').value.trim();
    document.activeElement?.blur();
    explicar();
    if (motivo) await registrar('motivo', { pregunta: q.c.id, fallo: fallo.tipo, motivo, libre });
  });
  $('siguiente').addEventListener('click', () => { $('revisar').hidden = $('creible').hidden = false; siguiente(); });
  $('mala').addEventListener('click', () => { $('form-mala').hidden = !$('form-mala').hidden; if (!$('form-mala').hidden) $('motivo-mala').focus(); });
  $('form-mala').addEventListener('submit', async e => {
    e.preventDefault();
    await registrar('mala', { pregunta: q.c.id, rev: q.c.rev, variante: q.variante, enunciado: q.enunciado, motivo: $('motivo-mala').value.trim() });
    cola = cola.filter(t => t.c.id !== q.c.id);
    $('form-mala').hidden = true; $('mala').hidden = true;
    $('revisar').hidden = $('creible').hidden = false; siguiente();
  });

  // ---- Cierre ----
  const FALLOS = {
    unidades: 'unidades', datos: 'copiar mal un dato', formula: 'fórmula equivocada', 'raiz-de-3': '√3', 'factor-de-potencia': 'olvidar cos φ', parentesis: 'paréntesis',
    despeje: 'despejar', cuadrado: 'el cuadrado', 'ida-y-vuelta': 'ida y vuelta del cable', 'serie-paralelo': 'serie y paralelo', inversa: 'dejar la inversa', 'suma-directa': 'sumar R y X',
    'estrella-triangulo': 'estrella y triángulo', confundir: 'confundir dos conceptos', dato: 'dato de memoria', multiplicador: 'número de ceros', orden: 'cambiar el orden', conversion: 'pasar de base'
  };
  const mayor = f => Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n]) => `${FALLOS[t] || t} (${n})`).join(', ');
  const fila = (t, v, s) => { const li = crea('li'), d = crea('div', t); if (s) d.append(crea('small', s)); li.append(d, crea('b', v)); return li; };
  function cerrar() {
    muestra('cierre');
    $('cierre-titulo').textContent = libre ? 'Práctica terminada' : 'Sesión terminada';
    $('cierre-datos').replaceChildren(
      fila('Sabidas', `${marcador.bien} de ${hechas}`),
      ...(marcador.aprendiendo ? [fila('Fórmulas que estás aprendiendo', marcador.aprendiendo, 'No cuentan como fallo.')] : []),
      fila('Acertadas con dudas', marcador.dudas),
      fila('Falladas estando seguro', marcador.seguroMal, 'Son las más peligrosas en el examen.'),
      ...(Object.keys(marcador.fallos).length ? [fila('Fallos: ' + mayor(marcador.fallos), '')] : []));
    $('atasco').value = $('pega').value = '';
    if (!libre) sincronizar('fin de sesión');
  }
  $('form-cierre').addEventListener('submit', async e => {
    e.preventDefault();
    await registrar('cierre', { ...marcador, hechas, libre, atasco: $('atasco').value.trim(), pega: $('pega').value.trim() });
    sincronizar('fin de sesión');
    pintarInicio();
  });

  // ---- Guardado, sincronización y estado ----
  const instalada = () => matchMedia('(display-mode: standalone)').matches;
  let ultimoError = '';

  async function registrar(tipo, d) {
    await E.guardar(tipo, { conexion: navigator.onLine, instalada: instalada(), ...d });
    if (!navigator.onLine) segundoPlano();
    estado();
  }
  async function segundoPlano() {
    try { await (await navigator.serviceWorker?.getRegistration())?.sync?.register('enviar'); } catch { /* queda el envío con la app abierta */ }
  }
  async function sincronizar(origen) {
    if (!navigator.onLine) segundoPlano();
    else {
      try {
        await E.enviar(origen);
        if (await E.traer()) { banco = await E.ajuste('banco'); if (!$('inicio').hidden) pintarInicio(); }
        ultimoError = '';
      } catch (e) { ultimoError = e instanceof TypeError ? 'No se ha podido conectar. Se reintentará solo.' : e.message; }
    }
    estado();
  }
  async function estado() {
    const ev = await E.eventos(), pend = ev.filter(e => !e.enviado).length;
    $('punto').textContent = pend || '';
    if ($('progreso').hidden) return;
    const ult = await E.ajuste('ultimoEnvio'), clave = await E.ajuste('clave');
    const lista = !!navigator.serviceWorker?.controller && (await caches.keys()).some(k => k.startsWith('app-estudio-'));
    const sin = ev.some(e => e.tipo === 'apertura' && !e.conexion && !e.dispositivo);
    const filas = [
      [instalada(), 'Instalada como app', instalada() ? '' : 'Ahora está abierta en el navegador.'],
      [lista && !!banco, 'Lista para usar sin conexión', lista && banco ? '' : banco ? 'Descargando la app.' : 'Faltan las preguntas.'],
      [sin, 'Abierta alguna vez sin conexión', sin ? '' : 'Pon el modo avión con el wifi apagado y ábrela.'],
      [!!clave, 'Clave de envío', clave ? 'Guardada en este dispositivo.' : 'Falta ponerla, abajo.'],
      [!pend && !!ult, pend ? `${pend} registros esperando a enviarse` : 'Todo enviado', ultimoError || (ult ? `Último envío: ${new Date(ult.hora).toLocaleString('es-ES')}, ${ult.origen}.` : 'Todavía no se ha enviado nada.')]
    ];
    $('estado').replaceChildren(...filas.map(([ok, t, s]) => {
      const li = crea('li'), d = crea('div', t);
      d.append(crea('small', s)); li.append(crea('span', ok ? '✓' : '○', ok ? 'bien' : ''), d);
      return li;
    }));
    $('form-clave').hidden = !!clave && !/clave/.test(ultimoError);

    const r = ev.filter(e => e.tipo === 'respuesta' && e.modo && !e.libre && !e.repeticion && !e.ayuda);
    const est = Repaso.estados(ev), fallos = {};
    r.forEach(e => { if (e.fallo) fallos[e.fallo] = (fallos[e.fallo] || 0) + 1; });
    const seg = r.filter(e => e.seguro), elegidas = r.filter(e => e.primeraEleccion);
    const pct = (a, b) => b.length ? num(100 * a.length / b.length, 0) + ' %' : '–';
    $('metricas').replaceChildren(
      fila('Te las sabes', `${[...est.values()].filter(s => s.sabida).length} de ${banco ? banco.conceptos.length : 0}`, 'Seguro y bien tres días distintos.'),
      ...(banco ? [fila('Fórmulas vistas', `${banco.conceptos.filter(c => c.formula).length - Repaso.sinPresentar(banco.conceptos, ev).size} de ${banco.conceptos.filter(c => c.formula).length}`)] : []),
      fila('Aciertos', pct(r.filter(e => e.acierto), r)),
      fila('Fallos estando seguro', pct(seg.filter(e => !e.acierto), seg)),
      fila('Aciertas si se deduce o es de memoria', pct(elegidas.filter(e => (e.primeraEleccion === 'formula') === e.seDeduce), elegidas)),
      fila('Tus fallos típicos', '', mayor(fallos) || 'Todavía no hay.'));
  }
  $('form-clave').addEventListener('submit', async e => {
    e.preventDefault();
    const c = $('clave').value.trim();
    try {
      if (!c) throw new Error('Pega la clave');
      $('aviso-clave').textContent = 'Comprobando…';
      await E.comprobarClave(c);
      await E.ponerAjuste('clave', c);
      $('clave').value = ''; $('aviso-clave').textContent = ''; ultimoError = '';
      sincronizar('app abierta');
    } catch (x) { $('aviso-clave').textContent = x instanceof TypeError ? 'Hace falta conexión para comprobar la clave' : x.message; }
  });
  $('enviar-ya').addEventListener('click', () => sincronizar('botón'));

  function ver(p) {
    for (const x of ['estudiar', 'progreso']) { $(x).hidden = x !== p; $('ir-' + x).toggleAttribute('aria-current', x === p); }
    if (p === 'progreso') estado();
  }
  $('ir-estudiar').addEventListener('click', () => ver('estudiar'));
  $('ir-progreso').addEventListener('click', () => ver('progreso'));

  addEventListener('online', () => sincronizar('app abierta'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return segundoPlano();
    if (!$('inicio').hidden) pintarInicio();
    sincronizar('app abierta');
  });
  navigator.serviceWorker?.addEventListener('message', estado);
  // Si llega una versión nueva y no hay sesión en marcha, se aplica al momento.
  const habia = !!navigator.serviceWorker?.controller;
  navigator.serviceWorker?.addEventListener('controllerchange', () => { if (habia && !$('inicio').hidden && $('progreso').hidden) location.reload(); else estado(); });

  (async () => {
    navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' });
    navigator.storage?.persist?.();
    banco = await E.ajuste('banco') || null;
    await pintarInicio();
    await registrar('apertura', {});
    sincronizar('app abierta');
  })();
}
