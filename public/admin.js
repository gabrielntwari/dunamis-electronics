const cats=['All products','Phones','Computers','Pods','Wearables','Tablets','Chargers','Speakers','Cases & pochettes','Headsets','Screen protectors','TVs','Stands','Power banks']
const money=n=>n.toLocaleString('en-US')+' RWF'
function cover(i){return data[i]?.cover||'/'+P[i][0]+'.webp'}
function remaining(i){
 const vs=variants(data[i])
 return vs.length?vs.reduce((n,t)=>n+Math.max(0,t.stock-(live.held[i+':'+t.sku]||0)),0):available(i,{})
}
function stockLabel(i){
 const n=remaining(i)
 return n===Infinity?'Confirm stock':n+' available'+(n?'':' · Sold out')
}
function inventory(i,p,v){
 const form=document.getElementById('editor'),fields=form.elements
 const sync=()=>{
  const vs=variants({variants:fields.variants.value})
  fields.stock.readOnly=!!vs.length
  if(vs.length)fields.stock.value=vs.reduce((n,t)=>n+t.stock,0)
 }
 fields.variants.oninput=sync;sync()
 const gallery=form.querySelector('#gallery'),upload=form.querySelector('#upload'),save=form.querySelector('.black')
 const urls=()=>fields.photos.value.split('\n').map(s=>s.trim()).filter(s=>/^https:\/\/|^\/[^/]/.test(s))
 function draw(){
  const id=fields.image?.value||p[0],fallback='/'+id+'.webp'
  const all=unique([fallback,...(pictures[id]||[]),...urls()])
  if(!all.includes(fields.cover.value))fields.cover.value=''
  gallery.replaceChildren(...all.map(url=>{
   const b=document.createElement('button'),img=new Image()
   b.type='button';img.referrerPolicy='no-referrer';img.src=url
   const current=url===(fields.cover.value||fallback)
   b.setAttribute('aria-pressed',current);b.append(img,current?'Main':'Select')
   b.onclick=()=>{fields.cover.value=url===fallback?'':url;draw()}
   return b
  }))
 }
 fields.cover.value=v.cover||'';fields.photos.oninput=draw
 if(fields.image)fields.image.onchange=draw
 draw()
 upload.onchange=async()=>{
  save.disabled=upload.disabled=true
  const status=form.querySelector('#photoStatus')
  try{
   for(const file of upload.files){
    status.textContent='Uploading…'
    if(file.size>20000000)throw Error('Choose files under 20 MB.')
    const img=await createImageBitmap(file),canvas=document.createElement('canvas')
    const scale=Math.min(1,1400/Math.max(img.width,img.height))
    canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);img.close()
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.85))
    if(!blob||blob.size>3000000)throw Error('Try a smaller photo.')
    const r=await fetch('/catalog?photo=new',{method:'PUT',headers:{Authorization:'Bearer '+key},body:blob})
    if(!r.ok)throw Error('Upload failed. Check your login and retry.')
    const {url}=await r.json()
    fields.photos.value=[...urls(),url].join('\n')
    if(!fields.cover.value)fields.cover.value=url
    draw()
   }
   status.textContent='Uploaded. Choose a main photo and save to publish.'
  }catch(e){status.textContent=e.message}
  finally{save.disabled=upload.disabled=false;upload.value=''}
 }
}
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const unique=a=>[...new Set(a)]
const list=s=>s.split(',').map(v=>v.trim()).filter(Boolean)
let catalogVersion='empty',data={},key='',ready=false
const active=i=>!!P[i]&&cache.states[i]!=='archived'
async function admin(i=P.findIndex((p,j)=>active(j))){
 if(i===-1)i=P.length
 if(i!==P.length&&!active(i))return

 if(!ready)return alert('Catalog unavailable')
 let v=data[i]||{},p=P[i]||['101','',0,1]
 paint('<button onclick="goToPage(&quot;stock&quot;)">← Products</button><h2>'+(P[i]?'Edit product':'Add product')+'</h2><form id=editor>Name<input required name=title maxlength=90>Price in RWF<input name=price type=number min=1 required>Total units including past sales<input name=stock type=number min=0 required><p>Available now · '+(P[i]?stockLabel(i):"New product")+'</p><details id=photoPanel><summary>Product photos</summary><input type=hidden name=cover><input type=file multiple accept="image/*" id=upload><small id=photoStatus role=status>Choose a thumbnail for the main photo.</small><div id=gallery></div></details>Condition<select name=condition><option value="">Unspecified</option><option>New</option><option>Used</option><option>Refurbished</option></select><details id=optionsPanel><summary>Variants & specifications</summary>Variant inventory · one per line<textarea rows=4 name=variants placeholder="Black | 8 | 128 | 450000 | 3 | https://…"></textarea><p>Color | RAM GB | storage GB | RWF | stock | optional photo URL. Leave RAM and storage blank for accessories. Stock counts include confirmed sales. Leave variants empty to use base pricing.</p>Gallery URLs (HTTPS, one per line)<textarea name=photos></textarea>Warranty<input name=warranty maxlength=120 placeholder="Enter coverage if offered">Specifications<textarea name=specs></textarea>Colors (comma-separated)<input name=color maxlength=240 placeholder="Black, Blue, White">RAM/storage pairs in GB (phones, tablets, computers)<input name=pairs maxlength=280 placeholder="4/64, 6/128, 8/256">Extra options, one group per line<textarea name=choices rows=4 maxlength=600 placeholder="Power: 20 W, 30 W&#10;Plug: EU, UK"></textarea></details>'+(i>=base?'Category<select name=cat>'+cats.map((c,j)=>j?'<option value="'+j+'">'+c+'</option>':'').join('')+'</select>Phone brand<select name=brand><option></option>'+brandsList.map(b=>'<option>'+b+'</option>').join('')+'</select>Storage (GB)<input type=number min=0 name=storage>Use photo from<select name=image>'+P.slice(0,base).map((a,j)=>!active(j)?'':'<option value="'+a[0]+'">'+a[1]+'</option>').join('')+'</select>':'')+'<button class=black>Save to store</button></form>')
 for(let [k,val] of Object.entries({title:p[1],variants:v.variants||'',photos:v.photos||'',specs:v.specs||'',warranty:v.warranty||'',price:p[2],stock:v.stock??'',condition:v.condition||'',color:v.color||'',pairs:v.pairs||'',choices:v.choices||'',cat:p[3],brand:p[5]||'',image:p[0],storage:p[6]||0}))if(editor.elements[k])editor.elements[k].value=val
 if(v.variants)optionsPanel.open=true
 inventory(i,p,v)
 editor.onsubmit=async e=>{e.preventDefault();if(editor.querySelector("#upload").disabled)return;let entry=Object.fromEntries(new FormData(editor));for(let k of ['price','stock','cat','storage'])if(k in entry)entry[k]=+entry[k]
 let vs=variants(entry),computer=[1,2,5].includes(entry.cat||p[3])
 if(vs.some(t=>!t.color||!Number.isSafeInteger(t.price)||t.price<1||!Number.isSafeInteger(t.stock)||t.stock<0||(computer?!(+t.r>0&&+t.s>0):!!(t.r||t.s))||t.url&&!t.url.startsWith('https://'))||new Set(vs.map(t=>t.sku)).size!==vs.length)return alert('Check each unique variant, price, stock and optional photo.')
 if(vs.length){entry.price=Math.min(...vs.map(t=>t.price));entry.stock=vs.reduce((n,t)=>n+t.stock,0);entry.color=unique(vs.map(t=>t.color)).join(', ')}
 entry.pairs=entry.pairs.trim();entry.choices=entry.choices.trim()
 if(entry.pairs&&!/^\d+(?:\.\d+)?\/\d+(?:,\s*\d+(?:\.\d+)?\/\d+)*$/.test(entry.pairs))return alert('Use RAM/storage pairs like 4/64, 6/128')
 if(entry.color&&!list(entry.color).length)return alert('Enter a color')
 if(entry.choices&&entry.choices.split('\n').some(l=>!/^[- A-Za-z0-9]+:[^:]+$/.test(l)||!list(l.split(':')[1]).length))return alert('Enter one option per line, like Power: 20 W, 30 W')
 if(/[<>&"']/u.test(entry.title+entry.color)||!entry.title.trim())return alert('Use plain text without quotes, angle brackets or ampersands.')
 let r=await fetch('/catalog',{method:'PUT',headers:{'X-Catalog-Version':catalogVersion,Authorization:'Bearer '+key},body:JSON.stringify({...data,[i]:entry})});if(!r.ok)return alert('Save failed. Reload and retry.');await reloadData();location.hash='stock';navigate()}
}
async function orders(){
 let all=(await (await fetch('/orders',{headers:{Authorization:'Bearer '+key}})).json())
 paint('<h2>Order log</h2><p>Record confirmed SMS and WhatsApp orders here.</p><form id=orderForm><input required maxlength=120 name=summary placeholder="Reference, items and total"><button class=black>Add order</button></form><div id=log></div><button onclick="admin()">Back to products</button>')
 async function save(){let r=await fetch('/orders',{method:'PUT',headers:{Authorization:'Bearer '+key},body:JSON.stringify(all)});if(r.ok)orders();else alert('Save failed')}
 orderForm.onsubmit=e=>{e.preventDefault();all.unshift({text:orderForm.elements.summary.value,status:'Pending'});save()}
 all.forEach(o=>{let row=document.createElement('div');row.className='row';row.textContent=o.text;let sel=document.createElement('select');for(let t of ['Pending','Paid','Delivered','Cancelled'])sel.add(new Option(t,t));sel.value=o.status;sel.onchange=()=>{o.status=sel.value;save()};row.append(sel);log.append(row)})
}
const regions={Kigali:'Gasabo,Kicukiro,Nyarugenge',Eastern:'Bugesera,Gatsibo,Kayonza,Kirehe,Ngoma,Nyagatare,Rwamagana',Western:'Karongi,Ngororero,Nyabihu,Nyamasheke,Rubavu,Rusizi,Rutsiro',Northern:'Burera,Gakenke,Gicumbi,Musanze,Rulindo',Southern:'Gisagara,Huye,Kamonyi,Muhanga,Nyamagabe,Nyanza,Nyaruguru,Ruhango'}
const stages=['Pending','Confirmed','Shipped','Delivered','Cancelled']
const normSize=x=>String(x||'').replace(/\s*GB$/i,'').replace(/^(\d+)\s*TB$/i,(_,n)=>String(+n*1024))
function variants(a){
 return (a?.variants||'').split('\n').filter(s=>s.trim()).map(l=>{
 let [color,r,s,p,n,url]=l.split('|').map(x=>x.trim())
 return {color,r:normSize(r),s:normSize(s),price:+p,stock:+n,url,sku:[color,normSize(r),normSize(s)].join('|')}
 })
}
function offer(a,v,price){
 const choices=variants(a)
 if(choices.length)return choices.find(t=>t.color===v.Color&&t.r===normSize(v.RAM)&&t.s===normSize(v.Storage))
 return {sku:'',price:a?.price??price,stock:a?.stock}
}
function reserved(orders){
 let held={}
 for(let o of orders)if(!['Pending','Cancelled'].includes(o.status))for(let l of o.lines){let k=l.i+':'+l.sku;held[k]=(held[k]||0)+l.qty}
 return held
}
function available(i,v){
 let t=offer(data[i],v,P[i][2])
 if(!t)return 0
 return t.stock==null?Infinity:Math.max(0,t.stock-(live.held[i+':'+t.sku]||0))
}
function totals(q){return '<div class=item>Items · '+money(q.subtotal)+'<br>Delivery · '+(q.fee==null?'Quote required':money(q.fee))+'<br>Discount · −'+money(q.discount)+'<h3>'+(q.paid?'Paid total':'Estimated total')+' · '+money(q.total)+'</h3></div>'}
function orderLines(o){return o.lines.map(l=>'<p>'+l.qty+' × '+esc(l.title)+' · '+money(l.price*l.qty)+'<br>'+esc(Object.entries(l.v).map(([a,b])=>a+' '+b).join(', '))+'</p>').join('')}
function delivery(o){return esc([o.region,o.district,o.address].filter(Boolean).join(' · '))}
let stockFilters={query:'',filter:0,page:0,category:0}
async function management(){
 const x=cache
 live.held=x.held||reserved(x.orders)
 const rows=P.map((p,i)=>({i,title:p[1],bought:0,sold:0,held:0,left:active(i)?remaining(i):0}))

 for(const t of x.ledger){if(rows[t.i])rows[t.i].bought+=t.qty}
 for(const o of x.orders){
  if(['Pending','Cancelled'].includes(o.status))continue

  for(const l of o.lines)if(rows[l.i])rows[l.i][o.paid?'sold':'held']+=l.qty
 }
 paint(`<div class=row><h2>Products & stock</h2><button class=black ${cache.cashier?"hidden":""} onclick="admin(P.length)">+ Add product</button></div>
 <div class=filters><input id=lookup type=search placeholder="Search products">
 <select id=stockCategory aria-label="Product category"><option value="0">All categories</option>${cats.slice(1).map((name,j)=>'<option value="'+(j+1)+'">'+esc(name)+'</option>').join('')}</select>
 <select id=stockView aria-label="Stock status"><option>Active inventory</option><option>Paid sales</option><option>Purchased</option><option>Low stock (0–3)</option><option>Uncounted</option><option>Hidden</option><option>Archived</option></select></div>
 <div id=stockRows></div><div class=tools><button id=prevStock>Previous</button><small id=pageStock></small><button id=nextStock>Next</button></div>`)
 lookup.value=stockFilters.query
 stockView.selectedIndex=stockFilters.filter
 stockCategory.value=stockFilters.category
 let page=stockFilters.page
 function draw(){
  const category=Number(stockCategory.value)
  const list=rows.filter(r=>(!category||Number(P[r.i][3])===category)&&r.title.toLowerCase().includes(lookup.value.toLowerCase())&&(stockView.selectedIndex===6?!active(r.i):active(r.i)&&[true,r.sold,r.bought,r.left<=3,!isFinite(r.left),cache.states[r.i]==='hidden'][stockView.selectedIndex]))
  page=Math.min(page,Math.max(0,Math.ceil(list.length/6)-1))
  stockFilters={category,page,query:lookup.value,filter:stockView.selectedIndex}
  stockRows.innerHTML=list.slice(page*6,page*6+6).map(r=>{
   const i=r.i,counted=isFinite(r.left)
   return `<div class="item productRow"><div class=productInfo><img class=thumb alt="" src="${esc(cover(i))}"><div><strong>${esc(r.title)}</strong>
   <div>${money(P[i][2])} · ${active(i)?stockLabel(i):'Archived'} ${cache.states[i]==='hidden'?'· Hidden':''}</div></div></div>
   <div class=tools>
   ${active(i)?`${counted&&r.left>0?'<button class=black onclick="receive('+i+',true)">Sell</button>':''}
   <button ${x.cashier?"hidden":""} onclick="receive(${i})">${counted?'Restock':'Set stock'}</button>
   <button ${x.cashier?"hidden":""} onclick="admin(${i})">Edit</button>`:''}
   <details ${x.cashier?"hidden":""}><summary>More</summary><p>Bought ${r.bought} · Sold ${r.sold} · Reserved ${r.held}</p>${stateButtons(i)}</details>
   </div></div>`
  }).join('')||'No matches'
  prevStock.disabled=!page;nextStock.disabled=(page+1)*6>=list.length
  pageStock.textContent=list.length?'Page '+(page+1)+' of '+Math.ceil(list.length/6):''
 }
 lookup.oninput=stockCategory.onchange=stockView.onchange=()=>{page=0;draw()}
 prevStock.onclick=()=>{page--;draw()};nextStock.onclick=()=>{page++;draw()};draw()
}
function openingCount(i){
 paint(`<h2>Set stock</h2><form id=countForm><strong>${esc(P[i][1])}</strong><p>How many units are available now?</p>
 <input type=number name=qty min=0 required><button class=black>Save stock</button></form><button onclick="management()">Cancel</button>`)
 countForm.onsubmit=async e=>{
  e.preventDefault()
  const [image,title,price,cat]=P[i]
  const stock=+e.target.elements.qty.value+(live.held[i+':']||0)
  const entry={image,title,price,cat,...data[i],stock}
  const r=await fetch('/catalog',{method:'PUT',headers:{'X-Catalog-Version':catalogVersion,Authorization:'Bearer '+key},body:JSON.stringify({...data,[i]:entry})})
  if(!r.ok)return alert('Could not save. Refresh inventory and retry.')
  await reloadData();management()
 }
}
function receive(i,sale=false){
 if(!isFinite(remaining(i)))return openingCount(i)
 const vs=variants(data[i]),ref=crypto.randomUUID()
 paint(`<h2>${sale?'Paid walk-in sale':'Record purchase'}</h2><p>${esc(P[i][1])}</p>
 <form id=receiveForm><div ${vs.length?'':'hidden'}>Variant<select name=sku>${vs.map(v=>'<option>'+esc(v.sku)+'</option>').join('')||'<option value="">Standard</option>'}</select></div>
 Units ${sale?'sold':'received'}<input name=qty type=number required value=1 min=1 max=100000>
 ${sale?'Sale price':'Cost'} per unit in RWF<input name=cost type=number required min="${sale?1:0}">
 ${sale?'':'Supplier or reference<input name=supplier maxlength=100>'}
 <button class=black>${sale?'Record payment & deduct stock':'Add to stock'}</button></form><button onclick="goToPage(&quot;stock&quot;)">Back</button>`)
 if(sale){
  const f=receiveForm.elements
  f.sku.onchange=()=>{f.cost.value=vs.find(t=>t.sku===f.sku.value)?.price??P[i][2]}
  f.sku.onchange()
  f.cost.readOnly=!!cache.cashier
 }
 receiveForm.onsubmit=async e=>{
  e.preventDefault()
  const btn=e.target.querySelector('button'),b=Object.fromEntries(new FormData(e.target))
  btn.disabled=true
  if(await api(sale?'counter':'purchase',{...b,i,ref,qty:+b.qty,cost:+b.cost})){
   await reloadData();location.hash='stock';navigate()
  }else btn.disabled=false
 }
}
async function dashboard(config=false){
 let x=cache
 adminOrders=x.orders
 const paid=x.orders.filter(o=>o.paid&&o.status!=='Cancelled'),sold=reserved(x.orders),popular={},low=[]
 for(let o of paid)for(let l of o.lines)popular[l.title]=(popular[l.title]||0)+l.qty
 for(let [i,a] of Object.entries(data))for(let v of (variants(a).length?variants(a):[{stock:a.stock,sku:''}])){let n=v.stock-(sold[i+':'+v.sku]||0);if(n<=3)low.push(esc(a.title+' '+v.sku+' · '+n))}
 paint(`<h2>Orders & payments</h2><button onclick="goToPage(&quot;stock&quot;)">Shop management</button><h3>${money(paid.reduce((s,o)=>s+o.total,0))} paid orders</h3><p>${x.orders.length} orders · ${paid.length} paid</p><details><summary>Top sellers</summary>${Object.entries(popular).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,n])=>esc(k)+' × '+n).join('<br>')||'No paid sales'}</details><details><summary>Low stock (${low.length})</summary>${low.join('<br>')}</details><details><summary>Delivery & discounts</summary><form id=prefs>${Object.keys(regions).map(k=>k+'<input placeholder="Quote required" type=number min=0 name="'+k+'" value="'+(x.settings.fees[k]??'')+'">').join('')}Discount codes and percentages<textarea name=coupons placeholder="WELCOME 10">${esc(Object.entries(x.settings.codes).map(a=>a.join(' ')).join('\n'))}</textarea><button class=black>Save settings</button></form></details><button onclick="admin()">Edit catalog</button> <button onclick="orders()">Manual order log</button><h3>Order requests</h3><p>Confirm stock and price with the buyer. Confirmed orders reduce inventory. Mark paid only after checking MoMo.</p>${x.orders.map((o,j)=>`<details><summary>${o.status} · ${esc(o.name)} · ${money(o.total)}</summary>${o.date.slice(0,10)}<p>${esc(o.phone)} · ${delivery(o)}</p>${orderLines(o)}${totals(o)}${o.cashier?'<p>Cashier · '+esc(o.cashier)+'</p>':''}<button onclick="printOrder(${j})">Print / Save PDF</button><form onsubmit="event.preventDefault();updateOrder(this,${j})">Delivery charge (RWF)<input name=finalFee type=number min=0 placeholder="Quote required" value="${o.fee??''}"><select name=stage>${stages.map(s=>'<option '+(o.status===s?'selected':'')+'>'+s+'</option>').join('')}</select><select name=payment><option>Unpaid</option><option ${o.paid?'selected':''}>Paid</option></select><button class=black>Update order</button></form><button style="color:#b42318" onclick="removeSale(${j})">Remove transaction</button></details>`).join('')||'No orders yet.'}`)

 if(config){
  const form=document.getElementById('prefs')
  panel.replaceChildren(form)
  form.insertAdjacentHTML('beforebegin','<h2>Delivery fees & discounts</h2><p>Enter delivery fees in RWF. Leave blank to quote individually.</p>')
 }
 prefs.onsubmit=async e=>{e.preventDefault();let fees={},codes={}
 for(let [k,v] of new FormData(prefs)){if(k==='coupons'){for(let l of v.trim().split('\n').filter(Boolean)){let m=l.trim().match(/^([A-Za-z0-9_-]+) +(\d+)$/);if(!m)return alert('Use CODE 10 per line');codes[m[1].toUpperCase()]=+m[2]}}else if(v)fees[k]=+v}
 if(await api('settings',{fees,codes})){cache.settings={fees,codes};alert('Settings saved')}}
}
async function removeSale(j){
 const o=adminOrders[j]
 if(!o||cache.cashier)return
 const items=o.lines.map(l=>l.qty+' × '+l.title).join(', ')
 const effect=['Pending','Cancelled'].includes(o.status)?'Stock will stay unchanged.':'The items will return to available stock.'
 if(!confirm('Remove this transaction?\\n'+o.name+' · '+money(o.total)+' · '+new Date(o.date).toLocaleString()+'\\n'+items+'\\n\\n'+effect+' This removes it from sales reports. No money will be refunded.'+(o.owner?' The customer will see a cancelled order.':'')))return
 if(await api('voidSale',{status:o.status,paid:o.paid,total:o.total},o.id)){
  await reloadData()
  navigate()
 }
}
async function updateOrder(f,j){if(await api('status',{fee:f.elements.finalFee.value,status:f.elements.stage.value,paid:f.elements.payment.value==='Paid'},adminOrders[j].id)){await reloadData();dashboard()}}

const brandsList=['Apple','Samsung','Google','Tecno','Infinix','Motorola','Huawei']
let P=[],base=0,cache,adminOrders=[],live={held:{}},pictures={}
const panel=document.getElementById('panel')
const pages={
 staff:['Employees',employees],downloads:['Excel exports',downloads],
 overview:['Overview',overview],
 stock:['Products & stock',management],
 orders:['Orders & delivery',dashboard],
 purchases:['Purchases & suppliers',purchases],
 expenses:['Expenses',expenses],
 customers:['Customers',customers],
 banner:['Homepage banner',bannerSettings],
 photos:['Photos',photos],
 reports:['Sales & profit',reports],
 settings:['Store settings',()=>dashboard(true)]
}
function paint(html){
 panel.innerHTML=html
 window.scrollTo(0,0)
}
function navigate(){
 if(cache?.cashier&&ready){
  menu.textContent=''
  return management()
 }
 if(!ready)return
 const id=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'stock'
 menu.querySelectorAll('a').forEach(a=>a.classList.toggle('chosen',a.hash==='#'+id))
 extraMenu.open=!!extraMenu.querySelector('a.chosen')&&innerWidth>760
 pages[id][1]()
}
const navItem=id=>'<a href="#'+id+'">'+pages[id][0]+'</a>'
menu.innerHTML=['stock','orders','overview'].map(navItem).join('')+'<details id=extraMenu><summary>More tools</summary>'+['downloads','staff','banner','reports','purchases','expenses','customers','photos','settings'].map(navItem).join('')+'</details>'
menu.onclick=e=>{if(e.target.hash===location.hash)navigate()}
window.onhashchange=navigate
async function api(op,body={},id){
 try{
  const r=await fetch('/shop',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({op,body,id}),redirect:'error'})
  if(r.status===403)throw Error('Check your admin key.')
  const x=await r.json()
  if(!r.ok)throw Error(x.error||'Please retry.')
  return x
 }catch(e){if(!ready)throw e;alert(e.message);return null}
}
async function reloadData(){
 const x=await api('inventory')
 if(!x||!x.productsById)throw Error('Could not load inventory. Please refresh.')
 catalogVersion=x.version
 cache=x;data=x.productsById;P=x.products;base=P.length
 for(const [i,v] of Object.entries(data)){
  if(!/^\d+$/.test(i))continue
  const p=P[i]
  P[i]=p?[p[0],v.title,v.price,p[3],0,p[5],p[6]]:[v.image,v.title,v.price,v.cat,0,v.brand,v.storage]
 }
 for(const [id,state] of Object.entries(cache.states)){
  P.length=Math.max(P.length,+id+1)
  if(state==='deleted')delete P[id]
 }
 live.held=x.held||reserved(x.orders)
}
loginForm.onsubmit=async e=>{
 e.preventDefault()
 const button=e.target.querySelector('button')
 key=e.target.elements.secret.value.trim()
 button.disabled=true;errorText.textContent=''
 try{
  await reloadData()
  pictures=await fetch('/views.json').then(r=>r.json()).catch(()=>({}))
  ready=true;loginForm.reset();gate.hidden=true;workspace.hidden=false;navigate()
 }catch(e){key='';errorText.textContent=e.message}
 finally{button.disabled=false}
}
logout.onclick=()=>{key='';location.replace('/admin')}
window.addEventListener('pagehide',()=>{key='';workspace.hidden=true})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
sync.onclick=async()=>{try{await reloadData();navigate()}catch(e){alert(e.message)}}
const day=d=>new Date(new Date(d).getTime()+7200000).toISOString().slice(0,10)
const paidOrders=()=>cache.orders.filter(o=>o.paid&&o.status!=='Cancelled')
const sum=(list,f)=>list.reduce((n,t)=>n+f(t),0)
const metrics=values=>'<div class=metrics>'+values.map(([label,value])=>'<b>'+value+'<small>'+label+'</small></b>').join('')+'</div>'
function overview(){
 const paid=paidOrders(),stock=P.map((_,i)=>active(i)?remaining(i):null),pending=cache.orders.filter(o=>o.status==='Pending')
 const trend=Array.from({length:7},(_,j)=>{
  const date=day(Date.now()-(6-j)*86400000)
  return [date,sum(paid.filter(o=>day(o.date)===date),o=>o.total)]
 })
 const high=Math.max(...trend.map(t=>t[1]),1)
 paint(`<h2>Overview</h2><div class=tools><button class=black ${cache.cashier?"hidden":""} onclick="admin(P.length)">+ Add product</button><button onclick="goToPage(&quot;stock&quot;)">Record sale or purchase</button></div>
 ${metrics([['Paid orders · today',money(trend[6][1])],['Pending requests',pending.length],['Available units',sum(stock.filter(Number.isFinite),n=>n)],['Uncounted products',stock.filter(n=>!isFinite(n)).length]])}
 <div class=split><div class=card><small>SALES · LAST 7 DAYS</small><h3>${money(sum(trend,t=>t[1]))}</h3>
 <div class=chart>${trend.map(([date,n])=>`<a href="#reports" title="${date} · ${money(n)}" aria-label="${date} · ${money(n)}"><i style="height:${Math.round(n/high*135)}px"></i>${date.slice(-2)}</a>`).join('')}</div><p>Paid orders by order date · Kigali</p></div>
 <div class=card><small>NEEDS ATTENTION</small><h3>${stock.filter(n=>n!==null&&n<=3).length} low or out of stock</h3>
 ${P.map((p,i)=>active(i)&&stock[i]<=3?`<button onclick="admin(${i})">${esc(p[1])} · ${stock[i]}</button>`:'').filter(Boolean).slice(0,5).join('')||'<p>No counted products below four units.</p>'}<p><a href="#stock">View inventory →</a></p></div></div>
 <h3>Recent orders</h3>${cache.orders.slice(0,5).map(o=>`<div class="item row"><strong>${esc(o.name)}</strong>${day(o.date)} · ${esc(o.status)} · ${money(o.total)} <a href="#orders">Review →</a></div>`).join('')||'No orders yet.'}`)
}
function purchases(){
 const vendors=new Map()
 for(const t of cache.ledger){
  const name=t.supplier||'Unspecified'
  vendors.set(name,(vendors.get(name)||0)+t.cost*t.qty)
 }
 paint(`<h2>Purchases & suppliers</h2><button class=black onclick="goToPage(&quot;stock&quot;)">Select a product to receive stock</button>
 ${metrics([['Purchased units',sum(cache.ledger,t=>t.qty)],['Stock purchases',money(sum(cache.ledger,t=>t.qty*t.cost))]])}
 <details><summary>Totals by supplier or reference</summary>${[...vendors].map(([name,n])=>'<p>'+esc(name)+' · '+money(n)+'</p>').join('')}</details>
 ${cache.ledger.map(t=>`<div class=item><strong>${esc(t.title+' '+t.sku)}</strong><p>${day(t.date)} · ${esc(t.supplier)} · ${t.qty} × ${money(t.cost)}</p>${money(t.cost*t.qty)}</div>`).join('')||'No recorded purchases.'}`)
}
function expenses(){
 const ref=crypto.randomUUID()
 paint(`<h2>Operating expenses</h2><form id=expenseForm>Expense description<input required maxlength=100 name=label placeholder="Rent, delivery, supplies…">Amount in RWF<input type=number required min=1 name=amount><p>Stock purchases are tracked separately. Entries are recorded today.</p><button class=black>Record expense</button></form>
 ${cache.expenses.map(t=>`<div class="item row">${day(t.date)} · ${esc(t.label)} <b>${money(t.amount)}</b></div>`).join('')}`)
 expenseForm.onsubmit=async e=>{
  e.preventDefault()
  const f=e.target.elements
  if(await api('expense',{ref,label:f.label.value,amount:+f.amount.value})){await reloadData();expenses()}
 }
}
function customers(){
 const groups=new Map()
 for(const o of cache.orders.filter(o=>o.phone)){
  if(!groups.has(o.phone))groups.set(o.phone,[])
  groups.get(o.phone).push(o)
 }
 paint('<h2>Customers</h2><p>Order history grouped by phone number.</p><input id=customerSearch placeholder="Name or phone"><div id=customerRows></div>')
 customerSearch.oninput=()=>{
  customerRows.innerHTML=[...groups].filter(([phone,os])=>os.some(o=>(o.name+' '+phone).toLowerCase().includes(customerSearch.value.toLowerCase()))).map(([phone,os])=>`<details><summary>${esc(os[0].name)} · ${esc(phone)} · ${os.length} orders</summary>${os.map(o=>'<p>'+day(o.date)+' · '+esc(o.status)+' · '+money(o.total)+(o.paid?' paid':' unpaid')+'</p>').join('')}</details>`).join('')||'No matching customers.'
 }
 customerSearch.oninput()
}
function photos(){
 paint('<h2>Product photos</h2><p>Choose a product to upload photos or select its main image.</p><input type=search id=photoSearch placeholder="Search products"><div id=photoRows></div><button id=morePhotos>Show more</button>')
 let limit=12
 function draw(){
  const ids=P.map((_,i)=>i).filter(i=>active(i)&&P[i][1].toLowerCase().includes(photoSearch.value.toLowerCase()))
  photoRows.innerHTML=ids.slice(0,limit).map(i=>`<div class=item><img class=thumb src="${esc(cover(i))}" alt=""><strong>${esc(P[i][1])}</strong><br><button onclick="admin(${i});photoPanel.open=true;gallery.scrollIntoView({block:'center'})">Manage photos</button></div>`).join('')||'No matches.'
  morePhotos.hidden=limit>=ids.length
 }
 photoSearch.oninput=()=>{limit=12;draw()};morePhotos.onclick=()=>{limit+=12;draw()};draw()
}
function reports(){
 paint(`<h2>Sales & profit</h2><div class=tools><label>Period<select id=spanPicker><option value=10>Daily</option><option selected value=7>Monthly</option><option value=4>Annual</option></select></label><label>Date in period<input type=date id=datePicker value="${day(Date.now())}"></label><button onclick="window.print()">Print report</button></div><div id=results></div>`)
 function draw(){
  if(!datePicker.value)return
  const period=datePicker.value.slice(0,+spanPicker.value)
  const match=t=>day(t.date).startsWith(period)
  const paid=paidOrders().filter(match),sales=sum(paid,o=>o.total)
  const purchases=sum(cache.ledger.filter(match),t=>t.qty*t.cost)
  const costs=sum(cache.expenses.filter(match),t=>t.amount)
  let goods=0,missing=0
  for(const o of paid)for(const l of o.lines){
   const receipts=cache.ledger.filter(t=>t.i===l.i&&t.sku===l.sku&&t.date<=o.date)
   const count=sum(receipts,t=>t.qty)
   if(count)goods+=l.qty*sum(receipts,t=>t.qty*t.cost)/count
   else missing+=l.qty
  }
  results.innerHTML=`<h3>${period} · Kigali</h3>${metrics([['Paid revenue',money(sales)],['Paid orders',paid.length],['Stock purchases',money(purchases)],['Operating expenses',money(costs)],['Estimated cost of sales',missing?'Incomplete':money(Math.round(goods))],['Estimated profit',missing?'Incomplete':money(sales-Math.round(goods)-costs)]])}
  <p>Paid sales include delivery and discounts, grouped by order date. Estimated profit subtracts operating expenses and the average recorded purchase cost per variant through each order date. Opening stock has no recorded cost.</p>
  ${missing?'<p>Missing purchase costs for '+missing+' sold units. Profit is unavailable.</p>':''}
  <h3>Paid sales</h3>${paid.map(o=>`<details><summary>${day(o.date)} · ${esc(o.name)} · ${money(o.total)}</summary>${orderLines(o)}${totals(o)}</details>`).join('')||'No paid sales in this period.'}`
 }
 spanPicker.onchange=datePicker.onchange=draw;draw()
}

function goToPage(id){if(location.hash==='#'+id)navigate();else location.hash=id}

function stateButtons(i){
 const state=cache.states[i]||'active'
 const used=cache.orders.some(o=>o.lines.some(l=>+l.i===i))||cache.ledger.some(t=>+t.i===i)
 const action=(to,label)=>`<button data-state="${to}" onclick="changeProductState(${i},this)">${label}</button>`
 return `<div class="tools lifecycle">
 ${state==='active'?action('hidden','Hide from shop'):action('active','Restore to shop')}
 ${state==='archived'?'':action('archived','Archive')}
 ${used?'<span>Deletion locked · transaction history</span>':action('deleted','Delete')}
 </div>`
}
async function changeProductState(i,button){
 const state=button.dataset.state
 const prompts={
  hidden:'Hide from customers and keep in inventory?',
  active:'Restore to active inventory and show in the shop?',
  archived:'Remove from the shop and active inventory? History will be kept.',
  deleted:'Permanently delete this product? This cannot be undone.'
 }
 if(!confirm(P[i][1]+'\n\n'+prompts[state]))return
 const y=window.scrollY
 button.disabled=true
 try{
  if(!await api('productState',{i,state,version:catalogVersion,confirmDelete:state==='deleted'}))return
  await reloadData()
  await management()
  window.scrollTo(0,y)
 }finally{button.disabled=false}
}

function bannerSettings(){
 const config=cache.banner||{auto:true,slides:[4,0,2].map(i=>({i,discount:0}))}
 const visible=P.map((_,i)=>i).filter(i=>!cache.states[i])
 const options=visible.sort((a,b)=>P[a][1].localeCompare(P[b][1],undefined,{numeric:true})).map(i=>'<option value="'+i+'">'+esc(P[i][1])+'</option>').join('')
 paint(`<h2>Homepage banner</h2><form id=bannerForm>
 <p>Choose a different product for each slide. Removing a slide ends its online discount when you save. Remove all slides to hide the banner.</p>
 <div id=slideList></div><button type=button id=addSlide>+ Add slide</button>
 <label>Flash sale ends · Kigali time (optional)<input type=datetime-local name=deadline value="${config.endsAt>Date.now()?new Date(config.endsAt+7200000).toISOString().slice(0,16):''}"></label><small>Discounts expire at this time. Products remain featured.</small>
 <label class=rotate><input name=auto type=checkbox ${config.auto?'checked':''}> Slide automatically every 5 seconds</label>
 <button class=black>Save banner</button><div role=status id=bannerStatus></div></form>`)
 const form=document.getElementById('bannerForm')
 const list=form.querySelector('#slideList'),add=form.querySelector('#addSlide'),status=form.querySelector('#bannerStatus')
 const rows=()=>Array.from(list.children)
 const values=row=>({i:+row.querySelector('select').value,discount:+row.querySelector('input').value})
 function update(){
  const used=new Set(rows().map(row=>values(row).i))
  rows().forEach((row,j)=>{
   row.querySelector('legend').textContent='Slide '+(j+1)
   const {i,discount}=values(row)
   const price=Math.max(1,Math.round(P[i][2]*(100-discount)/100))
   row.querySelector('output').textContent=(variants(data[i]).length?'From ':'')+money(price)
  })
  add.disabled=used.size===visible.length
  status.textContent=used.size!==list.children.length?'Choose a different product for each slide.':''
  form.querySelector('.black').disabled=used.size!==list.children.length
 }
 function append(i,discount){
  const row=document.createElement('fieldset')
  row.innerHTML=`<legend></legend><label>Product<select name=product>${options}</select></label>
  <label>Discount (%)<input type=number min=0 max=99 required name=discount value="${discount}"></label>
  <output></output><button type=button>Remove slide</button>`
  row.querySelector('select').value=i
  row.querySelector('button').onclick=()=>{row.remove();update()}
  list.append(row)
  return row
 }
 for(const {i,discount} of config.slides)if(P[i]&&!cache.states[i])append(i,config.endsAt&&config.endsAt<=Date.now()?0:discount)
 add.onclick=()=>{
  const used=new Set(rows().map(row=>values(row).i))
  const row=append(visible.find(i=>!used.has(i)),0)
  update()
  row.querySelector('select').focus()
 }
 form.oninput=update
 update()
 form.onsubmit=async e=>{
  e.preventDefault()
  const time=form.elements.deadline.value
  const banner={slides:rows().map(values),auto:form.elements.auto.checked,endsAt:time?Date.parse(time+':00+02:00'):null}
  const result=await api('banner',{...banner,version:catalogVersion})
  if(result){
   cache.banner=banner;catalogVersion=result.version
   status.textContent='Banner saved.'
  }
 }
}

async function employees(){
 const x=await api('staff')
 if(!x)return
 paint(`<h2>Employees</h2><p>Cashiers can see stock and record walk-in sales at the listed price. Give each person a separate key.</p>
 <form id=issueForm><label>Employee name<input name=person maxlength=60 required></label><button class=black>Create cashier key</button></form>
 <div id=staffList></div>`)
 function draw(list){
  staffList.innerHTML=list.map(e=>`<div class="row item"><b>${esc(e.name)}</b>Cashier<button onclick="revokeStaff('${e.id}')">Revoke access</button></div>`).join('')
 }
 draw(x.employees)
 issueForm.onsubmit=async e=>{
  e.preventDefault()
  const result=await api('issue',{name:e.target.elements.person.value})
  if(!result)return
  draw(result.employees)
  issueForm.innerHTML='<p>Copy this key now. It will only be shown once.</p><input readonly onclick="this.select()"><button type=button onclick="employees()">Done</button>'
  issueForm.querySelector('input').value=result.credential
 }
}
async function revokeStaff(id){
 if(confirm('Revoke this cashier’s access now?')&&await api('revoke',{},id))employees()
}
function downloads(){
 paint(`<h2>Excel exports</h2><p>Download a snapshot of store records in RWF. Refresh before exporting to include the latest changes.</p>
 <div class=tools>${['Inventory','Sales','Purchases','Expenses'].map(k=>'<button onclick="exportBook(this)">'+k+' ↓</button>').join('')}</div>`)
}
async function exportBook(button){
 const kind=button.textContent.split(' ')[0]
 const rows=[]
 if(kind==='Inventory'){
  rows.push(['Product','Category','Status','Variant','Price RWF','Total units','Committed','Available'])
  P.forEach((p,i)=>{
   const vs=variants(data[i])
   for(const v of vs.length?vs:[{sku:'',price:p[2],stock:data[i]?.stock}]){
    const held=live.held[i+':'+v.sku]||0
    rows.push([p[1],cats[p[3]],cache.states[i]||'active',v.sku,v.price,v.stock??'',held,v.stock==null?'':Math.max(0,v.stock-held)])
   }
  })
 }else if(kind==='Sales'){
  rows.push(['Date','Order','Channel','Cashier','Products','Subtotal RWF','Discount RWF','Delivery RWF','Paid RWF'])
  for(const o of paidOrders())rows.push([day(o.date),o.id,o.owner?'Online':'Walk-in',o.cashier||'',o.lines.map(l=>l.qty+' × '+l.title+' '+l.sku).join(', '),o.subtotal,o.discount,o.fee,o.total])
 }else if(kind==='Purchases'){
  rows.push(['Date','Product','Variant','Supplier','Quantity','Unit cost RWF','Total RWF'])
  for(const t of cache.ledger)rows.push([day(t.date),t.title,t.sku,t.supplier,t.qty,t.cost,t.qty*t.cost])
 }else{
  rows.push(['Date','Description','Amount RWF'])
  for(const t of cache.expenses)rows.push([day(t.date),t.label,t.amount])
 }
 button.disabled=true
 try{
  if(!window.writeXlsxFile)await new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='/vendor/write-excel-file.min.js';script.onload=resolve;script.onerror=reject;document.head.append(script)
  })
  const cells=rows.map((r,j)=>r.map(value=>({value:value??'',type:typeof value==='number'?Number:String,...(j?{}:{fontWeight:'bold',backgroundColor:'#12387B',color:'#FFFFFF'})})))
  await writeXlsxFile(cells,{sheet:kind,stickyRowsCount:1,columns:rows[0].map(()=>({width:26})),fileName:'Dunamis-'+kind+'-'+day(Date.now())+'.xlsx'})
 }catch{alert('Could not create the workbook. Please retry.')}finally{button.disabled=false}
}
function printOrder(j){
 const o=adminOrders[j]
 const sheet=document.createElement('div')
 sheet.id='paper'
 sheet.innerHTML=receiptMarkup(o)
 document.body.append(sheet)
 try{window.print()}finally{sheet.remove()}
}
