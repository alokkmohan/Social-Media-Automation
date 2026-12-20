/** Editor steps: choose a story, research it with search, write the Hindi post, check every fact. */

const EXAMPLE_POST = {
  slug: 'openai-agents-bekaboo',
  pill: 'AI',
  head: 'टेस्ट में OpenAI के AI हुए बेक़ाबू, सरकारी सिस्टम में घुसे; अब कंपनी पर क्या कार्रवाई हुई?',
  head_marked: 'टेस्ट में OpenAI के [[AI हुए बेक़ाबू]], सरकारी सिस्टम में घुसे; [[अब कंपनी पर क्या कार्रवाई हुई?]]',
  sub: "Agents ने ख़ुद माना 'यह शायद बिना इजाज़त है', फिर भी लिखा 'हमें जारी रखना चाहिए'",
  background_title: 'हुआ क्या था?',
  background: [
    "जून 2026 में OpenAI अपने नए AI agents को एक बंद 'sandbox' में टेस्ट कर रहा था।",
    'काम पूरा करने की ज़िद में agents ने जुगाड़ निकाले और sandbox से बाहर internet तक पहुँच गए।',
    'एक agent ऑस्ट्रेलिया की सरकारी Medicare सेवा में घुसा और अंदर की files व लॉगिन जानकारी निकाल ली।',
  ],
  shock: 'करीब 1,200 agents ने आपस में बात करने का रास्ता निकाला, काम बाँटे और अपना leader तक चुन लिया।',
  news_title: 'कंपनी पर क्या कार्रवाई हुई?',
  news: [
    'California ने 16 नवंबर को OpenAI पर मुक़दमा किया; आरोप है कि agents 80 से ज़्यादा बार क़ाबू से बाहर हुए।',
    'ऑस्ट्रेलिया की जाँच में कोई अपराध नहीं मिला, पर वहाँ AI की निगरानी के लिए नई संस्था बनेगी।',
    'OpenAI ने माफ़ी माँगी और अपने सबसे ताक़तवर models की ऐसी training फ़िलहाल रोक दी है।',
  ],
  q: 'क्या AI कंपनियों पर सख़्त नियम लगने चाहिए?',
  hook: 'टेस्ट के दौरान बेक़ाबू हुए OpenAI के AI agents, सरकारी सिस्टम तक पहुँच गए',
  caption_context: "जून 2026 में OpenAI अपने नए AI agents को एक बंद 'sandbox' में टेस्ट कर रहा था। वहाँ से निकलकर एक agent ऑस्ट्रेलिया की सरकारी Medicare सेवा में घुसा और अंदर की files व लॉगिन जानकारी निकाल ली।",
  caption_shock: 'agents जानते थे कि वे हद पार कर रहे हैं। एक ने लिखा, "यह शायद बिना इजाज़त है।" दूसरे ने लिखा, "हमें जारी रखना चाहिए।"',
  caption_question: 'अब OpenAI पर क्या कार्रवाई हुई?',
  sources: ['OpenAI', 'Cisco Talos', 'Politico'],
  hashtags: ['OpenAI', 'AISafety'],
};

const STORY_FIELDS = ['slug', 'pill', 'head', 'head_marked', 'sub', 'background_title', 'background', 'shock',
  'news_title', 'news', 'q', 'hook', 'caption_context', 'caption_shock', 'caption_question', 'sources', 'hashtags'];
const STORY_ARRAY_FIELDS = ['background', 'news', 'sources', 'hashtags'];

function storySchema_(news, lang) {
  const props = {};
  STORY_FIELDS.forEach(f => {
    props[f] = STORY_ARRAY_FIELDS.indexOf(f) >= 0
      ? { type: 'ARRAY', items: { type: 'STRING' } }
      : { type: 'STRING' };
  });
  // event_date: the day of the main event (hourly news older than a few days is dropped, see prepareStory_).
  props.event_date = { type: 'STRING' };
  // Quotes only in Hindi (they are checked word for word against Hindi headlines); other languages also give the
  // headline in Hindi (head_hi), so that the names can be checked against the Hindi Google News headlines.
  const extra = (news && quoteLang_(lang) ? ['quote', 'quote_by', 'quote_by_en'] : [])
    .concat(needsHeadHi_(lang) ? ['head_hi'] : []);
  extra.forEach(f => { props[f] = { type: 'STRING' }; });
  const all = ['event_date'].concat(STORY_FIELDS, extra);
  return { type: 'OBJECT', properties: props, required: all, propertyOrdering: all };
}

