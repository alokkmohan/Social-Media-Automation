/**
 * Formats of the news posts (user, 20 Dec 2026, about a big Hindi news page on Instagram: "inse seekho kuch reel kuch
 * photos kuch quotes aadi dalte hain"). Its last 36 posts were 15 reels, 7 carousels and 14 single images.
 *   reel      the slides with music (as before)
 *   photo     ONE image: the photo with the news written over its lower part (yellow: what happened, white: detail)
 *   album     2-4 images to swipe: the photo cover, then the detail cards
 *   breaking  ONE "ताज़ा ख़बर" text card; off (user, 20 Dec 2026: no photo, no post; CFG.NEWS_WITHOUT_PHOTO)
 *   quote     ONE card with a person's own words, only when the words stand in quotation marks in a Hindi headline
 * The order is CFG.NEWS_STYLE_PATTERN, with "quote" taking a turn when the story has one and a photo of the speaker is found.
 */

/**
 * The format chosen for this story (user, 20 Dec 2026: "mai chahta hun tum ye tay karo koun si news reel me jayegi
 * koun si photo me"), CFG.NEWS_STYLE_MODE 'auto':
 *   album  4+ detail cards that are a list or a ranking (most expensive, top 5, results, auction): swipe card by card
 *   reel   3+ detail cards: a story that needs several slides
 *   photo  1-2 detail cards: a short update, one picture with the news on it
 * 'pattern' keeps the old turn order (CFG.NEWS_STYLE_PATTERN). Returns {style, why}.
 */
const LIST_WORDS = /सबसे महंगे|सबसे बड़े|टॉप|top\s*\d|रैंकिंग|ranking|नीलामी|auction|सूची|लिस्ट|list|नतीजे|results?|विजेता|winners?|पूरी लिस्ट|\d+\s*(खिलाड़ी|फ़िल्में|फिल्में|शहर|राज्य|देश|कंपनियां|कंपनियाँ)/i;

function decideNewsStyle_(story) {
  const cards = (story.background || []).length + (story.news || []).length;
  const text = [story.head, story.head_hi, story.news_title].concat(story.news || []).join(' ');
  const numbered = (story.news || []).filter(c => /\d/.test(c)).length;
  if (cards >= 4 && (LIST_WORDS.test(text) || numbered >= 3)) return { style: 'album', why: `${cards} cards, a list` };
  if (cards >= 3) return { style: 'reel', why: `${cards} cards` };
  return { style: 'photo', why: `${cards} card${cards === 1 ? '' : 's'}, short update` };
}

/** The format planned for the next news post (the photo search depends on it). */
function plannedNewsStyle_() {
  const list = CFG.NEWS_STYLE_PATTERN;
  return list[(Number(prop_('NEWS_STYLE_NO', '0')) || 0) % list.length];
}

/** Moves on to the next format; a quote card is remembered so that it does not come twice in a row. */
function newsStyleDone_(style) {
  props_().setProperties({
    NEWS_STYLE_NO: String(((Number(prop_('NEWS_STYLE_NO', '0')) || 0) + 1) % 1000),
    NEWS_SINCE_QUOTE: String(style === 'quote' ? 0 : (Number(prop_('NEWS_SINCE_QUOTE', '9')) || 0) + 1),
  });
}

function quoteTurn_() {
  return Number(prop_('NEWS_SINCE_QUOTE', '9')) >= CFG.NEWS_QUOTE_GAP;
}

/** How many photos a format needs. */
function photosForStyle_(style, story) {
  if (style === 'photo') return 1;
  return Math.min(CFG.NEWS_PHOTOS, reelPlan_(story).filter(k => k !== 'follow').length);
}

/** The planned format, changed when the photos or the story do not fit it. */
function finalNewsStyle_(planned, story, photos) {
  const real = photos.filter(p => p.fit !== 'contain'); // logos do not work as a full picture
  if (!photos.length) return 'breaking';
  if (!real.length) return 'reel';
  if (planned === 'album') return albumPlan_(story).length >= 2 ? 'album' : 'photo';
  return planned;
}

function albumPlan_(s) {
  return reelPlan_(s).filter(k => k !== 'follow').slice(0, 4);
}

