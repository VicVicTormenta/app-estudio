// Las explicaciones escritas por él: qué partes no se sabe y cuándo toca repetirlas.
// Lo que falta vuelve solo, por partes. Sabidas todas, una entera a la semana y otra al mes.
(function (g) {
  const PARTE = 2, MAL = 1, SEMANA = 7, MES = 30, HUECOS = 3;
  const dia = d => { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const mas = (d, n) => { const x = dia(d); x.setDate(x.getDate() + n); return x; };
  const ideasDe = p => p.ideas || [p.modelo];
  const suyos = (r, ev) => ev.filter(e => (e.tipo === 'apunte' || e.tipo === 'parte') && e.recorrido === r.id).sort((a, b) => a.hora < b.hora ? -1 : 1);
  const ORDEN = { mal: 0, medias: 1, falta: 2, bien: 3 };
  // Cada idea de un texto: bien, a medias, mal o falta. Manda Gemini, menos en las que él ha dicho «Sí lo puse».
  // Sin Gemini vale, de momento, lo que marcó él; y si no marcó nada, el texto queda pendiente.
  function corregido(r, e, ev) {
    const v = ev.find(x => x.tipo === 'veredicto' && x.apunte === e.id), si = new Set(ev.filter(x => x.tipo === 'discrepo' && x.apunte === e.id).map(x => x.idea));
    const marca = ev.filter(x => x.tipo === 'marca' && x.apunte === e.id).at(-1)?.sinIdeas || e.sinIdeas;
    const pasos = r.pasos.filter(p => e.tipo === 'apunte' || p.pregunta === e.pregunta);
    const como = (p, t) => {
      if (!e.texto) return 'falta';
      if (v) return si.has(t) ? 'bien' : v.estados?.[t] || (v.faltan.includes(t) ? 'falta' : 'bien');
      return (marca ? marca.includes(t) : (e.faltan || []).includes(p.pregunta)) ? 'falta' : 'bien';
    };
    return { e, v, pendiente: !!e.texto && !v, sinMarcar: !!e.texto && !v && !marca && !e.faltan, pasos: pasos.map(p => { const ideas = ideasDe(p).map(t => ({ t, estado: como(p, t) })); return { p, ideas, faltan: ideas.filter(x => x.estado !== 'bien').map(x => x.t) }; }) };
  }
  function estado(r, ev) {
    const l = suyos(r, ev).map(e => corregido(r, e, ev));
    if (!l.length) return null;
    const partes = new Map(), s = { textos: l, ult: l.at(-1), partes, sabida: false, fase: null, toca: null, pendiente: l.some(c => c.sinMarcar) };
    const vistos = ev.filter(e => e.tipo === 'respuesta' && e.hueco && e.recorrido === r.id);
    for (const [i, c] of l.entries()) {
      if (c.sinMarcar) continue;
      // Repetirla justo después de releer los pasos solo cuenta para lo que siga fallando.
      const releida = i > 0 && c.e.tipo === 'apunte' && !c.e.memoria;
      for (const x of c.pasos) {
        if (x.faltan.length) {
          const visto = vistos.filter(e => e.pregunta === x.p.pregunta && e.hora > c.e.hora).at(-1), n = x.ideas.some(y => y.estado === 'mal') ? MAL : PARTE;
          partes.set(x.p.pregunta, { ...x, c, visto: !!visto, toca: mas(visto?.hora || c.e.hora, n) });
        } else if (!releida) partes.delete(x.p.pregunta);
      }
      if (partes.size) { s.fase = 'partes'; s.sabida = false; s.toca = null; }
      else if (!releida) {
        const entera = c.e.tipo === 'apunte' && c.e.memoria, antes = s.fase;
        if (entera && antes === 'mes') { s.fase = 'fin'; s.toca = null; }
        else if (entera && antes === 'semana') { s.fase = 'mes'; s.sabida = true; s.toca = mas(c.e.hora, MES); }
        else if (antes !== 'fin') { s.fase = 'semana'; s.toca = mas(c.e.hora, SEMANA); }
      }
    }
    // Fallar en los repasos la pregunta de una parte ya explicada la vuelve a abrir.
    if (s.fase) for (const p of r.pasos) {
      if (partes.has(p.pregunta)) continue;
      const c = l.filter(c => !c.sinMarcar && c.pasos.some(x => x.p === p)).at(-1), mal = ev.filter(e => e.tipo === 'respuesta' && e.pregunta === p.pregunta && !e.libre && !e.repeticion && !e.ayuda).sort((a, b) => a.hora < b.hora ? -1 : 1).at(-1);
      if (c && mal && !mal.acierto && mal.hora > c.e.hora) { partes.set(p.pregunta, { p, c, ideas: [], faltan: [], repaso: true, visto: true, toca: mas(mal.hora, PARTE) }); s.fase = 'partes'; s.sabida = false; }
    }
    if (partes.size) s.toca = new Date(Math.min(...[...partes.values()].map(x => x.toca)));
    return s;
  }
  // Un concepto partido en varias explicaciones no se queda con los dos huecos si hay otro esperando.
  // Lo de hoy: como mucho dos explicaciones, cada una con las partes que le tocan o entera. La empezada hoy se puede acabar.
  function deHoy(banco, ev, ahora) {
    const hoy = +dia(ahora), empezadas = new Set(ev.filter(e => (e.tipo === 'parte' || e.tipo === 'apunte' && e.memoria) && +dia(e.hora) === hoy).map(e => e.recorrido));
    const l = (banco.recorridos || []).filter(r => r.encargo).map(r => ({ r, s: estado(r, ev) })).filter(x => x.s?.toca && x.s.toca <= ahora).sort((a, b) => a.s.toca - b.s.toca);
    // Una parte escrita hoy y sin corregir no se vuelve a pedir.
    const escrita = (r, p) => ev.some(e => e.tipo === 'parte' && e.recorrido === r.id && e.pregunta === p.pregunta && +dia(e.hora) === hoy);
    const concepto = id => (banco.mapas || []).find(m => m.partes.includes(id))?.id || id, usados = new Set([...empezadas].map(concepto)), otros = l.filter(x => !empezadas.has(x.r.id));
    const primero = otros.filter(x => !usados.has(concepto(x.r.id)) && usados.add(concepto(x.r.id))), orden = [...primero, ...otros.filter(x => !primero.includes(x))];
    return [...l.filter(x => empezadas.has(x.r.id)), ...orden.slice(0, Math.max(0, (banco.explicacionesPorDia ?? 2) - empezadas.size))]
      .map(({ r, s }) => ({ r, s, partes: s.fase === 'partes' ? r.pasos.filter(p => s.partes.get(p.pregunta)?.toca <= ahora && !escrita(r, p)) : null })).filter(x => x.partes ? x.partes.length : !ev.some(e => e.tipo === 'apunte' && e.memoria && e.recorrido === x.r.id && +dia(e.hora) === hoy));
  }
  // Huecos sin mirar: primero lo que está mal. Tres al día como mucho, y nunca antes de escribir de memoria una parte que toca hoy.
  function huecos(banco, ev, ahora) {
    const hoy = +dia(ahora), vistos = new Set(ev.filter(e => e.tipo === 'respuesta' && e.hueco && +dia(e.hora) === hoy).map(e => e.pregunta)).size;
    const peor = x => Math.min(...x.ideas.map(y => ORDEN[y.estado]));
    return (banco.recorridos || []).filter(r => r.encargo).flatMap(r => [...(estado(r, ev)?.partes.values() || [])].filter(x => x.faltan.length && !x.visto && (x.toca > ahora || +dia(x.c.e.hora) === hoy)).map(x => ({ r, ...x })))
      .sort((a, b) => peor(a) - peor(b)).slice(0, Math.max(0, HUECOS - vistos));
  }
  // Explicaciones enviadas que Gemini aún no ha corregido.
  const sinCorregir = ev => { const con = new Set(ev.filter(e => e.tipo === 'veredicto').map(e => e.apunte)); return ev.filter(e => (e.tipo === 'apunte' || e.tipo === 'parte') && e.texto && !con.has(e.id)); };
  // El tema por pasos de hoy. Los estudios piden repartir y repasar antes de añadir; los números son criterio propio:
  // entra uno si cabe en la meta del día con los repasos y lo pendiente de explicar, y han pasado dos días desde el último.
  // A la semana sin ninguno, entra aunque el día vaya cargado, menos con atasco de repasos. El empezado hoy sigue hasta acabarlo.
  const CADA = 2, TOPE_DIAS = 7;
  function pasosDeHoy(banco, ev, ahora, { atasco, cabe }) {
    const hoy = +dia(ahora), inicio = new Map(), hechos = new Set();
    for (const e of ev) if (e.tipo === 'respuesta') { hechos.add(e.pregunta); if (!inicio.has(e.pregunta) || e.hora < inicio.get(e.pregunta)) inicio.set(e.pregunta, e.hora); }
    const l = (banco.mapas || []).flatMap(m => m.partes.map(id => banco.recorridos.find(r => r.id === id))).filter(r => r?.encargo).map(r => {
      const horas = r.pasos.map(p => inicio.get(p.pregunta)).filter(Boolean).sort();
      return { r, desde: horas[0] && dia(horas[0]), hecho: ev.some(e => e.tipo === 'apunte' && e.recorrido === r.id) };
    });
    const deHoy = l.filter(x => x.desde && +x.desde === hoy || !x.hecho && x.r.pasos.some(p => +dia(inicio.get(p.pregunta) || 0) === hoy)), minutos = deHoy.reduce((n, x) => n + x.r.minutos, 0);
    const seguir = deHoy.find(x => !x.hecho);
    if (deHoy.length) return { r: seguir?.r || null, minutos, empezado: true };
    const toca = l.find(x => x.desde && !x.hecho) || l.find(x => !x.desde && !x.hecho), ultimo = Math.max(0, ...l.map(x => +x.desde || 0)), dias = Math.round((hoy - ultimo) / 864e5);
    if (!toca || atasco) return null;
    const urge = dias >= TOPE_DIAS;
    if (!urge && (!cabe || !toca.desde && dias < CADA)) return null;
    return { r: toca.r, minutos: toca.r.minutos, empezado: !!toca.desde };
  }
  g.Explica = { pasosDeHoy, estado, deHoy, huecos, corregido, sinCorregir, ideasDe };
})(globalThis);
