// Temario: categorías, unidades y temas, con lo que lleva de cada uno. Solo pinta; estudiar lo lleva app.js.
(function (g) {
  const crea = (t, clase, ...h) => { const e = document.createElement(t); if (clase) e.className = clase; e.append(...h.filter(x => x !== null && x !== undefined && x !== false)); return e; };
  const boton = (clase, f, ...h) => { const b = crea('button', clase, ...h); b.type = 'button'; b.addEventListener('click', f); return b; };
  const ESTADO = { sabida: ['k1', 'te lo sabes'], vista: ['k2', 'en estudio'], nueva: ['k0', 'sin empezar'] };
  const cuenta = (temas, como) => { const n = { total: temas.length, sabida: 0, vista: 0, nueva: 0 }; temas.forEach(c => n[como(c)]++); n.empezados = n.sabida + n.vista; return n; };
  function barra(n) {
    const b = crea('div', 'barra');
    for (const k of ['sabida', 'vista']) if (n[k]) { const i = crea('i', ESTADO[k][0]); i.style.width = 100 * n[k] / n.total + '%'; i.style.minWidth = '3px'; b.append(i); }
    return b;
  }
  const leyenda = n => crea('div', 'leyenda', ...Object.entries(ESTADO).map(([k, [c, t]]) => crea('span', '', crea('i', c), `${n[k]} ${t}`)));
  // Todas las categorías.
  function indice({ banco, como, abrir, examen }) {
    const deId = new Map(banco.conceptos.map(c => [c.id, c])), temasDe = c => c.unidades.flatMap(u => u.temas).map(id => deId.get(id)).filter(Boolean);
    const cats = banco.categorias, todos = cuenta(cats.flatMap(temasDe), como), plan = cats.reduce((a, c) => a + c.total, 0);
    return [
      crea('p', 'cifra', `${todos.empezados} de ${todos.total} temas empezados`), barra(todos), leyenda(todos),
      crea('div', 'categorias', ...cats.map((c, i) => {
        const n = cuenta(temasDe(c), como), b = boton('categoria', () => abrir(i), crea('span', '', crea('b', '', c.nombre), crea('small', '', n.total ? `${n.empezados} de ${n.total}` : 'sin preguntas aún')), barra(n));
        b.disabled = !n.total; return b;
      })),
      crea('p', 'nota', `Un tema te lo sabes con tres aciertos seguros en días distintos. De momento hay preguntas para ${todos.total} temas; el temario entero tendrá unos ${plan}.`),
      examen.total && crea('p', 'nota', `Preguntas de nivel examen: ${examen.abiertas} de ${examen.total} abiertas. Cada una se abre con dos aciertos seguros de su tema.`)].filter(Boolean);
  }
  // Una categoría, por unidades.
  function categoria(cat, { banco, como, tema, porPasos, practicar }) {
    const deId = new Map(banco.conceptos.map(c => [c.id, c])), unidades = cat.unidades.map(u => [u.nombre, u.temas.map(id => deId.get(id)).filter(Boolean)]).filter(u => u[1].length), n = cuenta(unidades.flatMap(u => u[1]), como);
    return [
      crea('p', 'cifra', `${n.empezados} de ${n.total} temas empezados`), barra(n), leyenda(n),
      crea('div', 'unidades', ...unidades.map(([nombre, cs]) => {
        const m = cuenta(cs, como);
        return crea('section', '', crea('div', 'linea', crea('h2', '', nombre), crea('span', '', `${m.empezados} de ${m.total}`)), crea('div', 'temas', ...cs.map(c => {
          const [k, t] = ESTADO[como(c)], b = boton('', () => tema(c), crea('i', k), crea('span', '', c.nombre), porPasos(c) && crea('small', '', 'por pasos')); b.setAttribute('aria-label', `${c.nombre}, ${t}${porPasos(c) ? ', por pasos' : ''}`); return b;
        })));
      })),
      n.empezados ? boton('suave', practicar, 'Practicar sin que cuente') : null].filter(Boolean);
  }
  g.Temario = { indice, categoria, ESTADO };
})(globalThis);
