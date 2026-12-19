import {describeBackup,exportChecklist,importChecklist,sizeLimit,validateBackup} from './checklist-backup-codec.mjs?v=1';
const by=id=>document.getElementById(id);
const download=by('checklist-export'), file=by('checklist-import-file'), plan=by('checklist-import-plan');
const detail=by('checklist-import-description'), confirm=by('checklist-import-confirm'), cancel=by('checklist-import-cancel');
const status=by('checklist-backup-status');
let pending=null, generation=0;
function dismiss(){
  generation++;
  pending=null;
  plan.hidden=true;
  detail.textContent='';
  file.value='';
}
download.addEventListener('click',()=>{
  try{
    const text=exportChecklist();
    const size=describeBackup(validateBackup(text));
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='piece-pavilion-minifigure-checklist.json';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),60000);
    status.textContent=size.figures?'Backup downloaded. Keep it somewhere you can find again.':'An empty backup was downloaded. Check off some figures first if you want to save them.';
  }catch{status.textContent='Couldn’t download your checklist. Please try again.';}
});
file.addEventListener('change', async ()=>{
  const selected=file.files?.[0];
  dismiss();
  status.textContent='';
  if(!selected)return;
  const token=generation;
  if(selected.size>sizeLimit){status.textContent='Choose a checklist file smaller than 128 KB.';return;}
  try{
    const text=await selected.text();
    if(token!==generation)return;
    const info=describeBackup(validateBackup(text));
    const counted=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
    pending=text;
    detail.textContent='This file contains '+counted(info.figures,'figure')+' ('+counted(info.copies,'copy','copies')+') across '+counted(info.series,'series','series')+'. '+counted(info.changes,'figure')+' would be added or updated. For each figure, the higher count is kept.';
    plan.hidden=false;
    confirm.focus();
  }catch(err){
    if(token!==generation)return;
    status.textContent=err instanceof Error?err.message:'Couldn’t read this backup.';
  }
});
confirm.addEventListener('click',()=>{
  if(pending===null)return;
  const text=pending;
  dismiss();
  try{
    const {changed,failed}=importChecklist(text);
    status.textContent=failed?'Updated '+changed+' figures. '+failed+' series could not be saved because browser storage is unavailable or full. Keep the backup and try again.':changed?'Updated '+changed+' figures. Your existing counts were kept wherever they were higher.':'No changes needed. This browser already has those counts or higher.';
  }catch(err){status.textContent=err instanceof Error?err.message:'Couldn’t import this backup.';}
  file.focus();
});
cancel.addEventListener('click',()=>{
  dismiss();
  status.textContent='Import canceled. Your checklist was not changed.';
  file.focus();
});