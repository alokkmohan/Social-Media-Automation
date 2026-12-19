/**
 * Carousel images drawn in Google Slides and exported as PNG (1600 x 2000, 4:5):
 *   1 cover (photo + headline)  2 पूरा मामला (photo + 3 cards)  3 सबसे चौंकाने वाली बात (photo)
 *   4 ताज़ा ख़बर (photo + 3 cards)  5 follow + discussion question
 * Layout is planned on a 1080 x 1350 px canvas; the slide page is 540 x 675 pt.
 */
const PX = 0.5;          // px → pt
const LINE_BASE = 1.31;  // natural line height of Noto Sans Devanagari (Slides line spacing 100%)
const INSET = 14.4;      // Slides keeps a 0.1 inch padding inside text boxes
const BAND_TOP = 128;    // the photo band on slides 2-4 starts below the brand row
const CONTENT_BOTTOM = 1300;
const PHOTO_MAX_H = 520; // photo band height on slides 2-4: at most this,
const PHOTO_GOOD_H = 340; // the type is made smaller until the band is at least this tall,
const PHOTO_MIN_H = 260; // and below this the slide is drawn without its photo

// Average glyph widths (em) of Noto Sans Devanagari at weight 500 and 800, measured in a browser:
// consonant, vowel letter, spacing vowel sign, virama, space, a-z, A-Z, digit, punctuation
const GLYPH_EM = {
  500: [0.60, 0.75, 0.29, -0.45, 0.25, 0.55, 0.64, 0.57, 0.31],
  800: [0.66, 0.82, 0.33, -0.48, 0.22, 0.60, 0.68, 0.60, 0.31],
};

function P_(px) {
  return px * PX;
}

// Other Indic scripts (Bengali to Malayalam) share Devanagari's layout inside their own 128-code block, so the same
// classes are used at their offset; Tamil, Telugu, Kannada and Malayalam letters are wider (INDIC_WIDTH).
const INDIC_WIDTH = { 0x980: 1, 0xa00: 0.95, 0xa80: 1, 0xb00: 1.05, 0xb80: 1.2, 0xc00: 1.12, 0xc80: 1.12, 0xd00: 1.25 };

function textEmScale_(o) {
  return o >= 0x980 && o < 0xd80 ? INDIC_WIDTH[o & ~0x7f] || 1.1 : 1;
}

function glyphClass_(o) {
  if (o >= 0x980 && o < 0xd80) o = 0x900 + (o & 0x7f); // another Indic script: same class as the Devanagari letter
  if ((o >= 0x915 && o <= 0x939) || (o >= 0x958 && o <= 0x95f)) return 0;
  if (o >= 0x904 && o <= 0x914) return 1;
  if ([0x93e, 0x93f, 0x940, 0x949, 0x94a, 0x94b, 0x94c, 0x903].indexOf(o) >= 0) return 2;
  if (o === 0x94d) return 3;
  if (o === 0x20 || o === 0xa0) return 4;
  if (o >= 0x61 && o <= 0x7a) return 5;
  if (o >= 0x41 && o <= 0x5a) return 6;
  if (o >= 0x30 && o <= 0x39) return 7;
  if (o >= 0x900 && o <= 0x97f) return o === 0x964 || o === 0x965 ? 8 : -1;
  return 8;
}

function textEm_(text, weight) {
  const lo = GLYPH_EM[500];
  const hi = GLYPH_EM[800];
  const f = Math.min(1, Math.max(0, ((weight || 500) - 500) / 300));
  let em = 0;
  for (const ch of String(text)) {
    const cp = ch.codePointAt(0);
    const k = glyphClass_(cp);
    if (k >= 0) em += (lo[k] + (hi[k] - lo[k]) * f) * (k === 3 ? 1 : textEmScale_(cp));
  }
  return em;
}

/** Estimated line breaks (with a safety margin). No-break spaces keep words together. */
function wrapLines_(text, fontPx, maxPx, weight) {
  const limit = maxPx * 0.95;
  const space = textEm_(' ', weight) * fontPx;
  const lines = [];
  let cur = '';
  let curW = 0;
  String(text).split(/ +/).forEach(word => {
    const w = textEm_(word, weight) * fontPx;
    if (!cur) {
      cur = word;
      curW = w;
    } else if (curW + space + w <= limit) {
      cur += ' ' + word;
      curW += space + w;
    } else {
      lines.push(cur);
      cur = word;
      curW = w;
    }
  });
  if (cur) lines.push(cur);
  return lines;
}

/** Joins the last two words so a short word never sits alone on the last line. */
function noOrphan_(t) {
  const s = String(t || '');
  const i = s.lastIndexOf(' ');
  if (i < 0) return s;
  return Array.from(s.slice(i + 1).replace(/\]\]$/, '')).length <= 10 ? s.slice(0, i) + '\u00A0' + s.slice(i + 1) : s;
}

