/**
 * Fresh story candidates, in the page owner's order:
 *   1. Perplexity Discover (tech), read through Google Search, since perplexity.ai blocks automated readers
 *   2. Google Trends India (all topics)
 *   3. Google News top stories, India (English and Hindi): the day's big news of any kind, politics included
 *      (user, 2026-12-12: "koi badi news hogi wo bhi dalni hai ek news ki tarah, chahe wo political hi kyo na ho")
 *   4. Google News, Technology section, India (English and Hindi)
 * The editor step (chooseStories_) takes a really big news story first, otherwise tech.
 */
function gatherCandidates_() {
  const out = [];
  const pref = aiPref_();
  const useGrounding = Boolean(prop_('GEMINI_API_KEY', '')) && (pref === 'auto' || pref === 'gemini');
  const sources = [
    ['Perplexity', perplexityCandidates_],
    ['Google Trends', trendsCandidates_],
    ['Top News', topNewsCandidates_],
    ['Tech Feeds', () => balancedTechCandidates_(3).map(it => Object.assign({ tier: 'news' }, it))],
  ];
  if (useGrounding) sources.push(['Google News', googleNewsCandidates_]);
  sources.forEach(([name, fn]) => {
    try {
      fn().forEach(c => out.push(c));
    } catch (e) {
      console.warn(`${name} failed: ${e.message}`);
    }
  });
  if (!useGrounding && out.filter(c => c.tier === 'news').length < 20) {
    try {
      googleNewsCandidates_().forEach(c => out.push(c));
    } catch (e) {
      console.warn(`Google News failed: ${e.message}`);
    }
  }
  return out.map((c, i) => Object.assign({ id: i + 1 }, c));
}

function perplexityCandidates_() {
  const pref = prop_('AI_PROVIDER', 'auto').toLowerCase();
  if (!prop_('GEMINI_API_KEY', '') || (pref !== 'auto' && pref !== 'gemini')) return [];
  const prompt = [
    `Today is ${nowIst_('d MMMM yyyy')} (India time).`,
    'Use Google Search to find the technology news stories that Perplexity has published on its Discover pages',
    '(perplexity.ai/discover/tech and story pages under perplexity.ai/page/) in the last 36 hours.',
    'Search for example: site:perplexity.ai/page AI, site:perplexity.ai/page smartphone, site:perplexity.ai/page chip,',
    'site:perplexity.ai/page OpenAI, site:perplexity.ai/page Google, site:perplexity.ai/page India tech.',
    'List only stories you actually found on perplexity.ai pages, newest first, at most 8.',
    'Answer with JSON only, in a ```json block: [{"title": "...", "summary": "one sentence", "date": "YYYY-MM-DD"}].',
    'If you found none, answer [].',
  ].join('\n');
  const r = askGrounded_(prompt, 'perplexity');
  if (!r.chunks.some(c => /perplexity\.ai/.test(c.title))) return [];
  const list = parseJsonLoose_(r.text, 'perplexity');
  return (Array.isArray(list) ? list : [])
    .filter(x => x && x.title)
    .slice(0, 8)
    .map(x => ({ tier: 'perplexity', title: String(x.title), summary: String(x.summary || ''), date: String(x.date || '') }));
}

/**
 * The stories of the Google News pages in CFG.MAIN_NEWS_FEEDS listed in the last CFG.MAIN_NEWS_FRESH_HOURS hours, each
 * page in Google's order (biggest first), taken in turn: page 1 #1, page 2 #1, page 1 #2, ... A page that can't be read
 * is left out (logged).
 */
function mainNewsCandidates_() {
  const since = Date.now() - CFG.MAIN_NEWS_FRESH_HOURS * 3600000;
  const lists = mainNewsFeeds_().map(feed => {
    const urls = [feed.url, feed.url].concat(feed.backup ? [feed.backup] : []);
    let res = null;
    for (let i = 0; i < urls.length; i++) {
      if (i) Utilities.sleep(3000);
      res = UrlFetchApp.fetch(urls[i], { muteHttpExceptions: true });
      if (res.getResponseCode() === 200) break;
      console.warn(`Google News ${feed.name}${i === 2 ? ' (backup)' : ''}: HTTP ${res.getResponseCode()}`);
    }
    if (res.getResponseCode() !== 200) return [];
    const items = XmlService.parse(res.getContentText()).getRootElement().getChild('channel').getChildren('item');
    return items.map((it, i) => ({
      tier: 'top',
      main: true,
      title: it.getChildText('title') || '',
      date: it.getChildText('pubDate') || '',
      source: it.getChildText('source') || '',
      summary: `Google News ${feed.name} #${i + 1}`,
      news: relatedCoverage_(it.getChildText('description') || ''),
    })).filter(c => {
      const t = new Date(c.date).getTime();
      return c.title && !isNaN(t) && t >= since;
    });
  });
  const out = [];
  const longest = Math.max.apply(null, lists.map(l => l.length).concat([0]));
  for (let i = 0; i < longest; i++) lists.forEach(l => { if (l[i]) out.push(l[i]); });
  return out.map((c, i) => Object.assign({ id: i + 1 }, c));
}

