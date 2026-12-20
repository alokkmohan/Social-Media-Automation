# Instagram @maxtonnile: Google Apps Script से अपने-आप पोस्ट (tech)

12 दिसंबर 2026 (शाम) से इस script के tech पोस्ट Instagram **@maxtonnile** पर जाते हैं (slides पर नाम "MAXTONNILE"
और "M" badge)। उससे पहले 8–12 दिसंबर @aalokmohan पर, और उससे पहले @thelumenhindi पर।
Account बदलना हो तो `Config.js` में `HANDLE`, `BRAND`, `MONOGRAM` बदलें, फिर Buffer में वह account जोड़ें
(script नया account ख़ुद ढूँढ लेता है; जाँच के लिए **setup** चला सकते हैं)।

रोकना हो तो `Config.js` में `POSTING_STOPPED: true` करके push करें: कोई run पोस्ट नहीं करता और अगला trigger
सारे triggers हटा देता है (फिर चालू: `false`, push, **setup**)। 12 दिसंबर को थोड़ी देर के लिए यही किया था।

Laptop बंद रहे तब भी चलती है। Claude के token नहीं लगते: लिखने और जाँचने का काम Gemini की free API करती है।

Instagram handle अब `Config.js` के `HANDLE` में है (15 दिसंबर से **@autonews.ai**, slides पर "AI NEWS")।

**रोज़ (17 दिसंबर 2026 से):**

| समय | क्या | कहाँ से |
|---|---|---|
| हर 15 मिनट, दिन-रात | Google News **मुख्य समाचार** और **खेल** पेज पर पिछले 6 घंटे में आई हर नई ख़बर, बारी-बारी से, **reel** बनकर (नीचे देखें) | यह script (function **hourlyRun**, Groq से) |
| बंद | दोपहर 1 बजे पुराना पोस्ट (`REPOST_ON: false`), दोपहर 4 बजे carousel (`RUN_HOURS: []`), 16 दिसंबर से | |

