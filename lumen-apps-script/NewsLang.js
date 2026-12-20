/**
 * Language of a news post (user, 20 Dec 2026: "jo news jis rajya se judi ho uski bhasha me jaye, international news
 * english me"). No AI call: the state or country is read from the Google News headlines of the story.
 *   international (a foreign country or world body, and nothing about India)  -> English
 *   one state is the subject (its name, capital or a big city; no national marker in the main headline) -> its language
 *   everything else (national news, Hindi-belt states, unclear)  -> Hindi
 * CFG.NEWS_LANG_MODE: 'auto' (this), 'hindi' (every post in Hindi, as before) or 'english' (every post in English:
 * user, 20 Dec 2026, "groq hindi sahi se nahi likh sakta, ab keval english me news"; the news then comes from the
 * English Google News pages, CFG.MAIN_NEWS_FEEDS_EN).
 */

/** Languages the page can post in: name for the writer, script test, font on the slides, labels. */
const LANGS = {
  hi: { name: 'Hindi', script: /[\u0900-\u097f]/, font: 'Noto Sans Devanagari', tag: 'HindiNews' },
  en: { name: 'English', script: /[A-Za-z]/, font: 'Noto Sans', tag: 'LatestNews' },
  mr: { name: 'Marathi', script: /[\u0900-\u097f]/, font: 'Noto Sans Devanagari', tag: 'MarathiNews' },
  gu: { name: 'Gujarati', script: /[\u0a80-\u0aff]/, font: 'Noto Sans Gujarati', tag: 'GujaratiNews' },
  pa: { name: 'Punjabi (Gurmukhi script)', script: /[\u0a00-\u0a7f]/, font: 'Noto Sans Gurmukhi', tag: 'PunjabiNews' },
  bn: { name: 'Bengali', script: /[\u0980-\u09ff]/, font: 'Noto Sans Bengali', tag: 'BanglaNews' },
  as: { name: 'Assamese', script: /[\u0980-\u09ff]/, font: 'Noto Sans Bengali', tag: 'AssameseNews' },
  or: { name: 'Odia', script: /[\u0b00-\u0b7f]/, font: 'Noto Sans Oriya', tag: 'OdiaNews' },
  ta: { name: 'Tamil', script: /[\u0b80-\u0bff]/, font: 'Noto Sans Tamil', tag: 'TamilNews' },
  te: { name: 'Telugu', script: /[\u0c00-\u0c7f]/, font: 'Noto Sans Telugu', tag: 'TeluguNews' },
  kn: { name: 'Kannada', script: /[\u0c80-\u0cff]/, font: 'Noto Sans Kannada', tag: 'KannadaNews' },
  ml: { name: 'Malayalam', script: /[\u0d00-\u0d7f]/, font: 'Noto Sans Malayalam', tag: 'MalayalamNews' },
};

/**
 * Words on the slides and in the caption. Hindi is the page's own wording; the others are short translations
 * (to be checked by a reader of each language).
 */