function widestLine_(lines, fontPx, weight) {
  return Math.max.apply(null, lines.map(l => textEm_(l, weight) * fontPx));
}

/** "[[...]]" marks become yellow highlights; short highlights never break across lines. */
function parseMarks_(marked) {
  const ranges = [];
  const re = /\[\[(.+?)\]\]/g;
  let plain = '';
  let last = 0;
  let m;
  while ((m = re.exec(marked))) {
    plain += marked.slice(last, m.index);
    let inner = m[1];
    if (inner.split(/[ \u00A0]/).length <= 3) inner = inner.replace(/ /g, '\u00A0');
    ranges.push([plain.length, plain.length + inner.length]);
    plain += inner;
    last = re.lastIndex;
  }
  plain += marked.slice(last);
  return { plain: plain, ranges: ranges };
}

/** Text that cannot fit even at the smallest sizes (checked before anything is drawn). */
function layoutProblems_(s) {
  const p = [];
  if (wrapLines_(parseMarks_(s.head_marked || s.head).plain, 44, 960, 800).length > 4) p.push('head is too long for the cover');
  if (s.sub && wrapLines_(s.sub, 26, 900, 600).length > 3) p.push('sub is too long for the cover');
  s.background.concat(s.news).forEach(c => {
    if (wrapLines_(c, 32, 836, 500).length > 3) p.push('card too long: ' + c);
  });
  if (wrapLines_(s.shock, 48, 898, 700).length > 6) p.push('shock is too long');
  if (wrapLines_(s.q, 40, 780, 800).length > 3) p.push('q is too long');
  [s.background_title, s.news_title].forEach(t => {
    if (wrapLines_(t, 48, 978, 800).length > 2) p.push('section title too long: ' + t);
  });
  return p;
}

// ---------- drawing helpers ----------

function textBox_(slide, text, x, y, w, h, o) {
  const box = slide.insertTextBox(text, P_(x - INSET), P_(y - INSET), P_(w + 2 * INSET), P_(h + 2 * INSET));
  const range = box.getText();
  range.getTextStyle()
    .setFontFamilyAndWeight(o.font || langFont_(), o.weight || 500)
    .setFontSize(P_(o.size))
    .setForegroundColor(o.color || CFG.TEXT);
  const align = o.align === 'center' ? SlidesApp.ParagraphAlignment.CENTER
    : o.align === 'end' ? SlidesApp.ParagraphAlignment.END : SlidesApp.ParagraphAlignment.START;
  range.getParagraphStyle()
    .setParagraphAlignment(align)
    .setLineSpacing(Math.max(100, Math.round(((o.lh || LINE_BASE) / LINE_BASE) * 100)))  // Slides refuses less than 100%
    .setSpaceAbove(0)
    .setSpaceBelow(0);
  box.setContentAlignment(o.valign === 'top' ? SlidesApp.ContentAlignment.TOP : SlidesApp.ContentAlignment.MIDDLE);
  return box;
}

function rect_(slide, x, y, w, h, fill, o) {
  o = o || {};
  const s = slide.insertShape(o.type || SlidesApp.ShapeType.RECTANGLE, P_(x), P_(y), P_(w), P_(h));
  s.getFill().setSolidFill(fill);
  const border = s.getBorder();
  if (o.border) {
    border.setWeight(P_(o.borderPx || 2));
    border.getLineFill().setSolidFill(o.border);
  } else {
    border.setTransparent();
  }
  return s;
}

function pill_(slide, text, x, y, o) {
  const h = Math.round(o.size * 1.7);
  const w = Math.ceil((textEm_(text, o.weight) * o.size) / 0.95) + 2 * o.padX;
  const left = o.center ? x - w / 2 : x;
  rect_(slide, left, y, w, h, o.fill, { type: SlidesApp.ShapeType.ROUND_RECTANGLE });
  textBox_(slide, text, left - 20, y, w + 40, h, { size: o.size, weight: o.weight, color: o.color, align: 'center' });
  return { w: w, h: h };
}

/** The page badge: a yellow square with the initials (CFG.MONOGRAM). The old Lumen logo is in Assets.js, unused. */
function logo_(slide, x, y, size) {
  rect_(slide, x, y, size, size, CFG.YELLOW);
  textBox_(slide, CFG.MONOGRAM, x, y, size, size,
    { font: CFG.LATIN_FONT, size: Math.round(size * 0.42), weight: 800, color: CFG.BLACK, align: 'center' });
}

function brandRow_(slide, dark) {
  logo_(slide, 44, 24, 80);
  textBox_(slide, CFG.BRAND, 138, 39, 500, 50, { font: CFG.LATIN_FONT, size: 26, weight: 800, color: CFG.WHITE });
  textBox_(slide, '@' + CFG.HANDLE, 600, 39, 436, 50,
    { font: CFG.LATIN_FONT, size: 23, weight: 600, color: dark ? CFG.YELLOW : CFG.GREY, align: 'end' });
}