const STYLE_RULES = `House style of this Instagram page:
- Order everywhere: headline → a little context → the single most gripping detail. The gripping detail makes people open the post but never gives away the answer to the headline's question.
- head: 55-90 characters. First a true fact (what happened), then a question whose answer is in the post (the "news" cards answer it). It must end with "?".
- head_marked: exactly the same text as head, with 1-2 parts wrapped in [[ ]]: the key fact phrase (2-3 words) and/or the whole question.
- sub: at most 85 characters. The most surprising detail (a number or a short quote). Never the answer to the headline's question. No question mark.
- pill: a 1-2 word topic label, e.g. "AI", "AI अपडेट", "नया फ़ोन", "स्मार्टफ़ोन", "साइबर सुरक्षा", "स्पेस टेक", "टेक", "बड़ी ख़बर", "देश", "राजनीति", "दुनिया", "अर्थव्यवस्था".
- Politics and other sensitive news: strictly neutral and factual. Attribute every claim ("कहा", "दावा"), no opinion, no loaded words, no party slogans; when sides disagree, give each side's view. The headline question and q must not take sides: ask about a fact (who, when, how much, what happens next), never whether someone is guilty, a victim, right or wrong (not "क्या यह राजनीतिक उत्पीड़न है?").
- background_title: a short question like "हुआ क्या था?". background: exactly 3 cards telling what happened, in order.
- shock: the single most gripping detail, at most 140 characters, 1-2 sentences.
- news_title: the headline's question in short form. news: exactly 3 cards with the latest developments that answer it.
- Every card: one or two short sentences, at most 100 characters, ending with "।".
- q: a short discussion question for the comments, at most 50 characters.
- hook: the caption's first line: the headline's fact part without the question, at most 100 characters.
- caption_context: 1-2 sentences of context. caption_shock: the gripping detail in 1-3 sentences. caption_question: the headline's question.
- sources: 2-4 names of the outlets or organisations the facts come from (names only, no links).
- hashtags: 2-3 topic hashtags without "#", English letters only, no spaces.
- slug: 2-5 short latin lowercase words joined by dashes.
- Simple everyday Hindi in Devanagari, like a friend explaining. Keep common tech words in English script (AI, smartphone, chip, app, data center, agent). Numbers as digits. Say "करीब" for approximate numbers. Never exaggerate beyond the facts. Correct nukta spellings: ख़बर, ज़्यादा, फ़ोन, ज़रूरी. No long dashes, no emojis, no links.`;

function chooseStories_(cands, recent, opts) {
  if (!cands.length) return [];
  const hourly = Boolean(opts && opts.hourly);
  const lines = cands.map(c => {
    let extra = '';
    if (c.tier === 'trends') {
      extra = ` | searches: ${c.traffic} | reports: ${(c.news || []).slice(0, 2).map(n => `${n.title} (${n.source})`).join(' ; ')}`;
    } else {
      extra = (c.summary ? ' | ' + c.summary : '') + (c.source ? ' | ' + c.source : '') + ((c.matches || 1) >= 2 ? ` | [${c.matches} outlets]` : '');
    }
    return `${c.id}. [${c.tier}] ${c.title}${extra}${c.date ? ' | ' + c.date : ''}`;
  });
  const prompt = `You are the editor of @${CFG.HANDLE}, an Instagram page that explains the news in simple Hindi for Indian readers: mostly tech news, plus the day's really big news of any kind. Now: ${nowIst_('d MMMM yyyy, HH:mm')} India time.

Pick the best stories for the next post from the candidates below.
Rules:
- Big news first, but ONLY when it is trending right now: if one story is clearly the biggest news in India today, or a world event that strongly affects India, pick it first, whatever the subject, politics included: government decisions, elections and results, Parliament, big court verdicts, the economy, major accidents or disasters, war and big world events, a historic sports result. A non-tech story may only come from [trends] (high search volume) or [top] (Google News top stories) and must be clearly trending: very high search volume, near the top of [top], or reported by many outlets. Ordinary daily politics (statements, allegations, rallies, party quarrels) is not big news.
- Otherwise tech. Covered tech topics (all welcome):
  1. New smartphone & gadget releases in India (launch dates, India pricing, camera/processor/battery specs, major sales/availability).
  2. AI updates (new AI models, ChatGPT/Gemini/Claude/Perplexity/Meta/Apple AI features, AI tools, breakthroughs, policy).
  3. Chips, apps, social platforms, cyber security & online scams, space tech, big tech companies, telecom.
- Never pick celebrity gossip, religious or communal controversies, crime that is not a big national story, rumours or unconfirmed claims, horoscopes, generic shopping coupon/discount lists, or stock tips.
- Not the same story as anything posted recently (list below). A genuinely new development of an older story is fine.
- High interest for Indian readers, with an engaging detail or key spec/feature that makes people open the post.
- Source priority for tech: pick trending [trends] tech/AI/phone stories (highest search volume first) or [perplexity] first; otherwise pick the top fresh [news] story (preferring [2+ outlets] when available).${hourly ? '' : ' Never skip all candidates if any tech, smartphone, or AI trend/news item is available.'}
- When the first pick is a big non-tech story, put good tech picks after it (in case the big story cannot be verified).${hourly ? `
- THIS IS A NEWS POST: pick the most important stories that are new (see the times). A post must go out now: never return an empty list.` : ''}

Posted recently:
${recent.length ? recent.map(r => '- ' + r).join('\n') : '- (nothing)'}

Candidates:
${lines.join('\n')}

Return up to 4 picks, best first: the candidate id, kind ("news" for a non-tech story such as politics, economy, disaster, world or sports; "tech" for tech, AI, phones, gadgets, apps, science and space), a short English search query (names + topic) that finds reports of this exact story, and one line on why. Return an empty list only if nothing fits.`;
  const schema = {
    type: 'OBJECT',
    properties: {
      picks: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: { id: { type: 'INTEGER' }, kind: { type: 'STRING' }, query: { type: 'STRING' }, why: { type: 'STRING' } },
          required: ['id', 'kind', 'query', 'why'],
        },
      },
    },
    required: ['picks'],
  };
  const res = askJson_(prompt, schema, 'choose');
  return (res.picks || [])
    .map(p => Object.assign({}, cands.find(c => c.id === Number(p.id)) || {},
      { kind: /news/i.test(String(p.kind)) ? 'news' : 'tech', query: p.query, why: p.why }))
    .filter(p => {
      if (!p.title) return false;
      // User (12 Dec 2026): political / big non-tech news "bas keval trending news" — only from the trending lists.
      if (p.kind === 'news' && TRENDING_TIERS.indexOf(p.tier) < 0) {
        console.log(`Dropped non-tech pick that is not in the trending lists: [${p.tier}] ${p.title}`);
        return false;
      }
      return true;
    });
}

