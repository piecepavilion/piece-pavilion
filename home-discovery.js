/* Homepage-only discovery cards. Catalog spotlights are not offers for sale. */
(() => {
  const root = document.getElementById('pp-home-discovery');
  if (!root) return;
  const dayFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  const easternDay = (date) => {
    const parts = Object.fromEntries(dayFormat.formatToParts(date).map(({type, value}) => [type, value]));
    return parts.year+'-'+parts.month+'-'+parts.day;
  };
  // Verified BrickLink catalog IDs; complete collectible-set photographs
  // include the stand and accessories when applicable.
  const special = {
    '2026-12-31': ['Easter Bunny Batman', 'MN', 'coltlbm22'],
    '2027-01-01': ['Mr. Gold', 'SN', 'col10-17']
  };
  const figures = [
    ['Classic Alien','SN','col06-1'],
    ['Medusa','SN','col10-2'],
    ['Wolfpack Beastmaster','SN','col27-2'],
    ['Conquistador','SN','col08-2'],
    ['Hot Dog Man','SN','col13-14'],
    ['Forest Maiden','SN','col09-15'],
    ['Shark Suit Guy','SN','col15-13'],
    ['Roman Soldier','SN','col06-10'],
    ['Rocket Boy','SN','col17-13']
  ];
  const epoch = Date.UTC(2027, 0, 2);
  const figureFor = (day) => special[day] || figures[((Math.floor((Date.parse(day+'T00:00:00Z')-epoch)/86400000)%figures.length)+figures.length)%figures.length];
  let renderedDay;
  function updateFigure() {
    const day = easternDay(new Date());
    if (day === renderedDay) return;
    renderedDay = day;
    const card = root.querySelector('[data-discovery-figure]');
    if (!card) return;
    const [name, type, id] = figureFor(day);
    const image = card.querySelector('img');
    card.querySelector('h3').textContent = name;
    image.hidden = false;
    image.alt = name;
    image.src = 'https://img.bricklink.com/ItemImage/'+type+'/0/'+id+'.png';
  }
  function safeLocal(value, pattern) {
    if (!value) return '';
    try {
      const url = new URL(value, window.location.origin);
      return url.origin === window.location.origin && pattern.test(url.pathname) && !url.username && !url.password
        ? url.pathname+url.search : '';
    } catch (_) { return ''; }
  }
  const allowedArticle = /^\/blog\/[a-z0-9-]+\/$/i;
  const allowedImage = /^\/(?:thumb|og|blog)\/[a-z0-9_./-]+\.(?:png|jpg|jpeg|webp)$/i;
  async function loadStory() {
    const card = root.querySelector('[data-discovery-story]');
    if (!card) return;
    try {
      const response = await fetch('/blog/', {cache:'no-cache',credentials:'same-origin'});
      if (!response.ok) return;
      const doc = new DOMParser().parseFromString(await response.text(),'text/html');
      const today = easternDay(new Date());
      const candidates = [...doc.querySelectorAll('a.blog-card')].map((c) => ({
        href:safeLocal(c.getAttribute('href'),allowedArticle),
        image:safeLocal(c.querySelector('.blog-card-thumb img')?.getAttribute('src'),allowedImage),
        day:c.getAttribute('data-published-date')||'',
        title:c.querySelector('h2')?.textContent?.trim()||'',
        desc:c.querySelector('.blog-card-body p')?.textContent?.trim()||''
      })).filter(c=>c.href && c.title && c.image && /^\d{4}-\d{2}-\d{2}$/.test(c.day) && c.day<=today)
        .sort((a,b)=>b.day.localeCompare(a.day));
      const latest = candidates[0];
      if (!latest) return;
      const date = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(latest.day+'T12:00:00Z'));
      card.href=latest.href;
      card.querySelector('[data-discovery-kicker]').textContent='Latest story · '+date;
      card.querySelector('h3').textContent=latest.title;
      card.querySelector('p').textContent=latest.desc;
      const image=card.querySelector('img');
      image.hidden=false;
      image.alt='';
      image.src=latest.image;
    } catch (_) { /* retain current, known public fallback */ }
  }
  root.querySelectorAll('img').forEach(img=>{
    img.addEventListener('error',()=>{img.hidden=true;});
    if (img.complete && !img.naturalWidth) img.hidden=true;
  });
  updateFigure();
  loadStory();
  setInterval(updateFigure,30000);
  window.addEventListener('pageshow',updateFigure);
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden) {updateFigure();loadStory();}
  });
})();
