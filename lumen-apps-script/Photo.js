/**
 * Photos for the post (cover + slides 2-4), from the source articles: first each article's main photo
 * (og:image), then the photos inside the articles. If that is not enough, Wikimedia Commons is searched
 * (those photos are credited in the caption). Never a photo-agency picture: pages that credit
 * Getty, AFP, Reuters, AP, PTI and similar are skipped, and the AI looks at every photo for watermarks,
 * other outlets' logos, text banners and whether it shows the story's subject before it is used.
 */
const AGENCY_IN_URL = /getty|shutterstock|alamy|istock|apimages|reuters|[\/._-]afp[\/._-]/i;
const AGENCY_CREDIT = /\b(Getty Images|Getty|AFP|Shutterstock|Alamy|iStock|AP Photo|EPA-EFE|PTI Photo|ANI Photo)\b|REUTERS\/|Photo:\s*Reuters|\(Reuters\)/;
// News posts need a real photograph (user, 20 Dec 2026: no photo, no post): these Commons files are something else.
const NOT_A_PHOTO = /signature|autograph|logo|wordmark|drawing|sketch|painting|illustration|caricature|cartoon|emblem|coat[ _]of[ _]arms|\bseal\b|flag[ _]of|\bmap\b|\.svg|icon|diagram|graffiti|mural|stamp|poster|screenshot/i;
const SKIP_HOSTS = /perplexity\.ai|google\.|youtube\.|youtu\.be|(^|\.)x\.com|twitter\.com|facebook\.|instagram\.|wikipedia\.|linkedin\.|reddit\./;

