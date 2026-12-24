// Convierte un concepto del banco en una pregunta concreta: enunciado, datos y opciones nuevas cada vez.
(function (g) {
  const F = g.Formula;
  const num = (x, d = 2) => x.toLocaleString('es-ES', { maximumFractionDigits: d });
  const elige = a => a[Math.floor(Math.random() * a.length)];
  const mezcla = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cifras = x => String(+x.toPrecision(10)).replace('.', ',');
  const rellena = (s, m) => s.replace(/\{([^{}]+)\}/g, (t, k) => k in m ? m[k] : t);
  const conUnidad = (x, u) => (Math.abs(x) >= 1000 ? num(x, 0) : Math.abs(x) < 0.01 && x ? cifras(+x.toPrecision(2)) : num(x)) + (u ? ' ' + u : '');

  const COLORES = [['negro', '#1b1b1b'], ['marrón', '#7a4a21'], ['rojo', '#d3261f'], ['naranja', '#ee7d11'], ['amarillo', '#f2cf1d'], ['verde', '#2c8a3d'], ['azul', '#2459b8'], ['violeta', '#7d3fa0'], ['gris', '#8a8a8a'], ['blanco', '#ffffff']];
  const ohmios = v => v >= 1e6 ? num(v / 1e6) + ' MΩ' : v >= 1000 ? num(v / 1000) + ' kΩ' : num(v) + ' Ω';
  const GENERADORES = {
    colores() {
      const [a, b] = elige([[1, 0], [1, 5], [2, 2], [3, 3], [4, 7], [5, 6], [6, 8], [8, 2]]), z = elige([1, 2, 3, 4]);
      const v = (10 * a + b) * 10 ** z;
      return {
        m: { a: COLORES[a][0], b: COLORES[b][0], z: COLORES[z][0], ha: COLORES[a][1], hb: COLORES[b][1], hz: COLORES[z][1], na: a, nb: b, nz: z, v: ohmios(v) },
        correcta: ohmios(v),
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
        correcta: hex,
        falsas: [
          { t: hex[1] + hex[0], tipo: 'orden', porque: 'Has cambiado el orden de los dos grupos.' },
          { t: ((n + 16) % 256).toString(16).toUpperCase().padStart(2, '0'), tipo: 'conversion', porque: 'El grupo de la izquierda está mal pasado.' },
          { t: (n >> 4).toString(16).toUpperCase() + ((n % 16 + 15) % 16).toString(16).toUpperCase(), tipo: 'conversion', porque: 'El grupo de la derecha está mal pasado.' }]
      };
    }
  };

  function crear(c, { anterior, test } = {}) {
    const libres = c.variantes.map((_, i) => i).filter(i => i !== anterior || c.variantes.length === 1);
    const variante = elige(libres), v = c.variantes[variante];
    const q = { c, variante, datos: {}, mostrados: {}, m: {}, conFormula: !!c.formula && !test };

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
    if (c.generador) { const r = GENERADORES[c.generador](); Object.assign(q.m, r.m); correcta = r.correcta; falsas = r.falsas; }
    if (c.tipo === 'calculo') {
      q.ec = F.comoEcuacion(F.leer(F.partir(c.formula)), c.incognita);
      q.verdad = F.resolver(q.ec, c.incognita, q.datos);
      q.unidad = c.vars[c.incognita].unidad;
      correcta = conUnidad(q.verdad, q.unidad);
      falsas = c.errores.map(e => ({ t: conUnidad(valorError(c, e, q), q.unidad), tipo: e.tipo, porque: e.texto }));
      q.m['='] = correcta;
    }
    const usadas = new Set([correcta]);
    falsas = mezcla(falsas).filter(f => !usadas.has(f.t) && usadas.add(f.t));
    q.opciones = mezcla([{ t: correcta, ok: true }, ...falsas.slice(0, 2)]);
    q.correcta = correcta;
    q.enunciado = rellena(v.enunciado, q.m);
    return q;
  }
  function valorError(c, e, q) {
    return F.valor(F.leer(F.partir(e.formula)), e.crudo ? q.mostrados : q.datos);
  }
  // Comprueba la fórmula con datos al azar, no con los del enunciado.
  function formulaBien(c, ec) {
    const buena = F.comoEcuacion(F.leer(F.partir(c.formula)), c.incognita);
    const azar = () => Object.fromEntries(Object.keys(c.vars).map(k => [k, k === 'cosφ' || k === 'η' ? 0.3 + Math.random() * 0.65 : 2 + Math.random() * 7]));
    return F.equivalente(ec, c.incognita, azar, d => F.resolver(buena, c.incognita, d));
  }
  // Una fórmula cierta que no sirve para esta pregunta merece su propia explicación.
  function casi(c, ec) {
    const azar = () => Object.fromEntries([...Object.keys(c.vars), ...c.extra].map(k => [k, 2 + Math.random() * 7]));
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
      return { tipo: 'datos', porque: 'Tu fórmula está bien. Has puesto algún dato distinto del enunciado.' };
    }
    if (r !== null) for (const e of c.errores || []) if (Math.abs(r / valorError(c, e, q) - 1) < 0.004) return { tipo: e.tipo, porque: e.texto };
    return { tipo: 'formula', porque: 'Esa no es la fórmula que relaciona estos datos.' };
  }
  g.Preguntas = { crear, formulaBien, casi, fallo, rellena, cifras, num, conUnidad, mezcla };
})(globalThis);
