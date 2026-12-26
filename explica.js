// Las explicaciones escritas por él: cuáles están completas y cuándo toca volver a hacerlas.
(function (g) {
  const SI_FALTA = 2, SI_ESTA = 7;
  const dia = d => { d = new Date(d); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const mas = (d, n) => { const x = dia(d); x.setDate(x.getDate() + n); return x; };
  const deEl = (r, ev, tipo) => ev.filter(e => e.tipo === tipo && e.recorrido === r.id).sort((a, b) => a.hora < b.hora ? -1 : 1);
  // Manda el veredicto de Gemini, salvo que él no esté de acuerdo. Sin veredicto, vale su propia comparación.
  // La corrección hecha con el modelo recién leído se guarda, pero no cuenta.
  function estado(r, ev) {
    const intentos = deEl(r, ev, 'apunte'), ult = intentos.at(-1);
    if (!ult) return null;
    const veredicto = deEl(r, ev, 'veredicto').filter(e => e.apunte === ult.id).at(-1), discrepa = ev.some(e => e.tipo === 'discrepo' && e.apunte === ult.id);
    const manda = veredicto && !discrepa, faltan = manda ? veredicto.faltan : ult.sinIdeas || r.pasos.filter(p => ult.faltan.includes(p.pregunta)).map(p => p.nombre);
    const completa = manda ? veredicto.sabido : !!ult.texto && !faltan.length;
    // Recién estudiada no demuestra nada: se da por sabida cuando sale completa de memoria otro día.
    const sabida = completa && !!ult.memoria;
    return { intentos, ult, correccion: deEl(r, ev, 'correccion').filter(e => e.apunte === ult.id).at(-1), veredicto, discrepa, faltan, completa, sabida, toca: sabida ? null : mas(ult.hora, completa ? SI_ESTA : SI_FALTA) };
  }
  function deHoy(banco, ev, ahora) {
    const hoy = +dia(ahora), hechas = ev.filter(e => e.tipo === 'apunte' && e.memoria && +dia(e.hora) === hoy).length;
    return (banco.recorridos || []).filter(r => r.encargo).map(r => ({ r, s: estado(r, ev) })).filter(x => x.s?.toca && x.s.toca <= ahora)
      .sort((a, b) => a.s.toca - b.s.toca).slice(0, Math.max(0, (banco.explicacionesPorDia ?? 2) - hechas)).map(x => x.r);
  }
  g.Explica = { estado, deHoy };
})(globalThis);
