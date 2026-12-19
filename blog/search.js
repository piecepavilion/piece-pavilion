(() => {
  const input = document.getElementById('blog-search-input');
  const count = document.getElementById('blog-search-count');
  const empty = document.getElementById('blog-search-empty');
  const clear = document.getElementById('blog-search-clear');
  const cards = [...document.querySelectorAll('.blog-cards .blog-card')];
  if (!input || !count || !empty || !clear || !cards.length) return;

  const normalize = value => (value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const index = cards.map(card => ({
    card,
    keywords: ['h2', 'p', '.blog-card-date', '.blog-cat', '.blog-badge']
      .map(selector => normalize(card.querySelector(selector)?.textContent)).join(' '),
    numbers: window.ppBlogSetNumbers?.forCard(card) || new Set()
  }));

  function render() {
    const query = normalize(input.value);
    const terms = query.split(/\s+/).filter(Boolean);
    // Exact LEGO IDs cannot match fragments of another set ID or a year.
    const possibleId = /^(?:set\s+(?:no\.\s*)?)?#?(\d{4,8})(?:-1)?$/.exec(query)?.[1];
    const id = possibleId && (+possibleId < 1900 || +possibleId > 2100) ? possibleId : '';
    let hits = 0;
    for (const entry of index) {
      const match = id
        ? entry.numbers.has(id)
        : terms.every(term => entry.keywords.includes(term) || entry.numbers.has(term));
      entry.card.classList.toggle('is-filtered-out', !match);
      if (match) hits += 1;
    }
    count.textContent = !query ? '' : !hits ? 'No matching posts' : hits + (hits === 1 ? ' post' : ' posts');
    empty.hidden = !query || !!hits;
  }

  const key = 'pp_blog_search';
  function change() {
    render();
    try { sessionStorage.setItem(key, input.value); } catch (_) {}
  }
  input.addEventListener('input', change);
  clear.addEventListener('click', () => {
    input.value = '';
    change();
    input.focus();
  });
  try { input.value = sessionStorage.getItem(key) || input.value; } catch (_) {}
  render();
})();
