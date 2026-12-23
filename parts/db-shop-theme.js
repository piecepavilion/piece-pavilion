/* Theme browsing uses catalog categories for listed sets/figures and separately
   labelled, name/category-based build inspiration for loose parts. */
(() => {
  'use strict';
  const modules=window.ppDBFeatures ||= {};
  const themes=[
    {id:'city',label:'City & Town',description:'City scenes, townspeople and street-building details.',cats:/^(town|city)$/i,parts:/^(window|door|fence|ladder|vehicle|food & drink)(?:,|$)/i,words:/\b(street sign|traffic light|fire hydrant|mailbox|construction helmet)\b/i},
    {id:'castle',label:'Castle & Medieval',description:'Castles, medieval characters and architectural pieces.',cats:/^(castle|kingdoms|knights kingdom|castle fantasy era)$/i,parts:/^(arch|minifigure, shield)(?:,|$)/i,words:/\b(castle|knight|medieval|horse barding|portcullis|crossbow|treasure chest|sword)\b/i},
    {id:'space',label:'Space & Sci-Fi',description:'Space explorers, robots and spaceship-building elements.',cats:/^(space|space police|classic space|blacktron|m-tron|ice planet|exploriens|unitron)$/i,parts:/^(cockpit|antenna|dish)(?:,|$)/i,words:/\b(space|spaceship|astronaut|robot|rocket|ray gun)\b/i},
    {id:'pirates',label:'Pirates & Adventure',description:'Pirate crews, ships, treasures and island details.',cats:/^(pirates|pirates of the caribbean|adventurers|islanders)$/i,parts:/^(boat|flag|cloth|animal, water)(?:,|$)/i,words:/\b(pirate|cannon|sail|treasure chest|parrot|anchor|ship hull)\b/i},
    {id:'starwars',label:'Star Wars',description:'Star Wars figures, sets and recognizable accessories.',cats:/^star wars$/i,words:/\b(star wars|lightsaber|stormtrooper|clone trooper|darth vader|ahsoka tano|mandalorian|jedi|sith)\b/i},
    {id:'fantasy',label:'Fantasy & Heroes',description:'Wizarding worlds, superheroes, magical adventures and details.',cats:/^(harry potter|super heroes|dc super hero girls|dreamzzz|ninjago|the lord of the rings|the hobbit|dungeons & dragons)$/i,parts:/^(energy effect)(?:,|$)/i,words:/\b(wizard|magic wand|dragon|castle|shield|spell|cape|harry potter|dumbledore|hermione|captain marvel|batman|spider-man|superman)\b/i},
    {id:'nature',label:'Nature & Animals',description:'Plants, animals, flowers and landscape elements.',cats:/^(botanicals(?: .*)?|animal crossing)$/i,parts:/^(plant|animal|rock)(?:,|$)/i,words:/\b(flower|leaves|tree|plant|bunny|parrot|bird|shark|rabbit|crocodile)\b/i},
    {id:'vehicles',label:'Vehicles & Racing',description:'Race cars, Technic builds and parts for your next vehicle.',cats:/^(speed champions|technic|racers|train|creator expert vehicles)$/i,parts:/^(aircraft|vehicle|wheel|windscreen|technic|propeller)(?:,|$)/i,words:/\b(race car|formula 1|f1|car wheel|truck|motorcycle)\b/i},
    {id:'gaming',label:'Gaming & Characters',description:'Gaming sets, familiar characters and themed details.',cats:/^(minecraft|pokemon|pokémon|games|super mario|animal crossing|sonic the hedgehog|disney|the simpsons|bluey)$/i,words:/\b(minecraft|pokemon|pokémon|eevee|pikachu|mario|sonic|bluey|muppets|shrek|simpsons|donald duck|goofy|dumbo)\b/i}
  ];
  function classify(row, theme){
    const cat=typeof row.cat==='string' ? row.cat.trim() : '';
    const name=typeof row.name==='string' ? row.name : '';
    const named=!!theme.words?.test(name);
    if((row.type==='SET'||row.type==='MINIFIG')&&theme.cats.test(cat))return 1;
    // Other named matches are not represented as official catalog themes.
    if(row.type==='PART'&&(theme.parts?.test(cat)||named))return 2;
    if((row.type==='GEAR'||row.type==='SET'||row.type==='MINIFIG')&&named)return 2;
    return 0;
  }
  function valid(r){return r&&['SET','MINIFIG','PART','GEAR'].includes(r.type)&&
    /^\d{4,15}$/.test(String(r.lot))&&String(r.no||'').trim()&&String(r.name||'').trim()&&
    Number.isSafeInteger(Number(r.qty))&&Number(r.qty)>0&&Number.isFinite(Number(r.price))&&Number(r.price)>=0;}
  function inventory(ctx){const rows=ctx.items();return Array.isArray(rows)?rows.filter(valid):[];}
  const labels={SET:'Set',MINIFIG:'Minifigure',PART:'Part',GEAR:'Gear'};
  function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!=null)node.textContent=text;return node;}
  function options(select,entries){for(const [value,label] of entries){const o=el('option','',label);o.value=value;select.append(o);}}
  modules.themes=function(root,ctx){
    if(!root||!ctx)return;
    const intro=el('p','','Explore LEGO by the world you want to build. Catalog categories identify themed sets and figures; loose bricks, gear and other named matches are labeled as build inspiration, not guaranteed official theme pieces.');
    const controls=el('div','db-tool-row');
    const themeLabel=el('label','','Theme '), themeSelect=el('select');
    themeSelect.setAttribute('aria-label','Choose a LEGO theme');options(themeSelect,themes.map(t=>[t.id,t.label]));themeLabel.append(themeSelect);
    const typeLabel=el('label','','Show '),typeSelect=el('select');
    typeSelect.setAttribute('aria-label','Filter themed inventory by category');options(typeSelect,[['ALL','Everything'],['MINIFIG','Minifigures'],['SET','Sets'],['PART','Parts'],['GEAR','Gear']]);typeLabel.append(typeSelect);
    const sortLabel=el('label','','Sort '),sortSelect=el('select');
    sortSelect.setAttribute('aria-label','Sort themed inventory');options(sortSelect,[['featured','Theme picks first'],['low','Price: low to high'],['high','Price: high to low']]);sortLabel.append(sortSelect);
    controls.append(themeLabel,typeLabel,sortLabel);
    const detail=el('p');
    const status=el('p','db-tool-message');status.setAttribute('role','status');
    const grid=el('div','db-tool-grid');
    const cartPainters=[];
    const more=el('button','','Show more');more.type='button';more.hidden=true;
    root.append(intro,controls,detail,status,grid,more);
    let limit=12;
    function makeCard(row,kind){
      const card=el('article','db-tool-card');
      const link=el('a','',row.name);link.href=ctx.link(row);link.target='_blank';link.rel='noopener noreferrer';link.setAttribute('aria-label',row.name+' on BrickLink (opens in new tab)');
      const img=el('img');img.src=ctx.img(row);img.alt=row.name;img.loading='lazy';img.width=96;img.height=96;
      img.style.objectFit='contain';
      img.addEventListener('error',()=>{img.hidden=true;});
      const title=el('h4');title.append(link);
      const category=kind===1?'Catalog category: '+row.cat.replace(/&#40;/g,'(').replace(/&#41;/g,')').replace(/&amp;/g,'&'):'Build inspiration';
      card.append(img,el('small','',category),title,el('p','',labels[row.type]+' · #'+row.no+
        (row.color?' · '+row.color:'')+(row.cond?' · '+row.cond:'')+' · '+row.qty+' available in snapshot'),
        el('strong','',ctx.money(Number(row.price))+' each (estimated)'));
      const actions=el('div','db-tool-row');
      const shop=el('a','','View on BrickLink');shop.href=ctx.link(row);shop.target='_blank';shop.rel='noopener noreferrer';
      actions.append(shop);
      if(ctx.status()==='ready'&&typeof ctx.toggle==='function'){
        const btn=el('button','','+ Cart');btn.type='button';
        const product={lot:row.lot,no:row.no,name:row.name};
        const repaint=()=>{const cart=window.ppCartItems;if(cart?.paintButton)cart.paintButton(btn,product,'+ Cart');};
        repaint();cartPainters.push(repaint);
        btn.addEventListener('click',async()=>{if(btn.disabled)return;btn.disabled=true;try{const result=await ctx.toggle(row,btn);status.textContent=result?.message||'Cart updated.';}finally{btn.disabled=false;repaint();}});
        actions.append(btn);
      }
      card.append(actions);return card;
    }
    function render(){
      const theme=themes.find(t=>t.id===themeSelect.value)||themes[0];
      detail.textContent=theme.description;
      cartPainters.length=0;grid.replaceChildren();more.hidden=true;
      const state=ctx.status();
      if(state==='loading'){status.textContent='Checking our inventory snapshot…';return;}
      if(state==='error'){status.textContent='Could not verify listings right now. Please try again later.';return;}
      const rows=inventory(ctx).map(r=>({row:r,kind:classify(r,theme)})).filter(m=>m.kind&&
        (typeSelect.value==='ALL'||m.row.type===typeSelect.value));
      const best=(a,b)=>a.kind-b.kind||({MINIFIG:0,SET:1,GEAR:2,PART:3}[a.row.type]-{MINIFIG:0,SET:1,GEAR:2,PART:3}[b.row.type])||
        a.row.name.localeCompare(b.row.name)||String(a.row.lot).localeCompare(String(b.row.lot));
      rows.sort((a,b)=>sortSelect.value==='low'?(a.row.price-b.row.price||best(a,b)):sortSelect.value==='high'?(b.row.price-a.row.price||best(a,b)):best(a,b));
      status.textContent=(state==='stale'?'Older inventory snapshot; confirm current availability on BrickLink. ':'')+
        (rows.length?'Showing '+Math.min(limit,rows.length)+' of '+rows.length+' matching listings.':'No matching listings in this category right now. Try another theme or browse everything.');
      for(const {row,kind} of rows.slice(0,limit))grid.append(makeCard(row,kind));
      more.hidden=rows.length<=limit;
      if(!more.hidden)more.textContent='Show '+Math.min(12,rows.length-limit)+' more';
    }
    for(const control of [themeSelect,typeSelect,sortSelect])control.addEventListener('change',()=>{limit=12;render();});
    more.addEventListener('click',()=>{limit+=12;render();});
    root.addEventListener('pp:db-inventory',render);
    window.addEventListener('pp:cart-changed',()=>cartPainters.forEach(paint=>paint()));
    render();
  };
})();