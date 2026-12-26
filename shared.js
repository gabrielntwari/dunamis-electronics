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

export {regions, stages, variants, offer, reserved}
