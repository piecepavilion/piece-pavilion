import {waves,series30} from './wave-index.mjs';
import {publishedCodes} from './box-code-data.mjs';
const launch = '2027-01-01';
const epoch = Date.UTC(2026,11,15);
const keys=['month','day','year'];
const dtf=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
export function easternDay(now=new Date()){
  const parts=Object.fromEntries(dtf.formatToParts(now).filter(p=>keys.includes(p.type)).map(p=>[p.type,p.value]));
  return [parts.year,parts.month,parts.day].join('-');
}
const featuredNames=[
 'Spaceman','Spartan Warrior','Fisherman','Lawn Gnome','Graduate','Clockwork Robot','Galaxy Patrol',
 'Conquistador','Forest Maiden','Medusa','Gingerbread Man','Dapper Swashbuckler','Hot Dog Man',
 'Plant Monster','Shark Suit Guy','Babysitter','Corn Cob Guy','Birthday Cake Guy','Pizza Costume Guy',
 'Peapod Costume Girl','Centaur Warrior','Snow Guardian','Turkey Costume','Falconer',
 'Film Noir Detective','Alien Tourist','Wolfpack Beastmaster',null,'Bionicle Cosplayer','Cyber Samurai'
];
const disneyIds=new Set(['71012','71024','71038']);
const filmIds=new Set(['71019','71004','71023','71017','71020']);
const sportIds=new Set(['71014','8909']);
const picks={71012:'Mickey Mouse',71024:'Scrooge McDuck',71038:'Sorcerer Mickey',71053:'Puss in Boots'};
const nameGroups=new Map();
for(const [,id,,name] of Object.values(publishedCodes)){
 if(!nameGroups.has(id))nameGroups.set(id,new Set());
 nameGroups.get(id).add(name);
}
nameGroups.set('71054',new Set(series30));
export const categoryOrder=['Series 1–15','Series 16–30','Disney','Special Series','Ninjago & The LEGO Movies','Other & Sports'];
export const archive = [...waves].map(w=>{
 const num=w.group==='Numbered series'?Number(w.name.slice(7)):0;
 const cat=num?(num<=15?categoryOrder[0]:categoryOrder[1]):disneyIds.has(w.id)?'Disney':filmIds.has(w.id)?categoryOrder[4]:sportIds.has(w.id)?categoryOrder[5]:'Special Series';
 const figures=Array.from(nameGroups.get(w.id)??[]).sort((a,b)=>a.localeCompare(b));
 return {...w,number:num,name:w.id==='71010'?'Series 14: Monsters (Halloween)':w.name,groups:w.id==='71010'?[cat,'Special Series']:[cat],figures,pick:(num?featuredNames[num-1]:picks[w.id])??figures[0]??null};
}).sort((a,b)=>a.number&&b.number?a.number-b.number:a.number?-1:b.number?1:a.name.localeCompare(b.name));
export function scannerDay(now=new Date()){
 const day=easternDay(now);
 const live=day>=launch;
 const available=archive.filter(w=>live||w.id!=='71054');
 const featured=available.filter(w=>w.pick);
 const offset=Math.floor((Date.parse(day+'T00:00:00Z')-epoch)/86400000);
 const idx=((offset%featured.length)+featured.length)%featured.length;
 const wave=featured[idx];
 return {day,available,wave,figure:wave.pick,current:archive.find(w=>w.id===(live?'71054':'71053'))};
}
export function archiveLink(id){
 if(id==='71053')return 'https://www.lego.com/en-us/product/shrek-series-71053';
 if(id==='71054')return 'https://www.lego.com/en-us/product/series-30-71054';
 return 'https://brickset.com/sets?query='+encodeURIComponent(id);
}
