// Uso: node pruebas/banco.test.js ruta/a/preguntas.json
for (const f of ['formula', 'fsrs', 'repaso', 'preguntas']) { const m = require('../' + f + '.js'); if (f === 'fsrs') globalThis.FSRS = m; }
const F = Formula, P = Preguntas, banco = JSON.parse(require('fs').readFileSync(process.argv[2]));
let mal = 0; const ok = (c, m) => { if (!c) { mal++; console.log('MAL', m); } };
for (const c of banco.conceptos) {
  if (c.formula) ok(P.formulaBien(c, F.comoEcuacion(F.leer(F.partir(c.formula)), c.incognita)), c.id + ' fórmula');
  if (c.explicacion.despeje) ok(P.formulaBien(c, F.comoEcuacion(F.leer(F.partir(c.explicacion.despeje)), c.incognita)), c.id + ' despeje');
  for (const e of c.errores || []) ok(!P.formulaBien(c, F.comoEcuacion(F.leer(F.partir(e.formula)), c.incognita)), c.id + ' error que es correcto: ' + e.formula);
  if (process.argv[3]) for (let i = 0; i < 3; i++) { const q = P.crear(c, { anterior: (i + 1) % 3 }); console.log('·', q.enunciado, '|', q.opciones.map(o => (o.ok ? '*' : '') + o.t).join(' / ')); }
  for (let i = 0; i < 400; i++) {
    const q = P.crear(c, {}), t = q.opciones.map(o => o.t);
    ok(t.length === 3 && new Set(t).size === 3 && q.opciones.filter(o => o.ok).length === 1, c.id + ' opciones ' + t);
    ok(!/[{}]|NaN|undefined/.test(q.enunciado + t + P.rellena(JSON.stringify([c.explicacion.texto, c.explicacion.piezas, c.explicacion.dibujo, c.explicacion.tabla?.filas, c.figura]).replace(/[{}](?=")/g, m => m), q.m).replace(/^.*$/s, s => s.replace(/"marca"|"filas"/g, ''))), c.id + ' plantilla: ' + q.enunciado);
    if (q.verdad) ok(q.verdad > 0 && Number.isFinite(q.verdad), c.id);
  }
}
// Repaso: duda = fallo; 3 días distintos con enunciados distintos = sabida.
const D = 864e5, t0 = Date.parse('2027-01-10T10:00:00Z'), id = banco.conceptos[0].id;
const ev = (d, x = {}) => ({ tipo: 'respuesta', modo: 'formula', pregunta: id, hora: new Date(t0 + d * D).toISOString(), acierto: true, seguro: true, enunciado: 'e' + d, ...x });
const e = l => Repaso.estados(l).get(id);
ok(e([ev(0), ev(3), ev(10)]).sabida, 'tres días'); ok(!e([ev(0), ev(0.01), ev(0.02)]).sabida, 'mismo día');
ok(!e([ev(0), ev(3), ev(10, { enunciado: 'e0' })]).sabida, 'mismo enunciado'); ok(!e([ev(0), ev(3), ev(10, { seguro: false })]).sabida, 'duda');
const dias = l => Math.round((e(l).carta.due - new Date(l.at(-1).hora)) / D);
console.log('intervalos', dias([ev(0)]), dias([ev(0), ev(3)]), dias([ev(0), ev(3), ev(14)]), 'fallo', dias([ev(0, { acierto: false })]), 'duda', dias([ev(0, { seguro: false })]));
ok(dias([ev(0, { seguro: false })]) === dias([ev(0, { acierto: false })]), 'duda igual que fallo');
const s = Repaso.sesion(banco, [ev(0, { formulaBien: true })], new Date(t0), 15); ok(!s.cola.some(c => c.id === id), 'la hecha hoy no repite');
const nf = x => x.cola.filter(c => c.formula).length;
ok(s.cola.length === 10 && nf(s) === 3, '3 fórmulas nuevas y 7 de memoria');
const lec = banco.conceptos.filter(c => c.formula).slice(1, 4).map(c => ({ tipo: 'leccion', motivo: 'nueva', pregunta: c.id, hora: new Date(t0).toISOString() }));
ok(nf(Repaso.sesion(banco, [ev(0, { formulaBien: true }), ...lec], new Date(t0), 15)) === 3, 'enseñadas hoy: salen sin contar otra vez, y no entran más nuevas');
ok(!e([ev(0), ev(3), ev(10, { ayuda: true })]).sabida, 'con ayuda no cuenta');
for (const c of banco.conceptos) if (c.formula) { ok(c.nombre && c.simbolos && F.partir(c.formula).filter(t => t in c.vars).every(t => c.simbolos.some(x => x[0] === t)), c.id + ' símbolos'); for (const x of c.casi || []) { const z = F.comoEcuacion(F.leer(F.partir(x.formula)), c.incognita); ok(!P.formulaBien(c, z) && P.casi(c, z), c.id + ' casi'); } }
ok(!Repaso.sesion(banco, [{ tipo: 'mala', pregunta: id, rev: 1 }], new Date(t0), 15).cola.some(c => c.id === id), 'retirada');
console.log(mal ? mal + ' fallos' : 'todo bien'); process.exit(mal ? 1 : 0);
