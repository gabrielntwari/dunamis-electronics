import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../worker.js'
import products from '../base.js'
import {existsSync,readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
const db=new Map(),admin=randomUUID()
const env={STORE_KEY:admin,BUCKET:{
 async get(k){let v=db.get(k);return v&&{etag:v,json:async()=>JSON.parse(v)}},
 async put(k,v,{onlyIf}={}){if(onlyIf?.etagMatches&&db.get(k)!==onlyIf.etagMatches)return null;db.set(k,v);return {etag:v}}
}}
function request(path,body,auth=false,method='POST'){
 return worker.fetch(new Request('https://test.invalid/'+path,{method,body:JSON.stringify(body),headers:{'Content-Type':'application/json',Authorization:auth?'Bearer '+admin:''}}),env)
}
test('assets and client syntax',()=>{
 assert.equal(products.length,306)
 for(let [id] of products)assert.ok(existsSync('public/'+id+'.webp'))
 const html=readFileSync('public/index.html','utf8')
 new Function(html.split('<script>')[1].split('</script>')[0])
})
test('private storage, price validation and order lifecycle',async()=>{
 assert.equal((await request('orders',undefined,false,'GET')).status,403)
 assert.equal((await request('catalog',{},false,'PUT')).status,403)
 await request('catalog',{0:{price:100000,title:'Sample',stock:1}},true,'PUT')
 const token=randomUUID().replaceAll('-','')
 const call=async(op,body={},auth=false,id)=> (await request('shop',{op,token,body,id},auth)).json()
 await call('settings',{fees:{Kigali:2000},codes:{SAVE:10}},true)
 const body={name:'Test',phone:'0700000000',region:'Kigali',district:'Gasabo',address:'Example',items:[{i:0,v:{Color:'Blue'},qty:1}],code:'SAVE'}
 const q=await call('quote',body)
 assert.equal(q.total,92000)
 assert.ok((await call('place',{...body,total:1,fee:q.fee})).error)
 const order=await call('place',{...body,total:q.total,fee:q.fee})
 assert.ok(order.id)
 assert.equal((await call('mine')).orders.length,1)
 assert.ok((await call('manage')).error)
 await call('status',{status:'Delivered',paid:true},true,order.id)
 assert.ok((await call('quote',body)).error)
 await call('review',{rating:5,i:0,comment:'Great'},false,order.id)
 assert.equal((await call('public')).reviews.length,1)
})

test('admin login distinguishes missing configuration and trims pasted whitespace',async()=>{
 const login=async secret=>worker.fetch(new Request('https://test.invalid/catalog',{
   method:'POST',headers:{Authorization:'Bearer '+admin}
 }),{...env,STORE_KEY:secret})
 const missing=await login('   ')
 assert.equal(missing.status,503)
 assert.equal((await missing.json()).error,'ADMIN_NOT_CONFIGURED')
 const invalid=await login(randomUUID())
 assert.equal(invalid.status,403)
 assert.equal((await invalid.json()).error,'KEY_MISMATCH')
 assert.equal((await login(' '+admin+'\n')).status,200)
})

test('only admins upload photos and only photo objects are public',async()=>{
 const url='https://example.org/catalog?photo='
 const bucket=new Map()
 const config={STORE_KEY:admin,BUCKET:{put:(k,body)=>bucket.set(k,{body}),get:k=>bucket.get(k)}}
 const upload=(body,key)=>worker.fetch(new Request(url+'new',{method:'PUT',body,headers:{Authorization:'Bearer '+key,'Content-Length':String(body.length)}}),config)
 const bytes=readFileSync('public/101.webp')
 assert.equal((await upload(bytes,'invalid')).status,403)
 assert.equal((await upload('not an image',admin)).status,400)
 const {url:path}=await (await upload(bytes,admin)).json()
 const photo=await worker.fetch(new Request(new URL(path,url)),config)
 assert.equal(photo.headers.get('content-type'),'image/webp')
 assert.deepEqual(Buffer.from(await photo.arrayBuffer()),bytes)
 assert.equal((await worker.fetch(new Request(url+'sales'),config)).status,404)
})
test('password sign-in and recovery preserve the original customer account',async()=>{
 const token=randomUUID().replaceAll('-',''),other=randomUUID().replaceAll('-','')
 const email='buyer@example.test'
 const run=(op,t,secret)=>request('shop',{op,token:t,body:{email,secret:secret.repeat(64)}})
 assert.ok((await run('register',token,'a')).ok)
 assert.equal((await run('register',other,'b')).ok,false)
 assert.equal((await run('signin',other,'b')).ok,false)
 assert.equal((await (await run('signin',other,'a')).json()).token,token)
 assert.ok((await run('register',token,'b')).ok)
 assert.equal((await run('signin',other,'a')).ok,false)
 assert.equal((await (await run('signin',other,'b')).json()).token,token)
})
test('private receipts increment the chosen variant once and survive catalog edits',async()=>{
 const item={title:'Sample',stock:2,variants:'Black | 4 | 64 | 80000 | 2 |'}
 db.set('catalog',JSON.stringify({0:item}))
 const body={ref:randomUUID(),qty:3,i:0,sku:'Black|4|64',cost:50000,supplier:'Private supplier'}
 const buy=auth=>request('shop',{op:'purchase',body},auth)
 assert.equal((await buy(false)).status,403)
 assert.ok((await buy(true)).ok)
 assert.ok((await buy(true)).ok)
 const res=await request('catalog',undefined,false,'GET'),catalog=await res.json()
 assert.equal(catalog[0].stock,5)
 assert.equal(+catalog[0].variants.split('|')[4],5)
 assert.equal(catalog._receipts,undefined)
 assert.equal((await request('catalog',{},true,'PUT')).status,409)
 assert.ok((await worker.fetch(new Request('https://test.invalid/catalog',{method:'PUT',body:JSON.stringify(catalog),headers:{Authorization:'Bearer '+admin,'X-Catalog-Version':res.headers.get('X-Catalog-Version')}}),env)).ok)
 assert.equal((await request('shop',{op:'inventory'})).status,403)
 const {ledger}=await (await request('shop',{op:'inventory'},true)).json()
 assert.equal(ledger.length,1)
 assert.equal(ledger[0].supplier,body.supplier)
})
test('walk-in sales require admin, deduct stock once, and prevent overselling',async()=>{
 db.set('catalog',JSON.stringify({0:{title:'Counter',stock:2,price:5000}}))
 db.set('sales','[]')
 const body={i:0,sku:'',qty:2,cost:4000,ref:randomUUID()}
 const sell=auth=>request('shop',{op:'counter',body},auth)
 assert.equal((await sell(false)).status,403)
 assert.ok((await sell(true)).ok)
 assert.ok((await sell(true)).ok)
 body.ref=randomUUID()
 assert.equal((await sell(true)).status,400)
 const {held}=await (await request('shop',{op:'public'})).json()
 assert.equal(held['0:'],2)
 const {orders}=await (await request('shop',{op:'inventory'},true)).json()
 assert.equal(orders[0].total,8000)
})
test('dedicated admin page and private operating expense ledger',async()=>{
 const page=readFileSync('public/admin.html','utf8')
 assert.match(page,/id="loginForm"/)
 assert.doesNotMatch(page,/<dialog/)
 new Function(readFileSync('public/admin.js','utf8'))
 const body={ref:randomUUID(),label:'Transport',amount:1200}
 const call=(auth,b)=>request('shop',{op:'expense',body:b},auth)
 assert.equal((await call(false,body)).status,403)
 assert.equal((await call(true,{...body,amount:-1})).status,400)
 assert.ok((await call(true,body)).ok)
 assert.ok((await call(true,body)).ok)
 const inventory=await (await request('shop',{op:'inventory'},true)).json()
 assert.equal(inventory.expenses.length,1)
 assert.equal(inventory.products.length,products.length)
 assert.equal((await (await request('shop',{op:'public'})).json()).expenses,undefined)
})
test('product visibility, restoration and protected deletion',async()=>{
 const token=randomUUID().replaceAll('-','')
 db.set('sales',JSON.stringify([{status:'Cancelled',lines:[{i:1}],reviews:{}}]))
 db.set('catalog',JSON.stringify({_receipts:[{i:2}],306:{title:'Temporary',stock:2,price:50}}))
 const change=(i,state,confirmDelete=false,auth=true)=>request('shop',{op:'productState',body:{i,state,confirmDelete,version:db.get('catalog')}},auth)
 const catalog=async()=>await (await request('catalog',undefined,false,'GET')).json()
 assert.equal((await change(0,'hidden',false,false)).status,403)
 assert.ok((await change(0,'hidden')).ok)
 assert.deepEqual((await catalog())._unavailable,[0])
 const quote=()=>request('shop',{op:'quote',token,body:{region:'Pickup',items:[{i:0,qty:1,v:{Color:'Blue'}}]}})
 assert.equal((await quote()).status,400)
 assert.ok((await change(0,'active')).ok)
 assert.ok((await quote()).ok)
 assert.ok((await change(306,'archived')).ok)
 assert.equal((await catalog())[306],undefined)
 assert.ok((await change(306,'active')).ok)
 assert.equal((await catalog())[306].stock,2)
 assert.equal((await change(306,'deleted')).status,400)
 for(const i of [1,2])assert.equal((await change(i,'deleted',true)).status,400)
 for(const i of [0,306]){
  assert.ok((await change(i,'deleted',true)).ok)
  assert.equal((await change(i,'active')).status,400)
 }
 assert.equal((await quote()).status,400)
 assert.deepEqual((await catalog())._unavailable,[0,306])
 assert.equal(JSON.parse(db.get('catalog'))[306],undefined)
})
test('banner selection is admin-only and checkout discounts the exact variant',async()=>{
 db.set('catalog',JSON.stringify({0:{title:'Phone',stock:2,price:50000,variants:'Black | 4 | 64 | 80000 | 2 |'}}))
 db.set('sales','[]')
 const slides=[0,1,2].map(i=>({i,discount:i?0:15}))
 const save=(slides,auth=true)=>request('shop',{op:'banner',body:{auto:true,version:db.get('catalog'),slides}},auth)
 assert.equal((await save(slides,false)).status,403)
 assert.equal((await save([slides[0],slides[0],slides[2]])).status,400)
 assert.equal((await save([...slides.slice(0,2),{i:2,discount:101}])).status,400)
 assert.ok((await save(slides)).ok)
 const catalog=await (await request('catalog',undefined,false,'GET')).json()
 assert.deepEqual(catalog._banner,{auto:true,slides})
 assert.equal(catalog[0].price,50000)
 const token=randomUUID().replaceAll('-','')
 const body={region:'Pickup',items:[{i:0,qty:2,v:{Color:'Black',RAM:'4 GB',Storage:'64 GB'}}]}
 const quote=await (await request('shop',{op:'quote',token,body})).json()
 assert.equal(quote.total,136000)
 assert.ok((await save(slides.map(s=>({...s,discount:0})))).ok)
 assert.equal((await (await request('shop',{op:'quote',token,body})).json()).total,160000)
})
test('banner supports adding, removing and clearing slides',async()=>{
 for(const count of [5,2,1,0]){
  const slides=Array.from({length:count},(_,i)=>({i,discount:5+i}))
  const body={slides,auto:true,version:db.get('catalog')}
  assert.ok((await request('shop',{op:'banner',body},true)).ok)
  const view=await (await request('catalog',undefined,false,'GET')).json()
  assert.deepEqual(view._banner.slides,slides)
 }
})
test('cashier can only record listed-price sales and loses access on revocation',async()=>{
 db.set('catalog',JSON.stringify({0:{title:'Stock',stock:3,price:2000}}))
 db.set('sales','[]')
 const {credential,employees}=await (await request('shop',{op:'issue',body:{name:'Desk'}},true)).json()
 assert.ok(credential)
 assert.ok(!db.get('employees').includes(credential))
 const staff=(op,body={})=>worker.fetch(new Request('https://test.invalid/shop',{method:'POST',headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},body:JSON.stringify({op,body})}),env)
 for(const op of ['issue','manage','staff','expense','settings','banner','status','purchase','productState'])assert.equal((await staff(op)).status,403)
 const sale={i:0,ref:randomUUID(),qty:1,sku:'',cost:2000}
 assert.equal((await staff('counter',{...sale,cost:1})).status,400)
 assert.ok((await staff('counter',sale)).ok)
 const view=await (await staff('inventory')).json()
 assert.equal(view.orders.length,0)
 assert.equal(view.held['0:'],1)
 assert.equal(JSON.parse(db.get('sales'))[0].cashier,'Desk')
 assert.ok((await request('shop',{op:'revoke',id:employees[0].id},true)).ok)
 assert.equal((await staff('inventory')).status,403)
})
test('expired promotions cannot lower a checkout price',async()=>{
 const banner={slides:[{i:0,discount:30}],auto:true,endsAt:Date.now()-10000}
 db.set('catalog',JSON.stringify({0:{price:10000,stock:3,title:'Test'},_banner:banner}))
 db.set('sales','[]')
 const token=randomUUID().replaceAll('-','')
 const body={region:'Pickup',items:[{i:0,qty:1,v:{Color:'Black'}}]}
 const quote=await (await request('shop',{op:'quote',token,body})).json()
 assert.equal(quote.total,10000)
 assert.equal((await request('shop',{op:'banner',body:{...banner,version:db.get('catalog')}},true)).status,400)
})

