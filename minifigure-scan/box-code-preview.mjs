import {normalizeCode} from './scanner-core.mjs?v=20261216-19';
const mightyMachinesURL='https://minifigurescanner.com/mighty-machines';
const mightyMachineNames=['Road Roller','Wheel Loader','Dump Truck','Cement Truck','Wrecking Ball Crane','Excavator','Mobile Crane','Bulldozer'];
// Published Series 1 box identifiers only. Never apply them to Series 2 or
// describe a region or an opened-box verification based on them.
export function publishedModel(raw){
 const code=normalizeCode(raw);
 if(!code||+code<6590734||+code>6590749)return null;
 const fields=raw.trim().split(/[\x1d \t\r\n]+/);
 const factory=+code<6590742?'S6':'R6';
 if(fields.length>1&&!new RegExp('^\\d{2,4}'+factory+'$').test(fields[1]))return null;
 const index=(+code-6590734)%8;
 return {code,set:'42233',series:'Technic Mighty Machines Series 1',
  figure:mightyMachineNames[index],figureId:'mmach01-'+(index+1),model:true,source:mightyMachinesURL};
}
import { publishedCodes } from './box-code-data.mjs';
export const codeCatalogURL = 'https://github.com/le0pard/lego-scanner/tree/b932628b71db622b133de50eb93c580ab0393dd3/src/lib/data';
// Sold-market data is not inferred from a factory marker. These are reference
// photos from LEGO-supplied Australian press samples, not US retail boxes.
const pressSampleCodes=Object.freeze({
 '6652344 143S6 16719492 001390':'2Q8A7964.jpg',
 '6652345 342S6 16719496 004636':'2Q8A7961.jpg',
 '6652346 342S6 16719497 000997':'2Q8A7954.jpg',
 '6652348 443S6 16719499 006573':'2Q8A7962.jpg',
 '6652349 343S6 16719500 008196':'2Q8A7963.jpg',
 '6652351 443S6 16719502 005213':'2Q8A7965.jpg',
 '6652355 343S6 16719495 006924':'2Q8A7966.jpg',
 '6652353 343S6 16719493 005462':'2Q8A7955.jpg',
 '6652350 443S6 16719501 002226':'2Q8A7957.jpg',
 '6652352 343S6 16719503 001394':'2Q8A7958.jpg',
 '6652354 443S6 16719494 003338':'2Q8A7959.jpg',
 '6652347 641S6 16719498 005943':'2Q8A7960.jpg',
});
// These exact D&D identifiers have conflicting opened-box reports. Do not
// resolve them by date/plant marker or extend the block to other identifiers.
// See https://www.brickfanatics.com/explanation-for-lego-dungeons-dragons-codes
// and https://www.collexstash.com/collections/lego/lego-minifigures-dungeons-dragons
const disputed = new Set(['6506741','6506744','6502847']);
export const isDisputedBoxCode=code=>disputed.has(code);
export function publishedCandidate(raw){
 if(typeof raw!=='string'||raw.length>96)return null;
 const fields=raw.trim().split(/[\x1d \t\r\n]+/);
 if(fields.length<3||fields.length>10||!/^\d{7}$/.test(fields[0]))return null;
 const marker=fields[1].match(/^\d{2,4}([RS]\d)$/)?.[1];
 if(!marker||!fields.slice(2).every(s=>/^\d{1,16}$/.test(s)))return null;
 const code=fields[0];
 if(isDisputedBoxCode(code)||!Object.hasOwn(publishedCodes,code))return null;
 const [batch,set,series,figure]=publishedCodes[code];
 if(batch!==marker)return null;
 const sample=pressSampleCodes[fields.join(' ')];
 return {code,batch,set,series,figure,
  figureId:set==='71053'&&figure==='Puss in Boots'?'colshr02':null,
  sample:sample?'https://ramblingbrick.com/wp-content/uploads/2026/12/'+sample:null};
}