function footStrip_(slide) {
  rect_(slide, 0, CFG.H - 12, CFG.W, 12, CFG.YELLOW);
}

/**
 * Fills the full-width band top..bottom with the photo `ph` ({meta, blob}), like CSS background-size: cover,
 * keeping its subject in view. Parts outside the band must be hidden afterwards by shapes drawn over them.
 * A logo (meta.fit "contain") is never cropped: it is shown whole, centred on a white band.
 */
function photoBand_(slide, ph, top, bottom) {
  const W = CFG.W;
  const boxH = bottom - top;
  if (ph.meta.fit === 'contain') {
    rect_(slide, 0, top, W, boxH, '#FFFFFF');
    const pad = Math.min(60, boxH * 0.15);
    const s = Math.min((W - 2 * pad) / ph.meta.w, (boxH - 2 * pad) / ph.meta.h);
    const lw = ph.meta.w * s;
    const lh = ph.meta.h * s;
    slide.insertImage(ph.blob, P_((W - lw) / 2), P_(top + (boxH - lh) / 2), P_(lw), P_(lh));
    return;
  }
  const k = Math.max(W / ph.meta.w, boxH / ph.meta.h);
  const iw = ph.meta.w * k;
  const ih = ph.meta.h * k;
  const px = ph.meta.posX == null ? 50 : ph.meta.posX;
  const py = ph.meta.posY == null ? 45 : ph.meta.posY;
  const ix = Math.min(0, Math.max(W - iw, W / 2 - (iw * px) / 100));
  const iy = Math.min(top, Math.max(bottom - ih, top + boxH / 2 - (ih * py) / 100));
  slide.insertImage(ph.blob, P_(ix), P_(iy), P_(iw), P_(ih));
}

/** Photo band for slides 2-4: overflow hidden in the background colour, a thin yellow line under it. */
function maskedBand_(slide, ph, top, bottom, bg) {
  photoBand_(slide, ph, top, bottom);
  rect_(slide, 0, 0, CFG.W, top, bg);
  rect_(slide, 0, bottom, CFG.W, CFG.H - bottom, bg);
  rect_(slide, 0, bottom, CFG.W, 6, CFG.YELLOW);
}

// ---------- slides ----------

function coverSlide_(slide, s, ph, scale) {
  const W = CFG.W;
  const picTop = 650;
  slide.getBackground().setSolidFill(CFG.NAVY);
  if (ph) {
    photoBand_(slide, ph, picTop, CFG.H - 12);
    rect_(slide, 0, 0, W, picTop, CFG.NAVY); // hides any part of the photo above its frame
  }
  rect_(slide, 0, 0, W, 112, CFG.BLACK);
  logo_(slide, 36, 17, 78);
  textBox_(slide, CFG.BRAND, 130, 31, 520, 50, { font: CFG.LATIN_FONT, size: 25, weight: 800, color: CFG.WHITE });
  textBox_(slide, '@' + CFG.HANDLE, 560, 31, 476, 50,
    { font: CFG.LATIN_FONT, size: 24, weight: 700, color: CFG.YELLOW, align: 'end' });
  if (ph) {
    coverText_(slide, s, 112, picTop, scale, false);
  } else {
    coverText_(slide, s, 112, 1060, scale, true);
    logo_(slide, W / 2 - 100, 1080, 200);
  }
  footStrip_(slide);
}

