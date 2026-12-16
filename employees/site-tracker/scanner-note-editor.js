(() => {
  const get=id=>document.getElementById(id);
  const box=get('scannerNoteText'),publish=get('scannerNotePublish'),form=get('scannerNoteForm');
  if(!box||!publish||!form)return;
  const url='/employees/api/minifigure-scan-feedback/scanner-note';
  const status=get('scannerNoteStatus'),preview=get('scannerNotePreview'),count=get('scannerNoteCount');
  let revision=null,saved='',busy=false;
  function draw(){
    preview.textContent=box.value.trim()||'No note';
    count.textContent=box.value.length+' / 280';
    publish.disabled=busy||revision===null||box.value.trim()===saved;
    publish.textContent=box.value.trim()?'Publish note':'Remove published note';
  }
  box.addEventListener('input',draw);
  async function request(opts={}){
    const r=await fetch(url,{credentials:'same-origin',cache:'no-store',redirect:'error',...opts});
    if(!r.ok)throw new Error(r.status===409?'This note changed in another tab. Copy your draft and reload before publishing.':'Couldn’t reach the scanner note service.');
    return r.json();
  }
  request().then(x=>{
    if(typeof x.text!=='string'||!Number.isSafeInteger(x.revision))throw Error();
    saved=x.text;revision=x.revision;box.value=saved;box.disabled=false;status.textContent=saved?'A note is live.':'No note is live.';draw();
  }).catch(()=>{status.textContent='Couldn’t load the scanner note.';});
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(publish.disabled)return;
    const text=box.value.trim();busy=true;box.disabled=true;draw();
    try{
      const res=await request({method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text,revision})});
      if(!res.ok||res.text!==text||res.revision!==revision+1)throw Error('Could not verify the saved note.');
      saved=res.text;revision=res.revision;status.textContent=saved?'Published on Minifigure Scan.':'Removed from Minifigure Scan.';
    }catch(error){status.textContent=error.message;}
    finally{busy=false;box.disabled=false;draw();}
  });
})();
