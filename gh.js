// Faz o portal funcionar fora do Claude: banco (Firebase ou modo de teste), leitura e download.
(()=>{
const $=i=>document.getElementById(i),cfg=window.FIREBASE_CONFIG;
const baixar={save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)}};
const leitor={json:async(_,{images})=>lerColetor(images[0])};

// MODO DE TESTE: guarda no próprio navegador
function local(){
  const ouvintes={},le=c=>{try{return JSON.parse(localStorage.getItem('corte_'+c))||{}}catch{return{}}};
  const docs=c=>({metadata:{fromCache:false},docs:Object.entries(le(c)).map(([id,d])=>({id,data:()=>d}))});
  const grava=(c,d)=>{localStorage.setItem('corte_'+c,JSON.stringify(d));(ouvintes[c]||[]).forEach(f=>f(docs(c)))};
  addEventListener('storage',e=>{const c=(e.key||'').replace('corte_','');(ouvintes[c]||[]).forEach(f=>f(docs(c)))});
  return {collection:c=>({
    onSnapshot:f=>{(ouvintes[c]=ouvintes[c]||[]).push(f);f(docs(c))},
    get:async()=>docs(c),
    doc:id=>({
      set:async v=>{const d=le(c);d[id]=v;grava(c,d)},
      update:async v=>{const d=le(c);d[id]={...d[id],...v};grava(c,d)},
      delete:async()=>{const d=le(c);delete d[id];grava(c,d)},
      get:async()=>({data:()=>le(c)[id]}),
      acquire:async()=>({acquired:true})
    })
  })};
}
// FIREBASE
function nuvem(fs){
  const snap=s=>({metadata:{fromCache:s.metadata.fromCache},docs:s.docs.map(d=>({id:d.id,data:()=>d.data()}))});
  return {collection:c=>({
    onSnapshot:(f,erro)=>fs.collection(c).onSnapshot({includeMetadataChanges:true},s=>f(snap(s)),erro),
    get:async()=>snap(await fs.collection(c).get()),
    doc:id=>{const r=fs.collection(c).doc(id);return {
      set:v=>r.set(v),update:v=>r.update({...v,trava:null,travaAte:0}),delete:()=>r.delete(),get:async()=>{const d=await r.get();return {data:()=>d.data()}},
      // trava curta para duas analistas não assumirem a mesma instrução
      acquire:({holder,ttlMs})=>fs.runTransaction(async t=>{const d=(await t.get(r)).data()||{};if(d.trava&&d.trava!==holder&&d.travaAte>Date.now())return {acquired:false};t.update(r,{trava:holder,travaAte:Date.now()+ttlMs});return {acquired:true}})
    }}
  })};
}
let banco;
function conectar(){
  if(banco)return banco;
  if(!cfg){$('teste').hidden=false;return banco=Promise.resolve(local())}
  return banco=new Promise(ok=>{
    if(!window.firebase){$('login').hidden=false;$('lerro').textContent='Sem conexão com o banco. Confira a internet e recarregue.';return}
    firebase.initializeApp(cfg);
    const auth=firebase.auth(),fs=firebase.firestore();
    $('lform').onsubmit=async e=>{e.preventDefault();$('lerro').textContent='';try{await auth.signInWithEmailAndPassword($('lemail').value.trim(),$('lsenha').value);if(window.PasswordCredential)navigator.credentials.store(new PasswordCredential($('lform'))).catch(()=>{})}catch{$('lerro').textContent='E-mail ou senha não conferem.'}};
    $('sair').onclick=async()=>{await auth.signOut();location.reload()};
    auth.onAuthStateChanged(u=>{$('login').hidden=!!u;$('sair').hidden=!u;if(u)ok(nuvem(fs))});
  });
}
window.claude={use:async n=>n==='db'?conectar():n==='downloads'?baixar:n==='sample'?leitor:null};
})();
