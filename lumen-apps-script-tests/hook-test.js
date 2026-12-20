// Loads the real Apps Script files into a sandbox and runs the gate hook on sample stories.
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const dir = process.argv[2];
const ctx = { console, Date, JSON, Math, String, Array, Object, Number, RegExp, Boolean, Error,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  Utilities: { formatDate: () => '' }, CacheService: { getScriptCache: () => ({ get: () => null }) } };
vm.createContext(ctx);
['Config.js', 'NewsLang.js', 'Writer.js', 'QualityGate.js', 'QualityGateHook.js'].forEach(f =>
  vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }));
vm.runInContext('var __recent = []; logRows_ = function () { return __recent; }; unique_ = function (a) { return Array.from(new Set(a)); };', ctx);
vm.runInContext('CFG.QG_FIX_ONLY = false;', ctx); // the stop tests below; fix-only tests at the end
const run = (story, research, pick) => vm.runInContext('(function(s,r,p){var f=qualityGateFix_(s,r); s.caption=buildSingleCaption_(s); var g=qualityGateReview_(s,r,p); return {f:f,g:g,s:s};})', ctx)(story, research, pick);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
const base = () => ({ kind: 'news', head: '', hook: '', caption_context: 'संदर्भ', news_title: 'आगे क्या?', news: ['पहला तथ्य'],
  sources: ['AajTak', 'BBC Hindi'], photo_credits: ['Someone / Wikimedia Commons / CC BY-SA 4.0'], q: 'आपकी राय?', hashtags: ['HindiNews'] });