/**
 * The other outlets' headlines on the same story, from a Google News item's description
 * (<li><a href=...>headline</a>&nbsp;&nbsp;<font ...>Outlet</font></li>). Their links are Google News links, which
 * can't be read, so only the headline and outlet are kept: they give the writer more details than one headline.
 */
function relatedCoverage_(html) {
  const out = [];
  const re = /<a [^>]*>([^<]+)<\/a>(?:&nbsp;|\s)*<font[^>]*>([^<]+)<\/font>/g;
  let m;
  while ((m = re.exec(String(html))) && out.length < 6) {
    out.push({ title: decodeEntities_(m[1]).trim(), source: decodeEntities_(m[2]).trim(), url: '' });
  }
  return out;
}

/**
 * The next stories to post from the chosen Google News pages (CFG.MAIN_NEWS_FEEDS), in order, without horoscopes.
 * `cands` are already free of recently posted topics.
 */
function mainNewsPicks_(cands, n) {
  // Left out: horoscopes and "all of today's news" round-ups.
  return cands.filter(c => c.main && c.tier === 'top' &&
    !/राशिफल|horoscope|rashifal|एक क्लिक में|की (अहम|बड़ी|बडी) ख़?बरें|news (wrap|highlights|headlines|bulletin)|top (news|headlines|stories)|morning (news|brief)|evening (news|brief)|news today|live (cricket )?scores?|scorecard|live updates|live blog|schedule, results/i.test(c.title))
    .slice(0, n || 3)
    .map(c => Object.assign({}, c, { kind: 'news', query: c.title.replace(/\s+-\s+[^-]+$/, ''), why: 'on ' + c.summary }));
}

