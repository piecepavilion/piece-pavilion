import { publishedCandidate, publishedModel, codeCatalogURL, isDisputedBoxCode } from './box-code-preview.mjs?v=20261216-19';
import { lookUp, collectionEntry, appendBox, scanRegions, guideRect } from './scanner-core.mjs?v=20261216-19';
import {makeDecoder} from './decode.mjs';
import {copies, addCopy, checklistChanged, storageChanged, figureKey} from './collection.mjs?v=1';
import {archive} from './figures-model.mjs?v=20261216-12';
import { recordScanOutcome } from './scan-outcome.mjs';

const by = id => document.getElementById(id);
const view = by('camera-view'), video = by('camera'), status = by('status');
const start = by('start'), stop = by('stop'), next = by('next'), keep = by('keep');
const guide = by('guide'), photo = by('result-photo'), noPhoto = by('photo-unavailable');
const zoomRow=by('zoom-row'), zoom=by('zoom'), zoomValue=by('zoom-value'), photoInput=by('box-photo');
const canvas = by('frame'), ctx = canvas.getContext('2d', {willReadFrequently:true});
let cameraReadAttempts = 0, cameraReadStarted = null;
let generation = 0, stream = null, timer = null, result = null, boxes = [], checklistMatch = null;

function showCollectionAction(){
  const owned=checklistMatch?copies(checklistMatch.id,checklistMatch.name):0;
  keep.textContent=owned?`Add extra copy (${owned} owned)`:'Add to my collection';
}
window.addEventListener(checklistChanged,()=>{if(!keep.disabled&&checklistMatch)showCollectionAction();});
window.addEventListener('storage',e=>{if(!keep.disabled&&checklistMatch&&storageChanged(e,checklistMatch.id))showCollectionAction();});
const torch = by('torch'), torchNote = by('torch-note');
const recentKey = 'piecepavilion:scanner:recent:v1', recentLimit = 10;
let recent = readRecent();

function readRecent(){
  try {
    const rows = JSON.parse(localStorage.getItem(recentKey) || '[]');
    return Array.isArray(rows) ? rows.filter(row => row && typeof row.name === 'string' && row.name.trim() && row.name.length <= 160)
      .slice(0,recentLimit).map(({name,possible})=>({name,possible:possible===true})) : [];
  } catch { return []; }
}
function drawRecent(){
  const list = by('recent-items');
  list.replaceChildren();
  for(const item of recent){
    const li=document.createElement('li');
    li.textContent = item.name + (item.possible ? ' (possible match)' : '');
    list.append(li);
  }
  by('recent-count').textContent = String(recent.length);
  by('recent-empty').hidden = recent.length > 0;
  by('recent-clear').hidden = recent.length === 0;
}
function rememberScan(name,possible){
  if(typeof name !== 'string' || !name.trim()) return;
  recent = [{name:name.trim().slice(0,160),possible},...recent].slice(0,recentLimit);
  try{localStorage.setItem(recentKey,JSON.stringify(recent));}catch{}
  drawRecent();
}
by('recent-clear').addEventListener('click',()=>{
  recent=[];
  try{localStorage.removeItem(recentKey);}catch{}
  drawRecent();
  by('recent-scans').querySelector('summary')?.focus();
});
drawRecent();

function resetTorch(){
  torch.hidden=true;
  torch.disabled=false;
  torch.setAttribute('aria-pressed','false');
  torchNote.hidden=true;
  torchNote.textContent='';
}
function showTorch(track){
  try {
    const available = track?.getCapabilities?.().torch;
    torch.hidden = available!==true && !(Array.isArray(available) && available.includes(true) && available.includes(false));
  } catch { resetTorch(); }
}
torch.addEventListener('click',async()=>{
  const track=stream?.getVideoTracks()[0], token=generation;
  if(!track || torch.hidden || torch.disabled)return;
  torch.disabled=true;
  torchNote.hidden=true;
  torchNote.textContent='';
  const on=torch.getAttribute('aria-pressed')!=='true';
  try{
    await track.applyConstraints({advanced:[{torch:on}]});
    if(token!==generation)return;
    const actual=track.getSettings?.().torch;
    if(typeof actual==='boolean' && actual!==on)throw new Error('Flashlight did not switch');
    torch.setAttribute('aria-pressed',String(on));
  }catch{
    if(token!==generation)return;
    torchNote.hidden=false;
    torchNote.textContent='Couldn’t switch the flashlight. Try brighter light.';
  }finally{
    if(token===generation)torch.disabled=false;
  }
});