function coverText_(slide, s, top, bottom, scale, big) {
  const mk = parseMarks_(noOrphan_(s.head_marked || s.head));
  const sub = noOrphan_(s.sub);
  const headSizes = (big ? [84, 78, 72, 66, 60] : sub ? [66, 62, 58, 54, 50, 46] : [72, 68, 64, 60, 56, 52]).map(v => Math.round(v * scale));
  const subSizes = (big ? [40, 36, 33] : [34, 32, 30, 28, 26]).map(v => Math.round(v * scale));
  const pillSize = 30;
  const pillH = Math.round(pillSize * 1.7);
  const headLH = 1.34;
  const subLH = 1.42;
  const avail = bottom - top - 36;
  const plan = (hs, ss) => {
    const hl = wrapLines_(mk.plain, hs, 960, 800).length;
    const sl = sub ? wrapLines_(sub, ss, 900, 600).length : 0;
    const total = pillH + 26 + hl * hs * headLH + (sub ? 22 + 3 + 16 + sl * ss * subLH : 0);
    return { hs: hs, ss: ss, hl: hl, sl: sl, total: total, fits: hl <= 4 && sl <= 3 && total <= avail };
  };
  let best = null;
  for (const hs of headSizes) {
    for (const ss of subSizes) {
      const p = plan(hs, ss);
      if (p.fits) { best = p; break; }
    }
    if (best) break;
  }
  if (!best) best = plan(headSizes[headSizes.length - 1], subSizes[subSizes.length - 1]);

  let y = top + Math.max(18, (bottom - top - best.total) / 2);
  pill_(slide, s.pill, CFG.W / 2, y, { size: pillSize, weight: 800, fill: CFG.YELLOW, color: CFG.BLACK, padX: 22, center: true });
  y += pillH + 26;
  const headH = best.hl * best.hs * headLH;
  const box = textBox_(slide, mk.plain, 60, y, 960, headH,
    { size: best.hs, weight: 800, color: CFG.WHITE, align: 'center', lh: headLH });
  mk.ranges.forEach(r => box.getText().getRange(r[0], r[1]).getTextStyle()
    .setBackgroundColor(CFG.YELLOW).setForegroundColor(CFG.BLACK));
  y += headH;
  if (sub) {
    y += 22;
    const ruleW = Math.min(900, widestLine_(wrapLines_(sub, best.ss, 900, 600), best.ss, 600) + 60);
    rect_(slide, CFG.W / 2 - ruleW / 2, y, ruleW, 3, '#33568C');
    y += 19;
    textBox_(slide, sub, 90, y, 900, best.sl * best.ss * subLH,
      { size: best.ss, weight: 600, color: '#C8D6EA', align: 'center', lh: subLH });
  }
}

/** Slides 2 and 4. With a photo (`ph`), the photo band sits under the brand row and the cards below it. */
function cardsSlide_(slide, pill, rawTitle, rawItems, scale, ph, firstNo) {
  const title = noOrphan_(rawTitle);
  const items = rawItems.map(noOrphan_);
  const X = 48;
  const WD = CFG.W - 48 - 54;
  const TX = 108;
  const TW = WD - TX - 34;
  const pillH = Math.round(27 * 1.7);
  // With a photo the type and padding are tighter, so the photo gets about a third of the slide.
  const look = ph
    ? { titles: [58, 54, 50, 46, 42], cards: [38, 36, 34, 32, 30], pad: 22, gap: 18, lh: 1.42, ruleGap: 30 }
    : { titles: [66, 60, 54, 48], cards: [42, 40, 38, 35, 32], pad: 30, gap: 26, lh: 1.5, ruleGap: 42 };
  const titleSizes = look.titles.map(v => Math.round(v * scale));
  const cardSizes = look.cards.map(v => Math.round(v * scale));
  const room = CONTENT_BOTTOM - BAND_TOP - 30; // below the brand row, minus the gap under the photo
  const plan = (ts, cs) => {
    const tl = wrapLines_(title, ts, WD, 800).length;
    const cl = items.map(t => wrapLines_(t, cs, TW, 500).length);
    const cardH = cl.map(n => Math.max(60, n * cs * look.lh) + 2 * look.pad);
    const total = pillH + 16 + tl * ts * LINE_BASE + 18 + 8 + look.ruleGap +
      cardH.reduce((a, b) => a + b, 0) + look.gap * (items.length - 1);
    const textOk = tl <= 2 && Math.max.apply(null, cl) <= 3;
    const photoH = ph ? Math.min(PHOTO_MAX_H, room - total) : 0;
    return {
      ts: ts, cs: cs, tl: tl, cardH: cardH, total: total, photoH: photoH,
      fits: textOk && (ph ? photoH >= PHOTO_GOOD_H : total <= 1130),
    };
  };
  let best = null;
  for (const ts of titleSizes) {
    for (const cs of cardSizes) {
      const p = plan(ts, cs);
      if (p.fits) { best = p; break; }
    }
    if (best) break;
  }
  if (!best) best = plan(titleSizes[titleSizes.length - 1], cardSizes[cardSizes.length - 1]);
  if (ph && best.photoH < PHOTO_MIN_H) return cardsSlide_(slide, pill, rawTitle, rawItems, scale, null, firstNo);

  slide.getBackground().setSolidFill(CFG.NAVY);
  let y;
  if (ph) {
    const bandBottom = BAND_TOP + best.photoH;
    maskedBand_(slide, ph, BAND_TOP, bandBottom, CFG.NAVY);
    y = bandBottom + 30 + Math.max(0, (room - best.photoH - best.total) / 2);
  } else {
    y = Math.max(150, 140 + (1305 - 140 - best.total) / 2);
  }
  brandRow_(slide, false);
  pill_(slide, pill, X, y, { size: 27, weight: 700, fill: CFG.YELLOW, color: CFG.BLACK, padX: 16 });
  y += pillH + 16;
  const titleH = best.tl * best.ts * LINE_BASE;
  textBox_(slide, title, X, y, WD, titleH, { size: best.ts, weight: 800, color: CFG.WHITE, lh: LINE_BASE });
  y += titleH + 18;
  rect_(slide, X, y, 90, 8, CFG.YELLOW);
  y += 8 + look.ruleGap;
  items.forEach((t, i) => {
    const h = best.cardH[i];
    const cy = y + h / 2;
    rect_(slide, X, y, WD, h, CFG.NAVY_CARD, { border: CFG.NAVY_BORDER, borderPx: 2 });
    rect_(slide, X, y, 8, h, CFG.YELLOW);
    rect_(slide, X + 30, cy - 26, 52, 52, CFG.BLACK, { type: SlidesApp.ShapeType.ELLIPSE });
    textBox_(slide, String((firstNo || 0) + i + 1), X + 30, cy - 26, 52, 52,
      { font: CFG.LATIN_FONT, size: 28, weight: 800, color: CFG.YELLOW, align: 'center' });
    textBox_(slide, t, X + TX, y + look.pad, TW, h - 2 * look.pad, { size: best.cs, weight: 500, color: CFG.TEXT, lh: look.lh });
    y += h + look.gap;
  });
  footStrip_(slide);
}

