// Shared customer and staff document. Database keys stay internal.
// Inline the mark from logo.svg so printing never waits for an image request.
const receiptLogo=`<svg aria-hidden="true" width="72" height="38" xmlns="http://www.w3.org/2000/svg" viewBox="145 82 1070 560">
<defs>
<linearGradient id="receipt-a" x1="10%" y1="85%" x2="85%" y2="0%"><stop stop-color="#02082c"/><stop offset=".54" stop-color="#002078"/><stop offset=".84" stop-color="#005cff"/><stop offset="1" stop-color="#00efff"/></linearGradient>
<linearGradient id="receipt-b" x1="8%" y1="80%" x2="94%" y2="20%"><stop stop-color="#00eaff"/><stop offset=".1" stop-color="#0049fa"/><stop offset=".24" stop-color="#0012bf"/><stop offset=".63" stop-color="#006aff"/><stop offset="1" stop-color="#00ffff"/></linearGradient>
<linearGradient id="receipt-c" x2="55%" y2="100%"><stop stop-color="#00134b"/><stop offset=".6" stop-color="#0035aa"/><stop offset="1" stop-color="#10deff"/></linearGradient>
</defs>
<path fill="url(#receipt-a)" d="M323 460V101H650C782 101 893 173 908 279Q860 339 800 376C819 239 748 192 678 192H434V304Z"/>
<path fill="url(#receipt-c)" d="M392 621Q687 555 917 386C890 536 755 625 626 625Z"/>
<g fill="url(#receipt-b)" stroke="#0028b9" stroke-width="4">
<path d="M468 291L520 219H745L692 291ZM318 504L456 314H678L625 383H503L478 415L737 413L535 503Z"/>
<path d="M315 341C35 518 189 675 533 575C792 501 1038 327 1032 191C1029 108 902 82 792 122C1131 116 856 437 469 532C282 573 148 513 315 341Z" stroke="white" stroke-width="16"/>
<path d="M315 341C35 518 189 675 533 575C792 501 1038 327 1032 191C1029 108 902 82 792 122C1131 116 856 437 469 532C282 573 148 513 315 341Z"/>
<path d="M1046 285Q1013 350 937 384C923 391 930 411 948 404Q1034 382 1085 311Z"/>
</g>
<g transform="translate(1070 182) rotate(30)" fill="url(#receipt-a)" stroke="#001ba3" stroke-width="5">
<rect x="20" y="-70" width="32" height="90" rx="16"/><rect x="79" y="-70" width="32" height="90" rx="16"/>
<path d="M0 0H128V58Q127 112 66 112Q0 112 0 58Z" fill="url(#receipt-b)"/>
</g></svg>`
function receiptMarkup(order){
 const o=order
 const safe=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const amount=value=>Number(value).toLocaleString('en-US')
 const cancelled=o.status==='Cancelled',paid=o.paid&&!cancelled
 const quote=!paid&&(o.status==='Pending'||o.fee==null)
 const title=cancelled?'Cancelled order':paid?'Payment receipt':quote?'Pro forma invoice':'Invoice'
 const status=cancelled?'Cancelled':paid?'Paid':quote?'Estimate':'Unpaid'
 const date=new Date(o.date)
 const format=opts=>date.toLocaleString('en-GB',{timeZone:'Africa/Kigali',...opts})
 const pickup=o.region==='Pickup'
 const address=pickup?'Store pickup':[o.region,o.district,o.address].filter(v=>v&&v!=='undefined').join(', ')
 // Extract VAT from discounted merchandise only. Delivery passes through unchanged.
 const vatRate=18
 const net=gross=>Math.round(gross*100/(100+vatRate))
 const goods=o.subtotal-(o.discount||0)
 const vat=goods-net(goods)
 // Differences of rounded running totals keep all printed rows balanced.
 const itemsNet=net(o.subtotal)
 const discountedNet=net(goods)
 let runningGross=0
 const units=o.lines.reduce((n,l)=>n+l.qty,0)
 const rows=o.lines.map(l=>{
  const previous=net(runningGross)
  runningGross+=l.qty*l.price
  const lineNet=net(runningGross)-previous
  const unitNet=Math.round(lineNet/l.qty)
  const options=Object.entries(l.v||{}).filter(([,v])=>v).map(([k,v])=>safe(k)+' '+safe(v)).join(' · ')
  return `<tr><td><strong>${safe(l.title)}</strong><div class="rc-options">${options}</div></td><td>${amount(l.qty)}</td><td>${(unitNet*l.qty===lineNet?'':'≈ ')+amount(unitNet)}</td><td><strong>${amount(lineNet)}</strong></td></tr>`
 }).join('')
 const line=(label,value)=>`<div class="rc-pair"><div>${label}</div><strong>${value}</strong></div>`
 return `<div class="receipt">
 <div class="rc-head"><div class="rc-brand">${receiptLogo}<div>DUNAMIS<div>ELECTRONICS</div></div></div><div class="rc-contact">Rwanda<br>+250 782 273 334</div></div>
 <div class="rc-title"><strong>${title}</strong><div class="rc-state ${paid?'rc-paid':''}">${status}</div></div>
 <div class="rc-date">Ordered ${format({day:'numeric',month:'long',year:'numeric'})} · ${format({hour:'2-digit',minute:'2-digit'})} Kigali time</div>
 <div class="rc-info"><div><div class="rc-label">Customer</div><strong>${safe(o.name||'Walk-in customer')}</strong><div>${safe(o.phone)}</div></div>
 <div><div class="rc-label">${pickup?'Collection':'Delivery'}</div><strong>${safe(address)}</strong><div>${safe(o.status)}</div></div></div>
 <div class="rc-pair rc-label"><div>Items · ${amount(units)} ${units===1?'unit':'units'}</div><div>RWF · excl. VAT</div></div>
 <table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
 <div class="rc-end"><div class="rc-sums">
 ${o.discount?line('Discount excl. VAT','−'+amount(itemsNet-discountedNet)):''}
 ${line('Subtotal excluding VAT',amount(discountedNet))}
 ${line('VAT ('+vatRate+'%)',amount(vat))}
 ${line('Delivery',o.fee==null?'To be confirmed':amount(o.fee))}</div>
 <div class="rc-total">${line((cancelled?'Order value':paid?'Total paid':quote?'Estimated total':'Amount due')+' incl. VAT',amount(o.total)+' RWF')}</div>
 <div class="rc-note"><strong>${cancelled?'This order was cancelled.':paid?'Thank you for shopping with Dunamis!':quote?'Please wait for confirmation before paying.':'Payment via MTN MoMo'}</strong>
 <div>${cancelled||paid?'Questions about your order? Contact us on +250 782 273 334.':quote?'We’ll confirm the final price and any delivery fee with you.':'Send payment to 0782273334 and check the recipient name before confirming.'}</div></div>
 <div class="rc-foot">dunamis-shop.pages.dev</div></div></div>`
}
