(() => {
  const panel=document.getElementById('scanFeedbackNotes');
  const status=document.getElementById('scanFeedbackStatus');
  const list=document.getElementById('scanFeedbackWindows');
  if(!panel||!status||!list)return;
  let version=0;
  const render=async()=>{
    if(!panel.open)return;
    const v=++version;
    try{
      const r=await fetch('/employees/api/minifigure-scan-feedback/notes',{cache:'no-store',credentials:'same-origin',redirect:'error'});
      if(!r.ok)throw Error();
      const rows=await r.json();
      if(v!==version||!panel.open)return;
      if(!Array.isArray(rows)||rows.length>672)throw Error();
      const out=[];
      for(const row of rows){
        if(!Number.isSafeInteger(row?.windowStart)||!Number.isSafeInteger(row.correct)||!Number.isSafeInteger(row.wrong)||row.correct<0||row.wrong<0)throw Error();
        const li=document.createElement('li'), start=new Date(row.windowStart),end=new Date(row.windowStart+1800000);
        const date=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
        const time=new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'});
        li.textContent=date.format(start)+' to '+time.format(end)+': '+row.correct+' correct, '+row.wrong+' wrong';
        out.push(li);
        if(out.length>=48)break;
      }
      list.replaceChildren(...out);
      status.textContent=out.length?'':'No completed voting windows yet.';
    }catch{
      if(v!==version||!panel.open)return;
      list.replaceChildren();
      status.textContent='Feedback report unavailable. Your notes were not changed.';
    }
  };
  panel.addEventListener('toggle',render);
  window.setInterval(render,60000);
})();
