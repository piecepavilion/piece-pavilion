const root=document.getElementById('minifig-featured-editor');
const form=root.querySelector('form'), status=root.querySelector('[role=status]');
const slots=[...form.querySelectorAll('input')], button=form.querySelector('button');
let revision=null, ready=false;
const url=(action)=>'/employees/api/featured/'+action+'?surface=minifig-scan';
async function read(r){
  if(!r.headers.get('content-type')?.includes('application/json'))throw Error('The Minifig Scan save service is unavailable.');
  const result=await r.json();
  if(!r.ok)throw Error(result.issues?.map(x=>[x.id,x.message].filter(Boolean).join(': ')).join(' ')||result.error||'Could not save.');
  return result;
}
function fill(result){
  revision=result.revision??null;
  slots.forEach((input,i)=>{input.value=result.ids[i]??'';});
}
async function load(){
  try{
    const result=await read(await fetch(url('get'),{cache:'no-store'}));
    if(!Array.isArray(result.ids))throw Error('The Minifig Scan save service is not active.');
    fill(result);ready=true;button.disabled=false;status.textContent='Ready.';
  }catch(e){status.textContent=e.message;}
}
form.addEventListener('submit',async e=>{
  e.preventDefault();if(!ready||button.disabled)return;
  button.disabled=true;status.textContent='Checking BrickLink stock and photos…';
  try{
    const ids=slots.map(input=>input.value.trim()).filter(Boolean);
    const result=await read(await fetch(url('save'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({revision,ids})}));
    if(!result.ok||!Array.isArray(result.items))throw Error('Save not confirmed.');
    fill(result);status.textContent=result.items.length?'Saved '+result.items.length+' picks to Minifigure Scan.':'Saved. The carousel is hidden.';
  }catch(e){status.textContent=e.message;}
  finally{button.disabled=false;}
});
void load();
