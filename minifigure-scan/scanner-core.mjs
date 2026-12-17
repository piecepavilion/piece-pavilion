export const UNKNOWN = 'Unknown figure';
export const VERIFIED = Object.freeze({
  // Add an exact code only after documented, region-aware physical verification.
  // Keys are 7 ASCII digits; values must carry each corroborating source.
});

export function normalizeCode(raw) {
  if (typeof raw !== 'string') return null;
  // Accept the seven-digit box ID or the structured Data Matrix payload whose
  // first field is the ID. Do not extract digits from URLs, UPCs or arbitrary text.
  const value = raw.trim();
  if (value.length > 96) return null;
  const [code, lot, ...serial] = value.split(/[\x1d \t\r\n]+/);
  if (!/^[0-9]{7}$/.test(code)) return null;
  if (lot === undefined) return code;
  // Printed codes can contain an alphanumeric production marker such as 146R3.
  if (!/^(?:[0-9]{2,4}[A-Z][0-9]{1,2}|[0-9]{1,16})$/.test(lot) ||
      serial.length > 8 || !serial.every(field => /^[0-9]{1,16}$/.test(field))) return null;
  return code;
}

export function lookUp(raw, records = VERIFIED) {
  const code = normalizeCode(raw);
  if (!code) return { kind: 'invalid' };
  const entry = Object.hasOwn(records, code) ? records[code] : null;
  if (!entry || entry.set !== '71054' || entry.region !== 'US' ||
      typeof entry.figure !== 'string' || !entry.figure.trim() ||
      entry.checked !== true || !Array.isArray(entry.sources) ||
      new Set(entry.sources.filter(s => typeof s === 'string' && s.trim())).size < 2) {
    return { kind: 'unknown', code, label: UNKNOWN };
  }
  const figureId = typeof entry.figureId === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.figureId)
    ? entry.figureId : null;
  // The trusted verification table supplies photos under this prototype's static
  // figures/ directory. Never use anything supplied by the barcode or the user.
  const photo = figureId && typeof entry.photo === 'string' &&
    /^\.\/figures\/[a-z0-9]+(?:-[a-z0-9]+)*\.(?:webp|png|jpe?g|avif)$/.test(entry.photo)
    ? entry.photo : null;
  return { kind: 'identified', code, label: entry.figure, figureId, photo };
}

export function collectionEntry(candidate, report) {
  if(candidate?.kind==='identified')return candidate;
  if(candidate?.kind!=='unknown'||!report?.figure||report.code!==candidate.code)return null;
  return {kind:'reported',label:report.figure,code:report.code,figureId:report.figureId??null};
}

export function appendBox(list, result) {
  if (!result || !['reported', 'identified'].includes(result.kind)) return list;
  return [...list, {...result}];
}

export function scanCrop(width, height) {
  if (!(width > 0 && height > 0)) return null;
  const side = Math.max(1, Math.round(Math.min(width, height)*.68));
  return {x:Math.floor((width-side)/2),y:Math.floor((height-side)/2),side};
}

export function guideRect(sourceWidth, sourceHeight, screenWidth, screenHeight) {
  const crop = scanCrop(sourceWidth, sourceHeight);
  if (!crop || !(screenWidth > 0 && screenHeight > 0)) return null;
  const ratio = Math.min(screenWidth/sourceWidth, screenHeight/sourceHeight);
  return {
    left:(screenWidth-sourceWidth*ratio)/2 + crop.x*ratio,
    top:(screenHeight-sourceHeight*ratio)/2 + crop.y*ratio,
    side:crop.side*ratio
  };
}

export function scanRegions(w,h) {
  const center=scanCrop(w,h);
  if (!center) return [];
  // Start at the exact on-screen guide. Try full-frame and a small number of
  // overlapping, higher-resolution tiles if the code is small or off-center.
  const full={x:0,y:0,w,h};
  const size=Math.min(w,h), side=Math.max(1,Math.round(size*.59));
  const tile=(a,b)=>({x:Math.round((w-side)*a),y:Math.round((h-side)*b),w:side,h:side});
  return [{x:center.x,y:center.y,w:center.side,h:center.side},full,tile(.17,.20),tile(.83,.20),tile(.17,.80),tile(.83,.80),tile(.5,.5),tile(.5,.12),tile(.5,.88)];
}