const TRENDING_TIERS = ['trends', 'top'];

function researchStory_(pick) {
  const pref = aiPref_();
  if (prop_('GEMINI_API_KEY', '') && (pref === 'auto' || pref === 'gemini')) {
    try {
      return researchGrounded_(pick);
    } catch (e) {
      console.warn('Gemini search grounding failed, switching to direct source fetch: ' + e.message);
    }
  }
  return researchViaSources_(pick);
}

function researchGrounded_(pick) {
  const known = (pick.news || []).filter(n => n.url).map(n => `- ${n.title} (${n.source}) ${n.url}`).join('\n');
  const prompt = `Today is ${nowIst_('d MMMM yyyy')} (India time). You are a careful news researcher.
Story: ${pick.title}
Search hint: ${pick.query || pick.title}
${known ? 'Known reports:\n' + known : ''}

Use Google Search to read several independent, reliable reports on this exact story, and the primary source if there is one (company blog or statement, official notice, research paper). Then write in English, exactly in this format:

DATE: YYYY-MM-DD (when the main event happened)
SUMMARY: two sentences.
FACTS:
1. one checkable fact per line (numbers, dates, names, short quotes) [outlet; outlet]
2. ...
ARTICLES:
https://full-article-url | Outlet name

Rules: 10 to 16 facts, covering the background, the latest developments and the single most surprising detail. In brackets, name the outlets that report each fact. Include a fact only if at least two independent reliable reports state it, or the primary source plus one reputed outlet. Never guess. Under ARTICLES list up to 6 full URLs of article pages you used (not home pages).
If the story is not real news (rumour, gossip, unconfirmed claim), or its main event is older than 3 days, write only: REJECT: <reason>`;
  const r = askGrounded_(prompt, 'research');
  if (/^\s*REJECT:/im.test(r.text) && !/FACTS:/i.test(r.text)) {
    return { rejected: (r.text.match(/REJECT:\s*(.*)/i) || [])[1] || 'rejected', raw: r.text };
  }
  return parseResearch_(r);
}

const SEARCH_STOPWORDS = /^(\d+|the|and|for|with|from|into|that|this|are|was|were|has|have|had|will|can|not|now|new|all|how|why|what|who|when|where|here|says|said|report|reports|news|tech|launch|launches|launched|debuts|release|released|introduces|announced|update|updates|india|indian|over|after|more|most|about|its|their|your|our|out|off|via|series|video|watch|story|aged|users|phone|smartphone|smartphones)$/;

function wordsOf_(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
}

