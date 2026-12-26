import {storeKey,isAdmin} from './auth.js'
import {shop} from './api.js'
export default {async fetch(req,env){
const path=new URL(req.url).pathname.slice(1)
if(path==='catalog' && new URL(req.url).searchParams.has('photo')){
 const id=new URL(req.url).searchParams.get('photo')
 if(req.method==='GET'){
  if(!/^[a-f0-9-]{36}$/.test(id))return new Response(null,{status:404})
  const obj=await env.BUCKET.get('photos/'+id)
  return obj?new Response(obj.body,{headers:{'Content-Type':'image/webp','X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=31536000, immutable'}}):new Response(null,{status:404})
 }
 if(req.method!=='PUT'||!isAdmin(req,env))return new Response(null,{status:403})
 const size=Number(req.headers.get('content-length'))
 if(!size||size>3000000)return new Response(null,{status:413})
 const bytes=new Uint8Array(await req.arrayBuffer())
 const head=new TextDecoder().decode(bytes.slice(0,16))
 if(bytes.length!==size||!head.startsWith('RIFF')||head.slice(8,15)!=='WEBPVP8')return new Response(null,{status:400})
 const photo=crypto.randomUUID()
 await env.BUCKET.put('photos/'+photo,bytes,{httpMetadata:{contentType:'image/webp'}})
 return Response.json({url:'/catalog?photo='+photo})
}
if(path==='shop')return shop(req,env)
if(path==='catalog'||path==='orders'){
 const store=env.BUCKET
 const reply=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
 if(path==='catalog'&&req.method==='GET'){
  const row=await store.get(path),items=await row?.json()||{}
  delete items._receipts
  if(items._states){
   for(const i of Object.keys(items._states))delete items[i]
   items._unavailable=Object.keys(items._states).map(Number)
   delete items._states
  }
  const res=reply(items)
  res.headers.set('X-Catalog-Version',row?.etag||'empty')
  return res
 }
 const login = path==='catalog' && req.method==='POST'
 if(login && !storeKey(env))return reply({error:'ADMIN_NOT_CONFIGURED'},503)
 if(!isAdmin(req,env))return reply(login?{error:'KEY_MISMATCH'}:{},403)
 if(req.method==='GET')return reply(await (await store.get('orders'))?.json()||[])
 if(req.method==='POST')return reply({})
 if(req.method!=='PUT')return reply({},405)
 const data=await req.json()
 if(JSON.stringify(data).length>500000)return reply({},413)
 if(path==='catalog'){
  const row=await store.get(path)
  if(row&&req.headers.get('X-Catalog-Version')!==row.etag)return reply({},409)
  const previous=await row?.json()
  if(Object.keys(data).some(k=>!/^\d+$/.test(k)))return reply({},400)
  if(previous?._banner)data._banner=previous._banner
  if(previous?._states){
   data._states=previous._states
   for(const [i,state] of Object.entries(data._states)){
    if(state==='deleted'&&data[i])return reply({},409)
    if(previous[i]&&!data[i])data[i]=previous[i]
   }
  }
  for(const i of Object.keys(previous||{}))if(/^\d+$/.test(i)&&!data[i])return reply({},409)
  if(previous?._receipts)data._receipts=previous._receipts
  if(!await store.put(path,JSON.stringify(data),{onlyIf:row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'}}))return reply({},409)
 }else await store.put(path,JSON.stringify(data))
 return reply({})
}

if(/^product\/\d+$/.test(path))return env.ASSETS.fetch(new URL('/',req.url))
return env.ASSETS.fetch(req)
}}
