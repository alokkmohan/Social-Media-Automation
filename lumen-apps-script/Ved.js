/**
 * Ved / Upanishad mantra IMAGE posts for the Facebook page "Jeevan Darshan Ashram" (added 18 Dec 2026).
 * User: "jaisa hamne app script ke jariye news post kar rahe hain waise hi ... ved upnishad ke image wala post fb ke
 * bana sakte hain" and "tuesday, thursday aur shanivar ke liye aap script ke jariye auto posting groq ka api ke sath
 * jaisa news me image banata hai". Sunday = long video (the user posts it himself), Monday = sukta reel (not here).
 *
 * Runs once a day (trigger vedRun, ~05:00 IST). On VEDC.DAYS (Tue, Thu, Sat) it
 *   1. takes the next verse of VED_SLOKAS (Sanskrit text and reference meaning are checked by hand, never written by AI),
 *   2. lets the AI provider the news posts use (Groq first) put the meaning in simple Hindi and write a closing question;
 *      if that fails or looks wrong, the checked meaning of the list is used,
 *   3. draws a 4:5 image in Google Slides (text in the upper part; the bottom 35% stays empty, because on a phone the
 *      Facebook page name and caption cover the bottom of an image: user 17 Dec 2026),
 *   4. uploads it (Cloudinary) and schedules it in Buffer on the Facebook channel for today 08:00 IST (user: FB = morning).
 * No donation / Razorpay line in the caption (user, 15 Dec 2026).
 *
 * Script properties (all optional; the news project already has the keys):
 *   VED_MODE      "test" (default): draws the image and emails a preview, posts NOTHING; "live": posts
 *   VED_NEXT      index of the next verse (kept by the script)
 *   VED_LAST_DATE yyyy-MM-dd of the last live post (one post a day at most)
 * Run from the editor: vedSetup() once (installs the daily trigger), vedPreview() to see the next image by email,
 * vedNow() to run now (respects VED_MODE and ignores the weekday), vedStop() removes the trigger.
 */

// Own settings object (not added to CFG), so the order the files load in does not matter.
const VEDC = {
  DAYS: [2, 4, 6],        // ISO weekdays: 1 = Mon ... 7 = Sun  → Tue, Thu, Sat
  HOUR: 5,                // trigger hour (IST); the post itself is scheduled for 08:00
  POST_AT: '08:00',        // 19 Dec, user: every platform posts at 08:00
  LATEST_HOUR: 11,        // later than this a missed post is skipped (FB = morning only)
  BOTTOM_EMPTY: 0.12,     // share of the image kept free at the bottom (the background photo shows there)
  START_DATE: '2026-12-21', // user, 18 Dec: the weekly plan (FB Tue/Thu/Sat, IG Mon/Wed/Fri) starts next week, nothing before this date
  LIVE: true,             // true since 18 Dec 2026 (user approved the preview). false: only a preview e-mail, nothing is posted.
  FB_NAME: 'Jeevan Darshan Ashram',
  // Instagram @bauddhadharma: Dhammapada images (user, 18 Dec 2026: Mon / Wed / Fri images, auto; Sunday = reel, made by hand)
  DHAMMA_DAYS: [1, 3, 5],
  DHAMMA_POST_AT: '08:00',
  DHAMMA_LATEST_HOUR: 12,
  DHAMMA_LIVE: true,      // true since 18 Dec 2026 (user: "done"). false: preview e-mail only. Needs the script property BUFFER_API_KEY_BAUDDHA (Buffer key of the account that has @bauddhadharma).
  DHAMMA_HANDLE: 'bauddhadharma',
  DHAMMA_TAGS: '#धम्मपद #गौतमबुद्ध #बुद्धवाणी #बौद्धधर्म #पालि #Buddha #Dhammapada',
  TAGS: '#उपनिषद #वेदमंत्र #सनातनदर्शन #भारतीयदर्शन #जीवनदर्शन',
};

/**
 * Verses. kind "upanishad" or "veda" (the header of the image). lines: the Sanskrit, one line each.
 * ref: meaning in simple Hindi, checked by hand: used as the guide for the AI and as the fallback.
 * Already posted before this list (do not add): ईशावास्य 1, "ॐ पूर्णमदः", बृहदारण्यक 2.3.6 "नेति नेति".
 */
/** Background photo searches on Wikimedia Commons (every word in the file name): nature / temples only, no faces. Tried in order. */
const VED_BG = [['Himalayas', 'Himalayas Nepal'], ['Varanasi ghat dawn', 'Varanasi ghat'], ['lotus flower', 'lotus'],
  ['Ganges river sunrise', 'Ganges'], ['Himalayas Nepal', 'Himalayas'], ['banyan tree', 'banyan'], ['temple sunrise', 'diya lamp']];
const DHAMMA_BG = [
  ['File:Large Gautama Buddha statue in Buddha Park of Ravangla, Sikkim.jpg', 'File:Great Buddha (Bodh Gaya), Bihar, India.jpg'],
  ['File:Great Buddha (Bodh Gaya), Bihar, India.jpg', 'File:Buddha statue at Buddha Park of Ravangla, Sikkim, India (1).jpg'],
  ['File:Golden Buddha Statue, Main Shrine Hall, Thai Buddha Vihara, Sarnath.jpg', 'File:Great Buddha (Bodh Gaya), Bihar, India.jpg'],
  ['File:Naga Buddha statue at Thai Buddha Vihara, Sarnath.jpg', 'File:Great Buddha (Bodh Gaya), Bihar, India.jpg'],
  ['File:Buddha statue at Buddha Park of Ravangla, Sikkim, India (1).jpg', 'File:Great Buddha (Bodh Gaya), Bihar, India.jpg'],
  ['File:Buddha statue in The Great Hall of Vajradhamma.jpg', 'File:Great Buddha (Bodh Gaya), Bihar, India.jpg'],
  ['File:Mucalinda Buddha statue at Ancient City (Muang Boran), Thailand.jpg', 'File:Great Buddha (Bodh Gaya), Bihar, India.jpg']];
// Checked by eye on 18 Dec: real photos of the Buddha's statues (an entry starting with "File:" is an exact Commons file).
// Not wanted: scans of old book pages, which a plain search also returns. The Buddha is always in the picture (user, 18 Dec).

