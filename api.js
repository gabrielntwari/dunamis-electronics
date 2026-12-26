import baseProducts from './base.json' with { type: 'json' }
import {regions, stages, offer, reserved} from './shared.js'
export async function shop(req,env){
const reply=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
const fail=msg=>reply({error:msg},400)
try{
if(req.method!=='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return fail('Invalid request')
const raw=await req.text()
if(raw.length>20000)return fail('Request too large')
const {op,id,token,body:b={}}=JSON.parse(raw)
const admin=env.STORE_KEY&&req.headers.get('Authorization')==='Bearer '+env.STORE_KEY
const db=env.BUCKET, get=async k=>(await db.get(k))?.json(),put=(k,v)=>db.put(k,JSON.stringify(v))
const who=typeof token==='string'&&/^[a-f0-9]{32}$/.test(token)?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)))).join('-'):null
const record=await db.get('sales'),orders=await record?.json()||[],settings=await get('settings')||{fees:{},codes:{}}
const save=async()=>await db.put('sales',JSON.stringify(orders),{onlyIf:record?{etagMatches:record.etag}:{etagDoesNotMatch:'*'}})
const conflict=()=>fail('Orders changed. Refresh and try again.')
if(op==='public')return reply({fees:settings.fees,held:reserved(orders),reviews:orders.flatMap(o=>Object.entries(o.reviews||{}).map(([i,r])=>({i,...r})))})
if(op==='mine'&&who)return reply({orders:orders.filter(o=>o.owner===who),profile:await get('profile/'+who)||{}})
if(op==='profile'&&who){await put('profile/'+who,{address:String(b.address||'').slice(0,200),likes:(b.likes||[]).filter(Number.isInteger).slice(0,500)});return reply({})}
if(op==='review'&&who){
 let o=orders.find(o=>o.id===id&&o.owner===who&&o.status==='Delivered')
 if(!o||!o.lines.some(l=>l.i===b.i)||![1,2,3,4,5].includes(b.rating))return fail('Delivered purchases only')
 o.reviews??={};o.reviews[b.i]={rating:b.rating,comment:String(b.comment).slice(0,300)}
 return await save()?reply({}):conflict()
}
if(op==='manage'&&admin)return reply({orders,settings})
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
if(op==='status'&&admin){
 const o=orders.find(o=>o.id===id)
 if(!o||!stages.includes(b.status))return fail('Invalid order')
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
 const a=catalog[i],p=baseProducts[i]
 if(!Number.isInteger(i)||(!a&&!p)||!Number.isInteger(qty)||qty<1||qty>99||!v?.Color||Object.values(v).some(x=>typeof x!=='string'||x.length>150))return fail('Review item selections')
 let opt=offer(a,v,p?.[2])
 if(!opt)return fail('Configuration unavailable. Edit your cart.')
 lines.push({i,v,qty,sku:opt.sku,title:a?.title||p[1],price:opt.price})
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
