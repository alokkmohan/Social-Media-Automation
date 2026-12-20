// Format (reel/photo/album) and language choice, with the real Apps Script files in a sandbox.
// node lumen-apps-script-tests/format-language-test.js lumen-apps-script
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const dir = process.argv[2];
const ctx = { console, Date, JSON, Math, String, Array, Object, Number, RegExp, Boolean, Error,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
  Utilities: { formatDate: () => '' }, CacheService: { getScriptCache: () => ({ get: () => null }) } };
vm.createContext(ctx);
['Config.js', 'NewsLang.js', 'Writer.js', 'Render.js', 'NewsStyles.js', 'QualityGate.js', 'QualityGateHook.js'].forEach(f =>
  vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }));
vm.runInContext('var __recent = []; logRows_ = function () { return __recent; }; unique_ = function (a) { return Array.from(new Set(a)); }; nowIst_ = function () { return "202612200100"; };', ctx);
const ev = code => vm.runInContext(code, ctx);
ev("CFG.NEWS_LANG_MODE = 'auto';"); // these tests check the state-language rule (English-only mode: english-test.js)
ev('CFG.QG_FIX_ONLY = false;'); // the gate tests below check what it would stop
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
const lang = (title, others) => ev('newsLanguageFor_')(title, others || []);

t('national news stays Hindi', () => {
  assert.strictEqual(lang('अहमदाबाद में भारत और श्रीलंका के बीच होने वाला है सीरीज का निर्णायक मैच').lang, 'hi');
  assert.strictEqual(lang('PM मोदी ने चार देशों की यात्रा पूरी की, तीन समझौते किए').lang, 'hi');
  assert.strictEqual(lang('अहमदाबाद को 2030 Commonwealth Games की मेज़बानी मिली').lang, 'hi');
  assert.strictEqual(lang('अदालत ने सोनिया गांधी के खिलाफ FIR का आदेश दिया').lang, 'hi');
});
t('international news in English', () => {
  assert.strictEqual(lang('नेतन्याहू ने चुनाव हारकर रैली की योजना बनाई').lang, 'en');
  assert.strictEqual(lang('अमेरिकी कांग्रेस ने ट्रम्प के वीटो को ओवरराइड किया').lang, 'en');
  assert.strictEqual(lang('ट्रंप का दावा: भारत-अमेरिका के बीच trade deals लंबित').lang, 'hi'); // India in it
});
t('state news in the state language', () => {
  assert.strictEqual(lang('बंगाल में एक खान में विस्फोट हुआ, 18 लोग मारे गए').lang, 'bn');
  assert.strictEqual(lang('पुणे के शौचालय में नवजात शिशु को छोड़ दिया गया').lang, 'mr');
  assert.strictEqual(lang('चेन्नई में भारी बारिश, स्कूल बंद').lang, 'ta');
  assert.strictEqual(lang('केरल में नाव पलटी', ['वायनाड में राहत कार्य']).lang, 'ml');
  assert.strictEqual(lang('मुख्यमंत्री ने महिला लाभ योजना लॉन्च की', ['यूपी में कमल योजना']).lang, 'hi');
});
t('one mention in another outlet is not enough for a state', () => {
  assert.strictEqual(lang('बाघ ने गांव में हमला किया', ['कर्नाटक के गांव में बाघ']).lang, 'hi');
  assert.strictEqual(lang('बाघ ने गांव में हमला किया', ['कर्नाटक के गांव में बाघ', 'मैसूर में बाघ का हमला']).lang, 'kn');
});
t('NEWS_LANG_MODE hindi switches it off', () => {
  ev("CFG.NEWS_LANG_MODE = 'hindi'");
  assert.strictEqual(lang('चेन्नई में भारी बारिश, स्कूल बंद').lang, 'hi');
  ev("CFG.NEWS_LANG_MODE = 'auto'");
});
const style = s => ev('decideNewsStyle_')(s);
t('format: short update -> photo, story -> reel, list -> album', () => {
  assert.strictEqual(style({ head: 'x', background: [], news: ['एक तथ्य।'] }).style, 'photo');
  assert.strictEqual(style({ head: 'x', background: ['क।'], news: ['ख।', 'ग।'] }).style, 'reel');
  assert.strictEqual(style({ head: 'IPL नीलामी: सबसे महंगे 5 खिलाड़ी', background: [], news: ['पथिराना ₹28 करोड़।', 'बेकर ₹24 करोड़।', 'जून ₹19.75 करोड़।', 'यशवंत ₹15.25 करोड़।'] }).style, 'album');
  assert.strictEqual(style({ head: 'संसद में हंगामा', background: ['क।', 'ख।'], news: ['ग।', 'घ।'] }).style, 'reel');
});
t('Tamil text gets a real width on the slides', () => {
  const ta = ev('textEm_')('சென்னையில் கனமழை', 500), hi = ev('textEm_')('चेन्नई में भारी', 500);
  assert.ok(ta > 4 && hi > 4, `${ta} ${hi}`);
});
t('labels and fonts follow the language', () => {
  assert.strictEqual(ev("L_('latest', 'ta')"), 'சமீபத்திய செய்தி');
  assert.strictEqual(ev("L_('latest', 'xx')"), 'ताज़ा ख़बर');
  assert.strictEqual(ev("langFont_('bn')"), 'Noto Sans Bengali');
  ev("RENDER_LANG_ = 'hi'");
});
t('Marathi keeps its spelling (no Hindi nukta), language kept on the story', () => {
  const s = ev('normaliseStory_')({ lang: 'mr', head: 'पुण्यात फोन जास्त महाग झाले, पुढे काय होणार? याची माहिती जाणून घ्या', news: ['फोन महाग।'], head_hi: 'पुणे में फोन महंगे' });
  assert.strictEqual(s.lang, 'mr'); assert.ok(s.head.indexOf('फोन') >= 0); assert.ok(s.head_hi.indexOf('फ़ोन') >= 0);
});
t('script check: a Tamil post written in Hindi is rejected', () => {
  const st = ev('normaliseStory_')({ lang: 'ta', head: 'चेन्नई में भारी बारिश से स्कूल बंद, आगे क्या होगा इसकी जानकारी?', head_marked: 'चेन्नई में भारी बारिश से स्कूल बंद, आगे क्या होगा इसकी जानकारी?',
    news: ['बारिश।'], pill: 'मौसम', sub: 'स्कूल बंद', background_title: 'क्या हुआ?', background: ['बारिश।'], shock: 'बहुत बारिश।',
    news_title: 'आगे?', q: 'राय?', hook: 'बारिश', caption_context: 'क', caption_shock: 'ख', caption_question: 'ग?', sources: ['A', 'B'], hashtags: ['Rain'] });
  assert.ok(ev('checkStory_')(st, true).some(p => /must be in Tamil/.test(p)));
});
t('caption labels in the language', () => {
  const cap = ev('buildSingleCaption_')({ lang: 'ta', kind: 'news', hook: 'h', news: ['n'], news_title: 'q?', sources: ['Dinamalar', 'The Hindu'], photo_credits: ['X / Wikimedia Commons'], hashtags: ['Chennai'] });
  assert.ok(/ஆதாரம்: Dinamalar, The Hindu/.test(cap) && /படம்: X/.test(cap) && /#TamilNews/.test(cap), cap);
});
t('English writer rules replace the Hindi language line', () => {
  const r = ev("langStyleRules_(true, 'en')");
  assert.ok(/simple everyday English/.test(r) && /head_hi/.test(r) && !/Simple everyday Hindi in Devanagari/.test(r));
  assert.ok(/Simple everyday Hindi in Devanagari/.test(ev("langStyleRules_(true, 'hi')")));
});
const gate = (story, heads) => ev('(function(s,h){qualityGateFix_(s,{headlines:h,headline_sources:[]}); s.caption=buildSingleCaption_(s); return qualityGateReview_(s,{headlines:h},{title:h[0]});})')(story, heads);
const base = () => ({ kind: 'news', lang: 'en', hook: 'h', news: ['n'], news_title: 'q?', sources: ['Reuters', 'BBC'], photo_credits: [], q: 'q?', hashtags: ['World'] });
t('gate: English post needs its Hindi headline', () => {
  const s = base(); s.head = 'Netanyahu plans a rally after losing the election';
  assert.ok(!gate(s, ['नेतन्याहू ने चुनाव हारकर रैली की योजना बनाई']).ok);
});
t('gate: Hindi headline of an English post is checked for names', () => {
  const s = base(); s.head = 'Netanyahu plans a rally after losing the election'; s.head_hi = 'नेतनयाहू ने रैली की योजना बनाई';
  assert.ok(!gate(s, ['नेतन्याहू ने चुनाव हारकर रैली की योजना बनाई']).ok);
  const s2 = base(); s2.head = s.head; s2.head_hi = 'नेतन्याहू ने चुनाव हारकर रैली की योजना बनाई';
  const g = gate(s2, ['नेतन्याहू ने चुनाव हारकर रैली की योजना बनाई']); assert.ok(g.ok, JSON.stringify(g.reasons));
});
console.log(n + ' format/language tests pass');

// The 47 real headlines of 16-19 Dec: which language each would get.
const posts = JSON.parse(fs.readFileSync(path.join(__dirname, 'autonews-posts-dec16-19.json'), 'utf8'));
const count = {};
posts.forEach(p => {
  const fixed = ev('QG.fixText')(p.headline).text;
  const r = lang(fixed.slice(0, 160));
  count[r.lang] = (count[r.lang] || 0) + 1;
  if (r.lang !== 'hi') console.log(`  ${r.lang}  ${fixed.slice(0, 70)}  (${r.why})`);
});
console.log('47 posts by language:', JSON.stringify(count));
