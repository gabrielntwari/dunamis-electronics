// Shared customer and staff document. Database keys stay internal.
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
 // Extract VAT once after discounts and delivery. Round once to whole RWF.
 const vatRate=18
 const vat=Math.round(o.total*vatRate/(100+vatRate))
 const units=o.lines.reduce((n,l)=>n+l.qty,0)
 const rows=o.lines.map(l=>{
  const options=Object.entries(l.v||{}).filter(([,v])=>v).map(([k,v])=>safe(k)+' '+safe(v)).join(' · ')
  return `<tr><td><strong>${safe(l.title)}</strong><div class="rc-options">${options}</div></td><td>${amount(l.qty)}</td><td>${amount(l.price)}</td><td><strong>${amount(l.qty*l.price)}</strong></td></tr>`
 }).join('')
 const line=(label,value)=>`<div class="rc-pair"><div>${label}</div><strong>${value}</strong></div>`
 return `<div class="receipt">
 <div class="rc-head"><div class="rc-brand"><img src="/logo.svg" alt=""><div>DUNAMIS<div>ELECTRONICS</div></div></div><div class="rc-contact">Rwanda<br>+250 782 273 334</div></div>
 <div class="rc-title"><strong>${title}</strong><div class="rc-state ${paid?'rc-paid':''}">${status}</div></div>
 <div class="rc-date">Ordered ${format({day:'numeric',month:'long',year:'numeric'})} · ${format({hour:'2-digit',minute:'2-digit'})} Kigali time</div>
 <div class="rc-info"><div><div class="rc-label">Customer</div><strong>${safe(o.name||'Walk-in customer')}</strong><div>${safe(o.phone)}</div></div>
 <div><div class="rc-label">${pickup?'Collection':'Delivery'}</div><strong>${safe(address)}</strong><div>${safe(o.status)}</div></div></div>
 <div class="rc-pair rc-label"><div>Items · ${amount(units)} ${units===1?'unit':'units'}</div><div>RWF · VAT included</div></div>
 <table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
 <div class="rc-end"><div class="rc-sums">${line('Subtotal',amount(o.subtotal))}${o.discount?line('Discount','−'+amount(o.discount)):''}${line('Delivery',o.fee==null?'To be confirmed':amount(o.fee))}
 ${line('Total excluding VAT',amount(o.total-vat))}
 ${line('VAT ('+vatRate+'%)',amount(vat))}</div>
 <div class="rc-total">${line((cancelled?'Order value':paid?'Total paid':quote?'Estimated total':'Amount due')+' incl. VAT',amount(o.total)+' RWF')}</div>
 <div class="rc-note"><strong>${cancelled?'This order was cancelled.':paid?'Thank you for shopping with Dunamis!':quote?'Please wait for confirmation before paying.':'Payment via MTN MoMo'}</strong>
 <div>${cancelled||paid?'Questions about your order? Contact us on +250 782 273 334.':quote?'We’ll confirm the final price and any delivery fee with you.':'Send payment to 0782273334 and check the recipient name before confirming.'}</div></div>
 <div class="rc-foot">dunamis-shop.pages.dev</div></div></div>`
}
