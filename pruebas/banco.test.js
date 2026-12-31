// Uso: node pruebas/banco.test.js ruta/a/preguntas.json
for (const f of ['formula', 'fsrs', 'repaso', 'preguntas', 'examen']) { const m = require('../' + f + '.js'); if (f === 'fsrs') globalThis.FSRS = m; }
const F = Formula, P = Preguntas, banco = JSON.parse(require('fs').readFileSync(process.argv[2]));
let mal = 0; const ok = (c, m) => { if (!c) { mal++; console.log('MAL', m); } };
for (const c of banco.conceptos) {
  if (c.formula) ok(P.formulaBien(c, [F.comoEcuacion(F.leer(F.partir(c.formula)), c.incognita)]), c.id + ' fórmula');
  if (c.explicacion.despeje) ok(P.formulaBien(c, [F.comoEcuacion(F.leer(F.partir(c.explicacion.despeje)), c.incognita)]), c.id + ' despeje');
  for (const e of c.errores || []) if (!e.crudo) ok(!P.formulaBien(c, [F.comoEcuacion(F.leer(F.partir(e.formula)), c.incognita)]), c.id + ' error que es correcto: ' + e.formula);
  if (process.argv[3]) for (let i = 0; i < 3; i++) { const q = P.crear(c, { anterior: (i + 1) % 3 }); console.log('·', q.enunciado, '|', q.opciones.map(o => (o.ok ? '*' : '') + o.t).join(' / ')); }
  for (let i = 0; i < 400; i++) {
    const q = P.crear(c, {}), t = q.opciones.map(o => o.t);
    if (!q.escribe) ok(t.length === Math.min(3, 1 + (c.errores || c.generador ? 2 : (q.v.falsas || c.falsas).length)) && t.length >= 2 && new Set(t).size === t.length && q.opciones.filter(o => o.ok).length === 1, c.id + ' opciones ' + t);
    ok(!/[{}]|NaN|undefined/.test(q.enunciado + t + P.rellena(JSON.stringify([c.explicacion.texto, c.explicacion.piezas, c.explicacion.dibujo, c.explicacion.tabla?.filas, c.figura]).replace(/[{}](?=")/g, m => m), q.m).replace(/^.*$/s, s => s.replace(/"marca"|"filas"/g, ''))), c.id + ' plantilla: ' + q.enunciado);
    if (q.escribe) {
      const m = q.escribe.modo, r = m === 'bandas' ? q.bandas : q.correcta;
      ok(P.corrige(q, r), c.id + ' no acepta la correcta ' + q.correcta);
      for (const v of q.escribe.vale || []) ok(P.corrige(q, v), c.id + ' no acepta ' + v);
      if (m === 'numero') ok(P.corrige(q, String(q.escribe.valor).replace('.', ',')), c.id + ' número pelado');
      for (const f of c.generador ? m === 'bandas' || m === 'bin' ? [] : q.gen.falsas : q.v.falsas) { ok(!P.corrige(q, f.t), c.id + ' acepta la falsa ' + f.t + ' en ' + q.enunciado); ok(P.falloEscrito(q, f.t).porque === f.porque || c.generador, c.id + ' porqué de ' + f.t); }
      if (!c.generador) { const y = P.crear(c, { test: true }); ok(!y.escribe && y.opciones.length >= 2, c.id + ' test al saberla: ' + y.enunciado); }
      if (c.id === 'codigo-colores' && m === 'bandas') ok(!P.corrige(q, [q.bandas[1] + 1, q.bandas[0], q.bandas[2]]), 'bandas mal');
    }
    if (q.verdad) ok(q.verdad > 0 && Number.isFinite(q.verdad), c.id);
  }
}
// Nada que escribir si el enunciado ya nombra las respuestas entre las que hay que elegir.
const nombra = (e, t) => new RegExp('(^|[^\\p{L}\\d])' + t.replace(/^(en|la|el) /, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\p{L}\\d]|$)', 'iu').test(e);
const COINCIDEN = ['curvas-disparo', 'pt100']; // el enunciado describe un caso, no da a elegir
for (const c of banco.conceptos) for (const v of c.variantes) if (v.escribe && v.falsas && !COINCIDEN.includes(c.id)) ok(!(/ o /.test(v.enunciado) && nombra(v.enunciado, String(v.correcta)) && v.falsas.some(f => nombra(v.enunciado, f.t))), 'da a elegir y pide escribir: ' + v.enunciado);
// Letras parecidas y comas.
{ const cs = id => banco.conceptos.find(c => c.id === id), va = (id, f, bien, n) => { const x = P.arreglaLetras(cs(id), F.partir(f)); ok(P.formulaBien(cs(id), [F.comoEcuacion(F.leer(x.fichas), cs(id).incognita)]) === bien && x.avisos.length === n, id + ' letras: ' + f + ' ' + x.avisos); };
  va('resistencia-conductor', 'R = ρ L ÷ s', true, 1); va('velocidad-sincronismo', 'n = 6 0 × f ÷ ρ', true, 1); va('resistencia-conductor', 'R = ρ L ÷ S', true, 0); va('resistencia-conductor', 'R = ρ s ÷ L', false, 1); va('potencia-aparente', 's = U × I', true, 1); va('resistencia-de-un-receptor', 'P = U ² ÷ R', true, 0);
  va('reactancia-capacitiva', 'XC = 1 ÷ ( 2 π f C )', true, 0); va('reactancia-capacitiva', 'XC = 2 π f C', false, 0); va('reactancia-inductiva', 'XL = 2 π f L', true, 0); va('impedancia-serie', 'Z ² = R ² + XL ²', true, 0); va('potencia-trifasica-i', 'P = √ 3 × UL × I × cosφ', true, 0); va('tension-fase-estrella', 'U = √ 3 × UF', true, 0); va('resistencias-paralelo', 'R = R1 × R2 ÷ ( R1 + R2 )', true, 0);
  for (const c of banco.conceptos) if (c.tipo === 'calculo') for (const v of c.variantes) ok(/\?$/.test(v.enunciado), 'el enunciado no pregunta nada: ' + v.enunciado);
  ok(P.cifras(1e-7) === '0,0000001' && P.cifras(0) === '0' && P.cifras(0.00001) === '0,00001', 'números muy pequeños sin exponente');
  for (const [t, v] of [['0,5', .5], ['0.5', .5], [',5', .5], ['.5', .5], ['5,', 5], ['1.500', 1500], ['1.500,5', 1500.5], ['0.0172', .0172], ['0,0172', .0172], ['-5', -5]]) ok(P.numero(t) === v, 'número ' + t + ' ' + P.numero(t)); ok(Number.isNaN(P.numero('1,2,3')) && Number.isNaN(P.numero(',')), 'número imposible'); }
ok(Repaso.corregidos({ correcciones: ['x'] }, [{ id: 'x', acierto: false }, { id: 'y', acierto: false }]).map(e => e.acierto).join() === 'true,false', 'corrige lo mal corregido');
// Repaso: duda = fallo; 3 días distintos con enunciados distintos = sabida.
const D = 864e5, t0 = Date.parse('2027-01-10T10:00:00Z'), id = banco.conceptos[0].id;
const ev = (d, x = {}) => ({ tipo: 'respuesta', modo: 'formula', pregunta: id, hora: new Date(t0 + d * D).toISOString(), acierto: true, seguro: true, enunciado: 'e' + d, ...x });
const e = l => Repaso.estados(l).get(id);
ok(e([ev(0), ev(3), ev(10)]).sabida, 'tres días'); ok(!e([ev(0), ev(0.01), ev(0.02)]).sabida, 'mismo día');
ok(!e([ev(0), ev(3), ev(10, { enunciado: 'e0' })]).sabida, 'mismo enunciado'); ok(!e([ev(0), ev(3), ev(10, { seguro: false })]).sabida, 'duda');
const dias = l => Math.round((e(l).carta.due - new Date(l.at(-1).hora)) / D);
console.log('intervalos', dias([ev(0)]), dias([ev(0), ev(3)]), dias([ev(0), ev(3), ev(14)]), 'fallo', dias([ev(0, { acierto: false })]), 'duda', dias([ev(0, { seguro: false })]));
ok(dias([ev(0, { seguro: false })]) >= 2 && dias([ev(0, { acierto: false })]) === 1, 'la duda vuelve más tarde que el fallo');
const s = Repaso.sesion(banco, [ev(0, { formulaBien: true })], new Date(t0), 15); ok(!s.cola.some(c => c.id === id), 'la hecha hoy no repite');
const nf = x => x.cola.filter(c => c.formula).length;
ok(s.cola.length === banco.nuevasPorDia - 1 && nf(s) <= 3, 'hecha una, quedan las demás nuevas y 3 fórmulas como mucho: ' + s.cola.length + ' ' + nf(s));
const z0 = Repaso.sesion(banco, [], new Date(t0), 15); ok(z0.cola.length === banco.nuevasPorDia && nf(z0) === 3, 'primer día: las del banco con 3 fórmulas');
// Máximo de repasos al día: por encima no entra nada nuevo.
const muchos = { ...banco, repasosPorDia: 20 }, viejas = banco.conceptos.slice(0, 25).map(c => ev(0, { pregunta: c.id, seguro: false })), dia2 = new Date(t0 + 2 * D);
const z1 = Repaso.sesion(muchos, viejas, dia2, 15); ok(z1.repasos === 20 && z1.nuevas === 0 && z1.atasco && z1.cola.length === 15, 'máximo de repasos');
const z2 = Repaso.sesion(muchos, [...viejas, ...z1.cola.map(c => ev(2, { pregunta: c.id }))], dia2, 15); ok(z2.repasos === 5 && z2.nuevas === 0, 'segunda sesión: lo que queda');
ok(Repaso.sesion({ ...banco, repasosPorDia: 60 }, viejas, dia2, 15).nuevas === banco.nuevasPorDia, 'por debajo del máximo sí entran nuevas');
// Clave, pregunta del revés y trozo de cada dato.
for (const c of banco.conceptos) c.variantes.forEach((v, i) => {
  const n = c.id + '#' + i, dato = !c.formula && !c.generador && !c.tras && !c.recorrido && !v.cuenta;
  if (dato) ok(v.clave && v.clave.length <= 130 && /[.?]$/.test(v.clave) && !(v.clave === v.enunciado), n + ' sin clave');
  if (v.trozo) ok(v.trozo.length <= 260 && /[.?]$/.test(v.trozo) && !/[{}]/.test(v.trozo), n + ' trozo ' + v.trozo.length);
  if (dato) ok(v.reves !== undefined, n + ' sin revés');
  if (Number.isInteger(v.reves)) return ok(v.reves !== i && c.variantes[v.reves], n + ' revés');
  const r = v.reves; if (!r) return;
  ok(/\?$|\.$/.test(r.enunciado) && r.enunciado !== v.enunciado && r.correcta, n + ' revés incompleto');
  if (r.escribe) { const q = P.crear(c, { fija: i, reves: true }); ok(q.reves === i && q.enunciado === r.enunciado && P.corrige(q, r.correcta) && !P.corrige(q, 'nada de eso') && [...r.escribe.vale || []].every(x => P.corrige(q, x)), n + ' revés no se corrige: ' + r.enunciado); }
  else ok(r.falsas.length >= 1 && new Set([r.correcta, ...r.falsas.map(f => f.t)]).size === r.falsas.length + 1, n + ' opciones del revés');
});
// Lo fallado vuelve igual al día siguiente, del revés dos días después, y mientras tanto el tema no está sabido.
{ const c = banco.conceptos.find(c => c.id === 'termopares'), r = (d, v, x = {}) => ev(d, { pregunta: c.id, modo: 'escrita', variante: v, rev: c.rev, enunciado: 'v' + v + d, ...x }), s = (l, d) => Repaso.sesion(banco, l, new Date(t0 + d * D), 99).est.get(c.id);
  const mal = [r(0, 2), r(5, 0, { acierto: false })];
  ok(s(mal, 5).dato === null && s(mal, 6).dato.variante === 0 && !s(mal, 6).dato.reves, 'al día siguiente, la misma');
  const uno = [...mal, r(6, 0)]; ok(s(uno, 7).dato === null && s(uno, 8).dato.variante === 0 && s(uno, 8).dato.reves && s(uno, 8).soloDato, 'dos días después, del revés, aunque el tema no toque');
  ok(!s([...uno, r(8, 0, { reves: 0 })], 9).fallos.length, 'recuperada'); ok(s([...uno, r(8, 0, { reves: 0, acierto: false })], 9).dato.reves, 'si falla la del revés, vuelve esa');
  ok(!s([...uno, r(8, 1), r(20, 2), r(40, 1)], 60).sabida && s([...uno, r(8, 0, { reves: 0 }), r(20, 2), r(40, 1)], 60).sabida, 'no está sabido con una fallada pendiente');
  ok(!s([r(5, 0, { acierto: false, rev: 0 })], 6).fallos.length, 'si la pregunta cambió, no cuenta'); { const l = [r(0, 0), r(5, 1, { acierto: false, libre: true })], x = s(l, 6); ok(x.dato.variante === 1 && s([...l, r(6, 1, { libre: true })], 7).fallos.length === 1 && !Repaso.segundoRato(l, banco.conceptos, new Date(t0 + 5 * D)).length, 'un fallo en la práctica cuenta; un acierto, no'); }
  ok(s([r(0, 0, { ayuda: true })], 1).fallos.length === 0 && s([r(0, 0, { ayuda: true }), r(1, 1, { ayuda: true })], 2).fallos.length === 1, 'enseñarla la primera vez no es fallo; pedir la ficha después, sí');
  const seg = (l, d = 0) => Repaso.sesion(banco, l, new Date(t0 + d * D), 99).segundo;
  { const g = [r(0, 1, { repeticion: true }), r(0, 1, { acierto: false })]; ok(seg(g).length === 0 && seg([...g].reverse()).length === 0, 'con la misma hora, acertada en la repetición no queda pendiente'); }
  ok(seg([r(0, 0, { ayuda: true })]).length === 1 && seg([r(0, 0, { ayuda: true }), r(0.01, 1, { repeticion: true })]).length === 0, 'lo nuevo va al segundo rato'); const f = [r(-3, 1), r(0, 0, { acierto: false })];
  ok(seg(f)[0].variante === 0 && seg([...f, r(0.01, 1, { repeticion: true })]).length === 1 && seg([...f, r(0.01, 0, { repeticion: true })]).length === 0 && !seg(f, 1).length, 'lo fallado, hasta acertar esa misma, y solo ese día'); }
const TECLAS = 'P Q S U I R X Z E L C f n p s ρ η π cosφ senφ UL UF Um R1 R2 R3 R4 Rt N t'.split(' ');
for (const c of banco.conceptos) if (c.formula) ok([c.formula, ...(c.pasos || []).map(x => x[1])].flatMap(f => F.partir(f)).every(t => TECLAS.includes(t) || /^[\d,=×÷+−√²()]$/.test(t)), c.id + ' teclas');
const pasos = (id, ...l) => P.formulaBien(banco.conceptos.find(c => c.id === id), l.map(x => F.comoEcuacion(F.leer(F.partir(x)))));
ok(pasos('resistencia-de-un-receptor', 'P = U × I', 'I = U ÷ R') && pasos('joule-intensidad', 'P = U × I', 'U = R × I') && !pasos('joule-intensidad', 'P = U × I', 'I = U × R'), 'caminos por pasos');
for (const c of banco.conceptos) if (c.pasos) ok(P.formulaBien(c, c.pasos.slice(-1).map(x => F.comoEcuacion(F.leer(F.partir(x[1]))))) , c.id + ' último paso');
for (const c of banco.conceptos) if (!c.tras) ok(c.explicacion.que && c.explicacion.origen && c.explicacion.dibujo, c.id + ' sin contexto');
for (const c of banco.conceptos) if (c.ficha) ok(c.fuente.length && c.explicacion.tabla, c.id + ' fuente');
ok(!e([ev(0), ev(3), ev(10, { ayuda: true })]).sabida, 'con ayuda no cuenta');
for (const c of banco.conceptos) if (c.formula) { ok(c.nombre && c.simbolos && F.partir(c.formula).filter(t => t in c.vars).every(t => c.simbolos.some(x => x[0] === t)), c.id + ' símbolos'); for (const x of c.casi || []) { const z = F.comoEcuacion(F.leer(F.partir(x.formula)), c.incognita); ok(!P.formulaBien(c, [z]) && P.casi(c, z), c.id + ' casi'); } }
ok(!Repaso.sesion(banco, [{ tipo: 'mala', pregunta: id, rev: 1, hora: '2027' }], new Date(t0), 15).cola.some(c => c.id === id), 'retirada');
const enPlan = banco.temario.flatMap(b => b.bloques); ok(banco.temario.reduce((a, b) => a + b.total, 0) === 510, 'plan de 510');
for (const c of banco.conceptos) { ok(enPlan.filter(b => b === c.bloque).length === 1, c.id + ' sin bloque en el plan'); for (const v of c.variantes) ok(!/^¿Y /.test(v.enunciado), c.id + ' depende de otra pregunta'); }
// Dos niveles: la de examen se abre con dos días seguros de su tema, tres nuevas al día como mucho.
const pasosDe = (banco.recorridos || []).flatMap(r => r.pasos);
for (const p of pasosDe) { const c = banco.conceptos.find(c => c.id === p.pregunta); ok(c && c.recorrido && c.tras === 'recorrido' && p.modelo && c.explicacion.dibujo && c.fuente.length && c.variantes.length === 3 && c.variantes.every(v => v.falsas.length === 2 && v.falsas.every(f => f.porque)), p.pregunta + ' paso completo'); }
{ const c = banco.conceptos.filter(c => c.recorrido).slice(0, 15), h = new Date(), ayer = new Date(h - 864e5), ev = c.map(c => ({ tipo: 'respuesta', modo: 'opciones', pregunta: c.id, acierto: true, seguro: false, ayuda: true, enunciado: 'x', variante: 0, hora: ayer.toISOString() }));
  ok(!Repaso.sesion(banco, [], h, 15).vivos.some(x => x.recorrido), 'los porqués, cerrados antes del recorrido'); ok(Repaso.sesion(banco, ev, h, 15).repasos === c.length, 'los porqués vuelven al día siguiente');
  ok(Repaso.sesion(banco, ev.map(e => ({ ...e, hora: h.toISOString() })), h, 15).nuevas === Repaso.sesion(banco, [], h, 15).nuevas, 'no quitan temas nuevos'); }
// Cada idea que se puede olvidar tiene su propia pregunta, y cada tema está en una sola unidad.
for (const p of pasosDe) if (p.preguntas) { const c = banco.conceptos.find(c => c.id === p.pregunta); ok(p.preguntas.length === p.ideas.length, p.pregunta + ' una pregunta por idea'); for (const x of p.preguntas) { const v = typeof x === 'number' ? c.variantes[x] : x; ok(v?.enunciado && v.falsas.length === 2 && v.falsas.every(f => f.porque) && new Set([v.correcta, ...v.falsas.map(f => f.t)]).size === 3, p.pregunta + ' pregunta de una idea'); } }
for (const r of banco.recorridos || []) if (r.encargo) for (const p of r.pasos) ok(p.ideas && p.pide && p.preguntas, p.pregunta + ' sin ideas o preguntas');
{ const t = (banco.categorias || []).flatMap(c => c.unidades.flatMap(u => u.temas)), deTema = banco.conceptos.filter(c => !c.tras).map(c => c.id); ok(new Set(t).size === t.length && t.length === deTema.length && deTema.every(id => t.includes(id)), 'cada tema, en una unidad'); ok(banco.categorias.reduce((a, c) => a + c.total, 0) === 510, 'las categorías suman 510'); }
for (const c of banco.conceptos) ok(c.nombre, c.id + ' sin nombre');
for (const m of banco.mapas || []) { ok(banco.conceptos.some(c => c.id === m.tema && !c.tras), m.id + ' sin tema'); for (const d of m.datos) ok(banco.conceptos.some(c => c.id === d.pregunta), m.id + ' dato'); }
for (const m of banco.mapas || []) { for (const id of m.partes) ok(banco.recorridos.some(r => r.id === id), 'parte ' + id); for (const id of m.final) { const c = banco.conceptos.find(c => c.id === id); ok(c && c.final && pasosDe.some(p => p.pregunta === c.base) && c.variantes.length >= 2 && c.variantes.every(v => v.falsas.length === 2 && v.falsas.every(f => f.porque)), id + ' final completa'); } }
const deEx = banco.conceptos.filter(c => c.tras && !c.recorrido), esEx = c => !!c.tras && !c.recorrido;
for (const c of deEx) { ok(banco.conceptos.some(b => b.id === c.tras && !b.tras), c.id + ' sin tema'); ok(c.variantes.length >= 2 && c.variantes.every(v => v.explica && !v.escribe && v.falsas.length === 2) && c.fuente.length, c.id + ' completa'); }
ok(!Repaso.sesion(banco, [], new Date(t0), 15).vivos.some(esEx), 'nivel examen cerrado al empezar');
const b0 = deEx.slice(0, 5).map(c => c.tras), dos = (n, x) => b0.slice(0, n).flatMap(p => [ev(0, { pregunta: p }), ev(3, { pregunta: p, ...x })]), en = d => new Date(t0 + d * D);
const y1 = Repaso.sesion(banco, dos(1), en(4), 15); ok(y1.vivos.filter(esEx).length === 1 && y1.cola.filter(esEx)[0]?.tras === b0[0], 'se abre tras dos días seguros');
ok(!Repaso.sesion(banco, dos(1, { seguro: false }), en(4), 15).vivos.some(esEx), 'con duda sigue cerrada');
{ const q = P.crear(banco.conceptos.find(c => c.id === 'resistividad-cobre-aluminio'), {}); q.escribe = { modo: 'numero', valor: 1 / 58 }; ok(P.corrige(q, '1/58') && P.corrige(q, '1 / 58 Ω·mm²/m') && !P.corrige(q, '1/36') && !P.corrige(q, '1/0'), 'acepta fracciones'); }
const y5 = Repaso.sesion(banco, dos(5), en(4), 15); ok(y5.vivos.filter(esEx).length === 5 && y5.cola.filter(esEx).length === 3 && y5.nuevas === banco.nuevasPorDia, 'tres al día dentro del tope: ' + y5.cola.filter(esEx).length + ' ' + y5.nuevas);
const una = y1.cola.find(esEx)?.id, ex3 = e3 => Repaso.sesion(banco, [...dos(1), ev(4, { pregunta: una, enunciado: 'a' }), ev(8, { pregunta: una, enunciado: 'b' }), ev(20, { pregunta: una, enunciado: e3 })], en(21), 15).est.get(una).sabida;
ok(ex3('a'), 'dos enunciados bastan');
ok(Repaso.sesion(banco, [...dos(1), ev(4, { pregunta: una }), ev(5, { pregunta: b0[0], acierto: false })], en(6), 15).vivos.some(c => c.id === una), 'ya vista, no se vuelve a cerrar');
const conB = [...dos(1), { tipo: 'borrador', pregunta: b0[0], hora: en(3).toISOString() }]; ok(Repaso.sesion(banco, conB, en(4), 15).nuevas === y1.nuevas, 'el borrador no toca el repaso');
// «Estudiar más»: solo con el día terminado; primero lo que dejó fuera el tope, luego tandas de 5.
ok(!z0.mas && !z1.mas, 'sin terminar el día no se ofrece');
const hechasEn = (l, d) => l.map(c => ev(d, { pregunta: c.id, formulaBien: true })), d1 = hechasEn(z0.cola, 0), m1 = Repaso.sesion(banco, d1, new Date(t0), 15);
ok(!m1.cola.length && m1.mas.tipo === 'nuevas' && m1.mas.cola.length === 5 && nf(m1.mas) <= 2 && m1.mas.repasos >= 5, 'tanda de 5 nuevas: ' + nf(m1.mas) + ' fórmulas, ' + m1.mas.repasos + ' repasos');
const c2 = [...viejas, ...z1.cola.map(c => ev(2, { pregunta: c.id }))], c3 = [...c2, ...z2.cola.map(c => ev(2, { pregunta: c.id }))], m2 = Repaso.sesion(muchos, c3, dia2, 15);
ok(!m2.cola.length && m2.mas.tipo === 'repasos' && m2.mas.total === 5 && m2.mas.cola.length === 5, 'primero los repasos que quedaron fuera');
const m3 = Repaso.sesion(muchos, [...c3, ...m2.mas.cola.map(c => ev(2, { pregunta: c.id }))], dia2, 15); ok(!m3.cola.length && m3.mas.tipo === 'nuevas' && m3.mas.cola.length === 5, 'luego, nuevas aunque se haya pasado el tope');
let acum = d1, vueltas = 0; for (let m; (m = Repaso.sesion(banco, acum, new Date(t0), 15).mas) && vueltas < 60; vueltas++) acum = [...acum, ...hechasEn(m.cola, 0)];
ok(new Set(acum.map(e => e.pregunta)).size === banco.conceptos.filter(c => !c.tras).length, 'se puede llegar hasta el último tema: ' + vueltas + ' tandas');
ok(Repaso.sesion(banco, [...d1, ...hechasEn(m1.mas.cola, 0)], new Date(t0 + D), 15).nuevas === banco.nuevasPorDia, 'mañana, el tope normal');
// Prueba tipo examen.
const X = Examen, x = banco.examen;
if (x) {
  ok(x.preguntas.length === 40 && new Set(x.preguntas.map(p => p.id)).size === 40, '40 preguntas distintas');
  const n = {}; for (const p of x.preguntas) {
    n[p.bloque] = (n[p.bloque] || 0) + 1;
    ok(p.opciones.length === 3 && new Set(p.opciones.map(o => o.t)).size === 3 && p.opciones.filter(o => o.ok).length === 1 && p.opciones.every(o => o.ok || o.porque), p.id + ' opciones');
    ok(p.fuente.length && p.fuente.every(Boolean) && p.explicacion && !/undefined|NaN|[{}]/.test(JSON.stringify([p.enunciado, p.explicacion, p.figura, p.opciones.map(o => [o.t, o.porque])])), p.id + ' texto');
    ok(!banco.conceptos.some(c => c.id === p.id || c.variantes.some(v => v.enunciado === p.enunciado)), p.id + ' repetida en el repaso');
  }
  console.log('prueba', n);
  const h = i => new Date(t0 + i * 1000).toISOString(), ini = { tipo: 'examen-inicio', examen: x.id, semilla: 12345, hora: h(0) };
  const re = (i, pr, elegida, duda = false) => ({ tipo: 'examen-respuesta', examen: x.id, pregunta: pr.id, elegida, duda, segundos: 10, hora: h(i) });
  ok(!X.estado(x, []).empezado, 'sin empezar');
  const a = X.estado(x, [ini]), b = X.estado(x, [ini]); ok(JSON.stringify(a) === JSON.stringify(b) && a.primera === 0 && a.orden.length === 40, 'mismo orden al volver');
  const sitio = [0, 0, 0]; for (let k = 0; k < 50; k++) X.estado(x, [{ ...ini, semilla: k * 7919 }]).orden.forEach(o => sitio[o.opciones.indexOf(o.p.opciones.findIndex(y => y.ok))]++);
  ok(sitio.every(v => v > 570 && v < 770), 'la buena, repartida entre a, b y c: ' + sitio);
  const O = a.orden.map(o => o.p), buena = p => p.opciones.findIndex(o => o.ok), mala = p => p.opciones.findIndex(o => !o.ok);
  const l = [ini, re(1, O[0], mala(O[0])), re(2, O[0], buena(O[0])), re(3, O[1], buena(O[1]), true), re(4, O[2], mala(O[2])), re(5, O[3], 'nose'), re(6, O[5], mala(O[5]), true)];
  const z = X.estado(x, [...l].reverse()), r = X.resultado(z.orden);
  ok(z.contestadas === 5 && z.primera === 4 && z.segundos === 60 && !z.terminado, 'a medias: vale la última respuesta');
  ok(r.bien === 1 && r.duda === 1 && r.mal === 2 && r.nose === 36 && r.malSeguro === 1 && r.bloques.reduce((s, y) => s + y.total, 0) === 40, 'resultado');
  const antes = Repaso.sesion(banco, [ev(0)], new Date(t0), 15), luego = Repaso.sesion(banco, [ev(0), ...l], new Date(t0), 15);
  ok(antes.nuevas === luego.nuevas && antes.repasos === luego.repasos && antes.est.size === luego.est.size && antes.porEnsenar.size === luego.porEnsenar.size, 'no toca el repaso');
}

// Respuestas buenas de Victor que se dieron por malas (31/12/2026).
{
  const di = (id, i, r) => { const c = banco.conceptos.find(c => c.id === id), v = c.variantes[i]; return P.corrige({ c, v, escribe: v.escribe, correcta: v.correcta }, r); };
  ok(di('magnetotermico', 0, 'Termica (Bilamina)') && !di('magnetotermico', 0, 'Térmica (magnética)') && !di('magnetotermico', 0, 'magnética (térmica)'), 'paréntesis');
  ok(di('unidades-magneticas', 0, 'Webber') && !di('unidades-magneticas', 0, 'tesla'), 'Webber');
  ok(di('aparatos-medida', 2, 'Conexión a tierra') && di('aparatos-medida', 2, 'La conexión de la instalación con la tierra'), 'telurómetro');
  const c = banco.conceptos.find(c => c.id === 'valor-maximo'), q = P.crear(c), e = s => [{ s, ec: F.leer(F.partir(s)) }];
  ok(P.otrasLetras(q, e('Um = √ 2 × UL'), { UL: q.datos.U }) && !P.otrasLetras(q, e('Um = √ 2 × UL'), { UL: q.datos.U * 2 }) && !P.otrasLetras(q, e('Um = UL ÷ √ 2'), { UL: q.datos.U }), 'otra letra con su valor');
}

// Cuentas sueltas: la cuenta con números da el resultado, la app la acepta y ninguna respuesta falsa vale.
let nc = 0;
for (const c of banco.conceptos) c.variantes.forEach((w, j) => [w, ...(w.otros || [])].forEach((v, n0) => {
  const k = v.cuenta, i = j + '.' + n0; if (!k) return; nc++;
  ok(new Set([v.correcta, ...v.falsas.map(f => f.t)]).size === v.falsas.length + 1, c.id + ' ' + i + ' opciones repetidas');
  ok(!/NaN|undefined|Infinity|\d,\d{6,}/.test(JSON.stringify([v.enunciado, v.correcta, v.falsas, v.explica])), c.id + ' ' + i + ' texto: ' + JSON.stringify(v).slice(0, 400));
  for (const f of v.falsas) { const x = P.numero((f.t.match(/^[−-]?[\d,.]+/) || [''])[0]); ok(!P.cuentaBien({ ...k, escalas: [1] }, x) || !/^[−-]?[\d]/.test(v.correcta) || f.t.replace(/^[\d,.−-]+/, '') !== v.correcta.replace(/^[\d,.−-]+/, ''), c.id + ' ' + i + ' falsa que vale: ' + f.t); }
  if (v.escribe) ok(P.corrige({ c, escribe: v.escribe, correcta: v.correcta }, v.correcta), c.id + ' ' + i + ' no acepta su respuesta escrita');
  const lee = f => F.comoEcuacion(F.leer(F.partir(f))), r = F.resolverSistema(k.cuenta.map(lee), k.incognita, {}), q = { ...k, falsas: v.falsas || [] };
  ok(!c.formula && P.cuentaBien(q, r), c.id + ' ' + i + ' cuenta: ' + r); k.formulas.forEach(lee);
  const n = P.numero((String(v.correcta).match(/[−-]?[\d.,]*\d/) || [''])[0]);
  ok([1, 1e3, 1e-3, 1e6, 1e-6].some(e => Math.abs(k.valor * e / n - 1) < 0.03), c.id + ' ' + i + ' no coincide con ' + v.correcta);
  ok(P.falloCuenta(q, k.valor * 1.37).tipo && P.falloCuenta(q, k.valor * 1e4).tipo === 'unidades', c.id + ' fallo');
}));
ok(nc >= 50, 'cuentas sueltas: ' + nc); console.log('cuentas sueltas:', nc);
ok(new Set(banco.conceptos.flatMap(c => c.variantes.flatMap(v => (v.otros || []).map(o => o.enunciado)))).size === banco.conceptos.flatMap(c => c.variantes.flatMap(v => v.otros || [])).length, 'juegos de datos repetidos');
console.log(mal ? mal + ' fallos' : 'todo bien'); process.exit(mal ? 1 : 0);
