const note=document.getElementById('public-scanner-note');
const content=document.getElementById('public-scanner-note-text');
if(note&&content){
  const phoneSlot=document.getElementById('phone-scanner-note');
  const desktopSlot=note.parentElement;
  const phone=window.matchMedia('(max-width:600px)');
  const place=()=>{
    if(!phoneSlot)return;
    if(phone.matches)phoneSlot.append(note);
    else desktopSlot.prepend(note);
  };
  place();
  phone.addEventListener('change',place);
  try{
    const r=await fetch('/api/minifigure-scan-note',{credentials:'omit',redirect:'error',cache:'no-store'});
    if(r.ok){
      const {text}=await r.json();
      if(typeof text==='string'&&text.length<=280&&text.trim()){content.textContent=text;note.hidden=false;}
    }
  }catch{}
}
