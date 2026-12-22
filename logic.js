// regras de leitura do Follow e cruzamento (sem DOM)
function lerFollow(rows){
  const h=rows.findIndex((r,i)=>i<6&&r&&r.includes('Pedido'));
  if(h<0)throw new Error('Não achei o cabeçalho do Follow');
  const H=rows[h],c=n=>{const i=H.indexOf(n);if(i<0)throw new Error('Coluna ausente: '+n);return i};
  const k={ag:c('Aguardando'),ped:c('Pedido'),ent:c('Entrega'),item:c('Item'),ins:c('Código Instrução Filial'),prod:c('Produto'),desc:c('Nome Produto'),q:c('Qtde'),un:c('Unidade')};
  return rows.slice(h+1).filter(r=>r&&r[k.ped]!=null).map(r=>Object.fromEntries(Object.entries(k).map(([n,i])=>[n,r[i]])));
}
// só o que o cruzamento usa: linhas em 08 e as já devolvidas para 02 dos mesmos pedidos
function recorte(F){
  const s=v=>String(v??'').trim(),peds=new Set(F.filter(r=>s(r.ag).startsWith('08')).map(r=>r.ped));
  return F.filter(r=>s(r.ag).startsWith('08')||(s(r.ag).startsWith('02')&&peds.has(r.ped)));
}
function cruzar(env,F){
  const s=v=>String(v??'').trim();
  const da=F.filter(r=>s(r.ins)===s(env.instrucao)&&s(r.ag).startsWith('08'));
  const peds=new Set(da.map(r=>r.ped));
  return env.itens.flatMap(it=>{
    const prev=Number(it.previsto),manter=Number(it.manter),corte=prev-manter;
    const base={instrucao:env.instrucao,produto:it.produto,desc:it.desc,corte};
    const l=da.filter(r=>s(r.prod)===s(it.produto));
    const em02=F.filter(r=>peds.has(r.ped)&&s(r.prod)===s(it.produto)&&s(r.ag).startsWith('02')&&Number(r.q)===corte);
    const linha=(r,m,sit,alerta)=>({...base,pedido:r.ped,entrega:r.ent,item:r.item,desc:r.desc,qtd:prev,manter:m,un:r.un,sit,alerta});
    const soma=l.reduce((a,r)=>a+Number(r.q),0);
    if(l.length&&soma===prev){
      if(l.length===1)return [linha(l[0],manter,'A cortar',false)];
      return l.map(r=>({...linha(r,null,'Produto em mais de uma linha: definir onde cortar',true),qtd:Number(r.q),corte:null}));
    }
    if(l.length===1&&soma===manter&&em02.length===1)return [linha(l[0],manter,'Follow já está cortado',false)];
    if(!l.length&&manter===0&&em02.length===1)return [linha(em02[0],0,'Follow já está cortado',false)];
    if(l.length)return l.map(r=>({...linha(r,null,`Quantidade no Follow (${r.q}) diferente do coletor (${prev})`,true),qtd:Number(r.q),corte:null}));
    return [{...base,pedido:'',entrega:'',item:'',qtd:prev,manter,un:'',sit:da.length?'Produto não está nesta instrução em 08':'Instrução não está em 08 neste Follow',alerta:true}];
  });
}
if(typeof module!=='undefined')module.exports={lerFollow,cruzar,recorte};
