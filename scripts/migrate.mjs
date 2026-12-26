import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {deepStrictEqual} from 'node:assert'
const {MIGRATION_KEY,CLOUDFLARE_ACCOUNT_ID:account,CLOUDFLARE_API_TOKEN:key,SOURCE_ORIGIN:origin}=process.env
const dir='backups', file=dir+'/store.private.json'
if(process.argv[2]==='export'){
 if(!MIGRATION_KEY||!origin||new URL(origin).protocol!=='https:')throw Error('Set SOURCE_ORIGIN and MIGRATION_KEY')
 const r=await fetch(new URL('/private-export',origin),{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+MIGRATION_KEY}})
 if(!r.ok)throw Error('Export failed '+r.status)
 const data=await r.json()
 if(data.version!==1||!data.objects)throw Error('Invalid export')
 await mkdir(dir,{recursive:true,mode:0o700})
 await writeFile(file,JSON.stringify(data),{flag:'wx',mode:0o600})
 console.log('Private records saved:',Object.keys(data.objects).length)
}else if(process.argv[2]==='restore'){
 if(!account||!key)throw Error('Missing Cloudflare access')
 const {version,objects}=JSON.parse(await readFile(file,'utf8'))
 if(version!==1||!objects)throw Error('Invalid backup')
 const url='https://api.cloudflare.com/client/v4/accounts/'+account+'/r2/buckets/dunamis-electronics-store/objects'
 async function request(path,method='GET',body){
  const r=await fetch(url+path,{headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},redirect:'error',method,body})
  if(!r.ok)throw Error('R2 '+method+' failed '+r.status)
  return r.json()
 }
 const listing=await request('')
 if(!Array.isArray(listing.result)||listing.result.length)throw Error('Destination must be empty')
 for(const k of Object.keys(objects))if(!/^(catalog|orders|settings|sales|profile\/[0-9-]+)$/.test(k))throw Error('Unexpected key')
 for(const [k,v] of Object.entries(objects)){
   const path='/'+k.split('/').map(encodeURIComponent).join('/')
   await request(path,'PUT',JSON.stringify(v))
   deepStrictEqual(await request(path),v)
 }
 console.log('Verified objects:',Object.keys(objects).length)
}else throw Error('Use export or restore')