test('receipts keep IDs internal and distinguish estimates from payments',()=>{
 const render=new Function(readFileSync('public/receipt.js','utf8')+'\nreturn receiptMarkup')()
 const order={id:'internal-123',name:'Buyer <A>',date:'2026-12-26T11:29:00Z',status:'Delivered',region:'Pickup',paid:true,lines:[{title:'Phone',qty:1,price:10000,v:{Color:'Blue'}}],subtotal:10000,total:9000,discount:1000,fee:0}
 const html=render(order)
 assert.match(html,/<div class="rc-brand"><svg .*viewBox=/)
 assert.doesNotMatch(html,/src="\/logo.svg"/)
 assert.doesNotMatch(html,/internal-123|1 units/)
 assert.match(html,/9,000 RWF/)
 assert.match(html,/Buyer &lt;A&gt;/)
 assert.match(html,/Payment receipt/)
 assert.match(render({...order,paid:false,status:'Pending'}),/Pro forma invoice/)
})

test('included VAT splits the discounted total without increasing the amount due',()=>{
 const render=new Function(readFileSync('public/receipt.js','utf8')+'\nreturn receiptMarkup')()
 const order={date:'2026-12-26',status:'Delivered',paid:true,lines:[{title:'Phone',qty:1,price:120000}],subtotal:120000,discount:5000,fee:3000,total:118000}
 const html=render(order)
 assert.match(html,/Subtotal excluding VAT<\/div><strong>97,458</)
 assert.match(html,/VAT \(18%\)<\/div><strong>17,542</)
 assert.match(html,/Total paid incl. VAT<\/div><strong>118,000 RWF/)
 const rounded=render({...order,fee:3001,total:118001})
 assert.match(rounded,/Delivery<\/div><strong>3,001</)
 assert.match(rounded,/17,542</)
})

