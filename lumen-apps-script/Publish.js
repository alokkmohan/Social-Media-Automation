/** Cloudinary (public image links) and Buffer (Instagram carousel, X post). Key values are never logged. */

function uploadImage_(blob) {
  const cloud = mustProp_('CLOUDINARY_CLOUD_NAME');
  const res = UrlFetchApp.fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, {
    method: 'post',
    payload: { file: blob, upload_preset: mustProp_('CLOUDINARY_UPLOAD_PRESET') },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    throw new Error(`Cloudinary upload error ${res.getResponseCode()}: ${res.getContentText().slice(0, 300)}`);
  }
  const png = JSON.parse(res.getContentText()).secure_url;
  // Instagram wants JPEG: Cloudinary serves a 1080 x 1350 JPEG copy of the PNG from a changed link.
  const tries = [png.replace('/upload/', '/upload/w_1080,c_scale,q_92/').replace(/\.png$/i, '.jpg'), png.replace(/\.png$/i, '.jpg')];
  for (const url of tries) {
    const check = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (check.getResponseCode() === 200 && /^image\/jpe?g/i.test(header_(check, 'Content-Type'))) return url;
  }
  throw new Error('Uploaded image is not publicly reachable as JPEG: ' + png);
}

/** Fetch errors where the connection never opened, so nothing reached Buffer (even creating a post may be retried). */
const BUFFER_NOT_SENT = /Address unavailable|DNS error|Unable to resolve|could not resolve|Connection refused/i;

/**
 * One Buffer GraphQL call. With `noRetry` (creating a post) a call is repeated only when it certainly never
 * reached Buffer, so a post is never sent twice; other calls are also repeated after a 5xx answer.
 */
function bufferGql_(query, variables, keyOverride, noRetry) {
  const key = keyOverride || mustProp_('BUFFER_API_KEY_INSTAGRAM');
  const maxAttempts = 4;
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let res = null;
    try {
      res = UrlFetchApp.fetch(CFG.BUFFER_API, {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + key },
        payload: JSON.stringify({ query: query, variables: variables || {} }),
        muteHttpExceptions: true,
      });
    } catch (e) {
      lastErr = e;
      if (noRetry && !BUFFER_NOT_SENT.test(e.message)) throw e;
      console.warn(`Buffer not reachable (try ${attempt} of ${maxAttempts}): ${e.message}`);
      if (attempt < maxAttempts) Utilities.sleep(4000 * attempt);
      continue;
    }
    const code = res.getResponseCode();
    bufferNoteLimit_(res);
    if (code === 200) {
      const data = JSON.parse(res.getContentText());
      if (data.errors) throw new Error('Buffer API error: ' + JSON.stringify(data.errors).slice(0, 500));
      return data.data;
    }
    lastErr = new Error(`Buffer API error ${code}: ${res.getContentText().slice(0, 300)}`);
    if (noRetry || [500, 502, 503, 504].indexOf(code) < 0 || attempt >= 3) throw lastErr;
    Utilities.sleep(2500 * attempt);
  }
  throw lastErr;
}

/** Keeps what Buffer says about its 30-day request limit ("30d"; r=527; t=162107) in BUFFER_LEFT_30D: "left|reset ms". */
function bufferNoteLimit_(res) {
  try {
    const m = header_(res, 'RateLimit').match(/"30d"\s*;\s*r=(\d+)\s*;\s*t=(\d+)/);
    if (m) props_().setProperty('BUFFER_LEFT_30D', m[1] + '|' + (Date.now() + Number(m[2]) * 1000));
  } catch (e) {
    console.warn('Buffer limit header: ' + e.message);
  }
}

/** Buffer requests left in the 30-day period, as last reported (Infinity when not known or already renewed). */
function bufferLeft30d_() {
  const p = prop_('BUFFER_LEFT_30D', '').split('|').map(Number);
  return p.length === 2 && p[1] > Date.now() ? p[0] : Infinity;
}

