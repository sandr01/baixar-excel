const $ = id => document.getElementById(id)
const say = text => $('status').textContent = text
let groups, rows, worker
$('help').onclick = () => document.querySelector('dialog').showModal()
$('theme').onclick = () => document.documentElement.classList.toggle('dark')
$('choose').onclick = () => $('file').click()
$('file').onchange = () => read($('file').files[0])
$('demo').onclick = () => read(new File([['itens.csv','leia-me.txt'].map(x=>new URL('exemplo/'+x, location.href).href).join('\n')], 'Exemplo.csv'))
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
    $('group').replaceChildren()
    for(const [k,v] of Object.entries(groups)){
      for(const url of Object.keys(v)){
        try {
          const u = new URL(url)
          if (u.username || u.password) delete v[url]
        } catch { delete v[url] }
      }
      const n = Object.keys(v).length
      if(n) $('group').add(new Option(k+' ('+n+')', k))
    }
    if (!$('group').length) return say('Nenhum link HTTP ou HTTPS encontrado nas abas visíveis.')
    $('start').hidden=true
    $('work').hidden=false
    $('name').textContent=file.name
    render()
  }
  worker = new Worker('worker.js')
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
  groups=rows=null
  say('')
}
function count(){
  const n=rows.filter(r=>r.box.checked).length
  $('count').textContent=n+' de '+rows.length+' selecionados'
  $('all').checked=n===rows.length
  $('all').indeterminate=n>0 && n<rows.length
  $('go').disabled=!n
  $('export').disabled=!n
}
$('export').onclick=()=>{
  const urls=rows.filter(r=>r.box.checked).map(r=>r.url)
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([urls.join('\r\n')],{type:'text/plain'}))
  a.download='links.txt'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('all').onchange=()=>{rows.forEach(r=>r.box.checked=$('all').checked);count()}
$('group').onchange=render
function render(){
  clearZip()
  $('result').append($('status'),$('manual'))
  say('')
  $('progress').hidden=true
  $('list').replaceChildren()
  rows=Object.entries(groups[$('group').value]).map(([url,cell])=>{
    const row=document.createElement('div'), box=document.createElement('input')
    const a=document.createElement('a'), status=document.createElement('span')
    row.className='row'
    box.type='checkbox'
    box.checked=true
    box.setAttribute('aria-label','Incluir '+cell)
    box.onchange=count
    a.href=url
    a.textContent=a.title=new URL(url).href
    a.target='_blank'
    a.rel='noopener noreferrer'
    status.textContent='Pendente'
    row.append(box,cell,a,status)
    $('list').append(row)
    return {box,url,status,cell}
  })
  count()
}
$('go').onclick=async()=>{
  clearZip()
  const tasks=rows.filter(r=>r.box.checked)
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
      r.status.textContent='Baixando…'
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
          r.status.textContent=Math.ceil(size/1024)+' KB'
        }
        if(!size) throw 'Arquivo vazio'
        let name=new URL(response.url).pathname.split('/').pop()||'arquivo'
        const disposition=response.headers.get('content-disposition')||''
        name=disposition.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i)?.[1]||name
        try{name=decodeURIComponent(name)}catch{}
        name=name.replace(/[^\p{L}\p{N}_. -]/gu,'_').slice(-130)
        files[r.cell+'-'+name]=new Uint8Array(await new Blob(chunks).arrayBuffer())
        r.status.textContent='Incluído'
      }catch(err){
        total-=size
        reader?.cancel().catch(()=>{})
        r.status.textContent=typeof err==='string'?err:err.name==='TimeoutError'?'Tempo esgotado':'Falha de acesso'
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
    for(const r of tasks) if(r.status.textContent==='Incluído') r.box.checked=false
  }catch{ say('Falha ao gerar o ZIP. Tente selecionar menos arquivos.') }
  finally{controls.forEach(c=>c.disabled=false);count()}
}
