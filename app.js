{
  const $ = i => document.getElementById(i);
  const F = Formula, E = Envio;
  const num = (x, d = 2) => x.toLocaleString('es-ES', { maximumFractionDigits: d });
  const elige = a => a[Math.floor(Math.random() * a.length)];

  // ---- Pregunta de muestra: intensidad de un motor trifásico ----
  const UNIDAD = { P: 'W', U: 'V', I: 'A', 'cosφ': '', 'η': '', R: 'Ω' };
  const INC = 'I';
  const VERDAD = d => d.P / (Math.sqrt(3) * d.U * d['cosφ']);
  const al = (a, b) => a + Math.random() * (b - a);
  const AZAR = () => ({ P: al(2, 9), U: al(2, 9), 'cosφ': al(0.3, 0.95), 'η': al(0.3, 0.95), R: al(2, 9) });

  let datos, fichas, cursor, arbol, ecuacion, fallo;

  function nueva() {
    const kw = elige([2.2, 3, 4, 5.5, 7.5, 11, 15, 18.5, 22]);
    datos = { P: kw * 1000, U: elige([400, 400, 230, 690]), 'cosφ': elige([0.78, 0.8, 0.82, 0.85, 0.88, 0.9]) };
    $('enunciado').textContent = `Un motor trifásico absorbe de la red ${num(kw)} kW a ${datos.U} V, con un factor de potencia de ${num(datos['cosφ'])}. ¿Qué intensidad de línea consume?`;
    fichas = []; cursor = 0;
    $('motivo').value = '';
    paso('formula'); pintar();
  }
  function paso(p) {
    for (const x of ['formula', 'datos', 'resultado']) $('paso-' + x).hidden = x !== p;
    window.scrollTo(0, 0);
  }

  // ---- Lienzo y teclado ----
  const TECLAS = [
    'P', 'U', 'I', 'cosφ', 'η', 'R',
    '7', '8', '9', '(', ')', '⌫',
    '4', '5', '6', '×', '÷', '√',
    '1', '2', '3', '+', '−', 'x²',
    '0', ',', '=', '◀', '▶', 'Listo'];
  const NOMBRE = { '⌫': 'Borrar', '◀': 'Mover a la izquierda', '▶': 'Mover a la derecha', '√': 'Raíz cuadrada', 'x²': 'Al cuadrado' };
  for (const t of TECLAS) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = t;
    if (NOMBRE[t]) b.setAttribute('aria-label', NOMBRE[t]);
    if (t in UNIDAD) b.className = 'v';
    if (t === 'cosφ') b.classList.add('largo');
    if (t === 'Listo') b.className = 'listo';
    b.addEventListener('click', () => pulsar(t));
    $('teclado').append(b);
  }
  function pulsar(t) {
    if (t === 'Listo') return aDatos();
    if (t === '⌫') { if (cursor) fichas.splice(--cursor, 1); }
    else if (t === '◀') cursor = Math.max(0, cursor - 1);
    else if (t === '▶') cursor = Math.min(fichas.length, cursor + 1);
    else fichas.splice(cursor++, 0, t === 'x²' ? '²' : t);
    pintar();
  }
  addEventListener('keydown', e => {
    if ($('paso-formula').hidden || $('pregunta').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.tagName === 'BUTTON' && e.key === 'Enter') return;
    const t = { Backspace: '⌫', ArrowLeft: '◀', ArrowRight: '▶', Enter: 'Listo', '*': '×', '/': '÷', '-': '−', '.': ',', '^': 'x²', p: 'P', u: 'U', i: 'I', c: 'cosφ', r: 'R' }[e.key] || e.key;
    if (TECLAS.includes(t)) { e.preventDefault(); pulsar(t); }
  });
  function pintar() {
    const l = $('lienzo');
    l.replaceChildren();
    fichas.forEach((t, i) => {
      if (i === cursor) l.append(document.createElement('i'));
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = t; b.tabIndex = -1;
      b.addEventListener('click', () => { cursor = i + 1; pintar(); });
      l.append(b);
    });
    if (cursor === fichas.length) l.append(document.createElement('i'));
    $('aviso').textContent = '';
    $('lectura').replaceChildren();
    try { arbol = F.leer(fichas); $('lectura').append(F.dibujar(arbol)); } catch { arbol = null; }
  }

  // ---- Datos ----
  function aDatos() {
    try { ecuacion = F.comoEcuacion(F.leer(fichas), INC); }
    catch (e) { $('aviso').textContent = e.message; return; }
    $('tu-formula').replaceChildren(F.dibujar(ecuacion));
    const f = $('datos');
    f.replaceChildren();
    for (const v of F.variables(ecuacion)) if (v !== INC) {
      const l = document.createElement('label'), i = document.createElement('input'), u = document.createElement('span');
      i.name = v; i.inputMode = 'decimal'; i.autocomplete = 'off'; u.textContent = UNIDAD[v];
      l.append(v, i, u); f.append(l);
    }
    $('aviso-datos').textContent = '';
    paso('datos');
    f.querySelector('input')?.focus();
  }
  function aNumero(s) {
    s = s.trim().replace(/\s/g, '');
    if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
  }
  $('volver').addEventListener('click', () => paso('formula'));

  // ---- Resultado ----
  $('datos').addEventListener('submit', async ev => {
    ev.preventDefault();
    const puestos = {};
    for (const i of $('datos').querySelectorAll('input')) {
      puestos[i.name] = aNumero(i.value);
      if (Number.isNaN(puestos[i.name])) { $('aviso-datos').textContent = 'Falta el valor de ' + i.name; i.focus(); return; }
    }
    const r = F.resolver(ecuacion, INC, puestos), v = VERDAD(datos);
    const formulaBien = F.equivalente(ecuacion, INC, AZAR, VERDAD);
    const bien = formulaBien && r !== null && Math.abs(r / v - 1) < 0.01;
    fallo = bien ? null : tipoDeFallo(formulaBien, r, v, puestos);
    $('resultado').textContent = r === null ? 'No sale ningún valor' : `I = ${Math.abs(r) < 0.01 && r ? r.toExponential(1).replace('.', ',') : num(r)} A`;
    $('veredicto').textContent = bien ? 'Correcto.' : 'No es correcto. Mira el resultado: ¿es una intensidad creíble para este motor?';
    $('veredicto').className = bien ? 'bien' : 'mal';
    $('porque').hidden = bien;
    $('explicacion').hidden = true;
    $('otra').hidden = !bien;
    paso('resultado');
    await registrar('respuesta', {
      pregunta: 'muestra-intensidad-trifasica', datos, formula: fichas.join(' '), puestos,
      resultado: r, correcto: v, acierto: bien, formulaBien, fallo: fallo?.tipo ?? null
    });
  });
  function tipoDeFallo(formulaBien, r, v, puestos) {
    const cerca = x => r !== null && Math.abs(r / v / x - 1) < 0.01;
    if (formulaBien) {
      if (Math.abs(puestos.P * 1000 / datos.P - 1) < 0.001) return { tipo: 'unidades', texto: 'Tu fórmula está bien. La potencia había que ponerla en vatios, no en kilovatios.' };
      return { tipo: 'datos', texto: 'Tu fórmula está bien. Has puesto algún dato distinto del enunciado.' };
    }
    if (cerca(Math.sqrt(3))) return { tipo: 'raiz-de-3', texto: 'Te falta √3. Sin él, calculas como si el motor fuera monofásico.' };
    if (cerca(3)) return { tipo: 'raiz-de-3', texto: 'Tienes √3 en el lado contrario: multiplica donde debía dividir.' };
    if (cerca(datos['cosφ'])) return { tipo: 'factor-de-potencia', texto: 'Te falta cos φ. Has tratado la potencia activa como si fuera la aparente.' };
    if (cerca((datos.U * datos['cosφ']) ** 2)) return { tipo: 'parentesis', texto: 'Las letras son las correctas, pero falta el paréntesis: así solo √3 divide, y U y cos φ quedan multiplicando.' };
    return { tipo: 'formula', texto: 'La fórmula no es la de la potencia en trifásica.' };
  }
  $('ver').addEventListener('click', async () => {
    const motivo = $('motivo').value.trim();
    const x = $('explicacion');
    x.replaceChildren();
    const p = (t, padre = x) => { const e = document.createElement('p'); e.textContent = t; padre.append(e); };
    const formula = s => x.append(F.dibujar(F.leer(s.split(' '))));
    p(fallo.texto);
    formula('P = √ 3 × U × I × cosφ');
    const l = document.createElement('div');
    l.className = 'piezas';
    for (const [a, b] of [
      ['√3', 'las tres fases, con tensión y corriente de línea'],
      ['U · I', `la tensión (${datos.U} V) por la corriente que buscas`],
      ['cos φ', `solo el ${num(datos['cosφ'] * 100, 0)} % se convierte en potencia activa`]]) {
      const d = document.createElement('div'), n = document.createElement('b'), s = document.createElement('span');
      n.textContent = a; s.textContent = b; d.append(n, s); l.append(d);
    }
    x.append(l);
    p('Los tres multiplican a I, así que pasan dividiendo:');
    formula('I = P ÷ ( √ 3 × U × cosφ )');
    formula(`I = ${[...String(datos.P)].join(' ')} ÷ ( √ 3 × ${[...String(datos.U)].join(' ')} × ${[...num(datos['cosφ'])].join(' ')} )`);
    p(`Resultado: ${num(VERDAD(datos))} A.`);
    x.hidden = false; $('porque').hidden = true; $('otra').hidden = false;
    await registrar('motivo', { pregunta: 'muestra-intensidad-trifasica', fallo: fallo.tipo, motivo });
  });
  $('otra').addEventListener('click', nueva);

  // ---- Guardado, envío y estado ----
  const instalada = () => matchMedia('(display-mode: standalone)').matches;
  let ultimoError = '';

  async function registrar(tipo, d) {
    await E.guardar(tipo, { conexion: navigator.onLine, instalada: instalada(), ...d });
    enviar('app abierta');
  }
  async function enviar(origen) {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.sync?.register('enviar');
    } catch { /* sin envío en segundo plano: queda el envío con la app abierta */ }
    if (navigator.onLine) {
      try { await E.enviar(origen); ultimoError = ''; }
      catch (e) { ultimoError = e instanceof TypeError ? 'No se ha podido conectar. Se reintentará solo.' : e.message; }
    }
    estado();
  }
  async function estado() {
    const ev = await E.eventos();
    const pend = ev.filter(e => !e.enviado).length;
    const ult = await E.ajuste('ultimoEnvio'), clave = await E.ajuste('clave');
    const lista = !!navigator.serviceWorker?.controller && (await caches.keys()).some(k => k.startsWith('app-estudio-'));
    const sin = ev.some(e => e.tipo === 'apertura' && !e.conexion);
    $('punto').textContent = pend || '';
    const filas = [
      [instalada(), 'Instalada como app', instalada() ? 'Abierta desde su icono.' : 'Ahora está abierta en el navegador.'],
      [lista, 'Descargada para usar sin conexión', lista ? '' : 'Descargando. Espera unos segundos con conexión.'],
      [sin, 'Abierta sin conexión', sin ? 'Ya ha arrancado en modo avión.' : 'Ciérrala, pon el modo avión y ábrela.'],
      [!!clave, 'Clave de envío', clave ? 'Guardada en este dispositivo.' : 'Falta ponerla, abajo.'],
      [!pend && !!ult, pend ? `${pend} registros esperando a enviarse` : 'Todo enviado',
        ultimoError || (ult ? `Último envío: ${new Date(ult.hora).toLocaleString('es-ES')}, ${ult.origen}.` : 'Todavía no se ha enviado nada.')]
    ];
    $('estado').replaceChildren(...filas.map(([ok, t, s]) => {
      const li = document.createElement('li'), m = document.createElement('span'), d = document.createElement('div'), p = document.createElement('small');
      m.textContent = ok ? '✓' : '○'; m.className = ok ? 'bien' : ''; p.textContent = s;
      d.append(t, p); li.append(m, d); return li;
    }));
    $('form-clave').hidden = !!clave && !/clave/.test(ultimoError);
  }
  $('form-clave').addEventListener('submit', async e => {
    e.preventDefault();
    const c = $('clave').value.trim();
    try {
      if (!c) throw new Error('Pega la clave');
      $('aviso-clave').textContent = 'Comprobando…';
      await E.comprobarClave(c);
      await E.ponerAjuste('clave', c);
      $('clave').value = ''; $('aviso-clave').textContent = ''; ultimoError = '';
      enviar('app abierta');
    } catch (x) { $('aviso-clave').textContent = x instanceof TypeError ? 'Hace falta conexión para comprobar la clave' : x.message; }
  });
  $('enviar-ya').addEventListener('click', () => enviar('botón'));

  function ver(p) {
    for (const x of ['pregunta', 'prueba']) {
      $(x).hidden = x !== p;
      $('ir-' + x).toggleAttribute('aria-current', x === p);
    }
    if (p === 'prueba') estado();
  }
  $('ir-pregunta').addEventListener('click', () => ver('pregunta'));
  $('ir-prueba').addEventListener('click', () => ver('prueba'));

  addEventListener('online', () => enviar('app abierta'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) enviar('app abierta'); });
  navigator.serviceWorker?.addEventListener('message', estado);
  navigator.serviceWorker?.addEventListener('controllerchange', estado);

  nueva();
  navigator.serviceWorker?.register('sw.js');
  navigator.storage?.persist?.();
  registrar('apertura', {});
}