const VED_SLOKAS = [
  { kind: 'upanishad', src: 'बृहदारण्यक उपनिषद् 1.3.28', lines: ['असतो मा सद्गमय।', 'तमसो मा ज्योतिर्गमय।', 'मृत्योर्मा अमृतं गमय॥'],
    ref: 'मुझे असत्य से सत्य की ओर, अंधकार से प्रकाश की ओर और मृत्यु से अमरता की ओर ले चलो।' },
  { kind: 'upanishad', src: 'मुण्डक उपनिषद् 3.1.6', lines: ['सत्यमेव जयते नानृतं', 'सत्येन पन्था विततो देवयानः॥'],
    ref: 'जीत सत्य की ही होती है, असत्य की नहीं। सत्य से ही वह मार्ग बना है जिस पर चलकर ऋषि परम लक्ष्य तक पहुँचते हैं।' },
  { kind: 'upanishad', src: 'कठ उपनिषद् 1.3.14', lines: ['उत्तिष्ठत जाग्रत प्राप्य वरान्निबोधत।', 'क्षुरस्य धारा निशिता दुरत्यया', 'दुर्गं पथस्तत्कवयो वदन्ति॥'],
    ref: 'उठो, जागो और श्रेष्ठ ज्ञानियों के पास जाकर समझो। ज्ञानी कहते हैं कि यह मार्ग छुरे की तेज़ धार पर चलने जितना कठिन है।' },
  { kind: 'upanishad', src: 'छान्दोग्य उपनिषद् 6.8.7', lines: ['स य एषोऽणिमैतदात्म्यमिदं सर्वं', 'तत्सत्यं स आत्मा तत्त्वमसि श्वेतकेतो॥'],
    ref: 'जो यह सूक्ष्म तत्त्व है, वही इस सबका आत्मा है और वही सत्य है। हे श्वेतकेतु, वह तुम ही हो।' },
  { kind: 'upanishad', src: 'तैत्तिरीय उपनिषद् 2.9.1', lines: ['यतो वाचो निवर्तन्ते अप्राप्य मनसा सह।', 'आनन्दं ब्रह्मणो विद्वान्', 'न बिभेति कदाचन॥'],
    ref: 'जहाँ से वाणी मन के साथ उसे पाए बिना लौट आती है, उस ब्रह्म के आनंद को जानने वाला कभी नहीं डरता।' },
  { kind: 'veda', src: 'ऋग्वेद 1.89.1', lines: ['आ नो भद्राः क्रतवो यन्तु विश्वतो', 'ऽदब्धासो अपरीतास उद्भिदः॥'],
    ref: 'सब ओर से हमारे पास कल्याणकारी, अबाधित और अपराजेय विचार आएँ।' },
  { kind: 'upanishad', src: 'ईशावास्य उपनिषद् 15', lines: ['हिरण्मयेन पात्रेण सत्यस्यापिहितं मुखम्।', 'तत्त्वं पूषन्नपावृणु सत्यधर्माय दृष्टये॥'],
    ref: 'सत्य का मुख सोने जैसे चमकदार आवरण से ढका है। हे पूषन्, सत्य के दर्शन के लिए उस आवरण को हटा दीजिए।' },
  { kind: 'veda', src: 'ऋग्वेद 1.164.46', lines: ['एकं सद् विप्रा बहुधा वदन्ति', 'अग्निं यमं मातरिश्वानमाहुः॥'],
    ref: 'सत्य एक ही है, ज्ञानी उसे अनेक नामों से पुकारते हैं।' },
  { kind: 'upanishad', src: 'ईशावास्य उपनिषद् 11', lines: ['विद्यां चाविद्यां च यस्तद्वेदोभयं सह।', 'अविद्यया मृत्युं तीर्त्वा विद्ययामृतमश्नुते॥'],
    ref: 'जो विद्या और अविद्या दोनों को साथ जानता है, वह अविद्या से मृत्यु को पार करता है और विद्या से अमरता पाता है।' },
  { kind: 'veda', src: 'ऋग्वेद 10.191.2', lines: ['संगच्छध्वं संवदध्वं', 'सं वो मनांसि जानताम्॥'],
    ref: 'साथ चलो, साथ बोलो और तुम्हारे मन एक-दूसरे को समझें।' },
  { kind: 'upanishad', src: 'ईशावास्य उपनिषद् 6', lines: ['यस्तु सर्वाणि भूतान्यात्मन्येवानुपश्यति।', 'सर्वभूतेषु चात्मानं ततो न विजुगुप्सते॥'],
    ref: 'जो सब प्राणियों को अपने ही आत्मा में और अपने आत्मा को सब प्राणियों में देखता है, वह किसी से घृणा नहीं करता।' },
  { kind: 'upanishad', src: 'मुण्डक उपनिषद् 2.2.10', lines: ['न तत्र सूर्यो भाति न चन्द्रतारकं', 'नेमा विद्युतो भान्ति कुतोऽयमग्निः।', 'तमेव भान्तमनुभाति सर्वं', 'तस्य भासा सर्वमिदं विभाति॥'],
    ref: 'वहाँ न सूर्य चमकता है, न चंद्रमा-तारे, न बिजली, फिर अग्नि की क्या बात। उसी के प्रकाश से यह सब प्रकाशित होता है।' },
  { kind: 'veda', src: 'यजुर्वेद 36.18', lines: ['मित्रस्य मा चक्षुषा सर्वाणि भूतानि समीक्षन्ताम्।', 'मित्रस्याहं चक्षुषा सर्वाणि भूतानि समीक्षे॥'],
    ref: 'सब प्राणी मुझे मित्र की दृष्टि से देखें और मैं भी सब प्राणियों को मित्र की दृष्टि से देखूँ।' },
  { kind: 'upanishad', src: 'कठ उपनिषद् 1.2.23', lines: ['नायमात्मा प्रवचनेन लभ्यो', 'न मेधया न बहुना श्रुतेन।', 'यमेवैष वृणुते तेन लभ्यः॥'],
    ref: 'यह आत्मा केवल प्रवचन, बुद्धि या बहुत सुनने से नहीं मिलता। यह उसी को मिलता है जिसे यह स्वयं चुनता है।' },
  { kind: 'upanishad', src: 'छान्दोग्य उपनिषद् 3.14.1', lines: ['सर्वं खल्विदं ब्रह्म तज्जलानिति शान्त उपासीत॥'],
    ref: 'यह सब कुछ ब्रह्म ही है। उसी से उत्पन्न, उसी में लीन और उसी में जीता हुआ। इसलिए शांत होकर उसकी उपासना करो।' },
  { kind: 'veda', src: 'अथर्ववेद 12.1.12', lines: ['माता भूमिः पुत्रोऽहं पृथिव्याः॥'],
    ref: 'भूमि मेरी माता है और मैं पृथ्वी का पुत्र हूँ।' },
  { kind: 'upanishad', src: 'श्वेताश्वतर उपनिषद् 3.8', lines: ['वेदाहमेतं पुरुषं महान्तम्', 'आदित्यवर्णं तमसः परस्तात्।', 'तमेव विदित्वाति मृत्युमेति', 'नान्यः पन्था विद्यतेऽयनाय॥'],
    ref: 'मैं उस महान पुरुष को जानता हूँ जो सूर्य जैसा तेजस्वी और अंधकार से परे है। उसे जानकर ही मनुष्य मृत्यु को पार करता है, इसके लिए दूसरा मार्ग नहीं है।' },
  { kind: 'upanishad', src: 'केन उपनिषद् 1.3', lines: ['न तत्र चक्षुर्गच्छति न वाग्गच्छति नो मनः।', 'न विद्मो न विजानीमो यथैतदनुशिष्यात्॥'],
    ref: 'वहाँ न आँख पहुँचती है, न वाणी, न मन। हम नहीं जानते कि उसे कैसे समझाया जाए।' },
  { kind: 'upanishad', src: 'बृहदारण्यक उपनिषद् 1.4.10', lines: ['तदात्मानमेवावेदहं ब्रह्मास्मीति', 'तस्मात्तत्सर्वमभवत्॥'],
    ref: 'उसने अपने आप को ही जाना कि "मैं ब्रह्म हूँ"। इसी जानने से वह सब कुछ हो गया।' },
  { kind: 'upanishad', src: 'कठ / तैत्तिरीय शान्तिपाठ', lines: ['सह नाववतु सह नौ भुनक्तु', 'सह वीर्यं करवावहै।', 'तेजस्वि नावधीतमस्तु मा विद्विषावहै॥'],
    ref: 'ईश्वर हम दोनों की साथ रक्षा करे और साथ पालन करे। हम साथ मिलकर बल से काम करें, हमारा पढ़ा हुआ तेजस्वी हो और हम आपस में द्वेष न करें।' },
  { kind: 'veda', src: 'ऋग्वेद 1.1.1', lines: ['अग्निमीळे पुरोहितं यज्ञस्य देवमृत्विजम्।', 'होतारं रत्नधातमम्॥'],
    ref: 'मैं उस अग्नि की स्तुति करता हूँ जो यज्ञ के पुरोहित, देव और ऋत्विज हैं और श्रेष्ठ रत्नों को देने वाले हैं।' },
  { kind: 'upanishad', src: 'मुण्डक उपनिषद् 3.2.9', lines: ['स यो ह वै तत्परमं ब्रह्म वेद', 'ब्रह्मैव भवति॥'],
    ref: 'जो उस परम ब्रह्म को जान लेता है, वह स्वयं ब्रह्म ही हो जाता है।' },
];