function trendsCandidates_() {
  const res = UrlFetchApp.fetch('https://trends.google.com/trending/rss?geo=IN', { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('HTTP ' + res.getResponseCode());
  const root = XmlService.parse(res.getContentText()).getRootElement();
  const ht = root.getNamespace('ht') || XmlService.getNamespace('ht', 'https://trends.google.com/trending/rss');
  return root.getChild('channel').getChildren('item').slice(0, 25).map(it => ({
    tier: 'trends',
    title: it.getChildText('title') || '',
    traffic: it.getChildText('approx_traffic', ht) || '',
    date: it.getChildText('pubDate') || '',
    news: it.getChildren('news_item', ht).slice(0, 3).map(n => ({
      title: n.getChildText('news_item_title', ht) || '',
      url: n.getChildText('news_item_url', ht) || '',
      source: n.getChildText('news_item_source', ht) || '',
    })),
  })).filter(c => c.title);
}

/**
 * Google News top stories for India, in Google's order (biggest first): the Hindi "मुख्य समाचार" page the user chose
 * (first of CFG.MAIN_NEWS_FEEDS, marked main: true) and the English top stories.
 */
function topNewsCandidates_() {
  const feeds = [
    [CFG.MAIN_NEWS_FEEDS[0].url, 12, 'Google News मुख्य समाचार #', true],
    ['https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en', 10, 'Google News top story #', false],
  ];
  const out = [];
  feeds.forEach(([url, n, label, main]) => {
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return;
    const items = XmlService.parse(res.getContentText()).getRootElement().getChild('channel').getChildren('item');
    items.slice(0, n).forEach((it, i) => out.push({
      tier: 'top',
      title: it.getChildText('title') || '',
      date: it.getChildText('pubDate') || '',
      source: it.getChildText('source') || '',
      summary: label + (i + 1),
      main: main,
    }));
  });
  return out.filter(c => c.title);
}

function googleNewsCandidates_() {
  const feeds = [
    'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-IN&gl=IN&ceid=IN:en',
    'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=hi&gl=IN&ceid=IN:hi',
  ];
  const out = [];
  feeds.forEach(url => {
    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return;
    const items = XmlService.parse(res.getContentText()).getRootElement().getChild('channel').getChildren('item');
    items.slice(0, 20).forEach(it => out.push({
      tier: 'news',
      title: it.getChildText('title') || '',
      date: it.getChildText('pubDate') || '',
      source: it.getChildText('source') || '',
    }));
  });
  return out.filter(c => c.title);
}

const DIRECT_TECH_FEEDS = [
  ['Gadgets360', 'https://feeds.feedburner.com/gadgets360-latest'],
  ['FoneArena', 'https://www.fonearena.com/blog/feed'],
  ['Smartprix', 'https://www.smartprix.com/bytes/feed/'],
  ['Beebom', 'https://beebom.com/feed/'],
  ['Indian Express Tech', 'https://indianexpress.com/section/technology/feed/'],
  ['ET Tech', 'https://economictimes.indiatimes.com/tech/rssfeeds/13357270.cms'],
  ['Livemint Tech', 'https://www.livemint.com/rss/technology'],
  ['Inc42', 'https://inc42.com/feed/'],
  ['GSMArena', 'https://www.gsmarena.com/rss-news-reviews.php3'],
  ['Android Authority', 'https://www.androidauthority.com/feed/'],
  ['9to5Google', 'https://9to5google.com/feed/'],
  ['9to5Mac', 'https://9to5mac.com/feed/'],
  ['Gizmochina', 'https://www.gizmochina.com/feed/'],
  ['TechCrunch', 'https://techcrunch.com/feed/'],
  ['The Verge', 'https://www.theverge.com/rss/index.xml'],
  ['Engadget', 'https://www.engadget.com/rss.xml'],
  ['Wired', 'https://www.wired.com/feed/rss'],
  ['MIT Tech Review', 'https://www.technologyreview.com/feed/'],
  ['Ars Technica', 'https://arstechnica.com/feed/'],
];

let DIRECT_FEED_CACHE_ = null;

/** Fetches direct article links + titles from independent tech, phone launch, and AI RSS feeds in parallel. */
function directTechFeedItems_() {
  if (DIRECT_FEED_CACHE_) return DIRECT_FEED_CACHE_;
  const reqs = DIRECT_TECH_FEEDS.map(([, url]) => ({
    url: url,
    muteHttpExceptions: true,
    headers: { 'User-Agent': 'Mozilla/5.0' },
  }));
  const responses = UrlFetchApp.fetchAll(reqs);
  const out = [];
  responses.forEach((res, idx) => {
    if (res.getResponseCode() !== 200) return;
    const outlet = DIRECT_TECH_FEEDS[idx][0];
    try {
      const root = XmlService.parse(res.getContentText()).getRootElement();
      const ch = root.getChild('channel');
      if (ch) {
        ch.getChildren('item').slice(0, 15).forEach(it => {
          const title = it.getChildText('title') || '';
          const url = it.getChildText('link') || '';
          if (title && /^https?:\/\//i.test(url)) out.push({ title: title, url: url.trim(), source: outlet });
        });
      } else {
        const ns = root.getNamespace();
        root.getChildren('entry', ns).slice(0, 15).forEach(en => {
          const title = en.getChildText('title', ns) || '';
          const linkEl = en.getChildren('link', ns).find(l => !l.getAttribute('rel') || l.getAttribute('rel').getValue() === 'alternate');
          const url = linkEl && linkEl.getAttribute('href') ? linkEl.getAttribute('href').getValue() : '';
          if (title && /^https?:\/\//i.test(url)) out.push({ title: title, url: url.trim(), source: outlet });
        });
      }
    } catch (e) {
      // Ignore malformed feed XML
    }
  });
  annotateMultiSource_(out);
  DIRECT_FEED_CACHE_ = out;
  return out;
}

/** Counts how many distinct outlets in `items` cover the same story so multi-source picks come first. */
function annotateMultiSource_(items) {
  const keysList = items.map(it =>
    unique_(wordsOf_(it.title)).filter(w => !SEARCH_STOPWORDS.test(w) && (w.length >= 3 || /^(ai|x|5g|6g|m\d+|s\d+)$/.test(w)))
  );
  for (let i = 0; i < items.length; i++) {
    const kw = keysList[i];
    if (kw.length < 2) { items[i].matches = 1; continue; }
    const outlets = {};
    outlets[items[i].source] = true;
    for (let j = 0; j < items.length; j++) {
      if (outlets[items[j].source]) continue;
      const other = keysList[j];
      let shared = 0;
      for (let k = 0; k < kw.length; k++) {
        if (other.indexOf(kw[k]) >= 0) shared++;
      }
      if (shared >= 2) outlets[items[j].source] = true;
    }
    items[i].matches = Object.keys(outlets).length;
  }
}

/** Picks multi-source stories first, then balances `perFeed` newest items per outlet across all 19 feeds. */
function balancedTechCandidates_(perFeed) {
  const all = directTechFeedItems_();
  const seenUrl = {};
  const out = [];
  const counts = {};
  const add = it => {
    if (seenUrl[it.url]) return;
    seenUrl[it.url] = true;
    counts[it.source] = (counts[it.source] || 0) + 1;
    out.push(it);
  };
  all.filter(it => (it.matches || 1) >= 2)
    .sort((a, b) => (b.matches || 1) - (a.matches || 1))
    .slice(0, 20)
    .forEach(add);
  all.forEach(it => {
    if ((counts[it.source] || 0) < perFeed && out.length < 65) add(it);
  });
  return out;
}
