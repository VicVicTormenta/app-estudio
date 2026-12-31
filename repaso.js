// Qué toca estudiar. El estado se calcula siempre a partir de las respuestas guardadas.
(function (g) {
  const { fsrs, createEmptyCard, Rating } = g.FSRS;
  const plan = fsrs({ request_retention: 0.9, enable_fuzz: false, enable_short_term: false });
  const TANDA = 5, DE_CADA_EN_TANDA = 2; // «Estudiar más»: temas nuevos por tanda, y cuántos de ellos pueden ser fórmulas o de nivel examen
  const DIAS_PARA_SABERLA = 3, DIAS_PARA_SUBIR = 2, EXAMEN_AL_DIA = 3;
  const dia = f => { const d = new Date(f); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

  // Acertar con dudas no cuenta como sabida, pero tampoco como olvidada: vuelve a los dos días o más tarde, y resta un acierto seguro.
  // Lo recién enseñado cuenta como no sabido. Las repeticiones y la práctica libre no cuentan.
  const DUDA = 2;
  function estados(eventos) {
    const m = new Map();
    const orden = eventos.filter(e => e.tipo === 'respuesta' && e.modo && !e.libre && !e.repeticion).sort((a, b) => a.hora < b.hora ? -1 : 1);
    for (const e of orden) {
      const s = m.get(e.pregunta) || { carta: createEmptyCard(new Date(e.hora)), aciertos: [], n: 0, primera: e.hora };
      const bien = e.acierto && e.seguro && !e.ayuda, duda = e.acierto && !e.seguro && !e.ayuda;
      s.carta = plan.next(s.carta, new Date(e.hora), bien ? Rating.Good : duda ? Rating.Hard : Rating.Again).card;
      if (duda) { const d = new Date(e.hora); d.setDate(d.getDate() + DUDA); if (s.carta.due < d) s.carta.due = d; }
      // Aciertos seguidos en días distintos y con enunciados distintos.
      if (duda) s.aciertos.pop();
      else if (!bien) s.aciertos = [];
      else if (!s.aciertos.some(a => a.dia === dia(e.hora))) s.aciertos.push({ dia: dia(e.hora), enunciado: e.mismo ? 'v' + e.variante : e.enunciado, variante: e.variante });
      s.sabida = s.aciertos.length >= DIAS_PARA_SABERLA && new Set(s.aciertos.map(a => a.enunciado)).size >= DIAS_PARA_SABERLA;
      s.ultima = e.hora; s.n++; s.variante = e.variante; s.bien = bien;
      m.set(e.pregunta, s);
    }
    return m;
  }
  // ---- Cada pregunta fallada vuelve ella misma, no otra del mismo tema ----
  // Al día siguiente igual y dos días después del revés. Mientras quede una, el tema no cuenta como sabido.
  // Clave: el número del enunciado. `lado` es 0 si toca igual que siempre y 1 si toca del revés.
  const VUELVE = 1, REVES = 2, DATOS_AL_DIA = 12, VECES = 3;
  const mas = (f, n) => { const d = new Date(f); d.setDate(d.getDate() + n); return d; };
  // Un fallo en la práctica también cuenta: esa pregunta vuelve mañana. Un acierto en la práctica no adelanta nada.
  const contestadas = (eventos, practica) => eventos.filter(e => e.tipo === 'respuesta' && e.modo && (!e.libre || practica && !e.acierto) && !e.recorrido && !e.hueco && Number.isInteger(e.variante)).sort((a, b) => a.hora < b.hora ? -1 : 1);
  function fallados(eventos) {
    const m = new Map(), vistos = new Set(eventos.filter(e => e.tipo === 'respuesta' && e.recorrido).map(e => e.pregunta));
    for (const e of contestadas(eventos, true)) {
      const k = e.reves ?? e.variante, lado = e.reves === undefined ? 0 : 1, l = m.get(e.pregunta) || new Map(), x = l.get(k);
      // Lo recién enseñado no es un fallo; pedir la ficha de algo ya visto, sí.
      if (!e.acierto || e.ayuda && vistos.has(e.pregunta)) l.set(k, { lado, faltan: 2, dia: dia(e.hora), toca: mas(e.hora, VUELVE), rev: e.rev });
      else if (x && !e.repeticion && !e.ayuda && dia(e.hora) > x.dia) {
        x.dia = dia(e.hora);
        if (!e.seguro) x.toca = mas(e.hora, DUDA);
        else if (--x.faltan) { x.lado = 1 - x.lado; x.toca = mas(e.hora, REVES); } else l.delete(k);
      }
      vistos.add(e.pregunta); m.set(e.pregunta, l);
    }
    return m;
  }
  // El segundo rato del día: lo nuevo y lo fallado hoy, hasta acertarlo sin la ficha.
  function segundoRato(eventos, conceptos, ahora) {
    const m = new Map(), porId = new Map(conceptos.map(c => [c.id, c])), antes = new Set();
    const l = contestadas(eventos); for (const e of l) if (dia(e.hora) !== dia(ahora)) antes.add(e.pregunta);
    // Las repeticiones, después: con dos respuestas a la misma hora, el orden no puede dejar una pregunta pendiente para siempre.
    for (const e of [...l.filter(e => !e.repeticion), ...l.filter(e => e.repeticion)]) {
      if (dia(e.hora) !== dia(ahora)) continue;
      const k = e.reves ?? e.variante, reves = e.reves !== undefined, x = m.get(e.pregunta);
      if (!e.repeticion) { if (!e.acierto || e.ayuda) m.set(e.pregunta, { variante: k, reves, mal: !e.acierto || antes.has(e.pregunta), n: 0, hora: e.hora }); }
      else if (x && new Date(e.hora) >= new Date(x.hora) && (e.acierto && !e.ayuda && (!x.mal || k === x.variante) || ++x.n >= VECES)) m.delete(e.pregunta);
    }
    return [...m].map(([id, x]) => ({ c: porId.get(id), variante: x.variante, reves: x.reves, repeticion: true, hora: x.hora })).filter(t => t.c?.variantes[t.variante]);
  }
  // Respuestas dadas por malas por un fallo de la app, apuntadas en el banco. Los datos guardados no se tocan.
  function corregidos(banco, eventos) {
    const mal = new Set(banco?.correcciones);
    return mal.size ? eventos.map(e => mal.has(e.id) ? { ...e, acierto: true, formulaBien: true, fallo: null } : e) : eventos;
  }
  function retiradas(eventos, conceptos) {
    const rev = new Map(conceptos.map(c => [c.id, c.rev]));
    return new Set(eventos.filter(e => (e.tipo === 'mala' || e.tipo === 'aviso' && e.clase === 'fallo') && e.rev >= rev.get(e.pregunta)).map(e => e.pregunta));
  }
  // Lo que la app aún no le ha enseñado: fórmulas que no ha escrito bien y datos que nunca ha contestado.
  function sinPresentar(conceptos, eventos) {
    const vistas = new Set(eventos.filter(e => e.tipo === 'leccion' || (e.tipo === 'respuesta' && (e.formulaBien || !e.seDeduce))).map(e => e.pregunta));
    return new Set(conceptos.filter(c => (c.formula ? c.simbolos : c.ficha) && !vistas.has(c.id)).map(c => c.id));
  }
  const baraja = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // Repasos que traerá un tema nuevo en una semana si se va acertando. Lo recién enseñado vuelve al día siguiente.
  function repasosEnUnaSemana(ahora, ensenado) {
    let carta = plan.next(createEmptyCard(ahora), ahora, ensenado ? Rating.Again : Rating.Good).card, n = 0;
    while (carta.due - ahora <= 7 * 864e5) { n++; carta = plan.next(carta, carta.due, Rating.Good).card; }
    return n;
  }
  // Primero los repasos de más valor (peso en el examen por riesgo de olvido), mezclados; luego lo nuevo, por bloques.
  function sesion(banco, eventos, ahora, tope) {
    const est = estados(eventos), fuera = retiradas(eventos, banco.conceptos), hoy = dia(ahora);
    // Las de nivel examen (`tras`) salen cuando el dato se ha acertado seguro dos días seguidos de estudio.
    const abierta = c => !c.tras || est.has(c.id) || est.get(c.tras)?.aciertos.length >= DIAS_PARA_SUBIR;
    const vivos = banco.conceptos.filter(c => !fuera.has(c.id) && abierta(c));
    // Con menos de tres enunciados, basta con haberlos acertado todos.
    for (const c of vivos) if (c.variantes.length < DIAS_PARA_SABERLA && est.has(c.id)) { const s = est.get(c.id); s.sabida = s.aciertos.length >= DIAS_PARA_SABERLA && new Set(s.aciertos.map(a => a.enunciado)).size >= c.variantes.length; }
    // Preguntas falladas sin recuperar. Si la pregunta ha cambiado desde entonces, no cuenta.
    const mal = fallados(eventos), manana0 = mas(ahora, 1);
    for (const c of vivos) if (est.has(c.id)) {
      const s = est.get(c.id), l = [...mal.get(c.id) || []].filter(([k, x]) => c.variantes[k] && !(x.rev < c.rev)).map(([variante, x]) => ({ variante, reves: !!x.lado, toca: x.toca })).sort((a, b) => a.toca - b.toca);
      s.fallos = l; if (l.length) s.sabida = false;
      // Una por tema y día.
      const hecho = dia(s.ultima) === hoy, d = l[0] && (hecho && l[0].toca < manana0 ? manana0 : l[0].toca);
      s.vence = d && d < s.carta.due ? d : s.carta.due; s.soloDato = !!d && dia(s.carta.due) > hoy && dia(d) < dia(s.carta.due); s.dato = l.length && dia(d) <= hoy ? l[0] : null;
    }
    const valor = c => c.peso * (1 - plan.get_retrievability(est.get(c.id).carta, ahora, false));
    const porEnsenar = sinPresentar(vivos, eventos);
    let cupo = (banco.formulasNuevasPorDia ?? 3) - eventos.filter(e => e.tipo === 'leccion' && e.motivo === 'nueva' && e.formula && dia(e.hora) === hoy).length;
    const conFormula = new Set(vivos.filter(c => c.formula).map(c => c.id));
    // Los porqués de un concepto por pasos no gastan el cupo de temas nuevos.
    const porques = new Set(vivos.filter(c => c.recorrido).map(c => c.id));
    let cupoNuevas = (banco.nuevasPorDia ?? 15) - [...est].filter(([id, s]) => dia(s.primera) === hoy && !porques.has(id)).length;
    let aplazadas = 0;
    const cabe = c => { if (!porEnsenar.has(c.id) || !conFormula.has(c.id)) return true; if (cupo > 0) { cupo--; return true; } aplazadas++; return false; };
    const maximo = banco.repasosPorDia ?? Infinity, repasados = [...est.values()].filter(s => dia(s.ultima) === hoy && dia(s.primera) !== hoy).length, vencidos = vivos.filter(c => est.has(c.id) && dia(est.get(c.id).carta.due) <= hoy).length;
    // Los que vuelven solo por una pregunta fallada, primero los fallos recientes: con un máximo al día y sin pasar del tope, para que no frenen lo nuevo.
    const cupoDatos = Math.max(0, Math.min(maximo - repasados - vencidos, DATOS_AL_DIA - new Set(eventos.filter(e => e.soloDato && dia(e.hora) === hoy).map(e => e.pregunta)).size));
    const porDato = vivos.filter(c => est.get(c.id)?.soloDato && est.get(c.id).dato).sort((a, b) => est.get(b.id).dato.toca - est.get(a.id).dato.toca), entran = new Set(porDato.slice(0, cupoDatos).map(c => c.id));
    const repasos = vivos.filter(c => est.has(c.id) && (dia(est.get(c.id).carta.due) <= hoy || entran.has(c.id))).sort((a, b) => valor(b) - valor(a)), pendientes = [...repasos];
    repasos.splice(0, Infinity, ...pendientes.filter(cabe));
    // Con más repasos pendientes que el máximo del día, no entra nada nuevo.
    const atasco = repasos.length + repasados > maximo;
    if (atasco) cupoNuevas = 0;
    repasos.splice(Math.max(0, maximo - repasados));
    const deExamen = new Set(vivos.filter(c => c.tras && !c.recorrido).map(c => c.id));
    const cupoExamen = (banco.examenPorDia ?? EXAMEN_AL_DIA) - [...est].filter(([id, s]) => deExamen.has(id) && dia(s.primera) === hoy).length;
    const sinVer = vivos.filter(c => !est.has(c.id)), subidas = sinVer.filter(c => c.tras);
    if (subidas.length > cupoExamen) aplazadas++;
    const nuevas = [...subidas.slice(0, Math.max(0, cupoExamen)), ...sinVer.filter(c => !c.tras)].filter(c => { if (cupoNuevas <= 0) { aplazadas++; return false; } if (!cabe(c)) return false; cupoNuevas--; return true; });
    const elegidos = repasos.slice(0, tope);
    baraja(elegidos);
    const cola = elegidos.concat(nuevas.slice(0, Math.max(0, tope - elegidos.length)));
    const manana = new Date(ahora); manana.setDate(manana.getDate() + 1);
    const futuras = vivos.filter(c => est.has(c.id)).map(c => est.get(c.id)).filter(s => !s.soloDato).map(s => s.carta.due).filter(d => dia(d) > hoy).sort((a, b) => a - b);
    const datos = vivos.filter(c => est.get(c.id)?.soloDato && !entran.has(c.id)).map(c => est.get(c.id).vence).map(d => dia(d) <= hoy ? manana : d).sort((a, b) => a - b);
    const porDia = n => {
      let quedan = 0, entra = 0;
      for (let i = 1; i <= n; i++) { quedan += datos.filter(f => dia(f) === dia(mas(ahora, i))).length; entra = Math.min(DATOS_AL_DIA, quedan); quedan -= entra; }
      return futuras.filter(f => dia(f) === dia(mas(ahora, n))).length + entra;
    };
    // Terminado lo del día, se puede seguir: lo que dejó fuera el tope y, sin repasos pendientes, una tanda de temas nuevos.
    let otra = null;
    if (!cola.length && pendientes.length) otra = { tipo: 'repasos', cola: baraja(pendientes.slice(0, tope)), total: pendientes.length };
    else if (!cola.length && sinVer.length) {
      const orden = [...subidas, ...sinVer.filter(c => !c.tras)], usados = {}, tanda = [];
      for (const c of orden) { const t = c.tras ? 'examen' : c.formula ? 'formula' : 'dato'; if (tanda.length < TANDA && (t === 'dato' || (usados[t] || 0) < DE_CADA_EN_TANDA)) { usados[t] = (usados[t] || 0) + 1; tanda.push(c); } }
      for (const c of orden) if (tanda.length < TANDA && !tanda.includes(c)) tanda.push(c);
      otra = { tipo: 'nuevas', cola: tanda, total: sinVer.length, repasos: tanda.reduce((n, c) => n + repasosEnUnaSemana(ahora, porEnsenar.has(c.id)), 0), manana: porDia(1) };
    }
    return { cola, mas: otra, porDia, repasos: repasos.length, nuevas: nuevas.length, vivos, est, porEnsenar, atasco, segundo: segundoRato(eventos, vivos, ahora), proxima: aplazadas || atasco ? manana : [futuras[0], datos[0]].filter(Boolean).sort((a, b) => a - b)[0] };
  }
  g.Repaso = { estados, fallados, segundoRato, sesion, sinPresentar, retiradas, corregidos, dia };
})(globalThis);