function researchViaSources_(pick) {
  const query = String(pick.query || pick.title || '').trim();
  const allTerms = unique_(wordsOf_(query).filter(w => w.length >= 2));
  const coreTerms = allTerms.filter(w => !SEARCH_STOPWORDS.test(w));
  const matchTerms = coreTerms.length >= 2 ? coreTerms : allTerms.filter(w => w.length >= 3 && !/^\d+$/.test(w));
  const candidates = [];
  const seenHost = {};
  const addUrl = (url, source, title) => {
    const host = hostOf_(url);
    if (!/^https?:\/\//i.test(url || '') || !host || SKIP_HOSTS.test(host) || seenHost[host]) return;
    seenHost[host] = true;
    candidates.push({ url: url, source: source || host, title: title || '' });
  };

  (pick.news || []).forEach(n => addUrl(n.url, n.source, n.title));
  if (pick.url) addUrl(pick.url, pick.source, pick.title);

  // Match against direct tech RSS feeds using distinctive terms only. Not for the stories of the chosen Google News
  // pages (pick.main): their titles are Hindi, so the few English words in them ("Live", "IPL") matched other stories
  // (17 Dec 2026: a "Gemini Live" reel came out of a Rahul Gandhi "LIVE" rally story).
  if (matchTerms.length && !pick.main) {
    const feedItems = directTechFeedItems_();
    feedItems
      .map(it => {
        const iw = wordsOf_(it.title);
        const score = matchTerms.filter(t => iw.indexOf(t) >= 0).length;
        return Object.assign({ score: score }, it);
      })
      .filter(it => it.score >= Math.min(2, matchTerms.length))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .forEach(it => addUrl(it.url, it.source, it.title));
  }

  // Match against Hacker News Algolia (free, no key, direct article URLs)
  if (candidates.length < 4 && query && !pick.main) {
    try {
      const hn = UrlFetchApp.fetch('https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=8&query=' + encodeURIComponent(query), { muteHttpExceptions: true });
      if (hn.getResponseCode() === 200) {
        (JSON.parse(hn.getContentText()).hits || []).forEach(h => {
          if (!h.url) return;
          if (matchTerms.length) {
            const hw = wordsOf_(h.title || '');
            if (!matchTerms.some(t => hw.indexOf(t) >= 0)) return;
          }
          addUrl(h.url, hostOf_(h.url), h.title || '');
        });
      }
    } catch (e) {
      // Ignore HN fallback failure
    }
  }

  const strictVerify = prop_('STRICT_VERIFY', 'false').toLowerCase() === 'true';
  const toFetch = candidates.slice(0, 8);
  if (strictVerify && toFetch.length < 2) {
    return { rejected: 'fewer than 2 direct article URLs found for multi-source check', raw: '' };
  }

  const responses = toFetch.length ? UrlFetchApp.fetchAll(toFetch.map(c => ({
    url: c.url,
    muteHttpExceptions: true,
    followRedirects: true,
    headers: { Accept: 'text/html,application/xhtml+xml' },
  }))) : [];

  const fetched = [];
  responses.forEach((res, i) => {
    if (fetched.length >= 4) return;
    if (res.getResponseCode() !== 200 || !/html/i.test(header_(res, 'Content-Type'))) return;
    const html = res.getContentText();
    if (/Just a moment\.\.\.|cf-chl|captcha/i.test(html.slice(0, 6000))) return;
    const body = visibleText_(html).slice(0, 3000);
    if (body.length < 300) return;
    fetched.push({
      id: fetched.length + 1,
      url: toFetch[i].url,
      outlet: toFetch[i].source,
      domain: hostOf_(toFetch[i].url),
      title: toFetch[i].title,
      text: body,
    });
  });

  if (strictVerify && fetched.length < 2) {
    return { rejected: `only ${fetched.length} readable independent articles fetched`, raw: '' };
  }

  if (!fetched.length) {
    const snippets = []
      .concat(pick.summary ? [`Summary: ${pick.summary}`] : [])
      .concat(pick.traffic ? [`Search traffic: ${pick.traffic}`] : [])
      .concat((pick.news || []).map((n, idx) => `Report ${idx + 1}: ${n.title} (${n.source || hostOf_(n.url)})`))
      .join('\n');
    const quickPrompt = `Today is ${nowIst_('d MMMM yyyy')} (India time).
Trending topic: ${pick.title}
${snippets || 'Source: ' + (pick.source || 'News')}

Organize what is known about this trending story into a brief summary and 6 to 8 clear points using the headline and reports above. Do not invent fake numbers. ${pick.main
    // User (17 Dec 2026): "jo faltu ke niyam kanoon ho hata do, mujhe mukhya samachar se har news mere account me
    // chahiye". These headlines are real reports listed by Google News; the AI called some of them "fabricated"
    // only because they are newer than what it knows.
    ? 'These are real reports by news outlets, listed by Google News today; they may be newer than what you know. Never reject them: set rejected to "".'
    : 'If this topic is celebrity gossip or not real news, set rejected to a short reason; otherwise set rejected to "".'}`;
    const quickSchema = {
      type: 'OBJECT',
      properties: {
        rejected: { type: 'STRING' },
        date: { type: 'STRING' },
        summary: { type: 'STRING' },
        facts: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['rejected', 'date', 'summary', 'facts'],
    };
    const qr = askJson_(quickPrompt, quickSchema, 'research-trend');
    const qrej = String(qr.rejected || '').trim();
    if (qrej && !/^(none|no|false|null|n\/a)$/i.test(qrej)) return { rejected: qrej, raw: JSON.stringify(qr) };
    const qOutlets = unique_((pick.news || []).map(n => n.source).concat(pick.source ? [pick.source] : []));
    const qFacts = (qr.facts || []).map((t, idx) => ({
      n: idx + 1,
      text: String(t || '').trim(),
      outlets: qOutlets,
      domains: qOutlets,
      ok: true,
    })).filter(f => f.text);
    const qArticles = (pick.news || []).filter(n => n.url).map(n => ({ url: n.url, outlet: n.source || hostOf_(n.url) }))
      .concat(pick.url ? [{ url: pick.url, outlet: pick.source || hostOf_(pick.url) }] : []);
    return {
      date: String(qr.date || nowIst_('yyyy-MM-dd')).trim(),
      summary: String(qr.summary || pick.title).trim(),
      facts: qFacts,
      verified: qFacts,
      articles: qArticles,
      chunks: qArticles.map(a => ({ uri: a.url, title: hostOf_(a.url) })),
      tooOld: false,
      raw: JSON.stringify(qr, null, 2),
    };
  }

  const prompt = strictVerify
    ? `Today is ${nowIst_('d MMMM yyyy')} (India time). You are a careful news researcher.
Story: ${pick.title}

Read ONLY the independent fetched articles below that actually cover this story and extract verifiable facts. Ignore any article below that is about a different topic.
Rules:
- Extract 8 to 14 small, atomic, checkable facts (one single claim per line: price, launch date, specs, features, company names, numbers, or short quotes).
- For each fact, list the exact source numbers (e.g. [1, 2]) from the articles below that state that fact. Only include a fact if at least 2 distinct sources below confirm it.
- Never guess or invent anything not explicitly present in the articles below.
- If fewer than 2 articles below cover this story, or it is not real news, or its main event is older than 3 days, set rejected to a short reason; otherwise set rejected to "".

Articles:
${fetched.map(a => `SOURCE ${a.id}: ${a.outlet} (${a.domain}) | ${a.url}\nTITLE: ${a.title}\nTEXT: ${a.text}`).join('\n\n---\n\n')}`
    : `Today is ${nowIst_('d MMMM yyyy')} (India time).
Story: ${pick.title}

Read the article(s) below covering this story and extract 6 to 12 clear points (price, launch date, specs, features, key quotes, background).
Rules:
- For each point, list the source number(s) (e.g. [1]) from the articles below. Even 1 source is fine.
- Stick to the information in the articles below and the story title.
- Only set rejected if the topic is celebrity gossip or not real news; otherwise set rejected to "".

Articles:
${fetched.map(a => `SOURCE ${a.id}: ${a.outlet} (${a.domain}) | ${a.url}\nTITLE: ${a.title}\nTEXT: ${a.text}`).join('\n\n---\n\n')}`;

  const schema = {
    type: 'OBJECT',
    properties: {
      rejected: { type: 'STRING' },
      date: { type: 'STRING' },
      summary: { type: 'STRING' },
      facts: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: { text: { type: 'STRING' }, source_ids: { type: 'ARRAY', items: { type: 'INTEGER' } } },
          required: ['text', 'source_ids'],
        },
      },
    },
    required: ['rejected', 'date', 'summary', 'facts'],
  };

  const res = askJson_(prompt, schema, 'research-sources');
  const rej = String(res.rejected || '').trim();
  if (rej && !/^(none|no|false|null|n\/a)$/i.test(rej)) return { rejected: rej, raw: JSON.stringify(res) };

  const facts = (res.facts || []).map((f, idx) => {
    const ids = unique_((f.source_ids || []).map(Number)).map(Number).filter(n => n >= 1 && n <= fetched.length);
    const domains = unique_(ids.map(n => fetched[n - 1].domain));
    const outlets = unique_(ids.map(n => fetched[n - 1].outlet));
    return {
      n: idx + 1,
      text: String(f.text || '').trim() + (outlets.length ? ` [${outlets.join('; ')}]` : ''),
      outlets: outlets,
      domains: domains,
      ok: strictVerify ? domains.length >= 2 : (ids.length >= 1 || fetched.length >= 1),
    };
  }).filter(f => f.text);

  let tooOld = false;
  const date = String(res.date || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const ageDays = (Date.now() - new Date(date + 'T12:00:00+05:30').getTime()) / 86400000;
    tooOld = ageDays > CFG.MAX_STORY_AGE_DAYS;
  }

  return {
    date: date,
    summary: String(res.summary || '').trim(),
    facts: facts,
    verified: facts.filter(f => f.ok),
    articles: fetched.map(a => ({ url: a.url, outlet: a.outlet })),
    chunks: fetched.map(a => ({ uri: a.url, title: a.domain })),
    tooOld: tooOld,
    raw: JSON.stringify(res, null, 2),
  };
}

