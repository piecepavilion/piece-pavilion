/* Private draft preflight: editorial suggestions, not an AI detector.
 * Reads the current draft locally; does not rewrite or transmit it. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PPEditorial = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
  const words = s => String(s || '').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || [];
  const fingerprint = s => words(s).join(' ').toLowerCase();
  const excerpt = s => { const t = clean(s); return t.length > 90 ? t.slice(0, 87) + '…' : t; };
  const stop = new Set(('a an the and or but in on at for of to from by with how what why when where who is are was were be been will would should can could do does did you your our we it this that these those more best top new latest update updates lego blog piece pavilion').split(' '));
  // Singular/plural differences often occur in a deliberately shorter cover.
  const stem = word => word.replace(/(?:ies)$/i,'y').replace(/s$/i, '');
  const topics = s => new Set(words(s).map(w => w.toLowerCase()).filter(w => !stop.has(w)).map(stem));
  const vagueTitle = /^(?:what(?:['’]s| is) up|this is big|you won['’]t believe(?: this)?|new updates?|big news|news|updates?|read this|guess what|coming soon|lego news|what changed)[?!.\s]*$/i;
  const vagueCover = /^(?:what(?:['’]s| is) up|where did(?: lego(?:['’]?s)?)?|(?:guess|find out|read more|what|learn)(?: the)?|big news|new updates?|new releases?|news|updates?|read this|coming soon|lego news|what changed|what['’]s new)[?!.\s]*$/i;
  const filler = [
    [/\b(?:in today['’]s fast-paced world|in the ever-evolving world of)\b/i, 'Open with the actual news instead.'],
    [/\b(?:without further ado|let['’]s dive (?:right )?in|let['’]s delve into)\b/i, 'Start with the useful detail instead.'],
    [/\b(?:look no further|game-changer|unlock the potential|the ultimate guide)\b/i, 'Replace generic hype with a concrete reason.'],
    [/\bwhether you['’]re a seasoned\b/i, 'Speak directly to the reader.'],
    [/\b(?:it is (?:important|worth noting) to note that|it['’]s important to note that|at the end of the day)\b/i, 'State the point directly.'],
    [/\b(?:in this (?:blog post|article),? we will (?:explore|discuss)|in conclusion|in summary)\b/i, 'Use a natural transition or remove the filler.']
  ];
  function sentences(paragraph) {
    // Ignore decimals/set numbers and common abbreviations before splitting.
    const p = clean(paragraph).replace(/(\d)\.(?=\d)/g, '$1·')
      .replace(/\b(?:e\.g\.|i\.e\.|Mr\.|Mrs\.|Dr\.|U\.S\.|vs\.)/gi, s => s.replace(/\./g, '·'));
    return p.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) || [p];
  }
  function titleNotes(title, hint, measure) {
    const notes = [];
    const add = (code, message) => notes.push({code, message});
    const t = clean(title);
    if (!t) add('title-empty', 'Add a specific article title.');
    else if (!topics(t).size || vagueTitle.test(t)) add('title-vague', 'The title needs to name the actual LEGO subject or update.');
    else if (words(t).length > 14 || t.length > 90) add('title-long', 'Consider a shorter article title that reads naturally.');
    const raw = String(hint || '').trim();
    if (!raw) return notes.concat({code: 'cover-empty', message: 'Add a short, subject-naming cover hint (one or two lines).'});
    // Slash marks a line break only when surrounded by spaces; other slashes can be part of model names.
    const lines = raw.split(/\r?\n|\s+\/\s+/).map(clean).filter(Boolean);
    const cover = lines.join(' ');
    if (lines.length > 2) add('cover-lines', 'Keep the cover wording to one or two short lines.');
    if (!topics(cover).size || vagueCover.test(cover)) add('cover-vague', 'The cover sounds incomplete. Include the actual subject, not just the opening words.');
    else if (t && ![...topics(cover)].some(w => topics(t).has(w))) add('cover-topic', 'The cover and article title have no clear shared subject words; check that they match.');
    if (/\b(?:the|a|of|with|for|to|in|on|did|is|meet|meets|your|new)$/i.test(cover)) add('cover-incomplete', 'The cover ends on a word that may leave the phrase unfinished.');
    if (lines.length <= 2) {
      // Width is a conservative editor estimate at the cover's 1200px
      // reference width, using 960px of text space. The generator itself
      // independently checks actual image bounds; a manually uploaded cover
      // still needs a visual review.
      const widths = lines.map((line, i) => {
        try { return measure ? measure(line, i === 0 ? 105 : 75) : [...line].length * (i === 0 ? 55 : 40); }
        catch (_) { return [...line].length * (i === 0 ? 55 : 40); }
      });
      if (widths.some(w => !Number.isFinite(w) || w > 960)) add('cover-fit', 'Cover wording may be too wide. Shorten it or split it into two balanced lines.');
    }
    return notes;
  }
  function inspect({title = '', thumb = '', paragraphs = [], measure} = {}) {
    const notes = titleNotes(title, thumb, measure);
    const prose = paragraphs.map(clean).filter(Boolean);
    const seen = new Map(), seenSentences = new Map();
    let total = 0, longSentences = 0, repeats = 0;
    const flagged = new Set();
    for (let i = 0; i < prose.length; i++) {
      const p = prose[i], n = words(p).length;
      total += n;
      if (n >= 8) {
        const key = fingerprint(p);
        if (seen.has(key)) { repeats++; if (repeats <= 2) notes.push({code:'duplicate-paragraph', message:'Paragraph ' + (i+1) + ' repeats paragraph ' + seen.get(key) + ': “' + excerpt(p) + '”'}); }
        else seen.set(key, i+1);
      }
      if (n > 145 && !flagged.has('long-paragraph')) {
        notes.push({code:'long-paragraph',message:'Paragraph ' + (i+1) + ' is long (' + n + ' words). Break it into shorter blocks.'}); flagged.add('long-paragraph');
      }
      for (const [pattern, advise] of filler) {
        const match = p.match(pattern);
        if (match && !flagged.has(pattern.source)) {
          notes.push({code:'filler', message:'Paragraph ' + (i+1) + ': “' + match[0] + '”. ' + advise});
          flagged.add(pattern.source);
        }
      }
      for (const s of sentences(p)) {
        const count = words(s).length;
        if (count > 35) {
          longSentences++;
          if (longSentences <= 2) notes.push({code:'long-sentence',message:'Paragraph ' + (i+1) + ' has a ' + count + '-word sentence: “' + excerpt(s) + '”'});
        }
        if (count >= 9) {
          const key = fingerprint(s);
          if (seenSentences.has(key) && seenSentences.get(key) !== i+1 && !flagged.has('duplicate-sentence')) {
            notes.push({code:'duplicate-sentence',message:'The same sentence appears in paragraphs ' + seenSentences.get(key) + ' and ' + (i+1) + '.'});
            flagged.add('duplicate-sentence');
          } else if (!seenSentences.has(key)) seenSentences.set(key, i+1);
        }
      }
    }
    return {notes, wordCount:total, paragraphCount:prose.length};
  }
  function draftParagraphs(body, faq, doc) {
    const template = doc.createElement('template');
    // Inert template: never attached to document, no links/images/scripts executed.
    template.innerHTML = String(body || '');
    const fragment = template.content;
    fragment.querySelectorAll('script,style,noscript,template,svg,iframe,object,embed,form,nav,blockquote,[hidden],[aria-hidden="true"]').forEach(el => el.remove());
    const p = [...fragment.querySelectorAll('p')].filter(el => !el.parentElement?.closest('p')).map(el => clean(el.textContent));
    const prose = p.length ? p : [clean(fragment.textContent)];
    // Include FAQ answers, but not repeated question text or code.
    if (Array.isArray(faq)) prose.push(...faq.map(f => clean(f?.a)));
    return prose.filter(Boolean);
  }
  function inspectDraft(d, doc) {
    let context = null;
    // Use conservative fallback while the title font is loading.
    if (doc.fonts?.check('700 105px Fredoka')) context = doc.createElement('canvas').getContext('2d');
    const measure = context ? (line, size) => { context.font = '700 ' + size + 'px Fredoka, sans-serif'; return context.measureText(line).width; } : null;
    return inspect({title:d.title, thumb:d.thumb_hint, paragraphs:draftParagraphs(d.body_html,d.faq,doc), measure});
  }
  return {inspect, inspectDraft, titleNotes, draftParagraphs};
});
