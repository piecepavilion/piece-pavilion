const ET = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'
});
const types = new Set(['MINIFIG','PART','GEAR']);
const store = 'https://store.bricklink.com/PiecePavilion?itemID=';
export const dayAt = (now) => ET.format(now);
export function pickForDay(feed, now) {
  const day = dayAt(now);
  const row = feed?.days && Object.hasOwn(feed.days, day) ? feed.days[day] : null;
  if (!row || row.day !== day || !types.has(row.type) || typeof row.lot !== 'string' ||
      !/^[1-9][0-9]{0,15}$/.test(row.lot) || typeof row.name !== 'string' ||
      !row.name.trim() || row.name.length > 300) return null;
  const photo = row.photo;
  if (!photo || typeof photo.file !== 'string' ||
      !/^[a-z0-9][a-z0-9-]{0,70}\.(jpg|jpeg|png|webp)$/.test(photo.file)) return null;
  if (photo.rights === 'owner') return {...row, url:store+row.lot};
  if (photo.rights !== 'cc-by-sa-2' || typeof photo.credit !== 'string' ||
      !photo.credit.trim() || photo.credit.length > 120 ||
      typeof photo.source !== 'string' ||
      !/^https:\/\/www\.flickr\.com\/photos\/[a-zA-Z0-9@_-]+\/[0-9]+\/$/.test(photo.source)) return null;
  return {...row, url:store+row.lot};
}
export function startSpotlight(root, {now=()=>new Date(), fetcher=fetch, makeImage=()=>new Image()}={}) {
  let loadedDay='', loading=false, attemptDay='', attemptTime=-Infinity;
  const get = (key) => root.querySelector('[data-spotlight-'+key+']');
  async function refresh() {
    const day=dayAt(now());
    if (day===loadedDay || loading) return;
    root.hidden=true;
    if (day===attemptDay && +now()-attemptTime<30000) return;
    attemptDay=day;
    attemptTime=+now();
    loading=true;
    try {
      const result=await fetcher('./item-of-the-day.json',{cache:'no-store',signal:AbortSignal.timeout(8000)});
      if (!result.ok) return;
      const row=pickForDay(await result.json(),now());
      if (!row) return;
      const image=makeImage();
      const src='./spotlight-photos/'+row.photo.file;
      image.src=src;
      await image.decode();
      if (row.day!==dayAt(now())) return;
      get('photo').src=src;
      get('photo').alt=row.name;
      get('name').textContent=row.name;
      get('link').href=row.url;
      const credited=row.photo.rights==='cc-by-sa-2';
      get('credit').hidden=!credited;
      if (credited) {
        get('source').href=row.photo.source;
        get('source').textContent=row.photo.credit;
        get('license').href='https://creativecommons.org/licenses/by-sa/2.0/';
        get('edit').textContent=row.photo.cropped===true?' · Cropped':'';
      }
      loadedDay=row.day;
      root.hidden=false;
    } catch {
      // Don't show a text-only card or an earlier day's pick.
    } finally {
      loading=false;
      // An in-flight fetch may have crossed midnight; the next check retries.
    }
  }
  return refresh;
}
if (typeof document !== 'undefined') {
  const root=document.getElementById('item-spotlight');
  if (root) {
    const refresh=startSpotlight(root);
    void refresh();
    setInterval(refresh,1000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
  }
}
