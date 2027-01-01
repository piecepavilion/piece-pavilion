import {renderPublic,validLots} from './staff-picks-core.mjs';
import {readBannerInventory} from './verified-inventory.mjs';
const host=document.getElementById('staff-picks'),grid=document.getElementById('staff-picks-grid');
let pending=false;
async function refresh(){if(!host||!grid||pending||document.hidden)return;pending=true;try{
  const [config,{result}]=await Promise.all([fetch('/staff-picks/config.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Staff Picks unavailable');return r.json();}),readBannerInventory()]);
  if(config.version!==1||!validLots(config.lots))throw Error('Invalid Staff Picks');
  renderPublic(host,grid,config.lots,result);
}catch{renderPublic(host,grid,[],new Map());}finally{pending=false;}}
refresh();setInterval(refresh,120000);window.addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});

