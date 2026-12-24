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
t('P = U','En la fórmula no aparece I, que es lo que te piden');t('( P ÷ U','Falta cerrar un paréntesis');t('P × × U','Falta algo antes de «×»');t('P ×','Falta algo al final');t('P ) ','Sobra un paréntesis');t('I × U','Falta el «=»');
process.exit(bad)
