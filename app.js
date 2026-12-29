const $ = id => document.getElementById(id)
const say = text => $('status').textContent = text
let groups, rows, worker
$('help').onclick = () => document.querySelector('dialog').showModal()
$('theme').onclick = () => document.documentElement.classList.toggle('dark')
$('choose').onclick = () => $('file').click()
$('file').onchange = () => read($('file').files[0])
$('demo').onclick = () => {
  const csv=['Arquivo;Formato;Link',...['itens.csv','leia-me.txt'].map(x=>[x,x.split('.')[1].toUpperCase(),new URL('exemplo/'+x,location.href).href].join(';'))]
  read(new File([csv.join('\n')],'Exemplo.csv'))
}
$('drop').ondragover = e => { e.preventDefault(); $('drop').classList.add('over') }
$('drop').ondragleave = () => $('drop').classList.remove('over')
$('drop').ondrop = e => {
  e.preventDefault()
  $('drop').classList.remove('over')
  read(e.dataTransfer.files[0])
}
function read(file) {
  if (!file || $('choose').disabled) return
  $('file').value=''
  if (!/\.(xlsx|xlsm|csv)$/i.test(file.name) || file.size > 1e7) return say('Escolha um XLSX, XLSM ou CSV de até 10 MB.')
  $('choose').disabled = $('demo').disabled = true
  say('Carregando Python e lendo a planilha…')
  const timer = setTimeout(()=>finish(null),90000)
  function finish(data) {
    clearTimeout(timer)
    worker?.terminate()
    $('choose').disabled = $('demo').disabled = false
    if (!data) return say('Não foi possível ler a planilha. Confira a conexão, o tamanho e se o arquivo tem senha.')
    groups = data
    $('sheet').replaceChildren()
    for(const [name,table] of Object.entries(groups)){
      table.cols=[...new Set(Object.values(table.dados).flatMap(row=>Object.keys(row)))].sort((a,b)=>a.length-b.length||a.localeCompare(b))
      table.lines=Object.keys(table.dados)
      for(const [col,links] of Object.entries(table.links)){
        for(const [line,url] of Object.entries(links)){
          try{
            const u=new URL(url)
            if(u.username||u.password||!['http:','https:'].includes(u.protocol)) delete links[line]
          }catch{delete links[line]}
        }
        if(!Object.keys(links).length) delete table.links[col]
      }
      $('sheet').add(new Option(name,name))
    }
    if(!$('sheet').length) return say('Nenhuma célula preenchida nas abas visíveis.')
    $('sheet').value=Object.keys(groups).find(k=>Object.keys(groups[k].links).length)||$('sheet').value
    $('start').hidden=true
    $('work').hidden=false
    $('name').textContent=file.name
    selectSheet()
  }
  worker = new Worker('worker.js?v=4')
  worker.onmessage = e=>finish(e.data)
  worker.onerror = ()=>finish(null)
  file.arrayBuffer().then(buffer=>worker.postMessage({buffer,csv:/\.csv$/i.test(file.name)},[buffer])).catch(()=>finish(null))
}
function clearZip(){
  const a=$('saveZip')
  if(a.href) URL.revokeObjectURL(a.href)
  a.removeAttribute('href')
  a.hidden=true
}
$('reset').onclick = ()=>{
  clearZip()
  $('start').after($('status'))
  $('start').hidden=false
  $('work').hidden=true
  $('list').replaceChildren()
  $('search').value=''
  lines=[]
  byUrl.clear();groups=rows=null
  say('')
}
function count(){
  const n=rows.filter(r=>r.checked).length
  $('count').textContent=n+' de '+rows.length+' selecionados'
  $('all').checked=n>0 && n===rows.length
  $('all').disabled=!rows.length
  $('all').indeterminate=n>0 && n<rows.length
  $('go').disabled=!n
  $('export').disabled=!n
}
$('export').onclick=()=>{
  const urls=rows.filter(r=>r.checked).map(r=>r.url)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([urls.join('\r\n')],{type:'text/plain'}))
  a.download='links.txt'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('all').onchange=()=>{rows.forEach(r=>r.checked=$('all').checked);draw();count()}