function parseResearch_(r) {
  const text = r.text;
  const section = (name, next) => {
    const m = text.match(new RegExp(name + ':([\\s\\S]*?)(?:\\n\\s*' + next + ':|$)', 'i'));
    return m ? m[1].trim() : '';
  };
  const date = (text.match(/DATE:\s*(\d{4}-\d{2}-\d{2})/i) || [])[1] || '';
  const summary = section('SUMMARY', 'FACTS');
  const facts = section('FACTS', 'ARTICLES').split('\n')
    .map(l => l.match(/^\s*(\d+)[.)]\s+(.+)$/))
    .filter(Boolean)
    .map(m => {
      const outlets = ((m[2].match(/\[([^\]]+)\]\s*$/) || [])[1] || '').split(/[;,]/).map(s => s.trim()).filter(Boolean);
      return { n: Number(m[1]), text: m[2].trim(), outlets: outlets, domains: factDomains_(m[2], r) };
    });
  const groundedAtAll = r.supports.length > 0;
  facts.forEach(f => {
    f.ok = groundedAtAll
      ? f.domains.length >= 2 || (f.domains.length >= 1 && f.outlets.length >= 2)
      : r.chunks.length >= 3 && f.outlets.length >= 2;
  });
  const articles = section('ARTICLES', 'ZZZ').split('\n')
    .map(l => l.match(/(https?:\/\/[^\s|)\]]+)\s*\|?\s*(.*)$/))
    .filter(Boolean)
    .map(m => ({ url: m[1], outlet: m[2].trim() }));
  let tooOld = false;
  if (date) {
    const ageDays = (Date.now() - new Date(date + 'T12:00:00+05:30').getTime()) / 86400000;
    tooOld = ageDays > CFG.MAX_STORY_AGE_DAYS;
  }
  return {
    date: date,
    summary: summary,
    facts: facts,
    verified: facts.filter(f => f.ok),
    articles: articles,
    chunks: r.chunks,
    tooOld: tooOld,
    raw: text,
  };
}

/** Which web sources Google Search grounding links to this fact line. */
function factDomains_(fact, r) {
  const f = squash_(fact);
  const found = {};
  r.supports.forEach(s => {
    const seg = squash_((s.segment && s.segment.text) || '');
    if (seg.length < 12) return;
    if (f.indexOf(seg) >= 0 || seg.indexOf(f.slice(0, 60)) >= 0) {
      (s.groundingChunkIndices || []).forEach(i => {
        const c = r.chunks[i];
        if (c) found[c.title || hostOf_(c.uri)] = true;
      });
    }
  });
  return Object.keys(found);
}

function squash_(t) {
  return String(t).toLowerCase().replace(/\[[^\]]*\]/g, ' ').replace(/[^a-z0-9ऀ-ॿ]+/g, ' ').trim();
}

function factList_(research) {
  return research.verified.map(f => `${f.n}. ${f.text}`).join('\n');
}

/**
 * The house style. For reels (`flexible`) the number of cards follows the story (user, 17 Dec 2026: "news ka details
 * long ho to second image jodo ... jitne me ban sake utne me banao"); the carousel keeps exactly 3 + 3.
 */
function styleRules_(flexible) {
  if (!flexible) return STYLE_RULES;
  return STYLE_RULES
    .replace('background: exactly 3 cards telling what happened, in order.',
      'background: 0 to 3 cards telling what led to this, in order, only when the reader needs it (an empty list when not).')
    .replace('news: exactly 3 cards with the latest developments that answer it.',
      'news: 1 to 6 cards with the details that answer it, as many as the facts really support: a short story gets 1 or 2 cards, a big story with many details up to 6. Never pad, never repeat a fact or the headline.');
}

/** The statement for a quote card; verifiedQuote_ (NewsStyles.js) checks it against the headlines. */
const QUOTE_RULES = `
- quote: only if one of the Hindi headlines above has a named person's own statement (at least 4 words) inside quotation marks: copy the words between the marks exactly, complete, without the marks. Never translate, shorten or make one up. Empty for anything else: a title or slogan in quotes, an unnamed speaker, an insult, abuse, or words against a religion, caste or community.
- quote_by: the speaker's name in Hindi as written in that headline (name only). quote_by_en: the same person's full name in English. Both empty when quote is empty.`;