const LANG_LABELS = {
  hi: { full: 'पूरा मामला', latest: 'ताज़ा ख़बर', shock: 'सबसे चौंकाने वाली बात', next: 'आगे: ', follow: 'फ़ॉलो करें',
    comment: 'अपनी राय कमेंट में लिखें', tagline: 'हर ख़बर का पूरा सच, आसान हिंदी में', swipe: 'पूरी ख़बर: आगे स्वाइप करें  »',
    quote: 'बयान', sources: 'स्रोत: ', photo: 'फ़ोटो: ' },
  en: { full: 'The story', latest: 'Latest', shock: 'The big detail', next: 'Next: ', follow: 'Follow',
    comment: 'Tell us in the comments', tagline: 'The full story, in simple words', swipe: 'Swipe for the full story  »',
    quote: 'Statement', sources: 'Sources: ', photo: 'Photo: ' },
  mr: { full: 'संपूर्ण प्रकरण', latest: 'ताजी बातमी', shock: 'सर्वात धक्कादायक गोष्ट', next: 'पुढे: ', follow: 'फॉलो करा',
    comment: 'तुमचे मत कमेंटमध्ये लिहा', tagline: 'प्रत्येक बातमीचे पूर्ण सत्य, सोप्या भाषेत', swipe: 'पूर्ण बातमी: पुढे स्वाइप करा  »',
    quote: 'विधान', sources: 'स्रोत: ', photo: 'फोटो: ' },
  gu: { full: 'સમગ્ર મામલો', latest: 'તાજા સમાચાર', shock: 'સૌથી ચોંકાવનારી વાત', next: 'આગળ: ', follow: 'ફોલો કરો',
    comment: 'તમારો મત કોમેન્ટમાં લખો', tagline: 'દરેક સમાચારનું પૂરું સત્ય, સરળ ભાષામાં', swipe: 'પૂરા સમાચાર: આગળ સ્વાઇપ કરો  »',
    quote: 'નિવેદન', sources: 'સ્રોત: ', photo: 'ફોટો: ' },
  pa: { full: 'ਪੂਰਾ ਮਾਮਲਾ', latest: 'ਤਾਜ਼ਾ ਖ਼ਬਰ', shock: 'ਸਭ ਤੋਂ ਹੈਰਾਨੀਜਨਕ ਗੱਲ', next: 'ਅੱਗੇ: ', follow: 'ਫਾਲੋ ਕਰੋ',
    comment: 'ਆਪਣੀ ਰਾਇ ਕੁਮੈਂਟ ਵਿੱਚ ਲਿਖੋ', tagline: 'ਹਰ ਖ਼ਬਰ ਦਾ ਪੂਰਾ ਸੱਚ, ਸੌਖੀ ਭਾਸ਼ਾ ਵਿੱਚ', swipe: 'ਪੂਰੀ ਖ਼ਬਰ: ਅੱਗੇ ਸਵਾਈਪ ਕਰੋ  »',
    quote: 'ਬਿਆਨ', sources: 'ਸਰੋਤ: ', photo: 'ਫੋਟੋ: ' },
  bn: { full: 'পুরো ঘটনা', latest: 'সর্বশেষ খবর', shock: 'সবচেয়ে চমকপ্রদ তথ্য', next: 'এরপর: ', follow: 'ফলো করুন',
    comment: 'আপনার মত কমেন্টে লিখুন', tagline: 'প্রতিটি খবরের পুরো সত্য, সহজ ভাষায়', swipe: 'পুরো খবর: সোয়াইপ করুন  »',
    quote: 'বিবৃতি', sources: 'সূত্র: ', photo: 'ছবি: ' },
  as: { full: 'সম্পূৰ্ণ ঘটনা', latest: 'শেহতীয়া খবৰ', shock: 'আটাইতকৈ আচৰিত কথা', next: 'আগলৈ: ', follow: 'ফলো কৰক',
    comment: 'আপোনাৰ মতামত কমেণ্টত লিখক', tagline: 'প্ৰতিটো খবৰৰ সম্পূৰ্ণ সত্য, সহজ ভাষাত', swipe: 'সম্পূৰ্ণ খবৰ: ছোৱাইপ কৰক  »',
    quote: 'বিবৃতি', sources: 'উৎস: ', photo: 'ফটো: ' },
  or: { full: 'ପୂରା ଘଟଣା', latest: 'ତାଜା ଖବର', shock: 'ସବୁଠୁ ଚମକପ୍ରଦ କଥା', next: 'ଆଗକୁ: ', follow: 'ଫଲୋ କରନ୍ତୁ',
    comment: 'ଆପଣଙ୍କ ମତ କମେଣ୍ଟରେ ଲେଖନ୍ତୁ', tagline: 'ପ୍ରତ୍ୟେକ ଖବରର ପୂରା ସତ୍ୟ, ସହଜ ଭାଷାରେ', swipe: 'ପୂରା ଖବର: ସ୍ୱାଇପ କରନ୍ତୁ  »',
    quote: 'ବୟାନ', sources: 'ସୂତ୍ର: ', photo: 'ଫଟୋ: ' },
  ta: { full: 'முழு விவரம்', latest: 'சமீபத்திய செய்தி', shock: 'மிக முக்கிய தகவல்', next: 'அடுத்து: ', follow: 'பின்தொடருங்கள்',
    comment: 'உங்கள் கருத்தை கமெண்டில் எழுதுங்கள்', tagline: 'ஒவ்வொரு செய்தியின் முழு உண்மை, எளிய மொழியில்', swipe: 'முழு செய்தி: ஸ்வைப் செய்யுங்கள்  »',
    quote: 'அறிக்கை', sources: 'ஆதாரம்: ', photo: 'படம்: ' },
  te: { full: 'పూర్తి వివరాలు', latest: 'తాజా వార్త', shock: 'అత్యంత ఆశ్చర్యకర విషయం', next: 'తర్వాత: ', follow: 'ఫాలో అవ్వండి',
    comment: 'మీ అభిప్రాయం కామెంట్‌లో రాయండి', tagline: 'ప్రతి వార్త పూర్తి నిజం, సులభ భాషలో', swipe: 'పూర్తి వార్త: స్వైప్ చేయండి  »',
    quote: 'ప్రకటన', sources: 'మూలం: ', photo: 'ఫోటో: ' },
  kn: { full: 'ಪೂರ್ಣ ವಿವರ', latest: 'ಇತ್ತೀಚಿನ ಸುದ್ದಿ', shock: 'ಅತ್ಯಂತ ಅಚ್ಚರಿಯ ವಿಷಯ', next: 'ಮುಂದೆ: ', follow: 'ಫಾಲೋ ಮಾಡಿ',
    comment: 'ನಿಮ್ಮ ಅಭಿಪ್ರಾಯ ಕಾಮೆಂಟ್‌ನಲ್ಲಿ ಬರೆಯಿರಿ', tagline: 'ಪ್ರತಿ ಸುದ್ದಿಯ ಪೂರ್ಣ ಸತ್ಯ, ಸರಳ ಭಾಷೆಯಲ್ಲಿ', swipe: 'ಪೂರ್ಣ ಸುದ್ದಿ: ಸ್ವೈಪ್ ಮಾಡಿ  »',
    quote: 'ಹೇಳಿಕೆ', sources: 'ಮೂಲ: ', photo: 'ಫೋಟೋ: ' },
  ml: { full: 'മുഴുവൻ വിവരം', latest: 'പുതിയ വാർത്ത', shock: 'ഏറ്റവും ശ്രദ്ധേയമായ കാര്യം', next: 'അടുത്തത്: ', follow: 'ഫോളോ ചെയ്യൂ',
    comment: 'നിങ്ങളുടെ അഭിപ്രായം കമന്റിൽ എഴുതൂ', tagline: 'ഓരോ വാർത്തയുടെയും മുഴുവൻ സത്യം, ലളിതമായ ഭാഷയിൽ', swipe: 'മുഴുവൻ വാർത്ത: സ്വൈപ്പ് ചെയ്യൂ  »',
    quote: 'പ്രസ്താവന', sources: 'ഉറവിടം: ', photo: 'ചിത്രം: ' },
};

