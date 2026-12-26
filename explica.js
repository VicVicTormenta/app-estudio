// Las explicaciones escritas por él: qué partes no se sabe y cuándo toca repetirlas.
// Lo que falta vuelve solo, por partes. Sabidas todas, una entera a la semana y otra al mes.
(function (g) {
  const PARTE = 2, SEMANA = 7, MES = 30;
  const dia = d => { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const mas = (d, n) => { const x = dia(d); x.setDate(x.getDate() + n); return x; };
  const ideasDe = p => p.ideas || [p.modelo];
  const suyos = (r, ev) => ev.filter(e => (e.tipo === 'apunte' || e.tipo === 'parte') && e.recorrido === r.id).sort((a, b) => a.hora < b.hora ? -1 : 1);
  // Ideas que faltan en un texto. Manda Gemini, menos en las que él ha dicho «Sí lo puse». Sin Gemini, lo que marcó él.
  function corregido(r, e, ev) {
    const v = ev.find(x => x.tipo === 'veredicto' && x.apunte === e.id), si = new Set(ev.filter(x => x.tipo === 'discrepo' && x.apunte === e.id).map(x => x.idea));
    const pasos = r.pasos.filter(p => e.tipo === 'apunte' || p.pregunta === e.pregunta);
    const falta = (p, t) => !e.texto || (v ? v.faltan.includes(t) && !si.has(t) : e.sinIdeas ? e.sinIdeas.includes(t) : e.faltan.includes(p.pregunta));
    return { e, v, pasos: pasos.map(p => ({ p, faltan: ideasDe(p).filter(t => falta(p, t)) })) };
  }
  function estado(r, ev) {
    const l = suyos(r, ev).map(e => corregido(r, e, ev));
    if (!l.length) return null;
    const partes = new Map(), s = { textos: l, ult: l.at(-1), partes, sabida: false, fase: null, toca: null };
    for (const [i, c] of l.entries()) {
      // Repetirla justo después de releer los pasos solo cuenta para lo que siga fallando.
      const releida = i > 0 && c.e.tipo === 'apunte' && !c.e.memoria;
      for (const x of c.pasos) {
        if (x.faltan.length) partes.set(x.p.pregunta, { ...x, c, toca: mas(c.e.hora, PARTE) });
        else if (!releida) partes.delete(x.p.pregunta);
      }
      if (partes.size) { s.fase = 'partes'; s.sabida = false; s.toca = null; }
      else if (!releida) {
        const entera = c.e.tipo === 'apunte' && c.e.memoria, antes = s.fase;
        if (entera && antes === 'mes') { s.fase = 'fin'; s.toca = null; }
        else if (entera && antes === 'semana') { s.fase = 'mes'; s.sabida = true; s.toca = mas(c.e.hora, MES); }
        else if (antes !== 'fin') { s.fase = 'semana'; s.toca = mas(c.e.hora, SEMANA); }
      }
    }
    if (partes.size) s.toca = new Date(Math.min(...[...partes.values()].map(x => x.toca)));
    return s;
  }
  // Lo de hoy: como mucho dos explicaciones, cada una con las partes que le tocan o entera. La empezada hoy se puede acabar.
  function deHoy(banco, ev, ahora) {
    const hoy = +dia(ahora), empezadas = new Set(ev.filter(e => (e.tipo === 'parte' || e.tipo === 'apunte' && e.memoria) && +dia(e.hora) === hoy).map(e => e.recorrido));
    const l = (banco.recorridos || []).filter(r => r.encargo).map(r => ({ r, s: estado(r, ev) })).filter(x => x.s?.toca && x.s.toca <= ahora).sort((a, b) => a.s.toca - b.s.toca);
    return [...l.filter(x => empezadas.has(x.r.id)), ...l.filter(x => !empezadas.has(x.r.id)).slice(0, Math.max(0, (banco.explicacionesPorDia ?? 2) - empezadas.size))]
      .map(({ r, s }) => ({ r, s, partes: s.fase === 'partes' ? r.pasos.filter(p => s.partes.get(p.pregunta)?.toca <= ahora) : null }));
  }
  g.Explica = { estado, deHoy, ideasDe };
})(globalThis);