// ---------- scheduling ----------

function vedSetup() {
  deleteTriggers_('vedRun');
  ScriptApp.newTrigger('vedRun').timeBased().everyDays(1).atHour(VEDC.HOUR).nearMinute(0).inTimezone(CFG.TZ).create();
  if (!prop_('VED_MODE', '')) props_().setProperty('VED_MODE', 'test');
  console.log('Ved image trigger installed: every day at about ' + VEDC.HOUR + ' h IST, posts on ' + VEDC.DAYS.join(',') +
    ' (ISO weekdays). Mode: ' + prop_('VED_MODE', 'test') + '. Verses left: ' + (VED_SLOKAS.length - vedNext_()));
}

function vedStop() {
  props_().setProperty('VED_STOPPED', '1');
  deleteTriggers_('vedRun');
  console.log('Ved image trigger removed.');
}

function vedNext_() {
  return Math.max(0, Number(prop_('VED_NEXT', '0')) || 0);
}

function vedIsLive_() {
  return VEDC.LIVE || prop_('VED_MODE', 'test').toLowerCase() === 'live';
}

/**
 * Called by the news trigger (hourlyRun, every 15 min): installs the daily vedRun trigger by itself the first time, so
 * nobody has to run vedSetup by hand, and e-mails a preview of the first image once. vedStop() switches this off.
 */
function vedEnsureTrigger_() {
  if (prop_('VED_STOPPED', '') === '1') return;
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'vedRun')) vedSetup();
  if (prop_('VED_PREVIEW7_SENT', '') !== '1') {
    props_().setProperty('VED_PREVIEW7_SENT', '1');
    scheduleOnce_('vedPreview', 1);
  }
  if (prop_('DHAMMA_PREVIEW7_SENT', '') !== '1') {
    props_().setProperty('DHAMMA_PREVIEW7_SENT', '1');
    scheduleOnce_('dhammaPreview', 3);
  }
}

/** Daily trigger: posts only on VEDC.DAYS, once a day. */
function vedRun() {
  if (nowIst_('yyyy-MM-dd') < VEDC.START_DATE) {
    console.log('Ved/Dhammapada images start on ' + VEDC.START_DATE + '.');
    return;
  }
  if (CFG.POSTING_STOPPED) {
    console.log('Posting is stopped (CFG.POSTING_STOPPED); no Ved image.');
    return;
  }
  const dow = Number(nowIst_('u'));
  if (VEDC.DAYS.indexOf(dow) >= 0) {
    try { vedPostNext_(); } catch (e) { vedFail_('Ved image (Facebook) failed', e); }
  } else {
    console.log('Ved image: not a Facebook posting day (weekday ' + dow + ').');
  }
  if (VEDC.DHAMMA_DAYS.indexOf(dow) >= 0) {
    try { dhammaPostNext_(); } catch (e) { vedFail_('Dhammapada image (Instagram) failed', e); }
  }
}

function vedFail_(subject, e) {
  console.error(subject + ': ' + e.message);
  notify_(subject, [e.message], [], true);
}

/** Run from the editor: one run now (VED_MODE decides whether it posts), ignoring the weekday. */
function vedNow() {
  vedPostNext_();
}