let BUFFER_SNAPSHOT_ = null;

/** The newest 50 posts of the Instagram channel in one request, by id; their first lines are kept for the repeat check. */
function bufferSnapshot_() {
  const ch = igChannel_();
  const data = bufferGql_(GQL_SNAPSHOT, {
    input: {
      organizationId: ch.orgId,
      filter: { channelIds: [ch.channelId], status: ['sent', 'sending', 'scheduled', 'error'] },
      sort: [{ field: 'dueAt', direction: 'desc' }],
    },
  }, ch.key);
  const byId = {};
  const titles = [];
  data.posts.edges.forEach(e => {
    byId[String(e.node.id)] = e.node;
    const line = (String(e.node.text || '').split('\n').find(l => l.trim()) || '').slice(0, 160);
    if (line && e.node.status !== 'error') titles.push(line);
  });
  CacheService.getScriptCache().put('BUFFER_TITLES', JSON.stringify(titles), 10800);
  return byId;
}

/** Script properties that may hold a Buffer key with the X channel on it, in the order they are searched. */
const X_KEY_PROPS = ['BUFFER_API_KEY_X', 'BUFFER_API_KEY_INSTAGRAM', 'BUFFER_API_KEY_FACEBOOK'];

/** The Buffer key of the account that has the X channel (found by xChannel_), or '' if none was found yet. */
function xBufferKey_() {
  const name = prop_('BUFFER_X_KEY_NAME', '');
  return name ? prop_(name, '') : '';
}

const GQL_ORGS = 'query { account { organizations { id name } } }';
const GQL_CHANNELS = `query GetChannels($orgId: OrganizationId!) {
  channels(input: { organizationId: $orgId }) { id name displayName service isQueuePaused }
}`;
const GQL_CREATE_POST = `mutation CreatePost($input: CreatePostInput!) {
  createPost(input: $input) {
    ... on PostActionSuccess { post { id status dueAt } }
    ... on MutationError { message }
  }
}`;
const GQL_POST = `query GetPost($id: PostId!) {
  post(input: { id: $id }) { id status sentAt externalLink error { message } }
}`;
const GQL_SNAPSHOT = `query Snapshot($input: PostsInput!) {
  posts(first: 50, input: $input) { edges { node { id status sentAt dueAt text externalLink error { message } } } }
}`;
const GQL_RECENT = `query Recent($input: PostsInput!) {
  posts(first: 40, input: $input) { edges { node { id status sentAt dueAt text } } }
}`;

/** Script properties that may hold the Buffer key of the account with the Instagram channel, in search order. */
const IG_KEY_PROPS = ['BUFFER_API_KEY_INSTAGRAM', 'BUFFER_API_KEY_X', 'BUFFER_API_KEY_FACEBOOK'];

/**
 * The Instagram channel @CFG.HANDLE in Buffer: {orgId, channelId, key, keyName, paused}. Every key in
 * IG_KEY_PROPS is searched, so the account may be connected in any of those Buffer accounts.
 * Throws when it is not connected, so nothing is ever posted to another Instagram account.
 */