/** Slide 3. With a photo (`ph`), the photo band sits under the brand row and the text below it. */
function shockSlide_(slide, s, scale, ph) {
  const X = 70;
  const TX = 112;
  const TW = CFG.W - TX - 70;
  const LH = 1.4;
  const shock = noOrphan_(s.shock);
  const next = noOrphan_(L_('next') + s.news_title);
  const nextH = wrapLines_(next, 32, CFG.W - 2 * X, 600).length * 32 * 1.4;
  const pillH = Math.round(28 * 1.7);
  const gapA = ph ? 36 : 56;
  const gapB = ph ? 40 : 60;
  const room = CONTENT_BOTTOM - BAND_TOP - 30;
  const sizes = (ph ? [60, 56, 52, 48, 44, 40] : [72, 66, 60, 56, 52, 48]).map(v => Math.round(v * scale));
  const measure = z => {
    const n = wrapLines_(shock, z, TW, 700).length;
    const textH = n * z * LH;
    const total = pillH + gapA + textH + gapB + nextH;
    const photoH = ph ? Math.min(PHOTO_MAX_H, room - total) : 0;
    return { fs: z, textH: textH, total: total, photoH: photoH, fits: n <= 6 && (ph ? photoH >= PHOTO_GOOD_H : textH <= 680) };
  };
  let m = null;
  for (const z of sizes) {
    const t = measure(z);
    if (t.fits) { m = t; break; }
  }
  if (!m) m = measure(sizes[sizes.length - 1]);
  if (ph && m.photoH < PHOTO_MIN_H) return shockSlide_(slide, s, scale, null);

  slide.getBackground().setSolidFill(CFG.BLACK);
  let y;
  if (ph) {
    const bandBottom = BAND_TOP + m.photoH;
    maskedBand_(slide, ph, BAND_TOP, bandBottom, CFG.BLACK);
    y = bandBottom + 30 + Math.max(0, (room - m.photoH - m.total) / 2);
  } else {
    y = Math.max(150, 130 + (1300 - 130 - m.total) / 2);
  }
  brandRow_(slide, true);
  pill_(slide, L_('shock'), X, y, { size: 28, weight: 800, fill: CFG.YELLOW, color: CFG.BLACK, padX: 18 });
  y += pillH + gapA;
  rect_(slide, X, y + 6, 10, Math.max(20, m.textH - 12), CFG.YELLOW);
  textBox_(slide, shock, TX, y, TW, m.textH, { size: m.fs, weight: 700, color: CFG.WHITE, lh: LH });
  y += m.textH + gapB;
  textBox_(slide, next, X, y, CFG.W - 2 * X, nextH, { size: 32, weight: 600, color: CFG.GREY, lh: 1.4 });
  footStrip_(slide);
}