/** States (and union territories): language, Hindi and English names, capital and big cities. */
const STATE_LANG = [
  ['Maharashtra', 'mr', ['महाराष्ट्र', 'मुंबई', 'पुणे', 'नागपुर', 'नासिक', 'ठाणे', 'औरंगाबाद', 'छत्रपति संभाजीनगर', 'फडणवीस', 'शिंदे'],
    ['Maharashtra', 'Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Thane']],
  ['Gujarat', 'gu', ['गुजरात', 'अहमदाबाद', 'गांधीनगर', 'सूरत', 'वडोदरा', 'राजकोट'], ['Gujarat', 'Ahmedabad', 'Gandhinagar', 'Surat', 'Vadodara', 'Rajkot']],
  ['Punjab', 'pa', ['पंजाब', 'अमृतसर', 'लुधियाना', 'जालंधर', 'पटियाला', 'भगवंत मान'], ['Punjab', 'Amritsar', 'Ludhiana', 'Jalandhar', 'Patiala']],
  ['West Bengal', 'bn', ['पश्चिम बंगाल', 'बंगाल', 'कोलकाता', 'हावड़ा', 'आसनसोल', 'सिलीगुड़ी', 'ममता बनर्जी', 'ममता'],
    ['West Bengal', 'Bengal', 'Kolkata', 'Howrah', 'Asansol', 'Siliguri', 'Mamata']],
  ['Tripura', 'bn', ['त्रिपुरा', 'अगरतला'], ['Tripura', 'Agartala']],
  ['Assam', 'as', ['असम', 'गुवाहाटी', 'हिमंत'], ['Assam', 'Guwahati', 'Himanta']],
  ['Odisha', 'or', ['ओडिशा', 'उड़ीसा', 'भुवनेश्वर', 'कटक', 'पुरी'], ['Odisha', 'Bhubaneswar', 'Cuttack']],
  ['Tamil Nadu', 'ta', ['तमिलनाडु', 'चेन्नई', 'मदुरै', 'कोयंबटूर', 'स्टालिन'], ['Tamil Nadu', 'Chennai', 'Madurai', 'Coimbatore', 'Stalin']],
  ['Puducherry', 'ta', ['पुडुचेरी', 'पांडिचेरी'], ['Puducherry', 'Pondicherry']],
  ['Kerala', 'ml', ['केरल', 'तिरुवनंतपुरम', 'कोच्चि', 'कोझिकोड', 'वायनाड'], ['Kerala', 'Thiruvananthapuram', 'Kochi', 'Kozhikode', 'Wayanad']],
  ['Lakshadweep', 'ml', ['लक्षद्वीप'], ['Lakshadweep']],
  ['Karnataka', 'kn', ['कर्नाटक', 'बेंगलुरु', 'बेंगलुरू', 'बेंगलोर', 'मैसूर', 'सिद्धारमैया'], ['Karnataka', 'Bengaluru', 'Bangalore', 'Mysuru', 'Siddaramaiah']],
  ['Telangana', 'te', ['तेलंगाना', 'हैदराबाद', 'रेवंत रेड्डी'], ['Telangana', 'Hyderabad']],
  ['Andhra Pradesh', 'te', ['आंध्र प्रदेश', 'आंध्र', 'विशाखापत्तनम', 'विजयवाड़ा', 'अमरावती', 'तिरुपति', 'नायडू'],
    ['Andhra Pradesh', 'Andhra', 'Visakhapatnam', 'Vijayawada', 'Tirupati', 'Naidu']],
];