function emitResult(detail) {
  document.dispatchEvent(new CustomEvent('piecepavilion:scanner-result', {detail: Object.freeze({...detail})}));
}

function clearResult(keepPhoto=false) {
  if(!keepPhoto)dismissFocus();
  result = null;
  checklistMatch = null;
  by('result').hidden = true;
  photo.hidden = true;
  photo.removeAttribute('src');
  photo.alt = '';
  noPhoto.hidden = true;
  by('reported-result').hidden = true;
  for(const id of ['result-title','result-detail','reported-figure','reported-series','reported-note'])by(id).textContent='';
  by('reported-source').removeAttribute('href');
  emitResult({kind:'cleared'});
}

function previewCrop(){
  const w=video.videoWidth,h=video.videoHeight;
  const vw=view.clientWidth,vh=view.clientHeight;
  if(!w||!h||!vw||!vh)return null;
  const factor=Math.min(2.5,Math.max(1,Number(zoom.value)||1));
  const scale=Math.min(vw/w,vh/h)*factor;
  const cw=Math.min(w,Math.max(1,Math.floor(vw/scale)));
  const ch=Math.min(h,Math.max(1,Math.floor(vh/scale)));
  return {x:Math.floor((w-cw)/2),y:Math.floor((h-ch)/2),w:cw,h:ch,
    vw:Math.min(vw,cw*scale),vh:Math.min(vh,ch*scale)};
}
function positionGuide(){
  const crop=view.hidden?null:previewCrop();
  const rect=crop&&guideRect(crop.w,crop.h,crop.vw,crop.vh);
  if(!rect){guide.hidden=true;return;}
  guide.style.left=((view.clientWidth-crop.vw)/2+rect.left)+'px';
  guide.style.top=((view.clientHeight-crop.vh)/2+rect.top)+'px';
  guide.style.width=rect.side+'px';
  guide.style.height=rect.side+'px';
  guide.hidden=false;
}
function setPreviewZoom(){
  const factor=Math.min(2.5,Math.max(1,Number(zoom.value)||1));
  video.style.transform=factor===1?'':'scale('+factor+')';
  if(zoomValue)zoomValue.textContent=factor+'×';
  zoom.setAttribute('aria-valuetext',factor+' times');
  positionGuide();
}
zoom.addEventListener('input',setPreviewZoom);

function shutCamera() {
  generation++;
  cameraReadAttempts = 0;
  cameraReadStarted = null;
  resetTorch();
  clearTimeout(timer);
  timer = null;
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  video.pause();
  video.srcObject = null;
  view.hidden = true;
  zoomRow.hidden = true;
  zoom.value='1';
  setPreviewZoom();
  guide.hidden = true;
  stop.hidden = true;
  start.hidden = false;
  start.disabled = false;
}

