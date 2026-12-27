require('../formula.js');const F=Formula,al=(a,b)=>a+Math.random()*(b-a);
const V=d=>d.P/(Math.sqrt(3)*d.U*d['cosφ']),AZ=()=>({P:al(2,9),U:al(2,9),'cosφ':al(.3,.95),'η':al(.3,.95),R:al(2,9)});
const D={P:7500,U:400,'cosφ':.85};let bad=0;
const t=(s,eq,val)=>{let r,e;try{const x=F.comoEcuacion(F.leer(s.split(' ')),'I');r=F.resolver(x,'I',{...D,R:5,'η':.9});e=F.equivalente(x,'I',AZ,V)}catch(m){e=m.message}
const ok=e===eq&&(val===undefined||(val===null?r===null:Math.abs(r/val-1)<.003));if(!ok)bad++;console.log(ok?'ok ':'MAL',s,'=>',e,r)};
const v=V(D);
t('P = √ 3 × U × I × cosφ',true,v);t('P ÷ ( √ 3 × U × cosφ )',true,v);t('I = P ÷ √ 3 ÷ U ÷ cosφ',true,v);
t('P ÷ ( 1 , 7 3 U cosφ ) = I',true,v);t('√ 3 × I = P ÷ ( U × cosφ )',true,v);t('P ² = 3 × ( U × I × cosφ ) ²',true,v);
t('( P ÷ U ) ÷ ( I × cosφ ) = √ 3',true,v);
t('P ÷ √ 3 × U × cosφ',false);t('P ÷ ( U × cosφ )',false,v*Math.sqrt(3));t('P = 3 × U × I × cosφ',false);t('P = I ² × R',false);t('I = I',false);t('P = √ ( 3 × U ) × I × cosφ',false);
t('P = √ 3 × U × I × cosφ × η',false);t('0 × I = P',false,null);
t('P = U','No aparece I, que es lo que te piden. Añade otro paso');t('( P ÷ U','Falta cerrar un paréntesis');t('P × × U','Falta algo antes de «×»');t('P ×','Falta algo al final');t('P ) ','Sobra un paréntesis');t('I × U','Falta el «=»');
// Varios pasos.
const S=(l,inc,d,q)=>{const r=F.resolverSistema(l.map(x=>F.comoEcuacion(F.leer(F.partir(x)))),inc,d),ok=q===null?r===null:Math.abs(r/q-1)<1e-4;if(!ok)bad++;console.log(ok?'ok ':'MAL',l.join(' ; '),r)};
S(['P = U × I','I = U ÷ R'],'R',{P:2000,U:400},80);S(['I = U ÷ R','P = U × I'],'P',{U:230,R:52.9},1000);S(['P = U × I','I = U ÷ R'],'U',{P:2000,R:80},400);
S(['P = U × I'],'I',{P:100},null);S(['P = U × I','U = R × I'],'P',{},null);S(['1 ÷ Rt = 1 ÷ R1 + 1 ÷ R2'],'Rt',{R1:60,R2:30},20);
// Mover piezas de un lado a otro con la operación que se elija, aunque no sea la buena.
const E=x=>F.marcar(F.leer(F.partir(x))),I=(a,b)=>{const ok=a===b;if(!ok)bad++;console.log(ok?'ok ':'MAL',a,ok?'':'se esperaba '+b)};
const hoja=(n,v)=>n.k&&(n.v===v||n.s===v)?n.k:n.a&&hoja(n.a,v)||n.b&&hoja(n.b,v),M=(x,...l)=>F.texto(l.reduce((e,[v,o])=>v?F.pasar(e,hoja(e,v),o):F.losDos(e,o),E(x)));
I(M('U = R × I',['R','÷']),'U ÷ R = I');I(M('U = R × I',['R','×']),'U × R = I');I(M('U = R × I',['R','−']),'U − R = I');I(M('I = U ÷ R',['R','×'],['I','÷']),'R = U ÷ I');
I(M('P = √ 3 × U × I × cosφ',['U','÷'],['3','÷'],['cosφ','÷']),'P ÷ ( U × √ 3 × cosφ ) = I');I(M('Z ² = R ² + X ²',['X','−'],['','√']),'√ ( Z ² − X ² ) = R');I(M('P = U ² ÷ R',['R','×'],['P','÷']),'R = U ² ÷ P');
I(M('U = I × ( R1 + R2 )',['I','÷'],['R1','−']),'U ÷ I − R1 = R2');I(M('X = 1 ÷ ( 2 × π × f × C )',['C','×'],['X','÷']),'C = 1 ÷ ( 2 × π × f × X )');I(M('U = R',['R','÷']),'U ÷ R = 1');I(M('A1 = U − R'.replace('A1','P'),['U','−']),'P − U = − R');I(M('P = U × U ÷ R',['R','×'],['P','÷']),'R = U × U ÷ P');
I(F.texto(F.sustituir(E('P = U × I'),'I',E('U ÷ R'))),'P = U × ( U ÷ R )');I(F.texto(F.sustituir(E('P = R × I ²'),'I',E('U ÷ R'))),'P = R × ( U ÷ R ) ²');
// Con la operación contraria, la fórmula sigue siendo cierta.

for(const [x,v,o] of [['P = √ 3 × U × I × cosφ','U','÷'],['R = ρ × L ÷ S','S','×'],['R = ρ × L ÷ S','L','÷'],['Z = R + X','X','−'],['Z = R − X','X','+'],['U = ( R1 + R2 ) × I','I','÷'],['U = ( R1 + R2 ) × I','R1','÷'],['X = 1 ÷ ( 2 × π × f × C )','f','×']]){const e=E(x),n=F.pasar(e,hoja(e,v),o),d=Object.fromEntries([...F.variables(e)].map(k=>[k,al(2,9)])),q=[...F.variables(e.a)][0];d[q]=F.valor(e.b,d);const [a,b]=F.lados(n,d);if(!(Math.abs(a/b-1)<1e-9)){bad++;console.log('MAL',x,v,F.texto(n),a,b)}}
process.exit(bad)