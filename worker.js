import {storeKey,isAdmin} from './auth.js'
import {shop} from './api.js'
export default {async fetch(req,env){
const path=new URL(req.url).pathname.slice(1)
if(path==='shop')return shop(req,env)
if(path==='catalog'||path==='orders'){
 const store=env.BUCKET
 const reply=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}})
 if(path==='catalog'&&req.method==='GET')return reply(await (await store.get('catalog'))?.json()||{})
 const login = path==='catalog' && req.method==='POST'
 if(login && !storeKey(env))return reply({error:'ADMIN_NOT_CONFIGURED'},503)
 if(!isAdmin(req,env))return reply(login?{error:'KEY_MISMATCH'}:{},403)
 if(req.method==='GET')return reply(await (await store.get('orders'))?.json()||[])
 if(req.method==='POST')return reply({})
 if(req.method!=='PUT')return reply({},405)
 const data=await req.json()
 if(JSON.stringify(data).length>500000)return reply({},413)
 await store.put(path,JSON.stringify(data))
 return reply({})
}

if(/^product\/\d+$/.test(path))return env.ASSETS.fetch(new URL('/',req.url))
return env.ASSETS.fetch(req)
}}