function photoArticles_(research, pick) {
  const seen = {};
  const out = [];
  const add = (url, outlet) => {
    if (!/^https?:\/\//i.test(url || '')) return;
    if (SKIP_HOSTS.test(hostOf_(url))) return;
    const key = url.replace(/[?#].*$/, '');
    if (seen[key]) return;
    seen[key] = true;
    out.push({ url: url, outlet: outlet || hostOf_(url) });
  };
  research.articles.forEach(a => add(a.url, a.outlet));
  (pick.news || []).forEach(n => add(n.url, n.source));
  if (out.length < 4) research.chunks.slice(0, 6).forEach(c => add(resolveUrl_(c.uri), c.title));
  return out.slice(0, 8);
}

/**
 * Up to `want` different photos that show the story's subject, best first (the first one is the cover).
 * Each is {blob, w, h, url, article, outlet, posX, posY, fit, credit}. `credit` is set only for Commons photos.
 * `skipUrls`: photos the post already has. `maxChecks`: photos shown to the AI at most (0: CFG.MAX_PHOTO_CHECKS). The articles get about 2/3 of the time, so Commons always gets a turn.
 */
function findPhotos_(articles, story, research, deadline, want, skipUrls, maxChecks) {
  want = want || CFG.PHOTOS_WANTED;
  maxChecks = maxChecks || CFG.MAX_PHOTO_CHECKS;
  const found = [];
  const seen = {};
  (skipUrls || []).forEach(u => { seen[imageKey_(u)] = true; });
  const articleDeadline = Date.now() + Math.max(0, deadline - Date.now()) * 0.65;
  let checks = 0;
  const tryImage = (imgUrl, meta, minW, until) => {
    if (found.length >= want || Date.now() > (until || deadline) || checks >= maxChecks) return;
    const key = imageKey_(imgUrl);
    if (!key || seen[key]) return;
    seen[key] = true;
    const ph = downloadPhoto_(imgUrl, minW);
    if (!ph) return;
    const digest = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, ph.blob.getBytes()));
    if (seen[digest]) return;
    seen[digest] = true;
    checks++;
    const v = checkPhoto_(ph.blob, story, research);
    if (!v.ok) {
      console.log(`Photo rejected (${meta.article || imgUrl}): ${v.note}`);
      return;
    }
    if (v.logo && found.some(p => p.fit === 'contain')) {
      console.log('Photo skipped (the post already has a logo): ' + imgUrl);
      return;
    }
    found.push(Object.assign(ph, meta, { posX: v.x, posY: v.y, fit: v.logo ? 'contain' : 'cover' }));
  };

  // Pass 1: the main photo of each article (different articles give different photos).
  const pages = [];
  for (const a of articles) {
    if (found.length >= want || Date.now() > articleDeadline) break;
    try {
      const page = fetchPage_(a.url);
      if (!page) continue;
      if (AGENCY_CREDIT.test(visibleText_(page))) {
        console.log('Photo: agency credit on ' + a.url);
        continue;
      }
      pages.push({ a: a, page: page });
      for (const u of pageImages_(page, a.url).slice(0, 2)) {
        const before = found.length;
        tryImage(u, { article: a.url, outlet: a.outlet }, 900, articleDeadline);
        if (found.length > before) break;
      }
    } catch (e) {
      console.warn(`Photo from ${a.url} failed: ${e.message}`);
    }
  }
  // Pass 2: photos inside the article text (product shots, screens of the new feature, people).
  for (const p of pages) {
    if (found.length >= want || Date.now() > articleDeadline) break;
    try {
      inlineImages_(p.page, p.a.url).slice(0, 4)
        .forEach(u => tryImage(u, { article: p.a.url, outlet: p.a.outlet }, 800, articleDeadline));
    } catch (e) {
      console.warn(`Photos inside ${p.a.url} failed: ${e.message}`);
    }
  }
  // Pass 3: Wikimedia Commons (free licences, credited in the caption).
  if (found.length < want && Date.now() < deadline) {
    try {
      commonsImages_(photoQueries_(story, research), deadline)
        .filter(c => story.kind !== 'news' || !NOT_A_PHOTO.test(decodeURIComponent(String(c.page)).replace(/_/g, ' ')))
        .forEach(c =>
        tryImage(c.url, { article: c.page, outlet: 'Wikimedia Commons', credit: c.credit }, 800));
    } catch (e) {
      console.warn('Commons photo search failed: ' + e.message);
    }
  }
  console.log(`Photos: ${found.length} found after ${checks} checks`);
  // Real photos first (the first one is the cover); logos last.
  return found.sort((a, b) => (a.fit === 'contain') - (b.fit === 'contain'));
}

/**
 * Photos inside the article body (<img>), without logos, icons and avatars. From a srcset the smallest size
 * of at least 1200 px is taken (enough for a slide, and a smaller file for the AI to look at).
 */
function inlineImages_(html, base) {
  const body = (html.match(/<article\b[\s\S]*?<\/article>/i) || [html])[0];
  const out = [];
  (body.match(/<img\b[^>]*>/gi) || []).forEach(tag => {
    const attr = n => {
      const m = tag.match(new RegExp('\\s' + n + '\\s*=\\s*["\']([^"\']+)["\']', 'i'));
      return m ? decodeEntities_(m[1]).trim() : '';
    };
    let src = attr('data-src') || attr('data-lazy-src') || attr('data-original') || attr('src');
    let best = 0;
    const srcset = attr('data-srcset') || attr('srcset');
    const re = /(\S+)\s+(\d+)w/g;
    let m;
    while ((m = re.exec(srcset))) {
      const cw = Number(m[2]);
      const better = best < 1200 ? cw > best : cw >= 1200 && cw < best;
      if (better) {
        best = cw;
        src = m[1].replace(/^,/, '');
      }
    }
    if (!src || /^data:/i.test(src)) return;
    const w = Number(attr('width')) || 0;
    if (w && w < 500 && best < 800) return;
    const u = absUrl_(src, base);
    // Judged on the path only: a site name like "androidauthority" must not count as "author".
    const urlPath = u.replace(/^https?:\/\/[^\/]+/i, '');
    if (/logo|icon|avatar|sprite|badge|author|gravatar|emoji|pixel|tracking|placeholder|spacer|[\/._-]ads?[\/._-]|\.svg|\.gif/i.test(urlPath)) return;
    if (u && out.indexOf(u) < 0) out.push(u);
  });
  return out;
}

/** Same picture at another size gets the same key (query string and "-1200x675", "-1280w-720h", "-scaled" dropped). */
function imageKey_(url) {
  return String(url || '').toLowerCase().replace(/[?#].*$/, '')
    .replace(/[-_](\d{2,4}x\d{2,4}|\d{2,4}w-\d{2,4}h|scaled)(?=\.\w+$)/, '');
}

/** 2-3 short English searches for photos (and, last, the logo) of the story's subject. */
function photoQueries_(story, research) {
  try {
    const res = askJson_(`Give 2 or 3 short English search queries (2-4 words each) to find images of the main
subject of this news story on Wikimedia Commons: first real photos of the product, device, company building,
person or place involved${story.kind === 'news' ? ' (no logos, signatures, drawings or maps)'
    : `, and as the last query the official logo of the main product or company
(e.g. "Google Gemini logo")`}. Most specific first. No dates, no abstract words.
Headline: ${story.head}
Story: ${research.summary || ''}`, {
      type: 'OBJECT',
      properties: { queries: { type: 'ARRAY', items: { type: 'STRING' } } },
      required: ['queries'],
    }, 'photo-queries');
    const q = (res.queries || []).map(x => String(x).trim()).filter(Boolean).slice(0, 3);
    if (q.length) return q;
  } catch (e) {
    console.warn('Photo queries failed: ' + e.message);
  }
  return [String(story.slug || '').split('-').slice(0, 3).join(' ')].filter(Boolean);
}

/** Photos and logos on Wikimedia Commons for these searches (SVG logos come as PNG renders): [{url, page, credit}]. */
function commonsImages_(queries, deadline) {
  const out = [];
  queries.forEach(q => {
    if (Date.now() > deadline) return;
    // Every word must be in the file name: a plain search also matches descriptions and returns unrelated files.
    const words = String(q).replace(/["'()]/g, ' ').split(/\s+/).filter(w => w.length > 1);
    if (!words.length) return;
    const params = {
      action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '6',
      gsrsearch: words.map(w => 'intitle:' + w).join(' '), prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata',
      iiurlwidth: '1600', iiextmetadatafilter: 'LicenseShortName|Artist',
    };
    const url = 'https://commons.wikimedia.org/w/api.php?' +
      Object.keys(params).map(k => k + '=' + encodeURIComponent(params[k])).join('&');
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'Api-User-Agent': 'TheLumenHindiBot/1.0' } });
    if (res.getResponseCode() !== 200) return;
    const pages = ((JSON.parse(res.getContentText()).query || {}).pages) || {};
    Object.keys(pages).map(k => pages[k]).sort((a, b) => (a.index || 0) - (b.index || 0)).forEach(p => {
      const ii = (p.imageinfo || [])[0];
      if (!ii || !/image\/(jpeg|png|svg)/.test(ii.mime || '') || (ii.thumbwidth || ii.width || 0) < 800) return;
      if (/svg/.test(ii.mime) && !ii.thumburl) return;
      const meta = ii.extmetadata || {};
      const artist = visibleText_(String((meta.Artist || {}).value || '')).trim().slice(0, 60);
      const licence = String((meta.LicenseShortName || {}).value || '').trim();
      out.push({
        url: ii.thumburl || ii.url,
        page: ii.descriptionurl || '',
        credit: [artist, 'Wikimedia Commons', licence].filter(Boolean).join(' / '),
      });
    });
  });
  return out;
}

function fetchPage_(url) {
  const res = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true,
    headers: { Accept: 'text/html,application/xhtml+xml' },
  });
  if (res.getResponseCode() !== 200) return null;
  if (!/html/i.test(header_(res, 'Content-Type'))) return null;
  const html = res.getContentText();
  // Bot-check pages are skipped, never worked around.
  if (/Just a moment\.\.\.|cf-chl|captcha/i.test(html.slice(0, 6000))) return null;
  return html;
}

