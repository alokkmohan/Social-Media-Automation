// English-only mode (CFG.NEWS_LANG_MODE 'english', user 20 Dec 2026: "ab keval english me news"), with the real Apps
// Script files in a sandbox: language, feeds, writer schema and name guide, Quality Gate on English posts, slide widths.
// node lumen-apps-script-tests/english-test.js lumen-apps-script
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const dir = process.argv[2];
const ctx = { console, Date, JSON, Math, String, Array, Object, Number, RegExp, Boolean, Error,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  Utilities: { formatDate: () => '' }, CacheService: { getScriptCache: () => ({ get: () => null }) } };
vm.createContext(ctx);
['Config.js', 'NewsLang.js', 'Writer.js', 'Render.js', 'NewsStyles.js', 'QualityGate.js', 'QualityGateHook.js', 'News.js'].forEach(f =>
  vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }));
vm.runInContext('var __recent = []; logRows_ = function () { return __recent; }; unique_ = function (a) { return Array.from(new Set(a)); }; nowIst_ = function () { return "202612200900"; };', ctx);
const ev = code => vm.runInContext(code, ctx);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
const run = (story, research, pick) => ev('(function(s,r,p){var f=qualityGateFix_(s,r); s.caption=buildSingleCaption_(s); var g=qualityGateReview_(s,r,p); return {f:f,g:g,s:s};})')(story, research, pick);
const base = () => ({ kind: 'news', lang: 'en', pill: 'Latest', head: '', hook: '', caption_context: 'What happened', news_title: 'What next?',
  news: ['First fact.'], sources: ['The Hindu', 'NDTV'], photo_credits: ['Someone / Wikimedia Commons / CC BY-SA 4.0'],
  q: 'What do you think?', hashtags: ['India'] });