/** Markers of national news: with one of these in the main headline, a city or state name does not make it state news. */
const NATIONAL_MARKERS = ['भारत', 'भारतीय', 'देश', 'केंद्र', 'केंद्रीय', 'मोदी', 'प्रधानमंत्री', 'पीएम', 'संसद', 'लोकसभा', 'राज्यसभा',
  'सुप्रीम कोर्ट', 'टीम इंडिया', 'BCCI', 'IPL', 'आईपीएल', 'वनडे', 'टी20', 'टेस्ट', 'RBI', 'चुनाव आयोग', 'India', 'Indian', 'PM',
  'राष्ट्रपति मुर्मू', 'नेशनल', 'Commonwealth', 'कॉमनवेल्थ', 'राष्ट्रमंडल', 'ओलंपिक', 'Olympic', 'G20'];

/** Markers of India in any form (international news must have none). */
const INDIA_MARKERS = ['भारत', 'भारतीय', 'इंडिया', 'India', 'Indian', 'मोदी', 'Modi', 'दिल्ली', 'Delhi', 'देश', 'IPL', 'आईपीएल',
  'BCCI', 'टीम इंडिया', 'कोहली', 'Kohli', 'रोहित', 'Rohit'];

/** Foreign countries, cities and world bodies. */
const FOREIGN_MARKERS = ['अमेरिका', 'अमेरिकी', 'America', 'US ', 'USA', 'चीन', 'China', 'पाकिस्तान', 'Pakistan', 'रूस', 'Russia',
  'यूक्रेन', 'Ukraine', 'इज़राइल', 'इजराइल', 'इस्राइल', 'Israel', 'ईरान', 'Iran', 'बांग्लादेश', 'Bangladesh', 'नेपाल', 'Nepal',
  'श्रीलंका', 'Sri Lanka', 'ब्रिटेन', 'Britain', 'UK', 'जापान', 'Japan', 'जर्मनी', 'Germany', 'फ्रांस', 'France', 'कनाडा', 'Canada',
  'ऑस्ट्रेलिया', 'Australia', 'गाज़ा', 'गाजा', 'Gaza', 'सऊदी', 'Saudi', 'दुबई', 'Dubai', 'UAE', 'अफ़ग़ानिस्तान', 'अफगानिस्तान',
  'Afghanistan', 'तालिबान', 'Taliban', 'संयुक्त राष्ट्र', 'United Nations', 'नाटो', 'NATO', 'यूरोप', 'Europe', 'ट्रंप', 'ट्रम्प',
  'Trump', 'पुतिन', 'Putin', 'नेतन्याहू', 'Netanyahu', 'जेलेंस्की', 'ज़ेलेंस्की', 'Zelensky', 'शी जिनपिंग', 'Xi Jinping',
  'हसीना', 'Hasina', 'व्हाइट हाउस', 'White House', 'पेंटागन', 'Pentagon', 'मॉस्को', 'बीजिंग', 'वॉशिंगटन', 'लंदन', 'London', 'तेहरान', 'Tehran'];