function present(raw, saveRecent = true) {
  const candidate = lookUp(raw);
  if (candidate.kind === 'invalid') {
    status.textContent = 'That is not a recognized box-code format. Use the small square code, or enter exactly 7 digits.';
    return false;
  }
  shutCamera();
  result = candidate;
  checklistMatch = null;
  by('result').hidden = false;
  by('result-title').textContent = candidate.label;
  by('result-detail').textContent = candidate.kind === 'identified'
    ? 'Matched to a verified U.S. Series 30 box code.'
    : 'The code was read, but we don’t have a verified figure or model for this box.';
  photo.hidden = true;
  photo.removeAttribute('src');
  photo.alt = '';
  noPhoto.hidden = true;
  if (candidate.kind === 'identified') {
    if (candidate.photo) {
      photo.alt = 'LEGO minifigure: ' + candidate.label;
      photo.src = candidate.photo;
    } else {
      noPhoto.hidden = false;
    }
  }
  if(isDisputedBoxCode(candidate.code)){
    by('result-title').textContent='Ambiguous box code';
    by('result-detail').textContent='Collectors have found different figures with this code. It can’t reliably identify what’s inside.';
    by('reported-result').hidden=true;
    keep.hidden=true;
    keep.disabled=true;
    result=null;
    if(saveRecent) recordScanOutcome('unknown');
    emitResult({kind:'ambiguous',code:candidate.code});
    status.textContent='Code read, but the figure can’t be verified. Camera off.';
    return true;
  }
  const report=candidate.kind==='unknown' ? (publishedCandidate(raw)||publishedModel(raw)) : null;
  if (report) {
    by('result-title').textContent=report.sample?'Opened-box reference':report.model?'Possible Technic model':'Possible figure';
    by('result-detail').textContent=report.sample?'The scanned data matches one photographed press sample.':'The code was read. This match still needs a real-box check.';
    by('reported-figure').textContent=report.figure;
    by('reported-series').textContent=report.series+' · #'+report.set;
    by('reported-note').textContent=report.sample?'This exact box was opened in a review. Other batches can differ.':report.model?'This code matches a published model listing. Check the model when you open the box.':'The box code and factory marker match a published entry. Check the figure when you open the box.';
    by('reported-source').href=report.sample??report.source??codeCatalogURL;
  }
  by('reported-result').hidden=!report;
  if(saveRecent) recordScanOutcome(candidate.kind === 'identified' || report ? 'matched' : 'unknown');
  emitResult(candidate.kind === 'identified' || report ? {kind:'rateable'} : {kind:'not-rateable'});
  status.textContent = candidate.kind === 'identified' ? 'Figure identified. Camera off.' : (report ? 'Code read. Published lookup shown below. Camera off.' : 'Unknown figure. Camera off.');
  result=collectionEntry(candidate,report);
  if(result&&(candidate.kind==='identified'||(report&&!report.model))){
    const id=candidate.kind==='identified'?'71054':String(report.set);
    const wave=archive.find(w=>w.id===id);
    const name=wave?.figures.find(name=>figureKey(name)===figureKey(result.label));
    if(name)checklistMatch={id,name};
  }
  if(saveRecent && (candidate.kind==='identified' || report)) {
    rememberScan(candidate.kind==='identified' ? candidate.label : report.figure, candidate.kind!=='identified');
  }
  keep.hidden = !result;
  keep.disabled = !result;
  showCollectionAction();
  return true;
}

function liveAttempts(w,h) {
  const [center,full,...tiles]=scanRegions(w,h);
  const size=Math.min(w,h);
  const small=(fx,fy,fraction)=>{
    const side=Math.max(1,Math.round(size*fraction));
    return {x:Math.round((w-side)*fx),y:Math.round((h-side)*fy),w:side,h:side};
  };
  const close=small(.5,.5,.34);
  const fine=[small(.5,.70,.31),small(.37,.70,.31),small(.63,.70,.31),
              small(.43,.5,.30),small(.57,.5,.30)];
  // Keep the proven fast path. A smaller sampled crop is used only after
  // the ordinary attempts have exhausted the first pass.
  return [[center,'plain',930],[center,'stretch',930],[full,'plain',1170],
    ...tiles.map(tile=>[tile,'stretch',950]),[full,'stretch',1170],[center,'global',950],[center,'inverse',950],
    [close,'stretch',540],[close,'soft',260],...fine.map(tile=>[tile,'sample-sharp',315]),
    [close,'sample-soft',215]];
}

function tuneCamera(track) {
  try {
    const caps=track.getCapabilities?.();
    if (Array.isArray(caps?.focusMode) && caps.focusMode.includes('continuous')) {
      // A hint only. Not every iPhone lens or Safari version exposes this.
      track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});
    }
  } catch {}
}