function igChannel_() {
  const orgId = prop_('BUFFER_IG_ORG_ID', '');
  const channelId = prop_('BUFFER_IG_CHANNEL_ID', '');
  const keyName = prop_('BUFFER_IG_KEY_NAME', '');
  const key = keyName ? prop_(keyName, '') : '';
  if (orgId && channelId && key && prop_('BUFFER_IG_HANDLE', '') === CFG.HANDLE) {
    return { orgId: orgId, channelId: channelId, key: key, keyName: keyName };
  }
  const norm = s => String(s || '').trim().toLowerCase().replace(/^@/, '');
  const found = [];
  const searched = [];
  const seenKeys = {};
  const seenChannels = {};
  IG_KEY_PROPS.forEach(name => {
    const k = prop_(name, '');
    if (!k || seenKeys[k]) return;
    seenKeys[k] = true;
    searched.push(name);
    try {
      bufferGql_(GQL_ORGS, {}, k).account.organizations.forEach(org => {
        bufferGql_(GQL_CHANNELS, { orgId: org.id }, k).channels.forEach(ch => {
          if (ch.service === 'instagram' && !seenChannels[ch.id] && [ch.name, ch.displayName].some(n => norm(n) === CFG.HANDLE)) {
            seenChannels[ch.id] = true;
            found.push({ orgId: org.id, channelId: ch.id, key: k, keyName: name, paused: ch.isQueuePaused });
          }
        });
      });
    } catch (e) {
      console.warn(`Could not list Buffer channels for ${name}: ${e.message}`);
    }
  });
  if (!found.length) {
    throw new Error(`Instagram account @${CFG.HANDLE} is not connected in Buffer (searched ${searched.join(', ') || 'no Buffer key'}). ` +
      'Connect it in Buffer, then run setup.');
  }
  if (found.length > 1) throw new Error(`Instagram channel @${CFG.HANDLE} found ${found.length} times in Buffer, expected 1.`);
  props_().setProperties({
    BUFFER_IG_ORG_ID: found[0].orgId,
    BUFFER_IG_CHANNEL_ID: found[0].channelId,
    BUFFER_IG_KEY_NAME: found[0].keyName,
    BUFFER_IG_HANDLE: CFG.HANDLE,
  });
  return found[0];
}

/**
 * Status of an Instagram post in Buffer, or null. Posts made before the switch to @aalokmohan (2026-12-08)
 * were made with BUFFER_API_KEY_INSTAGRAM, so that key is tried too.
 */
function igPostStatus_(id) {
  const keys = [];
  try {
    keys.push(igChannel_().key);
  } catch (e) {
    console.warn(e.message);
  }
  const old = prop_('BUFFER_API_KEY_INSTAGRAM', '');
  if (old && keys.indexOf(old) < 0) keys.push(old);
  let lastErr = null;
  for (const k of keys) {
    try {
      const p = bufferStatus_(id, k);
      if (p) return p;
    } catch (e) {
      lastErr = e;
    }
  }
  if (lastErr) throw lastErr;
  return null;
}

/**
 * The X (Twitter) channel in Buffer: {channelId, name, keyName, paused}, or null when no Buffer key set here has one.
 * Every key in X_KEY_PROPS is searched, so X may be connected in the Instagram Buffer account or another one.
 */
function xChannel_() {
  const cachedId = prop_('BUFFER_X_CHANNEL_ID', '');
  if (cachedId && xBufferKey_()) {
    return { channelId: cachedId, name: prop_('BUFFER_X_CHANNEL_NAME', 'X'), keyName: prop_('BUFFER_X_KEY_NAME', '') };
  }
  const all = [];
  const seenKeys = {};
  X_KEY_PROPS.forEach(keyName => {
    const key = prop_(keyName, '');
    if (!key || seenKeys[key]) return;
    seenKeys[key] = true;
    try {
      bufferGql_(GQL_ORGS, {}, key).account.organizations.forEach(org => {
        bufferGql_(GQL_CHANNELS, { orgId: org.id }, key).channels.forEach(ch => {
          if (ch.service === 'twitter') {
            all.push({ channelId: ch.id, name: ch.displayName || ch.name || 'X', rawName: ch.name || '', keyName: keyName, paused: ch.isQueuePaused });
          }
        });
      });
    } catch (e) {
      console.warn(`Could not list Buffer channels for ${keyName}: ${e.message}`);
    }
  });
  if (!all.length) return null;
  const wanted = prop_('X_CHANNEL_NAME', '');
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  let picked = null;
  if (wanted) {
    picked = all.find(c => norm(c.name) === norm(wanted) || norm(c.rawName) === norm(wanted));
    if (!picked) throw new Error(`X channel '${wanted}' not found in Buffer (available: ${all.map(c => c.name).join(', ')}).`);
  } else if (all.length === 1) {
    picked = all[0];
  } else {
    picked = all.find(c => norm(c.name) === norm(CFG.HANDLE) || norm(c.rawName) === norm(CFG.HANDLE));
    if (!picked) throw new Error(`Several X channels in Buffer (${all.map(c => c.name).join(', ')}). Set script property X_CHANNEL_NAME.`);
  }
  props_().setProperties({
    BUFFER_X_CHANNEL_ID: picked.channelId,
    BUFFER_X_CHANNEL_NAME: picked.name,
    BUFFER_X_KEY_NAME: picked.keyName,
  });
  return picked;
}

