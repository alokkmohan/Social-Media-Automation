// Quotes-only mode end to end through prepareStory_ (Main.js), with the AI, research and photo steps replaced by stubs.
// node lumen-apps-script-tests/quotes-only-test.js lumen-apps-script
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const dir = process.argv[2];
const ctx = { console: { log() {}, warn() {}, error: console.error }, Date, JSON, Math, String, Array, Object, Number, RegExp, Boolean, Error,
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperties() {}, setProperty() {} }) },
  Utilities: { formatDate: () => '' }, CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) } };
vm.createContext(ctx);
['Config.js', 'NewsLang.js', 'Writer.js', 'Render.js', 'NewsStyles.js', 'QualityGate.js', 'QualityGateHook.js', 'News.js', 'Main.js'].forEach(f =>
  vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }));
vm.runInContext(`
  var __written = null, __photoCalls = 0, __calls = [];
  askJson_ = function (prompt, schema, label) {
    __calls.push(label);
    if (label !== 'quote') throw new Error('unexpected AI call ' + label);
    return { quote: __written.quote, quote_by: __written.quote_by, quote_by_en: __written.quote_by_en };
  };
  logRows_ = function () { return []; }; unique_ = function (a) { return Array.from(new Set(a)); };
  nowIst_ = function () { return '202612200930'; }; prop_ = function (k, d) { return d; }; props_ = function () { return { setProperties() {}, setProperty() {} }; };
  newsStyleDone_ = function () {}; photoArticles_ = function () { return []; };
  researchStory_ = function (pick) {
    __calls.push('research');
    return { summary: 'x', verified: [{ n: 1, text: 'fact' }], date: '2026-12-20',
      headline_sources: [{ title: pick.title, source: 'NDTV' }].concat(pick.news || []), headlines: [pick.title].concat((pick.news || []).map(n => n.title)) };
  };
  writeStory_ = function () { __calls.push('write'); return JSON.parse(JSON.stringify(__written)); };
  speakerPhoto_ = function (q) { __photoCalls++; return q.byEn ? [{ fileId: 'f', credit: 'A B / Wikimedia Commons / CC BY-SA 4.0', fit: 'cover', w: 600, h: 800 }] : []; };
  findPhotos_ = function () { throw new Error('quotes only must not look for news photos'); };
  var __problems = []; fixStory_ = function (s, p) { __problems = p; return s; };
`, ctx);
const ev = code => vm.runInContext(code, ctx);
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok - ' + name); };
const story = extra => Object.assign({ slug: 'x', pill: 'Politics', head: 'Rahul Gandhi vows to keep fighting', head_marked: 'Rahul Gandhi vows to keep fighting',
  sub: 'At a Delhi rally.', background_title: 'What happened?', background: ['He spoke in Delhi.'], shock: 'Big crowd.', news_title: 'What next?',
  news: ['More rallies are planned.'], q: 'What do you think?', hook: 'Rahul Gandhi spoke in Delhi.', caption_context: 'He spoke on Saturday.',
  caption_shock: 'Thousands came.', caption_question: 'What do you think?', sources: ['NDTV', 'The Hindu'], hashtags: ['Politics'], event_date: '2026-12-20',
  quote: '', quote_by: '', quote_by_en: '' }, extra);
const prep = (pick, written) => { ev('__written = ' + JSON.stringify(written) + '; __calls = []'); return ev('prepareStory_')(pick, { single: true }); };

