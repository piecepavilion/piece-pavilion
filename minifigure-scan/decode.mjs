import {normalizeCode} from './scanner-core.mjs';

let wasmSetup=null;
function readyWasm() {
  if (wasmSetup) return wasmSetup;
  wasmSetup = (async()=>{
    const wasm = window.ZXingWASM;
    if (!wasm?.prepareZXingModule || !window.ScannerWasmBytes) return null;
    try {
      const bytes=Uint8Array.from(atob(window.ScannerWasmBytes),c=>c.charCodeAt(0));
      await wasm.prepareZXingModule({overrides:{wasmBinary:bytes,locateFile(){return new URL('./vendor/zxing_reader.wasm',document.baseURI).href;}},fireImmediately:true});
      return wasm;
    } catch { return null; }
  })();
  return wasmSetup;
}
async function wasmRead(frame,variant) {
  const wasm=await readyWasm();
  if(!wasm)return null;
  try {
    const codes=await wasm.readBarcodes(frame,{formats:['DataMatrix'],tryHarder:true,
      tryRotate:true,tryInvert:true,tryDownscale:true,maxNumberOfSymbols:4,
      binarizer:variant==='global'?'GlobalHistogram':'LocalAverage'});
    const valid=codes.filter(code=>!code.error&&normalizeCode(code.text));
    if(valid.length===1)return {raw:valid[0].text};
    if(valid.length>1)return {multiple:true};
  } catch {
    wasmSetup=Promise.resolve(null);
  }
  return null;
}
// Only ECC200 Data Matrix, never a generic QR/UPC guess. ZXing applies its
// format and ECC checks; expected no-read errors aren't camera errors.
export function makeDecoder(zx, canvas, ctx) {
  if (!(zx?.DataMatrixReader && zx.RGBLuminanceSource && zx.BinaryBitmap && zx.HybridBinarizer && ctx)) return null;
  const decoder = new zx.DataMatrixReader();
  const expected = [zx.NotFoundException,zx.ChecksumException,zx.FormatException,zx.ReaderException]
    .filter(cls => typeof cls === 'function');
  function fromGrey(gray,w,h,variant) {
    const source = new zx.RGBLuminanceSource(gray,w,h);
    const binarizer = variant==='global' && zx.GlobalHistogramBinarizer
      ? new zx.GlobalHistogramBinarizer(source) : new zx.HybridBinarizer(source);
    try {
      const raw = decoder.decode(new zx.BinaryBitmap(binarizer)).getText();
      return normalizeCode(raw) ? {raw} : {other:true};
    } catch (e) {
      if (!expected.some(Cls=>e instanceof Cls)) throw e;
      return null;
    }
  }
  return async (image,box,variant,target,rotation=0)=>{
    const sample=variant.startsWith('sample');
    const scale=Math.min(target/Math.max(box.w,box.h),variant==='plain'?1:sample?4:1.6);
    const ow=Math.max(1,Math.round(box.w*scale)), oh=Math.max(1,Math.round(box.h*scale));
    const tall=Math.abs(rotation)%180===90;
    const w=canvas.width=tall?oh:ow,h=canvas.height=tall?ow:oh;
    ctx.setTransform(1,0,0,1,0,0);
    if(rotation){
      ctx.translate(w/2,h/2);
      ctx.rotate(rotation*Math.PI/180);
    }
    ctx.imageSmoothingEnabled = scale <= 1 || sample;
    if(sample)ctx.imageSmoothingQuality='high'; else ctx.imageSmoothingQuality='low';
    ctx.drawImage(image,box.x,box.y,box.w,box.h,rotation?-ow/2:0,rotation?-oh/2:0,ow,oh);
    const frame=ctx.getImageData(0,0,w,h);
    const rgba=frame.data;
    if(variant==='plain') {
      const found=await wasmRead(frame,variant);
      if(found)return found;
    }
    const gray=new Uint8ClampedArray(w*h);
    const bins=variant==='stretch'||variant==='inverse'||variant==='soft'||sample?new Uint32Array(256):null;
    for(let i=0,j=0;i<rgba.length;i+=4,j++){
      const lum=(rgba[i]+rgba[i+1]+rgba[i+1]+rgba[i+2]+2)>>2;
      gray[j]=lum;if(bins)bins[lum]++;
    }
    if(bins){
      let lo=0,hi=255,cnt=0;
      const tail=Math.max(1,Math.floor(gray.length*.0025));
      for(;lo<255 && (cnt+=bins[lo])<tail;lo++) {}
      cnt=0;for(;hi>0 && (cnt+=bins[hi])<tail;hi--) {}
      if(hi-lo>=8) {
        const gain=255/(hi-lo);
        for(let i=0;i<gray.length;i++){
          const v=Math.max(0,Math.min(255,(gray[i]-lo)*gain));
          gray[i]=variant==='inverse'?255-v:v;
        }
      } else if(variant==='inverse') {
        for(let i=0;i<gray.length;i++)gray[i]=255-gray[i];
      }
    }
    if(variant==='soft'){
      // Smooth individual printer dots before finding the solid Data Matrix border.
      const input=gray.slice();
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
        const i=y*w+x;
        gray[i]=(input[i]*4+2*(input[i-1]+input[i+1]+input[i-w]+input[i+w])+
          input[i-w-1]+input[i-w+1]+input[i+w-1]+input[i+w+1]+8)>>4;
      }
    }
    if(variant==='sample-sharp'||variant==='sample-soft'){
      const input=gray.slice(), sharp=variant==='sample-sharp';
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
        const i=y*w+x;
        const blur=(input[i]*4+2*(input[i-1]+input[i+1]+input[i-w]+input[i+w])+
          input[i-w-1]+input[i-w+1]+input[i+w-1]+input[i+w+1]+8)>>4;
        gray[i]=sharp?input[i]+1.5*(input[i]-blur):blur;
      }
    }
    if(variant!=='plain'){
      for(let i=0,j=0;i<rgba.length;i+=4,j++)rgba[i]=rgba[i+1]=rgba[i+2]=gray[j];
      const found=await wasmRead(frame,variant);
      if(found)return found;
    }
    return fromGrey(gray,w,h,variant);
  };
}
