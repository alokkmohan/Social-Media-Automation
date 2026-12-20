/**
 * QualityGate.js — autonews.ai ke liye post se pehle ki jaanch (bina paise, sirf JavaScript).
 * Google Apps Script (V8) aur Node dono mein chalta hai. Koi bahari service ya API nahi.
 *
 * Istemal:
 *   var r = QG.reviewPost({
 *     headline: '...', caption: '...',          // jo Groq ne likha
 *     sourceText: '...',                         // Google News ke un lekhon ke title/summary jinse khabar bani
 *     isReel: true, photoCredits: '...',
 *     postedAt: new Date(),                      // abhi ka samay
 *     recent: [{headline: '...', text: '...', at: Date}], // pichhle 48 ghante ki posts (text = caption ka shuru)
 *     approved: false                            // aapne approval sheet mein tick kiya ho to true
 *   });
 *   r.action: 'POST' | 'HOLD' | 'SKIP' | 'DEFER'
 *   r.headline / r.caption: sudhara hua text (agar koi auto-fix laga)
 *   r.reasons: HOLD/SKIP/DEFER kyon;  r.fixes: kya apne-aap sudhara;  r.warnings: sirf chetavni
 */
var QG = (function () {
  var CONFIG = {
    QUIET_START_HOUR_IST: 0,   // raat 12 baje se
    QUIET_END_HOUR_IST: 6,     // subah 6 baje tak koi post nahi
    DUP_WINDOW_HOURS: 48,
    DUP_SIMILARITY: 0.45,
    MIN_NAMED_SOURCES: 2,
    REQUIRE_APPROVAL_FOR_SENSITIVE: true,
    QUIET_HOURS_ON: true,
    MAX_LATIN_WORD_SHARE: 0.30,
    NEUTRAL_QUESTION: 'इस ख़बर पर आपकी क्या राय है?',
    NEUTRAL_QUESTION_EN: 'What do you think about this news?'
  };

  // 1) Jaani-pehchaani galtiyan -> sahi roop (pichhli posts mein yahi chhapi thi)
  var FIXES = [
    ['राहत गांधी', 'राहुल गांधी'], ['रोहित गांधी', 'राहुल गांधी'],
    ['साहरानपुर', 'सहारनपुर'],
    ['शोभा अख़्तर', 'शोएब अख़्तर'], ['शोभा अख्तर', 'शोएब अख़्तर'], ['शोभित अख्तर', 'शोएब अख़्तर'],
    ['शोभित अख़्तर', 'शोएब अख़्तर'], ['#ShobhaAkhtar', '#ShoaibAkhtar'],
    ['नेटनेगेट', 'नेतन्याहू'],
    ['Mangioni', 'Mangione'],
    ['वैध या वैराग्य', 'वैध या अवैध'],
    ['समजवादी', 'समाजवादी'], ['धरणा', 'धरना'], ['पजारी', 'पुजारी'],
    ['एपनस्टीन', 'एपस्टीन'], ['Ashok Gahlot', 'Ashok Gehlot'], ['अलाहाबाद हाई कोर्ट', 'इलाहाबाद हाई कोर्ट']
  ];

  // 2) Ek hi vyakti ke kai roop: caption mein do alag roop mile to HOLD (jaise Fahad / Fawad)
  var NAME_GROUPS = [
    ['फहद सरवर', 'फवाद सरवर', 'फव्वाद सरवार', 'फ़हद सरवर', 'Fahad Sarwar', 'Fawad Sarwar'],
    ['शोएब', 'शोभा अख़्तर', 'शोभित'],
    ['नेतन्याहू', 'नेटनेगेट'],
    ['राहुल गांधी', 'राहत गांधी', 'रोहित गांधी']
  ];

  // 3) Tathya jo galat saabit hue (pattern -> kaaran). Mile to HOLD.
  var FACT_TRAPS = [
    [/(Commonwealth Games|कॉमनवेल्थ|राष्ट्रमंडल)[^।\n]{0,80}1998[^।\n]{0,40}अहमदाबाद|अहमदाबाद[^।\n]{0,80}(Commonwealth|कॉमनवेल्थ)[^।\n]{0,80}1998/,
      'अहमदाबाद ने पहले कभी Commonwealth Games नहीं कराए; 1998 के खेल Kuala Lumpur में हुए थे'],
    [/Poland[^।\n]{0,30}Jelenski|Jelenski[^।\n]{0,30}Poland|पोलैंड[^।\n]{0,30}ज़ेलेंस्की/,
      '"Jelenski" Poland के नेता का नाम नहीं लगता; स्रोत से नाम जाँचें']
  ];

  // 4) Comment/anjaan vyakti ko srot banana
  var HEARSAY = ['एक टिप्पणी में', 'एक कमेंटेटर ने', 'एक यूज़र ने', 'एक यूजर ने', 'सोशल मीडिया यूज़र्स के मुताबिक'];

  // 5) Dhundhle srot (inhe srot nahi gina jaata)
  var VAGUE_SOURCES = ['sports reports', 'indian media outlets', 'indian media', 'google news', 'media reports',
    'reports', 'social media', 'various sources', 'मीडिया रिपोर्ट्स', 'सूत्र'];

  // 6) Sanvedansheel vishay: insaan ki approval ke baad hi
  var SENSITIVE = ['FIR', 'अदालत', 'कोर्ट', 'सुप्रीम कोर्ट', 'हाई कोर्ट', 'गिरफ्तार', 'हत्या', 'रेप', 'बलात्कार',
    'दुष्कर्म', 'मौत', 'मारे गए', 'शव', 'लाश', 'चुनाव', 'BJP', 'बीजेपी', 'भाजपा', 'कांग्रेस', 'Congress',
    'सपा', 'समाजवादी', 'मोदी', 'राहुल गांधी', 'सोनिया', 'योगी', 'अखिलेश', 'ओवैसी', 'RSS', 'दंगा', 'मंदिर',
    'मस्जिद', 'धर्म', 'आतंक', 'हमला', 'नवजात', 'आत्महत्या',
    // English posts (user, 20 Dec 2026: "ab keval english me news")
    'court', 'Supreme Court', 'High Court', 'arrested', 'arrest', 'murder', 'murdered', 'rape', 'killed', 'dead', 'death',
    'body', 'election', 'elections', 'Modi', 'Rahul Gandhi', 'Sonia', 'Yogi', 'Akhilesh', 'Owaisi', 'riot', 'riots',
    'temple', 'mosque', 'religion', 'religious', 'terror', 'terrorist', 'attack', 'newborn', 'suicide'];

  // 7) Jhukav wale sawal (sanvedansheel post mein neutral sawal se badle jaate hain)
  var LOADED = ['उत्पीड़न', 'साज़िश', 'साजिश', 'झूठ', 'सच हैं', 'सच है?', 'देशद्रोह', 'भरोसेमंद', 'बदले की',
    'विचार बदलते', 'हिंसा का कारण', 'हिंसा बढ़ेगी',
    'harassment', 'conspiracy', 'lies', 'is it true', 'traitor', 'anti-national', 'trustworthy', 'revenge', 'vendetta',
    'cause violence', 'violence increase'];

  // 8) Photo credit jo khabar se mel nahi khate (credit -> kis shabd ke bina sandehjanak)
  var SUSPECT_CREDITS = [
    ['International Color Consortium', null],
    ['Ministry of Education', ['शिक्षा', 'स्कूल', 'Education', 'छात्र']],
    ['National Institute of Fashion Technology', ['फैशन', 'Fashion', 'NIFT']],
    ['Ministry of Civil Aviation', ['विमान', 'एयरपोर्ट', 'उड़ान', 'aviation']]
  ];

  function norm(s) {
    return String(s || '').replace(/\u200d|\u200c/g, '').replace(/[ऩ]/g, 'न').replace(/\s+/g, ' ').trim();
  }
  function lower(s) { return norm(s).toLowerCase(); }
  function tokens(s) {
    return lower(s).replace(/\u093C/g, '').replace(/\u0901/g, '\u0902').replace(/[^\u0900-\u097Fa-z0-9 ]+/g, ' ').split(' ').filter(function (t) { return t.length > 1; });
  }
  var STOP = {};
  ('के का की को में से ने पर और है हैं था थी थे हो गया गई गए दिया किया करने कर रहा रही रहे यह वह इस उस एक भी '
    + 'लिए साथ बाद तक तो ही अब कहा बताया नहीं क्या कौन क्यों कैसे the of and to in on for a is '
    + 'this that these with from after before over into says said will what when where which who why how than').split(' ')
    .forEach(function (w) { STOP[w] = 1; });
  function keyTokens(s) { return tokens(s).filter(function (t) { return !STOP[t]; }); }

  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length, prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }
  // Hindi vibhakti/matra ka antar (खिलाड़ी/खिलाड़ियों) naam ki galti nahi hai
  var SUFFIX = /(ियों|ाओं|ों|ें|ाएं|ाएँ|ियाँ|ी|ा|े|ि|ो|ं|ँ|s)$/;
  function stem(t) { return t.replace(SUFFIX, ''); }

  // English endings: India / Indian / India's, Pakistan / Pakistani, Test / Tests are one word, not a misspelling.
  var EN_ENDINGS = ["'s", '’s', 's', 'es', 'n', 'ns', 'an', 'ans', 'ian', 'ians', 'i', 'is', 'ese', 'ed', 'd', 'ing'];
  function sameEnWord(a, b) {
    if (a === b) return true;
    var long = a.length > b.length ? a : b, short = long === a ? b : a;
    if (long.indexOf(short) !== 0) return false;
    return EN_ENDINGS.indexOf(long.slice(short.length)) !== -1;
  }

  /**
   * English names in `text` (words of 4+ letters that start with a capital) that are not in the source but one or two
   * letters off a source word with the same first letter: [[word as written, source spelling, isName], ...]. The source
   * spelling keeps the source's capitals (Netanyhu → Netanyahu). isName: the source word is written with a capital in
   * the middle of a headline, so it is a name and not an ordinary word (Shares / Shared), and may replace the post's word.
   */
  function latinNearMisses(text, sourceText) {
    var srcWords = {}, names = {}, out = [], seen = {};
    String(sourceText).split('\n').forEach(function (line) {
      (line.match(/[A-Za-z][A-Za-z'’-]+/g) || []).forEach(function (w, i) {
        var k = w.toLowerCase();
        if (!srcWords[k] || /^[A-Z]/.test(w)) srcWords[k] = w;
        if (i > 0 && /^[A-Z]/.test(w)) names[k] = 1;
      });
    });
    var keys = Object.keys(srcWords);
    (String(text).match(/[A-Za-z][A-Za-z'’-]+/g) || []).forEach(function (w) {
      var k = w.toLowerCase();
      if (!/^[A-Z]/.test(w) || w.length < 4 || seen[k] || srcWords[k] || STOP[k]) return;
      seen[k] = 1;
      for (var i = 0; i < keys.length; i++) {
        if (sameEnWord(keys[i], k)) return;
      }
      for (i = 0; i < keys.length; i++) {
        var s = keys[i];
        if (Math.abs(s.length - k.length) > 2 || s[0] !== k[0]) continue;
        var d = lev(k, s), lim = k.length >= 7 ? 2 : 1;
        if (d > 0 && d <= lim) {
          var good = srcWords[s];
          out.push([w, /^[A-Z]/.test(good) ? good : good.charAt(0).toUpperCase() + good.slice(1), Boolean(names[s])]);
          return;
        }
      }
    });
    return out;
  }

  // Srot mein na milne wale lekin srot ke kisi shabd se bahut milte-julte shabd (naam bigadne ka sanket)
  function nearMisses(text, sourceText) {
    return nearMissPairs(text, sourceText).map(function (pr) { return pr[0] + ' (स्रोत में: ' + pr[1] + ')'; });
  }

  /** [[galat shabd, srot ki spelling], ...] */
  function nearMissPairs(text, sourceText) {
    if (!sourceText) return [];
    var src = {}, out = [], seen = {};
    keyTokens(sourceText).forEach(function (t) { if (/[\u0900-\u097F]/.test(t)) src[t] = 1; });
    var srcList = Object.keys(src);
    latinNearMisses(text, sourceText).forEach(function (pr) { out.push(pr); });
    keyTokens(text).forEach(function (t) {
      if (!/[\u0900-\u097F]/.test(t)) return; // English words: latinNearMisses
      if (src[t] || seen[t] || t.length < 4 || /^[0-9]+$/.test(t)) return;
      seen[t] = 1;
      var st = stem(t);
      for (var i = 0; i < srcList.length; i++) {
        var s = srcList[i];
        if (stem(s) === st) return;          // sirf vibhakti ka antar
        if (Math.abs(s.length - t.length) > 2) continue;
        var d = lev(t, s), lim = t.length >= 7 ? 2 : 1;
        if (d > 0 && d <= lim && s[0] === t[0]) { out.push([t, s]); return; }
      }
    });
    return out;
  }

  function sourcesFrom(caption) {
    var m = /(?:स्रोत|रिपोर्ट्स|Source|Sources)\s*[:：]\s*([^\n]+)/.exec(caption || '');
    if (!m) return [];
    return m[1].split(/[,،|]/).map(function (s) { return norm(s); }).filter(function (s) { return s; });
  }

  function similarity(a, b) {
    var A = {}, B = {}, inter = 0, uni = 0, k;
    keyTokens(a).forEach(function (t) { A[stem(t)] = 1; });
    keyTokens(b).forEach(function (t) { B[stem(t)] = 1; });
    for (k in A) { uni++; if (B[k]) inter++; }
    for (k in B) if (!A[k]) uni++;
    return uni ? inter / uni : 0;
  }

  function istHour(d) {
    var t = (d instanceof Date ? d : new Date(d)).getTime();
    return new Date(t + 330 * 60000).getUTCHours();
  }

  // Poore shabd ka mel (शव, शिवम ke andar na mile); peeche vibhakti chalegi (शवों, मोदी के)
  function esc(w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function has(text, list) {
    var hits = [];
    list.forEach(function (w) {
      var re = new RegExp('(^|[^\u0900-\u097FA-Za-z])' + esc(w) + '(?=(ों|ें|ियों|ी|े|ा|ो)?([^\u0900-\u097FA-Za-z]|$))',
        /[\u0900-\u097F]/.test(w) ? '' : 'i');
      if (re.test(text)) hits.push(w);
    });
    return hits;
  }

  // Ek vyakti/cheez ke Hindi-English roop: doharav pakadne ke liye
  var ENTITIES = [
    ['virat', 'विराट', 'कोहली', 'Kohli', 'Virat'], ['psl', 'PSL', 'पीएसएल'], ['ipl', 'IPL', 'आईपीएल'],
    ['modi', 'मोदी', 'Modi', 'PM Modi'], ['rahul', 'राहुल गांधी', 'Rahul Gandhi'],
    ['saharanpur', 'सहारनपुर', 'Saharanpur'], ['shoaib', 'शोएब', 'Shoaib'], ['rdj', 'रॉबर्ट डाउनी', 'Robert Downey', 'RDJ'],
    ['avengers', 'एवेंजर्स', 'Avengers', 'Doomsday', 'डूम्सडे'], ['trump', 'ट्रंप', 'ट्रम्प', 'Trump'],
    ['india-us', 'भारत-अमेरिका', 'India-US', 'IndiaUS'], ['trade', 'trade deal', 'ट्रेड डील', 'व्यापार समझौत'],
    ['sonia', 'सोनिया', 'Sonia'], ['netanyahu', 'नेतन्याहू', 'Netanyahu'], ['hasina', 'हसीना', 'Hasina'],
    ['auction', 'नीलामी', 'auction'], ['century', 'शतक', 'centuries', 'century'],
    ['srilanka', 'श्रीलंका', 'Sri Lanka'], ['rohit', 'रोहित शर्मा', 'Rohit Sharma']
  ];
  function entitiesOf(text) {
    var out = {}, t = String(text || '');
    ENTITIES.forEach(function (e) {
      for (var i = 1; i < e.length; i++) {
        if (t.indexOf(e[i]) !== -1) { out[e[0]] = 1; break; }
      }
    });
    return out;
  }
  function sharedEntities(a, b) {
    var A = entitiesOf(a), B = entitiesOf(b), n = 0;
    for (var k in A) if (B[k]) n++;
    return n;
  }
  function applyFixes(s) {
    FIXES.forEach(function (f) { s = String(s).split(f[0]).join(f[1]); });
    return s;
  }
  // Ye naam sanvedansheel shabd jaise dikhte hain par vishay rajneeti nahi (ललित मोदी, US Congress)
  var SENSITIVE_EXCEPT = ['ललित मोदी', 'Lalit Modi', 'अमेरिकी कांग्रेस', 'US Congress', 'अमेरिकी संसद'];

  /** The neutral question in the language of the question it replaces. */
  function neutralFor(q) { return /[\u0900-\u097F]/.test(q) ? CONFIG.NEUTRAL_QUESTION : CONFIG.NEUTRAL_QUESTION_EN; }

  function fixQuestions(caption, sensitive, fixes) {
    var lines = caption.split('\n'), seenQ = {}, out = [];
    lines.forEach(function (line) {
      var l = line.trim();
      var isQ = /\?\s*$/.test(l) && l.indexOf('•') !== 0;
      if (isQ) {
        if (sensitive && has(l, LOADED).length) {
          fixes.push('झुका हुआ सवाल बदला: "' + l + '"');
          line = neutralFor(l); l = line;
        }
        if (seenQ[l] && l.length > 12) { fixes.push('दोहराया सवाल हटाया: "' + l + '"'); return; }
        seenQ[l] = 1;
      }
      out.push(line);
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  /** Jaani galtiyan ek text mein sudharta hai. {text, fixes} */
  function fixText(t) {
    var text = String(t == null ? '' : t), fixes = [];
    FIXES.forEach(function (f) {
      if (text.indexOf(f[0]) !== -1) { text = text.split(f[0]).join(f[1]); fixes.push(f[0] + ' → ' + f[1]); }
    });
    return { text: text, fixes: fixes };
  }

  /**
   * Story ke har text field (slides aur caption dono) mein jaani galtiyan sudharta hai, aur sanvedansheel khabar mein
   * jhuke sawal (fields: questionFields) ko tatasth sawal se badalta hai. Story object badal jaata hai; fixes lautata hai.
   */
  function fixStory(story, fields, questionFields) {
    var fixes = [], seen = {};
    function add(list) { list.forEach(function (f) { if (!seen[f]) { seen[f] = 1; fixes.push(f); } }); }
    (fields || Object.keys(story)).forEach(function (k) {
      var v = story[k];
      if (typeof v === 'string') { var r = fixText(v); story[k] = r.text; add(r.fixes); }
      else if (Array.isArray(v)) {
        story[k] = v.map(function (x) {
          if (typeof x !== 'string') return x;
          var r2 = fixText(x); add(r2.fixes); return r2.text;
        });
      }
    });
    var blob = (fields || Object.keys(story)).map(function (k) {
      var v = story[k]; return Array.isArray(v) ? v.join(' ') : (typeof v === 'string' ? v : '');
    }).join('\n');
    if (isSensitive(blob)) {
      (questionFields || []).forEach(function (k) {
        if (typeof story[k] === 'string' && has(story[k], LOADED).length) {
          add(['झुका हुआ सवाल बदला: "' + story[k] + '"']);
          story[k] = neutralFor(story[k]);
        }
      });
    }
    return fixes;
  }

  function isSensitive(text) {
    var t = String(text || '');
    SENSITIVE_EXCEPT.forEach(function (x) { t = t.split(x).join(' '); });
    return has(t, SENSITIVE).length > 0;
  }

  /** Dhundhle ya galat outlet naam hata kar asli srot rakhta hai (Google News ke outlet naam se bharne ke liye). */
  function cleanSources(list, fallback) {
    var out = [], seen = {};
    (list || []).concat(fallback || []).forEach(function (s) {
      s = norm(s);
      var k = s.toLowerCase();
      if (!s || seen[k] || VAGUE_SOURCES.indexOf(k) !== -1) return;
      seen[k] = 1; out.push(s);
    });
    return out;
  }

  function reviewPost(p) {
    var reasons = [], fixes = [], warnings = [], action = 'POST';
    var headline = norm(p.headline), caption = String(p.caption || '');

    // auto-fix jaani galtiyan
    FIXES.forEach(function (f) {
      if (headline.indexOf(f[0]) !== -1 || caption.indexOf(f[0]) !== -1) {
        headline = headline.split(f[0]).join(f[1]);
        caption = caption.split(f[0]).join(f[1]);
        fixes.push(f[0] + ' → ' + f[1]);
      }
    });
    var all = headline + '\n' + caption + '\n' + String(p.extraText || '');

    // format
    if (p.isReel === false) reasons.push('यह reel नहीं है; नियम: news सिर्फ़ reel में जाएगी');
    if (!/\S/.test(caption)) reasons.push('caption ख़ाली है');

    // ek naam ke do roop
    NAME_GROUPS.forEach(function (g) {
      var found = has(all, g);
      if (found.length > 1) reasons.push('एक ही नाम दो तरह लिखा: ' + found.join(' / '));
    });

    // tathya ke jaal
    FACT_TRAPS.forEach(function (f) { if (f[0].test(all)) reasons.push('तथ्य की गलती: ' + f[1]); });

    // srot se naam ka mel
    // checkHeadline: the Hindi headline of a post in another language (its names are checked against Hindi sources).
    var nameHead = norm(p.checkHeadline || headline);
    nearMisses(nameHead + '\n' + (p.checkHeadline ? '' : (p.hook || '')), p.sourceText).forEach(function (m) {
      reasons.push('नाम/शब्द स्रोत से मेल नहीं खाता: ' + m);
    });

    // comments ko srot banana
    has(all, HEARSAY).forEach(function (h) { reasons.push('टिप्पणी/अनजान व्यक्ति को स्रोत बनाया: "' + h + '"'); });

    // srot
    var srcs = p.sources ? p.sources.map(norm).filter(Boolean) : sourcesFrom(caption), named = srcs.filter(function (s) {
      return VAGUE_SOURCES.indexOf(s.toLowerCase()) === -1;
    });
    srcs.filter(function (s) { return VAGUE_SOURCES.indexOf(s.toLowerCase()) !== -1; })
      .forEach(function (s) { reasons.push('धुंधला स्रोत: "' + s + '"; असली outlet का नाम चाहिए'); });
    if (named.length < CONFIG.MIN_NAMED_SOURCES) {
      reasons.push('कम से कम ' + CONFIG.MIN_NAMED_SOURCES + ' नामित स्रोत चाहिए, मिले ' + named.length);
    }

    // sanvedansheel vishay
    var sensText = all;
    SENSITIVE_EXCEPT.forEach(function (x) { sensText = sensText.split(x).join(' '); });
    var sens = has(sensText, SENSITIVE);
    var sensitive = sens.length > 0;
    caption = fixQuestions(caption, sensitive, fixes);
    if (sensitive && CONFIG.REQUIRE_APPROVAL_FOR_SENSITIVE && !p.approved) {
      reasons.push('संवेदनशील विषय (' + sens.slice(0, 3).join(', ') + '): आपकी approval के बाद ही');
    }

    // photo credit
    var credits = String(p.photoCredits || '') + '\n' + ((/फ़ोटो\s*:\s*([^\n]+)/.exec(caption) || [])[1] || '');
    SUSPECT_CREDITS.forEach(function (c) {
      if (credits.indexOf(c[0]) === -1) return;
      if (!c[1] || !has(all.replace(c[0], ''), c[1]).length) {
        reasons.push('फ़ोटो ख़बर से मेल नहीं खाती: ' + c[0]);
      }
    });

    // Hinglish
    var words = norm(caption.replace(/#\S+/g, '').replace(/(स्रोत|फ़ोटो)\s*:[^\n]*/g, '')).split(/\s+/);
    var latin = words.filter(function (w) { return /^[A-Za-z][A-Za-z'.-]+$/.test(w); }).length;
    if ((!p.lang || p.lang === 'hi') && words.length > 20 && latin / words.length > CONFIG.MAX_LATIN_WORD_SHARE) {
      warnings.push('बहुत अंग्रेज़ी शब्द (' + Math.round(100 * latin / words.length) + '%); सरल हिंदी बेहतर');
    }

    // doharav
    var now = p.postedAt ? new Date(p.postedAt) : new Date();
    (p.recent || []).forEach(function (r) {
      var age = (now - new Date(r.at)) / 3600000;
      if (age >= 0 && age <= CONFIG.DUP_WINDOW_HOURS) {
        var rh = applyFixes(r.headline), rt = applyFixes(r.text || r.headline);
        var mine = headline + ' ' + caption.slice(0, 300);
        var s = similarity(nameHead, rh), hEnts = sharedEntities(nameHead, rh), tEnts = sharedEntities(nameHead + ' ' + mine, rt);
        // headline mein 2 saajha naam, ya headline mein 1 aur shuru ke text mein 3 = wahi khabar
        if (s >= CONFIG.DUP_SIMILARITY || hEnts >= 2 || (hEnts >= 1 && tEnts >= 3)) {
          reasons.push('दोहराव: ' + Math.round(age) + ' घंटे पहले मिलती-जुलती पोस्ट गई ("' + r.headline + '")');
          action = 'SKIP';
        }
      }
    });

    var h = istHour(now), night = CONFIG.QUIET_HOURS_ON && h >= CONFIG.QUIET_START_HOUR_IST && h < CONFIG.QUIET_END_HOUR_IST;
    if (action !== 'SKIP' && reasons.length) action = 'HOLD';
    if (night && action !== 'SKIP') {
      if (action === 'POST') action = 'DEFER';
      reasons.push('रात ' + CONFIG.QUIET_START_HOUR_IST + ' से सुबह ' + CONFIG.QUIET_END_HOUR_IST + ' बजे (IST) तक पोस्ट नहीं; सुबह की कतार में');
    }
    return { action: action, headline: headline, caption: caption, reasons: reasons, fixes: fixes, warnings: warnings };
  }

  return { reviewPost: reviewPost, fixText: fixText, nearMissPairs: nearMissPairs, fixStory: fixStory, isSensitive: isSensitive, cleanSources: cleanSources,
    CONFIG: CONFIG, _similarity: similarity, _nearMisses: nearMisses, _has: has };
})();

if (typeof module !== 'undefined') module.exports = QG;