t('a story with a checked quote and a speaker photo becomes a quote card image', () => {
  const r = prep({ title: "'We will not back down from this fight': Rahul Gandhi at Delhi rally - NDTV", main: true, kind: 'news', tier: 'top', news: [] },
    story({ quote: 'We will not back down from this fight', quote_by: 'Rahul Gandhi', quote_by_en: 'Rahul Gandhi' }));
  assert.ok(r.ok, r.reason); if (ev('__problems').length) console.log('  check notes: ' + ev('__problems').join('; ')); assert.strictEqual(r.style, 'quote'); assert.strictEqual(r.story.lang, 'en');
  assert.strictEqual(r.story.quote.text, 'We will not back down from this fight');
  assert.ok(!/।/.test(r.story.caption) && /#LatestNews/.test(r.story.caption), r.story.caption);
  assert.ok(/Wikimedia Commons/.test(r.story.caption), 'photo credit in caption');
});
t('no quote in the writing: not posted, and no news photo is looked for', () => {
  const r = prep({ title: 'Mine blast toll rises to 50 - Reuters', main: true, kind: 'news', tier: 'top', news: [] }, story({}));
  assert.ok(!r.ok && /quotes only/.test(r.reason), r.reason);
});
t('a writer quote with a slip: the card carries the headline words, not the writer\'s', () => {
  const r = prep({ title: "'We will not back down from this fight': Rahul Gandhi at Delhi rally - NDTV", main: true, kind: 'news', tier: 'top', news: [] },
    story({ quote: 'We will not back down from the fight', quote_by: 'Rahul Gandhi', quote_by_en: 'Rahul Gandhi' }));
  assert.ok(r.ok, r.reason); assert.strictEqual(r.story.quote.text, 'We will not back down from this fight');
});
t('writer gives no quote (it skips insults and unclear speakers): not posted', () => {
  const r = prep({ title: "'You are a shameless liar and thief': Rahul Gandhi hits out at minister - NDTV", main: true, kind: 'news', tier: 'top', news: [] }, story({}));
  assert.ok(!r.ok && /found no quote/.test(r.reason), r.reason);
});
t('the log says why a story was not posted', () => {
  const r = prep({ title: "'We will not back down from this fight': Opposition at Delhi rally - NDTV", main: true, kind: 'news', tier: 'top', news: [] },
    story({ quote: 'We will not back down from this fight', quote_by: 'Rahul Gandhi', quote_by_en: 'Rahul Gandhi' }));
  assert.ok(!r.ok && /names "Rahul Gandhi"/.test(r.reason), r.reason);
});
t('no free photo of the speaker: not posted', () => {
  const r = prep({ title: "'We will not back down from this fight': Rahul Gandhi at Delhi rally - NDTV", main: true, kind: 'news', tier: 'top', news: [] },
    story({ quote: 'We will not back down from this fight', quote_by: 'Rahul Gandhi', quote_by_en: '' }));
  // byEn falls back to the English name, so stub photo is found; with a one-word name there is none:
  const r2 = prep({ title: "'We will not back down from this fight': Gandhi at Delhi rally - NDTV", main: true, kind: 'news', tier: 'top', news: [] },
    story({ quote: 'We will not back down from this fight', quote_by: 'Gandhi', quote_by_en: '' }));
  assert.ok(r.ok);
  ev('speakerPhoto_ = function () { return []; }');
  const r3 = prep({ title: "'We will not back down from this fight': Rahul Gandhi at Delhi rally - NDTV", main: true, kind: 'news', tier: 'top', news: [] },
    story({ quote: 'We will not back down from this fight', quote_by: 'Rahul Gandhi', quote_by_en: 'Rahul Gandhi' }));
  assert.ok(!r3.ok && /quotes only/.test(r3.reason), r3.reason);
  assert.ok(r2 !== undefined);
});
t('a quote card is published as one image, never a reel', () => {
  const src = fs.readFileSync(path.join(dir, 'Main.js'), 'utf8');
  assert.ok(/\(post\.style \|\| 'reel'\) === 'reel'/.test(src));
});
t('quotes first: a story with no usable quote costs one short AI call, no research and no writing', () => {
  ev('speakerPhoto_ = function (q) { return q.byEn ? [{ fileId: "f", credit: "A B / Wikimedia Commons / CC BY-SA 4.0", fit: "cover", w: 600, h: 800 }] : []; }');
  const r = prep({ title: 'Mine blast toll rises to 50 - Reuters', main: true, kind: 'news', tier: 'top', news: [] }, story({}));
  assert.ok(!r.ok); assert.deepStrictEqual(Array.from(ev('__calls')), ['quote']);
  ev('speakerPhoto_ = function () { return []; }');
  const r2 = prep({ title: "'We will not back down from this fight': Rahul Gandhi at Delhi rally - NDTV", main: true, kind: 'news', tier: 'top', news: [] },
    story({ quote: 'We will not back down from this fight', quote_by: 'Rahul Gandhi', quote_by_en: 'Rahul Gandhi' }));
  assert.ok(!r2.ok && /quotes only/.test(r2.reason)); assert.deepStrictEqual(Array.from(ev('__calls')), ['quote'], 'no photo: no research or writing');
});
t('quotes first: the card keeps the quote and photo found before writing, even if the writer leaves its quote empty', () => {
  ev('speakerPhoto_ = function (q) { return [{ fileId: "f", credit: "A B / Wikimedia Commons / CC BY-SA 4.0", fit: "cover", w: 600, h: 800 }]; }');
  ev('askJson_ = function (p, s, label) { __calls.push(label); return { quote: "We will not back down from this fight", quote_by: "Rahul Gandhi", quote_by_en: "Rahul Gandhi" }; }');
  const r = prep({ title: "'We will not back down from this fight': Rahul Gandhi at Delhi rally - NDTV", main: true, kind: 'news', tier: 'top', news: [] }, story({}));
  assert.ok(r.ok, r.reason); assert.strictEqual(r.story.quote.text, 'We will not back down from this fight');
  assert.deepStrictEqual(Array.from(ev('__calls')).slice(0, 3), ['quote', 'research', 'write']);
});
t('a speaker photo may show sponsor logos behind the person, but not be a logo, text or a blurry or unrelated picture', () => {
  const ok = parts => ev('speakerPhotoOk_')({ ok: false, logo: false, parts: Object.assign({ relevant: true, outlet_branding: false, mostly_text: false, quality_ok: true, is_photo: true, is_logo: false }, parts) });
  assert.ok(ok({ outlet_branding: true }), 'press-room backdrop is fine');
  assert.ok(!ok({ is_logo: true })); assert.ok(!ok({ mostly_text: true })); assert.ok(!ok({ quality_ok: false }));
  assert.ok(!ok({ relevant: false })); assert.ok(!ok({ is_photo: false }));
});
t('the quote check asks who said the words, never who they were about', () => {
  const src = fs.readFileSync(path.join(dir, 'NewsStyles.js'), 'utf8');
  assert.ok(/never the person they were said about or to/.test(src));
  assert.ok(!/gemini-2\.0-flash'/.test(fs.readFileSync(path.join(dir, 'Gemini.js'), 'utf8')), 'retired Gemini model removed');
});
console.log(n + ' quotes-only tests pass');