/** Run from the editor: draws the next verse and emails the image, posts nothing. */
function vedPreview() {
  const built = vedBuild_(vedNext_());
  notify_('Ved image preview: ' + built.sloka.src, [built.caption], [built.png], true);
  console.log('Preview emailed. Next verse: ' + built.sloka.src);
}

// ---------- one post ----------

function vedPostNext_() {
  const today = nowIst_('yyyy-MM-dd');
  if (vedIsLive_() && prop_('VED_LAST_DATE', '') === today) {
    console.log('Ved image: already posted today.');
    return;
  }
  const idx = vedNext_();
  if (idx >= VED_SLOKAS.length) {
    notify_('Ved images: the verse list is finished', ['All ' + VED_SLOKAS.length + ' verses are used. Add new ones to VED_SLOKAS in Ved.js.'], [], true);
    console.log('Ved image: the verse list is finished.');
    return;
  }
  const built = vedBuild_(idx);
  if (!vedIsLive_()) {
    notify_('Ved image (test, not posted): ' + built.sloka.src, [built.caption], [built.png], true);
    console.log('Ved image built in test mode, preview emailed (VED_MODE=live posts it).');
    return;
  }
  const url = uploadImage_(built.png);
  const post = vedBufferPost_(url, built.caption);
  props_().setProperties({ VED_NEXT: String(idx + 1), VED_LAST_DATE: today, VED_LAST_ID: post.id || '' });
  notify_('Ved image sent to Buffer: ' + built.sloka.src, [built.caption + '\n\nBuffer: ' + (post.id || '') + ' (due ' + (post.dueAt || 'now') + ')'], [built.png]);
  console.log('Ved image sent to Buffer: ' + built.sloka.src + ' ' + (post.id || ''));
}

/** Draws the image of verse `idx` and writes its caption: {sloka, arth, question, caption, png}. */
function vedBuild_(idx) {
  const sloka = VED_SLOKAS[idx];
  if (!sloka) throw new Error('No verse number ' + idx);
  return vedBuildFrom_(sloka, idx);
}

/** Header of the image and caption for a verse; Dhammapada verses (kind "dhamma") also end with the follow line. */
function vedBuildFrom_(sloka, idx) {
  const ai = vedAi_(sloka);
  const arth = ai.arth;
  const dhamma = sloka.kind === 'dhamma';
  // Upanishad / Veda: the name of the text goes in the header ("बृहदारण्यक उपनिषद् का मंत्र"), the verse number stays in the source line.
  const textName = String(sloka.src).replace(/\s*[\d.]+\s*$/, '').trim();
  const header = dhamma ? sloka.src : textName + ' का मंत्र —'; // Dhammapada: book, verse and chapter on top (user, 18 Dec)
  const caption = header + '\n\n' + sloka.lines.join('\n') + '\n\nअर्थ: ' + arth + (ai.english ? '\n\nMeaning in English: ' + ai.english : '') + (dhamma ? '' : '\n\n🙏 ' + sloka.src) +
    (ai.question ? '\n\n' + ai.question : '') +
    (dhamma ? '\n\nFollow करें @' + VEDC.DHAMMA_HANDLE + '\n\n' + VEDC.DHAMMA_TAGS : '\n\n' + VEDC.TAGS);
  const pool = dhamma ? DHAMMA_BG : VED_BG;
  const bg = vedBackground_(pool[(idx || 0) % pool.length]);
  const problems = vedLayoutProblems_(sloka, arth);
  if (problems.length) throw new Error('Image does not fit: ' + problems.join('; '));
  const png = vedRender_(sloka, arth, header, bg);
  return { sloka: sloka, arth: arth, question: ai.question, caption: caption + (bg && bg.credit ? '\n\n📷 ' + bg.credit : ''), png: png, photo: bg ? bg.credit : '' };
}

/**
 * The AI (Groq first, like the news) writes the meaning in simple Hindi from the verse and its checked reference meaning,
 * and a closing question. Anything odd (too long, Latin letters, donation words, a failed call) → the checked meaning.
 */
function vedAi_(sloka) {
  const fallback = { arth: sloka.ref, question: 'आपको यह मंत्र कैसा लगा? कमेंट में लिखिए।' };
  if (!hasAiKey_()) return fallback;
  const schema = {
    type: 'OBJECT',
    properties: { arth: { type: 'STRING' }, english: { type: 'STRING' }, question: { type: 'STRING' } },
    required: ['arth', 'english', 'question'],
  };
  const who = sloka.kind === 'dhamma' ? 'बौद्ध धम्मपद' : 'वेद-उपनिषद';
  const prompt = 'आप ' + who + ' के विद्वान हैं और सरल हिंदी लिखते हैं।\n' +
    (sloka.kind === 'dhamma' ? 'गाथा (' : 'मंत्र (') + sloka.src + '):\n' + sloka.lines.join('\n') + '\n\n' +
    'जाँचा हुआ भावार्थ (यही आधार है): ' + sloka.ref + '\n\n' +
    'काम: 1) "arth": इसी भावार्थ को आम पाठक के लिए सरल, सुंदर हिंदी में विस्तार से 4-5 वाक्यों में लिखिए (280 से 340 अक्षर, यानी लगभग 6 पंक्तियाँ): पहले वाक्य में शब्दों का सीधा अर्थ, फिर भाव की व्याख्या, अंत में एक वाक्य में जीवन के लिए इसका संदेश। ' +
    (sloka.kind === 'dhamma' ? 'इसे "श्लोक" मत कहिए, "गाथा" कहिए। ' : '') +
    'संस्कृत या पालि की पंक्तियाँ दोहराइए या "का अर्थ है" कहकर एक-एक पंक्ति मत समझाइए; सीधे हिंदी में भाव लिखिए। ' +
    'मूल पाठ में जो नहीं है वह मत जोड़िए, कोई नई कहानी, तारीख़, नाम या दावा नहीं, अंग्रेज़ी नहीं। ' +
    '2) "english": इसी भावार्थ का सरल, साफ़ अंग्रेज़ी अनुवाद 2-3 वाक्यों में (150 से 300 अक्षर), केवल अंग्रेज़ी में, देवनागरी नहीं; मूल पाठ में जो नहीं है वह मत जोड़िए। ' +
    '3) "question": दर्शक से एक छोटा विचारशील सवाल (अधिकतम 70 अक्षर), जैसे "आप इसे अपने जीवन में कहाँ देखते हैं?"। ' +
    'JSON में केवल arth, english और question दीजिए।';
  let why = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = askJson_(prompt + (why ? '\nपिछला उत्तर ठीक नहीं था (' + why + '); इस बार सुधारकर दीजिए।' : ''), schema, 'ved-arth');
      const arth = String(r.arth || '').replace(/\s+/g, ' ').trim();
      const question = String(r.question || '').replace(/\s+/g, ' ').trim();
      const n = Array.from(arth).length;
      if (!arth || n < 240) why = 'बहुत छोटा, 280 से 340 अक्षर लिखिए';
      else if (n > 380) why = 'बहुत लंबा, 340 अक्षर से कम रखिए';
      else if (/[A-Za-z]/.test(arth) || /[A-Za-z]/.test(question)) why = 'अंग्रेज़ी अक्षर नहीं होने चाहिए';
      else if (/razorpay|सहयोग|donat|दान/i.test(arth + question)) why = 'दान या सहयोग का ज़िक्र नहीं होना चाहिए';
      else if (!question || Array.from(question).length > 80) why = 'सवाल 70 अक्षर से छोटा हो';
      else {
        // English meaning for the caption (user, 18 Dec: a viewer asked for it). Not drawn on the image. A bad one is dropped, the post still goes.
        const english = String(r.english || '').replace(/\s+/g, ' ').trim();
        const en = Array.from(english).length;
        const enOk = en >= 80 && en <= 420 && !/[ऀ-ॿ]/.test(english) && !/razorpay|donat|donation/i.test(english);
        if (enOk) return { arth: arth, english: english, question: question };
        why = 'english अनुवाद 150-300 अक्षर का, केवल अंग्रेज़ी में हो';
        if (attempt === 1) return { arth: arth, english: '', question: question };
      }
      console.warn('Ved AI answer rejected (' + why + ').');
    } catch (e) {
      console.warn('Ved AI failed (' + e.message + ').');
      break;
    }
  }
  console.warn('Using the checked meaning instead.');
  return fallback;
}

