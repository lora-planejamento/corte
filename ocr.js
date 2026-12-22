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
// três leituras com contrastes diferentes; vale a mais votada
async function numero(img,x,y,w,h,canal){
  const [,dig]=await preparar(),votos=[];
  for(const [esc,corte] of [[4,110],[4,150],[6,130]]){
    const c=pixels(recortar(img,x,y,w,h,esc),(r,g,b)=>(canal==='g'?g:cinza(r,g,b))>corte?0:255);
    const m=tela(c.width+60,c.height+60),gx=m.getContext('2d');gx.fillStyle='#fff';gx.fillRect(0,0,m.width,m.height);gx.drawImage(c,30,30);
    const s=(await dig.recognize(m)).data.text.trim();
    if(/^\d+$/.test(s))votos.push(Number(s));
  }
  const n=v=>votos.filter(x=>x===v).length;
  return votos.length?votos.reduce((a,b)=>n(b)>n(a)?b:a):null;
}
// maior mancha vermelha = quadro "Coletar"
function quadroVermelho(img){
  const T=8,W=Math.floor(img.width/T),H=Math.floor(img.height/T),a=img.getContext('2d').getImageData(0,0,img.width,img.height).data,m=new Uint8Array(W*H);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    let n=0;for(let y=0;y<T;y++)for(let x=0;x<T;x++){const k=((j*T+y)*img.width+i*T+x)*4;if(a[k]>120&&a[k]-Math.max(a[k+1],a[k+2])>70)n++}
    m[j*W+i]=n>T*T*.7?1:0;
  }
  let melhor=null;
  for(let s=0;s<m.length;s++){
    if(!m[s])continue;
    let n=0,x0=W,y0=H,x1=0,y1=0;const p=[s];m[s]=0;
    while(p.length){
      const k=p.pop(),x=k%W,y=(k-x)/W;n++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      for(const v of [x>0?k-1:-1,x<W-1?k+1:-1,k-W,k+W])if(v>=0&&v<m.length&&m[v]){m[v]=0;p.push(v)}
    }
    if(!melhor||n>melhor.n)melhor={n,x:x0*T,y:y0*T,w:(x1-x0+1)*T,h:(y1-y0+1)*T};
  }
  return melhor&&melhor.w>=40&&melhor.h>=40?melhor:null;
}
function doFollow(){
  if(typeof F==='undefined'||!F)return null;
  const s=v=>String(v??'').trim();
  return {instrucoes:new Set(F.filter(r=>s(r.ag).startsWith('08')).map(r=>s(r.ins))),produtos:new Set(F.map(r=>s(r.prod)))};
}
const nao=motivo=>({tipo:'ilegivel',motivo});
async function ler(blob){
  const [txt]=await preparar();
  const bm=await createImageBitmap(blob),k=Math.min(1,1600/Math.max(bm.width,bm.height));
  const img=recortar(bm,0,0,bm.width,bm.height,k);
  const g=esc=>pixels(recortar(img,0,0,img.width,img.height,esc),cinza);
  const dois=(await txt.recognize(g(2),{},{text:true,blocks:true})).data;
  const t=[(await txt.recognize(g(1))).data.text,dois.text,(await txt.recognize(g(3))).data.text].join('\n');
  const palavras=(dois.words||(dois.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)))).map(w=>({t:w.text,x:w.bbox.x0/2,y:w.bbox.y0/2,w:(w.bbox.x1-w.bbox.x0)/2,h:(w.bbox.y1-w.bbox.y0)/2}));
  const fol=doFollow(),codigo=[...t.matchAll(/\b(\d{6})\s?-/g)].map(m=>m[1]);
  const vermelho=quadroVermelho(img);
  if(vermelho&&(codigo.length||/Colet/i.test(t))){
    const produto=codigo.find(c=>!fol||fol.produtos.has(c));
    if(!produto)return nao(codigo.length?'o produto lido não está no Follow':'não li o código do produto');
    const campo=async nome=>{const p=palavras.find(p=>p.t.startsWith(nome));return p?numero(img,Math.max(0,p.x-8),p.y+p.h*1.25,p.w*.75+8,p.h*1.65):null};
    const previsto=await campo('Previsto'),realizado=await campo('Realizado');
    const v=vermelho,coletar=await numero(img,v.x+v.w*.1,v.y+v.h*.36,v.w*.8,v.h*(1-.36-1/12),'g');
    if(previsto===null||realizado===null||coletar===null)return nao('não li as quantidades, chegue mais perto');
    if(previsto-realizado!==coletar)return nao('a conta não fechou (previsto − realizado ≠ coletar)');
    const linha=t.split('\n').find(l=>l.includes(produto))||'';
    const desc=linha.slice(linha.indexOf(produto)+6).replace(/^\s*-\s*/,'').replace(/\s+UN\b.*$/,'').trim();
    // endereços com saldo ficam abaixo do cabeçalho Box/Alt/Prof; têm data de produção
    const enderecos=[...new Set(dois.text.split('\n').filter(l=>/\d{2}\/\d{2}\/\d{4}/.test(l)&&!/Previsto|Instru/.test(l)&&!/^\W*\d{2}\/\d{2}\/\d{4}\W*$/.test(l)).map(l=>l.trim()))];
    return {tipo:'produto',produto,desc,previsto,realizado,coletar,enderecos};
  }
  if(/Instru|Doca|Ve[ií]culo/i.test(t)){
    const seis=[...t.matchAll(/\b\d{6}\b/g)].map(m=>m[0]);
    const vezes=c=>seis.filter(x=>x===c).length;
    const cand=seis.filter(c=>!fol||fol.instrucoes.has(c)).sort((a,b)=>vezes(b)-vezes(a));
    if(!cand.length)return nao(seis.length?'a instrução lida não está em 08 no Follow':'não li o número da instrução');
    if(!fol&&vezes(cand[0])<2)return nao('número da instrução pouco nítido');
    return {tipo:'instrucao',instrucao:cand[0]};
  }
  return nao('não reconheci a tela do coletor, tire de perto e reta');
}
window.lerColetor=ler;
})();
