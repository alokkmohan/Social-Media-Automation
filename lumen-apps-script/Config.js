/**
 * Automatic Instagram carousel posts (tech news in Hindi), run by Google Apps Script.
 * Posted to Instagram @maxtonnile since 2026-12-12 (before that @aalokmohan from 2026-12-08, and @thelumenhindi).
 *
 * Keys and switches live in Script Properties (Project Settings → Script properties), never in the code:
 *   At least one AI key:
 *     GEMINI_API_KEY            free key from https://aistudio.google.com/apikey
 *     MISTRAL_API_KEY           free key from https://console.mistral.ai/api-keys
 *     GROQ_API_KEY              free key from https://console.groq.com/keys
 *   BUFFER_API_KEY_INSTAGRAM  Buffer API key (the Instagram account CFG.HANDLE is looked for on this key,
 *                             BUFFER_API_KEY_X and BUFFER_API_KEY_FACEBOOK)
 *   CLOUDINARY_CLOUD_NAME     Cloudinary cloud name
 *   CLOUDINARY_UPLOAD_PRESET  Cloudinary unsigned upload preset
 *   MODE                      "test" (default): builds the post and emails a preview, posts nothing
 *                             "live": also publishes to Instagram through Buffer (and to X when POST_TO_X is "true")
 * Optional:
 *   POST_TO_X                 "false" (default: X posting was turned off on 2026-12-07) or "true" (posts to X too,
 *                             when an X channel is connected in Buffer)
 *   BUFFER_API_KEY_X          Buffer API key of the account with the X channel, only if X is connected in a
 *                             different Buffer account (BUFFER_API_KEY_INSTAGRAM and BUFFER_API_KEY_FACEBOOK
 *                             are searched for an X channel too)
 *   X_CHANNEL_NAME            the X account name, only if several X channels are connected in Buffer
 *   (Facebook posting was turned off on 2026-12-06; BUFFER_API_KEY_FACEBOOK is now only searched for X.)
 *   AI_PROVIDER              "auto" (default), "mistral", "groq", or "gemini"
 *   GEMINI_MODEL              e.g. "gemini-2.5-flash" (default: free-tier flash model with fallback)
 *   MISTRAL_MODEL             e.g. "mistral-small-latest"
 *   GROQ_MODEL                e.g. "llama-3.3-70b-versatile"
 *   NOTIFY_EMAIL              where reports go (default: the script owner's address)
 *   NOTIFY                    "all" (default) or "errors"
 *   QA_STRICT                 "false" to post even when the image check still finds a layout problem
 *   REQUIRE_PHOTO             "true" (default): a story with no usable photo is dropped (the next story is tried)
 *                             "false": such a story is posted with a text-only cover
 *   STRICT_VERIFY             "false" (default): posts trending/news stories without multi-source blocking
 *                             "true": require 2+ independent sources and fact-check before posting
 */
