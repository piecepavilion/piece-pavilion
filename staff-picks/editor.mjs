import {createEditor,validLots} from './staff-picks-core.mjs';
import {readBannerInventory} from './verified-inventory.mjs';
const panel=document.getElementById('staff-picks-editor');
const json=async r=>{const v=await r.json();if(!r.ok)throw Error(v.error||'Staff Picks service unavailable.');return v;};
if(panel&&!panel.hidden)createEditor(panel,{
  read:()=>fetch('/employees/api/staff-picks',{cache:'no-store'}).then(json),
  loadInventory:async()=>{const {result}=await readBannerInventory();if(!result.size)throw Error('Verified inventory unavailable.');return result;},
  save:async body=>{
    const v=await fetch('/employees/api/staff-picks',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(json);
    if(v.version!==1||!validLots(v.lots)||JSON.stringify(v.lots)!==JSON.stringify(body.lots))throw Error('Save not confirmed.');
    const live=await fetch('/staff-picks/config.json',{cache:'no-store'}).then(json);
    if(live.revision!==v.revision||JSON.stringify(live.lots)!==JSON.stringify(v.lots))throw Error('Save acknowledged, but public read-back did not confirm. Reload before trying again.');
    return v;
  }
});