// Hold the original photo only while the user can retry it. The crop is
// decoded at original pixels and never uploaded or saved.
const focusPanel=by('photo-focus'), focusOpen=by('photo-focus-open');
const focusImage=by('focus-image'), focusGuide=by('focus-guide');
const focusSize=by('focus-size'), focusButton=by('focus-rescan'), focusTarget=by('focus-target');
let focusURL=null, focusX=.5, focusY=.5;
function dismissFocus(){
  if(focusURL)URL.revokeObjectURL(focusURL);
  focusURL=null;
  focusImage.removeAttribute('src');
  focusPanel.hidden=true;
  focusOpen.hidden=true;
  focusButton.disabled=false;
}
function offerFocus(file, message){
  if(!focusURL)focusURL=URL.createObjectURL(file);
  focusOpen.hidden=false;
  status.textContent=message;
}
function focusGeometry(){
  const w=focusImage.naturalWidth,h=focusImage.naturalHeight;
  if(!(w>0&&h>0))return null;
  const side=Math.max(1,Math.round(Math.min(w,h)*Number(focusSize.value)/100));
  return {x:Math.max(0,Math.min(w-side,Math.round(w*focusX-side/2))),
    y:Math.max(0,Math.min(h-side,Math.round(h*focusY-side/2))),w:side,h:side};
}
function focusProjection(){
  const r=focusImage.getBoundingClientRect();
  const ratio=Math.min(r.width/focusImage.naturalWidth,r.height/focusImage.naturalHeight);
  if(!(ratio>0&&Number.isFinite(ratio)))return null;
  return {ratio,left:(r.width-focusImage.naturalWidth*ratio)/2,top:(r.height-focusImage.naturalHeight*ratio)/2,rect:r};
}
function displayFocus(){
  const crop=focusGeometry(), view=focusProjection();
  if(!crop||!view||focusPanel.hidden)return;
  Object.assign(focusGuide.style,{left:(view.left+crop.x*view.ratio)+'px',
    top:(view.top+crop.y*view.ratio)+'px',width:(crop.w*view.ratio)+'px',
    height:(crop.h*view.ratio)+'px'});
}
focusOpen.addEventListener('click',()=>{
  if(!focusURL)return;
  focusPanel.hidden=false;
  focusOpen.hidden=true;
  focusX=focusY=.5;
  focusSize.value='25';
  focusImage.src=focusURL;
  focusTarget.focus();
});
focusImage.addEventListener('load',displayFocus);
focusImage.addEventListener('error',()=>{
  if(!focusURL)return;
  dismissFocus(); status.textContent='This photo could not be reopened. Choose a new photo.';
});
focusTarget.addEventListener('click',e=>{
  if(e.detail===0)return;
  const view=focusProjection();
  if(!view)return;
  focusX=Math.max(0,Math.min(1,(e.clientX-view.rect.x-view.left)/(focusImage.naturalWidth*view.ratio)));
  focusY=Math.max(0,Math.min(1,(e.clientY-view.rect.y-view.top)/(focusImage.naturalHeight*view.ratio)));
  displayFocus();
});
focusTarget.addEventListener('keydown',e=>{
  const delta={ArrowLeft:[-.03,0],ArrowRight:[.03,0],ArrowUp:[0,-.03],ArrowDown:[0,.03]}[e.key];
  if(!delta)return;
  e.preventDefault();
  focusX=Math.max(0,Math.min(1,focusX+delta[0]));
  focusY=Math.max(0,Math.min(1,focusY+delta[1]));
  displayFocus();
});
focusSize.addEventListener('input',displayFocus);
window.addEventListener('resize',displayFocus);
window.addEventListener('pagehide',dismissFocus);
by('focus-cancel').addEventListener('click',()=>{
  shutCamera();dismissFocus();status.textContent='Photo discarded. Choose a photo or scan a box.';
  photoInput.focus();
});
focusButton.addEventListener('click',async()=>{
  const crop=focusGeometry();
  if(!focusURL||!crop||focusButton.disabled)return;
  shutCamera();clearResult(true);
  const token=++generation;
  const decoder=makeDecoder(window.ZXing,canvas,ctx);
  if(!decoder){status.textContent='Image scanning could not load. Enter the box code instead.';return;}
  focusButton.disabled=true;
  status.textContent='Checking the selected code on this device…';
  try{
    for(const [variant,w] of [['plain',1000],['sample',175],['stretch',900],['soft',180],['sample-sharp',234],['sample-soft',125],['inverse',900]]){
      const found=await decoder(focusImage,crop,variant,w);
      if(token!==generation)return;
      if(found?.multiple){status.textContent='More than one code is in the outline. Make it smaller and try again.';return;}
      if(found?.raw && present(found.raw)){dismissFocus();return;}
    }
    recordScanOutcome('unreadable');
    status.textContent='Still couldn’t read that square. Adjust the outline or try a sharper close-up.';
  }catch{
    if(token===generation)status.textContent='The selected area could not be read. Try a different photo.';
  }finally{
    if(token===generation)focusButton.disabled=false;
  }
});