function visibleText_(html) {
  return decodeEntities_(html
    .replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' '));
}

function decodeEntities_(s) {
  return String(s)
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (m, d) => String.fromCharCode(Number(d)));
}

function pageImages_(html, base) {
  const out = [];
  (html.match(/<meta[^>]+>/gi) || []).forEach(tag => {
    if (!/(property|name)\s*=\s*["'](og:image|og:image:url|og:image:secure_url|twitter:image|twitter:image:src)["']/i.test(tag)) return;
    const m = tag.match(/content\s*=\s*["']([^"']+)["']/i);
    if (!m) return;
    const u = absUrl_(decodeEntities_(m[1]).trim(), base);
    if (u && out.indexOf(u) < 0) out.push(u);
  });
  return out;
}

function absUrl_(u, base) {
  if (/^https?:\/\//i.test(u)) return u;
  if (/^\/\//.test(u)) return 'https:' + u;
  const origin = (String(base).match(/^https?:\/\/[^\/?#]+/i) || [''])[0];
  if (!origin) return '';
  return u.charAt(0) === '/' ? origin + u : origin + '/' + u;
}

function downloadPhoto_(url, minW) {
  if (AGENCY_IN_URL.test(url)) return null;
  const res = UrlFetchApp.fetch(url, {
    muteHttpExceptions: true,
    followRedirects: true,
    headers: { Accept: 'image/jpeg,image/png;q=0.9,image/*;q=0.5' },
  });
  if (res.getResponseCode() !== 200) return null;
  const bytes = res.getContent();
  const info = imageInfo_(bytes);
  // Slides can only place JPEG/PNG; WebP/AVIF photos are skipped.
  if (!info) return null;
  if (info.w < (minW || 900) || info.w * info.h > 25e6 || bytes.length > 15e6 || info.w / info.h < 0.75) return null;
  return { blob: Utilities.newBlob(bytes, info.mime, 'photo.' + info.ext), w: info.w, h: info.h, url: url };
}

/** Width/height of a JPEG or PNG from its header bytes (Apps Script bytes are signed). */
function imageInfo_(bytes) {
  const b = i => bytes[i] & 0xff;
  if (bytes.length > 24 && b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) {
    return {
      mime: 'image/png', ext: 'png',
      w: ((b(16) << 24) | (b(17) << 16) | (b(18) << 8) | b(19)) >>> 0,
      h: ((b(20) << 24) | (b(21) << 16) | (b(22) << 8) | b(23)) >>> 0,
    };
  }
  if (bytes.length > 4 && b(0) === 0xff && b(1) === 0xd8) {
    const sof = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf];
    let i = 2;
    while (i + 9 < bytes.length) {
      if (b(i) !== 0xff) { i++; continue; }
      const m = b(i + 1);
      if (m === 0xff) { i++; continue; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      if (m === 0xd9 || m === 0xda) break;
      if (sof.indexOf(m) >= 0) {
        return { mime: 'image/jpeg', ext: 'jpg', h: (b(i + 5) << 8) | b(i + 6), w: (b(i + 7) << 8) | b(i + 8) };
      }
      const len = (b(i + 2) << 8) | b(i + 3);
      if (len < 2) break;
      i += 2 + len;
    }
  }
  return null;
}

function checkPhoto_(blob, story, research) {
  const prompt = `This photo may be shown on an Instagram news post about this story.
Headline: ${story.head}
Story: ${research.summary || ''}

Answer about the photo:
- relevant: does it clearly show the subject of this story (the product, company, person, place or thing involved)? An official logo, product graphic or app screen of that product or company counts.
- outlet_branding: does it show a news outlet's or photo agency's logo, watermark, credit line or text banner? (A company's own logo on its product, office, slide or graphic is fine.)
- mostly_text: is it mainly a block of text (an article or document screenshot), a chart, an infographic or meme, a collage, or a generic stock illustration? (A product photo, an official logo or graphic of the product/company, or a phone/car/app screen showing the feature in the story is NOT this.)
- quality_ok: is it sharp and clear (a real photo, or a clean official logo, graphic, product image or screen)?
- is_photo: is it a real photograph taken with a camera? false for a logo, signature, drawing, sketch, painting, graphic, map or screenshot.
- is_logo: is it mainly a logo or wordmark on a plain or transparent background (so it must not be cropped)?
- subject_x, subject_y: where the centre of the main subject is, in percent (0-100) from the left and from the top. When a person is the subject, give the centre of that person's FACE, not the body.
- note: one short sentence.`;
  const schema = {
    type: 'OBJECT',
    properties: {
      relevant: { type: 'BOOLEAN' }, outlet_branding: { type: 'BOOLEAN' }, mostly_text: { type: 'BOOLEAN' },
      quality_ok: { type: 'BOOLEAN' }, is_photo: { type: 'BOOLEAN' }, is_logo: { type: 'BOOLEAN' },
      subject_x: { type: 'INTEGER' }, subject_y: { type: 'INTEGER' }, note: { type: 'STRING' },
    },
    required: ['relevant', 'outlet_branding', 'mostly_text', 'quality_ok', 'is_photo', 'is_logo', 'subject_x', 'subject_y', 'note'],
  };
  const v = askJson_(prompt, schema, 'photo-check', [blob]);
  const clamp = n => Math.max(0, Math.min(100, Number(n) || 50));
  const asBool = x => x === true || String(x).toLowerCase() === 'true';
  return {
    ok: (story.kind !== 'news' || (asBool(v.is_photo) && !asBool(v.is_logo))) &&
      asBool(v.relevant) && !asBool(v.outlet_branding) && !asBool(v.mostly_text) && asBool(v.quality_ok),
    logo: asBool(v.is_logo),
    parts: {
      relevant: asBool(v.relevant), outlet_branding: asBool(v.outlet_branding), mostly_text: asBool(v.mostly_text),
      quality_ok: asBool(v.quality_ok), is_photo: asBool(v.is_photo), is_logo: asBool(v.is_logo),
    },
    x: clamp(v.subject_x),
    y: clamp(v.subject_y),
    note: v.note || '',
  };
}