// ---------- the image ----------

const VED = {
  BG: '#0B0907', GOLD: '#FFCF4A', CREAM: '#F4E6C8', SOFT: '#C9B98F', LINE: '#5A4720',
  TOP: 170, SIDE: 90,
};

function vedLimit_() {
  return Math.round(CFG.H * (1 - VEDC.BOTTOM_EMPTY)) - 30; // text must end above this (1350 * 0.88 - 30 = 1158)
}

/** Sizes that fit, largest first: {ss: Sanskrit size, as: meaning size, ... heights}. null when nothing fits. */
function vedPlan_(sloka, arth) {
  const W = CFG.W - 2 * VED.SIDE;
  const chipH = 70;
  const srcH = sloka.kind === 'dhamma' ? 0 : 52;
  for (const ss of [62, 58, 54, 50, 46, 42, 38]) {
    const clear = sloka.lines.every(l => {
      const est = Array.from(l).length * 0.40 * ss; // measured: about 0.40 em per character in this font
      return est <= W - 40 || est >= W * 1.3;       // a line that only just fits would leave the "॥" alone on the next line
    });
    if (!clear) continue;
    const sl = sloka.lines.reduce((n, l) => n + wrapLines_(l, ss, W - 90, 700).length, 0); // 90 px spare: Slides breaks earlier than the estimate and would leave the "॥" alone
    const sH = sl * ss * 1.5;
    for (const as of [42, 40, 38, 36, 34, 32, 30]) {
      const al = wrapLines_(arth, as, W, 500).length;
      const aH = al * as * 1.5;
      const total = chipH + 44 + sH + 40 + 34 + 28 + aH + 36 + srcH;
      if (al <= 9 && VED.TOP + total <= vedLimit_()) return { ss: ss, as: as, sH: sH, aH: aH, total: total, srcH: srcH, chipH: chipH };
    }
  }
  return null;
}

function vedLayoutProblems_(sloka, arth) {
  return vedPlan_(sloka, arth) ? [] : ['verse and meaning do not fit above the empty bottom area: ' + sloka.src];
}

/** One photo from the Commons file page (an exact title) or a search: {url, page, credit} list. */
function vedCommonsFile_(title) {
  const params = {
    action: 'query', format: 'json', titles: title, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: '1600', iiextmetadatafilter: 'LicenseShortName|Artist',
  };
  const url = 'https://commons.wikimedia.org/w/api.php?' + Object.keys(params).map(k => k + '=' + encodeURIComponent(params[k])).join('&');
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { 'Api-User-Agent': 'TheLumenHindiBot/1.0' } });
  if (res.getResponseCode() !== 200) return [];
  const pages = ((JSON.parse(res.getContentText()).query || {}).pages) || {};
  return Object.keys(pages).map(k => pages[k]).map(p => {
    const ii = (p.imageinfo || [])[0];
    if (!ii || !/image\/(jpeg|png)/.test(ii.mime || '')) return null;
    const meta = ii.extmetadata || {};
    const artist = visibleText_(String((meta.Artist || {}).value || '')).trim().slice(0, 60);
    const licence = String((meta.LicenseShortName || {}).value || '').trim();
    return { url: ii.thumburl || ii.url, page: ii.descriptionurl || '', credit: [artist, 'Wikimedia Commons', licence].filter(Boolean).join(' / ') };
  }).filter(Boolean);
}

/** Downloads a JPEG/PNG for the background. Portrait photos are fine (the picture is cropped like CSS "cover"). */
function vedDownload_(url) {
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true, headers: { Accept: 'image/jpeg,image/png;q=0.9' } });
  if (res.getResponseCode() !== 200) return null;
  const bytes = res.getContent();
  const info = imageInfo_(bytes);
  if (!info || info.w < 900 || info.w * info.h > 25e6 || bytes.length > 15e6 || info.w / info.h < 0.55) return null;
  return { blob: Utilities.newBlob(bytes, info.mime, 'photo.' + info.ext), w: info.w, h: info.h };
}

