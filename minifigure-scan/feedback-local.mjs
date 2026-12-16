const ratings = document.getElementById('scan-vote');
const buttons = [...ratings.querySelectorAll('button')];
let current = null;
const pressed = value => buttons.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.vote===value)));
document.addEventListener('piecepavilion:scanner-result',event=>{
  const active=event.detail?.kind==='rateable' && !!globalThis.crypto?.getRandomValues;
  current=active?{nonce:Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''),revision:0,wanted:null,accepted:null}:null;
  ratings.hidden=!active;
  pressed(null);
});
ratings.addEventListener('click',async event=>{
  const vote=event.target.closest('button')?.dataset.vote;
  const entry=current;
  if(!entry||!['correct','wrong'].includes(vote)||entry.wanted===vote||entry.revision>=12)return;
  const revision=++entry.revision;
  entry.wanted=vote;
  try{
    const reply=await fetch('/api/minifigure-scan-feedback/vote',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({nonce:entry.nonce,rating:vote,revision}),
      credentials:'omit',keepalive:true,redirect:'error',
    });
    if(!reply.ok||reply.status!==204)throw Error();
    if(current===entry&&entry.revision===revision){entry.accepted=vote;pressed(vote);}
  }catch{
    if(current===entry&&entry.revision===revision){entry.wanted=entry.accepted;pressed(entry.accepted);}
  }
});