function followSlide_(slide, s, scale) {
  const W = CFG.W;
  slide.getBackground().setSolidFill(CFG.NAVY);
  brandRow_(slide, true);
  const q = noOrphan_(s.q);
  const qSizes = [52, 48, 44, 40].map(v => Math.round(v * scale));
  let qs = qSizes[qSizes.length - 1];
  for (const z of qSizes) {
    if (wrapLines_(q, z, 780, 800).length <= 3) { qs = z; break; }
  }
  const qH = wrapLines_(q, qs, 780, 800).length * qs * 1.38;
  const btnText = L_('follow');
  const btnH = 76;
  const btnW = Math.ceil((textEm_(btnText, 800) * 38) / 0.95) + 120;
  const cardPadTop = 52;
  const cardPadBot = 52;
  const cardH = cardPadTop + qH + 16 + 42 + 44 + btnH + 28 + 50 + 8 + 36 + cardPadBot;
  const logoSize = 180;
  const total = logoSize + 44 + cardH;
  let y = Math.max(150, 120 + (CFG.H - 120 - total) / 2);
  logo_(slide, W / 2 - logoSize / 2, y, logoSize);
  y += logoSize + 44;
  const cardX = 80;
  const cardW = W - 2 * cardX;
  rect_(slide, cardX, y, cardW, cardH, CFG.NAVY_CARD, { border: CFG.NAVY_BORDER, borderPx: 2 });
  rect_(slide, cardX, y, cardW, 8, CFG.YELLOW);
  let cy = y + cardPadTop;
  textBox_(slide, q, cardX + 60, cy, cardW - 120, qH, { size: qs, weight: 800, color: CFG.WHITE, align: 'center', lh: 1.38 });
  cy += qH + 16;
  textBox_(slide, L_('comment'), cardX + 60, cy, cardW - 120, 42, { size: 28, weight: 500, color: CFG.GREY, align: 'center' });
  cy += 42 + 44;
  rect_(slide, W / 2 - btnW / 2, cy, btnW, btnH, CFG.YELLOW, { type: SlidesApp.ShapeType.ROUND_RECTANGLE });
  textBox_(slide, btnText, W / 2 - btnW / 2 - 20, cy, btnW + 40, btnH, { size: 38, weight: 800, color: CFG.BLACK, align: 'center' });
  cy += btnH + 28;
  textBox_(slide, '@' + CFG.HANDLE, cardX + 60, cy, cardW - 120, 50, { font: CFG.LATIN_FONT, size: 36, weight: 800, color: CFG.WHITE, align: 'center' });
  cy += 50 + 8;
  textBox_(slide, L_('tagline'), cardX + 60, cy, cardW - 120, 36, { size: 24, weight: 500, color: CFG.GREY, align: 'center' });
  footStrip_(slide);
}

// ---------- build, export, check ----------

const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

function isFourByFive_(pres) {
  return Math.abs(pres.getPageWidth() - CFG.W * PX) <= 2 && Math.abs(pres.getPageHeight() - CFG.H * PX) <= 2;
}

/**
 * Google Slides cannot create a 4:5 deck through its API (it always makes 16:9). So, once, a fresh deck is
 * exported as PPTX, its page size is changed inside the file, and it is imported back into Google Slides.
 * Every post is then a copy of that template. Its id is kept in the script property SLIDES_TEMPLATE_ID
 * (a 4:5 deck made by hand, File → Page setup → Custom 1080 x 1350 pixels, also works).
 */
function slidesTemplateId_() {
  const saved = prop_('SLIDES_TEMPLATE_ID', '');
  if (saved) {
    try {
      if (isFourByFive_(SlidesApp.openById(saved))) return saved;
    } catch (e) {
      console.warn('Saved slide template not usable, making a new one.');
    }
  }
  const tmp = SlidesApp.create('lumen-template-temp');
  const tmpId = tmp.getId();
  tmp.saveAndClose();
  const res = UrlFetchApp.fetch(`https://docs.google.com/presentation/d/${tmpId}/export/pptx`, {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true,
  });
  DriveApp.getFileById(tmpId).setTrashed(true);
  if (res.getResponseCode() !== 200) throw new Error('Could not export the starter deck as PPTX: HTTP ' + res.getResponseCode());

  const emuW = Math.round(CFG.W * PX * 12700);
  const emuH = Math.round(CFG.H * PX * 12700);
  let changed = false;
  const parts = Utilities.unzip(res.getBlob().setContentType('application/zip')).map(b => {
    if (b.getName() !== 'ppt/presentation.xml') return b;
    const xml = b.getDataAsString('UTF-8').replace(/<p:sldSz\b[^>]*\/>/, () => {
      changed = true;
      return `<p:sldSz cx="${emuW}" cy="${emuH}"/>`;
    });
    return Utilities.newBlob(xml, 'application/xml', b.getName());
  });
  if (!changed) throw new Error('Could not find the page size inside the exported PPTX.');
  const pptx = Utilities.zip(parts, 'lumen-template.pptx').setContentType(PPTX_MIME);
  const file = Drive.Files.create({
    name: 'The Lumen Hindi - slide template (4:5)',
    mimeType: 'application/vnd.google-apps.presentation',
    parents: [rootFolder_().getId()],
  }, pptx);
  const pres = SlidesApp.openById(file.id);
  if (!isFourByFive_(pres)) {
    throw new Error(`The imported template is ${pres.getPageWidth()} x ${pres.getPageHeight()} pt, not 4:5. Make a Google Slides file by hand ` +
      '(File → Page setup → Custom → 1080 x 1350 pixels) and put its id in the script property SLIDES_TEMPLATE_ID.');
  }
  props_().setProperty('SLIDES_TEMPLATE_ID', file.id);
  console.log('Made the 4:5 slide template: ' + file.id);
  return file.id;
}

