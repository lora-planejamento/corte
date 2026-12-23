// Leitura da tela do coletor no próprio aparelho, por regras (sem agente de IA).
// Só aceita quando Previsto - Realizado = Coletar e, com Follow carregado, o código existe nele.
(()=>{
const P=window.OCR_PATHS||{};
let texto,digitos;
async function preparar(){
  if(!texto)texto=(async()=>{const w=await Tesseract.createWorker('eng',1,P);await w.setParameters({tessedit_pageseg_mode:'6'});return w})();
  if(!digitos)digitos=(async()=>{const w=await Tesseract.createWorker('eng',1,P);await w.setParameters({tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789'});return w})();
  try{return await Promise.all([texto,digitos])}catch(e){texto=digitos=null;throw e}
}
function tela(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function recortar(src,x,y,w,h,esc){
  const c=tela(Math.max(1,Math.round(w*esc)),Math.max(1,Math.round(h*esc))),g=c.getContext('2d',{willReadFrequently:true});
  g.imageSmoothingQuality='high';g.drawImage(src,x,y,w,h,0,0,c.width,c.height);return c;
}
function pixels(c,f){
  const g=c.getContext('2d'),d=g.getImageData(0,0,c.width,c.height),a=d.data;
  for(let i=0;i<a.length;i+=4){const v=f(a[i],a[i+1],a[i+2]);a[i]=a[i+1]=a[i+2]=v}
  g.putImageData(d,0,0);return c;
}
const cinza=(r,g,b)=>.299*r+.587*g+.114*b;
// linha dos rótulos pela base do texto (a altura da caixa do OCR oscila, a base não)
function faixa(P,R){
  const d=R.x-P.x;return {d,y:P.base-.06*d,incl:(R.base-P.base)/d,base:P.x};
}
// quadro "Coletar" pela posição: terceira coluna depois de Previsto, na mesma faixa (a cor não importa)
function quadroColetar(P,L){
  const x=P.x+3.02*L.d;return {x,y:L.y-.40*L.d+L.incl*(x+.5*L.d-L.base),w:1.01*L.d,h:.84*L.d};
}
// deixa o número preto e o fundo branco, seja qual for a cor do fundo; várias leituras, vale a mais votada
async function numero(img,x,y,w,h){
  const [,dig]=await preparar(),votos=[];
  for(const [esc,parte] of [[4,.4],[4,.55],[6,.5],[3,.45],[5,.65]]){
    const c=recortar(img,x,y,w,h,esc),g=c.getContext('2d'),dados=g.getImageData(0,0,c.width,c.height),a=dados.data;
    const meio=[0,1,2].map(k=>{const v=[];for(let i=k;i<a.length;i+=64)v.push(a[i]);return v.sort((m,n)=>m-n)[v.length>>1]});
    const dist=new Float32Array(a.length/4);
    for(let i=0;i<dist.length;i++)dist[i]=Math.hypot(a[i*4]-meio[0],a[i*4+1]-meio[1],a[i*4+2]-meio[2]);
    const ord=dist.slice().sort(),corte=Math.max(45,ord[Math.floor(ord.length*.995)]*parte);
    for(let i=0;i<dist.length;i++)a[i*4]=a[i*4+1]=a[i*4+2]=dist[i]>corte?0:255;
    g.putImageData(dados,0,0);
    const m=tela(c.width+60,c.height+60),gx=m.getContext('2d');gx.fillStyle='#fff';gx.fillRect(0,0,m.width,m.height);gx.drawImage(c,30,30);
    const s=(await dig.recognize(m)).data.text.trim();
    if(/^\d+$/.test(s))votos.push(Number(s));
  }
  const n=v=>votos.filter(x=>x===v).length;
  return votos.length?votos.reduce((a,b)=>n(b)>n(a)?b:a):null;
}
function doFollow(){
  if(typeof F==='undefined'||!F)return null;
  const s=v=>String(v??'').trim();
  return {instrucoes:new Set(F.filter(r=>s(r.ag).startsWith('08')).map(r=>s(r.ins))),produtos:new Set(F.map(r=>s(r.prod)))};
}
const nao=motivo=>({tipo:'ilegivel',motivo});
async function ler(blob,giro){
  const [txt]=await preparar();
  const bm=await createImageBitmap(blob),k=Math.min(2,1600/Math.max(bm.width,bm.height));
  let img=recortar(bm,0,0,bm.width,bm.height,k);
  if(giro){
    const c=tela(img.width,img.height),x=c.getContext('2d',{willReadFrequently:true});
    x.translate(c.width/2,c.height/2);x.rotate(giro*Math.PI/180);x.drawImage(img,-c.width/2,-c.height/2);img=c;
  }
  const g=esc=>pixels(recortar(img,0,0,img.width,img.height,esc),cinza);
  const dois=(await txt.recognize(g(2),{},{text:true,blocks:true})).data;
  const t=[(await txt.recognize(g(1))).data.text,dois.text,(await txt.recognize(g(3))).data.text].join('\n');
  const palavras=(dois.words||(dois.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)))).map(w=>({t:w.text,base:w.baseline?(w.baseline.y0+w.baseline.y1)/4:w.bbox.y1/2,x:w.bbox.x0/2,y:w.bbox.y0/2,w:(w.bbox.x1-w.bbox.x0)/2,h:(w.bbox.y1-w.bbox.y0)/2}));
  const fol=doFollow(),codigo=[...t.matchAll(/\b(\d{6})\s?-/g)].map(m=>m[1]);
  const achar=nome=>palavras.find(p=>p.t.startsWith(nome));
  const pPrev=achar('Previsto'),pReal=achar('Realizado');
  // tela de produto: tem o código "000000-" ou os rótulos, e não é a tela da instrução
  const telaInstrucao=/Instru|Doca|Ve[ií]culo/i.test(t)&&!(pPrev&&pReal&&codigo.length);
  if(!telaInstrucao&&((codigo.length&&/Colet|Previsto|Realizado/i.test(t))||(pPrev&&pReal))){
    // os números ficam logo abaixo dos rótulos; o tamanho do recorte vem da distância entre as colunas
    if(!pPrev||!pReal||pReal.x<=pPrev.x)return nao('não li as quantidades, chegue mais perto');
    const L=faixa(pPrev,pReal),d=L.d,v=quadroColetar(pPrev,L);
    const campo=p=>numero(img,Math.max(0,p.x-.06*d),L.y+.11*d+L.incl*(p.x-L.base),.6*d,.27*d);
    const previsto=await campo(pPrev),realizado=await campo(pReal);
    // o código é lido de novo, só os dígitos; vale o mais votado e, sem Follow, precisa de 2 leituras iguais
    const votos=[...codigo];
    for(const sobe of [.25,.28]){
      const c=await numero(img,Math.max(0,pPrev.x-.03*d),L.y-(sobe+.09)*d,.44*d,.18*d);
      if(c!==null&&String(c).length===6)votos.push(String(c));
    }
    const vezes=c=>votos.filter(x=>x===c).length;
    const todos=[...new Set(votos)].sort((a,b)=>vezes(b)-vezes(a)),noFol=todos.filter(c=>fol&&fol.produtos.has(c));
    // fora do Follow não impede o envio: só exige a mesma leitura duas vezes
    const produto=noFol[0]||todos[0];
    if(!produto)return nao('não li o código do produto');
    if(!noFol.length&&(vezes(produto)<2||vezes(todos[1])===vezes(produto)))return nao('código do produto pouco nítido, chegue mais perto');
    const coletar=await numero(img,v.x+v.w*.2,v.y+v.h*.38,v.w*.6,v.h*.52);
    if(previsto===null||realizado===null||coletar===null)return nao('não li as quantidades, chegue mais perto');
    if(previsto-realizado!==coletar)return nao('a conta não fechou (previsto − realizado ≠ coletar)');
    const linha=t.split('\n').find(l=>l.includes(produto))||'';
    const desc=linha.slice(linha.indexOf(produto)+6).replace(/^\s*-\s*/,'').replace(/\s+(UN|CX)\b.*$/,'').trim();
    const un=(linha.match(/\s(UN|CX)\b/)||[])[1];
    // endereços com saldo ficam abaixo do cabeçalho Box/Alt/Prof; têm data de produção
    const enderecos=[...new Set(dois.text.split('\n').filter(l=>/\d{2}\/\d{2}\/\d{4}/.test(l)&&!/Previsto|Instru/.test(l)&&!/^\W*\d{2}\/\d{2}\/\d{4}\W*$/.test(l)).map(l=>l.trim()))];
    return {tipo:'produto',produto,desc:un?`${desc} (${un})`:desc,previsto,realizado,coletar,enderecos};
  }
  if(/Instru|Doca|Ve[ií]culo/i.test(t)){
    const seis=[...t.matchAll(/\b\d{6}\b/g)].map(m=>m[0]);
    const vezes=c=>seis.filter(x=>x===c).length;
    const todos=[...new Set(seis)].sort((a,b)=>vezes(b)-vezes(a)),noFol=todos.filter(c=>fol&&fol.instrucoes.has(c));
    const cand=noFol.length?noFol:todos;
    if(!cand.length)return nao('não li o número da instrução');
    if(!noFol.length&&(vezes(cand[0])<2||vezes(cand[1])===vezes(cand[0])))return nao('número da instrução pouco nítido');
    return {tipo:'instrucao',instrucao:cand[0]};
  }
  return nao('não reconheci a tela do coletor, tire de perto e reta');
}
// se não der, tenta de novo girando um pouco (foto torta); as mesmas conferências continuam valendo
window.lerColetor=async blob=>{
  const primeira=await ler(blob);
  if(primeira.tipo!=='ilegivel')return primeira;
  for(const giro of [-2.5,2.5]){const outra=await ler(blob,giro);if(outra.tipo!=='ilegivel')return outra}
  return primeira;
};
})();
