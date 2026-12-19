/* Explicit references checked against the published article, used by Blog and New Releases. */
(() => {
  const bySlug = {
  "lego-botanicals-single-flower-sets-2027":"11532 11533 11534 11535 11536 11537",
  "lego-minifigures-series-30-full-lineup":"71054",
  "lego-minifigures-series-30-where-is-the-celebration":"71054",
  "lego-shrek-minifigures-2026":"71053",
  "lego-ferrari-f80-technic-42248":"42248",
  "lego-clock-tower-20-years-of-modular-buildings":"11391",
  "lego-marvel-rivals-jeff-land-shark-67023":"67023",
  "lego-news-f1-race-week-holiday-gifts-january-reveals":"31222 11394 72118 40904",
  "lego-super-mario-minifigures-2027":"72052 72054 72055 72056 72057 72058 72060 72061",
  "the-simpsons-couch-and-a-lego-checkout-deal":"5009325",
  "lego-easter-bunny-surprise-december-2026":"40764",
  "lego-black-friday-2026-godzilla-gifts-deals":"40914 40918 40888",
  "lego-holiday-shopping-guide-2026":"40903",
};
  const normalize = value => typeof value === 'string' && /^\d{4,8}(?:-1)?$/.test(value) ? value.replace(/-1$/, '') : '';
  const explicitNumbers = text => [...(text || '').matchAll(/(?:#|\bset\s+(?:no\.\s*)?#?\s*|\()(\d{4,8})(?:-1)?(?![-\d])(?=\b|\))/gi)]
    .map(match => match[1]).filter(value => +value < 1900 || +value > 2100);
  window.ppBlogSetNumbers = Object.freeze({
    normalize,
    forCard(card) {
      const path = card.getAttribute('href') || '';
      const slug = /^\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/$/.exec(path)?.[1] || '';
      const reviewed = Object.hasOwn(bySlug,slug) ? bySlug[slug].split(' ') : [];
      const declared = (card.getAttribute('data-lego-set-ids') || '').split(/[\s,]+/);
      const title = card.querySelector('h2')?.textContent || '';
      const summary = card.querySelector('p')?.textContent || '';
      return new Set([...reviewed, ...declared, ...explicitNumbers(title), ...explicitNumbers(summary)].map(normalize).filter(Boolean));
    }
  });
})();