function hasWord_(text, words) {
  return words.filter(w => {
    const esc = w.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('(^|[^\\u0900-\\u097FA-Za-z])' + esc + '(?=(ों|ें|ियों|ी|े|ा|ो|ाई|ियन)?([^\\u0900-\\u097FA-Za-z]|$))');
    return re.test(text);
  });
}

/**
 * {lang, scope, state, why} for a story. `title`: the story's main Google News headline; `others`: the same story's
 * headlines in other outlets.
 */
function newsLangMode_() {
  return (typeof CFG !== 'undefined' && CFG.NEWS_LANG_MODE) || 'auto';
}

/** True when a post in `lang` must also carry its headline in Hindi (head_hi), to check its names against the Hindi
 * Google News headlines. Not in English-only mode: the headlines are then English, so names are checked directly. */
function needsHeadHi_(lang) {
  return Boolean(lang) && lang !== 'hi' && newsLangMode_() !== 'english';
}

/** The Google News pages the news posts come from: the English ones in English-only mode. */
function mainNewsFeeds_() {
  return newsLangMode_() === 'english' && CFG.MAIN_NEWS_FEEDS_EN ? CFG.MAIN_NEWS_FEEDS_EN : CFG.MAIN_NEWS_FEEDS;
}

function newsLanguageFor_(title, others) {
  const mode = newsLangMode_();
  if (mode === 'english') return { lang: 'en', scope: 'fixed', state: '', why: 'English only' };
  if (mode !== 'auto') return { lang: 'hi', scope: 'fixed', state: '', why: 'NEWS_LANG_MODE ' + mode };
  const main = String(title || '');
  const all = [main].concat(others || []).join('\n');
  const india = hasWord_(all, INDIA_MARKERS);
  const foreign = hasWord_(main, FOREIGN_MARKERS);
  if (foreign.length && !india.length) {
    return { lang: 'en', scope: 'international', state: '', why: 'foreign: ' + foreign.slice(0, 2).join(', ') };
  }
  const national = hasWord_(main, NATIONAL_MARKERS);
  if (national.length) return { lang: 'hi', scope: 'national', state: '', why: 'national: ' + national.slice(0, 2).join(', ') };
  // A state counts when its names are in the main headline, or in at least two of the other headlines.
  let best = null;
  STATE_LANG.forEach(([state, lang, hiNames, enNames]) => {
    const names = hiNames.concat(enNames);
    const inMain = hasWord_(main, names).length ? 2 : 0;
    const inOthers = (others || []).filter(t => hasWord_(String(t), names).length).length;
    const score = inMain + inOthers;
    if (score >= 2 && (!best || score > best.score)) best = { state: state, lang: lang, score: score };
  });
  if (best) return { lang: best.lang, scope: 'state', state: best.state, why: 'state: ' + best.state };
  return { lang: 'hi', scope: india.length ? 'national' : 'unclear', state: '', why: 'default Hindi' };
}

/** Language of the slides being drawn (set by renderPost_). */
let RENDER_LANG_ = 'hi';

function langOf_(s) {
  const l = s && s.lang;
  return LANGS[l] ? l : 'hi';
}

/** A label in the language of the post being drawn (Hindi when unknown). */
function L_(key, lang) {
  const l = lang || RENDER_LANG_;
  return (LANG_LABELS[l] && LANG_LABELS[l][key]) || LANG_LABELS.hi[key];
}

function langFont_(lang) {
  return (LANGS[lang || RENDER_LANG_] || LANGS.hi).font;
}

/**
 * Run from the editor: draws the latest news post's slides again in Tamil, Bangla, Gujarati and English, with sample
 * text made of each language's labels, to check fonts and fit. Logs the Drive folder. Posts nothing.
 */