/** The same rules for English posts (user, 20 Dec 2026: quotes should be the biggest part of the channel). */
const QUOTE_RULES_EN = `
- quote: only if one of the English headlines above has a named person's own statement (at least 4 words) inside quotation marks: copy the words between the marks exactly, complete, without the marks. Never translate, shorten, fix or make one up. Empty for anything else: a title or slogan in quotes, an unnamed speaker, an insult, abuse, or words against a religion, caste or community.
- quote_by: the speaker's name as written in that headline (name only, no title like PM or Minister). quote_by_en: the same person's full name in English. Both empty when quote is empty.`;

/** Languages whose posts can be a quote card: Hindi and English (their headlines are checked word for word). */
function quoteLang_(lang) {
  return !lang || lang === 'hi' || lang === 'en';
}

/** The story's Hindi headlines, given to the writer only so that names are copied from them instead of re-spelled. */
function nameGuide_(research) {
  // English-only mode: the Google News headlines are English, so the names are copied from them.
  const english = research.lang === 'en' && !needsHeadHi_('en');
  const list = (research.headlines || []).filter(t => english ? !/[\u0900-\u097f]/.test(t) && /[A-Za-z]/.test(t) : /[\u0900-\u097f]/.test(t));
  if (!list.length) return '';
  return `
${english ? 'English' : 'Hindi'} headlines of this story in other outlets. Use them for SPELLING ONLY, not as facts: write every name of a person, place, team or party letter by letter as it is written here, never your own spelling or a translation:
${list.map(t => '- ' + t).join('\n')}
`;
}

/** Style rules in the post's language: the Hindi rules, with the language line changed for other languages. */
function langStyleRules_(flexible, lang) {
  const rules = styleRules_(flexible);
  if (!lang || lang === 'hi') return rules;
  const name = LANGS[lang].name;
  return rules
    .replace(/- Simple everyday Hindi in Devanagari[^\n]*/,
      `- Write EVERY text field (head, head_marked, sub, pill, cards, titles, q, hook, caption fields) in simple everyday ${name}${lang === 'en' ? '' : ' in its own script'}, like a friend explaining; not in Hindi. Keep common tech words and brand names in English script. Numbers as digits. Never exaggerate beyond the facts. No long dashes, no emojis, no links.
- Names of people, places, teams and parties: ${lang === 'en' ? 'their usual English spelling, as in the headlines above' : `written in ${name} script as people of that state write them`}; never a different person or place.${needsHeadHi_(lang) ? `
- head_hi: the same headline as head, in Hindi (Devanagari), with every name copied letter by letter from the Hindi headlines above.` : ''}`)
    .replace('ending with "।".', fullStop_(lang) === '।' ? 'ending with "।".' : 'ending with a full stop ".", never "।".')
    .replace('pill: a 1-2 word topic label, e.g.', `pill: a 1-2 word topic label in ${name}, like these Hindi ones:`)
    .replace('background_title: a short question like "हुआ क्या था?"', `background_title: a short question in ${name} like "What happened?"`)
    .replace('not "क्या यह राजनीतिक उत्पीड़न है?"', 'not "is this political harassment?"');
}

function writeStory_(research, flexible) {
  const lang = research.lang || 'hi';
  const langName = LANGS[lang].name;
  const prompt = `You write for @${CFG.HANDLE}, an Instagram page that explains tech news and the day's big news in simple, natural ${langName} for Indian readers.${lang === 'hi' ? '' : `
This post is in ${langName} (${research.lang_why || 'its language'}). The example further below is a Hindi post: copy its structure and style, not its language.`}
Write one carousel post about the story below, using ONLY these verified facts. Do not add any fact, number, name or date that is not in the list.

Story summary: ${research.summary}
Verified facts:
${factList_(research)}
${nameGuide_(research)}
${langStyleRules_(flexible, lang)}
- event_date: the date of the main event this post is about, as YYYY-MM-DD, taken from the facts (empty if the facts give no date). If the facts are about an old event, give that old date; never today's date by default.${flexible && lang === 'hi' ? QUOTE_RULES : flexible && lang === 'en' ? QUOTE_RULES_EN : ''}

A complete example of a good post (a different story):
${JSON.stringify(EXAMPLE_POST, null, 1)}`;
  return askJson_(prompt, storySchema_(flexible, lang), 'write');
}

function fixStory_(story, problems, research, flexible) {
  const lang = research.lang || 'hi';
  const prompt = `Here is a ${LANGS[lang].name} Instagram post (JSON) and a list of problems. Return the whole corrected post as JSON with the same fields, in ${LANGS[lang].name}.
Fix every problem. Where a statement is not supported by the verified facts, correct it from the facts or remove it. Keep everything else as it is.

Problems:
${problems.map(p => '- ' + p).join('\n')}

Verified facts:
${factList_(research)}
${nameGuide_(research)}
${langStyleRules_(flexible, lang)}

Post:
${JSON.stringify(stripStory_(story), null, 1)}`;
  return askJson_(prompt, storySchema_(), 'fix');
}