/** Slides of a news post in its format. Posts saved before 20 Dec 2026 have no style: reels. */
function newsPlan_(post) {
  const st = post.style || 'reel';
  if (st === 'photo' || st === 'breaking' || st === 'quote') return [st];
  if (st === 'album') return albumPlan_(post.story).map((k, i) => (i ? k : 'photo'));
  return reelPlan_(post.story);
}

// ---------- quotes ----------

const QUOTE_MARKS = '"\u201c\u201d\u2018\u2019\'';

/** For comparing Hindi text: no nukta, no punctuation. */
function quoteNorm_(t) {
  return String(t || '').normalize('NFD').replace(/\u093c/g, '').toLowerCase()
    .replace(/[^a-z0-9\u0900-\u0963\u0966-\u097f]+/g, ' ').trim();
}

/**
 * The person's statement {text, by, byEn, source} for a quote card, or null. Nothing is taken from the AI's own wording:
 * the words must stand between quotation marks in a Hindi headline that reports speech, word for word and whole, and the
 * speaker's name must be in that same headline. The AI only points to them (written.quote, quote_by, quote_by_en).
 */
function verifiedQuote_(written, research) {
  const want = quoteNorm_(written && written.quote);
  const by = String((written && written.quote_by) || '').replace(/\s+/g, ' ').trim();
  if (!want || !by || want.split(' ').length < 4) return null;
  const names = quoteNorm_(by).split(' ').filter(w => w.length >= 3 && !/^(मंत्री|नेता|अध्यक्ष|सांसद|विधायक|सीएम|पीएम|मुख्यमंत्री|प्रधानमंत्री|राष्ट्रपति|कप्तान|कोच|पूर्व|केंद्रीय)$/.test(w));
  const span = new RegExp(`[${QUOTE_MARKS}]([^${QUOTE_MARKS}]{12,130})[${QUOTE_MARKS}]`, 'g');
  for (const h of research.headline_sources || []) {
    if (!/[\u0900-\u097f]/.test(h.title)) continue;
    let m;
    span.lastIndex = 0;
    while ((m = span.exec(h.title))) {
      const inside = m[1].replace(/\s+/g, ' ').replace(/^[\s,.:;।-]+|[\s,:;-]+$/g, '');
      if (quoteNorm_(inside) !== want) continue;
      const rest = h.title.replace(m[0], ' ');
      if (!/[:,]|बोल|कह|बयान|चेताव|जवाब|दाव|तंज|धमक|वाद|आरोप|अपील/.test(rest)) continue;
      const restWords = quoteNorm_(rest).split(' ');
      if (!names.some(n => restWords.indexOf(n) >= 0)) continue;
      return { text: inside, by: by.slice(0, 60), byEn: String(written.quote_by_en || '').trim().slice(0, 60), source: h.source || '' };
    }
  }
  return null;
}