/** A background photo from Wikimedia Commons for the first search (or exact file) that gives a usable one: {blob, w, h, credit} or null. */
function vedBackground_(queries) {
  const deadline = Date.now() + 60000;
  for (const q of queries) {
    try {
      const list = /^File:/.test(q) ? vedCommonsFile_(q) : commonsImages_([q], deadline);
      for (const c of list) {
        const ph = vedDownload_(c.url);
        if (ph) return { blob: ph.blob, w: ph.w, h: ph.h, credit: c.credit };
      }
    } catch (e) {
      console.warn('Ved background "' + q + '": ' + e.message);
    }
  }
  console.warn('Ved: no background photo found for ' + queries.join(' / ') + '; plain dark image.');
  return null;
}

function vedRender_(sloka, arth, header, bg) {
  const p = vedPlan_(sloka, arth);
  const W = CFG.W;
  const id = DriveApp.getFileById(slidesTemplateId_()).makeCopy('ved ' + nowIst_('yyyy-MM-dd') + ' ' + sloka.src, rootFolder_()).getId();
  const pres = SlidesApp.openById(id);
  if (!isFourByFive_(pres)) throw new Error('The slide template is not 4:5.');
  const starter = pres.getSlides();
  const sl = pres.appendSlide(blankLayout_(pres));
  sl.getPageElements().forEach(e => e.remove());
  sl.getBackground().setSolidFill(VED.BG);
  if (bg) {
    // Photo like CSS "cover", then a dark veil so the gold and cream text stay readable. Parts outside the slide are cut on export.
    const k = Math.max(CFG.W / bg.w, CFG.H / bg.h);
    const iw = bg.w * k, ih = bg.h * k;
    sl.insertImage(bg.blob, P_((CFG.W - iw) / 2), P_((CFG.H - ih) / 2), P_(iw), P_(ih));
    const veil = sl.insertShape(SlidesApp.ShapeType.RECTANGLE, P_(0), P_(0), P_(CFG.W), P_(CFG.H));
    veil.getFill().setSolidFill(VED.BG, sloka.kind === 'dhamma' ? 0.62 : 0.72); // lighter for the Buddha pictures
    veil.getBorder().setTransparent();
  }

  rect_(sl, 0, 0, W, 10, VED.GOLD);
  let y = VED.TOP - 20 + Math.max(0, (vedLimit_() - VED.TOP - p.total) / 3);
  pill_(sl, header.replace(/\s*—\s*$/, ''), W / 2, y, { size: 34, weight: 800, fill: VED.GOLD, color: '#2A1A08', padX: 30, center: true });
  y += p.chipH + 44;

  textBox_(sl, sloka.lines.join('\n'), VED.SIDE, y, W - 2 * VED.SIDE, p.sH,
    { size: p.ss, weight: 700, color: VED.GOLD, align: 'center', lh: 1.5, valign: 'top' });
  y += p.sH + 40;

  rect_(sl, W / 2 - 220, y + 16, 180, 3, VED.LINE);
  rect_(sl, W / 2 + 40, y + 16, 180, 3, VED.LINE);
  textBox_(sl, 'अर्थ', W / 2 - 40, y, 80, 34, { size: 28, weight: 800, color: VED.SOFT, align: 'center' });
  y += 34 + 28;

  textBox_(sl, arth, VED.SIDE, y, W - 2 * VED.SIDE, p.aH, { size: p.as, weight: 500, color: VED.CREAM, align: 'center', lh: 1.5, valign: 'top' });
  y += p.aH + 36;

  if (sloka.kind !== 'dhamma') textBox_(sl, '🙏 ' + sloka.src, VED.SIDE, y, W - 2 * VED.SIDE, 44, { size: 30, weight: 700, color: VED.SOFT, align: 'center' });

  starter.forEach(s => s.remove());
  pres.saveAndClose();
  const png = exportSlides_(id)[0].setName('ved.png');
  DriveApp.getFileById(id).setTrashed(true);
  return png;
}

// ---------- Buffer (Facebook channel) ----------

/** The Facebook page channel in Buffer: {orgId, channelId, key, keyName}. Searched on the same Buffer keys as Instagram. */
function vedFbChannel_() {
  const orgId = prop_('VED_FB_ORG_ID', '');
  const channelId = prop_('VED_FB_CHANNEL_ID', '');
  const keyName = prop_('VED_FB_KEY_NAME', '');
  const key = keyName ? prop_(keyName, '') : '';
  if (orgId && channelId && key) return { orgId: orgId, channelId: channelId, key: key, keyName: keyName };
  const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const found = [];
  const seen = {};
  IG_KEY_PROPS.concat(['BUFFER_API_KEY_FACEBOOK']).forEach(name => {
    const k = prop_(name, '');
    if (!k || seen[k]) return;
    seen[k] = true;
    try {
      bufferGql_(GQL_ORGS, {}, k).account.organizations.forEach(org => {
        bufferGql_(GQL_CHANNELS, { orgId: org.id }, k).channels.forEach(ch => {
          if (ch.service === 'facebook' && [ch.name, ch.displayName].some(n => norm(n) === norm(VEDC.FB_NAME))) {
            found.push({ orgId: org.id, channelId: ch.id, key: k, keyName: name });
          }
        });
      });
    } catch (e) {
      console.warn('Could not list Buffer channels for ' + name + ': ' + e.message);
    }
  });
  if (found.length !== 1) {
    throw new Error('Facebook page "' + VEDC.FB_NAME + '" found ' + found.length + ' times in Buffer, expected 1.');
  }
  props_().setProperties({ VED_FB_ORG_ID: found[0].orgId, VED_FB_CHANNEL_ID: found[0].channelId, VED_FB_KEY_NAME: found[0].keyName });
  return found[0];
}

/** IST today at VEDC.POST_AT as an ISO time, or '' when it is already within 5 minutes / past. */
function vedDueAt_() {
  const at = nowIst_('yyyy-MM-dd') + 'T' + VEDC.POST_AT + ':00+05:30';
  return Date.parse(at) - Date.now() > 5 * 60000 ? at : '';
}