async function scanPhoto(file) {
  if(!file) return;
  shutCamera();
  clearResult();
  const token=++generation;
  const decoder=makeDecoder(window.ZXing,canvas,ctx);
  if (!decoder) {status.textContent='Image scanning could not load. Enter the box code instead.';return;}
  if (file.size > 30*1024*1024 || !/^image\/(?:jpeg|png|webp|avif|heic|heif|gif|bmp)$/i.test(file.type)) {
    status.textContent='Choose a photo under 30 MB, such as JPEG or PNG, or enter the code below.';
    return;
  }
  status.textContent='Checking the photo on this device…';
  const url=URL.createObjectURL(file);
  const snap=new Image();
  try {
    await new Promise((resolve,reject)=>{snap.onload=resolve;snap.onerror=reject;snap.src=url;});
    if(token!==generation) return;
    const regions=scanRegions(snap.naturalWidth,snap.naturalHeight);
    if(!regions.length) throw new Error('Image dimensions unavailable');
    const [center,full,...tiles]=regions;
    // A broad shelf picture can contain several usable box codes even when
    // one full-frame detector pass finds only one. Verify before naming it.
    const cleanRaw=(raw)=>raw.trim().replace(/[\x1d \t\r\n]+/g,' ');
    async function confirmPhotoCode(raw) {
      if(Math.max(full.w,full.h)<450)return present(raw);
      const known=cleanRaw(raw);
      for(const fraction of [.32,.17]){
        const side=Math.max(1,Math.round(Math.min(full.w,full.h)*fraction));
        const nx=Math.min(15,Math.ceil((full.w-side)/(side*.57))+1);
        const ny=Math.min(15,Math.ceil((full.h-side)/(side*.57))+1);
        for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
          if(token!==generation)return true;
          const tile={x:Math.round((full.w-side)*x/Math.max(1,nx-1)),y:Math.round((full.h-side)*y/Math.max(1,ny-1)),w:side,h:side};
          const value=await decoder(snap,tile,fraction>.2?'plain':'sample',160);
          if(token!==generation)return true;
          if(value?.multiple||(value?.raw&&cleanRaw(value.raw)!==known)){
            offerFocus(file,'More than one small square code is visible. Zoom in on one code and try again.');return true;
          }
          if((y*nx+x)%8===0)await new Promise(resolve=>setTimeout(resolve,0));
        }
      }
      return present(raw);
    }
    const attempts=[
      [full,'plain',1600], [center,'stretch',1500],
      ...tiles.map(tile=>[tile,'plain',1600]),
      ...tiles.map(tile=>[tile,'stretch',1600]),
      [full,'stretch',1600], [center,'inverse',1600], [full,'inverse',1600],
      [center,'stretch',1600,90], [full,'stretch',1600,90],
      [center,'global',1350], [full,'global',1500],
    ];
    for(const args of attempts) {
      if(token!==generation) return;
      const value=await decoder(snap,...args);
      if(token!==generation)return;
      if(value?.multiple){offerFocus(file,'More than one small square code is visible. Zoom in on one code and try again.');return;}
      if(value?.raw && await confirmPhotoCode(value.raw))return;
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    if(Math.min(full.w,full.h)<=500){
      for(const crop of [full,center,...tiles]){
        for(const mode of ['sample','sample-sharp','sample-soft']){
          for(const scale of [150,240]){
            if(token!==generation)return;
            const value=await decoder(snap,crop,mode,scale);
            if(token!==generation)return;
            if(value?.multiple){offerFocus(file,'More than one small square code is visible. Zoom in on one code and try again.');return;}
            if(value?.raw && await confirmPhotoCode(value.raw))return;
          }
        }
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    const found=new Set();
    for(const fraction of [.30,.20]){
      const side=Math.max(1,Math.round(Math.min(full.w,full.h)*fraction));
      const nx=Math.min(14,Math.ceil((full.w-side)/(side*.6))+1);
      const ny=Math.min(14,Math.ceil((full.h-side)/(side*.6))+1);
      for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
        if(token!==generation)return;
        const tile={x:Math.round((full.w-side)*x/Math.max(1,nx-1)),y:Math.round((full.h-side)*y/Math.max(1,ny-1)),w:side,h:side};
        for(const [mode,target] of [['soft',180],['plain',105]]){
          const value=await decoder(snap,tile,mode,target);
          if(token!==generation)return;
          if(value?.raw)found.add(value.raw.trim().replace(/[\x1d \t\r\n]+/g,' '));
          if(value?.multiple||found.size>1){
            offerFocus(file,'More than one small square code is visible. Zoom in on one code and try again.');return;
          }
        }
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      if(found.size===1 && await confirmPhotoCode(found.values().next().value))return;
    }
    if(token===generation) {
      recordScanOutcome('unreadable');
      offerFocus(file,'Couldn’t read the code in that photo. Zoom in on one square or try a sharp close-up.');
    }
  } catch {
    if(token===generation) status.textContent='This photo couldn’t be opened or scanned. Try a JPG or PNG, or enter the code.';
  } finally {
    URL.revokeObjectURL(url);
    snap.removeAttribute('src');
  }
}

photoInput.addEventListener('change',()=>{
  const file=photoInput.files?.[0];
  photoInput.value='';
  if(file)scanPhoto(file);
});

async function openCamera(event) {
  const fromNext = event?.currentTarget===next;
  if (start.disabled || stream) return;
  clearResult();
  const decoder = makeDecoder(window.ZXing,canvas,ctx);
  if (!ctx || !decoder) {
    status.textContent = 'The camera decoder could not load. Try a box photo.';
    if(fromNext)start.focus();
    return;
  }
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    status.textContent = 'The camera needs an HTTPS page in Safari or another supported browser. Try a box photo.';
    if(fromNext)start.focus();
    return;
  }
  const token = ++generation;
  start.disabled = true;
  stop.hidden = false;
  if(fromNext)stop.focus({preventScroll:true});
  status.textContent = 'Allow camera access to scan a box.';
  try {
    const media = await navigator.mediaDevices.getUserMedia({
      audio:false, video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}
    });
    if (token !== generation || document.hidden) {
      media.getTracks().forEach(track => track.stop());
      return;
    }
    stream = media;
    const track=media.getVideoTracks()[0];
    tuneCamera(track);
    video.srcObject = media;
    view.hidden = false;
    video.muted = true;
    await video.play();
    if (token !== generation) return;
    start.hidden = true;
    showTorch(track);
    zoomRow.hidden = false;
    setPreviewZoom();
    if(fromNext || (window.matchMedia('(max-width:600px)').matches && view.getBoundingClientRect().bottom>window.innerHeight-48))
      view.scrollIntoView({block:'start'});
    status.textContent = 'Center one small square code. Hold still, tilt away from glare, and back up slightly if it looks blurry.';
    positionGuide();
    let pass=0, notice=false;
    const began=performance.now();
    cameraReadStarted=began;
    async function decode() {
      if(token!==generation)return;
      const t=performance.now();
      try {
        if(video.readyState>=2 && video.videoWidth && video.videoHeight) {
          const crop=previewCrop();
          if(crop){
            const attempts=liveAttempts(crop.w,crop.h);
            const [region,...options]=attempts[pass++%attempts.length];
            const decoded=await decoder(video,{...region,x:region.x+crop.x,y:region.y+crop.y},...options);
            if(token!==generation)return;
            cameraReadAttempts++;
            if(decoded?.multiple){status.textContent='Show just one box, then hold its small square in the guide.';}
            if(decoded?.raw && present(decoded.raw)) return;
          }
        }
        if(!notice && performance.now()-began>8500){
          notice=true;
          status.textContent='Still looking. Try brighter light, move the box a little farther away, or use a sharp box photo.';
        }
      } catch {
        shutCamera();
        status.textContent='Camera scanning ran into a problem. Use a photo or enter the code instead.';
        return;
      }
      // At most one decode per timer; back off on slower devices.
      if(token===generation)timer=setTimeout(decode,Math.max(110,Math.min(480,(performance.now()-t)*3)));
    }
    decode();
  } catch (err) {
    if (token !== generation) return;
    shutCamera();
    if(fromNext)start.focus();
    status.textContent = ['NotAllowedError','PermissionDeniedError','SecurityError'].includes(err?.name)
      ? 'Camera permission was not granted. Try a box photo, or allow camera access in your browser and try again.'
      : 'There is no usable camera right now. Try a box photo instead.';
  }
}