/**
 * The music video for `kind` that is at least `seconds` long (the shortest such one, else the longest), as
 * {id: Cloudinary public id, seconds}. Uploaded once from CFG.REEL_BASES; kept in REEL_BASE_<KIND>_<SECONDS>.
 */
function reelBase_(kind, seconds) {
  if (!CFG.REEL_BASES[kind]) kind = 'tech';
  const set = CFG.REEL_BASES[kind];
  const lens = Object.keys(set).map(Number).sort((a, b) => a - b);
  const len = lens.filter(l => l >= seconds)[0] || lens[lens.length - 1];
  return { id: reelBaseId_(kind, len, set[len]), seconds: len };
}

function reelBaseId_(kind, len, src) {
  const prop = 'REEL_BASE_' + String(kind).toUpperCase() + '_' + len;
  const saved = prop_(prop, '').split('|');
  if (saved.length === 2 && saved[0] === src && saved[1]) return saved[1];
  const cloud = mustProp_('CLOUDINARY_CLOUD_NAME');
  const res = UrlFetchApp.fetch(`https://api.cloudinary.com/v1_1/${cloud}/video/upload`, {
    method: 'post',
    payload: { file: src, upload_preset: mustProp_('CLOUDINARY_UPLOAD_PRESET') },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) {
    throw new Error(`Cloudinary video upload error ${res.getResponseCode()}: ${res.getContentText().slice(0, 300)}`);
  }
  const id = JSON.parse(res.getContentText()).public_id;
  props_().setProperty(prop, src + '|' + id);
  return id;
}

/** A Cloudinary image link (from uploadImage_) → its public id written as an overlay layer (folders with ':'). */
function cloudinaryLayerId_(url) {
  const m = String(url).match(/\/image\/upload\/(?:.*?\/)?v\d+\/(.+)\.[a-z0-9]+$/i);
  if (!m) throw new Error('Not a Cloudinary image link: ' + url);
  return m[1].replace(/\//g, ':');
}

/** Seconds each reel image is shown: title card, detail slides, follow card (CFG.REEL_SECONDS). */
function reelSeconds_(count) {
  const S = CFG.REEL_SECONDS;
  return Array.from({ length: count }, (_, i) =>
    (i === 0 ? S.cover : i === count - 1 && count > 1 ? S.follow : S.details));
}

/**
 * Reel link: the slide images (1080 wide) one after another in the middle of the music video (the first is the title
 * card, the last the follow card), each for reelSeconds_, and "Follow @handle" below them. The music video is the
 * shortest one that fits; spare seconds go to the last slide before the follow card.
 */
function reelUrl_(imageUrls, kind) {
  const cloud = mustProp_('CLOUDINARY_CLOUD_NAME');
  const follow = encodeURIComponent('Follow @' + CFG.HANDLE);
  const list = [].concat(imageUrls).filter(Boolean);
  if (!list.length) throw new Error('No images for the reel');
  const secs = reelSeconds_(list.length);
  const base = reelBase_(kind, secs.reduce((a, b) => a + b, 0));
  const total = secs.reduce((a, b) => a + b, 0);
  if (total < base.seconds) secs[Math.max(0, secs.length - 2)] += base.seconds - total;
  let t = 0;
  const layers = list.map((u, i) => {
    const start = t;
    t = i === list.length - 1 ? base.seconds : Math.min(base.seconds, t + secs[i]);
    return start < t ? `l_${cloudinaryLayerId_(u)},w_1080,c_scale/fl_layer_apply,g_center,so_${start},eo_${t}/` : '';
  }).join('');
  const url = `https://res.cloudinary.com/${cloud}/video/upload/` + layers +
    `l_text:Arial_46_bold:${follow},co_rgb:FFD400/fl_layer_apply,g_south,y_150/` +
    `q_auto/${base.id}.mp4`;
  // Cloudinary makes the video on the first request (423 while it is still working on it).
  for (let i = 0; i < 8; i++) {
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const code = r.getResponseCode();
    if (code === 200 && /^video\//i.test(header_(r, 'Content-Type'))) return url;
    if (code !== 423) throw new Error(`Cloudinary reel error ${code}: ${header_(r, 'X-Cld-Error') || r.getContentText().slice(0, 200)}`);
    Utilities.sleep(10000);
  }
  throw new Error('Cloudinary did not finish the reel in time');
}

/** One Instagram reel through Buffer. Returns the post, or {refused: message} when Buffer turns it down. */
function bufferReel_(videoUrl, caption) {
  if (CFG.POSTING_STOPPED) throw new Error('Posting is stopped (CFG.POSTING_STOPPED in Config.js); nothing was sent to Buffer.');
  caption = cleanCaption_(caption);
  const ch = igChannel_();
  const input = {
    channelId: ch.channelId,
    text: caption,
    assets: [{ video: { url: videoUrl, metadata: { thumbnailOffset: CFG.REEL_COVER_MS } } }],
    schedulingType: 'automatic',
    mode: 'shareNow',
    needsApproval: false,
    metadata: { instagram: { type: 'reel', shouldShareToFeed: true } },
  };
  const r = bufferGql_(GQL_CREATE_POST, { input: input }, ch.key, true).createPost;
  if (r.message) return { refused: r.message };
  return r.post;
}

function buildBufferAssets_(urls, altText) {
  return urls.map((u, i) => (i === 0 ? { image: { url: u, metadata: { altText: altText } } } : { image: { url: u } }));
}

/** Captions written before the switch to @aalokmohan (2026-12-08) still carry the old page tag and handle. */
function cleanCaption_(caption) {
  caption = String(caption).replace(/[ \t]*#TheLumenHindi\b/gi, '').replace(/[ \t]+$/gm, '')
    .replace(/@(thelumenhindi|aalokmohan)\b/gi, '@' + CFG.HANDLE); // old posts made for earlier accounts
  if (caption.length > 2200 || (caption.match(/#/g) || []).length > 30) throw new Error('Caption is over Instagram limits.');
  return caption;
}

function bufferPost_(urls, caption, altText) {
  if (CFG.POSTING_STOPPED) throw new Error('Posting is stopped (CFG.POSTING_STOPPED in Config.js); nothing was sent to Buffer.');
  caption = cleanCaption_(caption);
  const ch = igChannel_();
  const input = {
    channelId: ch.channelId,
    text: caption,
    assets: buildBufferAssets_(urls, altText),
    schedulingType: 'automatic',
    mode: 'shareNow',
    needsApproval: false,
    // type "post" with more than one image becomes an Instagram carousel
    metadata: { instagram: { type: 'post', shouldShareToFeed: true } },
  };
  const r = bufferGql_(GQL_CREATE_POST, { input: input }, ch.key, true).createPost;
  if (r.message) throw new Error('Buffer refused the post: ' + r.message);
  return r.post;
}

/**
 * One X post: the text from xText_ and slides 1-4 as images (X takes at most 4 images; slide 5 is the
 * Instagram follow slide).
 */
function bufferXPost_(channelId, urls, text, altText) {
  const key = xBufferKey_();
  if (!key) throw new Error('No Buffer key with an X channel was found.');
  if (xLength_(text) > CFG.X_MAX_CHARS) throw new Error(`X text is ${xLength_(text)} characters (max ${CFG.X_MAX_CHARS}).`);
  const input = {
    channelId: channelId,
    text: text,
    assets: buildBufferAssets_(urls.slice(0, CFG.X_MAX_IMAGES), altText),
    schedulingType: 'automatic',
    mode: 'shareNow',
    needsApproval: false,
  };
  const r = bufferGql_(GQL_CREATE_POST, { input: input }, key, true).createPost;
  if (r.message) throw new Error('Buffer refused the X post: ' + r.message);
  return r.post;
}

/**
 * Length as X counts it: most scripts (Latin, Devanagari, ...) and common punctuation count 1 per character,
 * everything else (emoji, CJK) counts 2.
 */
function xLength_(text) {
  let s = String(text || '');
  try { s = s.normalize('NFC'); } catch (e) { /* keep as is */ }
  let n = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    const light = c <= 0x10FF || (c >= 0x2000 && c <= 0x200D) || (c >= 0x2010 && c <= 0x201F) || (c >= 0x2032 && c <= 0x2037);
    n += light ? 1 : 2;
  }
  return n;
}

/**
 * The X post text: headline, the gripping detail, photo credits, sources and 2 hashtags, dropping the
 * least important parts until it fits X's limit. Photo credits stay whenever the post has credited photos.
 */
function xText_(s) {
  const max = CFG.X_MAX_CHARS;
  const tags = (s.hashtags || []).slice(0, 2).map(t => '#' + t);
  const credits = (s.photo_credits || []).length ? L_('photo', s.lang || 'hi') + s.photo_credits.join('; ') : '';
  const parts = [
    { key: 'head', text: s.head },
    { key: 'detail', text: s.sub || s.hook },
    { key: 'credits', text: credits },
    { key: 'sources', text: (s.sources || []).length ? L_('sources', s.lang || 'hi') + s.sources.join(', ') : '' },
    { key: 'tags', text: tags.join(' ') },
  ].filter(p => p.text);
  const join = list => list.map(p => p.text).join('\n\n');
  // Dropped first to last: sources, the detail line, the topic tags.
  const dropOrder = [
    list => list.filter(p => p.key !== 'sources'),
    list => list.filter(p => p.key !== 'detail'),
    list => list.filter(p => p.key !== 'tags'),
  ];
  let list = parts;
  for (let i = 0; xLength_(join(list)) > max && i < dropOrder.length; i++) list = dropOrder[i](list);
  let text = join(list);
  if (xLength_(text) > max) {
    // Only possible with very long photo credits: shorten them, keeping the headline whole.
    const head = s.head + '\n\n';
    const room = max - xLength_(head) - 3;
    let c = credits;
    while (c && xLength_(c) > room) c = Array.from(c).slice(0, -1).join('');
    text = head + c.replace(/[;,\s]+$/, '') + '...';
  }
  return text;
}

function bufferStatus_(id, keyOverride) {
  return bufferGql_(GQL_POST, { id: id }, keyOverride).post;
}

/** First lines of posts sent or queued in the last `days` days. */
function bufferRecent_(days) {
  const ch = igChannel_();
  const data = bufferGql_(GQL_RECENT, {
    input: {
      organizationId: ch.orgId,
      filter: { channelIds: [ch.channelId], status: ['sent', 'sending', 'scheduled'] },
      sort: [{ field: 'dueAt', direction: 'desc' }],
    },
  }, ch.key);
  const since = Date.now() - days * 86400000;
  return data.posts.edges
    .map(e => e.node)
    .filter(n => {
      const when = Date.parse(n.sentAt || n.dueAt || '');
      return isNaN(when) || when >= since;
    })
    .map(n => (String(n.text || '').split('\n').find(l => l.trim()) || '').slice(0, 160))
    .filter(Boolean);
}
