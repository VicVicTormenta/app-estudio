// Convierte un concepto del banco en una pregunta concreta: enunciado, datos y opciones nuevas cada vez.
(function (g) {
  const F = g.Formula;
  const num = (x, d = 2) => x.toLocaleString('es-ES', { maximumFractionDigits: d });
  const elige = a => a[Math.floor(Math.random() * a.length)];
  const mezcla = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cifras = x => { x = +x.toPrecision(10); return Math.abs(x) < 1e-6 ? x.toLocaleString('es-ES', { maximumFractionDigits: 20 }) : String(x).replace('.', ','); };
  const rellena = (s, m) => s.replace(/\{([^{}]+)\}/g, (t, k) => k in m ? m[k] : t);
  const conUnidad = (x, u) => (Math.abs(x) >= 1000 ? num(x, 0) : Math.abs(x) < 0.01 && x ? cifras(+x.toPrecision(2)) : num(x)) + (u ? ' ' + u : '');

  const COLORES = [['negro', '#1b1b1b'], ['marrón', '#7a4a21'], ['rojo', '#d3261f'], ['naranja', '#ee7d11'], ['amarillo', '#f2cf1d'], ['verde', '#2c8a3d'], ['azul', '#2459b8'], ['violeta', '#7d3fa0'], ['gris', '#8a8a8a'], ['blanco', '#ffffff']];
  const ohmios = v => v >= 1e6 ? num(v / 1e6) + ' MΩ' : v >= 1000 ? num(v / 1000) + ' kΩ' : num(v) + ' Ω';
  const GENERADORES = {
    colores() {
      const [a, b] = elige([[1, 0], [1, 2], [1, 5], [1, 8], [2, 2], [2, 7], [3, 3], [3, 9], [4, 7], [5, 6], [6, 8], [8, 2]]), z = elige([0, 1, 2, 3, 4, 5]);
      const v = (10 * a + b) * 10 ** z;
      return {
        m: { a: COLORES[a][0], b: COLORES[b][0], z: COLORES[z][0], ha: COLORES[a][1], hb: COLORES[b][1], hz: COLORES[z][1], na: a, nb: b, nz: z, v: ohmios(v) },
        valor: v, bandas: [a, b, z],
        correcta: ohmios(v), ohmios: ohmios(v),
        falsas: [
          { t: ohmios(v / 10), tipo: 'multiplicador', porque: 'Has puesto un cero de menos.' },
          { t: ohmios(v * 10), tipo: 'multiplicador', porque: 'Has puesto un cero de más.' },
          ...(a !== b ? [{ t: ohmios((10 * b + a) * 10 ** z), tipo: 'orden', porque: 'Has cambiado el orden de las dos primeras cifras.' }] : [])]
      };
    },
    hexadecimal() {
      let n; do n = 17 + Math.floor(Math.random() * 238); while (n % 16 < 10 && n >> 4 < 10 || n >> 4 === n % 16);
      const bin = n.toString(2).padStart(8, '0'), hex = n.toString(16).toUpperCase(), D = x => parseInt(x, 2);
      const al = bin.slice(0, 4), ba = bin.slice(4);
      return {
        m: { bin: al + ' ' + ba, hex, n, al, ba, xa: hex[0], xb: hex[1], da: D(al), db: D(ba) },
        correcta: hex, hex, bin: al + ' ' + ba,
        falsas: [
          { t: hex[1] + hex[0], tipo: 'orden', porque: 'Has cambiado el orden de los dos grupos.' },
          { t: ((n + 16) % 256).toString(16).toUpperCase().padStart(2, '0'), tipo: 'conversion', porque: 'El grupo de la izquierda está mal pasado.' },
          { t: (n >> 4).toString(16).toUpperCase() + ((n % 16 + 15) % 16).toString(16).toUpperCase(), tipo: 'conversion', porque: 'El grupo de la derecha está mal pasado.' }]
      };
    }
  };

  // De varias tiradas se queda con la que hace más tiempo que no sale: `vistos` son los enunciados anteriores, del más antiguo al último.
  function crear(c, t = {}) {
    const vistos = t.vistos || []; let mejor, cuando = Infinity;
    for (let i = 0; i < 12 && cuando >= 0; i++) { const q = tirada(c, t), k = vistos.lastIndexOf(q.enunciado); if (k < cuando) { mejor = q; cuando = k; } }
    return mejor;
  }
  // Con `fija` sale esa pregunta y no otra del tema; con `reves`, la contraria: otra ya escrita (su número) o una nueva.
  function tirada(c, { anterior, evitar, test, fija, reves }) {
    const todas = c.variantes.map((_, i) => i), otras = todas.filter(i => i !== anterior), nuevas = otras.filter(i => !(evitar || []).includes(i));
    const inversa = reves && c.variantes[fija].reves, variante = Number.isInteger(inversa) ? inversa : fija ?? elige(nuevas.length ? nuevas : otras.length ? otras : todas);
    const base = inversa && typeof inversa === 'object' ? inversa : c.variantes[variante], v = base.otros ? elige([base, ...base.otros]) : base;
    const q = { c, v, variante, datos: {}, mostrados: {}, m: {}, conFormula: !!c.formula && !test, ...(reves ? { reves: fija } : {}) };

    if (c.vars) {
      const caso = c.casos ? elige(c.casos) : {};
      for (const [k, d] of Object.entries(c.vars)) {
        if (!d.valores && !(k in caso)) continue;
        q.mostrados[k] = k in caso ? caso[k] : elige(d.valores);
        q.datos[k] = +(q.mostrados[k] * (d.factor || 1)).toPrecision(12);
        q.m[k] = num(q.mostrados[k], 4); q.m[k + '!'] = num(q.datos[k], 4); q.m[k + '%'] = num(q.datos[k] * 100, 0);
      }
    }
    let falsas = v.falsas || c.falsas || [], correcta = v.correcta || c.correcta;
    if (c.generador) { const r = GENERADORES[c.generador](); Object.assign(q.m, r.m); q.gen = r; correcta = v.modo ? r[v.modo] || r.correcta : r.correcta; falsas = v.modo ? [] : r.falsas; }
    // Sin opciones hasta que la sabe; las que no tienen opciones se escriben siempre.
    q.modo = v.modo || (v.escribe && v.escribe.modo) || (v.escribe && 'texto');
    if (q.modo && !(test && falsas.length > 1)) q.escribe = { modo: q.modo, ...v.escribe };
    q.figura = v.figura || (v.modo ? null : c.figura);
    if (c.tipo === 'calculo') {
      q.ec = F.comoEcuacion(F.leer(F.partir(c.formula)), c.incognita);
      q.verdad = F.resolver(q.ec, c.incognita, q.datos);
      q.unidad = c.vars[c.incognita].unidad;
      correcta = conUnidad(q.verdad, q.unidad);
      falsas = c.errores.map(e => ({ t: conUnidad(valorError(c, e, q), q.unidad), tipo: e.tipo, porque: e.texto }));
      q.m['='] = correcta;
    }
    if (Array.isArray(correcta)) { q.bandas = correcta; correcta = correcta.map(i => COLORES[i][0]).join(', '); }
    const usadas = new Set([correcta]);
    falsas = mezcla(falsas).filter(f => !usadas.has(f.t) && usadas.add(f.t));
    q.opciones = mezcla([{ t: correcta, ok: true }, ...falsas.slice(0, 2)]);
    q.correcta = correcta;
    q.enunciado = rellena(v.enunciado, q.m);
    if (v.cuenta) q.cuenta = { ...v.cuenta, falsas };
    return q;
  }
  function valorError(c, e, q) {
    return F.valor(F.leer(F.partir(e.formula)), e.crudo ? q.mostrados : q.datos);
  }
  // Comprueba la fórmula, o los pasos juntos, con datos al azar y no con los del enunciado.
  function formulaBien(c, ecs) {
    const buena = F.comoEcuacion(F.leer(F.partir(c.formula)), c.incognita);
    const azar = () => Object.fromEntries(Object.keys(c.vars).map(k => [k, k === 'cosφ' || k === 'η' ? 0.3 + Math.random() * 0.65 : 2 + Math.random() * 7]));
    const verdad = d => F.resolver(buena, c.incognita, d);
    if (ecs.length === 1) return F.equivalente(ecs[0], c.incognita, azar, verdad);
    for (let k = 0; k < 4; k++) {
      const d = azar(); delete d[c.incognita];
      const v = verdad(d), r = F.resolverSistema(ecs, c.incognita, d);
      if (r === null || !(Math.abs(r / v - 1) < 0.005)) return false;
      const t = F.propagar(ecs, { ...d, [c.incognita]: v });
      if (!t || t.sobra.some(ec => { const [a, b] = F.lados(ec, t.d); return !(Math.abs(a - b) <= 0.01 * Math.max(Math.abs(a), Math.abs(b))); })) return false;
    }
    return true;
  }

  // ---- Respuestas escritas ----
  function numero(s) {
    s = s.trim().replace(/\s/g, '').replace(/[−–]/g, '-');
    // También vale una fracción: 1/58.
    if (/^[^/]+\/[^/]+$/.test(s)) { const [a, b] = s.split('/').map(numero); return b ? a / b : NaN; }
    if (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
    s = s.replace(',', '.').replace(/^(-?)\.(?=\d)/, '$10.').replace(/(\d)\.$/, '$1');
    return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
  }
  const llano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9+]/g, ' ').replace(/\b(el|la|los|las|un|una|de|del)\b/g, ' ').replace(/\s+/g, '');
  // Perdona una letra cambiada, sobrante o que falte en palabras largas.
  function parecida(a, b) {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
  }
  function enOhmios(s) {
    s = s.trim().toLowerCase().replace(/\s|ω|Ω|ohmios|ohms|ohm/g, '');
    const m = s.match(/^(\d+)([km])(\d+)$/);
    if (m) return +(m[1] + '.' + m[3]) * (m[2] === 'k' ? 1e3 : 1e6);
    const f = /k$/.test(s) ? 1e3 : /m$/.test(s) ? 1e6 : 1;
    return f === 1 ? numero(s) : parseFloat(s.slice(0, -1).replace(',', '.')) * f;
  }
  function corrige(q, r) {
    const e = q.escribe;
    if (e.modo === 'bandas') return r.join() === q.bandas.join();
    if (e.modo === 'ohmios') return Math.abs(enOhmios(r) / q.gen.valor - 1) < 0.001;
    if (e.modo === 'hex' || e.modo === 'bin') return r.toUpperCase().replace(/^0X|[\s.]|H$/g, '').replace(/^0+/, '') === q.correcta.replace(/\s/g, '').replace(/^0+/, '');
    if (e.modo === 'numero') { const f = r.match(/^\s*-?[\d.,]+\s*\/\s*[\d.,]+/)?.[0]; if (f && Math.abs(numero(f) / e.valor - 1) < 0.01) return true; const x = numero(r.replace(/[^\d.,\-−–]/g, '')); return x >= (e.min ?? e.valor) - 1e-9 && x <= (e.max ?? e.valor) + 1e-9; }
    const vale = t => !!llano(t) && [q.correcta, ...(e.vale || [])].some(v => parecida(llano(t), llano(v)));
    // «Térmica (bilámina)»: lo del paréntesis es una aclaración, y no puede ser una de las falsas.
    const p = r.match(/^([^()]+)\(([^()]+)\)\s*$/), mala = t => (q.v?.falsas || []).some(f => llano(f.t) === llano(t));
    return vale(r) || !!p && vale(p[1]) && !mala(p[2]);
  }
  function falloEscrito(q, r) {
    const v = q.v || q.c.variantes[q.variante], e = q.escribe;
    const lista = v.modo && q.gen ? q.gen.falsas : v.falsas || [];
    const igual = t => e.modo === 'numero' ? numero(r.replace(/[^\d.,\-−–]/g, '')) === numero(t.replace(/[^\d.,\-−–]/g, '')) : e.modo === 'ohmios' ? enOhmios(r) === enOhmios(t) : e.modo !== 'bandas' && llano(r) === llano(t);
    const f = lista.find(x => igual(x.t));
    if (f) return { tipo: f.tipo, porque: f.porque };
    if (e.modo === 'bandas') return r[2] !== q.bandas[2] && r[0] === q.bandas[0] && r[1] === q.bandas[1] ? { tipo: 'multiplicador', porque: 'Las dos primeras bandas están bien. Falla la de los ceros.' } : { tipo: 'dato', porque: 'Los colores no corresponden a ese valor.' };
    return { tipo: 'dato', porque: '' };
  }

  // Una letra que no es la de la app vale si él mismo le ha puesto el valor de un dato: Um = √2 × UL, con UL = 230, es la misma fórmula.
  function otrasLetras(q, ecs, puestos) {
    const cambio = {};
    for (const [v, x] of Object.entries(puestos || {})) if (!(v in q.c.vars)) {
      const k = Object.keys(q.datos).filter(k => k !== q.c.incognita && !(k in puestos) && Math.abs(x / q.datos[k] - 1) < 0.001);
      if (k.length !== 1 || Object.values(cambio).includes(k[0])) return false;
      cambio[v] = k[0];
    }
    return !!Object.keys(cambio).length && formulaBien(q.c, ecs.map(e => F.comoEcuacion(F.leer(e.s.split(' ').map(t => cambio[t] || t)), q.c.incognita)));
  }
  // Letras que se confunden en el teclado: se cambian solo si la puesta no pinta nada en esta pregunta y la parecida sí.
  const PARECIDAS = { s: ['S'], S: ['s'], p: ['ρ', 'P'], 'ρ': ['p'], P: ['p'], n: ['η'], 'η': ['n'] };
  const QUE_ES = { s: 'el deslizamiento', S: 'la sección o la potencia aparente', p: 'los pares de polos', P: 'la potencia', 'ρ': 'la resistividad', n: 'la velocidad', 'η': 'el rendimiento' };
  function arreglaLetras(c, fichas) {
    const suyas = new Set([...Object.keys(c.vars), ...(c.pasos || []).flatMap(p => F.partir(p[1]))]), cambios = {};
    // Nombres igual de buenos para la misma cosa en esta pregunta (XC por X en un condensador): valen sin decir nada.
    const igual = c.iguales || {}, otros = new Set(fichas.filter(t => t in igual));
    if (otros.size === 1 && !fichas.includes(igual[[...otros][0]])) fichas = fichas.map(t => igual[t] || t);
    const nuevas = fichas.map(t => {
      if (suyas.has(t) || !PARECIDAS[t]) return t;
      const b = PARECIDAS[t].find(x => x in c.vars && !fichas.includes(x));
      if (b) cambios[t] = b;
      return b || t;
    });
    const avisos = Object.entries(cambios).map(([a, b]) => `Has puesto ${a}, que es ${QUE_ES[a]}. Aquí va ${b}: ${c.simbolos?.find(x => x[0] === b)?.[1] || QUE_ES[b]}. Te la he cambiado y no cuenta como fallo.`);
    return { fichas: nuevas, avisos };
  }

  // Una fórmula cierta que no sirve para esta pregunta merece su propia explicación.
  function casi(c, ec) {
    const azar = () => Object.fromEntries([...Object.keys(c.vars), ...(c.extra || [])].map(k => [k, 2 + Math.random() * 7]));
    return (c.casi || []).find(x => {
      const otra = F.comoEcuacion(F.leer(F.partir(x.formula)), c.incognita);
      return F.equivalente(ec, c.incognita, azar, d => F.resolver(otra, c.incognita, d));
    });
  }
  function fallo(q, bien, r, puestos) {
    const c = q.c;
    if (bien) {
      for (const k in puestos) if (q.datos[k] !== q.mostrados[k] && Math.abs(puestos[k] / q.mostrados[k] - 1) < 0.001)
        return { tipo: 'unidades', porque: 'Tu fórmula está bien. ' + c.vars[k].aviso };
      const k = Object.keys(puestos).find(k => k in q.datos && Math.abs(puestos[k] / q.datos[k] - 1) > 0.001);
      if (k) return { tipo: 'datos', porque: `Tu fórmula está bien, pero has puesto ${k} = ${cifras(puestos[k])} y el enunciado da ${cifras(q.datos[k])}.` };
      return { tipo: 'datos', porque: 'Tu fórmula está bien. Has puesto algún dato distinto del enunciado.' };
    }
    if (r !== null) for (const e of c.errores || []) if (Math.abs(r / valorError(c, e, q) - 1) < 0.004) return { tipo: e.tipo, porque: e.texto };
    return { tipo: 'formula', porque: 'Esa no es la fórmula que relaciona estos datos.' };
  }
  // Una cuenta suelta se corrige por el resultado: vale cualquier camino.
  const cuentaBien = (k, r) => r !== null && k.escalas.some(e => Math.abs(r / (k.valor * e) - 1) < 0.01);
  function falloCuenta(k, r) {
    if (r === null) return { tipo: 'formula', porque: 'Con lo que has escrito no sale ningún valor.' };
    const f = k.falsas.find(f => { const n = numero((f.t.match(/^[−-]?[\d.,]+/) || [''])[0].replace(/[.,]$/, '')); return Math.abs(r / n - 1) < 0.01; });
    if (f) return { tipo: f.tipo, porque: f.porque };
    const p = Math.log10(Math.abs(r / k.valor));
    if (Math.abs(p - Math.round(p)) < 0.004) return { tipo: 'unidades', porque: 'La cuenta está bien planteada, pero algún dato no está en su unidad. Mira los mili, los kilo y los mega.' };
    return { tipo: 'formula', porque: `Tu cuenta da ${conUnidad(r)}. Compárala con la de abajo.` };
  }
  g.Preguntas = { otrasLetras, cuentaBien, falloCuenta, crear, formulaBien, corrige, falloEscrito, numero, COLORES, casi, fallo, rellena, cifras, num, conUnidad, mezcla, arreglaLetras };
})(globalThis);