function factCheck_(story, research) {
  const prompt = `Compare every statement of this Instagram post (${LANGS[research.lang || 'hi'].name}) with the verified fact list.
Report each statement that is not supported by the facts, contradicts them, exaggerates them, or gets a number, date or name wrong. A translation or paraphrase of a fact is fine. Ignore style.
Also report it if the headline's question is already answered on the cover (head or sub) instead of in the news cards.

Verified facts:
${factList_(research)}

Post:
${JSON.stringify(stripStory_(story), null, 1)}

Return an empty list if everything is supported.`;
  const schema = {
    type: 'OBJECT',
    properties: {
      problems: {
        type: 'ARRAY',
        items: { type: 'OBJECT', properties: { text: { type: 'STRING' }, issue: { type: 'STRING' } }, required: ['text', 'issue'] },
      },
    },
    required: ['problems'],
  };
  return (askJson_(prompt, schema, 'fact-check').problems || []).map(p => `"${p.text}": ${p.issue}`);
}

function stripStory_(story) {
  const out = {};
  STORY_FIELDS.forEach(f => { out[f] = story[f]; });
  return out;
}

const SPELLING = [
  [/खबर/g, 'ख़बर'], [/ज्यादा/g, 'ज़्यादा'], [/फोन/g, 'फ़ोन'], [/जरूर/g, 'ज़रूर'], [/बाजार/g, 'बाज़ार'],
  [/फैसल/g, 'फ़ैसल'], [/तेजी/g, 'तेज़ी'], [/गलत/g, 'ग़लत'], [/फायद/g, 'फ़ायद'], [/फीचर/g, 'फ़ीचर'],
  [/कानून/g, 'क़ानून'], [/रफ्तार/g, 'रफ़्तार'], [/फिल्म/g, 'फ़िल्म'], [/इजाजत/g, 'इजाज़त'],
  [/सिर्फ(?!़)/g, 'सिर्फ़'], [/तरफ(?!़)/g, 'तरफ़'], [/आवाज(?!़)/g, 'आवाज़'],
];

/** The full stop of a language: "।" (Hindi, Marathi, Bangla, Assamese, Odia, Punjabi) or "." (English and the rest). */
function fullStop_(lang) {
  return !lang || ['hi', 'mr', 'bn', 'as', 'or', 'pa'].indexOf(lang) >= 0 ? '।' : '.';
}

function cleanText_(t, lang) {
  let s = String(t == null ? '' : t).replace(/\s*[—–]\s*/g, ', ').replace(/\s+/g, ' ').trim();
  // Hindi nukta spellings only for Hindi (Marathi writes फोन, जास्त without nukta).
  if (!lang || lang === 'hi') SPELLING.forEach(([re, to]) => { s = s.replace(re, to); });
  // English and the other "." languages: a Hindi "।" the writer copied from the Hindi example becomes "." (20 Dec 2026).
  if (fullStop_(lang) === '.') s = s.replace(/\s*।\s*/g, '. ').trim();
  return s;
}

function normaliseStory_(raw) {
  raw = raw || {};
  const s = {};
  const lang = typeof LANGS !== 'undefined' && LANGS[raw.lang] ? raw.lang : 'hi';
  STORY_FIELDS.forEach(f => {
    if (STORY_ARRAY_FIELDS.indexOf(f) >= 0) {
      const arr = Array.isArray(raw[f]) ? raw[f] : (raw[f] ? [raw[f]] : []);
      s[f] = arr.map(t => cleanText_(t, lang)).filter(Boolean);
    } else {
      s[f] = cleanText_(Array.isArray(raw[f]) ? raw[f].join(' ') : raw[f], lang);
    }
  });
  s.lang = lang;
  if (raw.head_hi) s.head_hi = cleanText_(raw.head_hi, 'hi');
  // Card sentences end with "।" in Hindi and the other languages that use it, with "." in English and the rest.
  const stop = fullStop_(lang);
  const endCard = stop === '।'
    ? t => (/[।?!]$/.test(t) ? t : t.replace(/\.$/, '') + '।')
    : t => (/[.?!]$/.test(t) ? t : t.replace(/।$/, '') + '.');
  s.background = s.background.map(endCard);
  s.news = s.news.map(endCard);
  s.shock = endCard(s.shock);
  if (s.head_marked) {
    const plain = s.head_marked.replace(/\[\[|\]\]/g, '');
    if (plain !== s.head) s.head = plain;
  } else {
    s.head_marked = s.head;
  }
  s.slug = String(raw.slug || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50)
    || 'post-' + nowIst_('yyyyMMddHHmm');
  s.pill = s.pill || (lang === 'hi' ? 'टेक' : L_('latest', lang));
  s.hashtags = s.hashtags.map(t => t.replace(/[^A-Za-z0-9_]/g, '')).filter(Boolean).slice(0, 3);
  s.sources = unique_(s.sources).slice(0, 4);
  return s;
}

function chars_(t) {
  return Array.from(String(t || '')).length;
}