/** One image post on the Facebook page, scheduled for 08:00 today (or sent now if that has passed but it is still morning). */
function vedBufferPost_(imageUrl, caption) {
  if (CFG.POSTING_STOPPED) throw new Error('Posting is stopped (CFG.POSTING_STOPPED); nothing was sent to Buffer.');
  const ch = vedFbChannel_();
  const due = vedDueAt_();
  if (!due && Number(nowIst_('H')) >= VEDC.LATEST_HOUR) throw new Error('It is past ' + VEDC.LATEST_HOUR + ' h; the morning Facebook post is skipped.');
  const input = {
    channelId: ch.channelId,
    text: caption,
    assets: [{ image: { url: imageUrl } }],
    schedulingType: 'automatic',
    mode: due ? 'customScheduled' : 'shareNow',
    needsApproval: false,
    metadata: { facebook: { type: 'post' } },
  };
  if (due) input.dueAt = due;
  const r = bufferGql_(GQL_CREATE_POST, { input: input }, ch.key, true).createPost;
  if (r.message) throw new Error('Buffer refused the Facebook post: ' + r.message);
  return r.post;
}


// ---------- Instagram @bauddhadharma: Dhammapada images (Mon / Wed / Fri) ----------

/** Dhammapada verses (Pali in Devanagari, checked by hand). Gathas 1-4 were posted before and are not in this list. */
const DHAMMA_GATHAS = [
  { kind: 'dhamma', src: 'धम्मपद · गाथा 5 · यमकवग्ग', lines: ['न हि वेरेन वेरानि, सम्मन्तीध कुदाचनं।', 'अवेरेन च सम्मन्ति, एस धम्मो सनन्तनो॥'],
    ref: 'वैर से वैर कभी शांत नहीं होता, अवैर से ही शांत होता है। यही सनातन नियम है।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 183 · बुद्धवग्ग', lines: ['सब्बपापस्स अकरणं, कुसलस्स उपसम्पदा।', 'सचित्तपरियोदपनं, एतं बुद्धान सासनं॥'],
    ref: 'कोई पाप न करना, अच्छे कर्म करना और अपने चित्त को शुद्ध करना। यही बुद्धों की शिक्षा है।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 160 · अत्तवग्ग', lines: ['अत्ता हि अत्तनो नाथो, को हि नाथो परो सिया।', 'अत्तना हि सुदन्तेन, नाथं लभति दुल्लभं॥'],
    ref: 'मनुष्य स्वयं ही अपना स्वामी है, दूसरा कौन हो सकता है? अपने आप को साधकर ही दुर्लभ आश्रय मिलता है।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 223 · कोधवग्ग', lines: ['अक्कोधेन जिने कोधं, असाधुं साधुना जिने।', 'जिने कदरियं दानेन, सच्चेनालिकवादिनं॥'],
    ref: 'क्रोध को अक्रोध से, बुराई को भलाई से, कंजूसी को दान से और झूठ को सच से जीतो।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 103 · सहस्सवग्ग', lines: ['यो सहस्सं सहस्सेन, सङ्गामे मानुसे जिने।', 'एकञ्च जेय्यमत्तानं, स वे सङ्गामजुत्तमो॥'],
    ref: 'जो युद्ध में हज़ारों को जीत ले, उससे बड़ा विजेता वह है जो केवल अपने आप को जीत ले।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 204 · सुखवग्ग', lines: ['आरोग्यपरमा लाभा, सन्तुट्ठिपरमं धनं।', 'विस्सासपरमा ञाति, निब्बानं परमं सुखं॥'],
    ref: 'आरोग्य सबसे बड़ा लाभ, संतोष सबसे बड़ा धन, विश्वास सबसे बड़ा संबंधी और निर्वाण परम सुख है।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 81 · पण्डितवग्ग', lines: ['सेलो यथा एकघनो, वातेन न समीरति।', 'एवं निन्दापसंसासु, न समिञ्जन्ति पण्डिता॥'],
    ref: 'जैसे ठोस चट्टान को हवा हिला नहीं पाती, वैसे ही ज्ञानी निंदा और प्रशंसा में विचलित नहीं होते।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 21 · अप्पमादवग्ग', lines: ['अप्पमादो अमतपदं, पमादो मच्चुनो पदं।', 'अप्पमत्ता न मीयन्ति, ये पमत्ता यथा मता॥'],
    ref: 'सजगता अमरता का मार्ग है और लापरवाही मृत्यु का। सजग लोग नहीं मरते, लापरवाह मरे हुए जैसे हैं।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 50 · पुप्फवग्ग', lines: ['न परेसं विलोमानि, न परेसं कताकतं।', 'अत्तनोव अवेक्खेय्य, कतानि अकतानि च॥'],
    ref: 'दूसरों की भूल-चूक और उनके किए-अनकिए को मत देखो। अपने ही किए और न किए को देखो।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 80 · पण्डितवग्ग', lines: ['उदकं हि नयन्ति नेत्तिका, उसुकारा नमयन्ति तेजनं।', 'दारुं नमयन्ति तच्छका, अत्तानं दमयन्ति पण्डिता॥'],
    ref: 'नहर वाले पानी को, तीर बनाने वाले तीर को और बढ़ई लकड़ी को साधते हैं। ज्ञानी अपने आप को साधते हैं।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 276 · मग्गवग्ग', lines: ['तुम्हेहि किच्चमातप्पं, अक्खातारो तथागता।', 'पटिपन्ना पमोक्खन्ति, झायिनो मारबन्धना॥'],
    ref: 'प्रयास तुम्हें ही करना है, तथागत केवल मार्ग बताते हैं। ध्यान में लगकर चलने वाले बंधनों से मुक्त होते हैं।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 168 · लोकवग्ग', lines: ['उत्तिट्ठे नप्पमज्जेय्य, धम्मं सुचरितं चरे।', 'धम्मचारी सुखं सेति, अस्मिं लोके परम्हि च॥'],
    ref: 'उठो, प्रमाद मत करो, धर्म का सही आचरण करो। धर्म पर चलने वाला इस लोक और परलोक में सुखी रहता है।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 129 · दण्डवग्ग', lines: ['सब्बे तसन्ति दण्डस्स, सब्बे भायन्ति मच्चुनो।', 'अत्तानं उपमं कत्वा, न हनेय्य न घातये॥'],
    ref: 'सब दंड से काँपते हैं, सब मृत्यु से डरते हैं। सबको अपने जैसा जानकर न किसी को मारे, न मरवाए।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 372 · भिक्खुवग्ग', lines: ['नत्थि झानं अपञ्ञस्स, पञ्ञा नत्थि अझायतो।', 'यम्हि झानञ्च पञ्ञा च, स वे निब्बानसन्तिके॥'],
    ref: 'प्रज्ञा के बिना ध्यान नहीं और ध्यान के बिना प्रज्ञा नहीं। जिसमें दोनों हैं, वह निर्वाण के निकट है।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 6 · यमकवग्ग', lines: ['परे च न विजानन्ति, मयमेत्थ यमामसे।', 'ये च तत्थ विजानन्ति, ततो सम्मन्ति मेधगा॥'],
    ref: 'दूसरे नहीं जानते कि हम सब यहाँ मिटने वाले हैं। जो यह जान लेते हैं, उनके झगड़े वहीं शांत हो जाते हैं।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 165 · अत्तवग्ग', lines: ['अत्तना हि कतं पापं, अत्तना संकिलिस्सति।', 'अत्तना अकतं पापं, अत्तनाव विसुज्झति।', 'सुद्धी असुद्धि पच्चत्तं, नाञ्ञो अञ्ञं विसोधये॥'],
    ref: 'पाप स्वयं करने से मनुष्य मलिन होता है, न करने से शुद्ध। शुद्धि अपनी ही है, कोई दूसरे को शुद्ध नहीं कर सकता।' },
  { kind: 'dhamma', src: 'धम्मपद · गाथा 354 · तण्हावग्ग', lines: ['सब्बदानं धम्मदानं जिनाति, सब्बरसं धम्मरसो जिनाति।', 'सब्बरतिं धम्मरति जिनाति, तण्हक्खयो सब्बदुक्खं जिनाति॥'],
    ref: 'धर्म का दान, रस और आनंद सबसे बड़े हैं, और तृष्णा का क्षय सब दुःखों को जीत लेता है।' },
];

