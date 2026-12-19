import {archive} from './figures-model.mjs?v=20261216-12';
import {historicLineups} from './checklist-rosters.mjs?v=1';
import {checklist,figureKey,mergeChecklistSeries} from './collection.mjs?v=2';

const format='piecepavilion-minifigure-checklist';
const version=1;
export const sizeLimit=128*1024;
const roster=new Map(archive.map(wave=>[wave.id,new Set((historicLineups[wave.id]??wave.figures).map(figureKey))]));
export function exportChecklist(){
  const series=[];
  for(const [id,keys] of roster){
    const entries=[...checklist(id)].filter(([key])=>keys.has(key)).sort(([a],[b])=>a.localeCompare(b));
    if(entries.length)series.push([id,entries]);
  }
  return JSON.stringify({format,version,series});
}
export function validateBackup(text){
  if(typeof text!=='string'||text.length>sizeLimit||new TextEncoder().encode(text).length>sizeLimit){
    throw new Error('Choose a checklist file smaller than 128 KB.');
  }
  let doc;
  try{doc=JSON.parse(text);}catch{throw new Error('This file is not valid JSON. Choose a backup exported from Minifigure Scan.');}
  if(!doc||typeof doc!=='object'||Array.isArray(doc)||doc.format!==format){
    throw new Error('This is not a Minifigure Scan checklist backup.');
  }
  if(doc.version!==version){throw new Error('This checklist backup version isn’t supported.');}
  if(Object.keys(doc).length!==3||!Array.isArray(doc.series)||doc.series.length>roster.size){
    throw new Error('The file has an invalid series list.');
  }
  const seenSeries=new Set();
  for(const row of doc.series){
    if(!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||!roster.has(row[0])||
      seenSeries.has(row[0])||!Array.isArray(row[1])||!row[1].length||row[1].length>roster.get(row[0]).size){
      throw new Error('The file contains an unknown, repeated, or invalid series.');
    }
    const [id,entries]=row;
    seenSeries.add(id);
    const seenFigures=new Set();
    for(const item of entries){
      if(!Array.isArray(item)||item.length!==2||typeof item[0]!=='string'||!roster.get(id).has(item[0])||
        seenFigures.has(item[0])||!Number.isSafeInteger(item[1])||item[1]<1||item[1]>999){
        throw new Error('The file contains an unknown or repeated figure, or a count outside 1–999.');
      }
      seenFigures.add(item[0]);
    }
  }
  return doc.series;
}
export function describeBackup(series){
  let figures=0,copies=0,changes=0;
  for(const [id,entries] of series){
    const current=checklist(id);
    for(const [name,count] of entries){
      figures++;
      copies+=count;
      if(count>(current.get(name)??0))changes++;
    }
  }
  return {series:series.length,figures,copies,changes};
}
export function importChecklist(text){
  const series=validateBackup(text); // Validate the entire file before the first write.
  let changed=0,failed=0;
  for(const [id,entries] of series){
    const result=mergeChecklistSeries(id,entries);
    if(result.saved)changed+=result.changed;else failed++;
  }
  return {changed,failed};
}
