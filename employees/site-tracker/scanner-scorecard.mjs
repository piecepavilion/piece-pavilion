export const scanFields = ['matched', 'unreadable', 'unknown'];
export const voteFields = ['correct', 'wrong'];
const integer = n => Number.isSafeInteger(n) && n>=0;

export function parseScorecard(raw){
  if(!raw||raw.version!==1||!integer(raw.asOf)||!integer(raw.windowStart)||raw.windowStart>raw.asOf||
    (raw.collectionSince!==null&&(!integer(raw.collectionSince)||raw.collectionSince>raw.asOf))) return null;
  for(const [key, fields] of [['outcomes',scanFields],['votes',voteFields]]) {
    if(raw[key]!==null&&!fields.every(field=>integer(raw[key]?.[field]))) return null;
  }
  if(raw.collectionSince===null && raw.outcomes!==null) return null;
  return raw;
}

export function mountScorecard(doc, loadData = globalThis.fetch, options = {}){
  const at=id=>doc.getElementById(id), range=at('scannerScoreRange'), refresh=at('scannerScoreRefresh'), status=at('scannerScoreStatus');
  if(!range||!refresh||!status)return;
  let sequence=0;
  const write=(keys, group)=>keys.forEach(key=>{at('score-'+key).textContent=group===null?'—':group[key].toLocaleString('en-US');});
  const render = async () => {
    const current = ++sequence;
    const selected = ['24h','7d'].includes(range.value)?range.value:'1h';
    refresh.disabled=true;
    write(scanFields,null); write(voteFields,null);
    status.textContent='Loading scorecard…';
    try{
      const reply = await loadData('/employees/api/minifigure-scan-feedback/notes?view=scorecard&range='+selected, {cache:'no-store',credentials:'same-origin',redirect:'error'});
      if(!reply.ok)throw Error();
      const data = parseScorecard(await reply.json());
      if(current!==sequence)return;
      if(!data)throw Error();
      write(scanFields,data.outcomes); write(voteFields,data.votes);
      const when = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
      const prefix = options.example?'Preview with example data. ':'';
      if(data.outcomes===null)status.textContent=prefix+'Scan outcome data is not available yet. Votes are shown separately when available.';
      else if(data.collectionSince>data.windowStart)status.textContent=prefix+'Scan tracking started '+when.format(data.collectionSince)+'. Earlier attempts are not included.';
      else status.textContent=prefix+'Updated '+when.format(data.asOf)+'. Votes include only completed half-hour windows.';
    }catch{
      if(current!==sequence)return;
      status.textContent='Scorecard unavailable. Try refreshing. No counts have been assumed.';
    }finally{
      if(current===sequence)refresh.disabled=false;
    }
  };
  range.addEventListener('change',render);
  refresh.addEventListener('click',render);
  render();
  return render;
}

if(typeof document !== 'undefined' && document.getElementById('scannerScorecard')?.dataset.preview !== 'true') mountScorecard(document);