/** A free photo of the speaker from Wikimedia Commons (the full name must be in the file name), or []. */
function speakerPhoto_(quote, deadline) {
  const name = quote.byEn.replace(/[^A-Za-z .'-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (name.split(' ').length < 2) return [];
  try {
    const list = commonsImages_([name], deadline)
      .filter(c => !/stadium|road|airport|nagar|temple|statue|signature|grave|logo|poster|map\b|\.svg|hospital|college|university|station/i.test(c.page));
    for (const c of list.slice(0, 2)) {
      if (Date.now() > deadline) break;
      const ph = downloadPhoto_(c.url, 600);
      if (!ph) continue;
      const v = checkPhoto_(ph.blob, { head: `A statement by ${name}`, kind: 'news' },
        { summary: `The photo must be a real photograph in which one person, ${name}, is clearly the main subject (portrait or speaking). A group, a building or an object is not relevant.` });
      if (!v.ok || v.logo) continue;
      return [Object.assign(ph, { article: c.page, outlet: 'Wikimedia Commons', credit: c.credit, posX: v.x, posY: v.y, fit: 'cover' })];
    }
  } catch (e) {
    console.warn('Speaker photo: ' + e.message);
  }
  return [];
}

// ---------- slides ----------

/** "fact, question?" → the fact part; the page's headlines always end with a question. */
function factPart_(s) {
  const head = String(s.head || '');
  const m = head.match(/^(.{18,}?)\s*[,।:;]\s*[^,।:;]*\?$/);
  if (m) return m[1];
  return s.hook && chars_(s.hook) <= 80 ? s.hook.replace(/।$/, '') : head;
}

/** Yellow + white text block (the news in two parts), as large as fits into maxH. */
function planTwoPart_(a, b, width, maxH, sizesA, ratioB, maxA, maxB) {
  let best = null;
  for (const size of sizesA) {
    const sb = Math.round(size * ratioB);
    const la = wrapLines_(a, size, width, 800).length;
    const lb = b ? wrapLines_(b, sb, width, 700).length : 0;
    const ha = la * size * 1.36;
    const hb = lb * sb * 1.42;
    best = { a: size, b: sb, ha: ha, hb: hb, total: ha + (b ? 14 + hb : 0) };
    if (la <= maxA && lb <= maxB && best.total <= maxH) return best;
  }
  return best;
}

/** A soft dark veil that gets denser downwards (Slides has no gradients through Apps Script): strips of rising opacity. */
function veil_(slide, top, bottom, color, steps) {
  const h = (bottom - top) / steps;
  for (let i = 0; i < steps; i++) {
    const r = slide.insertShape(SlidesApp.ShapeType.RECTANGLE, 0, P_(top + i * h), P_(CFG.W), P_(h + 0.5));
    r.getFill().setSolidFill(color, Math.min(1, Math.pow((i + 1) / steps, 1.25)));
    r.getBorder().setTransparent();
  }
}

/** The photo with the news over its lower part. `swipe`: the cover of an album. */
function photoSlide_(slide, s, ph, scale, swipe) {
  const W = CFG.W;
  const a = noOrphan_(factPart_(s));
  const b = noOrphan_(s.sub);
  const plan = planTwoPart_(a, b, 972, 470, [70, 66, 62, 58, 54, 50, 46].map(v => Math.round(v * scale)), 0.72, 3, 3);
  const textTop = CFG.H - 12 - 44 - (swipe ? 62 : 0) - plan.total;
  const photoBottom = Math.max(820, Math.min(1180, W * ph.meta.h / ph.meta.w, textTop + 190));
  slide.getBackground().setSolidFill(CFG.BLACK);
  photoBand_(slide, ph, 0, photoBottom);
  rect_(slide, 0, photoBottom - 1, W, CFG.H - photoBottom + 1, CFG.BLACK);
  veil_(slide, Math.min(textTop - 190, photoBottom - 300), photoBottom, CFG.BLACK, 16);
  const pillH = Math.round(27 * 1.7);
  pill_(slide, s.pill, 54, textTop - pillH - 18, { size: 27, weight: 800, fill: CFG.YELLOW, color: CFG.BLACK, padX: 18 });
  logo_(slide, 44, 36, 88);
  textBox_(slide, a, 54, textTop, 972, plan.ha, { size: plan.a, weight: 800, color: CFG.YELLOW, lh: 1.36 });
  if (b) textBox_(slide, b, 54, textTop + plan.ha + 14, 972, plan.hb, { size: plan.b, weight: 700, color: CFG.WHITE, lh: 1.42 });
  if (swipe) textBox_(slide, L_('swipe'), 54, CFG.H - 12 - 70, 972, 50, { size: fitSize_(L_('swipe'), 30, 700, 972), weight: 700, color: CFG.YELLOW, align: 'end' });
  footStrip_(slide);
}

/** "ताज़ा ख़बर": the news in large letters, no photo. */
function breakingSlide_(slide, s, scale) {
  const W = CFG.W;
  slide.getBackground().setSolidFill(CFG.BLACK);
  rect_(slide, 0, 0, W, 300, CFG.NAVY_CARD);
  rect_(slide, 0, 300, W, 8, CFG.YELLOW);
  logo_(slide, 54, 44, 92);
  textBox_(slide, '@' + CFG.HANDLE, 560, 64, 466, 50, { font: CFG.LATIN_FONT, size: 26, weight: 700, color: CFG.GREY, align: 'end' });
  textBox_(slide, L_('latest'), 54, 168, 972, 104, { size: fitSize_(L_('latest'), 76, 800, 972), weight: 800, color: CFG.YELLOW });
  const a = noOrphan_(factPart_(s));
  const b = noOrphan_(s.sub);
  const plan = planTwoPart_(a, b, 972, 850, [100, 94, 88, 82, 76, 70, 64, 58].map(v => Math.round(v * scale)), 0.68, 5, 5);
  const y = 308 + Math.max(50, (CFG.H - 12 - 308 - plan.total) / 2);
  textBox_(slide, a, 54, y, 972, plan.ha, { size: plan.a, weight: 800, color: CFG.YELLOW, lh: 1.36 });
  if (b) textBox_(slide, b, 54, y + plan.ha + 14, 972, plan.hb, { size: plan.b, weight: 700, color: CFG.WHITE, lh: 1.42 });
  footStrip_(slide);
}

/** A person's own words, with the speaker's photo above them when there is one. */
function quoteSlide_(slide, s, ph, scale) {
  const W = CFG.W;
  const q = s.quote;
  const text = noOrphan_('\u201c' + q.text + '\u201d');
  slide.getBackground().setSolidFill(CFG.NAVY);
  let top = 150;
  if (ph) {
    const photoBottom = 700;
    photoBand_(slide, ph, 0, photoBottom);
    rect_(slide, 0, photoBottom - 1, W, CFG.H - photoBottom + 1, CFG.NAVY);
    veil_(slide, 470, photoBottom, CFG.NAVY, 12);
    top = 690;
  }
  logo_(slide, 44, 36, 88);
  if (!ph) textBox_(slide, '@' + CFG.HANDLE, 560, 58, 466, 50, { font: CFG.LATIN_FONT, size: 26, weight: 700, color: CFG.GREY, align: 'end' });
  const foot = 30 + 8 + 24 + 58; // rule, name
  const room = CFG.H - 12 - 50 - top - foot - 70;
  const sizes = (ph ? [72, 66, 60, 54, 50, 46, 42] : [92, 86, 80, 74, 68, 62, 56, 50]).map(v => Math.round(v * scale));
  const plan = planTwoPart_(text, '', 960, room, sizes, 1, ph ? 5 : 7, 0);
  const block = 70 + plan.total + 30 + 8 + 24 + 58;
  let y = top + Math.max(0, (CFG.H - 12 - top - block) / 2);
  pill_(slide, L_('quote'), 60, y, { size: 28, weight: 800, fill: CFG.YELLOW, color: CFG.BLACK, padX: 24 });
  y += 70;
  textBox_(slide, text, 60, y, 960, plan.ha, { size: plan.a, weight: 800, color: CFG.WHITE, lh: 1.36 });
  y += plan.ha + 30;
  rect_(slide, 60, y, 110, 8, CFG.YELLOW);
  y += 24;
  textBox_(slide, q.by, 60, y, 960, 58, { size: 42, weight: 800, color: CFG.YELLOW });
  // No outlet name on the image (user, 27 Nov 2026: "source likhna band kar").
  footStrip_(slide);
}

/**
 * Run from the editor: draws the photo, album, breaking and quote formats from the latest news post that has a photo and
 * logs the Drive folder. Posts nothing.
 */
function previewNewsStyles() {
  const info = logRows_().reverse().find(r => {
    if (!r.folderId || !/^hourly/.test(String(r.tier || ''))) return false;
    try {
      return postPhotos_(readPost_(DriveApp.getFolderById(String(r.folderId)))).length > 0;
    } catch (e) {
      return false;
    }
  });
  if (!info) throw new Error('No news post with a photo found in the log.');
  const base = readPost_(DriveApp.getFolderById(String(info.folderId)));
  const folder = postFolder_('news-styles-preview');
  ['photo', 'album', 'breaking', 'quote'].forEach(style => {
    const story = Object.assign({}, base.story, {
      slug: 'preview-' + style,
      quote: { text: 'यह सिर्फ़ डिज़ाइन का नमूना है, किसी का असली बयान नहीं', by: 'नमूना नाम', byEn: '', source: 'नमूना' },
    });
    const post = Object.assign({}, base, { format: 'single', style: style, story: story }, style === 'quote' ? { photos: [], photo: null } : {});
    const out = renderPost_(post, folder);
    out.images.forEach((b, i) => folder.createFile(b.copyBlob().setName(`${style}-${i + 1}.png`)));
    console.log(`${style}: https://docs.google.com/presentation/d/${out.presId}/edit`);
  });
  console.log('Folder: ' + folder.getUrl());
}
