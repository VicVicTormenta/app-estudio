// Qué toca estudiar. El estado se calcula siempre a partir de las respuestas guardadas.
(function (g) {
  const { fsrs, createEmptyCard, Rating } = g.FSRS;
  const plan = fsrs({ request_retention: 0.9, enable_fuzz: false, enable_short_term: false });
  const DIAS_PARA_SABERLA = 3;
  const dia = f => { const d = new Date(f); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

  // Acertar con dudas cuenta como no sabida. Las repeticiones y la práctica libre no cuentan.
  function estados(eventos) {
    const m = new Map();
    const orden = eventos.filter(e => e.tipo === 'respuesta' && e.modo && !e.libre && !e.repeticion).sort((a, b) => a.hora < b.hora ? -1 : 1);
    for (const e of orden) {
      const s = m.get(e.pregunta) || { carta: createEmptyCard(new Date(e.hora)), aciertos: [], n: 0 };
      const bien = e.acierto && e.seguro;
      s.carta = plan.next(s.carta, new Date(e.hora), bien ? Rating.Good : Rating.Again).card;
      // Aciertos seguidos en días distintos y con enunciados distintos.
      if (!bien) s.aciertos = [];
      else if (!s.aciertos.some(a => a.dia === dia(e.hora))) s.aciertos.push({ dia: dia(e.hora), enunciado: e.enunciado });
      s.sabida = s.aciertos.length >= DIAS_PARA_SABERLA && new Set(s.aciertos.map(a => a.enunciado)).size >= DIAS_PARA_SABERLA;
      s.n++; s.variante = e.variante; s.bien = bien;
      m.set(e.pregunta, s);
    }
    return m;
  }
  function retiradas(eventos, conceptos) {
    const rev = new Map(conceptos.map(c => [c.id, c.rev]));
    return new Set(eventos.filter(e => e.tipo === 'mala' && e.rev >= rev.get(e.pregunta)).map(e => e.pregunta));
  }
  // Primero los repasos de más valor (peso en el examen por riesgo de olvido), mezclados; luego lo nuevo, por bloques.
  function sesion(banco, eventos, ahora, tope) {
    const est = estados(eventos), fuera = retiradas(eventos, banco.conceptos), hoy = dia(ahora);
    const vivos = banco.conceptos.filter(c => !fuera.has(c.id));
    const valor = c => c.peso * (1 - plan.get_retrievability(est.get(c.id).carta, ahora, false));
    const repasos = vivos.filter(c => est.has(c.id) && dia(est.get(c.id).carta.due) <= hoy).sort((a, b) => valor(b) - valor(a));
    const nuevas = vivos.filter(c => !est.has(c.id));
    const elegidos = repasos.slice(0, tope);
    for (let i = elegidos.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [elegidos[i], elegidos[j]] = [elegidos[j], elegidos[i]]; }
    const cola = elegidos.concat(nuevas.slice(0, Math.max(0, Math.min(tope - elegidos.length, banco.nuevasPorSesion))));
    const futuras = vivos.filter(c => est.has(c.id)).map(c => est.get(c.id).carta.due).filter(d => dia(d) > hoy).sort((a, b) => a - b);
    return { cola, repasos: repasos.length, nuevas: nuevas.length, vivos, est, proxima: futuras[0] };
  }
  g.Repaso = { estados, sesion, retiradas, dia };
})(globalThis);