let page=0, lines=[], byUrl=new Map()
const pageSize=50
const current=()=>groups[$('sheet').value]
$('sheet').onchange=selectSheet
function selectSheet(){
  $('search').value=''
  $('group').replaceChildren()
  const table=current()
  for(const col of table.cols){
    if(table.links[col]) $('group').add(new Option('Coluna '+col,col))
  }
  if(!$('group').length) $('group').add(new Option('Sem links',''))
  render()
}
$('group').onchange=render
function render(){
  clearZip()
  $('result').append($('status'),$('manual'))
  $('progress').hidden=true
  const col=$('group').value
  byUrl.clear()
  for(const [line,url] of Object.entries(current().links[col]||{})){
    if(!byUrl.has(url)) byUrl.set(url,{cell:col+line,url,checked:true,status:'Pendente'})
  }
  filterRows()
}
const normalize=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
$('search').oninput=()=>{clearZip();filterRows()}
function filterRows(){
  const {dados,links,lines:allLines}=current()
  const col=$('group').value
  const query=normalize($('search').value.trim())
  lines=query?allLines.filter(i=>Object.values(dados[i]).some(v=>normalize(v).includes(query))):allLines
  const visible=new Map()
  for(const i of lines){
    const url=links[col]?.[i]
    if(url && !visible.has(url)){
      const task=byUrl.get(url)
      task.cell=col+i
      visible.set(url,task)
    }
  }
  rows=[...visible.values()]
  $('matches').textContent=lines.length+' de '+allLines.length+' linhas'+(query?' · Só os resultados entram no download':'')
  say(!lines.length?'Nenhuma linha encontrada.':!col?'Esta aba não contém links HTTP ou HTTPS válidos.':!rows.length?'Nenhum link nesta coluna para a pesquisa.':'')
  $('progress').hidden=true
  page=0
  draw()
  count()
}
$('prev').onclick=()=>{page--;draw()}
$('next').onclick=()=>{page++;draw()}
function draw(){
  for(const task of rows) task.label=null
  const {cols,dados,links}=current()
  const col=$('group').value
  const table=document.createElement('table')
  const head=table.createTHead().insertRow()
  for(const title of ['Linha','Download',...cols]){
    const th=document.createElement('th')
    th.textContent=title
    th.scope='col'
    if(title===col) th.className='active'
    head.append(th)
  }
  const body=table.createTBody()
  for(const line of lines.slice(page*pageSize,(page+1)*pageSize)){
    const tr=body.insertRow()
    tr.insertCell().textContent=line
    const state=tr.insertCell()
    const task=byUrl.get(links[col]?.[line])
    if(task){
      if(task.cell===col+line){
        const box=document.createElement('input')
        box.type='checkbox'
        box.checked=task.checked
        box.setAttribute('aria-label','Incluir '+task.cell)
        box.onchange=()=>{task.checked=box.checked;count()}
        const label=document.createElement('span')
        label.textContent=task.status
        task.label=label
        state.append(box,label)
      }else state.textContent='Repetido em '+task.cell
    }
    for(const key of cols){
      const td=tr.insertCell()
      if(key===col) td.className='active'
      const value=dados[line][key]||''
      const url=links[key]?.[line]
      if(!url){td.textContent=value;continue}
      const a=document.createElement('a')
      a.href=a.title=url
      a.textContent=value.startsWith('=')?url:value
      a.target='_blank'
      a.rel='noopener noreferrer'
      td.append(a)
      if(a.textContent!==url) td.append(document.createElement('br'),new URL(url).hostname)
    }
  }
  $('list').replaceChildren(table)
  $('list').scrollTop=0
  $('pages').hidden=lines.length<=pageSize
  $('prev').disabled=page===0
  $('next').disabled=(page+1)*pageSize>=lines.length
  $('page').textContent=(page+1)+' / '+Math.ceil(lines.length/pageSize)
}
function update(r,value){
  r.status=value
  if(r.label) r.label.textContent=value
}
$('go').onclick=async()=>{
  clearZip()
  const tasks=rows.filter(r=>r.checked)
  const controls=document.querySelectorAll('#work input,#work select,#work button')
  controls.forEach(c=>c.disabled=true)
  const progress=$('progress')
  progress.hidden=false
  progress.max=tasks.length
  progress.value=0
  say('Baixando arquivos… Cada link pode levar até 60 segundos.')
  const files=Object.create(null)
  let total=0, index=0
  async function next(){
    while(index<tasks.length){
      const r=tasks[index++]
      update(r,'Baixando…')
      let size=0, reader
      try{
        const response=await fetch(r.url,{credentials:'omit',signal:AbortSignal.timeout(60000)})
        if(response.status!==200) throw 'HTTP '+response.status
        if(/html/i.test(response.headers.get('content-type'))) throw 'Página web'
        reader=response.body.getReader()
        const chunks=[]
        while(true){
          const {done,value}=await reader.read()
          if(done) break
          if(total+value.length>150000000) throw 'Limite de 150 MB'
          total+=value.length
          size+=value.length
          chunks.push(value)
          update(r,Math.ceil(size/1024)+' KB')
        }
        if(!size) throw 'Arquivo vazio'
        let name=new URL(response.url).pathname.split('/').pop()||'arquivo'
        const disposition=response.headers.get('content-disposition')||''
        name=disposition.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i)?.[1]||name
        try{name=decodeURIComponent(name)}catch{}
        name=name.replace(/[^\p{L}\p{N}_. -]/gu,'_').slice(-130)
        files[r.cell+'-'+name]=new Uint8Array(await new Blob(chunks).arrayBuffer())
        update(r,'Incluído')
      }catch(err){
        total-=size
        reader?.cancel().catch(()=>{})
        update(r,typeof err==='string'?err:err.name==='TimeoutError'?'Tempo esgotado':'Falha de acesso')
      }
      progress.value++
      say(progress.value===tasks.length?'Montando ZIP…':progress.value+' de '+tasks.length+' processados. Aguardando os próximos arquivos…')
    }
  }
  try{
    await Promise.all([next(),next(),next()])
    const n=Object.keys(files).length
    if(!n) return say('Nenhum arquivo baixado. Abra um link da lista para conferir se ele exige login ou se o site impede o download automático.')
    const a=$('saveZip')
    a.href=URL.createObjectURL(new Blob([fflate.zipSync(files,{level:0})],{type:'application/zip'}))
    a.hidden=false
    a.click()
    say(n+' de '+tasks.length+' no ZIP.'+(n<tasks.length?' As falhas ficaram selecionadas para nova tentativa.':''))
    for(const r of tasks) if(r.status==='Incluído') r.checked=false
  }catch{ say('Falha ao gerar o ZIP. Tente selecionar menos arquivos.') }
  finally{controls.forEach(c=>c.disabled=false);draw();count()}
}
