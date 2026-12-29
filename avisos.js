// Avisar de un fallo o una duda desde cualquier pantalla: con una captura, los últimos toques y dónde estaba.
// Todo se guarda en el dispositivo y se envía al repositorio privado con lo demás, también si no hay conexión.
(function (g) {
  const $ = id => document.getElementById(id), crea = (t, texto = '', clase = '') => { const e = document.createElement(t); e.textContent = texto; if (clase) e.className = clase; return e; };

  // ---- Últimos toques: qué ha pulsado y hace cuánto. Nunca lo que escribe ----
  const TOQUES = 40, toques = [];
  const nombre = e => {
    const b = e.closest?.('button,summary,a,input,textarea,label') || e, t = (b.getAttribute?.('aria-label') || (/^(INPUT|TEXTAREA)$/.test(b.tagName) ? 'campo ' + (b.name || b.id) : b.textContent) || '').trim().replace(/\s+/g, ' ');
    return (b === e && !/^(BUTTON|SUMMARY|A|INPUT|TEXTAREA|LABEL)$/.test(b.tagName) ? 'fuera de un botón: ' : '') + (t.slice(0, 70) || b.id || b.tagName.toLowerCase()) + (b.id ? ` #${b.id}` : '');
  };
  addEventListener('click', e => { if (e.target.closest?.('.avisar,#aviso-nuevo')) return; toques.push({ t: Date.now(), que: nombre(e.target) }); if (toques.length > TOQUES) toques.shift(); }, true);

  // ---- Captura: se copia la pantalla tal como está y se dibuja en una imagen. No pide permiso ni usa la red ----
  let estilos = null;
  const aDatos = b => new Promise((k, m) => { const l = new FileReader(); l.onload = () => k(l.result); l.onerror = m; l.readAsDataURL(b); });
  async function hoja() {
    if (estilos) return estilos;
    let css = [...document.styleSheets].flatMap(s => [...s.cssRules].map(r => r.cssText)).join('\n').replace(/:root/g, 'html');
    try { const f = await aDatos(await (await fetch('lexend.woff2')).blob()); css = css.replace(/url\([^)]*lexend\.woff2[^)]*\)/, () => `url(${f})`); } catch { /* sale con la letra del sistema */ }
    return estilos = css;
  }
  // Copia de lo que se ve. La clave y su código no salen nunca.
  function copia() {
    const h = document.documentElement, x = h.cloneNode(true), de = h.querySelectorAll('input,textarea'), a = x.querySelectorAll('input,textarea');
    de.forEach((e, i) => { if (e.type === 'password') return; if (e.tagName === 'TEXTAREA') a[i].textContent = e.value; else a[i].setAttribute('value', e.value); });
    x.querySelectorAll('script,link,meta,title,#qr-dibujo > *,[hidden],#aviso-nuevo,dialog:not([open])').forEach(e => e.remove());
    const d = h.querySelector('dialog[open]:not(#aviso-nuevo)'), y = d && x.querySelector('#' + d.id);
    if (y) { const r = d.getBoundingClientRect(); y.style.cssText = `position:absolute;margin:0;left:${r.left}px;top:${r.top + scrollY}px;width:${r.width}px;height:${r.height}px;max-height:none;overflow:hidden;z-index:9`; x.querySelector('#nav')?.remove(); if (d.scrollTop) y.firstElementChild.style.marginTop = -d.scrollTop + 'px'; const t = document.createElement('div'); t.style.cssText = `position:absolute;left:0;top:${scrollY}px;width:100%;height:${innerHeight}px;background:rgba(0,0,0,.4);z-index:8`; y.before(t); }
    // Lo pegado al borde de abajo o de arriba se coloca donde está ahora.
    const pegados = [...h.querySelectorAll('.pie,#nav')].filter(e => e.offsetParent).map(e => [e, e.getBoundingClientRect()]);
    return { x, pegados: pegados.map(([e, r]) => ({ id: e.id, en: e.parentElement.id, r })), w: innerWidth, alto: innerHeight, y: scrollY, oscuro: matchMedia('(prefers-color-scheme: dark)').matches };
  }
  const ANCHO = 900;
  async function imagen({ x, pegados, w, alto, y, oscuro }) {
    for (const p of pegados) {
      const e = p.id ? x.querySelector('#' + p.id) : p.en && x.querySelector(`#${p.en} > .pie`); if (!e) continue;
      const hueco = document.createElement('div'); hueco.style.cssText = `height:${p.r.height}px;flex:none`; e.before(hueco);
      e.style.cssText += `;position:absolute;left:${p.r.left}px;top:${p.r.top + y}px;width:${p.r.width}px;max-width:none;margin:0`;
    }
    const s = document.createElement('style'); s.textContent = await hoja() + `\nhtml{height:auto;color-scheme:${oscuro ? 'dark' : 'light'}!important}body{position:relative;top:${-y}px;min-height:${alto}px!important;width:${w}px}*{animation:none!important;transition:none!important}`;
    x.querySelector('head').replaceChildren(s); x.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    const dentro = new XMLSerializer().serializeToString(x), svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${alto}"><foreignObject width="100%" height="100%">${dentro}</foreignObject></svg>`;
    const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await i.decode(); await new Promise(k => setTimeout(k, 60));
    const f = Math.min(1.5, ANCHO / w), c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(alto * f);
    const t = c.getContext('2d'); t.fillStyle = oscuro ? '#10151c' : '#fff'; t.fillRect(0, 0, c.width, c.height); t.drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', 0.6);
  }

  // ---- El aviso ----
  let clase = null, pendiente = null, cx = null;
  const PULSAR = 600, MARGEN = 10;
  function abrir(que = null) {
    if ($('aviso-nuevo').open) return;
    const ahora = Date.now(), foto = copia();
    pendiente = { donde: cx.donde(), toques: toques.map(x => ({ hace: Math.round((ahora - x.t) / 1000), que: x.que })), captura: imagen(foto).catch(() => null) };
    const mio = pendiente;
    $('aviso-texto').value = ''; $('aviso-falta').textContent = ''; $('aviso-foto').replaceChildren(crea('p', 'Haciendo la captura…', 'nota')); elige(que);
    $('aviso-retira').hidden = !pendiente.donde.pregunta;
    $('aviso-nuevo').showModal();
    mio.captura.then(d => { if (mio !== pendiente) return; if (!d) return $('aviso-foto').replaceChildren(crea('p', 'La captura no ha salido. El aviso se envía igual.', 'nota')); const i = new Image(); i.src = d; i.alt = 'Captura de la pantalla'; $('aviso-foto').replaceChildren(i, crea('p', 'Se envía con esta captura y tus últimos toques.', 'nota')); });
  }
  function elige(que) { clase = que; for (const b of $('aviso-clase').children) b.setAttribute('aria-pressed', b.dataset.clase === que); $('aviso-retira').textContent = que === 'fallo' ? 'La pregunta dejará de salir hasta que se arregle.' : que === 'duda' ? 'La pregunta seguirá saliendo.' : ''; }
  async function enviar(e) {
    e.preventDefault();
    if (!clase) return void ($('aviso-falta').textContent = 'Elige si es un fallo o una duda.');
    if (!$('aviso-texto').value.trim()) { $('aviso-falta').textContent = 'Escribe qué pasa.'; return $('aviso-texto').focus(); }
    const p = pendiente, dicho = { clase, texto: $('aviso-texto').value.trim() }; pendiente = null; $('aviso-nuevo').close();
    await cx.guardar({ ...dicho, ...p.donde, toques: p.toques, captura: await p.captura });
    const t = $('aviso-hecho'); t.textContent = navigator.onLine ? 'Aviso enviado. La respuesta te saldrá en el inicio.' : 'Aviso guardado. Se enviará al tener conexión.'; t.hidden = false; setTimeout(() => { t.hidden = true; }, 4000);
  }
  function monta(c) {
    cx = c;
    for (const b of document.querySelectorAll('.avisar')) b.addEventListener('click', () => abrir());
    for (const b of $('aviso-clase').children) b.addEventListener('click', () => elige(b.dataset.clase));
    $('aviso-form').addEventListener('submit', enviar);
    $('aviso-cerrar').addEventListener('click', () => $('aviso-nuevo').close());
    $('aviso-nuevo').addEventListener('close', () => { pendiente = null; });
    // En el móvil, manteniendo pulsada la pantalla. En el teclado y en los campos no: ahí se mantiene pulsado para otras cosas.
    let reloj = null, x0 = 0, y0 = 0, tragar = false;
    const para = () => { clearTimeout(reloj); reloj = null; };
    addEventListener('pointerdown', e => {
      tragar = false; para(); if (e.pointerType !== 'touch' || !e.isPrimary || e.target.closest('input,textarea,.teclado,.lienzo,#aviso-nuevo')) return;
      x0 = e.clientX; y0 = e.clientY; reloj = setTimeout(() => { reloj = null; tragar = true; getSelection()?.removeAllRanges(); navigator.vibrate?.(30); abrir(); }, PULSAR);
    }, { passive: true, capture: true });
    addEventListener('pointermove', e => { if (reloj && Math.hypot(e.clientX - x0, e.clientY - y0) > MARGEN) para(); }, { passive: true, capture: true });
    for (const t of ['pointerup', 'pointercancel', 'scroll']) addEventListener(t, para, { passive: true, capture: true });
    // Al soltar no se pulsa lo que había debajo.
    addEventListener('click', e => { if (tragar) { tragar = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    addEventListener('contextmenu', e => { if (matchMedia('(pointer: coarse)').matches && !e.target.closest('input,textarea')) e.preventDefault(); });
  }

  // ---- Lista de avisos y respuestas. Las respuestas llegan con el banco, por el id del registro ----
  const respuestas = banco => new Map((banco?.avisos || []).map(a => [a.id, a]));
  const nuevas = (banco, ev) => { const leidas = new Set(ev.filter(e => e.tipo === 'leida').map(e => e.aviso)), hay = new Set(ev.map(e => e.id)); return (banco?.avisos || []).filter(a => a.texto && hay.has(a.id) && !leidas.has(a.id)); };
  function lista(banco, ev, nombreDe) {
    const r = respuestas(banco), l = ev.filter(e => e.tipo === 'aviso' || e.tipo === 'mala' || r.has(e.id)).sort((a, b) => a.hora < b.hora ? 1 : -1);
    if (!l.length) return [crea('p', 'Todavía no has avisado de nada.', 'nota')];
    return l.map(e => {
      const a = r.get(e.id), d = crea('div', '', 'tarjeta aviso'), donde = nombreDe(e);
      d.append(crea('small', `${new Date(e.hora).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}${donde ? ' · ' + donde : ''}`), crea('p', e.texto || e.motivo || 'Sin texto', 'mio'));
      if (a?.texto) d.append(...a.texto.split('\n').map(t => crea('p', t)));
      d.append(crea('b', a?.estado === 'juntos' ? 'Para verlo juntos' : a ? a.estado === 'arreglado' ? 'Arreglado' : 'Respondido' : e.tipo === 'mala' ? 'Revisado' : e.enviado || e.dispositivo ? 'Enviado, sin respuesta todavía' : 'Pendiente de enviar', a ? 'bien' : 'nota'));
      return d;
    });
  }
  g.Avisos = { monta, abrir, lista, nuevas, respuestas };
})(globalThis);
