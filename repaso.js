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
    const valor = c => c.peso * (1 - plan.get_retrievability(est.get(c.id).carta, ahora, false));
    const porEnsenar = sinPresentar(vivos, eventos);
    let cupo = (banco.formulasNuevasPorDia ?? 3) - eventos.filter(e => e.tipo === 'leccion' && e.motivo === 'nueva' && e.formula && dia(e.hora) === hoy).length;
    const conFormula = new Set(vivos.filter(c => c.formula).map(c => c.id));
    // Los porqués de un concepto por pasos no gastan el cupo de temas nuevos.
    const porques = new Set(vivos.filter(c => c.recorrido).map(c => c.id));
    let cupoNuevas = (banco.nuevasPorDia ?? 15) - [...est].filter(([id, s]) => dia(s.primera) === hoy && !porques.has(id)).length;
    let aplazadas = 0;
    const cabe = c => { if (!porEnsenar.has(c.id) || !conFormula.has(c.id)) return true; if (cupo > 0) { cupo--; return true; } aplazadas++; return false; };
    const repasos = vivos.filter(c => est.has(c.id) && dia(est.get(c.id).carta.due) <= hoy).sort((a, b) => valor(b) - valor(a)), pendientes = [...repasos];
    repasos.splice(0, Infinity, ...pendientes.filter(cabe));
    // Con más repasos pendientes que el máximo del día, no entra nada nuevo.
    const maximo = banco.repasosPorDia ?? Infinity, repasados = [...est.values()].filter(s => dia(s.ultima) === hoy && dia(s.primera) !== hoy).length;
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
    const futuras = vivos.filter(c => est.has(c.id)).map(c => est.get(c.id).carta.due).filter(d => dia(d) > hoy).sort((a, b) => a - b);
    // Terminado lo del día, se puede seguir: lo que dejó fuera el tope y, sin repasos pendientes, una tanda de temas nuevos.
    let mas = null;
    if (!cola.length && pendientes.length) mas = { tipo: 'repasos', cola: baraja(pendientes.slice(0, tope)), total: pendientes.length };
    else if (!cola.length && sinVer.length) {
      const orden = [...subidas, ...sinVer.filter(c => !c.tras)], usados = {}, tanda = [];
      for (const c of orden) { const t = c.tras ? 'examen' : c.formula ? 'formula' : 'dato'; if (tanda.length < TANDA && (t === 'dato' || (usados[t] || 0) < DE_CADA_EN_TANDA)) { usados[t] = (usados[t] || 0) + 1; tanda.push(c); } }
      for (const c of orden) if (tanda.length < TANDA && !tanda.includes(c)) tanda.push(c);
      mas = { tipo: 'nuevas', cola: tanda, total: sinVer.length, repasos: tanda.reduce((n, c) => n + repasosEnUnaSemana(ahora, porEnsenar.has(c.id)), 0), manana: futuras.filter(d => dia(d) === dia(manana)).length };
    }
    const porDia = n => { const d = new Date(ahora); d.setDate(d.getDate() + n); return futuras.filter(f => dia(f) === dia(d)).length; };
    return { cola, mas, porDia, repasos: repasos.length, nuevas: nuevas.length, vivos, est, porEnsenar, atasco, proxima: aplazadas || atasco ? manana : futuras[0] };
  }
  g.Repaso = { estados, sesion, sinPresentar, retiradas, corregidos, dia };
})(globalThis);