function previewLanguageSlides() {
  const info = logRows_().reverse().find(r => r.folderId && /^hourly/.test(String(r.tier || '')));
  if (!info) throw new Error('No news post found in the log.');
  const base = readPost_(DriveApp.getFolderById(String(info.folderId)));
  const folder = postFolder_('language-preview');
  ['ta', 'bn', 'gu', 'en'].forEach(lang => {
    const L = k => L_(k, lang);
    const story = Object.assign({}, base.story, {
      lang: lang, slug: 'preview-' + lang, pill: L('latest'),
      head: L('tagline') + ', ' + L('full') + '?', head_marked: '[[' + L('tagline') + ']], ' + L('full') + '?',
      sub: L('shock'), background_title: L('full') + '?', background: [L('tagline') + '।', L('comment') + '।'],
      shock: L('shock') + '।', news_title: L('latest') + '?', news: [L('tagline') + '।', L('comment') + '।', L('swipe')],
      q: L('comment') + '?',
    });
    ['reel', 'photo'].forEach(style => {
      const post = Object.assign({}, base, { format: 'single', style: style, story: story });
      const out = renderPost_(post, folder);
      out.images.forEach((b, i) => folder.createFile(b.copyBlob().setName(`${lang}-${style}-${i + 1}.png`)));
      console.log(`${lang} ${style}: https://docs.google.com/presentation/d/${out.presId}/edit`);
    });
  });
  RENDER_LANG_ = 'hi';
  console.log('Folder: ' + folder.getUrl());
}

/**
 * Run from the editor: logs the first 8 stories of each Google News page the news posts come from now
 * (mainNewsFeeds_), and of its backup. Posts nothing.
 */
function checkNewsFeeds() {
  mainNewsFeeds_().forEach(feed => {
    [['page', feed.url], ['backup', feed.backup]].filter(x => x[1]).forEach(([what, url]) => {
      const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (res.getResponseCode() !== 200) {
        console.log(`${feed.name} ${what}: HTTP ${res.getResponseCode()}`);
        return;
      }
      const ch = XmlService.parse(res.getContentText()).getRootElement().getChild('channel');
      const items = ch.getChildren('item').slice(0, 8).map((it, i) => `  ${i + 1}. ${it.getChildText('title')}`);
      console.log(`${feed.name} ${what} ("${ch.getChildText('title')}"):\n${items.join('\n')}`);
    });
  });
}

/**
 * Run from the editor: writes the next English news post from the news pages (research, writing, photos, Quality
 * Gate, the same steps as a real post) and draws its slides into the Drive folder "english-preview". Each run takes
 * the next story (script property PREVIEW_EN_NEXT). Posts nothing and adds nothing to the log sheet. Uses the AI keys
 * like a real post.
 */
function previewEnglishPost() {
  // English for this run whatever Config.js says, so the preview also works in a test copy of the script or before
  // NEWS_LANG_MODE is changed (only this run's settings change, nothing is saved).
  const was = CFG.NEWS_LANG_MODE;
  CFG.NEWS_LANG_MODE = 'english';
  try {
    previewEnglishPost_();
  } finally {
    CFG.NEWS_LANG_MODE = was;
    RENDER_LANG_ = 'hi';
  }
}

function previewEnglishPost_() {
  const t0 = Date.now();
  const cands = mainNewsPicks_(mainNewsCandidates_(), 12);
  if (!cands.length) throw new Error('No stories on the news pages right now (run checkNewsFeeds).');
  let next = Number(prop_('PREVIEW_EN_NEXT', '0')) || 0;
  const out = postFolder_('english-preview');
  const tried = [];
  while (Date.now() - t0 < 200000 && tried.length < 3) {
    const pick = cands[next % cands.length];
    next++;
    props_().setProperty('PREVIEW_EN_NEXT', String(next));
    const res = prepareStory_(pick, { single: true });
    if (!res.ok) {
      tried.push(`${pick.title}: ${res.reason}`);
      continue;
    }
    const saved = savePrepared_(res);
    const post = readPost_(saved);
    const drawn = renderPost_(post, out);
    drawn.images.forEach((b, i) => out.createFile(b.copyBlob().setName(`${res.story.slug}-${i + 1}.png`)));
    out.createFile(res.story.slug + '-caption.txt', res.story.caption);
    console.log(`Story: ${pick.title}\nNotes: ${res.notes}\nSlides: https://docs.google.com/presentation/d/${drawn.presId}/edit\n` +
      `Folder: ${out.getUrl()}`);
    return;
  }
  console.log('No preview made. Tried:\n' + tried.join('\n'));
}
