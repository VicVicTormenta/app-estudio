// Pruebas tipo examen. Todo sale de los eventos guardados, así que se puede dejar a medias y seguir otro día.
// No tocan el repaso: sus eventos no son del tipo «respuesta».
(function (g) {
  // Mismo orden siempre para una misma semilla, aunque se cierre la app.
  function baraja(lista, semilla) {
    let s = semilla >>> 0;
    const azar = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const r = [...lista];
    for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
    return r;
  }
  // elegida: posición de la opción en el banco, 'nose' o null si está en blanco.
  function estado(examen, eventos) {
    const mios = eventos.filter(e => e.examen === examen.id).sort((a, b) => a.hora < b.hora ? -1 : 1);
    const inicio = mios.find(e => e.tipo === 'examen-inicio');
    if (!inicio) return { empezado: false };
    const resp = new Map();
    let segundos = 0;
    for (const e of mios) if (e.tipo === 'examen-respuesta') { resp.set(e.pregunta, { elegida: e.elegida, duda: e.duda }); segundos += e.segundos || 0; }
    const orden = baraja(examen.preguntas, inicio.semilla).map((p, i) => ({ p, opciones: baraja(p.opciones.map((_, k) => k), inicio.semilla + i + 1), ...(resp.get(p.id) || { elegida: null, duda: false }) }));
    const contestadas = orden.filter(x => x.elegida !== null).length, primera = orden.findIndex(x => x.elegida === null);
    return { empezado: true, orden, segundos, contestadas, primera: primera < 0 ? orden.length : primera, terminado: mios.some(e => e.tipo === 'examen-fin') };
  }
  const nota = x => x.elegida === null || x.elegida === 'nose' ? 'nose' : !x.p.opciones[x.elegida].ok ? 'mal' : x.duda ? 'duda' : 'bien';
  function resultado(orden) {
    const cuenta = l => ({ total: l.length, ...Object.fromEntries(['bien', 'duda', 'mal', 'nose'].map(n => [n, l.filter(x => nota(x) === n).length])) });
    const bloques = [...new Set(orden.map(x => x.p.bloque))].map(b => ({ nombre: b, ...cuenta(orden.filter(x => x.p.bloque === b)) })).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
    return { ...cuenta(orden), bloques, malSeguro: orden.filter(x => nota(x) === 'mal' && !x.duda).length };
  }
  g.Examen = { baraja, estado, nota, resultado };
})(globalThis);
