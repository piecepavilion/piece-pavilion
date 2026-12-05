(() => {
  'use strict';
  const current = new WeakMap();
  const reviewed = new WeakMap();
  // Only independently verified catalog entries get an exact set count.
  const verified = {
    '3024|8': {count:4, latest:2005},
  };
  const legacy = {8:'Brown (ID 8)'};
  function classify(part, color, type = '') {
    const id = String(part ?? '').trim().toLowerCase();
    const variant = Number(color);
    if ((type && type !== 'P') || !/^[a-z0-9][a-z0-9._+-]{0,79}$/i.test(id) ||
        !Number.isInteger(variant) || variant <= 0) return null;
    const record = Object.hasOwn(verified,id+'|'+variant) ? verified[id+'|'+variant] : null;
    const name = legacy[variant];
    if (!record && !name) return null;
    const query = new URLSearchParams({P:id,colorID:String(variant),in:'S',ov:'Y'});
    return {
      id, variant, name: name || 'BrickLink color '+variant, count: record?.count,
      latest: record?.latest, href: 'https://www.bricklink.com/catalogItemIn.asp?'+query,
    };
  }
  function openReview(tr, info, key, badge) {
    const dialog=document.createElement('dialog');
    if (typeof dialog.showModal !== 'function') return;
    dialog.className='xml-color-review-dialog';
    dialog.setAttribute('aria-label','Check BrickLink color');
    const title=document.createElement('h2');
    title.textContent='Check '+info.name;
    const fact=document.createElement('p');
    fact.textContent=info.count
      ? 'BrickLink lists part '+info.id+' in '+info.count+' sets in this exact color. The newest of those sets is from '+info.latest+'.'
      : 'You selected the older Brown, not Reddish Brown. Open the exact BrickLink catalog listing and check the shade before uploading.';
    const note=document.createElement('p');
    note.textContent='This is a reminder to check the piece, not a change to the color or the XML.';
    const link=document.createElement('a');
    link.href=info.href;
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.textContent='See sets in this exact BrickLink color';
    const controls=document.createElement('div');
    controls.className='xml-color-review-controls';
    const yes=document.createElement('button'), no=document.createElement('button');
    yes.type=no.type='button';
    yes.textContent='Mark reviewed (Enter)';no.textContent='Keep flag';
    yes.addEventListener('click',()=>{
      if(current.get(tr)===key) {
        reviewed.set(tr,key);
        tr.classList.remove('row-variant-review');
        badge.textContent='Reviewed';
        badge.classList.add('is-reviewed');
      }
      dialog.close();
    });
    no.addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>{dialog.remove();if(badge.isConnected&&!badge.hidden)badge.focus();},{once:true});
    controls.append(yes,no);dialog.append(title,fact,note,link,controls);
    document.body.append(dialog);dialog.showModal();yes.focus();
  }
  function update(tr,{part,color,type,condition}) {
    const badge=tr.querySelector('.xml-color-review');
    if(!badge) return;
    const info=classify(part,color,type);
    const key=info ? [info.id,info.variant,condition].join('|') : null;
    if(current.get(tr)!==key) reviewed.delete(tr);
    current.set(tr,key);
    const accepted=key!==null&&reviewed.get(tr)===key;
    badge.hidden=!info;
    badge.textContent=accepted?'Reviewed':'Check color';
    badge.classList.toggle('is-reviewed', accepted);
    tr.classList.toggle('row-variant-review', Boolean(info&&!accepted));
    badge.onclick=info ? ()=>openReview(tr,info,key,badge) : null;
  }
  window.PPXmlVariantReview=Object.freeze({classify,update});
})();
