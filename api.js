import {isAdmin} from './auth.js'
import baseProducts from './base.js'
import {regions, stages, variants, offer, reserved} from './shared.js'
export async function shop(req,env){
const reply=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
const fail=msg=>reply({error:msg},400)
try{
if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return fail('Invalid request')
const raw=await req.text()
if(raw.length>20000)return fail('Request too large')
const {op,id,token,body:b={}}=JSON.parse(raw)
const admin=isAdmin(req,env)
const db=env.BUCKET, get=async k=>(await db.get(k))?.json(),put=(k,v)=>db.put(k,JSON.stringify(v))
const who=typeof token==='string'&&/^[a-f0-9]{32}$/.test(token)?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).join('-'):null
const record=await db.get('sales'),orders=await record?.json()||[],settings=await get('settings')||{fees:{},codes:{}}
const save=async()=>await db.put('sales',JSON.stringify(orders),{onlyIf:record?{etagMatches:record.etag}:{etagDoesNotMatch:'*'}})
const conflict=()=>fail('Orders changed. Refresh and try again.')
// Staff credentials are issued once. Only a digest is retained in private storage.
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).join('-')
let cashier=null
if(admin&&['staff','issue','revoke'].includes(op)){
 const row=await db.get('employees'),employees=await row?.json()||[]
 let credential
 if(op==='issue'){
  const name=String(b.name||'').trim()
  if(!name||name.length>60)return fail('Enter a staff name.')
  credential='staff-'+crypto.randomUUID()
  employees.push({id:crypto.randomUUID(),name,hash:await digest(credential)})
 }
 if(op==='revoke'){
  const index=employees.findIndex(e=>e.id===id)
  if(index<0)return fail('Refresh the employee list.')
  employees.splice(index,1)
 }
 if(op!=='staff'&&!await db.put('employees',JSON.stringify(employees),{onlyIf:row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'}}))return fail('Employees changed. Refresh and retry.')
 return reply({credential,employees:employees.map(({name,id})=>({name,id}))})
}
if(!admin&&['counter','inventory'].includes(op)){
 const bearer=req.headers.get('Authorization')||''
 if(bearer.startsWith('Bearer staff-')){
  const hash=await digest(bearer.slice(7))
  cashier=(await get('employees')||[]).find(e=>e.hash===hash)
 }
 if(!cashier)return reply({error:'Access denied'},403)
 if(op==='inventory'){
  const {_receipts,_states={},_banner,...productsById}=await get('catalog')||{}
  return reply({cashier:cashier.name,products:baseProducts,productsById,states:_states,held:reserved(orders),orders:[],ledger:[]})
 }
}
if(op==='public'){
 const sales=new Map()
 for(const order of orders)if(order.paid&&order.status!=='Cancelled'){
  for(const l of order.lines)sales.set(l.i,(sales.get(l.i)||0)+l.qty)
 }
 const bestSellers=[...sales.keys()].sort((a,b)=>sales.get(b)-sales.get(a))
 return reply({bestSellers,fees:settings.fees,held:reserved(orders),reviews:orders.flatMap(o=>Object.entries(o.reviews||{}).map(([i,r])=>({i,...r})))})
}
if(op==='mine'&&who)return reply({orders:orders.filter(o=>o.owner===who).map(({voided,...order})=>order),profile:await get('profile/'+who)||{}})
if(['register','signin'].includes(op)&&who){
 const email=String(b.email).trim().toLowerCase()
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>200||!/^([\da-f]{64})$/.test(b.secret))return fail('Check your email and password.')
 const enc=new TextEncoder(),sub=crypto.subtle
 const path='login/'+Array.from(new Uint8Array(await sub.digest('SHA-256',enc.encode(email)))).join('-')
 const row=await db.get(path),old=await row?.json()
 const material=await sub.importKey('raw',enc.encode(b.secret),'PBKDF2',false,['deriveKey'])
 const key=await sub.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(email),iterations:100000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 if(op==='signin'){
  try{
   const plain=await sub.decrypt({name:'AES-GCM',iv:new Uint8Array(old.iv)},key,new Uint8Array(old.cipher))
   return reply({token:new TextDecoder().decode(plain)})
  }catch{return fail('Incorrect email or password.')}
 }
 if(old&&old.owner!==who)return fail('Email in use. Sign in or restore your original key.')
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const cipher=await sub.encrypt({name:'AES-GCM',iv},key,enc.encode(token))
 if(!await db.put(path,JSON.stringify({owner:who,iv:[...iv],cipher:[...new Uint8Array(cipher)]}),{onlyIf:row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'}}))return fail('Please retry.')
 return reply({})
}
if(op==='profile'&&who){
 const photo=String(b.photo||'')
 if(photo&&!/^data:image\/webp;base64,[a-zA-Z0-9+/=]{1,15500}$/.test(photo))return fail('Choose a smaller profile photo.')
 await put('profile/'+who,{photo,name:String(b.name||'').slice(0,80),phone:String(b.phone||'').slice(0,16),addresses:(b.addresses||[]).slice(0,5).map(a=>String(a).slice(0,180)),address:String(b.address||'').slice(0,180),likes:(b.likes||[]).filter(Number.isInteger).slice(0,500)})
 return reply({})
}
if(admin&&['purchase','inventory','productState','banner'].includes(op)){
 const record=await db.get('catalog'),items=await record?.json()||{}
 const ledger=items._receipts||[]
 const states=items._states||{}
 if(op==='inventory'){
  const {_receipts,_states,_banner,...productsById}=items
  return reply({ledger,orders:orders.filter(o=>!o.voided),settings,banner:_banner,products:baseProducts,expenses:await get('expenses')||[],states,productsById,version:record?.etag||'empty'})
 }
 if(op==='banner'){
  const {slides,auto,version}=b
  if(version!==(record?.etag||'empty'))return fail('Catalog changed. Refresh and retry.')
  if(typeof auto!=='boolean'||!Array.isArray(slides))return fail('Invalid banner settings.')
  const ids=new Set()
  if(b.endsAt!=null&&(!Number.isSafeInteger(b.endsAt)||b.endsAt<=Date.now()||b.endsAt>8640000000000000))return fail('Choose a future end time.')
  for(const {i,discount} of slides){
   if(!Number.isInteger(i)||states[i]||(!baseProducts[i]&&!items[i])||ids.has(i))return fail('Choose a different visible product for each slide.')
   if(!Number.isInteger(discount)||discount<0||discount>99)return fail('Use a discount from 0 to 99%.')
   ids.add(i)
  }
  items._banner={auto,endsAt:b.endsAt??undefined,slides:slides.map(({i,discount})=>({i,discount}))}
  const onlyIf=record?{etagMatches:record.etag}:{etagDoesNotMatch:'*'}
  const saved=await db.put('catalog',JSON.stringify(items),{onlyIf})
  return saved?reply({version:saved.etag}):fail('Catalog changed. Refresh and retry.')
 }
 if(op==='productState'){
  const {i,state,version,confirmDelete}=b
  if(version!==(record?.etag||'empty'))return fail('Inventory changed. Refresh before continuing.')
  if(!Number.isInteger(i)||i<0||(!items[i]&&!baseProducts[i])||states[i]==='deleted')return fail('Product unavailable.')
  if(!['hidden','active','archived','deleted'].includes(state))return fail('Unknown action.')
  if(state==='deleted'){
   if(confirmDelete!==true)return fail('Confirm permanent deletion.')
   if(orders.some(o=>o.lines.some(l=>Number(l.i)===i))||ledger.some(t=>Number(t.i)===i))
    return fail('This product has order or purchase history. Archive it instead.')
   delete items[i]
  }
  if(state==='active')delete states[i]
  else states[i]=state
  // Keep deleted IDs reserved so saved carts never point to another product.
  if(state!=='active'&&items._banner)items._banner.slides=items._banner.slides.filter(s=>s.i!==i)
  items._states=states
  const onlyIf=record?{etagMatches:record.etag}:{etagDoesNotMatch:'*'}
  return await db.put('catalog',JSON.stringify(items),{onlyIf})?reply({}):fail('Refresh inventory and retry.')
 }
 if(['archived','deleted'].includes(states[b.i]))return fail('Product is inactive.')
 const {i,sku,qty,cost,supplier,ref}=b
 if(!Number.isInteger(i)||!Number.isSafeInteger(qty)||qty<1||qty>100000||!Number.isSafeInteger(cost)||cost<0||cost>1e10||typeof supplier!=='string'||supplier.length>100||!/^[-\da-f]{36}$/.test(ref))return fail('Check purchase details.')
 if(ledger.some(t=>t.ref===ref))return reply({})
 const a=items[i]
 if(!a||!Number.isInteger(a.stock))return fail('Save an opening count in Edit product first.')
 const vs=variants(a)
 if(vs.length){
  const j=vs.findIndex(t=>t.sku===sku)
  if(j<0)return fail('Select a current variant.')
  const lines=a.variants.split('\n').filter(s=>s.trim()),parts=lines[j].split('|')
  parts[4]=vs[j].stock+qty
  lines[j]=parts.join('|')
  a.variants=lines.join('\n')
 }else if(sku!=='')return fail('Check product options.')
 a.stock+=qty
 items._receipts=[{ref,i,title:a.title,sku,qty,cost,supplier,date:new Date().toISOString()},...ledger]
 return await db.put('catalog',JSON.stringify(items),{onlyIf:{etagMatches:record.etag}})?reply({}):conflict()
}
if(op==='review'&&who){
 let o=orders.find(o=>o.id===id&&o.owner===who&&o.status==='Delivered')
 if(!o||!o.lines.some(l=>l.i===b.i)||![1,2,3,4,5].includes(b.rating))return fail('Delivered purchases only')
 o.reviews??={};o.reviews[b.i]={rating:b.rating,comment:String(b.comment).slice(0,300)}
 return await save()?reply({}):conflict()
}
if(op==='expense'&&admin){
 const {amount,label,ref}=b
 if(!Number.isSafeInteger(amount)||amount<=0||amount>1e12||typeof label!=='string'||!label.trim()||label.length>100||!/^[-a-f0-9]{36}$/.test(ref))return fail('Check the expense and amount.')
 const current=await db.get('expenses'),entries=await current?.json()||[]
 if(entries.some(e=>e.ref===ref))return reply({})
 entries.unshift({amount,label,ref,date:new Date().toISOString()})
 return await db.put('expenses',JSON.stringify(entries),{onlyIf:current?{etagMatches:current.etag}:{etagDoesNotMatch:'*'}})?reply({}):fail('Expenses changed. Retry.')
}
if(op==='manage'&&admin)return reply({orders:orders.filter(o=>!o.voided),settings})
if(op==='settings'&&admin){
 for(let f of Object.values(b.fees))if(!Number.isSafeInteger(f)||f<0)return fail('Check fees')
 for(let n of Object.values(b.codes))if(!Number.isInteger(n)||n<1||n>100)return fail('Discount must be 1–100%')
 await put('settings',b);return reply({})
}
const catalog=await get('catalog')||{}
function enough(lines,other){
 const held=reserved(other)
 for(let l of lines){
 const a=catalog[l.i],opt=offer(a,l.v,baseProducts[l.i]?.[2])
 if(!opt||opt.sku!==l.sku)return false
 const k=l.i+':'+l.sku;held[k]=(held[k]||0)+l.qty
 if(opt.stock!=null&&held[k]>opt.stock)return false
 }return true
}
if(op==='counter'&&(admin||cashier)){
 const {i,qty,sku,cost,ref}=b,a=catalog[i]
 if(['archived','deleted'].includes(catalog._states?.[i]))return fail('Product is inactive.')
 if(!Number.isInteger(i)||!Number.isInteger(a?.stock)||!Number.isInteger(qty)||qty<1||qty>100000||!Number.isInteger(cost)||cost<1||cost>1e10||!/^[-a-f0-9]{36}$/.test(ref))return fail('Check sale details.')
 if(orders.some(o=>o.id===ref))return reply({})
 const t=variants(a).find(v=>v.sku===sku)
 if(cashier&&cost!==(t?.price??a.price))return fail('Cashiers must use the listed price.')
 const v=t?{Color:t.color,RAM:t.r,Storage:t.s}:{}
 const lines=[{i,qty,sku,v,title:a.title,price:cost}]
 if(!enough(lines,orders))return fail('Insufficient stock. Check variant and quantity.')
 const total=qty*cost
 orders.unshift({id:ref,date:new Date().toISOString(),name:'Walk-in sale',cashier:cashier?.name,phone:'',region:'Pickup',status:'Delivered',paid:true,total,subtotal:total,fee:0,discount:0,lines})
 return await save()?reply({}):conflict()
}
if(op==='voidSale'){
 if(!admin)return reply({error:'Access denied'},403)
 const o=orders.find(o=>o.id===id)
 if(!o||o.voided||o.status!==b.status||o.paid!==b.paid||o.total!==b.total)return conflict()
 // Keep the original payment state for audit and the ID to prevent duplicate retries.
 o.voided={at:new Date().toISOString(),status:o.status,paid:o.paid}
 o.status='Cancelled'
 o.paid=false
 return await save()?reply({}):conflict()
}
if(op==='status'&&admin){
 const o=orders.find(o=>o.id===id)
 if(!o||o.voided||!stages.includes(b.status))return fail('Invalid order')
 if(['Pending','Cancelled'].includes(o.status)&&!['Pending','Cancelled'].includes(b.status)&&!enough(o.lines,orders.filter(x=>x!==o)))return fail('Insufficient stock or variant changed')
 if(b.fee!==undefined&&b.fee!==''){
 const fee=Number(b.fee)
 if(!Number.isSafeInteger(fee)||fee<0)return fail('Check delivery charge')
 o.fee=fee;o.total=o.subtotal+fee-o.discount
 }
 if(b.paid&&(o.fee==null||['Pending','Cancelled'].includes(b.status)))return fail('Confirm delivery fee and order before recording payment')
 o.status=b.status;o.paid=b.paid===true
 return await save()?reply({}):conflict()
}
if(['quote','place'].includes(op)&&who){
 if(!Array.isArray(b.items)||!b.items.length||b.items.length>50)return fail('Check cart')
 let lines=[]
 for(let {i,v,qty} of b.items){
 if(catalog._states?.[i])return fail('Product unavailable. Please refresh your cart.')
 const a=catalog[i],p=baseProducts[i]
 if(!Number.isInteger(i)||(!a&&!p)||!Number.isInteger(qty)||qty<1||qty>99||!v?.Color||Object.values(v).some(x=>typeof x!=='string'||x.length>150))return fail('Review item selections')
 let opt=offer(a,v,p?.[2])
 if(!opt)return fail('Configuration unavailable. Edit your cart.')
 const discount=catalog._banner?.endsAt<=Date.now()?0:catalog._banner?.slides.find(s=>s.i===i)?.discount||0
 const price=Math.max(1,Math.round(opt.price*(100-discount)/100))
 lines.push({i,v,qty,sku:opt.sku,title:a?.title||p[1],price})
 }
 if(!enough(lines,orders))return fail('Stock changed. Please edit your cart.')
 const percent=b.code?settings.codes[b.code]:0
 if(!Number.isInteger(percent))return fail('Invalid discount code')
 const fee=b.region==='Pickup'?0:settings.fees[b.region]??null
 if(b.region!=='Pickup'&&!regions[b.region]?.split(',').includes(b.district))return fail('Select a district')
 const subtotal=lines.reduce((s,l)=>s+l.price*l.qty,0),discount=Math.round(subtotal*percent/100),total=subtotal-discount+(fee||0)
 let quote={lines,subtotal,fee,discount,total}
 if(op==='quote')return reply(quote)
 if(b.total!==total||b.fee!==fee)return fail('Price changed. Review your total.')
 if(!/^07\d{8}$/.test(b.phone)||!b.name?.trim()||b.region!=='Pickup'&&!b.address?.trim())return fail('Check contact and delivery details')
 const o={...quote,id:crypto.randomUUID().slice(0,13),owner:who,date:new Date().toISOString(),status:'Pending',paid:false,name:String(b.name).slice(0,80),phone:b.phone,region:b.region,district:b.district,address:String(b.address).slice(0,200),code:b.code}
 if(orders.some(x=>x.owner===who&&Date.now()-Date.parse(x.date)<20000))return fail('Please check your last order before submitting again.')
 orders.unshift(o);return await save()?reply(o):conflict()
}
return reply({error:'Sign in required'},403)
}catch{return fail('Could not process this request. Check your details and retry.')}
}