/** The emptiest layout of the deck (named "Blank" when there is one). */
function blankLayout_(pres) {
  const layouts = pres.getLayouts();
  const named = layouts.find(l => /blank/i.test(l.getLayoutName()));
  if (named) return named;
  return layouts.slice().sort((a, b) => a.getPageElements().length - b.getPageElements().length)[0];
}

/** The post's photos as [{meta, blob}] (older posts have only `photo`, the cover photo). */
function postPhotos_(post) {
  const list = post.photos && post.photos.length ? post.photos : post.photo ? [post.photo] : [];
  return list.filter(p => p && p.fileId && p.w && p.h)
    .map(p => ({ meta: p, blob: DriveApp.getFileById(p.fileId).getBlob() }));
}

/**
 * Which slides a post gets. User (12 Dec 2026): political / big news "maximum 2-3 images"; tech "1 se 5 tak jitne
 * me ban jaye". Every slide but the follow slide shows a photo, one different photo per slide where there are enough,
 * so the number of photos found decides how many slides there are (the caption still carries the context):
 *   big news (kind "news"): 3+ photos → cover, पूरा मामला, ताज़ा ख़बर; fewer → cover, ताज़ा ख़बर
 *   tech: 4+ photos → all 5 (cover, पूरा मामला, चौंकाने वाली बात, ताज़ा ख़बर, follow); 3 → without चौंकाने वाली बात;
 *         2 → cover, ताज़ा ख़बर, follow; 0-1 → cover, ताज़ा ख़बर
 */
function slidePlan_(kind, photoCount) {
  const n = photoCount || 0;
  if (kind === 'news') return n >= 3 ? ['cover', 'background', 'news'] : ['cover', 'news'];
  if (n >= 4) return ['cover', 'background', 'shock', 'news', 'follow'];
  if (n === 3) return ['cover', 'background', 'news', 'follow'];
  if (n === 2) return ['cover', 'news', 'follow'];
  return ['cover', 'news'];
}

/** "news" for big non-tech news, "tech" otherwise (posts saved before 12 Dec 2026 have no kind: all tech). */
function postKind_(post) {
  return (post.pick && post.pick.kind) || (post.story && post.story.kind) || 'tech';
}

/** The news cards of a reel, 3 a slide: 1-3 cards → one slide, 4-6 → two (split evenly). */
function newsChunks_(s) {
  const news = s.news || [];
  if (!news.length) return [];
  if (news.length <= 3) return [news];
  const first = Math.ceil(news.length / 2);
  return [news.slice(0, first), news.slice(first, 6)];
}

/**
 * Reel slides for a story: the title card, a background slide when there are background cards, one or two news
 * slides (newsChunks_), the follow card. A short story is the title card and one slide (or only the title card).
 */
function reelPlan_(s) {
  const plan = ['cover'];
  if ((s.background || []).length) plan.push('background');
  newsChunks_(s).forEach((c, i) => plan.push('news' + (i + 1)));
  plan.push('follow');
  return plan;
}

function renderPost_(post, folder, scales) {
  scales = scales || [1, 1, 1, 1, 1];
  const s = post.story;
  RENDER_LANG_ = langOf_(s); // fonts and labels of the post's language (NewsLang.js)
  // Each slide but the follow slide gets the next photo; with fewer photos than slides they are reused in turn.
  const photos = postPhotos_(post);
  const ph = i => (photos.length ? photos[i % photos.length] : null);
  // News posts: a reel of the title card, as many detail slides as the story needs and the follow card (reelPlan_),
  // or one image (the cover).
  const plan = post.format === 'single' ? (CFG.HOURLY_AS_REEL ? newsPlan_(post) : ['cover'])
    : slidePlan_(postKind_(post), photos.length);
  const id = DriveApp.getFileById(slidesTemplateId_())
    .makeCopy(`${post.date || nowIst_('yyyy-MM-dd')} ${s.slug}`, folder).getId();
  const pres = SlidesApp.openById(id);
  if (!isFourByFive_(pres)) {
    throw new Error(`The slide template is not 4:5 (${pres.getPageWidth()} x ${pres.getPageHeight()} pt).`);
  }
  const starter = pres.getSlides();
  const layout = blankLayout_(pres);
  const add = () => {
    const sl = pres.appendSlide(layout);
    sl.getPageElements().forEach(e => e.remove());
    return sl;
  };
  let next = 0;
  plan.forEach((k, i) => {
    const sl = add();
    if (k === 'cover') coverSlide_(sl, s, ph(next++), scales[i]);
    else if (k === 'photo') photoSlide_(sl, s, ph(next++), scales[i], plan.length > 1);
    else if (k === 'breaking') breakingSlide_(sl, s, scales[i]);
    else if (k === 'quote') quoteSlide_(sl, s, ph(next++), scales[i]);
    else if (k === 'background') cardsSlide_(sl, L_('full'), s.background_title, s.background, scales[i], ph(next++));
    else if (k === 'shock') shockSlide_(sl, s, scales[i], ph(next++));
    else if (k === 'news') cardsSlide_(sl, L_('latest'), s.news_title, s.news, scales[i], ph(next++));
    else if (/^news\d$/.test(k)) {
      const chunks = newsChunks_(s);
      const n = Number(k.slice(4)) - 1;
      const first = chunks.slice(0, n).reduce((a, c) => a + c.length, 0);
      cardsSlide_(sl, L_('latest'), s.news_title, chunks[n], scales[i], ph(next++), first);
    }
    else followSlide_(sl, s, scales[i]);
  });
  starter.forEach(sl => sl.remove());
  pres.saveAndClose();
  return { presId: id, images: exportSlides_(id) };
}

