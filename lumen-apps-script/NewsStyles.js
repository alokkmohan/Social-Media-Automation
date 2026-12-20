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
 * the words must stand between quotation marks in a headline (Hindi or English, the post's language) that reports
 * speech, word for word and whole, and the speaker's name must be in that same headline. The AI only points to them
 * (written.quote, quote_by, quote_by_en).
 */
let QUOTE_WHY_ = ''; // why the last verifiedQuote_ found no quote, for the log sheet

function verifiedQuote_(written, research, lang) {
  const english = lang === 'en';
  const want = quoteNorm_(written && written.quote);
  let by = String((written && written.quote_by) || '').replace(/\s+/g, ' ').trim();
  QUOTE_WHY_ = '';
  // The writer leaves quote and speaker empty for abuse, insults and words against a community, and when it can't tell
  // who spoke: then there is no card (the speaker is never guessed from the headline: "'Worst captain ever':
  // Rohit Sharma slammed by former selector" names the person spoken about, not the speaker; 20 Dec 2026).
  if (!want || !by) {
    QUOTE_WHY_ = want ? 'the writer named no speaker' : 'the writer found no quote it may use';
    return null;
  }
  const TITLES = english
    ? /^(pm|cm|minister|union|chief|president|prime|leader|mp|mla|captain|coach|former|ex|mr|mrs|ms|dr|shri|smt|ji)$/
    : /^(मंत्री|नेता|अध्यक्ष|सांसद|विधायक|सीएम|पीएम|मुख्यमंत्री|प्रधानमंत्री|राष्ट्रपति|कप्तान|कोच|पूर्व|केंद्रीय)$/;
  const names = quoteNorm_(by).split(' ').filter(w => w.length >= 3 && !TITLES.test(w));
  if (!names.length) {
    QUOTE_WHY_ = 'speaker name "' + by + '" is only a title';
    return null;
  }
  const SPEECH = english
    ? /[:,\u2013\u2014]|\s-\s|\b(says?|said|tells?|told|warns?|slams?|hits out|calls?|urges?|claims?|asks?|vows?|accuses?|appeals?|reacts?|responds?|replies|insists?|declares?|assures?|admits?|questions?|dares?|taunts?|on|hails?|praises?|lauds?|reveals?|recalls?|opens up|explains?|thanks?|defends?|blasts?|labels?|believes?|feels?|hopes?|wants?|quips?|jokes?|writes?|posts?|shares?|adds?|notes?|states?|remarks?|predicts?|confirms?|denies?|expresses?)\b/i
    : /[:,]|बोल|कह|बयान|चेताव|जवाब|दाव|तंज|धमक|वाद|आरोप|अपील/;
  // Every quoted span of 4+ words in a headline that reports speech and names the speaker. The words always come from
  // the headline itself: the writer's own copy only picks among them (exact match first), so a quote the writer
  // copied with a small slip still comes out word for word as the headline has it (20 Dec 2026).
  const found = [];
  let spans = 0;
  for (const h of research.headline_sources || []) {
    const title = String(h.title || '');
    if (english ? /[\u0900-\u097f]/.test(title) || !/[A-Za-z]/.test(title) : !/[\u0900-\u097f]/.test(title)) continue;
    for (const m of quoteSpans_(title, english)) {
      const inside = m.text.replace(/\s+/g, ' ').replace(/^[\s,.:;।-]+|[\s,:;-]+$/g, '');
      if (quoteNorm_(inside).split(' ').length < 4) continue;
      spans++;
      const rest = title.replace(m.whole, ' ');
      if (!SPEECH.test(rest)) continue;
      const restWords = quoteNorm_(rest).split(' ');
      if (!names.some(n => restWords.indexOf(n) >= 0)) continue;
      if (english && (!speakerFirst_(rest, names) || spokenAbout_(rest, names))) continue;
      found.push({ text: inside, source: h.source || '', exact: quoteNorm_(inside) === want });
    }
  }
  if (!found.length) {
    QUOTE_WHY_ = spans ? `no headline quote names "${by}" as the speaker` : 'no headline has a quote of 4+ words';
    return null;
  }
  const pickQ = found.find(f => f.exact) || found.find(f => closeQuote_(quoteNorm_(f.text), want));
  if (!pickQ) {
    QUOTE_WHY_ = 'the writer\'s quote matches none of the headline quotes';
    return null;
  }
  if (english && INSULT_WORDS.test(pickQ.text)) {
    QUOTE_WHY_ = 'the quote is an insult';
    return null;
  }
  return { text: pickQ.text, by: by.slice(0, 60), byEn: String(written.quote_by_en || (english ? by : '')).trim().slice(0, 60),
    source: pickQ.source };
}

/**
 * True when the headline names the person as the one spoken about, not the speaker: "Rohit Sharma slammed by former
 * selector", "Virat Kohli gets blunt advice from Australia great", "Rahul Gandhi attacked by BJP spokesperson", and the
 * person the words were said to or about: "Gavaskar on Virat Kohli", "Kharge tells Narendra Modi" (20 Dec 2026).
 */
function spokenAbout_(rest, names) {
  const words = String(rest).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
  const PASSIVE = /^(by|gets?|got|receives?|received|faces?|faced|slammed|attacked|criticised|criticized|trolled|targeted|blasted|told|asked|warned|advised|mocked|questioned|hit|accused|called|labelled|labeled|branded|urged|praised|hailed|backed|defended|from|after)$/;
  const TARGET = /^(on|to|about|against|over|tells?|told|slams?|hails?|praises?|lauds?|thanks?|urges?|asks?|warns?|accuses?|attacks?|blasts?|backs?|defends?|dares?|taunts?|questions?|labels?|calls?|mocks?|advises?|congratulates?|reminds?)$/;
  for (let i = 0; i < words.length; i++) {
    if (names.indexOf(words[i]) < 0) continue;
    if (i > 0 && names.indexOf(words[i - 1]) < 0 && TARGET.test(words[i - 1])) return true;
    let j = i + 1;
    while (j < words.length && names.indexOf(words[j]) >= 0) j++;
    // the next two words after the name: "slammed by", "gets blunt advice", "attacked by"
    if (words.slice(j, j + 2).some(w => PASSIVE.test(w)) && !/^(says?|said|reveals?|tells?|on)$/.test(words[j] || '')) return true;
  }
  return false;
}

/**
 * True when the speaker's name stands where the speaker stands in an English headline: right after the quote
 * ("'…': Shubman Gill reveals"), before "says" ("Hansi Flick says '…'"), or after "says" ("'…', says PM Narendra Modi"),
 * with at most a title or a short description in front ("India pacer Jasprit Bumrah", "Australia great Ricky Ponting").
 * Any other word in front means the name is the person the words were said to or about: "Gavaskar on captain Rohit
 * Sharma", "Gavaskar criticises Virat Kohli", "Kharge tells PM Narendra Modi", "Ponting hails India pacer Jasprit
 * Bumrah" (laptop review, 20 Dec 2026). Fewer cards, but no quote under the wrong name.
 */
function speakerFirst_(rest, names) {
  const words = String(rest).replace(/\s+-\s+[^-]+$/, ' ').toLowerCase().replace(/[\u2018\u2019]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
  const at = words.findIndex(w => names.indexOf(w) >= 0);
  if (at < 0) return false;
  if (!words.slice(0, at).every(w => SPEAKER_LEAD.test(w))) return false;
  // After the name: the end of the headline or a word of speaking ("says", "reveals", "on", "at Delhi rally"). Anything
  // else means the name is spoken about: "Rahul Gandhi under fire from BJP", "Rohit Sharma dropped as captain",
  // "Virat Kohli's critic speaks out" (laptop review of 412e14d, 20 Dec 2026).
  let j = at;
  while (j < words.length && names.indexOf(words[j]) >= 0) j++;
  return j >= words.length || SPEAKER_NEXT.test(words[j]);
}

/** Words that may follow the speaker's name: speaking, and where or when they spoke. */
const SPEAKER_NEXT = /^(says?|said|tells?|told|reveals?|recalls?|hails?|praises?|lauds?|warns?|urges?|slams?|hits|calls?|asks?|vows?|claims?|accuses?|appeals?|reacts?|responds?|replies|replied|insists?|declares?|assures?|admits?|questions?|dares?|taunts?|explains?|thanks?|defends?|blasts?|labels?|believes?|feels?|hopes?|wants?|quips?|jokes?|writes?|wrote|posts?|shares?|adds?|notes?|states?|remarks?|predicts?|confirms?|denies?|expresses?|speaks?|spoke|opens?|breaks|addresses?|announces?|promises?|pledges?|stresses?|underlines?|clarifies?|sets|issues?|on|at|in|during|ahead|while|amid|before)$/;

/** Words that may stand before the speaker's name: titles, roles, places, parties, companies, and "says". */
const SPEAKER_LEAD = /^(says|said|exclusive|watch|video|breaking|live|pm|cm|minister|union|chief|deputy|president|vice|prime|leader|mp|mla|captain|skipper|coach|former|ex|mr|mrs|ms|dr|shri|smt|sir|ji|governor|senator|spokesperson|secretary|home|finance|external|affairs|defence|foreign|chairman|chairperson|chair|ceo|cfo|founder|co|boss|manager|head|director|filmmaker|actor|actress|singer|star|superstar|veteran|legend|legendary|great|icon|batter|batsman|bowler|pacer|spinner|opener|keeper|striker|player|scientist|economist|expert|billionaire|tech|india|indian|pakistan|pakistani|australia|australian|england|english|british|uk|us|american|china|chinese|russia|russian|bjp|congress|aap|tmc|sp|bsp|rbi|sebi|nasa|isro|openai|google|microsoft|apple|meta|tesla|nvidia|amazon|anthropic|bollywood|hollywood|the|union|state|national|team|club|real|madrid|barcelona|barca|bayern|united|city)$/;

/** Insults that make a quote card unfit (the writer is told to skip them too). */
const INSULT_WORDS = /\b(liars?|thie(f|ves)|idiots?|traitors?|shameless|stupid|fools?|morons?|bastards?|scum|anti-nationals?|chors?|jokers?|clowns?|terrorists?|pigs?|dogs?)\b/i;

/** Two quotes that share at least 80% of their words (a small slip in the writer's copy). */
function closeQuote_(a, b) {
  const A = a.split(' '), B = b.split(' ');
  const shared = A.filter(w => B.indexOf(w) >= 0).length;
  return shared / Math.max(A.length, B.length) >= 0.8;
}

/**
 * Quoted spans of a headline: [{text, whole}]. Hindi: between any quotation marks. English: between double marks, or
 * between single marks that open after a space or the start and close before a space or a punctuation mark, so that
 * an apostrophe inside a word (won't, India's) does not end the quote.
 */
function quoteSpans_(title, english) {
  const out = [];
  const add = re => {
    let m;
    while ((m = re.exec(title))) out.push({ text: m[m.length - 1], whole: m[0] });
  };
  if (!english) {
    add(new RegExp(`[${QUOTE_MARKS}]([^${QUOTE_MARKS}]{12,130})[${QUOTE_MARKS}]`, 'g'));
    return out;
  }
  add(/["\u201c]([^"\u201c\u201d]{12,130})["\u201d]/g);
  add(/(?:^|(?<=[\s(:\u2013-]))['\u2018]((?:[^'\u2018\u2019]|['\u2019](?=[A-Za-z])){12,130}?)['\u2019](?=[\s:,.;!?)\u2013-]|$)/g);
  return out;
}

/**
 * True when one of a Google News story's headlines (its own or another outlet's) has a quoted span of 4+ words in the
 * post's language, so it may become a quote card. No AI call: used to skip the rest before any work (NEWS_QUOTES_ONLY).
 */
function storyHasQuote_(c) {
  const english = typeof newsLangMode_ === 'function' ? newsLangMode_() === 'english' : false;
  return [c.title].concat((c.news || []).map(n => n.title)).some(t =>
    quoteSpans_(String(t || ''), english || !/[\u0900-\u097f]/.test(String(t || '')))
      .some(m => quoteNorm_(m.text).split(' ').length >= 4));
}

/**
 * Quotes only, English (CFG.NEWS_QUOTES_ONLY): the quote and its speaker from the story's headlines alone, with one small
 * AI call, before any research or writing. A story without a usable quote, or without a free photo of the speaker,
 * then costs one short call instead of the research, the whole post and its fix (20 Dec 2026: the free Groq allowance
 * of 200,000 tokens a day ran out by 9:47 AM, while no post went out). Returns {quote, photos} or null (QUOTE_WHY_).
 */
function quoteFirst_(pick) {
  QUOTE_WHY_ = '';
  const sources = [{ title: String(pick.title || '').replace(/\s+-\s+[^-]+$/, ''), source: pick.source || '' }]
    .concat((pick.news || []).map(n => ({ title: n.title, source: n.source || '' }))).filter(h => h.title).slice(0, 7);
  const prompt = `English news headlines about one story:
${sources.map((h, i) => `${i + 1}. ${h.title}`).join('\n')}

Find a statement in quotation marks in these headlines and who said it.${QUOTE_RULES_EN}
- The speaker is the person who said the words, never the person they were said about or to ("'He must go': X on Y" and "'You failed': Y slammed by X" were said by X).`;
  const schema = {
    type: 'OBJECT',
    properties: { quote: { type: 'STRING' }, quote_by: { type: 'STRING' }, quote_by_en: { type: 'STRING' } },
    required: ['quote', 'quote_by', 'quote_by_en'],
  };
  let found;
  try {
    found = askJson_(prompt, schema, 'quote');
  } catch (e) {
    QUOTE_WHY_ = 'the quote check failed: ' + String(e.message).slice(0, 200);
    return null;
  }
  const quote = verifiedQuote_(found, { headline_sources: sources }, 'en');
  if (!quote) return null;
  const photos = speakerPhoto_(quote, Date.now() + 25000);
  return photos.length ? { quote: quote, photos: photos } : null;
}

/**
 * A free photo of the speaker from Wikimedia Commons (the full name must be in the file name), or []. A sponsor wall or
 * press-room backdrop behind the speaker is fine here (Commons files carry no agency watermark); the photo must still be
 * a real, clear photograph of that one person. The check's note for every refused photo goes to the log (QUOTE_WHY_).
 */
function speakerPhoto_(quote, deadline) {
  const name = quote.byEn.replace(/[^A-Za-z .'-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (name.split(' ').length < 2) {
    QUOTE_WHY_ = `speaker "${quote.byEn || quote.by}" has no full English name for the photo search`;
    return [];
  }
  const refused = [];
  try {
    const list = commonsImages_([name], deadline)
      .filter(c => !/stadium|road|airport|nagar|temple|statue|signature|grave|logo|poster|map\b|\.svg|hospital|college|university|station/i.test(c.page));
    if (!list.length) QUOTE_WHY_ = `no Wikimedia Commons photo named "${name}"`;
    for (const c of list.slice(0, 4)) {
      if (Date.now() > deadline) break;
      const ph = downloadPhoto_(c.url, 600);
      if (!ph) {
        refused.push(`${c.page}: could not download`);
        continue;
      }
      const v = checkPhoto_(ph.blob, { head: `A statement by ${name}`, kind: 'news' },
        { summary: `The photo must be a real photograph in which one person, ${name}, is clearly the main subject (portrait or speaking). A group, a building or an object is not relevant. Logos of sponsors or of the event on a wall behind the person are fine.` });
      if (!speakerPhotoOk_(v)) {
        refused.push(`${c.page}: ${v.note || 'refused'}`);
        continue;
      }
      return [Object.assign(ph, { article: c.page, outlet: 'Wikimedia Commons', credit: c.credit, posX: v.x, posY: v.y, fit: 'cover' })];
    }
    if (list.length) {
      QUOTE_WHY_ = `no Commons photo of "${name}" passed the photo check` + (refused.length ? ` (${refused.join('; ').slice(0, 400)})` : '');
    }
  } catch (e) {
    QUOTE_WHY_ = `the photo search for "${name}" failed: ${String(e.message).slice(0, 200)}`;
    console.warn('Speaker photo: ' + e.message);
  }
  return [];
}

/** A speaker photo passes when it is a real, clear, relevant photograph and not a logo or a text block (branding allowed). */
function speakerPhotoOk_(v) {
  const p = v.parts || {};
  if (!v.parts) return v.ok && !v.logo;
  return p.is_photo && !p.is_logo && p.relevant && p.quality_ok && !p.mostly_text;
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

/**
 * Run from the editor: finds the next story on the news pages whose headlines quote a named person, writes it like a
 * real post (research, writing, quote check, speaker photo, Quality Gate) and draws the quote card into the Drive folder
 * "quote-preview". English, whatever Config.js says. Posts nothing and adds nothing to the log sheet. Logs each story it
 * tried and why it did or did not become a quote card.
 */
function previewQuotePost() {
  const was = [CFG.NEWS_LANG_MODE, CFG.NEWS_QUOTE_GAP];
  CFG.NEWS_LANG_MODE = 'english';
  CFG.NEWS_QUOTE_GAP = 0;
  try {
    const t0 = Date.now();
    const cands = mainNewsPicks_(mainNewsCandidates_(), 30).filter(storyHasQuote_);
    if (!cands.length) {
      console.log('No story on the news pages quotes anyone right now. Try again later.');
      return;
    }
    const out = postFolder_('quote-preview');
    const tried = [];
    for (const pick of cands) {
      if (Date.now() - t0 > 220000) break;
      const res = prepareStory_(pick, { single: true });
      if (!res.ok || res.style !== 'quote') {
        tried.push(`${pick.title}: ${res.ok ? 'no quote card (' + res.style + ')' : res.reason}`);
        continue;
      }
      const saved = savePrepared_(res);
      const drawn = renderPost_(readPost_(saved), out);
      drawn.images.forEach((b, i) => out.createFile(b.copyBlob().setName(`${res.story.slug}-quote-${i + 1}.png`)));
      out.createFile(res.story.slug + '-caption.txt', res.story.caption);
      console.log(`Quote: "${res.story.quote.text}" (${res.story.quote.by}, ${res.story.quote.source})\n` +
        `Photo: ${(res.story.photo_credits || []).join('; ')}\nSlides: https://docs.google.com/presentation/d/${drawn.presId}/edit\n` +
        `Folder: ${out.getUrl()}` + (tried.length ? '\nSkipped first:\n' + tried.join('\n') : ''));
      return;
    }
    console.log('No quote card made. Tried:\n' + tried.join('\n'));
  } finally {
    CFG.NEWS_LANG_MODE = was[0];
    CFG.NEWS_QUOTE_GAP = was[1];
    RENDER_LANG_ = 'hi';
  }
}