function dhammaNext_() {
  return Math.max(0, Number(prop_('DHAMMA_NEXT', '0')) || 0);
}

function dhammaIsLive_() {
  return VEDC.DHAMMA_LIVE || prop_('DHAMMA_MODE', 'test').toLowerCase() === 'live';
}

/** Run from the editor: draws the next Dhammapada image and e-mails it, posts nothing. */
function dhammaPreview() {
  const built = vedBuildFrom_(DHAMMA_GATHAS[Math.min(dhammaNext_(), DHAMMA_GATHAS.length - 1)], Math.min(dhammaNext_(), DHAMMA_GATHAS.length - 1));
  notify_('Dhammapada image preview: ' + built.sloka.src, [built.caption], [built.png], true);
  console.log('Dhammapada preview emailed: ' + built.sloka.src);
}

/** Run from the editor: one Dhammapada run now (DHAMMA_LIVE decides whether it posts), ignoring the weekday. */
function dhammaNow() {
  dhammaPostNext_();
}

function dhammaPostNext_() {
  const today = nowIst_('yyyy-MM-dd');
  if (dhammaIsLive_() && prop_('DHAMMA_LAST_DATE', '') === today) {
    console.log('Dhammapada image: already posted today.');
    return;
  }
  const idx = dhammaNext_();
  if (idx >= DHAMMA_GATHAS.length) {
    notify_('Dhammapada images: the verse list is finished', ['All ' + DHAMMA_GATHAS.length + ' verses are used. Add new ones to DHAMMA_GATHAS in Ved.js.'], [], true);
    return;
  }
  const built = vedBuildFrom_(DHAMMA_GATHAS[idx], idx);
  if (!dhammaIsLive_()) {
    notify_('Dhammapada image (test, not posted): ' + built.sloka.src, [built.caption], [built.png], true);
    console.log('Dhammapada image built in test mode, preview emailed.');
    return;
  }
  const url = uploadImage_(built.png);
  const post = dhammaBufferPost_(url, built.caption);
  props_().setProperties({ DHAMMA_NEXT: String(idx + 1), DHAMMA_LAST_DATE: today, DHAMMA_LAST_ID: post.id || '' });
  notify_('Dhammapada image sent to Buffer: ' + built.sloka.src, [built.caption + '\n\nBuffer: ' + (post.id || '') + ' (due ' + (post.dueAt || 'now') + ')'], [built.png]);
}

/** The Instagram channel @bauddhadharma in Buffer, found on the key in the script property BUFFER_API_KEY_BAUDDHA. */
function dhammaChannel_() {
  const key = mustProp_('BUFFER_API_KEY_BAUDDHA');
  const saved = prop_('DHAMMA_IG_CHANNEL_ID', '');
  if (saved) return { channelId: saved, key: key };
  const found = [];
  bufferGql_(GQL_ORGS, {}, key).account.organizations.forEach(org => {
    bufferGql_(GQL_CHANNELS, { orgId: org.id }, key).channels.forEach(ch => {
      if (ch.service === 'instagram' && [ch.name, ch.displayName].some(n => String(n || '').toLowerCase().replace(/^@/, '') === VEDC.DHAMMA_HANDLE)) {
        found.push(ch.id);
      }
    });
  });
  if (found.length !== 1) throw new Error('Instagram @' + VEDC.DHAMMA_HANDLE + ' found ' + found.length + ' times on BUFFER_API_KEY_BAUDDHA, expected 1.');
  props_().setProperty('DHAMMA_IG_CHANNEL_ID', found[0]);
  return { channelId: found[0], key: key };
}

function dhammaBufferPost_(imageUrl, caption) {
  if (CFG.POSTING_STOPPED) throw new Error('Posting is stopped (CFG.POSTING_STOPPED); nothing was sent to Buffer.');
  const ch = dhammaChannel_();
  const at = nowIst_('yyyy-MM-dd') + 'T' + VEDC.DHAMMA_POST_AT + ':00+05:30';
  const due = Date.parse(at) - Date.now() > 5 * 60000 ? at : '';
  if (!due && Number(nowIst_('H')) >= VEDC.DHAMMA_LATEST_HOUR) throw new Error('It is past ' + VEDC.DHAMMA_LATEST_HOUR + ' h; the morning Instagram post is skipped.');
  const input = {
    channelId: ch.channelId,
    text: caption,
    assets: [{ image: { url: imageUrl } }],
    schedulingType: 'automatic',
    mode: due ? 'customScheduled' : 'shareNow',
    needsApproval: false,
    metadata: { instagram: { type: 'post', shouldShareToFeed: true } },
  };
  if (due) input.dueAt = due;
  const r = bufferGql_(GQL_CREATE_POST, { input: input }, ch.key, true).createPost;
  if (r.message) throw new Error('Buffer refused the Instagram post: ' + r.message);
  return r.post;
}