/** PNG of every slide: LARGE (1600 px wide) to post, MEDIUM (800 px) for the image check (fewer AI tokens). */
function exportSlides_(presId, size) {
  const pres = Slides.Presentations.get(presId, { fields: 'slides(objectId)' });
  return pres.slides.map((sl, i) => {
    const th = Slides.Presentations.Pages.getThumbnail(presId, sl.objectId, {
      'thumbnailProperties.thumbnailSize': size || 'LARGE',
      'thumbnailProperties.mimeType': 'PNG',
    });
    // Google sometimes answers 429 (too many requests, 18 Dec 2026 2:36): wait and ask again, up to 3 times.
    let res = null;
    for (let k = 0; k < 4; k++) {
      if (k) Utilities.sleep(5000 * k);
      res = UrlFetchApp.fetch(th.contentUrl, { muteHttpExceptions: true });
      if (res.getResponseCode() !== 429) break;
    }
    if (res.getResponseCode() !== 200) throw new Error(`Slide image ${i + 1}: HTTP ${res.getResponseCode()}`);
    return res.getBlob().setName(`slide-${i + 1}.png`).setContentType('image/png');
  });
}

/** Checks the finished slides for text that overflows, overlaps or is cut off (in batches of 2 for vision API limits). */
function qaSlides_(images) {
  const schema = {
    type: 'OBJECT',
    properties: {
      slides: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: { slide: { type: 'INTEGER' }, ok: { type: 'BOOLEAN' }, problem: { type: 'STRING' } },
          required: ['slide', 'ok', 'problem'],
        },
      },
    },
    required: ['slides'],
  };
  const bad = [];
  for (let start = 0; start < images.length; start += 2) {
    const batch = images.slice(start, start + 2);
    const nums = batch.map((_, i) => start + i + 1).join(', ');
    const prompt = `These ${batch.length} images are slides ${nums} (in order) of an Instagram carousel.
Check each slide's technical layout ONLY, not wording or aesthetic spacing. A slide has a problem ONLY if: text runs outside its box, card, or the slide edge; text overlaps other text, the photo, or a shape; text is clipped/cut off; a card's text overflows its card; or Hindi letters look broken (dotted circles, detached matras).
Slides normally show a news photo in a full-width band (on slide 1 below the headline, on the other slides below the top brand bar); that is intended. Generous margins or minimalist centered layouts (especially on a "most shocking detail" slide or a last CTA/follow slide) are intentional design choices, NOT layout problems. For every slide give its slide number (${nums}), ok (true/false) and a short problem description (empty when ok).`;
    try {
      const res = askJson_(prompt, schema, 'image-check', batch);
      (res.slides || [])
        .filter(x => x && (x.ok === false || String(x.ok).toLowerCase() === 'false'))
        .map(x => ({ index: Number(x.slide) - 1, problem: String(x.problem || '') }))
        .filter(x => x.index >= start && x.index < start + batch.length)
        .forEach(x => bad.push(x));
    } catch (e) {
      console.warn(`Image check skipped (slides ${nums}): ${e.message}`);
    }
  }
  return bad;
}

/** Draw, check, and redraw the slides that had problems with slightly smaller text (once). */
function renderAndCheck_(post, folder) {
  const scales = [1, 1, 1, 1, 1];
  let out = renderPost_(post, folder, scales);
  if (post.format === 'single' && !CFG.NEWS_IMAGE_CHECK) {
    out.problems = [];
    return out;
  }
  let bad = qaSlides_(exportSlides_(out.presId, 'MEDIUM'));
  if (bad.length) {
    console.log('Image check: ' + bad.map(b => `slide ${b.index + 1}: ${b.problem}`).join('; '));
    bad.forEach(b => { scales[b.index] = 0.88; });
    DriveApp.getFileById(out.presId).setTrashed(true);
    out = renderPost_(post, folder, scales);
    bad = qaSlides_(exportSlides_(out.presId, 'MEDIUM'));
  }
  out.problems = bad;
  return out;
}