t('the default mode is English only', () => assert.strictEqual(ev('CFG.NEWS_LANG_MODE'), 'english'));
t('every story is English, a state story too', () => {
  const l = ev('newsLanguageFor_');
  assert.strictEqual(l('पुणे में भारी बारिश, स्कूल बंद', ['मुंबई में अलर्ट']).lang, 'en');
  assert.strictEqual(l('भारत ने ऑस्ट्रेलिया को हराया', []).lang, 'en');
});
t('news comes from the English Google News pages', () => {
  const feeds = ev('mainNewsFeeds_()');
  assert.strictEqual(JSON.stringify(feeds.map(f => f.name)), JSON.stringify(['Top stories', 'Sports', 'Entertainment', 'Science', 'Technology', 'Business', 'AI']));
  feeds.forEach(f => { assert.ok(/hl=en-IN&gl=IN&ceid=IN:en$/.test(f.url) && (!f.backup || /hl=en-IN/.test(f.backup)), f.url); });
  ev("CFG.NEWS_LANG_MODE = 'auto'"); assert.ok(/hl=hi/.test(ev('mainNewsFeeds_()')[0].url)); ev("CFG.NEWS_LANG_MODE = 'english'");
});
t('round-up items are left out', () => {
  const picks = ev('mainNewsPicks_')([
    { main: true, tier: 'top', title: 'Top news today: 10 big stories - India Today' },
    { main: true, tier: 'top', title: 'Horoscope Today, December 20 - NDTV' },
    { main: true, tier: 'top', title: 'Live Cricket Score, Schedule, Latest News, Stats & Videos - Cricbuzz' },
    { main: true, tier: 'top', title: 'IND vs AUS Live Updates: India need 120 runs - Hindustan Times' },
    { main: true, tier: 'top', title: 'India beat Australia in Brisbane Test - ESPNcricinfo' }], 5);
  assert.strictEqual(JSON.stringify(picks.map(p => p.query)), JSON.stringify(["India beat Australia in Brisbane Test"]));
});
t('no Hindi headline asked of the writer, names copied from English headlines', () => {
  assert.ok(!ev('needsHeadHi_')('en'));
  const props = ev('storySchema_')(true, 'en').properties;
  assert.ok(!('head_hi' in props) && 'quote' in props && 'quote_by_en' in props);
  const g = ev('nameGuide_')({ lang: 'en', headlines: ['Netanyahu says war will go on - Reuters', 'नेतन्याहू का बयान'] });
  assert.ok(/English headlines/.test(g) && /Netanyahu says/.test(g) && !/नेतन्याहू/.test(g), g);
  assert.ok(!/head_hi/.test(ev('langStyleRules_')(true, 'en')));
});
t('clean English post goes through with no notes', () => {
  const s = base(); s.head = 'India beat Australia by 6 wickets in Brisbane'; s.hook = s.head;
  const r = run(s, { headlines: ['India beat Australia by six wickets in Brisbane Test', "Australia's batting collapses"], headline_sources: [] }, { title: s.head });
  assert.ok(r.g.ok, JSON.stringify(r.g)); assert.strictEqual(JSON.stringify(r.g.warnings), "[]");
});
t("India / Indian / India's and Pakistan / Pakistani are not taken as misspellings", () => {
  const pairs = ev('QG.nearMissPairs')("Indian team beats Pakistani side, Australia's coach quits", "India beat Pakistan; Australia coach resigns");
  assert.strictEqual(JSON.stringify(pairs), "[]");
});
t('fix only: a misspelt English name takes the Google News spelling', () => {
  const s = base(); s.head = 'Netanyhu says the war will go on'; s.hook = s.head; s.news = ['Netanyhu spoke in Jerusalem.'];
  const r = run(s, { headlines: ["Israel's Netanyahu says war will go on - Reuters"], headline_sources: [] }, { title: 'x' });
  assert.ok(r.g.ok); assert.ok(/Netanyhu → Netanyahu/.test(r.f.join(' ')), JSON.stringify(r.f));
  assert.ok(r.s.head.indexOf('Netanyahu') === 0 && r.s.news[0].indexOf('Netanyahu') === 0 && r.s.caption.indexOf('Netanyhu') === -1);
});
t('short words are never swapped, only noted', () => {
  const s = base(); s.head = 'Modo plan for Gill'; s.hook = s.head;
  const r = run(s, { headlines: ['Modi plan for Gill - NDTV'], headline_sources: [] }, { title: 'x' });
  assert.ok(r.g.ok); assert.ok(/^Modo/.test(r.s.head));
});
t('ordinary words are never swapped, only names (Shares / Shared)', () => {
  const s = base(); s.head = 'Shares of Tata Motors rise 5%'; s.hook = s.head;
  const r = run(s, { headlines: ['Shared mobility push lifts Tata Motors - Mint'], headline_sources: [] }, { title: 'x' });
  assert.ok(/^Shares/.test(r.s.head), r.s.head);
});
t('loaded English question in sensitive news becomes a neutral English question', () => {
  const s = base(); s.head = 'Court orders FIR against a leader'; s.hook = s.head; s.q = 'Is this a conspiracy against him?';
  const r = run(s, { headlines: ['Court orders FIR against leader'], headline_sources: [] }, { title: 'x' });
  assert.strictEqual(r.s.q, 'What do you think about this news?');
});
t('English post is not marked as too much English, and needs no Hindi headline', () => {
  const s = base(); s.head = 'Sheikh Hasina party calls nationwide strike on Monday'; s.hook = s.head;
  s.caption_context = 'The party says the strike is against the new election rules announced by the interim government this week in Dhaka.';
  const r = run(s, { headlines: ['Sheikh Hasina party calls nationwide strike on Monday'], headline_sources: [] }, { title: 'x' });
  assert.ok(!/अंग्रेज़ी|head_hi/.test(r.g.warnings.join(' ')), JSON.stringify(r.g.warnings));
});
t('English caption labels and hashtag', () => {
  const s = base(); s.head = 'ISRO launches new satellite'; s.hook = s.head;
  const c = ev('buildSingleCaption_')(s);
  assert.ok(!/[\u0900-\u097f]/.test(c), c); assert.ok(/#LatestNews/.test(c), c);
});
t('English cards end with "." and no Hindi "।" is left anywhere', () => {
  const raw = { lang: 'en', head: 'ISRO launches new satellite', head_marked: '[[ISRO]] launches new satellite', sub: 'A big day।',
    pill: 'Space', background_title: 'What happened?', background: ['ISRO built it in 3 years।', 'It weighs 2 tonnes'],
    shock: 'It cost Rs 500 crore', news_title: 'What next?', news: ['Launch is set for Monday.', 'Tests begin today। More soon'],
    q: 'Would you watch it?', hook: 'ISRO has a new satellite।', caption_context: 'Context।', caption_shock: 'Big detail',
    caption_question: 'What do you think?', sources: ['The Hindu'], hashtags: ['ISRO'], slug: 'isro', kind: 'news' };
  const s = ev('normaliseStory_')(raw);
  assert.strictEqual(JSON.stringify(s.background), JSON.stringify(['ISRO built it in 3 years.', 'It weighs 2 tonnes.']));
  assert.strictEqual(s.shock, 'It cost Rs 500 crore.');
  assert.strictEqual(JSON.stringify(s.news), JSON.stringify(['Launch is set for Monday.', 'Tests begin today. More soon.']));
  const c = ev('buildSingleCaption_')(s) + ev('buildCaption_')(s);
  assert.ok(!/।/.test(JSON.stringify(s) + c), c);
  assert.ok(!/HindiNews/.test(c), c);
  assert.ok(/ending with a full stop/.test(ev('langStyleRules_')(true, 'en')));
  const hi = ev('normaliseStory_')(Object.assign({}, raw, { lang: 'hi', background: ['यह हुआ'] }));
  assert.strictEqual(hi.background[0], 'यह हुआ।');
});
t('English caption: no "।" even from an old saved story, and #LatestNews is always there', () => {
  const s = { kind: 'news', lang: 'en', head: 'Tel Aviv protest grows', hook: 'Thousands march in Tel Aviv।',
    caption_context: 'Protesters gathered on Saturday।', caption_shock: 'It is the biggest yet।', news_title: 'What next?',
    news: ['Police closed roads।', 'Leaders spoke at the rally।', 'More marches are planned।', 'Talks continue।'],
    sources: ['The Hindu', 'Reuters'], photo_credits: ['A / Wikimedia Commons'], q: 'What do you think?',
    hashtags: ['politics', 'Israel', 'protest'], caption_question: 'What do you think?' };
  [ev('buildSingleCaption_')(s), ev('buildCaption_')(s)].forEach(c => {
    assert.ok(!/।/.test(c), c);
    assert.ok(/• Police closed roads\./.test(c) || /Protesters gathered on Saturday\./.test(c), c);
    assert.ok(/#politics #Israel #protest #LatestNews$/.test(c.trim()), c);
  });
  const hi = Object.assign({}, s, { lang: 'hi', news: ['पुलिस ने सड़कें बंद कीं।'] });
  const ch = ev('buildSingleCaption_')(hi);
  assert.ok(/बंद कीं।/.test(ch) && /#HindiNews$/.test(ch.trim()), ch);
  assert.strictEqual(ev('captionStop_')('Wait...', 'en'), 'Wait...');
});
const research = titles => ({ headline_sources: titles.map(t => ({ title: t, source: 'NDTV' })) });
const vq = (w, titles) => ev('verifiedQuote_')(w, research(titles), 'en');
t('English quote: exact words in quotation marks, with the speaker named in the same headline', () => {
  const q = vq({ quote: 'We will not back down from this fight', quote_by: 'Rahul Gandhi', quote_by_en: 'Rahul Gandhi' },
    ["'We will not back down from this fight': Rahul Gandhi at Delhi rally - NDTV"]);
  assert.ok(q && q.text === 'We will not back down from this fight' && q.byEn === 'Rahul Gandhi', JSON.stringify(q));
  const q2 = vq({ quote: "India won't bow to pressure from anyone", quote_by: 'S Jaishankar', quote_by_en: 'S Jaishankar' },
    ["\u2018India won\u2019t bow to pressure from anyone\u2019, says Jaishankar - The Hindu"]);
  assert.ok(q2 && /won.t bow/.test(q2.text), JSON.stringify(q2));
  const q3 = vq({ quote: 'This is the biggest protest in our history', quote_by: 'Yair Lapid' },
    ['Yair Lapid says \u201cThis is the biggest protest in our history\u201d - Reuters']);
  assert.ok(q3 && q3.byEn === 'Yair Lapid', JSON.stringify(q3));
});
t('English quote: the words always come from the headline, never from the writer', () => {
  const q = vq({ quote: 'We will not back down from the fight', quote_by: 'Rahul Gandhi' },
    ["'We will not back down from this fight': Rahul Gandhi at Delhi rally - NDTV"]);
  assert.strictEqual(q.text, 'We will not back down from this fight');
  const two = ["'We will not back down from this fight': Rahul Gandhi at Delhi rally - NDTV",
    "Rahul Gandhi says 'the people of India are with us' - The Hindu"];
  assert.strictEqual(vq({ quote: 'The people of India are with us', quote_by: 'Rahul Gandhi' }, two).text, 'the people of India are with us');
  assert.strictEqual(vq({ quote: 'Something he never said at all', quote_by: 'Rahul Gandhi' }, two), null);
});
t('English quote: never guessed when the writer gives no quote or speaker; real headlines work', () => {
  assert.strictEqual(vq({ quote: '', quote_by: '' }, ["'Only those 20 players': Shubman Gill reveals India's ODI World Cup plan - TOI"]), null);
  const real = [["'Only those 20 players': Shubman Gill reveals India's ODI World Cup plan - The Times of India", 'Shubman Gill', 'Only those 20 players'],
    ["'I'm in love with my team' - Hansi Flick hails Barcelona after Real Sociedad win - Barca Blaugranes", 'Hansi Flick', "I'm in love with my team"]];
  real.forEach(([t, who, words]) => {
    const q = vq({ quote: words, quote_by: who, quote_by_en: who }, [t]);
    assert.ok(q && q.by === who && q.text === words, JSON.stringify(q));
  });
});
t('English quote: no card when the headline names the person spoken about, or for an insult', () => {
  [["'Worst captain India ever had': Rohit Sharma slammed by former selector - NDTV", 'Worst captain India ever had', 'Rohit Sharma'],
    ["'He should retire right now': Virat Kohli gets blunt advice from Australia great - Cricinfo", 'He should retire right now', 'Virat Kohli'],
    ["'You have failed the country': Rahul Gandhi attacked by BJP spokesperson - The Hindu", 'You have failed the country', 'Rahul Gandhi'],
    ["'You are a shameless liar and thief': Rahul Gandhi hits out at minister - NDTV", 'You are a shameless liar and thief', 'Rahul Gandhi']]
    .forEach(([t, words, who]) => assert.strictEqual(vq({ quote: words, quote_by: who, quote_by_en: who }, [t]), null, t));
});
t('English quote: no card for an unnamed speaker or a Hindi headline', () => {
  assert.strictEqual(vq({ quote: 'We will not back down from this fight', quote_by: 'Rahul Gandhi' },
    ["'We will not back down from this fight': Opposition at Delhi rally - NDTV"]), null);
  assert.strictEqual(vq({ quote: 'हम इस लड़ाई से पीछे नहीं हटेंगे', quote_by: 'राहुल गांधी' },
    ["'हम इस लड़ाई से पीछे नहीं हटेंगे': राहुल गांधी - Aaj Tak"]), null);
  assert.strictEqual(vq({ quote: 'short words', quote_by: 'Rahul Gandhi' }, ["'short words': Rahul Gandhi"]), null);
});
t('Hindi quotes still work as before', () => {
  const q = ev('verifiedQuote_')({ quote: 'हम इस लड़ाई से पीछे नहीं हटेंगे', quote_by: 'राहुल गांधी', quote_by_en: 'Rahul Gandhi' },
    research(["'हम इस लड़ाई से पीछे नहीं हटेंगे': राहुल गांधी बोले - Aaj Tak"]), 'hi');
  assert.ok(q && q.byEn === 'Rahul Gandhi', JSON.stringify(q));
});
t('every quote becomes a card (no gap), and a quote card is one image, not a reel', () => {
  assert.strictEqual(ev('CFG.NEWS_QUOTE_GAP'), 0);
  assert.strictEqual(JSON.stringify(ev('newsPlan_')({ style: 'quote', story: {} })), '["quote"]');
  assert.ok(ev('quoteLang_')('en') && ev('quoteLang_')('hi') && !ev('quoteLang_')('ta'));
});
t('quotes only: on, and only stories whose headlines quote someone are tried (no AI call)', () => {
  assert.strictEqual(ev('CFG.NEWS_QUOTES_ONLY'), true);
  const has = ev('storyHasQuote_');
  assert.ok(has({ title: "'We will not back down from this fight': Rahul Gandhi - NDTV", news: [] }));
  assert.ok(has({ title: 'Mine blast toll rises to 50 - Reuters', news: [{ title: 'Minister says \u201cWe will find who is responsible\u201d - The Hindu' }] }));
  assert.ok(!has({ title: "India's 'Mission Shakti' launch - Mint", news: [] }));
  assert.ok(!has({ title: 'Mine blast toll rises to 50 - Reuters', news: [{ title: "Rescue teams reach India's biggest mine" }] }));
});
t('English slide text uses the measured Noto Sans widths', () => {
  ev("RENDER_LANG_ = 'en'");
  const w = ev('textEm_')('What happened?', 800); ev("RENDER_LANG_ = 'hi'");
  const old = ev('textEm_')('What happened?', 800);
  assert.ok(w > old, w + ' ' + old);
});
t('the person the words were said to or about is never the speaker, even when the AI names them', () => {
  const vq = (title, by) => ev('verifiedQuote_')({ quote: title.match(/'(.+?)'/)[1], quote_by: by, quote_by_en: by },
    { headline_sources: [{ title: title, source: 'NDTV' }] }, 'en');
  assert.strictEqual(vq("'He is finished as a batter': Gavaskar on Virat Kohli - NDTV", 'Virat Kohli'), null);
  assert.strictEqual(vq("'You should step down now': Kharge tells Narendra Modi - NDTV", 'Narendra Modi'), null);
  assert.ok(vq("'He is finished as a batter': Sunil Gavaskar on Virat Kohli - NDTV", 'Sunil Gavaskar'));
  assert.ok(vq("'You should step down now': Mallikarjun Kharge tells Narendra Modi - NDTV", 'Mallikarjun Kharge'));
  assert.ok(vq("'He is the best in the world': Ricky Ponting hails Jasprit Bumrah - ICC", 'Ricky Ponting'));
  assert.strictEqual(vq("'He is the best in the world': Ricky Ponting hails Jasprit Bumrah - ICC", 'Jasprit Bumrah'), null);
  assert.ok(vq("'Only those 20 players will go': Shubman Gill reveals India's World Cup plan - TOI", 'Shubman Gill'));
  assert.ok(vq("'We have to keep fighting always': says PM Narendra Modi - ANI", 'Narendra Modi'));
});
t('a card only when the name stands where the speaker stands (laptop review cases)', () => {
  const vq = (title, by) => ev('verifiedQuote_')({ quote: title.match(/'(.+?)'/)[1], quote_by: by, quote_by_en: by },
    { headline_sources: [{ title: title, source: 'NDTV' }] }, 'en');
  assert.strictEqual(vq("'He is finished as a batter': Gavaskar on captain Rohit Sharma - NDTV", 'Rohit Sharma'), null);
  assert.strictEqual(vq("'He is finished as a batter': Gavaskar criticises Virat Kohli - NDTV", 'Virat Kohli'), null);
  assert.strictEqual(vq("'You should step down now': Kharge tells PM Narendra Modi - NDTV", 'Narendra Modi'), null);
  assert.strictEqual(vq("'He is the best in the world': Ponting hails India pacer Jasprit Bumrah - ICC", 'Jasprit Bumrah'), null);
  assert.ok(vq("'He is the best in the world': Australia great Ricky Ponting hails Jasprit Bumrah - ICC", 'Ricky Ponting'));
  assert.ok(vq("'We will win the series': India pacer Jasprit Bumrah ahead of Perth Test - ICC", 'Jasprit Bumrah'));
  assert.ok(vq("Hansi Flick says 'we have to keep fighting always' - Marca", 'Hansi Flick'));
  assert.ok(vq("\u2018I\u2019m in love with my team\u2019 - Hansi Flick hails Barcelona after Real Sociedad win - Barca Blaugranes".replace(/\u2018|\u2019(?= -)/g, "'"), 'Hansi Flick'));
});
t('after the name: only the end of the headline or a word of speaking (laptop review of 412e14d)', () => {
  const vq = (title, by) => ev('verifiedQuote_')({ quote: title.match(/'(.+?)'(?!s)/)[1], quote_by: by, quote_by_en: by },
    { headline_sources: [{ title: title, source: 'NDTV' }] }, 'en');
  assert.strictEqual(vq("'He must quit now': Rahul Gandhi under fire from BJP - NDTV", 'Rahul Gandhi'), null);
  assert.strictEqual(vq("'He must quit now': Rohit Sharma dropped as captain - NDTV", 'Rohit Sharma'), null);
  assert.strictEqual(vq("'He is finished as a batter': Virat Kohli's critic speaks out - NDTV", 'Virat Kohli'), null);
  assert.strictEqual(vq("Gavaskar says 'he is finished as a batter' about Virat Kohli - NDTV", 'Virat Kohli'), null);
  assert.strictEqual(vq("Virat Kohli told 'you should retire right now' by Gavaskar - NDTV", 'Virat Kohli'), null);
  assert.ok(vq("PM Narendra Modi says 'India will never bow down' - ANI", 'Narendra Modi'));
  assert.ok(vq("'We will win the series': India captain Shubman Gill - TOI", 'Shubman Gill'));
  assert.ok(vq("'AI will change every job': Google CEO Sundar Pichai on future - Mint", 'Sundar Pichai'));
  assert.ok(vq("'We will not back down from this fight': Rahul Gandhi at Delhi rally - NDTV", 'Rahul Gandhi'));
});
console.log(n + ' English tests pass');