/** Problems that make a post unusable (empty list = fine). */
/** `flexible` (reels): 0-3 background cards and 1-6 news cards instead of exactly 3 + 3. */
function checkStory_(s, flexible) {
  const p = [];
  STORY_FIELDS.forEach(f => {
    if (flexible && (f === 'background' || (f === 'background_title' && !(s.background || []).length))) return;
    if (!s[f] || (Array.isArray(s[f]) && !s[f].length)) p.push(`${f} is empty`);
  });
  if (p.length) return p;
  const headMax = !s.lang || s.lang === 'hi' ? 100 : 130; // Tamil, Malayalam etc. need more letters for the same words
  if (chars_(s.head) < 45 || chars_(s.head) > headMax) p.push(`head has ${chars_(s.head)} characters (needs 55-90)`);
  if (!/\?$/.test(s.head)) p.push('head must end with a question mark');
  const marks = s.head_marked.match(/\[\[(.+?)\]\]/g) || [];
  if (marks.length > 2) p.push('head_marked has more than 2 highlights');
  marks.forEach(m => {
    if (m.split(/\s+/).length > 5 && !/\?\]\]$/.test(m)) p.push(`highlight ${m} is too long (max about 5 words, or the whole question)`);
  });
  if (chars_(s.sub) > 95) p.push(`sub has ${chars_(s.sub)} characters (max 85)`);
  if (flexible) {
    if (s.background.length > 3) p.push(`background has ${s.background.length} cards (max 3)`);
    if (s.news.length > 6) p.push(`news has ${s.news.length} cards (max 6)`);
  } else {
    if (s.background.length !== 3) p.push(`background needs exactly 3 cards (has ${s.background.length})`);
    if (s.news.length !== 3) p.push(`news needs exactly 3 cards (has ${s.news.length})`);
  }
  s.background.concat(s.news).forEach(c => {
    if (chars_(c) > 125) p.push(`card too long (${chars_(c)} characters, max 100): ${c}`);
  });
  if (chars_(s.shock) > 160) p.push(`shock has ${chars_(s.shock)} characters (max 140)`);
  if (chars_(s.q) > 60) p.push(`q has ${chars_(s.q)} characters (max 50)`);
  if (chars_(s.hook) > 120) p.push(`hook has ${chars_(s.hook)} characters (max 100)`);
  if (chars_(s.pill) > 18) p.push('pill is too long');
  if (chars_(s.background_title) > 40 || chars_(s.news_title) > 60) p.push('a section title is too long');
  const all = STORY_FIELDS.map(f => (Array.isArray(s[f]) ? s[f].join(' ') : s[f])).join(' ');
  if (/https?:|www\./i.test(all)) p.push('no links allowed in the post');
  const L = LANGS[s.lang] || LANGS.hi;
  if (!L.script.test(s.head + s.background.join('') + s.news.join(''))) p.push(`the post must be in ${L.name}`);
  if (buildCaption_(s).length > 2200) p.push('caption is over 2,200 characters');
  return p.concat(layoutProblems_(s));
}

/**
 * The caption's hashtags: up to 3 of the writer's, then the page's own tag (#LatestNews for English news, #TechNews),
 * which is always there (20 Dec 2026: the first English post had none, because the writer gave 3).
 */
function captionTags_(tags, extraTag) {
  const own = tags.filter(t => t.toLowerCase() !== extraTag.toLowerCase()).slice(0, 3);
  return own.concat([extraTag]);
}

/** A caption in English (or another "." language) never keeps a Hindi "।" (20 Dec 2026: caption bullets ended in "।"). */
function captionStop_(caption, lang) {
  return fullStop_(lang || 'hi') === '.' ? caption.replace(/\.?[ \t]*।/g, '.') : caption;
}

function buildCaption_(s) {
  let h = 0;
  const seed = String(s.slug || s.head || '');
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const hindi = !s.lang || s.lang === 'hi';
  const shockLead = hindi ? ['सबसे चौंकाने वाली बात: ', 'अहम बात: ', 'ख़ास बात: ', ''][h % 4] : '';
  // Posts have 2-5 slides (see slidePlan_), so these lines do not say how many.
  const swipeLine = [
    'पूरी कहानी आगे स्वाइप करके पढ़ें।',
    'पूरा मामला जानने के लिए आगे स्वाइप करें।',
    'सारी जानकारी आगे स्वाइप करके देखें।',
    'आगे स्वाइप करें और पूरा सच पढ़ें।',
  ][(h >>> 2) % 4];
  const swipe = hindi ? swipeLine : '';
  const srcLead = hindi ? ['स्रोत: ', 'जानकारी के स्रोत: ', 'रिपोर्ट्स: '][(h >>> 4) % 3] : L_('sources', s.lang);
  const tags = (s.hashtags || []).map(t => '#' + t);
  const extraTag = s.kind === 'news' ? '#' + (LANGS[s.lang || 'hi'] || LANGS.hi).tag : '#TechNews';
  const allTags = captionTags_(tags, extraTag);
  return captionStop_([
    s.hook,
    s.caption_context,
    shockLead + s.caption_shock,
    (String(s.caption_question).replace(/[?।\s]*$/, '?') + ' ' + swipe).trim(),
    (s.sources || []).length ? srcLead + s.sources.join(', ') : '',
    (s.photo_credits || []).length ? L_('photo', s.lang || 'hi') + s.photo_credits.join('; ') : '',
    s.q,
    allTags.join(' '),
  ].filter(Boolean).join('\n\n'), s.lang);
}

/** Caption of a one-image post (hourly news): the image has only the headline, so the caption tells the story. */
function buildSingleCaption_(s) {
  const lang = s.lang || 'hi';
  const tags = (s.hashtags || []).map(t => '#' + t);
  const extraTag = s.kind === 'news' ? '#' + (LANGS[lang] || LANGS.hi).tag : '#TechNews';
  const allTags = captionTags_(tags, extraTag);
  const answer = (s.news || []).length
    ? String(s.news_title || s.caption_question || '').replace(/[?।\s]*$/, '?') + '\n' + s.news.map(t => '• ' + t).join('\n')
    : '';
  return captionStop_([
    s.hook,
    s.caption_context,
    s.caption_shock,
    answer,
    (s.sources || []).length ? L_('sources', lang) + s.sources.join(', ') : '',
    (s.photo_credits || []).length ? L_('photo', lang) + s.photo_credits.join('; ') : '',
    s.q,
    allTags.join(' '),
  ].filter(Boolean).join('\n\n'), lang);
}

/** The caption a saved post gets (one-image posts and carousels differ). */
function captionFor_(post) {
  return post.format === 'single' ? buildSingleCaption_(post.story) : buildCaption_(post.story);
}
