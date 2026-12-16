const note=document.getElementById('public-scanner-note');
const content=document.getElementById('public-scanner-note-text');
if(note&&content){
  try{
    const r=await fetch('/api/minifigure-scan-note',{credentials:'omit',redirect:'error',cache:'no-store'});
    if(r.ok){
      const {text}=await r.json();
      if(typeof text==='string'&&text.length<=280&&text.trim()){content.textContent=text;note.hidden=false;}
    }
  }catch{}
}
