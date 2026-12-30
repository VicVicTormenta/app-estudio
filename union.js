// Unir fórmulas tocando: elige una pieza y qué hace con ella. La app mueve lo que él diga, también si está mal,
// y no da pistas ni avisa: se ve en el resultado y se explica al corregir.
(function (g) {
  const F = g.Formula;
  const crea = (t, clase, ...h) => { const e = document.createElement(t); if (clase) e.className = clase; e.append(...h); return e; };
  const boton = (clase, f, ...h) => { const b = crea('button', clase, ...h); b.type = 'button'; b.addEventListener('click', f); return b; };
  const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nombre = v => v.length === 2 && v[0] !== 'Δ' ? [v[0], crea('sub', '', v[1])] : [v];

  // Dibuja la fórmula. Cada letra y cada número es un botón; `hoja` lo crea.
  function pintar(n, hoja) {
    const p = (x, min = 0) => { x = F.sinPar(x); const h = d(x); return F.RANGO[x.t] < min ? fila(op('('), h, op(')')) : h; };
    const fila = (...h) => crea('span', 'u-fila', ...h), op = t => crea('span', 'u-op', t);
    const d = x => {
      switch (x.t) {
        case 'num': case 'var': return hoja(x);
        case 'neg': return fila(op('−'), p(x.a, 2));
        case '√': return fila(op('√'), crea('span', 'u-raiz', p(x.a)));
        case '²': return fila(p(x.a, 5), crea('sup', 'u-op', '2'));
        case '÷': return crea('span', 'u-frac', crea('span', '', p(x.a)), crea('span', '', p(x.b)));
        case '×': return fila(p(x.a, 2), op('×'), p(x.b, 2));
        case '=': return fila(p(x.a), op('='), p(x.b));
        default: return fila(p(x.a, 1), op(x.t), p(x.b, x.t === '−' ? 2 : 1));
      }
    };
    return d(n);
  }

  // `alTerminar` recibe la fórmula que contiene la incógnita, ya sola en un lado.
  function monta(caja, { ecs, inc, alTerminar }) {
    let ahora = ecs.map(F.marcar), antes = [], tocada = null;
    const tablero = crea('div', 'u-tablero'), acciones = crea('div', 'u-acciones'), aviso = crea('p', 'u-aviso');
    aviso.setAttribute('role', 'status');
    const deshacer = boton('suave', () => { if (antes.length) { ahora = antes.pop(); tocada = null; pinta(); } }, 'Deshacer');
    const listo = boton('fuerte', () => {
      const e = ahora.find(e => sola(e.a, inc) && !F.variables(e.b).has(inc) || sola(e.b, inc) && !F.variables(e.a).has(inc));
      if (e) alTerminar(sola(e.a, inc) ? e : { t: '=', a: e.b, b: e.a }); else aviso.textContent = `Para calcular, ${inc} tiene que quedar sola en un lado.`;
    }, 'Poner los números');
    caja.replaceChildren(tablero, acciones, aviso, crea('div', 'fila', deshacer, listo));
    const sola = (n, v) => { n = F.sinPar(n); return n.t === 'var' && n.v === v; };
    const vale = (e, v) => sola(e.a, v) ? e.b : sola(e.b, v) ? e.a : null;
    const cambia = n => { antes.push(ahora); ahora = n; tocada = null; pinta(); };
    const dentro = (n, k) => n.k === k || !!n.a && dentro(n.a, k) || !!n.b && dentro(n.b, k);

    function pintaAcciones() {
      if (!tocada) return acciones.replaceChildren(crea('p', 'nota', 'Toca una pieza y elige qué haces con ella.'));
      const { i, x } = tocada, e = ahora[i], { pieza } = F.pieza(dentro(e.a, x.k) ? e.a : e.b, x.k), pon = n => cambia(ahora.map((y, k) => k === i ? n : y));
      const que = () => { const s = pintar(pieza, y => crea('span', '', ...(y.t === 'var' ? nombre(y.v) : [y.s]))); s.classList.add('u-mini'); return s; };
      const pasar = crea('div', 'u-ops', ...['×', '÷', '+', '−'].map(o => { const b = boton('suave', () => pon(F.pasar(e, x.k, o)), o + ' ', que()); b.setAttribute('aria-label', `Pasar ${F.texto(pieza)} al otro lado: ${{ '×': 'multiplicando', '÷': 'dividiendo', '+': 'sumando', '−': 'restando' }[o]}`); return b; }));
      const mas = [boton('suave', () => pon(F.losDos(e, '√')), '√ los dos lados'), boton('suave', () => pon(F.losDos(e, '²')), 'x² los dos lados')];
      // Si otra fórmula ya dice cuánto vale esta letra, se puede poner en su lugar.
      const cambios = x.t === 'var' ? ahora.flatMap((y, k) => { const v = k !== i && vale(y, x.v); return v ? [boton('suave u-cambio', () => cambia(ahora.map((z, m) => m === i ? F.sustituir(z, x.v, v) : z).filter((_, m) => m !== k)), 'Cambiar ', ...nombre(x.v), ' por ', (() => { const s = pintar(v, z => crea('span', '', ...(z.t === 'var' ? nombre(z.v) : [z.s]))); s.classList.add('u-mini'); return s; })())] : []; }) : [];
      acciones.replaceChildren(crea('p', 'nota', 'Pasar al otro lado:'), pasar, crea('div', 'u-ops', ...mas), ...cambios);
    }
    function pinta() {
      const viejas = new Map([...tablero.querySelectorAll('[data-k]')].map(e => [e.dataset.k, e.getBoundingClientRect()]));
      tablero.replaceChildren(...ahora.map((e, i) => {
        const marcada = tocada?.i === i ? F.pieza(dentro(e.a, tocada.x.k) ? e.a : e.b, tocada.x.k).pieza : null;
        return crea('div', 'u-ec', pintar(e, x => {
          const b = boton('u-letra' + (marcada && dentro(marcada, x.k) ? ' u-tocada' : ''), () => { tocada = tocada?.x.k === x.k ? null : { i, x }; aviso.textContent = ''; pinta(); }, ...(x.t === 'var' ? nombre(x.v) : [x.s]));
          b.dataset.k = x.k; b.dataset.v = x.v || x.s; b.setAttribute('aria-pressed', tocada?.x.k === x.k); b.setAttribute('aria-label', `${x.v || x.s}, fórmula ${i + 1}`);
          return b;
        }));
      }));
      aviso.textContent = ''; deshacer.disabled = !antes.length; pintaAcciones();
      if (quieto()) return;
      for (const e of tablero.querySelectorAll('[data-k]')) {
        const v = viejas.get(e.dataset.k), n = e.getBoundingClientRect(), x = v && v.left - n.left, y = v && v.top - n.top;
        if (v && (Math.abs(x) > 1 || Math.abs(y) > 1)) e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.3,1.25,.5,1)' });
        else if (!v && viejas.size) e.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 120, fill: 'backwards' });
      }
    }
    pinta();
  }
  g.Union = { monta };
})(globalThis);
