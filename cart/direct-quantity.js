/* Cart-page-only direct quantity editor. No changes to shared cart or checkout code. */
(() => {
  'use strict';
  const root=document.getElementById('cart-root'), cart=window.ppCartItems;
  if(!root||!cart?.read||!cart?.write||typeof HTMLDialogElement==='undefined')return;
  const dialog=document.getElementById('cart-quantity-editor'), form=document.getElementById('cart-quantity-form');
  if(!dialog?.showModal||!form)return;
  const input=document.getElementById('cart-quantity-input'), desc=document.getElementById('cart-quantity-description');
  const error=document.getElementById('cart-quantity-error'), submit=document.getElementById('cart-quantity-save');
  const cancel=document.getElementById('cart-quantity-cancel'), status=document.getElementById('cart-action-status');
  let active=null, saving=false;
  const same=(a,b)=>String(a.lot)===String(b.lot)&&String(a.no)===String(b.no);
  const rowItem=row=>cart.read().find(i=>same(i,{lot:row.dataset.cartLot,no:row.dataset.cartNo}));
  const maxAge=6*60*60*1000;
  function qtyFrom(raw) {
    const value=String(raw).trim(), n=Number(value);
    return /^\d+$/.test(value)&&Number.isSafeInteger(n)&&n>=1?n:null;
  }
  function stockLimit(data,item,now=Date.now()){
    const observed=typeof data?.observedAt==='string'?Date.parse(data.observedAt):NaN;
    if(data?.version!==1||!Array.isArray(data.rows)||data.rows.length>8000||
        !Number.isFinite(observed)||observed>now||now-observed>=maxAge)return null;
    const rows=data.rows.filter(row=>row?.lot===String(item.lot));
    if(rows.length!==1)return null;
    const row=rows[0];
    if(row.no!==String(item.no)||typeof row.color!=='string'||!['New','Used'].includes(row.cond)||
       (item.color&&row.color!==item.color)||(item.cond&&row.cond!==item.cond)||
       !Number.isSafeInteger(row.qty)||row.qty<=0||
       !Number.isSafeInteger(row.cents)||row.cents<=0)return null;
    return row.qty;
  }
  async function verifyIncrease(item,quantity) {
    try{
      const response=await fetch('/cart/stock.json',{cache:'no-cache',credentials:'omit',signal:AbortSignal.timeout?.(8000)});
      if(!response.ok)throw Error('Stock unavailable');
      const limit=stockLimit(await response.json(),item);
      if(limit===null)return 'Stock cannot be verified right now. Try again or open this item on BrickLink.';
      if(quantity>limit)return 'Only '+limit+' are shown in stock. Enter '+limit+' or less.';
      return '';
    }catch(_){return 'Stock cannot be verified right now. Try again or open this item on BrickLink.';}
  }
  function enhance(){
    for(const quantity of root.querySelectorAll('[data-cart-quantity]')){
      if(quantity.querySelector('button[data-pp-qty-editor]'))continue;
      const row=quantity.closest('[data-cart-lot]'), item=row&&rowItem(row);
      if(!item)continue;
      const btn=document.createElement('button');
      btn.type='button';btn.dataset.ppQtyEditor='true';btn.className='cart-edit-quantity';
      btn.textContent=String(item.qty);btn.title='Set quantity directly';
      btn.setAttribute('aria-label','Set quantity for '+[item.name||item.no,item.color,item.cond].filter(Boolean).join(', ')+', currently '+item.qty);
      quantity.replaceChildren(btn);quantity.removeAttribute('aria-label');
    }
    if(root.querySelector('[data-cart-lot]')){
      const summary=root.querySelector('.cart-summary > span:not(.total)');
      const items=cart.read(), label=items.length+' lot'+(items.length===1?'':'s')+' · '+items.reduce((n,i)=>n+i.qty,0)+' units';
      if(summary&&summary.textContent!==label)summary.textContent=label;
      const checkout=root.querySelector('.cart-checkout .btn-primary');
      if(checkout&&checkout.textContent!=='Open BrickLink Cart (after adding items) →')checkout.textContent='Open BrickLink Cart (after adding items) →';
    }
  }
  new MutationObserver(enhance).observe(root,{childList:true,subtree:true});
  enhance();
  root.addEventListener('click',e=>{
    const btn=e.target.closest('button[data-pp-qty-editor]');
    if(!btn)return;
    const item=rowItem(btn.closest('[data-cart-lot]'));if(!item||dialog.open)return;
    active={...item};desc.textContent=[item.name||item.no,item.color,item.cond].filter(Boolean).join(' · ');
    input.value=String(item.qty);error.textContent='';submit.disabled=false;
    dialog.showModal();input.focus();input.select();
  });
  cancel.addEventListener('click',()=>{if(!saving)dialog.close();});
  dialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
  dialog.addEventListener('close',()=>{active=null;});
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(saving||!active)return;
    const quantity=qtyFrom(input.value), initial=active;
    if(quantity===null){error.textContent='Enter a positive whole quantity.';input.focus();return;}
    const first=cart.read().find(i=>same(i,initial));
    if(!first||first.qty!==initial.qty){error.textContent='This list changed. Close and reopen the quantity editor.';return;}
    if(quantity===first.qty){dialog.close();return;}
    saving=true;submit.disabled=true;input.disabled=true;cancel.disabled=true;
    error.textContent=quantity>first.qty?'Checking current stock…':'';
    try{
      const reason=quantity>first.qty?await verifyIncrease(first,quantity):'';
      if(reason){error.textContent=reason;return;}
      const items=cart.read(), item=items.find(i=>same(i,initial));
      if(!item||item.qty!==initial.qty||item.color!==first.color||item.cond!==first.cond){
        error.textContent='This list changed. Close and reopen the quantity editor.';return;
      }
      // Existing storefrontUnit is intentionally preserved. A storefront
      // toggle still owns exactly one unit; it never erases a manually set lot.
      item.qty=quantity;
      cart.write(items);
      // Existing cart-page storage listener reconciles and re-renders totals/stock.
      window.dispatchEvent(new StorageEvent('storage',{key:cart.key}));
      if(status)status.textContent=(item.name||item.no)+': quantity '+quantity+'.';
      dialog.close();
    }catch(_){error.textContent='Could not save the quantity. Try again.';}
    finally{saving=false;submit.disabled=false;input.disabled=false;cancel.disabled=false;if(dialog.open)input.focus();}
  });
})();