test('only admins can remove a sale, restoring stock once and retaining an audit record',async()=>{
 db.set('sales','[]')
 db.set('catalog',JSON.stringify({0:{title:'Phone',stock:1,price:5000}}))
 const id=randomUUID(),body={status:'Delivered',paid:true,total:5000}
 const sale={op:'counter',body:{i:0,qty:1,cost:5000,sku:'',ref:id}}
 assert.ok((await request('shop',sale,true)).ok)
 const remove={op:'voidSale',id,body}
 assert.equal((await request('shop',remove)).status,403)
 assert.equal((await request('shop',{...remove,body:{...body,total:1}},true)).status,400)
 assert.ok((await request('shop',remove,true)).ok)
 assert.equal((await request('shop',remove,true)).status,400)
 assert.equal((await request('shop',{...remove,op:'status'},true)).status,400)
 await request('shop',sale,true)
 assert.deepEqual((await (await request('shop',{op:'inventory'},true)).json()).orders,[])
 assert.equal((await (await request('shop',{op:'public'})).json()).held['0:']||0,0)
 assert.equal(JSON.parse(db.get('sales'))[0].voided.paid,true)
})

test('pickup subtotal excludes included VAT without duplicating the net total',()=>{
 const render=new Function(readFileSync('public/receipt.js','utf8')+'\nreturn receiptMarkup')()
 const html=render({date:'2026-12-26',region:'Pickup',paid:true,status:'Delivered',lines:[{title:'HomePod mini',qty:1,price:138600}],subtotal:138600,total:138600,discount:0,fee:0})
 assert.match(html,/Subtotal excluding VAT<\/div><strong>117,458</)
 assert.match(html,/VAT \(18%\)<\/div><strong>21,142</)
 assert.match(html,/138,600 RWF/)
 assert.doesNotMatch(html,/Total excluding VAT/)
 assert.match(html,/<td>117,458<\/td><td><strong>117,458</)
 assert.match(html,/Delivery<\/div><strong>0</)
})
