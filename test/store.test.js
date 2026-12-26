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
