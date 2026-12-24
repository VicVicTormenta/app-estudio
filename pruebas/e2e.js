const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const A=path.join(__dirname,'..'),M={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',webmanifest:'application/manifest+json'};
const srv=()=>{const s=http.createServer((q,r)=>{let f=q.url.split('?')[0];if(f==='/')f='/index.html';try{const b=fs.readFileSync(A+f);r.setHeader('content-type',M[f.split('.').pop()]);r.end(b)}catch{r.statusCode=404;r.end()}});return new Promise(k=>s.listen(8123,()=>k(s)))};
const ok=(c,m)=>{console.log(c?'ok ':'MAL',m);if(!c)process.exitCode=1};
(async()=>{
 const b0=await chromium.launch();
 for(const n of[192,512]){const p=await b0.newPage({viewport:{width:n,height:n}});await p.setContent(`<body style="margin:0"><svg width="${n}" height="${n}" viewBox="0 0 100 100"><rect width="100" height="100" fill="#0b4f9e"/><path d="M56 20 32 55h16l-5 26 25-37H51z" fill="#fff"/></svg>`);await p.screenshot({path:`${A}/icono-${n}.png`});}
 await b0.close();
 let s=await srv();const dir=fs.mkdtempSync('/tmp/perfil-');
 const subidos={};let corta=false;
 const open=async()=>{const c=await chromium.launchPersistentContext(dir,{viewport:{width:360,height:720},deviceScaleFactor:2,hasTouch:true});
  await c.route('https://api.github.com/**',async r=>{const q=r.request(),h={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
   if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:h});
   if(!/Bearer buena/.test((await q.allHeaders()).authorization||''))return r.fulfill({status:401,headers:h,body:'{}'});
   const u=q.url();if(q.method()==='PUT'){if(subidos[u])return r.fulfill({status:422,headers:h,body:'{}'});subidos[u]=JSON.parse(Buffer.from(JSON.parse(q.postData()).content,'base64').toString());if(corta){corta=false;return r.abort()}return r.fulfill({status:201,headers:h,body:'{}'})}
   return r.fulfill({status:/contents/.test(u)&&!subidos[u]?404:200,headers:h,body:'{}'})});
  const p=c.pages()[0];p.on('pageerror',e=>ok(false,'pageerror '+e.message));p.on('console',m=>{if(m.type()==='error')console.log('  consola:',m.text())});return[c,p]};
 const tap=async(p,t)=>{for(const x of t.split(' '))await p.locator('#teclado button',{hasText:new RegExp('^'+x.replace(/[()²+]/g,'\\$&')+'$')}).tap()};
 const n=p=>p.evaluate(async()=>{const e=await Envio.eventos();return[e.length,e.filter(x=>!x.enviado).length]});
 let[c,p]=await open();await p.goto('http://localhost:8123/');await p.waitForFunction(()=>navigator.serviceWorker.controller);
 await p.waitForTimeout(400);
 const cs=await c.newCDPSession(p);const inst=await cs.send('Page.getInstallabilityErrors');console.log('instalable:',JSON.stringify(inst.installabilityErrors));
 await tap(p,'P ÷ √ 3 × U × cosφ');await p.screenshot({path:'/tmp/1.png'});
 ok(await p.evaluate(()=>document.documentElement.scrollWidth<=360&&document.documentElement.scrollHeight<=720),'teclado cabe en 360x720');
 await tap(p,'Listo');const d=await p.evaluate(()=>document.querySelector('#enunciado').textContent);console.log(d);
 const [,kw,u,f]=d.match(/([\d,]+) kW a (\d+) V.*de ([\d,]+)\./);
 const W=String(parseFloat(kw.replace(',','.'))*1000);
 const llena=async(P)=>{await p.fill('[name=P]',P);await p.fill('[name=U]',u);await p.fill('[name="cosφ"]',f);await p.tap('text=Calcular')};
 await llena(W);await p.waitForTimeout(300);await p.screenshot({path:'/tmp/2.png'});ok((await p.evaluate(async()=>(await Envio.eventos()).find(e=>e.tipo==='respuesta').fallo))==='parentesis','fallo clasificado: parentesis');ok(await p.isVisible('#porque'),'formula mal -> pide motivo');
 await p.fill('#motivo','Orden de operaciones, ñ');await p.tap('#ver');await p.waitForTimeout(200);await p.screenshot({path:'/tmp/3.png',fullPage:true});
 await p.tap('#ir-prueba');await p.fill('#clave','mala');await p.tap('text=Guardar clave');await p.waitForTimeout(300);ok(/no vale/.test(await p.textContent('#aviso-clave')),'clave mala avisada');
 await p.fill('#clave','buena');await p.tap('text=Guardar clave');await p.waitForTimeout(900);
 console.log('eventos/pend',await n(p),'ficheros',Object.keys(subidos).length);ok((await n(p))[1]===0,'enviado con conexion');
 // sin conexion de verdad: navegador cerrado, servidor apagado
 await c.close();s.closeAllConnections();s.close();[c,p]=await open();await c.setOffline(true);await p.goto('http://localhost:8123/');await p.waitForTimeout(400);
 ok(await p.isVisible('#lienzo'),'abre sin conexion ni servidor tras cerrar');
 await tap(p,'P = √ 3 × U × I × cosφ Listo');const d2=(await p.textContent('#enunciado')).match(/([\d,]+) kW a (\d+) V.*de ([\d,]+)\./);
 await p.fill('[name=P]',String(parseFloat(d2[1].replace(',','.'))*1000));await p.fill('[name=U]',d2[2]);await p.fill('[name="cosφ"]',d2[3]);await p.tap('text=Calcular');await p.waitForTimeout(300);
 ok((await p.textContent('#veredicto'))==='Correcto.','formula con I a la derecha: correcto');await p.screenshot({path:'/tmp/4.png'});
 ok((await n(p))[1]===2,'2 pendientes sin conexion');
 await c.close();[c,p]=await open();await c.setOffline(true);await p.goto('http://localhost:8123/');await p.waitForTimeout(300);ok((await n(p))[1]===3,'pendientes sobreviven al cierre');
 corta=true;await c.setOffline(false);await p.waitForTimeout(1000);console.log('tras corte',await n(p));
 await p.tap('#ir-prueba');await p.tap('#enviar-ya');await p.waitForTimeout(800);ok((await n(p))[1]===0,'se envia al volver, incluso con respuesta cortada');
 const ids=Object.values(subidos).flatMap(x=>x.eventos.map(e=>e.id));ok(new Set(ids).size===ids.length&&ids.length===(await n(p))[0],'sin duplicados ni perdidas: '+ids.length);
 await p.screenshot({path:'/tmp/5.png'});console.log(JSON.stringify(Object.values(subidos)[0].eventos.at(-1)));
 await c.close();
})().catch(e=>{console.log(e);process.exit(1)}).finally(()=>setTimeout(()=>process.exit(),300));
