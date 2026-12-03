import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {getAuth,signInWithEmailAndPassword,signInWithCustomToken,signOut,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
const config={apiKey:'AIzaSyDeMwUeu-3chnjCpxzTdySFFAkv1s65sw8',authDomain:'levantamento-epi.firebaseapp.com',databaseURL:'https://levantamento-epi-default-rtdb.asia-southeast1.firebasedatabase.app',projectId:'levantamento-epi',storageBucket:'levantamento-epi.firebasestorage.app',messagingSenderId:'655234363827',appId:'1:655234363827:web:9c449858e2dad1eef29bc6'};
const auth=getAuth(initializeApp(config));
const API=String(window.WALP_API_URL||'').replace(/\/$/,'');
const $=id=>document.getElementById(id),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const entries=o=>Object.entries(o||{}).map(([id,v])=>({id,...v}));
let role=null,data={},tab='Dashboard',selectedBranchId=null;
async function call(action,payload={}){
  if(!API)throw Error('Backend não configurado. Verifique config.js.');
  const token=auth.currentUser?await auth.currentUser.getIdToken():null;
  let r;
  try{r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({action,payload})})}
  catch{throw Error('Não foi possível conectar ao backend. Verifique Render e CORS.')}
  let v;try{v=await r.json()}catch{throw Error('Resposta inválida do backend (HTTP '+r.status+').')}
  if(!r.ok)throw Error(v.error||'Erro HTTP '+r.status);return v;
}
const message=(msg,login=false)=>{(login?$('loginMsg'):$('notice')).textContent=msg||''};
const card=(label,value)=>`<div class="card"><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`;
const table=(headers,rows)=>`<table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')||`<tr><td colspan="${headers.length}" class="muted">Nenhum registro</td></tr>`}</tbody></table>`;
const cell=(...values)=>`<tr>${values.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`;
function nav(){
 const pages=role==='admin'?(selectedBranchId?['Dashboard','Contêineres','Produtos','Movimentações','Levantamentos','Auditoria','← Filiais']:['Dashboard','Filiais','Contêineres','Produtos','Movimentações','Levantamentos','Auditoria']):['Dashboard','Estoque','Cadastrar produto','Levantamento','Entrada / Saída','Histórico'];
 $('nav').innerHTML=pages.map(x=>`<button data-tab="${x}" class="${(x==='← Filiais'?!selectedBranchId:tab===x)?'active':''}">${x}</button>`).join('');
 $('nav').querySelectorAll('button').forEach(b=>b.onclick=()=>{const next=b.dataset.tab;if(role==='admin'&&selectedBranchId){if(next==='← Filiais'){selectedBranchId=null;tab='Filiais'}else tab=next}else tab=next;render()});
}
async function load(){data=await call(role==='admin'?'adminOverview':'viewerData');render()}
function render(){nav();$('heading').textContent=tab;$('context').textContent=role==='admin'?'Administração central':`${data.branch||''} • ${data.container?.name||''}`;$('who').textContent=role==='admin'?auth.currentUser?.email:'Acesso por código';const root=$('content');if(role==='admin')return renderAdmin(root);renderViewer(root)}
function renderViewer(root){
  const products=entries(data.products).sort((a,b)=>String(a.codigo??'').localeCompare(String(b.codigo??''),'pt-BR',{numeric:true,sensitivity:'base'}));
  if(tab==='Dashboard'){
    root.innerHTML=`<div class="cards">${card('Produtos',products.length)}${card('Unidades',products.reduce((a,p)=>a+Number(p.quantidade||0),0))}${card('Estoque baixo',products.filter(p=>Number(p.quantidade||0)<=Number(p.estoqueMinimo??-1)).length)}</div><div class="panel"><h2>Contêiner autorizado</h2><p>${esc(data.container?.codigo)} — ${esc(data.container?.name)}</p><p class="muted">Cadastre produtos, faça levantamentos e registre entradas ou saídas nas abas acima.</p></div>`;
    return;
  }

  if(tab==='Cadastrar produto'){
    root.innerHTML='<div class="panel"><h2>Cadastrar produto</h2><form id="createProduct"><label>Código<input name="codigo" maxlength="60" required></label><label>Nome<input name="nome" maxlength="120" required></label><label>Categoria<input name="categoria" maxlength="80"></label><label>Tamanho<input name="tamanho" maxlength="40"></label><label>Cor<input name="cor" maxlength="40"></label><label>Unidade<input name="unidade" maxlength="20" value="un"></label><label>Quantidade inicial<input name="quantidade" type="number" min="0" max="1000000" step="1" value="0" required></label><button>Cadastrar produto</button></form></div>';
    $('createProduct').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button');btn.disabled=true;try{await call('viewerCreateProduct',Object.fromEntries(new FormData(form)));await load();message('Produto cadastrado com sucesso.')}catch(err){message(err.message);btn.disabled=false}};return;
  }
  if(tab==='Levantamento'){
    root.innerHTML=`<div class="panel"><h2>Levantamento de estoque</h2><p class="muted">Informe a quantidade física encontrada. O saldo será atualizado e o histórico será registrado.</p><form id="countForm"><label>Produto<select name="productId" required><option value="">Selecione</option>${products.map(p=>`<option value="${esc(p.id)}">${esc(p.codigo)} — ${esc(p.nome||p.produto)} (saldo: ${esc(p.quantidade||0)})</option>`).join('')}</select></label><label>Quantidade contada<input name="quantity" type="number" min="0" max="1000000" step="1" required></label><button>Salvar levantamento</button></form></div>`;
    $('countForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button'),v=Object.fromEntries(new FormData(form));if(!confirm('Confirmar quantidade física de '+v.quantity+' unidade(s)?'))return;btn.disabled=true;try{await call('viewerCount',v);await load();message('Levantamento salvo e estoque atualizado.')}catch(err){message(err.message);btn.disabled=false}};return;
  }
  if(tab==='Entrada / Saída'){
    root.innerHTML=`<div class="panel"><h2>Registrar entrada ou saída</h2><p class="muted">Contêiner: ${esc(data.container?.name||'')} — ${esc(data.branch||'')}</p><form id="moveForm"><label>Produto<select name="productId" required><option value="">Selecione um EPI</option>${products.map(p=>`<option value="${esc(p.id)}">${esc(p.codigo||'')} — ${esc(p.nome||p.produto||p.id)} (estoque: ${esc(p.quantidade||0)})</option>`).join('')}</select></label><label>Operação<select name="type"><option value="entrada">Entrada — itens recebidos</option><option value="saida">Saída — itens retirados</option></select></label><label>Quantidade<input type="number" name="quantity" min="1" max="100000" step="1" required></label><label>Observação (opcional)<textarea name="note" maxlength="300" rows="2"></textarea></label><button type="submit">Confirmar movimentação</button></form><p class="muted">As movimentações ficam registradas sem identificação de funcionário. Quem souber o código do contêiner poderá alterar seu estoque.</p></div>`;
    $('moveForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button'),v=Object.fromEntries(new FormData(form));const prod=products.find(p=>p.id===v.productId);if(!prod)return message('Selecione um produto');if(v.type==='saida'&&Number(v.quantity)>Number(prod.quantidade||0))return message('Estoque insuficiente para esta saída');if(!confirm(`${v.type==='entrada'?'Adicionar':'Retirar'} ${v.quantity} unidade(s) de ${prod.nome||prod.produto||prod.codigo}?`))return;btn.disabled=true;try{await call('viewerMovement',{...v,requestId:crypto.randomUUID()});await load();message('Movimentação registrada com sucesso.')}catch(err){message(err.message);btn.disabled=false}};
    return;
  }
  if(tab==='Histórico'){
    const movements=entries(data.movements).sort((a,b)=>(b.at||0)-(a.at||0));
    root.innerHTML=`<div class="panel"><h2>Últimas movimentações deste contêiner</h2>${table(['Data','Produto','Operação','Quantidade','Saldo'],movements.map(m=>cell(new Date(m.at).toLocaleString('pt-BR'),products.find(p=>p.id===m.productId)?.nome||m.productId,m.type,m.quantity,m.after)))}</div>`;
    return;
  }
  if(tab==='Estoque'){
    root.innerHTML='<div class="panel"><h2>Estoque do contêiner</h2><div class="toolbar"><input id="search" placeholder="Pesquisar produto"><button id="exportExcel" type="button">Exportar Excel (.xlsx)</button></div><div class="stock-scroll"><div id="stockTable"></div></div><div id="stockEditor"></div></div>';
    $('exportExcel').onclick=()=>{if(!window.XLSX)return message('Não foi possível carregar o gerador Excel. Verifique sua conexão e atualize a página.');const records=products.map(p=>({'Código':String(p.codigo??''),'Produto':p.nome||p.produto||'','Categoria':p.categoria||'','Tamanho':p.tamanho||'','Cor':p.cor||'','Quantidade':Number(p.quantidade||0),'Unidade':p.unidade||'un'}));const ws=XLSX.utils.json_to_sheet(records,{header:['Código','Produto','Categoria','Tamanho','Cor','Quantidade','Unidade']});ws['!cols']=[{wch:14},{wch:30},{wch:22},{wch:14},{wch:18},{wch:16},{wch:12}];if(!records.length)XLSX.utils.sheet_add_aoa(ws,[['Código','Produto','Categoria','Tamanho','Cor','Quantidade','Unidade']],{origin:'A1'});const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'Estoque');const filename='WALP-Estoque-'+String(data.container?.codigo||'conteiner').replace(/[^a-zA-Z0-9_-]/g,'_')+'-'+new Date().toISOString().slice(0,10)+'.xlsx';XLSX.writeFile(wb,filename);message('Planilha Excel gerada com os produtos deste contêiner.');};
    const draw=()=>{const filtered=products.filter(p=>{const q=$('search').value.trim().toLocaleLowerCase('pt-BR');if(!q)return true;const code=String(p.codigo??'').toLocaleLowerCase('pt-BR');if(/^\d+$/.test(q))return code.replace(/^0+(?=\d)/,'')===q.replace(/^0+(?=\d)/,'');return [p.codigo,p.nome,p.produto,p.categoria,p.tamanho,p.cor].some(v=>String(v??'').toLocaleLowerCase('pt-BR').includes(q))});$('stockTable').innerHTML=table(['Código','Produto','Editar','Categoria','Tamanho','Cor','Quantidade','Unidade'],filtered.map(p=>`<tr><td>${esc(p.codigo)}</td><td>${esc(p.nome||p.produto)}</td><td><button type="button" class="secondary stock-edit-btn" data-edit-product="${esc(p.id)}">Editar</button></td>${[p.categoria,p.tamanho,p.cor,p.quantidade,p.unidade||'un'].map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`));$('stockTable').querySelectorAll('[data-edit-product]').forEach(btn=>btn.onclick=()=>{const p=products.find(x=>x.id===btn.dataset.editProduct);if(!p)return;const editor=$('stockEditor');editor.innerHTML=`<div class="panel"><h2>Editar produto</h2><form id="stockEditForm"><label>Código<input name="codigo" maxlength="60" required value="${esc(p.codigo)}"></label><label>Nome<input name="nome" maxlength="120" required value="${esc(p.nome||p.produto)}"></label><label>Categoria<input name="categoria" maxlength="80" value="${esc(p.categoria)}"></label><label>Tamanho<input name="tamanho" maxlength="40" value="${esc(p.tamanho)}"></label><label>Cor<input name="cor" maxlength="40" value="${esc(p.cor)}"></label><label>Unidade<input name="unidade" maxlength="20" value="${esc(p.unidade||'un')}"></label><p class="muted">Para corrigir a quantidade, use a aba Levantamento.</p><button type="submit">Salvar alterações</button><button type="button" class="secondary" id="cancelStockEdit">Cancelar</button></form></div>`;editor.scrollIntoView({behavior:'smooth',block:'start'});$('cancelStockEdit').onclick=()=>editor.innerHTML='';$('stockEditForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,save=form.querySelector('[type="submit"]');save.disabled=true;try{await call('viewerEditProduct',{productId:p.id,...Object.fromEntries(new FormData(form))});await load();message('Produto atualizado com sucesso.')}catch(err){message(err.message);save.disabled=false}}})};
    $('search').oninput=draw;draw();return;
  }
}
function renderAdmin(root){
 const branches=entries(data.branches),containers=entries(data.containers),products=entries(data.catalogo),movements=entries(data.movimentacoes),counts=entries(data.levantamentos),audit=entries(data.audit);
 const branchName=id=>{const b=branches.find(x=>x.id===id);return b?.nome||b?.codigo||id||'—'};
 const containerName=id=>{const c=containers.find(x=>x.id===id);return c?.nome||c?.codigo||id||'—'};
 const productName=id=>{const p=products.find(x=>x.id===id);return p?.nome||p?.produto||p?.codigo||id||'—'};
 const date=v=>v?new Date(Number(v)).toLocaleString('pt-BR'):'—';
 const showBranchList=()=>{
  $('heading').textContent='Filiais';
  root.innerHTML=`<div class="panel"><div class="admin-section-head"><div><h2>Filiais cadastradas</h2><p class="muted">Selecione uma filial para abrir seu painel completo.</p></div></div><div class="branch-list">${branches.map(b=>`<button type="button" class="branch-choice" data-branch="${esc(b.id)}"><span><strong>${esc(b.nome||b.codigo||b.id)}</strong><small>Código: ${esc(b.codigo||'—')} • ${b.active===false?'Inativa':'Ativa'}</small></span><span aria-hidden="true">›</span></button>`).join('')||'<p class="muted">Nenhuma filial cadastrada.</p>'}</div></div>`;
  root.querySelectorAll('[data-branch]').forEach(btn=>btn.onclick=()=>{selectedBranchId=btn.dataset.branch;tab='Dashboard';render()});
 };
 if(selectedBranchId){
  const branch=branches.find(b=>b.id===selectedBranchId);
  if(!branch){selectedBranchId=null;tab='Filiais';showBranchList();return}
  const branchContainers=containers.filter(c=>c.branchId===branch.id),containerIds=new Set(branchContainers.map(c=>c.id));
  const branchProducts=products.filter(p=>containerIds.has(p.containerId));
  const branchMovements=movements.filter(m=>m.branchId?m.branchId===branch.id:containerIds.has(m.containerId)).sort((a,b)=>(Number(b.at)||0)-(Number(a.at)||0));
  const branchCounts=counts.filter(c=>c.branchId?c.branchId===branch.id:containerIds.has(c.containerId)).sort((a,b)=>(Number(b.at)||0)-(Number(a.at)||0));
  const branchAudit=audit.filter(a=>containerIds.has(a.containerId)||a.detail?.branchId===branch.id||a.detail?.fromBranchId===branch.id||a.detail?.toBranchId===branch.id).sort((a,b)=>(Number(b.at)||0)-(Number(a.at)||0));
  const total=branchProducts.reduce((s,p)=>s+Number(p.quantidade||0),0);
  const stats=`<div class="cards branch-stats">${card('Contêineres',branchContainers.length)}${card('Produtos cadastrados',branchProducts.length)}${card('Unidades em estoque',total)}${card('Movimentações',branchMovements.length)}${card('Levantamentos',branchCounts.length)}</div>`;
  const back=`<div class="branch-workspace-head"><button type="button" class="secondary" id="backBranches">← Voltar às filiais</button><div><h2>${esc(branch.nome||branch.codigo||'Filial')}</h2><p class="muted">Código da filial: ${esc(branch.codigo||'—')}</p></div></div>`;
  const countTable=rows=>table(['Data e horário','Contêiner','Situação','Produtos contabilizados','Resultado'],rows.map(c=>{
    const lines=Object.entries(c.items||{}),qty=lines.length?lines.map(([id,v])=>`${productName(id)}: ${v.physical??v.after??'—'}`).join(' • '):(c.productId?`${productName(c.productId)}: ${c.after??'—'}`:'—');
    const result=lines.length?lines.reduce((s,[,v])=>s+Number(v.difference||0),0):c.before!==undefined&&c.after!==undefined?Number(c.after)-Number(c.before):'—';
    return cell(date(c.at),containerName(c.containerId),c.status||'—',qty,result);
  }));
  const movementTable=rows=>table(['Data e horário','Produto','Contêiner','Tipo','Quantidade','Responsável'],rows.map(m=>cell(date(m.at),productName(m.productId),containerName(m.containerId),m.type,m.quantity,m.matricula||m.employeeId||m.actor||'—')));
  const auditTable=rows=>table(['Data e horário','Usuário','Ação','Registro afetado','Detalhes disponíveis'],rows.map(a=>cell(date(a.at),a.actor||a.user||'—',a.action||'—',a.detail?.recordId||a.detail?.id||a.detail?.productId||a.containerId||'—',JSON.stringify(a.detail||{}))));
  $('heading').textContent=branch.nome||'Filial';
  $('context').textContent=`Filial selecionada • ${branch.codigo||branch.id}`;
  $('who').textContent=auth.currentUser?.email||'Administrador';
  let body='';
  if(tab==='Dashboard'){
   body=`${stats}<div class="panel"><h3>Contêineres da filial</h3>${table(['Contêiner','Código','Produtos','Unidades','Situação'],branchContainers.map(c=>cell(c.nome||c.codigo||c.id,c.codigo||'—',branchProducts.filter(p=>p.containerId===c.id).length,branchProducts.filter(p=>p.containerId===c.id).reduce((s,p)=>s+Number(p.quantidade||0),0),c.active===false?'Inativo':'Ativo')))}</div><div class="panel"><h3>Últimas movimentações</h3>${movementTable(branchMovements.slice(0,5))}</div><div class="panel"><h3>Últimos levantamentos</h3>${countTable(branchCounts.slice(0,5))}</div>`;
  }else if(tab==='Contêineres'){
   body=`<div class="panel"><div class="admin-section-head"><div><h3>Contêineres de ${esc(branch.nome||branch.codigo)}</h3><p class="muted">Cadastre, edite ou exclua contêineres desta filial. Registros vinculados são protegidos pelo backend.</p></div><button id="addBranchContainer">+ Adicionar contêiner</button></div><div class="admin-records">${branchContainers.map(c=>`<div class="admin-record"><div><strong>${esc(c.nome||c.codigo||c.id)}</strong><small>Código: ${esc(c.codigo||'—')} • ${branchProducts.filter(p=>p.containerId===c.id).length} produtos • ${c.active===false?'Inativo':'Ativo'}</small></div><div class="actions"><button class="secondary" data-edit-container="${esc(c.id)}">Editar</button><button class="danger" data-delete-container="${esc(c.id)}">Excluir</button></div></div>`).join('')||'<p class="muted">Nenhum contêiner nesta filial.</p>'}</div><div id="branchContainerEditor" hidden></div></div>`;
  }else if(tab==='Produtos'){
   body=`<div class="panel"><h3>Produtos da filial</h3><p class="muted">A lista considera somente produtos vinculados aos contêineres desta filial.</p><div class="toolbar"><input id="branchProductSearch" placeholder="Pesquisar nome, código, categoria ou cor"><select id="branchContainerFilter"><option value="">Todos os contêineres</option>${branchContainers.map(c=>`<option value="${esc(c.id)}">${esc(c.nome||c.codigo||c.id)}</option>`).join('')}</select></div><div id="branchProductsTable" class="branch-section-content"></div></div>`;
  }else if(tab==='Movimentações'){
   body=`<div class="panel"><h3>Movimentações da filial</h3><div class="toolbar"><input id="branchMovementSearch" placeholder="Pesquisar produto, contêiner ou tipo"></div><div id="branchMovementsTable" class="branch-section-content"></div></div>`;
  }else if(tab==='Levantamentos'){
   body=`<div class="panel"><h3>Histórico de levantamentos</h3>${countTable(branchCounts)}</div>`;
  }else if(tab==='Auditoria'){
   body=`<div class="panel"><h3>Auditoria da filial</h3><p class="muted">Somente eventos vinculados aos contêineres ou identificados com esta filial são exibidos. Nenhum evento é inventado.</p>${auditTable(branchAudit)}</div>`;
  }
  root.innerHTML=back+stats.replace(/^<div class="cards branch-stats">[\s\S]*?<\/div>/,'')+body;
  $('backBranches').onclick=()=>{selectedBranchId=null;tab='Filiais';render()};
  const editor=$('branchContainerEditor');
  const openContainerEditor=(item=null)=>{
   editor.hidden=false;
   editor.innerHTML=`<h3>${item?'Editar':'Novo'} contêiner</h3><form id="branchContainerForm"><label>Nome<input name="nome" maxlength="120" required value="${esc(item?.nome||'')}"></label><label>Código<input name="codigo" maxlength="60" required value="${esc(item?.codigo||'')}"></label><label>Situação<select name="active"><option value="true" ${item?.active!==false?'selected':''}>Ativo</option><option value="false" ${item?.active===false?'selected':''}>Inativo</option></select></label><button type="submit">Salvar contêiner</button></form>`;
   $('branchContainerForm').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,btn=form.querySelector('button');btn.disabled=true;const values=Object.fromEntries(new FormData(form));values.active=values.active==='true';values.branchId=branch.id;try{await call('adminSave',{collection:'containers',id:item?.id,data:values});await load();message(item?'Contêiner atualizado.':'Contêiner cadastrado.')}catch(err){message(err.message);btn.disabled=false}};
  };
  if($('addBranchContainer'))$('addBranchContainer').onclick=()=>openContainerEditor();
  root.querySelectorAll('[data-edit-container]').forEach(btn=>btn.onclick=()=>{const item=branchContainers.find(c=>c.id===btn.dataset.editContainer);if(item)openContainerEditor(item)});
  root.querySelectorAll('[data-delete-container]').forEach(btn=>btn.onclick=async()=>{const id=btn.dataset.deleteContainer;if(!confirm('Excluir este contêiner? O backend impedirá a exclusão se houver produtos, movimentações, levantamentos ou permissões vinculadas.'))return;btn.disabled=true;try{await call('adminDelete',{collection:'containers',id});await load();message('Contêiner excluído.')}catch(err){message(err.message);btn.disabled=false}});
  const drawProducts=()=>{const q=$('branchProductSearch')?.value.trim().toLocaleLowerCase('pt-BR')||'',cid=$('branchContainerFilter')?.value||'';const rows=branchProducts.filter(p=>(!cid||p.containerId===cid)&&[p.nome,p.produto,p.codigo,p.categoria,p.tamanho,p.cor].some(v=>String(v??'').toLocaleLowerCase('pt-BR').includes(q)));$('branchProductsTable').innerHTML=table(['Nome','Código','Categoria','Tamanho','Cor','Contêiner','Estoque atual','Estoque mínimo','Unidade'],rows.map(p=>cell(p.nome||p.produto,p.codigo,p.categoria,p.tamanho,p.cor,containerName(p.containerId),p.quantidade??0,p.estoqueMinimo??'—',p.unidade||'un')))};
  if($('branchProductSearch')){$('branchProductSearch').oninput=drawProducts;$('branchContainerFilter').onchange=drawProducts;drawProducts()}
  const drawMovements=()=>{const q=$('branchMovementSearch')?.value.trim().toLocaleLowerCase('pt-BR')||'',rows=branchMovements.filter(m=>[productName(m.productId),containerName(m.containerId),m.type,m.matricula,m.employeeId].some(v=>String(v??'').toLocaleLowerCase('pt-BR').includes(q)));$('branchMovementsTable').innerHTML=movementTable(rows)};
  if($('branchMovementSearch')){$('branchMovementSearch').oninput=drawMovements;drawMovements()}
  return;
 }
 if(tab==='Dashboard'||tab==='Filiais'){showBranchList();return}
 if(tab==='Auditoria'){root.innerHTML=`<div class="panel"><h2>Auditoria</h2>${table(['Data','Usuário','Ação','Contêiner'],audit.sort((a,b)=>(b.at||0)-(a.at||0)).map(a=>cell(date(a.at),a.actor,a.action,containerName(a.containerId))))}</div>`;return}
 if(tab==='Movimentações'){root.innerHTML=`<div class="panel">${table(['Data','Contêiner','Produto','Tipo','Quantidade'],movements.sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,200).map(m=>cell(date(m.at),containerName(m.containerId),productName(m.productId),m.type,m.quantity)))}</div>`;return}
 if(tab==='Levantamentos'){root.innerHTML=`<div class="panel">${table(['Data','Contêiner','Situação','Ação'],counts.sort((a,b)=>(b.at||0)-(a.at||0)).map(c=>`<tr>${[date(c.at),containerName(c.containerId),c.status].map(x=>`<td>${esc(x)}</td>`).join('')}<td>${c.status==='pending'? `<button data-approve="${esc(c.id)}">Marcar revisão</button>`:'—'}</td></tr>`))}</div>`;root.querySelectorAll('[data-approve]').forEach(b=>b.onclick=async()=>{try{await call('adminApproveCount',{id:b.dataset.approve});await load()}catch(e){message(e.message)}});return}
 const map={'Contêineres':['containers',containers,['nome','codigo','branchId','active']],'Produtos':['catalogo',products,['nome','codigo','categoria','tamanho','cor','containerId','estoqueMinimo','unidade']]};
 const [collection,items,fields]=map[tab]||[];if(!collection)return;
 const labels={nome:'Nome',codigo:'Identificação',branchId:'Filial',active:'Situação',containerId:'Contêiner',categoria:'Categoria',tamanho:'Tamanho',cor:'Cor',estoqueMinimo:'Estoque mínimo',unidade:'Unidade'};
 const manageable=collection==='containers',title=collection==='containers'?'contêiner':'produto';
 const fieldHtml=(item={})=>fields.map(f=>{const value=item[f]??'';if(f==='active')return `<label>Situação<select name="active"><option value="true" ${value!==false?'selected':''}>Ativo</option><option value="false" ${value===false?'selected':''}>Inativo</option></select></label>`;if(f==='branchId')return `<label>Filial<select name="branchId" required>${branches.map(b=>`<option value="${esc(b.id)}" ${b.id===value?'selected':''}>${esc(b.nome||b.codigo||b.id)}</option>`).join('')}</select></label>`;if(f==='containerId')return `<label>Contêiner<select name="containerId" required>${containers.map(c=>`<option value="${esc(c.id)}" ${c.id===value?'selected':''}>${esc(c.nome||c.codigo||c.id)}</option>`).join('')}</select></label>`;return `<label>${esc(labels[f]||f)}<input name="${f}" value="${esc(value)}"></label>`}).join('');
 root.innerHTML=`<div class="panel"><div class="admin-section-head"><h2>${tab}</h2>${manageable?'<button id="newGlobalRecord">+ Adicionar</button>':''}</div>${table(['Nome','ID',...fields],items.map(x=>cell(x.nome||x.codigo,x.id,...fields.map(f=>x[f]))))}<div id="globalEditor" hidden></div></div>`;
 if(manageable){const box=$('globalEditor'),open=(item=null)=>{box.hidden=false;box.innerHTML=`<form id="globalForm">${fieldHtml(item||{})}<button>Salvar</button></form>`;$('globalForm').onsubmit=async e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget));if('active'in values)values.active=values.active==='true';try{await call('adminSave',{collection,id:item?.id,data:values});await load()}catch(err){message(err.message)}}};$('newGlobalRecord').onclick=()=>open();root.querySelectorAll('[data-global-edit]').forEach(b=>b.onclick=()=>open(items.find(x=>x.id===b.dataset.globalEdit)))}
}
$('showAdmin').onclick=()=>{const open=$('adminLogin').hidden;$('adminLogin').hidden=!open;$('operatorLogin').hidden=open;$('showAdmin').textContent=open?'Voltar ao acesso do funcionário':'Acesso administrativo';message('',true)};
$('operatorLogin').onsubmit=async e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button');btn.disabled=true;try{const p=Object.fromEntries(new FormData(e.currentTarget));const {token}=await call('loginViewer',p);await signInWithCustomToken(auth,token)}catch(err){message(err.message,true)}finally{btn.disabled=false}};
$('adminLogin').onsubmit=async e=>{e.preventDefault();const btn=e.currentTarget.querySelector('button');btn.disabled=true;try{const p=Object.fromEntries(new FormData(e.currentTarget));await signInWithEmailAndPassword(auth,p.email,p.password)}catch(err){message('Credenciais administrativas inválidas',true)}finally{btn.disabled=false}};
$('logout').onclick=()=>signOut(auth);
onAuthStateChanged(auth,async user=>{if(!user){role=null;$('workspace').hidden=true;$('login').hidden=false;return}try{const token=await user.getIdTokenResult();role=token.claims.walpRole==='viewer'?'viewer':'admin';tab='Dashboard';selectedBranchId=null;await load();$('login').hidden=true;$('workspace').hidden=false;message('',true)}catch(err){message(err.message,true);await signOut(auth)}});
