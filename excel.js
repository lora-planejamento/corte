async function gerarExcel(ExcelJS,cols,rows,logo){
  const wb=new ExcelJS.Workbook();
  const ws=wb.addWorksheet('Corte',{views:[{state:'frozen',ySplit:4,showGridLines:false}],pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'4:4',margins:{left:.3,right:.3,top:.4,bottom:.4,header:.2,footer:.2}}});
  const W={instrucao:12,pedido:13,entrega:9,item:7,produto:11,desc:54,qtd:12,corte:10,manter:10,un:7,sit:30,lancado:17,feito:18,concl:17},n=cols.length;
  ws.columns=cols.map(([k])=>({width:W[k]}));
  const fill=c=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+c}}),font=(o={})=>({name:'Calibri',size:11,color:{argb:'FF1F2937'},...o});
  const fina={style:'thin',color:{argb:'FFD9DEE4'}},borda={top:fina,bottom:fina,left:fina,right:fina};
  for(const r of [1,2])for(let c=1;c<=n;c++)ws.getCell(r,c).fill=fill('245478');
  ws.getRow(1).height=30;ws.getRow(2).height=22;ws.getRow(3).height=6;ws.getRow(4).height=24;
  ws.getCell('B1').value='Corte de Pedidos';ws.getCell('B1').font=font({size:18,bold:true,color:{argb:'FFFFFFFF'}});
  ws.getCell('B2').value='Planejamento Logístico · gerado em '+new Date().toLocaleString('pt-BR');ws.getCell('B2').font=font({size:10,color:{argb:'FFD9DEE4'}});
  for(const c of ['B1','B2'])ws.getCell(c).alignment={vertical:'middle'};
  for(let c=1;c<=n;c++)ws.getCell(3,c).fill=fill('A9C2D6');
  if(logo)ws.addImage(wb.addImage({buffer:logo,extension:'png'}),{tl:{col:.2,row:.12},ext:{width:50,height:49},editAs:'absolute'});
  cols.forEach(([,t],i)=>{const c=ws.getCell(4,i+1);c.value=t;c.fill=fill('245478');c.font=font({bold:true,color:{argb:'FFFFFFFF'}});c.alignment={horizontal:'center',vertical:'middle'};c.border=borda});
  rows.forEach((r,j)=>{
    cols.forEach(([k],i)=>{
      const c=ws.getCell(5+j,i+1);c.value=r[k]??'';c.border=borda;c.font=font();
      c.alignment={vertical:'middle',horizontal:k==='desc'||k==='sit'?'left':'center',wrapText:k==='sit'};
      c.fill=fill(r.alerta?'FFF2CC':'FFFFFF');
      if(k==='corte'){c.font=font({bold:true,color:{argb:'FFB02A2A'}})}
      if(k==='manter'){c.font=font({bold:true,color:{argb:'FF1F2937'}})}
    });
  });
  const fim=4+rows.length;
  ws.autoFilter={from:{row:4,column:1},to:{row:fim,column:n}};
  // total só quando todas as linhas estão na mesma unidade e sem pendência
  if(rows.length&&new Set(rows.map(r=>r.un||'')).size===1&&!rows.some(r=>r.alerta)){
    cols.forEach(([k],i)=>{
      const c=ws.getCell(fim+1,i+1),L=ws.getColumn(i+1).letter;c.fill=fill('EDEFF2');c.border=borda;c.font=font({bold:true});c.alignment={horizontal:'center'};
      if(k==='desc')c.value='TOTAL';
      if(['qtd','corte','manter'].includes(k))c.value={formula:`SUBTOTAL(9,${L}5:${L}${fim})`,result:rows.reduce((a,r)=>a+Number(r[k]||0),0)};
    });
  }
  return wb.xlsx.writeBuffer();
}
