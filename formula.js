// Lectura, dibujo y comprobación de fórmulas escritas con fichas.
// Una fórmula es una lista de fichas: variables ("P", "cosφ"), cifras, "," y operadores.
(function (g) {
  const OPS = new Set(['+', '−', '×', '÷', '√', '²', '(', ')', '=']);
  const esCifra = t => /^[0-9,]$/.test(t);

  function agrupar(fichas) {
    const r = [];
    fichas.forEach(t => {
      const u = r[r.length - 1];
      if (esCifra(t)) { if (u && u.num !== undefined) u.num += t; else r.push({ num: t }); }
      else r.push(OPS.has(t) ? { op: t } : { v: t });
    });
    return r;
  }

  // «P = √ 3 × U» -> fichas, con los números separados en cifras.
  const partir = s => s.trim().split(/\s+/).flatMap(t => /^[\d,]+$/.test(t) ? [...t] : [t]);

  function leer(fichas) {
    const ts = agrupar(fichas);
    let i = 0;
    const es = o => ts[i] && ts[i].op === o;
    const fallo = m => { throw new Error(m); };

    function suma() {
      let a = producto();
      while (es('+') || es('−')) { const o = ts[i++].op; a = { t: o, a, b: producto() }; }
      return a;
    }
    function producto() {
      let a = factor();
      for (;;) {
        if (es('×') || es('÷')) { const o = ts[i++].op; a = { t: o, a, b: factor() }; }
        else if (ts[i] && (!ts[i].op || es('(') || es('√'))) a = { t: '×', a, b: factor() };
        else return a;
      }
    }
    function factor() {
      if (es('−')) { i++; return { t: 'neg', a: factor() }; }
      if (es('√')) { i++; return { t: '√', a: factor() }; }
      let a = atomo();
      while (es('²')) { i++; a = { t: '²', a }; }
      return a;
    }
    function atomo() {
      const x = ts[i];
      if (!x) fallo('Falta algo al final');
      if (x.num !== undefined) {
        i++;
        if (!/^\d+(,\d+)?$/.test(x.num)) fallo('Hay un número mal escrito');
        return { t: 'num', n: parseFloat(x.num.replace(',', '.')), s: x.num };
      }
      if (x.v === 'π') { i++; return { t: 'num', n: Math.PI, s: 'π' }; }
      if (x.v) { i++; return { t: 'var', v: x.v }; }
      if (es('(')) {
        i++;
        const a = suma();
        if (!es(')')) fallo('Falta cerrar un paréntesis');
        i++;
        return { t: 'par', a };
      }
      return fallo('Falta algo antes de «' + x.op + '»');
    }

    if (!ts.length) fallo('Escribe la fórmula');
    let a = suma();
    if (es('=')) { i++; a = { t: '=', a, b: suma() }; }
    if (i < ts.length) fallo(es(')') ? 'Sobra un paréntesis' : es('=') ? 'Hay más de un «=»' : 'Falta algo cerca de «' + ts[i].op + '»');
    return a;
  }

  function valor(n, d) {
    switch (n.t) {
      case 'num': return n.n;
      case 'var': return d[n.v];
      case 'par': return valor(n.a, d);
      case 'neg': return -valor(n.a, d);
      case '√': return Math.sqrt(valor(n.a, d));
      case '²': return valor(n.a, d) ** 2;
      case '+': return valor(n.a, d) + valor(n.b, d);
      case '−': return valor(n.a, d) - valor(n.b, d);
      case '×': return valor(n.a, d) * valor(n.b, d);
      case '÷': return valor(n.a, d) / valor(n.b, d);
    }
  }

  function variables(n, s = new Set()) {
    if (n.t === 'var') s.add(n.v);
    if (n.a) variables(n.a, s);
    if (n.b) variables(n.b, s);
    return s;
  }

  // Sin «=», se entiende «incógnita = lo escrito», salvo que la incógnita ya aparezca.
  function comoEcuacion(n, inc) {
    if (!inc) { if (n.t === '=') return n; throw new Error('Falta el «=»'); }
    if (n.t === '=') {
      if (!variables(n).has(inc)) throw new Error('No aparece ' + inc + ', que es lo que te piden. Añade otro paso');
      return n;
    }
    if (variables(n).has(inc)) throw new Error('Falta el «=»');
    return { t: '=', a: { t: 'var', v: inc }, b: n };
  }

  function lados(ec, d) { return [valor(ec.a, d), valor(ec.b, d)]; }

  function resolver(ec, inc, datos) {
    for (const [x, y] of [[ec.a, ec.b], [ec.b, ec.a]])
      if (x.t === 'var' && x.v === inc && !variables(y).has(inc)) {
        const r = valor(y, datos);
        return Number.isFinite(r) ? r : null;
      }
    const f = x => { const [a, b] = lados(ec, { ...datos, [inc]: x }); return a - b; };
    const vale = x => { const [a, b] = lados(ec, { ...datos, [inc]: x }); return Math.abs(a - b) <= 1e-6 * (Math.abs(a) + Math.abs(b)); };
    let x0 = 1e-9, f0 = f(x0);
    for (let e = -9 + 0.05; e <= 12; e += 0.05) {
      const x1 = 10 ** e, f1 = f(x1);
      if (Number.isFinite(f0) && Number.isFinite(f1) && Math.sign(f0) !== Math.sign(f1)) {
        let a = x0, b = x1, fa = f0;
        for (let k = 0; k < 80; k++) {
          const m = (a + b) / 2, fm = f(m);
          if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m;
        }
        if (vale((a + b) / 2)) return (a + b) / 2;
      }
      x0 = x1; f0 = f1;
    }
    return null;
  }

  // Varias relaciones a la vez: se resuelve primero la que solo tiene una letra sin valor.
  // Si ninguna queda así, se prueba un valor de la incógnita hasta que todas cuadren.
  function propagar(ecs, d) {
    const pend = ecs.slice(), sobra = [];
    for (let avanza = true; avanza;) {
      avanza = false;
      for (let i = 0; i < pend.length; i++) {
        const faltan = [...variables(pend[i])].filter(v => !(v in d));
        if (faltan.length > 1) continue;
        const [ec] = pend.splice(i--, 1);
        if (faltan.length) { const x = resolver(ec, faltan[0], d); if (x === null) return null; d[faltan[0]] = x; }
        else sobra.push(ec);
        avanza = true;
      }
    }
    return { d, sobra, pend };
  }
  function resolverSistema(ecs, inc, datos) {
    const directo = propagar(ecs, { ...datos });
    if (!directo) return null;
    if (inc in directo.d) return directo.d[inc];
    const dif = x => {
      const r = propagar(ecs, { ...directo.d, [inc]: x });
      if (!r || !r.sobra.length || r.pend.length) return NaN;
      const [a, b] = lados(r.sobra[r.sobra.length - 1], r.d);
      return (a - b) / (Math.abs(a) + Math.abs(b));
    };
    let x0, f0 = NaN;
    for (let e = -6; e <= 9; e += 0.1) {
      const x1 = 10 ** e, f1 = dif(x1);
      if (f1 === 0) return x1;
      if (Math.sign(f0) * Math.sign(f1) === -1) {
        let a = x0, b = x1;
        for (let k = 0; k < 60; k++) { const m = (a + b) / 2; if (Math.sign(dif(m)) === Math.sign(f0)) a = m; else b = m; }
        if (Math.abs(dif((a + b) / 2)) < 1e-6) return (a + b) / 2;
      }
      x0 = x1; f0 = f1;
    }
    return null;
  }

  // Equivalente si se cumple con datos al azar cuando la incógnita vale lo que debe,
  // y deja de cumplirse cuando no. Admite √3 escrito como 1,73.
  function equivalente(ec, inc, azar, verdad) {
    for (let k = 0; k < 8; k++) {
      const d = azar(), x = verdad(d);
      const [a, b] = lados(ec, { ...d, [inc]: x });
      if (!(Math.abs(a - b) <= 0.005 * Math.max(Math.abs(a), Math.abs(b)))) return false;
      const [p, q] = lados(ec, { ...d, [inc]: x * 1.4 });
      if (Math.abs(p - q) <= 0.02 * Math.max(Math.abs(p), Math.abs(q))) return false;
    }
    return true;
  }

  function dibujar(n) {
    const N = 'http://www.w3.org/1998/Math/MathML';
    const e = (t, ...h) => { const x = document.createElementNS(N, t); h.forEach(c => x.append(c)); return x; };
    const sin = x => x.t === 'par' ? x.a : x;
    const d = x => {
      switch (x.t) {
        case 'num': return e('mn', x.s);
        case 'var':
          if (x.v === 'cosφ') return e('mrow', e('mi', 'cos'), e('mi', 'φ'));
          if (x.v === 'senφ') return e('mrow', e('mi', 'sen'), e('mi', 'φ'));
          if (x.v[0] === 'Δ') return e('mi', x.v);
          return x.v.length === 2 ? e('msub', e('mi', x.v[0]), e('mi', x.v[1])) : e('mi', x.v);
        case 'par': return e('mrow', e('mo', '('), d(x.a), e('mo', ')'));
        case 'neg': return e('mrow', e('mo', '−'), d(x.a));
        case '√': return e('msqrt', d(sin(x.a)));
        case '²': return e('msup', d(x.a), e('mn', '2'));
        case '÷': return e('mfrac', d(sin(x.a)), d(sin(x.b)));
        case '×': return e('mrow', d(x.a), e('mo', '·'), d(x.b));
        default: return e('mrow', d(x.a), e('mo', x.t), d(x.b));
      }
    };
    const m = e('math', d(n));
    m.setAttribute('display', 'block');
    return m;
  }

  // ---- Mover letras de sitio: despejar una letra y poner una fórmula dentro de otra ----
  // Cada letra lleva una marca (`k`) que la acompaña al moverse, para poder animarla.
  let marca = 0;
  const copia = (n, f = x => x) => { const c = { ...n }; if (n.a) c.a = copia(n.a, f); if (n.b) c.b = copia(n.b, f); return f(c); };
  const marcar = n => copia(n, x => x.t === 'var' || x.t === 'num' ? { ...x, k: ++marca } : x);
  const sinPar = n => n.t === 'par' ? sinPar(n.a) : n;
  // Escribe el árbol como fichas, con los paréntesis que hagan falta.
  const RANGO = { '=': 0, '+': 1, '−': 1, neg: 1, '×': 2, '÷': 2, '√': 3, '²': 4, num: 5, var: 5 };
  function texto(n) {
    n = sinPar(n);
    const hijo = (x, min) => { x = sinPar(x); return RANGO[x.t] < min ? '( ' + texto(x) + ' )' : texto(x); };
    switch (n.t) {
      case 'num': return n.s === 'π' ? 'π' : [...n.s].join(' ');
      case 'var': return n.v;
      case 'neg': return '− ' + hijo(n.a, 2);
      case '√': return '√ ' + hijo(n.a, 3);
      case '²': return hijo(n.a, 5) + ' ²';
      case '=': return texto(n.a) + ' = ' + texto(n.b);
      case '+': return hijo(n.a, 1) + ' + ' + hijo(n.b, 1);
      case '−': return hijo(n.a, 1) + ' − ' + hijo(n.b, 2);
      case '×': return hijo(n.a, 2) + ' × ' + hijo(n.b, 3);
      default: return hijo(n.a, 2) + ' ÷ ' + hijo(n.b, 3);
    }
  }
  // Lo que se puede pasar entero al otro lado: los sumandos y, si no hay sumas, los factores de arriba y de abajo.
  // Devuelve la pieza que contiene la ficha `k` y cómo queda su lado sin ella (null si era lo único que había).
  const lleva = (n, k) => n.k === k || !!n.a && lleva(n.a, k) || !!n.b && lleva(n.b, k);
  function pieza(lado, k) {
    const n = sinPar(lado);
    if (n.t === '÷' && sinPar(n.a).t !== '+' && lleva(n.a, k)) { const r = pieza(n.a, k); return { pieza: r.pieza, resto: { t: '÷', a: r.resto || { t: 'num', n: 1, s: '1', k: ++marca }, b: n.b } }; }
    if (n.t === '×' || n.t === '÷' || n.t === '+' || n.t === '−') {
      const enA = lleva(n.a, k), x = enA ? n.a : n.b, otro = enA ? n.b : n.a, suma = n.t === '+' || n.t === '−', y = sinPar(x);
      const baja = suma ? y.t === '+' || y.t === '−' : n.t === '÷' ? y.t === '×' : y.t === '×' || y.t === '÷';
      const r = baja ? pieza(x, k) : { pieza: y, resto: null };
      if (r.resto) return { pieza: r.pieza, resto: enA ? { ...n, a: r.resto } : { ...n, b: r.resto } };
      return { pieza: r.pieza, resto: n.t === '−' && enA ? { t: 'neg', a: otro } : n.t === '÷' && enA ? { t: '÷', a: { t: 'num', n: 1, s: '1', k: ++marca }, b: otro } : otro };
    }
    return { pieza: n, resto: null };
  }
  // Pasa esa pieza al otro lado con la operación que él diga. No comprueba si es la que toca.
  function pasar(ec, k, op) {
    const enA = lleva(ec.a, k), { pieza: x, resto } = pieza(enA ? ec.a : ec.b, k), o = sinPar(enA ? ec.b : ec.a), uno = o.t === 'num' && o.s === '1', cero = o.t === 'num' && o.s === '0', multiplica = op === '×' || op === '÷';
    const queda = resto || { t: 'num', n: multiplica ? 1 : 0, s: multiplica ? '1' : '0', k: ++marca };
    const nuevo = uno && op === '×' || cero && op === '+' ? x
      : op === '×' && o.t === '÷' ? { t: '÷', a: sinPar(o.a).s === '1' ? x : { t: '×', a: o.a, b: x }, b: o.b }
      : op === '÷' && o.t === '÷' ? { t: '÷', a: o.a, b: { t: '×', a: o.b, b: x } } : { t: op, a: o, b: x };
    return enA ? { t: '=', a: queda, b: nuevo } : { t: '=', a: nuevo, b: queda };
  }
  const losDos = (ec, op) => { const f = n => { n = sinPar(n); return n.t === (op === '√' ? '²' : '√') ? n.a : { t: op, a: n }; }; return { t: '=', a: f(ec.a), b: f(ec.b) }; };
  // Cambia `v` por lo que vale. Si sale más de una vez, las demás copias estrenan marca.
  function sustituir(ec, v, por) {
    let primera = true;
    return copia(ec, x => { if (x.t !== 'var' || x.v !== v) return x; if (primera) { primera = false; return por; } return marcar(por); });
  }

  g.Formula = { partir, leer, valor, variables, comoEcuacion, resolver, resolverSistema, propagar, lados, equivalente, dibujar, marcar, texto, pieza, pasar, losDos, sustituir, sinPar, RANGO };
})(globalThis);