function drawList() {
  const root = by('items');
  root.replaceChildren();
  for (const [i, item] of boxes.entries()) {
    const li = document.createElement('li'), label = document.createElement('strong');
    const remove = document.createElement('button');
    label.textContent = item.label;
    const id=document.createElement('span');
    id.className='collection-id';
    id.textContent=item.figureId?' | ID '+item.figureId:' | Box ID '+item.code;
    label.append(id);
    remove.textContent = 'Remove';
    remove.type = 'button';
    remove.setAttribute('aria-label','Remove box ' + (i+1));
    remove.addEventListener('click',()=>{boxes = boxes.filter((_, index)=>index!==i);drawList();by('clear').focus();});
    li.append(label,remove);root.append(li);
  }
  by('count').textContent = String(boxes.length);
  by('empty').hidden = boxes.length > 0;
  by('clear').hidden = boxes.length === 0;
}

start.addEventListener('click',openCamera);
stop.addEventListener('click',()=>{
  if(cameraReadStarted!==null && cameraReadAttempts>=3 && performance.now()-cameraReadStarted>=8500)
    recordScanOutcome('unreadable');
  shutCamera();status.textContent='Camera off.';
});
next.addEventListener('click',openCamera);
keep.addEventListener('click',()=>{
  if (!result || keep.disabled) return;
  boxes = appendBox(boxes,result);
  keep.disabled=true;
  keep.textContent='Added';
  const added=checklistMatch?addCopy(checklistMatch.id,checklistMatch.name):null;
  status.textContent=added?(added.saved?'Added to your series checklist.':'Added for this visit. Browser storage is unavailable.'):'Added to this visit’s list.';
  drawList();
});
by('clear').addEventListener('click',()=>{boxes=[];drawList();status.textContent='List cleared.';start.focus();});
by('manual').addEventListener('submit',event=>{
  event.preventDefault();
  const field=by('code');
  clearResult();
  if (present(field.value, false)) field.value='';
  else field.focus();
});
window.addEventListener('pagehide',shutCamera);
document.addEventListener('visibilitychange',()=>{
  if (document.hidden && (stream || start.disabled)) {
    shutCamera();
    status.textContent='Camera stopped while this tab was out of view.';
  }
});

video.addEventListener('loadedmetadata',positionGuide);
video.addEventListener('resize',positionGuide);
window.addEventListener('resize',positionGuide);
if (typeof ResizeObserver === 'function') new ResizeObserver(positionGuide).observe(video);
photo.addEventListener('load',()=>{
  if (result?.kind === 'identified' && result.photo && photo.getAttribute('src') === result.photo) {
    noPhoto.hidden = true;
    photo.hidden = false;
  }
});
photo.addEventListener('error',()=>{
  if (result?.kind === 'identified' && result.photo && photo.getAttribute('src') === result.photo) {
    photo.hidden = true;
    noPhoto.hidden = false;
  }
});
