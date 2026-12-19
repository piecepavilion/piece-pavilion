(() => {
  'use strict';
  const ROOT='/employees/api/spotlight/clearance';
  const MAX_BYTES=65536, MAX_ROWS=30, VALID_CHECK_MS=10000;
  const lotPattern=/^\d{4,15}$/, catalogPattern=/^[a-z\d_.*-]{1,60}$/i;
  const allowedReceipt=new Set(['id','catalogNumber','regularCents','priorRate','appliedRate','priorCheckedAt','appliedCheckedAt','endsAt','priorTimeApproximate']);
  const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  const create=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const cents=n=>Number.isSafeInteger(n)&&n>=1&&n<=10000000;
  const rate=n=>Number.isInteger(n)&&n>=0&&n<=99;
  function iso(raw) {
    if(typeof raw!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(raw))return NaN;
    const t=Date.parse(raw);
    return Number.isFinite(t)&&new Date(t).toISOString()===raw.replace(/:(\d\d)Z$/,':$1.000Z')?t:NaN;
  }
  function parseReceipt(text) {
    if(typeof text!=='string'||!text.trim()||new TextEncoder().encode(text).length>MAX_BYTES)throw Error('Choose a private receipt no larger than 64 KB.');
    let packet;try{packet=JSON.parse(text);}catch(_){throw Error('This is not a valid JSON receipt.');}
    if(!packet||packet.version!==1||Object.keys(packet).some(k=>!['version','rows'].includes(k))||
       !Array.isArray(packet.rows)||packet.rows.length<1||packet.rows.length>MAX_ROWS)throw Error('Use a version 1 receipt with 1–30 exact lots.');
    const ids=new Set();
    return packet.rows.map((row,i)=>{
      const start=iso(row?.priorCheckedAt), applied=iso(row?.appliedCheckedAt), end=iso(row?.endsAt);
      if(!row||typeof row.id!=='string'||!lotPattern.test(row.id)||ids.has(row.id)||
        Object.keys(row).some(k=>!allowedReceipt.has(k))||
        typeof row.catalogNumber!=='string'||!catalogPattern.test(row.catalogNumber)||!cents(row.regularCents)||
        !rate(row.priorRate)||!rate(row.appliedRate)||row.appliedRate<1||row.appliedRate===row.priorRate||
        (row.priorTimeApproximate!==undefined&&typeof row.priorTimeApproximate!=='boolean')||
        !Number.isFinite(start)||!Number.isFinite(applied)||!Number.isFinite(end)||start>=applied||applied>end)
        throw Error('Receipt row '+(i+1)+' has missing, duplicate or unverified-looking details. Fix the receipt before reviewing.');
      ids.add(row.id);
      return {...row,start,applied,end};
    });
  }
  function checkReceipt(rows, response) {
    const {version,serverNow,checkedAt,lots}=response||{};
    if(version!==1||!Number.isSafeInteger(serverNow)||!Number.isSafeInteger(checkedAt)||checkedAt<=0||
      checkedAt>serverNow||serverNow-checkedAt>VALID_CHECK_MS||!Array.isArray(lots)||lots.length!==rows.length)
      throw Error('Fresh BrickLink verification was not available. No closeout file was created.');
    const facts=new Map();
    for(const lot of lots){
      if(!lot||typeof lot.id!=='string'||!lotPattern.test(lot.id)||facts.has(lot.id)||!rows.some(r=>r.id===lot.id))throw Error('The latest lookup returned ambiguous lot IDs.');
      facts.set(lot.id,lot);
    }
    return rows.map(row=>{
      const fact=facts.get(row.id);
      const result=(status,why)=>({row,status,why});
      if(row.applied>serverNow||row.start>serverNow)return result('skipped','Receipt verification time is in the future.');
      if(row.end>=serverNow)return result('waiting','This deal has not expired yet.');
      if(!fact)return result('skipped','There was no exact match.');
      if(fact.state==='ambiguous')return result('skipped','More than one record matched this lot.');
      if(!fact.deal)return result('skipped','No authoritative saved or archived timer matched this receipt.');
      if(!Number.isSafeInteger(fact.deal.revision)||fact.deal.revision<1||!['current','archive'].includes(fact.deal.source))
        return result('skipped','The timer could not be verified against a saved revision.');
      {
        const currentEnd=iso(fact.deal.endsAt);
        if(!Number.isFinite(currentEnd)||currentEnd>=serverNow)return result('waiting','This lot still has a saved active deal.');
        if(currentEnd!==row.end||fact.deal.discountPct!==row.appliedRate||
          fact.deal.regularCents!==row.regularCents||fact.deal.no!==row.catalogNumber)return result('skipped','The saved deal changed since this receipt.');
      }
      if(fact.state==='unavailable')return result('skipped','Not a current public, available lot. It may be sold out, private or deleted.');
      if(fact.state!=='verified'||!rate(fact.rate)||!cents(fact.regularCents)||!Number.isSafeInteger(fact.qty)||fact.qty<1)
        return result('skipped','Current rate or available quantity could not be verified.');
      if(fact.no!==row.catalogNumber||fact.regularCents!==row.regularCents)return result('skipped','Catalog number or regular price no longer matches this receipt.');
      if(fact.rate===row.priorRate)return result('restored','BrickLink already shows the prior rate.');
      if(fact.rate!==row.appliedRate)return result('skipped','The sale rate changed to '+fact.rate+'% after this receipt.');
      return result('eligible','Confirmed '+fact.rate+'% now. Ready to restore '+row.priorRate+'%.');
    });
  }
  function saleXML(verified, chosen) {
    if(!(chosen instanceof Set)||chosen.size<1)throw Error('Choose at least one eligible lot.');
    const selected=verified.filter(x=>chosen.has(x.row.id));
    if(selected.length!==chosen.size||selected.some(x=>x.status!=='eligible'||!lotPattern.test(x.row.id)||!rate(x.row.priorRate)))
      throw Error('One or more selected lots are no longer eligible. Review again.');
    return '<INVENTORY>\n'+selected.map(x=>'  <ITEM><LOTID>'+x.row.id+'</LOTID><SALE>'+x.row.priorRate+'</SALE></ITEM>').join('\n')+'\n</INVENTORY>\n';
  }
  async function request(params) {
    const r=await fetch(ROOT+'?'+new URLSearchParams(params),{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(22000)});
    if(r.status===401||r.status===403)throw Error('Sign in to Staff to use Clearance Closeout.');
    if(!r.ok)throw Error('Current BrickLink verification is unavailable. No closeout file was created.');
    let data;try{data=await r.json();}catch(_){throw Error('Staff verification is unavailable.');}
    if(data?.version!==1)throw Error('This Staff verification service is not available yet. No closeout file was created.');
    return data;
  }
  const defaultAPI={ping:()=>request({closeout:'ping'}),verify:ids=>request({closeout:'verify',lots:ids.join(',')})};
  function saveFile(xml) {
    const url=URL.createObjectURL(new Blob([xml],{type:'application/xml'}));
    const a=document.createElement('a');a.href=url;a.download='Piece Pavilion - Clearance SALE restore.xml';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function mount(root, api=defaultAPI, download=saveFile, isPreview=false) {
    const heading=create('h1','Clearance closeout');
    const nav=create('nav');nav.setAttribute('aria-label','Staff');
    if(!isPreview){const back=create('a','Back to Clearance editor');back.href='/employees/clearance/';nav.append(back);}
    const status=create('p','Checking Staff access…','closeout-status');status.setAttribute('role','status');
    root.append(nav,heading,status);
    try{const ping=await api.ping();if(ping?.version!==1)throw Error('Staff verification is unavailable.');}
    catch(e){status.textContent=e?.message||'Staff verification is unavailable.';return;}
    const header=create('p','Find expired offers that still have our Clearance rate on BrickLink. This is a download-only tool; it does not change BrickLink or your website.');
    const info=create('p','Start with a private receipt that records the rate verified before the sale, the applied rate verified afterward, and the latest approved expiry. Ended deals stay reviewable after they leave the public page. This tool does not guess past rates.','closeout-muted');
    const panel=create('section',undefined,'closeout-panel');
    const loadLabel=create('label','Choose a private JSON receipt');
    const file=create('input');file.type='file';file.accept='.json,application/json';loadLabel.htmlFor=file.id='closeout-file';
    const confirm=create('input');confirm.type='checkbox';confirm.id='closeout-confirm';
    const mandate=create('label','I checked this receipt against the private before-and-after records and the latest timer schedule.');
    mandate.htmlFor=confirm.id;
    const attest=create('div',undefined,'closeout-check');attest.append(confirm,mandate);
    const review=create('button','Check exact lots');review.type='button';review.disabled=true;
    if(!isPreview)panel.append(loadLabel,file);
    panel.append(attest,review);
    const results=create('section',undefined,'closeout-results');results.setAttribute('aria-label','Closeout review results');
    const exportButton=create('button',isPreview?'Show checked sample XML':'Download checked SALE-only XML');exportButton.type='button';exportButton.disabled=true;
    const footer=create('p','Only the checked exact lot IDs and their prior SALE rates are written to the file. A final fresh check runs before download. Only you can upload it to BrickLink. If you edit stock or prices afterward, download a new verified file.','closeout-muted');
    status.after(header,info,panel,results,exportButton,footer);
    status.textContent='Ready for a receipt.';
    let rows=[], report=[], chosen=new Set(), busy=false, selectionVersion=0;
    function buttons(){
      file.disabled=busy;confirm.disabled=busy;
      review.disabled=busy||!rows.length||!confirm.checked;
      exportButton.disabled=busy||!chosen.size||!confirm.checked||!report.length;
    }
    function render(){
      results.replaceChildren();
      if(!report.length)return;
      const groups=[['eligible','Eligible to restore'],['restored','Already restored'],['waiting','Still waiting'],['skipped','Skipped']];
      for(const [state,title] of groups){
        const items=report.filter(x=>x.status===state);
        if(!items.length)continue;
        const section=create('section',undefined,'closeout-panel');
        section.append(create('h2',title+' ('+items.length+')'));
        const list=create('ul');
        for(const x of items){
          const li=create('li');
          const id='closeout-select-'+x.row.id, text='#'+x.row.catalogNumber+' · Lot '+x.row.id;
          if(state==='eligible'){
            const item=create('input');item.id=id;item.type='checkbox';item.checked=chosen.has(x.row.id);item.disabled=busy;
            item.addEventListener('change',()=>{if(item.checked)chosen.add(x.row.id);else chosen.delete(x.row.id);buttons();});
            const label=create('label',text);label.htmlFor=id;
            const check=create('div',undefined,'closeout-check');check.append(item,label);li.append(check);
          }else li.append(create('strong',text));
          li.append(create('p',x.why,'closeout-muted'),create('p','Receipt: '+x.row.priorRate+'% before → '+x.row.appliedRate+'% applied · Ends '+eastern.format(x.row.end),'closeout-muted'));
          if(x.row.priorTimeApproximate)li.append(create('p','Before-sale check: approximately '+eastern.format(x.row.start),'closeout-muted'));
          list.append(li);
        }
        section.append(list);results.append(section);
      }
    }
    function clearResults(){report=[];chosen.clear();render();buttons();}
    async function loadText(text, name){
      const token=++selectionVersion;
      rows=[];confirm.checked=false;clearResults();
      try{
        const raw=await text;if(token!==selectionVersion)return;
        rows=parseReceipt(raw);
        status.textContent=name+' · '+rows.length+' receipt '+(rows.length===1?'row':'rows')+'. Confirm its source before checking.';
      }catch(e){if(token===selectionVersion)status.textContent=e?.message||'Could not read receipt.';}
      finally{if(token===selectionVersion)buttons();}
    }
    file.addEventListener('change',()=>{
      const selected=file.files?.[0];
      if(!selected){selectionVersion++;rows=[];confirm.checked=false;clearResults();status.textContent='Ready for a receipt.';return;}
      const body=selected.size<=MAX_BYTES?selected.text():Promise.reject(Error('Choose a private receipt no larger than 64 KB.'));
      loadText(body,selected.name);
    });
    confirm.addEventListener('change',()=>{if(!confirm.checked)clearResults();buttons();});
    async function verifyNow(){return checkReceipt(rows,await api.verify(rows.map(r=>r.id)));}
    review.addEventListener('click',async()=>{
      if(busy||!rows.length||!confirm.checked)return;
      clearResults();busy=true;buttons();status.textContent='Checking exact lot IDs and current BrickLink rates…';
      try{report=await verifyNow();status.textContent='Review complete. Check only the eligible lots you want in the file.';}
      catch(e){status.textContent=e?.message||'Verification could not finish.';}
      finally{busy=false;render();buttons();}
    });
    exportButton.addEventListener('click',async()=>{
      if(busy||!chosen.size||!confirm.checked)return;
      const selected=new Set(chosen);
      busy=true;render();buttons();status.textContent='Rechecking before the download…';
      try{
        report=await verifyNow();
        const xml=saleXML(report,selected);
        download(xml);
        status.textContent=(isPreview?'Showing sample XML for ':'Created a SALE-only file for ')+selected.size+(selected.size===1?' lot':' lots')+'. No inventory changed.';
      }catch(e){status.textContent=e?.message||'Could not create closeout XML. Nothing was changed.';chosen.clear();}
      finally{busy=false;render();buttons();}
    });
    return {loadText};
  }
  if(typeof window!=='undefined'){
    window.PPClearanceCloseout={mount};
    addEventListener('DOMContentLoaded',()=>{const root=document.getElementById('pp-closeout');if(root)mount(root);});
  }
  if(typeof module!=='undefined')module.exports={parseReceipt,checkReceipt,saleXML};
})();
