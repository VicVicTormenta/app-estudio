// Guardado en el dispositivo y envío al repositorio privado de resultados.
// Lo usan la página y el service worker.
(function (g) {
  const REPO = 'app-estudio-resultados';
  const DUENO = location.hostname.split('.')[0];
  const API = 'https://api.github.com/repos/' + DUENO + '/' + REPO;
  const id = () => crypto.randomUUID();

  let abierta;
  function abrir() {
    return abierta ||= new Promise((ok, mal) => {
      const p = indexedDB.open('app-estudio', 1);
      p.onupgradeneeded = () => {
        p.result.createObjectStore('eventos', { keyPath: 'id' });
        p.result.createObjectStore('ajustes');
      };
      p.onsuccess = () => ok(p.result);
      p.onerror = () => { abierta = null; mal(p.error); };
    });
  }
  async function op(almacen, modo, fn) {
    const bd = await abrir();
    return new Promise((ok, mal) => {
      const tx = bd.transaction(almacen, modo, { durability: 'strict' });
      const r = fn(tx.objectStore(almacen));
      tx.oncomplete = () => ok(r && r.result);
      tx.onerror = tx.onabort = () => mal(tx.error);
    });
  }
  const ajuste = k => op('ajustes', 'readonly', s => s.get(k));
  const ponerAjuste = (k, v) => op('ajustes', 'readwrite', s => s.put(v, k));
  const eventos = () => op('eventos', 'readonly', s => s.getAll());

  async function dispositivo() {
    let d = await ajuste('dispositivo');
    if (!d) {
      d = (/Android/.test(navigator.userAgent) ? 'android-' : 'pc-') + id().slice(0, 6);
      await ponerAjuste('dispositivo', d);
    }
    return d;
  }
  async function guardar(tipo, datos) {
    const e = { id: id(), tipo, hora: new Date().toISOString(), enviado: 0, ...datos };
    await op('eventos', 'readwrite', s => s.put(e));
    return e;
  }

  const base64 = t => { let s = ''; new TextEncoder().encode(t).forEach(b => { s += String.fromCharCode(b); }); return btoa(s); };
  const cabeceras = clave => ({ Authorization: 'Bearer ' + clave, Accept: 'application/vnd.github+json' });

  function explicar(estado) {
    if (estado === 401) return 'La clave no vale o ha caducado';
    if (estado === 403 || estado === 404) return 'La clave no tiene permiso sobre ' + REPO;
    return 'GitHub ha respondido con el error ' + estado;
  }
  async function comprobarClave(clave) {
    const r = await fetch(API, { headers: cabeceras(clave), cache: 'no-store' });
    if (!r.ok) throw new Error(explicar(r.status));
  }

  async function enviarYa(origen) {
    const clave = await ajuste('clave');
    if (!clave) return { estado: 'sin-clave' };
    const quien = await dispositivo();
    let enviados = 0;
    for (;;) {
      const pend = (await eventos()).filter(e => !e.enviado).sort((a, b) => a.hora < b.hora ? -1 : 1);
      if (!pend.length) break;
      // El lote se fija antes de enviar: si se corta a medias, se reintenta el mismo fichero.
      const lote = pend.find(e => e.lote)?.lote || pend[0].hora.replace(/[:.]/g, '-') + '_' + id().slice(0, 8);
      let grupo = pend.filter(e => e.lote === lote);
      if (!grupo.length) {
        grupo = pend.slice(0, 200).map(e => ({ ...e, lote }));
        await op('eventos', 'readwrite', s => { grupo.forEach(e => s.put(e)); });
      }
      const ruta = API + '/contents/resultados/' + quien + '/' + lote + '.json';
      const cuerpo = { dispositivo: quien, enviadoPor: origen, eventos: grupo.map(({ enviado, lote, ...e }) => e) };
      // Con una explicación sin corregir, el mensaje vuelve a llamar a Gemini: así se reintenta si la vez anterior falló.
      const todos = await eventos(), hechas = new Set(todos.filter(e => e.tipo === 'veredicto').map(e => e.apunte)), esExplica = e => (e.tipo === 'apunte' || e.tipo === 'parte') && e.texto;
      const pide = grupo.some(esExplica) || todos.some(e => esExplica(e) && !hechas.has(e.id) && Date.now() - new Date(e.hora) < 14 * 864e5);
      const poner = () => fetch(ruta, {
        method: 'PUT', headers: cabeceras(clave),
        body: JSON.stringify({ message: 'Resultados de ' + quien + (pide ? ' con explicación' : ''), content: base64(JSON.stringify(cuerpo, null, 1)) })
      });
      let r = await poner();
      // 409: el otro dispositivo estaba guardando justo a la vez.
      for (let i = 1; r.status === 409 && i <= 4; i++) { await new Promise(k => setTimeout(k, i * 700)); r = await poner(); }
      // 422: el fichero ya existe porque un intento anterior sí llegó.
      const yaEstaba = r.status === 422 && (await fetch(ruta, { headers: cabeceras(clave), cache: 'no-store' })).ok;
      if (!r.ok && !yaEstaba) throw new Error(explicar(r.status));
      const ahora = Date.now();
      await op('eventos', 'readwrite', s => { grupo.forEach(({ captura, ...e }) => s.put({ ...e, enviado: ahora })); });
      enviados += grupo.length;
    }
    if (enviados && origen) await ponerAjuste('ultimoEnvio', { hora: Date.now(), n: enviados, origen });
    return { estado: 'ok', enviados };
  }
  // Las capturas de los avisos solo ocupan sitio aquí hasta que se envían.
  // Trae el banco de preguntas y lo respondido en los otros dispositivos.
  const A_LA_VEZ = 8;
  async function traerYa(avisar) {
    const clave = await ajuste('clave');
    if (!clave) return false;
    const pedir = async (ruta, tipo) => {
      const r = await fetch(API + ruta, { headers: { ...cabeceras(clave), Accept: tipo }, cache: 'no-store' });
      if (!r.ok) throw new Error(explicar(r.status));
      return r.json();
    };
    const crudo = 'application/vnd.github.raw+json';
    const { tree } = await pedir('/git/trees/main?recursive=1', 'application/vnd.github+json');
    let cambios = false;
    const banco = tree.find(f => f.path === 'banco/preguntas.json');
    if (banco && banco.sha !== await ajuste('bancoSha')) {
      await ponerAjuste('banco', await pedir('/git/blobs/' + banco.sha, crudo));
      await ponerAjuste('bancoSha', banco.sha);
      cambios = true;
    }
    const yo = 'resultados/' + await dispositivo() + '/';
    const vistos = new Set(await ajuste('vistos') || []);
    const faltan = tree.filter(f => /^resultados\/.+\.json$/.test(f.path) && !f.path.startsWith(yo) && !vistos.has(f.path));
    // Cada grupo se apunta al guardarse: si se corta, la próxima vez sigue donde iba.
    for (let i = 0; i < faltan.length; i += A_LA_VEZ) {
      avisar?.(i, faltan.length);
      const grupo = faltan.slice(i, i + A_LA_VEZ), ds = await Promise.all(grupo.map(f => pedir('/git/blobs/' + f.sha, crudo)));
      await op('eventos', 'readwrite', s => { for (const d of ds) d.eventos.forEach(({ captura, ...e }) => s.put({ ...e, dispositivo: d.dispositivo, enviado: 1 })); });
      grupo.forEach(f => vistos.add(f.path));
      await ponerAjuste('vistos', [...vistos]);
      cambios = true;
    }
    return cambios;
  }
  const traer = avisar => navigator.locks.request('envio', () => traerYa(avisar));

  // Un solo envío a la vez entre página y service worker.
  const enviar = origen => navigator.locks.request('envio', () => enviarYa(origen));

  g.Envio = { REPO, DUENO, ajuste, ponerAjuste, eventos, dispositivo, guardar, comprobarClave, enviar, traer };
})(globalThis);
