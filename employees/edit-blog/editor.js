(() => {
"use strict";
const $=id=>document.getElementById(id);
const API="/employees/api/blog/edit-published";
const status=s=>{$("status").textContent=s;};
const editor=$("editor"), save=$("save"), confirmation=$("confirm");
const words=$("words"), file=$("file"), canvas=$("new-cover");
const W=1200,H=675;
let posts=[], active=null, busy=false, opening=0, sourcePick=0, cleanImage=null, cleanPng="", coverChanged=false, pending=null;
const writing=new Map();
const png=c=>c.toDataURL("image/png").split(",")[1];
const element=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const thumbURL=(value, postSlug)=>{
  if(typeof value!=="string"||!value.startsWith("/")||value.startsWith("//")||value.includes("..")||!/[a-z0-9\-]/.test(postSlug)) return "";
  const u=new URL(value,location.origin);
  return u.origin===location.origin&&(/^\/(?:thumb|og)\//.test(u.pathname)||u.pathname.startsWith("/blog/"+postSlug+"/"))?u.href:"";
};
async function request(path="", edit){
  const r=await fetch(API+path,{credentials:"same-origin",cache:"no-store",...(edit?{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(edit)}:{})});
  if(!r.headers.get("content-type")?.includes("application/json")) {
    if(r.status===401||r.status===403||r.redirected) throw Error("Sign in to Staff and reload Edit Blog.");
    throw Error("Edit Blog isn’t connected yet. No changes were saved.");
  }
  const j=await r.json();
  if(!r.ok) throw Error(j.error||"Couldn’t complete this edit.");
  return j;
}
function dirty(){
  return !!active&&($("title").value.trim()!==active.title||$("summary").value.trim()!==active.summary||
    coverChanged||[...writing.values()].some(x=>x.old!==x.control.value));
}
function showList(){
  const query=$("search").value.trim().toLowerCase();
  const visible=posts.filter(p=>(p.title+" "+p.slug).toLowerCase().includes(query));
  $("count").textContent=visible.length+" of "+posts.length+" published";
  const items=visible.map(post=>{
    const li=element("li",""), b=element("button",post.title);
    b.type="button";
    b.setAttribute("aria-current",post.slug===active?.slug?"true":"false");
    if(post.date) b.append(element("small",post.date));
    b.addEventListener("click",()=>open(post.slug));
    li.append(b);return li;
  });
  $("posts").replaceChildren(...items);
}
function picture(url){
  return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error("This cover could not be opened."));i.src=url;});
}
function drawBase(target, im){
  const c=target.getContext("2d");
  c.fillStyle="#101828";c.fillRect(0,0,W,H);
  const r=Math.min(W/im.naturalWidth,H/im.naturalHeight),w=Math.round(im.naturalWidth*r),h=Math.round(im.naturalHeight*r);
  c.drawImage(im,Math.round((W-w)/2),Math.round((H-h)/2),w,h);
}
function redraw(){
  canvas.hidden=!cleanImage;
  $("cover-empty").hidden=!!cleanImage;
  if(!cleanImage)return;
  drawBase(canvas,cleanImage);
  const label=words.value.trim();
  if(!label)return;
  const c=canvas.getContext("2d");
  let size=70;
  do {c.font="800 "+size+"px system-ui, sans-serif";size-=2;} while(c.measureText(label).width>W-104&&size>20);
  c.fillStyle="rgba(6,13,25,.83)";c.fillRect(0,H-112,W,112);
  c.fillStyle="white";c.textAlign="center";c.textBaseline="middle";c.fillText(label,W/2,H-54);
}
function resetCover(){
  sourcePick++;
  cleanImage=null;cleanPng="";coverChanged=false;
  file.value="";words.value=active?.coverWords||"";words.disabled=true;
  canvas.hidden=true;$("cover-empty").hidden=false;$("reset-cover").hidden=true;
  $("cover-status").textContent="";
  if(active?.coverSource){
    const loaded=sourcePick;
    const url=thumbURL(active.coverSource,active.slug);
    if(!url) return;
    picture(url).then(im=>{
      if(loaded!==sourcePick)return;
      cleanImage=im;words.disabled=false;redraw();
    }).catch(()=>{if(loaded===sourcePick)$("cover-status").textContent="Stored clean cover unavailable. You can upload another.";});
  }
}
function render(post){
  active=post;pending=null;confirmation.hidden=true;writing.clear();
  $("open-title").textContent=post.title;
  $("open-date").textContent=post.date?"Originally published "+post.date:"Already published";
  $("title").value=post.title;$("summary").value=post.summary;
  $("live-link").href="/blog/"+post.slug+"/";
  $("old-cover").hidden=true;
  const src=thumbURL(post.cover,post.slug);
  if(src){$("old-cover").src=src;$("old-cover").hidden=false;} else $("old-cover").removeAttribute("src");
  $("image-note").textContent=post.imageCount?post.imageCount+" photo"+(post.imageCount===1?"":"s")+" in this article will stay untouched.":"This article currently has no photos in its writing.";
  const fields=post.writing.map(entry=>{
    const div=element("div",""), label=element("label",entry.label+" "+(entry.id+1));
    const input=document.createElement("textarea");
    input.id="article-text-"+entry.id;
    label.htmlFor=input.id;input.value=entry.text;input.maxLength=12000;
    input.rows=entry.text.length>100?Math.min(8,Math.ceil(entry.text.length/95)+1):2;
    writing.set(entry.id,{old:entry.text,control:input});
    div.append(label,input);return div;
  });
  $("writing").replaceChildren(...fields);
  resetCover();showList();$("empty").hidden=true;editor.hidden=false;
}
async function open(slug, replaced=false){
  if(busy||slug===active?.slug&&!replaced)return;
  if(!replaced&&dirty()&&!window.confirm("Discard your unsaved edits and open a different blog?"))return;
  const pick=++opening;
  status("Opening published blog…");
  try{
    const current=await request("/"+encodeURIComponent(slug));
    if(pick!==opening)return;
    render(current);status("");$("open-title").focus({preventScroll:true});
  }catch(e){if(pick===opening)status(e.message);}
}
$("search").addEventListener("input",showList);
$("old-cover").addEventListener("error",()=>{$("old-cover").hidden=true;});
file.addEventListener("change",async()=>{
  const selected=file.files[0];
  if(!selected)return;
  if(!["image/png","image/jpeg","image/webp"].includes(selected.type)||selected.size>12*1024*1024){
    $("cover-status").textContent="Use a PNG, JPEG or WebP image under 12 MB.";file.value="";return;
  }
  const token=++sourcePick,url=URL.createObjectURL(selected);
  try {
    const image=await picture(url);
    if(token!==sourcePick)return;
    if(image.naturalWidth<50||image.naturalHeight<50||image.naturalWidth*image.naturalHeight>45000000) throw Error("Use an image at least 50 pixels wide and tall, under 45 megapixels.");
    const original=document.createElement("canvas");original.width=W;original.height=H;
    drawBase(original,image);
    const data=png(original);
    if(data.length>4*1024*1024) throw Error("This image is too large after fitting. Try a smaller image.");
    cleanImage=image;cleanPng=data;words.disabled=false;coverChanged=true;$("reset-cover").hidden=false;
    redraw();$("cover-status").textContent="Whole image fitted without cropping. Confirm that you own or have permission to publish it.";
  }catch(e){if(token===sourcePick){file.value="";$("cover-status").textContent=e.message;}}
  finally{URL.revokeObjectURL(url);}
});
words.addEventListener("input",()=>{coverChanged=!!cleanPng||words.value.trim()!==active?.coverWords;$("reset-cover").hidden=!coverChanged;redraw();});
$("reset-cover").addEventListener("click",resetCover);
editor.addEventListener("input",()=>{pending=null;confirmation.hidden=true;});
editor.addEventListener("submit",e=>{
  e.preventDefault();
  if(busy||!active)return;
  if(!dirty()){status("Nothing has changed yet.");return;}
  const edit={revision:active.revision,confirm:true}, list=[];
  if($("title").value.trim()!==active.title){edit.title=$("title").value.trim();list.push("title");}
  if($("summary").value.trim()!==active.summary){edit.summary=$("summary").value.trim();list.push("listing summary");}
  const changes=[...writing].filter(([,x])=>x.old!==x.control.value).map(([id,x])=>({id,text:x.control.value}));
  if(changes.length){edit.writing=changes;list.push(changes.length+" writing edit"+(changes.length===1?"":"s"));}
  if(coverChanged){
    const label=words.value.trim();
    if(!cleanImage){status("Upload a clean image without words first.");return;}
    if(label&&!/^\p{L}[\p{L}\p{M}\p{N}'’\-]* \p{L}[\p{L}\p{M}\p{N}'’\-]*$/u.test(label)){status("Use a two-word cover title, like Holiday Deals.");words.focus();return;}
    redraw();edit.cover={words:label,composedPng:png(canvas),...(cleanPng?{cleanPng}:{})};
    list.push("cover image and words");
  }
  pending=edit;$("changes").textContent="Changes to save: "+list.join(", ")+".";
  status("");confirmation.hidden=false;save.focus();
});
$("back").addEventListener("click",()=>{pending=null;confirmation.hidden=true;$("review").focus();});
save.addEventListener("click",async()=>{
  if(!pending||busy||!active)return;
  const slug=active.slug, prior=pending;
  busy=true;++opening;save.disabled=true;
  const controls=[...editor.querySelectorAll("input,textarea,button")].map(e=>[e,e.disabled]);
  controls.forEach(([e])=>{e.disabled=true;});
  status("Saving changes to the live blog…");
  try{
    const result=await request("/"+slug,prior);
    pending=null;confirmation.hidden=true;
    try {
      const post=await request("/"+slug);
      const li=posts.find(x=>x.slug===slug);if(li)Object.assign(li,{title:post.title,cover:post.cover});
      render(post);status(result.message||"No changes needed.");
    } catch { active=null;editor.hidden=true;$("empty").hidden=false;status("Saved. Reload Edit Blog to view the new revision."); }
  }catch(e){status(e.message);}
  finally{busy=false;controls.forEach(([e,was])=>{if(e!==words)e.disabled=was;});words.disabled=!cleanImage;save.disabled=false;}
});
window.addEventListener("beforeunload",e=>{if(dirty()&&!busy){e.preventDefault();e.returnValue="";}});
request().then(data=>{posts=data.posts;$("search").disabled=false;showList();status("");}).catch(e=>{status(e.message);});
})();