const CFG = {
  // Instagram account posted to: @maxtonnile since 2026-12-12 evening (user: the Apps Script tech posts go to the
  // new account connected in Buffer); before that @aalokmohan (2026-12-08 to 12) and @thelumenhindi.
  // POSTING_STOPPED true: nothing is posted, and the next trigger run removes all triggers (then run setup() after
  // setting it back to false). Used for a short stop on 2026-12-12 ("stop all posting on instagram").
  POSTING_STOPPED: false,
    HANDLE: 'autonews.ai', // 2026-12-15: Instagram handle renamed (was ainewsfactory)
  BRAND: 'AI NEWS', // the account's own display name in Buffer/Instagram
  MONOGRAM: 'AI', // letters in the badge on the slides
  TZ: 'Asia/Kolkata',
  RUN_HOURS: [], // India time: the daily carousel post is off since 16 Dec 2026 (was 16; news posts: NEWS_EVERY_MIN)
  MIN_POST_GAP_HOURS: 6,
  // Hourly news check, no fixed times (user, 12 Dec 2026: "groq ko aise set karo ki har ek ghante me news check kare
  // ya koi new news ho to post kar de, bas ek image" and "yahan koi schedule nahi chahiye bas news dikhe aur post"):
  // every hour, day and night, Groq looks at the news; a new story not posted before goes out as ONE image.
  // Guards only: one post per check, none within HOURLY_MIN_GAP_MIN of another post or just before the 13/16 h posts.
  // HOURLY_ON false switches it off.
  HOURLY_ON: true,
  // 16 Dec 2026 the news check ran at 8, 13, 16 and 20 h only (user: "news ke liye subah 8, dophar 1, sham 4 aur raat
  // 8 baje bahut hai"); replaced on 17 Dec by NEWS_EVERY_MIN below. The 16 h carousel (RUN_HOURS) and the 13 h old-post
  // repost (REPOST_ON) stay off.
  // 17 Dec 2026 (user: "jo faltu ke niyam kanoon ho hata do, mujhe mukhya samachar se har news mere account me chahiye"
  // and "jaise hi google news update ho news aani chahiye"): the news check (hourlyRun) runs every NEWS_EVERY_MIN
  // minutes, day and night, and posts the stories of the Google News pages in CFG.MAIN_NEWS_FEEDS in Google's order,
  // each one once, no AI picker. A story counts as new for MAIN_NEWS_FRESH_HOURS after Google lists it.
  // 20 Dec 2026 (user: "Maine koi sima tay nahi ki. Jitni bhi aaye. ... har jo google par breaking news ho wo aani
  // chahiye"): NO daily count limit (HOURLY_SAFETY_MAX 0; it was 12, reached by noon, then no news until midnight).
  // What remains are the limits of the free accounts, kept so that nothing else breaks:
  //   Google: scheduled runs get about 90 minutes a day, shared with the Ved / Dhammapada images (Ved.js). News uses at
  //   most NEWS_RUNTIME_MIN of them in any 24 hours (runtimeUsedMin_), and goes slower when that is nearly used.
  //   Buffer: 3000 API requests in 30 days for the whole account (also YouTube and Facebook tools). News stops while
  //   fewer than BUFFER_KEEP_30D are left, and asks Buffer for all post statuses in one request (bufferSnapshot_).
  NEWS_EVERY_MIN: 15, // Apps Script allows 1, 5, 10, 15 or 30
  MAIN_NEWS_FRESH_HOURS: 6,
  REPOST_ON: false,
  HOURLY_MIN_GAP_MIN: 25, // with a check every 15 min this gives one news every 30 min, day and night
  HOURLY_SAFETY_MAX: 0, // 0 = no limit
  NEWS_RUNTIME_MIN: 76,
  BUFFER_KEEP_30D: 150,
  // So that more news fits into Google's minutes and none is lost (20 Dec 2026):
  // Mixed formats (20 Dec 2026, see NewsStyles.js). A story without a photo is not posted. A real
  // statement becomes a "quote" card when there is a photo of the speaker (at least NEWS_QUOTE_GAP other posts between two of them).
  NEWS_STYLE_PATTERN: ['reel', 'photo', 'album', 'photo', 'reel'],
  // 0: every news item that is a named person's statement, with a free photo of them, becomes a quote card (user, 20 Dec
  // 2026: "is news channel me sabse jayda quotes cover karo ... photo par ... reel me dalne ki jarurat nahi hai").
  NEWS_QUOTE_GAP: 0,
  // Only quote cards (user, 20 Dec 2026: "tum keval quotes post karo, baki sari news ko chhod do, yadi kisi news me kisi
  // ne kuch kaha ho to bas quotes bana ke dal do"): a story whose headlines quote no named person is skipped before any
  // AI work, and a story whose quote can't be checked word for word, or has no free photo of the speaker, is not posted.
  // false = every news story as before (reel, photo or album).
  NEWS_QUOTES_ONLY: true,
  // Quality Gate (QualityGate.js + QualityGateHook.js), user 20 Dec 2026: "Gate jod do", "han change karo script".
  // Every news post is checked before it is saved and sent: known wrong names/words are fixed on the slides and in the
  // caption; a post whose headline name does not match the Google News headlines, a known wrong fact, a comment used as
  // a source, a photo credit unrelated to the story, or a repeat of a story from the last 48 h is not posted (the next
  // story is tried; the reason is in the log sheet). Loaded questions in political/court/crime news become neutral.
  QUALITY_GATE_ON: true, // false = gate off, posting exactly as before
  // User, 20 Dec 2026: "Sirf sudhare, roke nahi". true = the gate only fixes (names, sources, neutral questions) and
  // never stops a post; what it would have stopped goes to the log sheet notes as "gate note: would stop ...".
  QG_FIX_ONLY: true,
  // Off by default because the user wants every story, day and night (17 and 20 Dec 2026). true = political/court/crime/
  // death news is not posted automatically (QG_SENSITIVE_HOLD), or nothing goes out from 0 to 6 h IST (QG_QUIET_HOURS).
  QG_SENSITIVE_HOLD: false,
  // User, 20 Dec 2026: "mai chahta hun tum ye tay karo koun si news reel me jayegi koun si photo me, aur ye bhi jo news
  // jis rajya se judi ho uski bhasha me jaye, internatioal news english me".
  // NEWS_STYLE_MODE 'auto': the story decides (decideNewsStyle_, NewsStyles.js); 'pattern': NEWS_STYLE_PATTERN in turn.
  // NEWS_LANG_MODE 'auto': state news in the state's language, international news in English, the rest in Hindi
  // (newsLanguageFor_, NewsLang.js); 'hindi': every post in Hindi; 'english': every post in English, with the news taken
  // from MAIN_NEWS_FEEDS_EN (user, 20 Dec 2026: "groq hindi sahi se nahi likh sakta, ab keval english me news").
  NEWS_STYLE_MODE: 'auto',
  NEWS_LANG_MODE: 'english',
  QG_QUIET_HOURS: false,
  // User, 20 Dec 2026: "Bina photo ke koi reel nahi jayegi. Agar kisi khabar ki photo na mile, to wo khabar post mat karo."
  NEWS_WITHOUT_PHOTO: false,
  NEWS_PHOTOS: 2, // photos looked for per news reel (reused on the other slides)
  NEWS_PHOTO_CHECKS: 5, // at most this many photos are shown to the AI per story
  NEWS_PHOTO_BUDGET_S: 60,
  NEWS_IMAGE_CHECK: false, // no AI look at the finished slides; layoutProblems_ still checks that the text fits
  // Hourly news must be NEW (user, 13 Dec 2026: a 2023 cricket match went out): a story whose main event (event_date
  // from the writer) is older than this many days is dropped.
  HOURLY_MAX_EVENT_AGE_DAYS: 2,
  // Hourly news as a REEL (user, 12 Dec 2026: "yahi news rahne do, bas news ko reel me post karo, koi trending music ke
  // sath"). Instagram's trending songs can't be added through Buffer or the API (only by hand in the app), and a copied
  // song gets a reel muted, so the reel uses our own copyright-free music: a 12 s navy 9:16 video with one track
  // (made on the laptop from Online baba\AI-Video-Factory\assets\music: news = chintan, tech = ummeed; copies in
  // projects/maxtonnile-reel-base), with the news image laid on top by Cloudinary. If the reel can't be made, or
  // Buffer refuses it, the image is posted instead.
  HOURLY_AS_REEL: true,
  // Music videos by length in seconds, music at 30% (user, 12 Dec 2026: "Music. 3 par bas" → loudness 3 out of 10).
  // The reel uses the shortest one that is long enough.
  REEL_BASES: {
    news: {
      16: 'https://github.com/alokkmohan/ai-video-factory-media/releases/download/long-videos/post-57e19c4423.mp4',
      24: 'https://github.com/alokkmohan/ai-video-factory-media/releases/download/long-videos/post-754e71edbe.mp4',
      32: 'https://github.com/alokkmohan/ai-video-factory-media/releases/download/long-videos/post-9901150061.mp4',
    },
    tech: {
      16: 'https://github.com/alokkmohan/ai-video-factory-media/releases/download/long-videos/post-de787f646b.mp4',
      24: 'https://github.com/alokkmohan/ai-video-factory-media/releases/download/long-videos/post-562def392a.mp4',
      32: 'https://github.com/alokkmohan/ai-video-factory-media/releases/download/long-videos/post-32b8156af3.mp4',
    },
  },
  // The reel shows the whole news, not just the title (user, 13 Dec 2026: "keval title, andar ke detail gayab"):
  // title card, then the detail slides, then the follow card (user, 13 Dec 2026: "last me follow kare wala bhi jodo").
  // As many detail slides as the news needs (user, 17 Dec 2026: "yadi ek image to bhi chalega, news ka details long
  // ho to second image jodo, aise hi jarurat ho to badhao"): the writer gives 0-3 background cards and 1-6 news cards,
  // 3 cards a slide, so 0 to 3 detail slides (reelPlan_ in Render.js). Seconds each slide is shown:
  REEL_SECONDS: { cover: 4, details: 8, follow: 4 },
  REEL_COVER_MS: 1000, // reel cover frame
  ROOT_FOLDER: 'The Lumen Hindi - Auto Posts',
  LOG_SHEET: 'The Lumen Hindi - Post Log',
  REPEAT_DAYS: 7,
  MAX_STORY_AGE_DAYS: 3,
  MIN_VERIFIED_FACTS: 3,

  // Design (navy blue + yellow accent). Canvas in px; slides are 540 x 675 pt (4:5).
  W: 1080,
  H: 1350,
  FONT: 'Noto Sans Devanagari',
  LATIN_FONT: 'Noto Sans',
  WHITE: '#F4F7FB',
  BLACK: '#071120',
  NAVY: '#0B192E',
  NAVY_CARD: '#13294B',
  NAVY_BORDER: '#223E6B',
  YELLOW: '#FFD400',
  TEXT: '#F4F7FB',
  GREY: '#B8C7DE',
  LINE: '#223E6B',

  GEMINI_API: 'https://generativelanguage.googleapis.com/v1beta',
  MISTRAL_API: 'https://api.mistral.ai/v1/chat/completions',
  GROQ_API: 'https://api.groq.com/openai/v1/chat/completions',
  BUFFER_API: 'https://api.buffer.com',

  // Apps Script stops a run after 360 s, so the work is split in two parts when needed.
  PHASE_A_BUDGET_S: 150,
  SECOND_STORY_BEFORE_S: 100,
  // A news check tries the next story until this many seconds into the run, so one story that fails (no photo, old
  // news) does not leave the check empty (user, 17 Dec 2026: "post kam kyo aa rahi hai").
  SLOT_NEXT_STORY_BEFORE_S: 200,
  // The Google News pages the user chose on 17 Dec 2026, the only sources of the news posts (see NEWS_EVERY_MIN):
  // "मुख्य समाचार – ताज़ा खबरें" ("yaha se dekho kam se kam ... samachar aa jaya kare") and "खेल" ("yaha se bhi ... sports").
  // Their stories are taken in turn: main #1, sports #1, main #2, sports #2, ... Google sometimes answers Apps Script
  // with HTTP 429 (too many requests): then the page is asked once more, then its `backup` (Hindi top stories).
  MAIN_NEWS_FEEDS: [
    {
      name: 'मुख्य समाचार',
      url: 'https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRFZxYUdjU0FtaHBHZ0pKVGlnQVAB?hl=hi&gl=IN&ceid=IN:hi',
      backup: 'https://news.google.com/rss?hl=hi&gl=IN&ceid=IN:hi',
    },
    { name: 'खेल', url: 'https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRFp1ZEdvU0FtaHBHZ0pKVGlnQVAB?hl=hi&gl=IN&ceid=IN:hi' },
  ],
  // The same two pages in English (India edition), used when NEWS_LANG_MODE is 'english': the writer then copies the
  // names from English headlines and does not translate. Backups: Google News India top stories and sports in English.
  // Run checkNewsFeeds() to see what each page gives.
  MAIN_NEWS_FEEDS_EN: [
    {
      name: 'Top stories',
      url: 'https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRFZxYUdjU0FtVnVHZ0pKVGlnQVAB?hl=en-IN&gl=IN&ceid=IN:en',
      backup: 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en',
    },
    {
      name: 'Sports',
      url: 'https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRFp1ZEdvU0FtVnVHZ0pKVGlnQVAB?hl=en-IN&gl=IN&ceid=IN:en',
      backup: 'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=en-IN&gl=IN&ceid=IN:en',
    },
    // For quotes of actors, scientists and about AI (user, 20 Dec 2026: "kisi neta abhineta khiladi ya kisi known person
    // ne kuch kaha kisi scientist ne kaha ya AI par quotes sab cover karna hai"; "finance bhi").
    { name: 'Entertainment', url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=en-IN&gl=IN&ceid=IN:en' },
    { name: 'Science', url: 'https://news.google.com/rss/headlines/section/topic/SCIENCE?hl=en-IN&gl=IN&ceid=IN:en' },
    { name: 'Technology', url: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-IN&gl=IN&ceid=IN:en' },
    // Finance: RBI, ministers, CEOs (user, 20 Dec 2026: "finance bhi").
    { name: 'Business', url: 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-IN&gl=IN&ceid=IN:en' },
    { name: 'AI', url: 'https://news.google.com/rss/search?q=%22artificial+intelligence%22+OR+AI+when:1d&hl=en-IN&gl=IN&ceid=IN:en' },
  ],
  PHOTO_BUDGET_S: 100,

  // Photos: cover + slides 2, 3 and 4 each get a photo of the story's subject (slide 5 is the follow slide).
  PHOTOS_WANTED: 4,
  MAX_PHOTO_CHECKS: 10,

  // Old posts (made for @thelumenhindi up to 7 Dec 2026) that are still relevant, reposted one a day at
  // REPOST_HOUR, rebuilt with the current design. `until`: last day it may go out (its news has a date in it).
  // Left out: news whose date has passed, repeats, weekly sales figures and headlines with mistakes.
  REPOST_HOUR: 13,
  REPOST_QUEUE: [
    { folderId: '1tPqd_621e5nEauNF3XOTUsb1JUxKIIvG', until: '2026-12-09' }, // Huawei Pura X Max launches 10 Dec
    { folderId: '1JR5N6bB1cI1SPigb2hRyGsaiq3Veo5wM', until: '2026-12-31' }, // Google December Android Drop
    { folderId: '1CFk1eMixQit7A26L2r-J3pGXvYw0_Yyp', until: '2026-12-31' }, // Meta Muse Charm AI pendant
    { folderId: '1K7MnoUBw9e8EubTQ1XV757VXdOYV9SNY', until: '2026-12-31' }, // Galaxy A18 5G, launch Jan 2027
    { folderId: '1L8mb1wzGqcAkVev0wNuHYsd8kv-rRC-t' }, // WhatsApp travel eSIM
    { folderId: '1g8u_zFnctUpWbXrjo2hcRLY2FQ8ST9Eh' }, // X parental controls for teens
    { folderId: '1OhBEU_MEZxOJbd-Qn-qsCsLDPSDdsjlm', until: '2027-01-31' }, // Galaxy S27 prices, launch Feb 2027
    { folderId: '1_Hl2p-Z-N8nx052MuAqoI3XgcKwNwXpP' }, // Google Search as a personal AI agent
    { folderId: '169uMQThjpqZnYyjeZGcnDngZ8CxQUBE_' }, // less dark matter in massive galaxies
    { folderId: '1YISYReyRCPuqD_uXzXYW9RKo7mJ2MVJl', until: '2027-01-31' }, // next Qualcomm flagship drops LPDDR6
    { folderId: '1xlnjeTgCTcVh-d8A6Iw6ydSTUN2UVaeh' }, // cow dung phone cover "radiation" claim (fact check)
  ],

  // X: text limit (a free X account takes 280 as X counts it; a little less to be safe) and images per post (slides 1-4).
  X_MAX_CHARS: 275,
  X_MAX_IMAGES: 4,
};

function props_() {
  return PropertiesService.getScriptProperties();
}

function prop_(name, fallback) {
  const v = props_().getProperty(name);
  return v === null || String(v).trim() === '' ? fallback : String(v).trim();
}

function mustProp_(name) {
  const v = prop_(name, '');
  if (!v) throw new Error(`Script property ${name} is not set (Project Settings → Script properties).`);
  return v;
}

function isLive_() {
  return prop_('MODE', 'test').toLowerCase() === 'live';
}

function nowIst_(fmt) {
  return Utilities.formatDate(new Date(), CFG.TZ, fmt || 'yyyy-MM-dd HH:mm');
}

function secondsSince_(t0) {
  return Math.round((Date.now() - t0) / 1000);
}

function hostOf_(url) {
  const m = String(url || '').match(/^https?:\/\/([^\/?#]+)/i);
  return m ? m[1].toLowerCase().replace(/^www\./, '') : '';
}

function unique_(list) {
  const seen = {};
  return list.filter(x => {
    const k = String(x).toLowerCase().trim();
    if (!k || seen[k]) return false;
    seen[k] = true;
    return true;
  });
}

function header_(res, name) {
  const all = res.getAllHeaders();
  const key = Object.keys(all).find(k => k.toLowerCase() === name.toLowerCase());
  const v = key ? all[key] : '';
  return Array.isArray(v) ? String(v[0]) : String(v || '');
}
