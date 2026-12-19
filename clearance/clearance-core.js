(() => {
  'use strict';
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone:'America/New_York', year:'numeric', month:'2-digit',
    day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  });
  const isoLocal = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
  const keys = new Set(['minifigures','parts','keychains','sets','other']);
  function toEasternInput(value) {
    const date=new Date(value);
    if(!Number.isFinite(date.valueOf())) throw Error('Choose a valid end date and time.');
    const p=Object.fromEntries(formatter.formatToParts(date).map(x=>[x.type,x.value]));
    return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
  }
  function fromEasternInput(value) {
    if(!isoLocal.test(value)) throw Error('Choose an end date and time (Eastern).');
    const utc=Date.parse(value+':00Z');
    if(!Number.isFinite(utc)) throw Error('Choose a valid date and time.');
    const picks=[4,5].map(h=>utc+h*3600000).filter(ms=>toEasternInput(ms)===value);
    if(!picks.length) throw Error('That Eastern time doesn’t exist. Choose another time.');
    if(picks.length>1) throw Error('That time occurs twice when clocks fall back. Choose an unambiguous time.');
    return new Date(picks[0]).toISOString();
  }
  const saleCents=(regular,discount)=>Math.round((regular*(100-discount))/100);
  function phase(deal,now=Date.now()) {
    const end=Date.parse(deal.endsAt);
    if(!Number.isFinite(end)||!Number.isFinite(now)) return 'hidden';
    if(now<end) return 'active';
    return toEasternInput(now).slice(0,10)===toEasternInput(end).slice(0,10)?'over':'hidden';
  }
  window.PPClearanceCore = Object.freeze({toEasternInput,fromEasternInput,saleCents,phase});
})();