t('clean story goes through', () => {
  const s = base(); s.head = 'ISRO ने नया उपग्रह लॉन्च किया'; s.hook = s.head;
  const r = run(s, { headlines: ['ISRO ने नया उपग्रह लॉन्च किया'], headline_sources: [] }, { title: s.head });
  assert.ok(r.g.ok, JSON.stringify(r.g.reasons));
});
t('known wrong name fixed on slide fields and caption', () => {
  const s = base(); s.head = 'शोभा अख़्तर ने विराट से अपील की'; s.hook = s.head; s.news = ['शोभा अख़्तर ने कहा...'];
  const r = run(s, { headlines: ['शोएब अख़्तर ने विराट से अपील की'], headline_sources: [] }, { title: 'x' });
  assert.ok(r.g.ok, JSON.stringify(r.g.reasons));
  assert.ok(r.s.head.indexOf('शोएब') === 0 && r.s.news[0].indexOf('शोएब') === 0 && r.s.caption.indexOf('शोभा') === -1);
});
t('garbled name not in Google headlines -> not posted', () => {
  const s = base(); s.head = 'नेतनयाहू ने रैली की योजना बनाई'; s.hook = s.head;
  const r = run(s, { headlines: ['नेतन्याहू ने चुनाव हारने के बाद रैली की योजना बनाई'], headline_sources: [] }, { title: 'x' });
  assert.ok(!r.g.ok); assert.ok(/नेतन्याहू/.test(r.g.reasons.join(' ')), JSON.stringify(r.g.reasons));
});
t('vague sources replaced by Google News outlets', () => {
  const s = base(); s.head = 'भारत ने श्रीलंका को हराया'; s.hook = s.head; s.sources = ['Sports Reports'];
  const r = run(s, { headlines: [s.head], headline_sources: [{ source: 'AajTak' }, { source: 'Jagran' }] }, { title: s.head });
  assert.ok(r.g.ok, JSON.stringify(r.g.reasons)); assert.ok(/स्रोत: AajTak, Jagran/.test(r.s.caption));
});
t('political news posts (hold off by default), loaded question neutral', () => {
  const s = base(); s.head = 'अदालत ने सोनिया गांधी के खिलाफ FIR का आदेश दिया'; s.hook = s.head;
  s.news_title = 'क्या यह राजनीतिक उत्पीड़न है?'; s.q = 'क्या यह राजनीतिक उत्पीड़न है?';
  const r = run(s, { headlines: [s.head], headline_sources: [] }, { title: s.head });
  assert.ok(r.g.ok, JSON.stringify(r.g.reasons)); assert.ok(r.s.caption.indexOf('उत्पीड़न') === -1);
});
t('repeat within 48 h -> not posted', () => {
  vm.runInContext("__recent = [{ time: new Date(Date.now() - 2*3600000), status: 'posted', head: 'PSL टीम ने Kohli को 461 करोड़ का ऑफर दिया', story: '' }];", ctx);
  const s = base(); s.head = 'PSL मालिकों ने कोहली को 450 करोड़ की पेशकश की'; s.hook = s.head;
  const r = run(s, { headlines: [s.head], headline_sources: [] }, { title: s.head });
  vm.runInContext('__recent = [];', ctx);
  assert.ok(!r.g.ok && /दोहराव/.test(r.g.reasons.join(' ')));
});
t('wrong photo credit -> not posted', () => {
  const s = base(); s.head = 'Virat Kohli ICC ODI रैंकिंग में No.2 पर पहुंचे'; s.hook = s.head;
  s.photo_credits = ['International Color Consortium / Wikimedia Commons'];
  const r = run(s, { headlines: [s.head], headline_sources: [] }, { title: s.head });
  assert.ok(!r.g.ok);
});
t('gate off = unchanged', () => {
  vm.runInContext('CFG.QUALITY_GATE_ON = false;', ctx);
  const s = base(); s.head = 'शोभा अख़्तर ने अपील की'; s.hook = s.head;
  const r = run(s, { headlines: [], headline_sources: [] }, { title: 'x' });
  vm.runInContext('CFG.QUALITY_GATE_ON = true;', ctx);
  assert.ok(r.g.ok && r.s.head.indexOf('शोभा') === 0);
});
t('fix only: a post the gate would stop still goes, with the reason noted', () => {
  vm.runInContext('CFG.QG_FIX_ONLY = true;', ctx);
  const s = base(); s.head = 'नेतनयाहू ने रैली की योजना बनाई'; s.hook = s.head; s.photo_credits = ['International Color Consortium / Wikimedia Commons'];
  const r = run(s, { headlines: ['नेतन्याहू ने चुनाव हारने के बाद रैली की योजना बनाई'], headline_sources: [] }, { title: 'x' });
  const note = vm.runInContext('qualityGateNote_', ctx)(r.f.concat(r.g.fixes), r.g.warnings);
  vm.runInContext('CFG.QG_FIX_ONLY = false;', ctx);
  assert.ok(r.g.ok); assert.ok(/would stop \(HOLD\)/.test(note) && /Color Consortium/.test(note), note);
  // the garbled name took the Google News spelling everywhere
  assert.ok(r.s.head.indexOf('नेतन्याहू') === 0 && r.s.caption.indexOf('नेतनयाहू') === -1 && /Google News की spelling/.test(note), note);
});
t('fix only: fixes still happen', () => {
  vm.runInContext('CFG.QG_FIX_ONLY = true;', ctx);
  const s = base(); s.head = 'शोभा अख़्तर ने विराट से अपील की'; s.hook = s.head;
  const r = run(s, { headlines: ['शोएब अख़्तर ने विराट से अपील की'], headline_sources: [] }, { title: 'x' });
  vm.runInContext('CFG.QG_FIX_ONLY = false;', ctx);
  assert.ok(r.g.ok && r.s.head.indexOf('शोएब') === 0 && r.s.caption.indexOf('शोभा') === -1);
});
t('fix only: an ordinary word is never swapped for a similar one', () => {
  vm.runInContext('CFG.QG_FIX_ONLY = true;', ctx);
  [['भारत ने पाकिस्तान को हराया', 'टीम से हटाया गया कप्तान, भारत बनाम पाकिस्तान'], ['अदालत ने फैसला पलटा', 'फैसला पलटना मुश्किल, अदालत'],
    ['मोटी रकम का खुलासा', 'मोदी ने रकम पर कहा']].forEach(([head, source]) => {
    const s = base(); s.head = head; s.hook = head;
    const r = run(s, { headlines: [source], headline_sources: [] }, { title: 'x' });
    assert.ok(r.g.ok && r.s.head === head, r.s.head);
  });
  vm.runInContext('CFG.QG_FIX_ONLY = false;', ctx);
});
console.log(n + ' hook tests pass');