**17 दिसंबर से: Google News के पेज से हर ख़बर** (user: "post kam kyo aa rahi hai", फिर "yaha se dekho kam se kam
https://news.google.com/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRFZxYUdjU0FtaHBHZ0pKVGlnQVAB?ceid=IN:hi&oc=3 samachar aa jaya kare",
"jo faltu ke niyam kanoon ho hata do, mujhe mukhya samachar se har news mere account me chahiye", "jaise hi google news update
ho news aani chahiye", और खेल का पेज "yaha se bhi ... sports")। पहले (16 दिसंबर) ख़बर सिर्फ़ 8, 13, 16, 20 बजे देखी जाती थी और
AI चुनता था; कुछ "trending" न लगे तो कुछ नहीं जाता था, इसलिए दिन में 1-2 पोस्ट ही आते थे। अब:
- हर 15 मिनट (`NEWS_EVERY_MIN`) दोनों पेज के RSS (`MAIN_NEWS_FEEDS`) पढ़े जाते हैं; पिछले 6 घंटे (`MAIN_NEWS_FRESH_HOURS`) की
  ख़बरें, Google के क्रम में, बारी-बारी (मुख्य #1, खेल #1, मुख्य #2 ...); जो पहले जा चुकी है वह नहीं। कोई AI picker नहीं।
- सिर्फ़ राशिफल और "एक क्लिक में पढ़ें... अहम ख़बरें" जैसे round-up छोड़े जाते हैं।
- इन ख़बरों पर "fake/gossip" वाला AI reject और "पुरानी ख़बर" वाली तारीख़ जाँच नहीं लगती (AI नई ख़बरें नहीं जानता था और
  असली BBC/Jagran ख़बरों को "fabricated" कह देता था)। ख़बर का ब्योरा: वही ख़बर दूसरे 4-5 अख़बारों के शीर्षक (Google News
  item से) AI को दिए जाते हैं। Google के article links script नहीं पढ़ सकता, इसलिए photo ज़्यादातर Wikimedia Commons से।
- एक run में 4 ख़बरें तक आज़माई जाती हैं; कोई न बने तो log में "skipped" row, कारण के साथ (email नहीं)।
- Google कभी Apps Script को 429 (बहुत ज़्यादा requests) देता है: एक बार और, फिर backup पेज (हिंदी "खास खबरें")।
- **20 दिसंबर 2026 से गिनती की कोई सीमा नहीं** (user: "Maine koi sima tay nahi ki. Jitni bhi aaye. ... har jo google par
  breaking news ho wo aani chahiye")। पहले दिन में 12 थी (`HOURLY_SAFETY_MAX`), जो दोपहर तक पूरी हो जाती थी और फिर रात 12 तक कुछ
  नहीं आता था। अब हर ~30 मिनट पर एक (`HOURLY_MIN_GAP_MIN: 25`), दिन-रात। जो बचा है वह free accounts की सीमा है:
  - Google: triggers को दिन के करीब 90 मिनट। ख़बरें 24 घंटे में `NEWS_RUNTIME_MIN` (76) तक लेती हैं, बाक़ी Ved/Dhammapada के लिए;
    80% होने पर घंटे में एक। हिसाब: property `RUNTIME_BY_HOUR`। अंदाज़: 100 s की reel → ~42 ख़बरें, 220 s → ~22।
  - Buffer: पूरे account की 30 दिन में 3000 requests (YouTube/Facebook tools भी)। `BUFFER_KEEP_30D` (150) से कम बचें तो ख़बरें
    रुकती हैं (property `BUFFER_LEFT_30D`)। सारे posts का status एक ही request में (`bufferSnapshot_`), करीब 55 requests रोज़।
  - समय बचाने के लिए: slides की AI-जाँच बंद (`NEWS_IMAGE_CHECK`), एक ख़बर पर ज़्यादा से ज़्यादा 5 photo जाँच, 2 photo काफ़ी।
- **मिले-जुले रूप** (20 दिसंबर 2026, user: "aajtak se seekho kuch reel kuch photos kuch quotes"; कोड `NewsStyles.js`, क्रम
  `CFG.NEWS_STYLE_PATTERN`): reel (संगीत के साथ, पहले जैसा) · **photo** (एक तस्वीर, उस पर पीली/सफ़ेद ख़बर) · **album** (स्वाइप करने
  वाली 2-4 तस्वीरें) · **बयान** (किसी का अपना कथन)। बयान तभी बनता है जब
  वही शब्द हिंदी शीर्षक में उद्धरण-चिह्नों के बीच, पूरे और ठीक वैसे ही हों और बोलने वाले का नाम उसी शीर्षक में हो
  (`verifiedQuote_`); AI के अपने शब्द कभी नहीं। दो बयानों के बीच कम से कम `NEWS_QUOTE_GAP` (3) दूसरे post। देखने के लिए editor में `previewNewsStyles`।
- **Photo न मिले तो ख़बर post नहीं होती** (user, 20 दिसंबर 2026: "Bina photo ke koi reel nahi jayegi ... wo khabar post mat karo";
  `NEWS_WITHOUT_PHOTO: false`)। बयान वाला card भी तभी, जब बोलने वाले की तस्वीर मिले।
  असली photo ही गिनी जाती है: logo, दस्तख़त, sketch, नक्शा नहीं (`is_photo`, `NOT_A_PHOTO`); चेहरा बीच में रखा जाता है।
- नाम अब उसी ख़बर के हिंदी शीर्षकों से letter by letter लिए जाते हैं (`nameGuide_`; पहले "नेटनेगेट", "शोभा अख़्तर" छपा था)।
- अभी एक चलाना: editor में **hourlyNow**। पहली रात (17-18 दिसंबर) 16:32 से 05:50 तक 14 reels गईं।

**Quality Gate (20 दिसंबर 2026 से, user: "Gate jod do", "han change karo script")**: हर ख़बर save और post होने से पहले
`QualityGate.js` से गुज़रती है (`QualityGateHook.js`, `prepareStory_` में)। बंद करना: `CFG.QUALITY_GATE_ON: false`।
- जानी-पहचानी ग़लतियाँ slides और caption दोनों में अपने-आप ठीक: राहत/रोहित गांधी → राहुल गांधी, शोभा/शोभित अख़्तर →
  शोएब अख़्तर, नेटनेगेट → नेतन्याहू, Mangioni → Mangione, "वैध या वैराग्य" → "वैध या अवैध" आदि।
- "Sports Reports", "Indian Media Outlets", "Google News" जैसे धुंधले स्रोत हटकर Google News के असली outlet नाम।
- राजनीति/अदालत/अपराध की ख़बर में "क्या यह उत्पीड़न है?" जैसा सवाल → "इस ख़बर पर आपकी क्या राय है?"।
- ख़बर post नहीं होती (अगली ख़बर आज़माई जाती है, कारण log sheet में "quality gate: ..."): शीर्षक का नाम Google News
  शीर्षकों के किसी नाम से मिलता-जुलता पर अलग हो (नेतनयाहू/नेतन्याहू), पहले पकड़ी गई तथ्य-ग़लती, किसी comment को स्रोत
  बनाना, ख़बर से न मिलती photo credit (जैसे "International Color Consortium"), या 48 घंटे में वही ख़बर दोबारा।
- **सिर्फ़ सुधार, रोक नहीं** (20 दिसंबर 2026, user: "Sirf sudhare, roke nahi"; `CFG.QG_FIX_ONLY: true`): ऊपर वाली कोई भी
  ख़बर अब रुकती नहीं, सुधार के साथ post होती है; log sheet के notes में "gate note: would stop (...)" लिखा जाता है कि gate
  उसे क्यों रोकता। रोकना फिर चालू: `QG_FIX_ONLY: false`।
- बंद (user हर ख़बर, दिन-रात चाहते हैं): `QG_SENSITIVE_HOLD` (राजनीति/अदालत/अपराध की ख़बर अपने-आप न जाए) और
  `QG_QUIET_HOURS` (रात 12-6 बजे post नहीं)। चालू करने के लिए `true`।
- Test (laptop पर, Node): `lumen-apps-script-tests/README.md`।

**ख़बर के हिसाब से रूप और भाषा (20 दिसंबर 2026, user: "mai chahta hun tum ye tay karo koun si news reel me jayegi koun
si photo me, aur ye bhi jo news jis rajya se judi ho uski bhasha me jaye, internatioal news english me")**:
- रूप (`decideNewsStyle_`, NewsStyles.js; `CFG.NEWS_STYLE_MODE: 'auto'`, पुराना क्रम चाहिए तो `'pattern'`): 1-2 ब्योरे वाले
  card = **photo**; 3 या ज़्यादा = **reel**; 4 या ज़्यादा और सूची/रैंकिंग/नीलामी/नतीजे = **album**। बयान वाला card पहले जैसा
  (सिर्फ़ हिंदी में)। Photo कम हों तो `finalNewsStyle_` पहले जैसा बदलता है।
- भाषा (`newsLanguageFor_`, NewsLang.js; `CFG.NEWS_LANG_MODE: 'auto'`, सब हिंदी चाहिए तो `'hindi'`; fonts जाँचने के लिए editor में **previewLanguageSlides**, कुछ post नहीं करता): Google News शीर्षक में
  कोई विदेशी देश/नेता हो और भारत का कोई ज़िक्र न हो = **English**; मुख्य शीर्षक में किसी राज्य का नाम/राजधानी/बड़ा शहर हो
  (या दूसरे दो शीर्षकों में) और भारत/केंद्र/संसद/टीम इंडिया जैसा राष्ट्रीय शब्द न हो = **उस राज्य की भाषा**; बाक़ी = हिंदी।
  महाराष्ट्र मराठी, गुजरात गुजराती, पंजाब पंजाबी, बंगाल व त्रिपुरा बांग्ला, असम असमिया, ओडिशा ओड़िया, तमिलनाडु व पुडुचेरी तमिल,
  केरल व लक्षद्वीप मलयालम, कर्नाटक कन्नड़, तेलंगाना व आंध्र तेलुगु। हिंदी पट्टी, J&K, गोवा और पूर्वोत्तर के बाक़ी राज्य = हिंदी।
- दूसरी भाषा की post में writer हिंदी शीर्षक (`head_hi`) भी देता है; Quality Gate नाम उसी से Google News के हिंदी शीर्षकों से
  मिलाता है। `head_hi` न हो तो post नहीं जाती। slides पर उस भाषा का Noto font और शब्द (`LANG_LABELS`), caption में "स्रोत/फ़ोटो"
  उसी भाषा में, hashtag जैसे #TamilNews।

**Reel में slides ख़बर के हिसाब से** (user, 17 दिसंबर: "yadi ek image to bhi chalega, news ka details long ho to second image
jodo, aise hi jarurat ho to badhao, jitne me ban sake utne me banao"): writer उतने ही cards लिखता है जितने facts हैं (background
0-3, ताज़ा ख़बर 1-6; carousel में पहले जैसे 3 + 3)। Slides: title card, background हो तो "पूरा मामला", ताज़ा ख़बर के 1 या 2
slides (3-3 cards, नंबर आगे चलते हैं), follow card। हर slide: title 4 s, ब्योरा 8 s, follow 4 s; music video 16, 24 या 32 सेकंड
का (`REEL_BASES`, जो सबसे छोटा फ़िट हो)। एक photo भी काफ़ी है (हर slide पर दोहराई जाती है); photo बिल्कुल न मिले तो ख़बर नहीं
जाती (`REQUIRE_PHOTO`)।

नए phone की ख़बर का video (असली Coverr footage + phone की photo, `Online baba\AI-Video-Factory\tools\maxtonnile_phone_video.py`)
बना था पर चालू नहीं: 12 दिसंबर रात test में video नहीं बन पाया (कई phone sites पढ़ने नहीं देतीं, Gemini quota ख़त्म) और user ने
कहा "yahi video na mile chhod do"। कोई Windows task नहीं है।

बंद (12 दिसंबर से, user ने कहा "gautam budhha ke post nahi"): सुबह 8 बजे का Buddha video
(`Online baba\AI-Video-Factory\tools\aalokmohan_ig_queue.py`) और रात 8 बजे की tech reel
(`Online baba\AI-Video-Factory\tools\aalokmohan_tech_reel.py`, Windows task `AI-Video-Factory-aalokmohan-TechReel`, disabled)।

**पुराने पोस्ट**: @thelumenhindi के लिए बने 11 पोस्ट जो अब भी काम के हैं (`Config.js` में `REPOST_QUEUE`),
रोज़ दोपहर 1 बजे एक-एक करके @maxtonnile पर जाते हैं (12 दिसंबर तक @aalokmohan पर), नए design में दोबारा बनकर (function **repostRun**)।
जिस पोस्ट की तारीख़ निकल गई (`until`) या जिसकी फ़ोटो न मिले, वह छोड़ दिया जाता है। कौन-से हो चुके:
Script property `REPOST_DONE`।

**बड़ी ख़बर (12 दिसंबर 2026 से, user: "koi badi news hogi wo bhi dalni hai ek news ki tarah, chahe wo political hi kyo na ho")**:
4 बजे का run Google News की India top stories (English + हिंदी) भी देखता है। उस दिन की सबसे बड़ी ख़बर
(सरकार का फ़ैसला, चुनाव/नतीजे, संसद, बड़ा अदालती फ़ैसला, अर्थव्यवस्था, बड़ा हादसा, युद्ध, ऐतिहासिक खेल नतीजा) हो
तो वही पोस्ट बनती है, बिल्कुल निष्पक्ष भाषा में; रोज़ की बयानबाज़ी, gossip, धार्मिक विवाद, अफ़वाह नहीं। वरना tech।
User (12 दिसंबर रात): "political post ke liye maximum 2-3 images banana, bas keval trending news": ग़ैर-tech ख़बर सिर्फ़
Google Trends या Google News top stories (यानी trending सूची) से ही ली जाती है (`TRENDING_TIERS`, Writer.js)।

**Slides कितनी (`slidePlan_`, Render.js)**: user: tech "1 se 5 tak jitne me ban jaye"। जितनी अलग फ़ोटो मिलें उतनी slides,
ताकि एक ही फ़ोटो बार-बार न दिखे:
- बड़ी ख़बर / राजनीति: 3+ फ़ोटो → कवर, पूरा मामला, ताज़ा ख़बर; कम → कवर, ताज़ा ख़बर
- tech: 4 फ़ोटो → सारी 5; 3 → "सबसे चौंकाने वाली बात" के बिना 4; 2 → कवर, ताज़ा ख़बर, फ़ॉलो; 1 → कवर, ताज़ा ख़बर
जो हिस्सा slide पर नहीं आता वह caption में रहता है।

**पुराना: हर घंटे की ख़बर (`hourlyRun`, 12-16 दिसंबर)**: user: "groq ko aise set karo ki har ek ghante me news check kare ya koi
new news ho to post kar de, bas ek image" और "yahan koi schedule nahi chahiye bas news dikhe aur post"। हर घंटे (रात में भी)
ख़बरें देखी जाती हैं; पिछले ~3 घंटे की कोई नई, अहम या trending ख़बर हो जो पहले न गई हो, तो **एक image** (शीर्षक + फ़ोटो) वाली
पोस्ट, पूरी बात caption में। AI: पहले Groq (`GROQ_API_KEY`), न चले तो बाक़ी keys। कुछ नया न हो तो कुछ नहीं होता (email भी नहीं)।
बचाव: किसी और पोस्ट के 45 मिनट के अंदर नहीं, 1/4 बजे वाले पोस्ट से ठीक पहले नहीं, दिन में ज़्यादा से ज़्यादा 12
(`HOURLY_MIN_GAP_MIN`, `HOURLY_SAFETY_MAX` Config.js में)। बंद करना: `HOURLY_ON: false`। अभी एक चलाना: editor में **hourlyNow**।

**Reel (12 दिसंबर रात से)**: user: "yahi news rahne do, bas news ko reel me post karo, koi trending music ke sath"। हर घंटे वाली
ख़बर अब reel बनकर जाती है: 12 सेकंड का 9:16 video, बीच में ख़बर की image, नीचे "Follow @maxtonnile", पीछे music।
Instagram के trending गाने Buffer/API से नहीं लगते (सिर्फ़ app में हाथ से), और कॉपी किया गाना reel को mute करवा देता है, इसलिए
अपनी copyright-free धुन: राजनीति/बड़ी ख़बर पर `chintan`, tech पर `ummeed` (`Online baba\AI-Video-Factory\assets\music`; बने हुए
music video `projects\maxtonnile-reel-base`, GitHub release पर, links `CFG.REEL_BASES`)। Music की आवाज़ 30% (user: "Music. 3 par bas")।
**13 दिसंबर से reel में पूरी ख़बर** (user: "keval title, andar ke detail gayab"): पहले reel में सिर्फ़ title वाली image थी। अब तीन
slides बनती हैं (`CFG.REEL_SLIDES`: title, "हुआ क्या था?", ताज़ा ख़बर) और Cloudinary उन्हें बारी-बारी 4 + 8 + 8 सेकंड
(`CFG.REEL_SECONDS`) दिखाता है, और आख़िर में 4 सेकंड follow card (सवाल + "फ़ॉलो करें" + @maxtonnile; user: "last me follow
kare wala bhi jodo"); music video 24 सेकंड का है। Reel न बने तो ये तीनों slides carousel बनकर जाती हैं।
**पुरानी और दोहराई ख़बर नहीं** (13 दिसंबर रात: 2023 का cricket match और एक ही बाघ वाली ख़बर दो बार गई): writer हर कहानी की
`event_date` देता है, हर घंटे वाली जाँच में 2 दिन (`HOURLY_MAX_EVENT_AGE_DAYS`) से पुरानी घटना छोड़ दी जाती है; दोहराव की
जाँच अब हिंदी शब्द भी गिनती है, "ind vs sri lanka" / "india vs sri lanka" जैसे छोटे trend नाम पकड़ती है, और पिछली पोस्टों की
सूची में सबसे नई पोस्टें रहती हैं (पहले सबसे पुरानी 60 रहती थीं, नई कट जाती थीं)। Video Cloudinary बनाता है (image को music
video पर रखकर); पहली बार music video Cloudinary पर upload होता है (property `REEL_BASE_NEWS` / `_TECH`)। Reel न बने या Buffer
मना करे तो image पोस्ट हो जाती है (log में note)। बंद करना: `HOURLY_AS_REEL: false`। जाँच (पोस्ट नहीं करता): editor में **testReel**।
पिछली image वाली ख़बर को reel बनाकर दोबारा भेजना: editor में **postLatestAsReel** (एक ख़बर एक ही बार; पुरानी image पोस्ट
user ख़ुद हटाता है)। 12 दिसंबर रात 9:16 बजे Modi वाली ख़बर ऐसे ही reel बनी: https://www.instagram.com/maxtonnile/reel/Dg2qIx5TVLl/

## हर run में क्या होता है (रोज़ दोपहर 4 बजे)

1. **ख़बरें**: Perplexity Discover (tech, Google Search के ज़रिए), Google Trends India, Google News top stories India
   (बड़ी ख़बर के लिए), फिर Google News Technology। पिछले 7 दिन में पोस्ट हुई ख़बर दोबारा नहीं चुनी जाती।
2. **जाँच**: Gemini, Google Search से ख़बर पढ़ता है। सिर्फ़ वही तथ्य लिए जाते हैं जो कम से कम दो स्रोतों में मिलें।
   4 से कम पक्के तथ्य मिलें तो वह ख़बर छोड़ दी जाती है।
3. **लिखना**: house style में हिंदी पोस्ट: शीर्षक → संदर्भ → सबसे चौंकाने वाली बात। फिर हर वाक्य को तथ्यों से
   मिलाया जाता है; गड़बड़ हो तो सुधार, फिर भी गड़बड़ हो तो ख़बर छोड़ दी जाती है।
4. **फ़ोटो (हर पोस्ट में ज़रूरी)**: ख़बर से जुड़ी 4 अलग फ़ोटो: पहले हर लेख की मुख्य फ़ोटो, फिर लेख के अंदर की फ़ोटो,
   और कम पड़ें तो Wikimedia Commons से फ़ोटो या उस product/company का official logo (Commons वाली फ़ोटो का credit
   caption में "फ़ोटो:" लाइन में जाता है)। Getty/AFP/Reuters/AP/PTI वाली फ़ोटो नहीं, और जिसमें किसी दूसरे चैनल का
   logo या watermark हो वह भी नहीं। एक भी फ़ोटो न मिले तो वह ख़बर छोड़ दी जाती है (property `REQUIRE_PHOTO` = `false`
   करने पर बिना फ़ोटो वाला कवर बनता है)।
5. **5 images** (Google Slides में बनकर PNG): कवर (फ़ोटो), पूरा मामला (फ़ोटो + 3 cards), सबसे चौंकाने वाली बात (फ़ोटो),
   ताज़ा ख़बर (फ़ोटो + 3 cards), फ़ॉलो वाली स्लाइड। Logo को काटा नहीं जाता, सफ़ेद पट्टी पर पूरा दिखता है।
   Gemini images देखकर जाँचता है कि कोई text बाहर तो नहीं निकल रहा।
6. **पोस्ट**: Cloudinary पर upload → Buffer → Instagram @maxtonnile carousel। फिर Instagram link sheet में आ जाता है।
   @maxtonnile Buffer के किसी भी account में जुड़ा हो सकता है (`BUFFER_API_KEY_INSTAGRAM`, `_X` या `_FACEBOOK` वाली key)।
   अगर वह Buffer में नहीं मिला तो कुछ पोस्ट नहीं होता और "run failed" email आता है।
   X पर पोस्ट करना 7 दिसंबर 2026 से बंद है, Facebook पर 6 दिसंबर 2026 से।

हर पोस्ट का पूरा सामान Google Drive के फ़ोल्डर **The Lumen Hindi - Auto Posts** में रहता है (post.json, caption.txt,
research.txt, फ़ोटो, slides), और हर run की एक लाइन sheet **The Lumen Hindi - Post Log** में।

## पहली बार चालू करना

1. Script खोलें: https://script.google.com → **The Lumen Hindi Auto Post**।
2. बाईं ओर ⚙ **Project Settings** → नीचे **Script properties** → ये 5 डालें:

   | Property | क्या डालें |
   |---|---|
   | `GEMINI_API_KEY` | https://aistudio.google.com/apikey से free key |
   | `BUFFER_API_KEY_INSTAGRAM` | Buffer की API key |
   | `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
   | `CLOUDINARY_UPLOAD_PRESET` | Cloudinary upload preset |
   | `MODE` | `test` |

3. Editor में ऊपर function चुनें **setup** → ▶ Run → Google permission माँगेगा, Allow करें।
   Log में Drive folder, sheet और "Gemini OK", "Buffer channel found" दिखना चाहिए।
4. **previewDesign** चलाएँ: नमूना ख़बर की 5 images email पर आएँगी। डिज़ाइन देख लें।
5. **runNow** चलाएँ: असली ताज़ा ख़बर से पूरी पोस्ट बनेगी, पर `test` mode में Instagram पर नहीं जाएगी,
   सिर्फ़ email पर preview आएगा।
6. कुछ test ठीक लगें तो Script properties में `MODE` को `live` कर दें। अब हर run पोस्ट करेगा।

## रोज़ का काम

- कुछ नहीं। हर पोस्ट के बाद email आता है (Instagram link के साथ)। सिर्फ़ गड़बड़ी के email चाहिए हों तो
  property `NOTIFY` = `errors`।
- रोकना: function **stopAutoPosting** चलाएँ। फिर से शुरू: **setup**।
- X पर पोस्टिंग 7 Dec 2026 से बंद है। फिर से चालू करनी हो तो property `POST_TO_X` = `true` डालें,
  फिर **setup** चलाएँ (Log में "Buffer X channel ... found" आना चाहिए)।
  आख़िरी पोस्ट (24 घंटे के अंदर की) X पर भी डालनी हो तो **retryXPost** चलाएँ।
  X किसी दूसरे Buffer account में जुड़ा हो तो उस account की key property `BUFFER_API_KEY_X` में डालें।
- अगर image check बार-बार पोस्ट रोके ("needs review"), तो property `QA_STRICT` = `false`।
- Gemini model बदलना हो: property `GEMINI_MODEL` (जैसे `gemini-2.5-flash`)।

## Laptop से code बदलना

```
cd "D:\Instagram - The Lumen Hindi\lumen-apps-script"
clasp --user lumen push
```

(`--user lumen` = आपके अपने Gmail वाला login; बिना इसके clasp संस्था वाला account इस्तेमाल करता है।)
Script: https://script.google.com/d/<SCRIPT_ID>/edit

Keys कभी code में नहीं, सिर्फ़ Script properties में।

`.clasp.json` GitHub पर नहीं है (उसमें live script का ID है)। नई जगह से काम करना हो तो `.clasp.json.example` को
`.clasp.json` नाम से copy करके अपना `scriptId` डालें। ध्यान रहे: `clasp push` सीधे live script बदलता है।

## Sirf English news (20 Dec 2026)

Alok: "groq hindi sahi se nahi likh sakta, ab keval english me news". `CFG.NEWS_LANG_MODE: 'english'` (Config.js):

- **Khabar kahan se:** Google News ke English (India) page: `CFG.MAIN_NEWS_FEEDS_EN` (Top stories, Sports, Entertainment, Science, Technology, Business, AI;
  backup: Google News India top stories aur sports). Writer naam English headlines se copy karta hai, anuvaad nahi.
  `checkNewsFeeds()` chala kar dekhein ki har page kya de raha hai.
- **Har post English mein:** news aur tech dono; slides, caption, labels (Latest, Follow, Swipe for the full story),
  hashtag `#LatestNews`. Hindi shirshak (head_hi) ab nahi maanga jaata.
- **Reel/photo/album:** pehle jaisa, khabar ke hisaab se (NewsStyles.js).
- **Quote card:** sirf Hindi mein tha, isliye English mode mein nahi banta.
- **Quality Gate, sirf sudhare (QG_FIX_ONLY):** English naam jo Google News headline se 1-2 akshar alag ho, headline ki
  spelling se badla jaata hai (Netanyhu → Netanyahu), sirf 5+ akshar ke naam (jo headline ke beech capital se likhe hon;
  aam shabd jaise Shares/Shared kabhi nahi badalte, sirf note); India/Indian, Pakistan/Pakistani jaise
  roop galti nahi maane jaate. Sanvedansheel khabar mein jhuka sawal ("Is this a conspiracy?") tatasth English sawal se
  badalta hai. "Bahut angrezi shabd" wali note English post par nahi lagti.
- **Slides:** English text ki chaudai Noto Sans ke har akshar ki naapi chaudai se (Render.js LATIN_EM); Hindi/Ved slides
  ka layout nahi badla.
- **Preview:** `previewEnglishPost()`: agli khabar asli post ki tarah (research, likhna, photo, gate) bana kar slides
  Drive folder "english-preview" mein; kuch post nahi hota, log sheet mein kuch nahi judta. Har run agli khabar leta hai, aur Config.js kuch bhi kahe, English mein banata hai (test copy mein bhi chalta hai; us copy mein setup() na chalayein, taaki trigger na banein).
- **Wapas Hindi:** `NEWS_LANG_MODE: 'hindi'` (pehle jaisa) ya `'auto'` (rajya ki bhasha), phir `clasp --user lumen push`.

## Sirf quote image (20 Dec 2026)

Alok: "tum keval quotes post karo, baki sari news ko chhod do, yadi kisi news me kisi ne kuch kaha ho to bas quotes bana ke
dal do", "tum bas image bana ke auto post". `CFG.NEWS_QUOTES_ONLY: true`, `NEWS_QUOTE_GAP: 0` (Config.js):

- **Kaun si khabar:** saat English page (Top stories, Sports, Entertainment, Science, Technology, Business, AI search) se, sirf wo jiske Google News headline (apni ya doosre outlet ki) mein kisi ke 4+ shabd quotation marks
  mein hon. Baaki khabrein bina kisi AI kaam ke chhod di jaati hain (storyHasQuote_, NewsStyles.js).
- **Quote ki jaanch:** writer sirf batata hai ki kaun sa quote aur kisne kaha; quote tabhi banta hai jab wahi shabd,
  poore aur hu-ba-hu, kisi headline mein quotation marks ke beech hon, aur bolne wale ka naam usi headline mein ho
  (verifiedQuote_). Ek shabd bhi alag ho to post nahi.
- **Photo:** bolne wale ki free photo Wikimedia Commons se (file ke naam mein poora naam), AI se jaanchi hui ki photo mein
  ek hi vyakti mukhya hai; credit caption mein. Photo na mile to post nahi.
- **Post:** ek image (quote card), reel ya album kabhi nahi. Caption English mein, #LatestNews ke saath.
- **Preview:** `previewQuotePost()`: agli quote wali khabar se quote card bana kar Drive folder "quote-preview" mein; kuch
  post nahi hota.
- **Wapas sab khabrein:** `NEWS_QUOTES_ONLY: false`.
