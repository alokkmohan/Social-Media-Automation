/**
 * Run these from the Apps Script editor:
 *   setup()            once: creates the Drive folder, the log sheet and the daily triggers (16 h news post: big news or tech; 13 h old post; IST)
 *   previewDesign()    draws the 5 slides from a sample story and emails them, to check the design
 *   runNow()           one full run right now (with MODE=test nothing is posted, a preview is emailed)
 *   hourlyNow()        one news check right now, posted as a reel with music (or ONE image) if there is a new story
 *   testReel()         draws the latest hourly news again and makes its reel (title, background, news), logs the link (posts nothing)
 *   postLatestAsReel() posts the latest hourly news again as a reel with music (drawn fresh, with all its details)
 *   stopAutoPosting()  removes all triggers
 *   retryXPost()       sends the latest post (last 24 h) to X if it did not go there (only when POST_TO_X is true)
 *   repostRun()        posts the next old post of CFG.REPOST_QUEUE now (normally run by its daily trigger)
 * Called by triggers: scheduledRun, repostRun, hourlyRun (every 15 min), continueRun, checkPending
 */

function setup() {
  const folder = rootFolder_();
  const sheet = logSheet_();
  if (!prop_('MODE', '')) props_().setProperty('MODE', 'test');
  installTriggers_();
  const lines = [
    'Drive folder: ' + folder.getUrl(),
    'Log sheet: ' + sheet.getParent().getUrl(),
    'Mode: ' + prop_('MODE', 'test'),
    'Runs every day at ' + CFG.RUN_HOURS.join(', ') + ' h (India time)',
    'Old posts: ' + repostLeft_().length + ' of ' + CFG.REPOST_QUEUE.length + ' still to go, one a day at ' + CFG.REPOST_HOUR + ' h',
  ];
  const missing = ['BUFFER_API_KEY_INSTAGRAM', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_UPLOAD_PRESET']
    .filter(k => !prop_(k, ''));
  if (!hasAiKey_()) missing.unshift('MISTRAL_API_KEY (or GEMINI_API_KEY / GROQ_API_KEY)');
  if (missing.length) {
    lines.push('MISSING script properties: ' + missing.join(', '));
  } else {
    try {
      lines.push(testAi_());
    } catch (e) {
      lines.push('AI problem: ' + e.message);
    }
    try {
      ['BUFFER_ORG_ID', 'BUFFER_CHANNEL_ID', 'BUFFER_IG_ORG_ID', 'BUFFER_IG_CHANNEL_ID', 'BUFFER_IG_KEY_NAME', 'BUFFER_IG_HANDLE',
        'BUFFER_X_CHANNEL_ID', 'BUFFER_X_CHANNEL_NAME', 'BUFFER_X_KEY_NAME',
        'BUFFER_FB_CHANNEL_ID', 'BUFFER_FB_ORG_ID', 'BUFFER_FB_CHANNEL_NAME'].forEach(k => props_().deleteProperty(k));
      const ch = igChannel_();
      lines.push('Buffer Instagram channel @' + CFG.HANDLE + ' found (on ' + ch.keyName + ')' +
        (ch.paused ? ' (its queue is PAUSED in Buffer!)' : ''));
      if (xOn_()) {
        const x = xChannel_();
        lines.push(x
          ? 'Buffer X channel "' + x.name + '" found (on ' + x.keyName + ')' + (x.paused ? ' (its queue is PAUSED in Buffer!)' : '')
          : 'Buffer X: no X channel found in Buffer, so posts go to Instagram only (connect X in Buffer, then run setup again)');
      } else {
        lines.push('X: posting is turned off (script property POST_TO_X = true turns it on)');
      }
      lines.push('Facebook: posting is turned off');
    } catch (e) {
      lines.push('Buffer problem: ' + e.message);
    }
  }
  console.log(lines.join('\n'));
}

/** CFG.POSTING_STOPPED (2026-12-12): a trigger run removes all triggers and does nothing else. */
function postingStopped_() {
  if (!CFG.POSTING_STOPPED) return false;
  stopAutoPosting();
  console.log('Posting is stopped (CFG.POSTING_STOPPED in Config.js); nothing was posted.');
  return true;
}

function scheduledRun() {
  if (postingStopped_()) return;
  // When CFG.RUN_HOURS or CFG.REPOST_HOUR was changed in the code, the first trigger run moves the daily
  // triggers to the new hours by itself (no need to run setup), and a run at an old hour posts nothing.
  if (prop_('TRIGGER_HOURS', '') !== triggerPlan_()) {
    installTriggers_();
    const hour = Number(nowIst_('H'));
    if (CFG.RUN_HOURS.indexOf(hour) < 0) {
      console.log(`Run times are now ${CFG.RUN_HOURS.join(', ')} h (India time); this run at ${hour} h posts nothing.`);
      return;
    }
  }
  runPipeline_(true);
}

function runNow() {
  runPipeline_(false);
}

function stopAutoPosting() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  console.log('All triggers removed. Run setup() to start again.');
}

/** The daily trigger hours as one string, kept in the script property TRIGGER_HOURS when they are installed. */
function triggerPlan_() {
  return CFG.RUN_HOURS.join(',') + (CFG.REPOST_ON && CFG.REPOST_QUEUE.length ? '; repost ' + CFG.REPOST_HOUR : '') +
    (CFG.HOURLY_ON ? '; news every ' + CFG.NEWS_EVERY_MIN + ' min' : '');
}

function installTriggers_() {
  if (postingStopped_()) return;
  deleteTriggers_('scheduledRun');
  deleteTriggers_('repostRun');
  deleteTriggers_('hourlyRun');
  const daily = (fn, h) => ScriptApp.newTrigger(fn).timeBased().everyDays(1).atHour(h).nearMinute(0).inTimezone(CFG.TZ).create();
  CFG.RUN_HOURS.forEach(h => daily('scheduledRun', h));
  if (CFG.REPOST_ON && CFG.REPOST_QUEUE.length) daily('repostRun', CFG.REPOST_HOUR);
  if (CFG.HOURLY_ON) ScriptApp.newTrigger('hourlyRun').timeBased().everyMinutes(CFG.NEWS_EVERY_MIN).create();
  props_().setProperty('TRIGGER_HOURS', triggerPlan_());
}

function deleteTriggers_(fn) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === fn).forEach(t => ScriptApp.deleteTrigger(t));
}

function scheduleOnce_(fn, minutes) {
  deleteTriggers_(fn);
  ScriptApp.newTrigger(fn).timeBased().after(minutes * 60 * 1000).create();
}

/**
 * Every CFG.NEWS_EVERY_MIN minutes (trigger): posts the next new story of the chosen Google News pages
 * (CFG.MAIN_NEWS_FEEDS) as a reel. It waits when another post went out less than HOURLY_MIN_GAP_MIN ago. No daily
 * count limit since 20 Dec 2026; see hourlyBlocked_ for what can still hold it back.
 */
function hourlyRun() {
  timed_(hourlyRun_);
}

/** Runs fn and adds its seconds to the RUNTIME_BY_HOUR script property ({hour number: seconds}, last 24 hours). */
function timed_(fn) {
  const t0 = Date.now();
  try {
    return fn();
  } finally {
    try {
      const now = Math.floor(t0 / 3600000);
      const log = runtimeLog_();
      log[now] = Math.round((log[now] || 0) + (Date.now() - t0) / 1000);
      props_().setProperty('RUNTIME_BY_HOUR', JSON.stringify(log));
    } catch (e) {
      console.warn('Runtime log: ' + e.message);
    }
  }
}

function runtimeLog_() {
  const now = Math.floor(Date.now() / 3600000);
  let log = {};
  try {
    log = JSON.parse(prop_('RUNTIME_BY_HOUR', '{}')) || {};
  } catch (e) {
    log = {};
  }
  Object.keys(log).forEach(h => { if (Number(h) <= now - 24) delete log[h]; });
  return log;
}

/** Minutes the timed_ triggers ran in the last 24 hours (Google allows about 90 a day on a free account). */
function runtimeUsedMin_() {
  const log = runtimeLog_();
  return Object.keys(log).reduce((a, h) => a + Number(log[h] || 0), 0) / 60;
}

function hourlyRun_() {
  if (postingStopped_()) return;
  try { vedEnsureTrigger_(); } catch (e) { console.warn('Ved trigger: ' + e.message); } // Ved.js, added 18 Dec 2026
  if (prop_('TRIGGER_HOURS', '') !== triggerPlan_()) installTriggers_();
  if (!CFG.HOURLY_ON) {
    deleteTriggers_('hourlyRun');
    return;
  }
  const why = hourlyBlocked_();
  if (why) {
    console.log('Hourly news check: not now, ' + why);
    return;
  }
  runHourly_();
}

/** Makes a reel from the latest hourly post's image and logs the link, to look at it (nothing is posted). */
function testReel() {
  const row = logRows_().filter(r => /^hourly/.test(String(r.tier || '')) && r.folderId).pop();
  if (!row) throw new Error('No hourly post in the log yet.');
  const folder = DriveApp.getFolderById(String(row.folderId));
  const post = readPost_(folder);
  const url = reelUrl_(reelImageUrls_(post, folder), postKind_(post));
  console.log('Reel (not posted): ' + url);
  return url;
}

/** Draws a saved hourly post again as reel slides (reelPlan_) and returns their public image links. */
function reelImageUrls_(post, folder) {
  const out = renderAndCheck_(Object.assign({}, post, { format: 'single', style: 'reel' }), folder);
  if (out.problems.length) console.log('Image check: ' + out.problems.map(p => `slide ${p.index + 1}: ${p.problem}`).join('; '));
  return out.images.map(uploadImage_);
}

/**
 * Posts the latest hourly news that went out as an image again, as a reel with music (user, 12 Dec 2026:
 * "Abhi reel me post karo, mai purana post hata dunga": they delete the image post themselves).
 * Run from the editor. A news story is sent as a reel only once (reel.json in its folder).
 */
function postLatestAsReel() {
  if (postingStopped_()) throw new Error('Posting is stopped; nothing was sent.');
  if (!isLive_()) throw new Error('MODE is not live; nothing was sent.');
  const info = logRows_().filter(r => /^hourly/.test(String(r.tier || '')) && r.folderId &&
    /^(posted|sent to Buffer)$/.test(String(r.status))).pop();
  if (!info) throw new Error('No posted hourly news in the log yet.');
  const folder = DriveApp.getFolderById(String(info.folderId));
  if (folder.getFilesByName('reel.json').hasNext()) {
    throw new Error('Already posted as a reel: ' + folder.getName() + ' (reel.json); nothing was sent.');
  }
  const post = readPost_(folder);
  const video = reelUrl_(reelImageUrls_(post, folder), postKind_(post));
  const sent = bufferReel_(video, post.story.caption);
  if (sent.refused) throw new Error('Buffer refused the reel: ' + sent.refused);
  writeFile_(folder, 'reel.json', JSON.stringify({
    buffer_post_id: sent.id, status: sent.status, created: nowIst_(), reel: video, image_post_row: info.row,
  }, null, 2), 'application/json');
  addLog_({
    status: 'sent to Buffer', tier: 'hourly reel', head: info.head, story: info.story, buffer: sent.id,
    folder: info.folder, folderId: info.folderId,
    notes: `Same news as row ${info.row} (image post), posted again as a reel with music; the user deletes the image post.`,
  });
  scheduleOnce_('checkPending', 4);
  console.log(`Reel sent to Buffer (${sent.id}, ${sent.status}): ${info.head}`);
  return sent.id;
}

/** One hourly news check right now (run from the editor): no gap or daily-limit checks. */
function hourlyNow() {
  if (postingStopped_()) return;
  if (prop_('TRIGGER_HOURS', '') !== triggerPlan_()) installTriggers_();
  runHourly_();
}

function runHourly_() {
  if (!prop_('GROQ_API_KEY', '')) console.warn('GROQ_API_KEY is not in Script properties, so the other AI keys are used.');
  PREFER_PROVIDER_ = 'groq';
  try {
    runPipeline_(false, true);
  } finally {
    PREFER_PROVIDER_ = '';
  }
}

/** Why the hourly check should not post now ('' = go ahead). */
function hourlyBlocked_() {
  if (!isLive_()) return 'MODE is not live';
  const hour = Number(nowIst_('H'));
  const minute = Number(nowIst_('m'));
  const fixed = CFG.RUN_HOURS.concat(CFG.REPOST_ON && CFG.REPOST_QUEUE.length ? [CFG.REPOST_HOUR] : []);
  if (fixed.indexOf(hour) >= 0) return `the ${hour} h post runs in this hour`;
  if (minute >= 40 && fixed.indexOf((hour + 1) % 24) >= 0) return `the ${(hour + 1) % 24} h post is due soon`;
  const today = nowIst_('yyyy-MM-dd');
  let last = 0;
  let count = 0;
  logRows_().forEach(r => {
    if (isNaN(r.time) || !/^(posted|sent to Buffer|posting|drawing|ready|unknown)/i.test(String(r.status || ''))) return;
    last = Math.max(last, r.time.getTime());
    if (/^hourly/.test(String(r.tier || '')) && Utilities.formatDate(r.time, CFG.TZ, 'yyyy-MM-dd') === today) count++;
  });
  if (CFG.HOURLY_SAFETY_MAX && count >= CFG.HOURLY_SAFETY_MAX) return `already ${count} hourly posts today (HOURLY_SAFETY_MAX)`;
  const used = runtimeUsedMin_();
  if (used >= CFG.NEWS_RUNTIME_MIN) return `${used.toFixed(0)} min of Google's daily trigger time used (${count} news today)`;
  const left = bufferLeft30d_();
  if (left < CFG.BUFFER_KEEP_30D) return `only ${left} Buffer requests left in this 30-day period (${count} news today)`;
  const ago = last ? (Date.now() - last) / 60000 : Infinity;
  // Nearly out of Google's minutes: one news an hour, so the news does not stop completely.
  const gap = used >= 0.8 * CFG.NEWS_RUNTIME_MIN ? Math.max(55, CFG.HOURLY_MIN_GAP_MIN) : CFG.HOURLY_MIN_GAP_MIN;
  if (ago < gap) return `the last post went out ${Math.round(ago)} min ago`;
  console.log(`News today: ${count}; ${used.toFixed(0)} min of trigger time in 24 h; Buffer requests left: ${left}`);
  return '';
}

/** Titles the hourly check tried in the last 6 hours without posting, so it does not try them again every hour. */
function hourlyTried_(add) {
  const cache = CacheService.getScriptCache();
  let list = [];
  try {
    list = JSON.parse(cache.get('HOURLY_TRIED') || '[]');
  } catch (e) {
    list = [];
  }
  if (add) {
    list = unique_(list.concat([add])).slice(-30);
    cache.put('HOURLY_TRIED', JSON.stringify(list), 21600);
  }
  return list;
}

function runPipeline_(enforceGap, hourly) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    console.warn('Another run is still working; skipping this one.');
    return;
  }
  const t0 = Date.now();
  let row = null;
  try {
    try {
      if (hourly) newsBufferCheck_();
      else updatePending_();
    } catch (e) {
      console.warn('Could not update earlier posts: ' + e.message);
    }
    if (enforceGap && isLive_()) {
      const gapH = lastLivePostAgeHours_();
      if (gapH < CFG.MIN_POST_GAP_HOURS) {
        console.log(`Last live post was ${gapH.toFixed(1)} h ago (< ${CFG.MIN_POST_GAP_HOURS} h); skipping to avoid spam.`);
        return;
      }
    }
    // Live: stop before any work if the Instagram account is not connected in Buffer (the error is emailed).
    if (isLive_()) igChannel_();
    const recent = recentTopics_(hourly).concat(hourly ? hourlyTried_() : []);
    let picks;
    if (hourly) {
      // News posts (user, 17 Dec 2026): every new story of the chosen Google News pages, in order, no AI picker.
      const cands = mainNewsCandidates_().filter(c => !isDuplicateTopic_(c.title, recent))
        .filter(c => !CFG.NEWS_QUOTES_ONLY || storyHasQuote_(c));
      picks = mainNewsPicks_(cands, CFG.NEWS_QUOTES_ONLY ? 6 : 4);
      if (!picks.length) {
        console.log(`Google News: nothing new to post${CFG.NEWS_QUOTES_ONLY ? ' (no new story quotes anyone)' : ''} (${secondsSince_(t0)} s).`);
        return;
      }
      console.log(`Google News: ${cands.length} new stories not posted yet (${secondsSince_(t0)} s)`);
    } else {
      const cands = gatherCandidates_().filter(c => !isDuplicateTopic_(c.title, recent));
      const count = t => cands.filter(c => c.tier === t).length;
      console.log(`Candidates: perplexity ${count('perplexity')}, trends ${count('trends')}, top ${count('top')}, news ${count('news')} (${secondsSince_(t0)} s)`);
      picks = chooseStories_(cands, recent, {});
    }
    if (!picks.length) {
      addLog_({ status: 'skipped', notes: 'No fresh story (big news or tech) passed the rules.' });
      notify_('@' + CFG.HANDLE + ': nothing posted this time', ['No fresh story (big news or tech) passed the rules in this run.']);
      return;
    }
    const tried = [];
    let prepared = null;
    for (const pick of picks) {
      if (tried.length && secondsSince_(t0) > (hourly ? CFG.SLOT_NEXT_STORY_BEFORE_S : CFG.SECOND_STORY_BEFORE_S)) break;
      console.log(`Trying [${pick.tier}, ${pick.kind}] ${pick.title} (${secondsSince_(t0)} s)`);
      const res = prepareStory_(pick, { single: hourly });
      if (res.ok) {
        prepared = res;
        break;
      }
      if (hourly) hourlyTried_(pick.title);
      tried.push(`${pick.title}: ${res.reason}`);
      console.log('Dropped: ' + res.reason);
    }
    if (!prepared && hourly) {
      console.log('News post: nothing posted.\n' + tried.join('\n'));
      addLog_({ status: 'skipped', tier: 'hourly', story: picks.map(p => p.title).join(' | '),
        notes: 'News post: no story could be prepared.\n' + tried.join('\n') });
      return;
    }
    if (!prepared) {
      addLog_({ status: 'skipped', story: picks.map(p => p.title).join(' | '), notes: tried.join('\n') });
      notify_('@' + CFG.HANDLE + ': nothing posted this time', ['No story could be verified well enough:'].concat(tried));
      return;
    }
    const folder = savePrepared_(prepared);
    row = addLog_({
      status: 'ready', tier: (hourly ? 'hourly ' : '') + prepared.pick.tier, head: prepared.story.head, story: prepared.pick.title,
      folder: folder.getUrl(), folderId: folder.getId(), notes: prepared.notes,
    });
    console.log(`Story ready: ${prepared.story.head} (${secondsSince_(t0)} s)`);
    if (secondsSince_(t0) < CFG.PHASE_A_BUDGET_S) {
      publishRow_(row);
      console.log(`Done (${secondsSince_(t0)} s)`);
    } else {
      scheduleOnce_('continueRun', 1);
      console.log('Images and posting continue in a minute (continueRun).');
    }
  } catch (e) {
    fail_(e, row);
  } finally {
    lock.releaseLock();
  }
}

function prepareStory_(pick, opts) {
  const single = Boolean(opts && opts.single);
  const strictVerify = prop_('STRICT_VERIFY', 'false').toLowerCase() === 'true';
  // Quotes only, English: the quote, its speaker and the speaker's photo come first, from the headlines alone, so a story
  // that can't become a quote card costs one short AI call, not the research and the whole post (quoteFirst_).
  let early = null;
  if (single && CFG.HOURLY_AS_REEL && CFG.NEWS_QUOTES_ONLY && newsLangMode_() === 'english' && quoteTurn_()) {
    early = quoteFirst_(pick);
    if (!early) return { ok: false, reason: 'quotes only: ' + (QUOTE_WHY_ || 'no quote with a free photo of the speaker') };
  }
  const research = researchStory_(pick);
  if (research.rejected) return { ok: false, reason: 'research says: ' + research.rejected };
  if (strictVerify) {
    if (research.tooOld) return { ok: false, reason: `main event is from ${research.date}, too old` };
    if (research.verified.length < CFG.MIN_VERIFIED_FACTS) {
      return { ok: false, reason: `only ${research.verified.length} facts confirmed by two sources` };
    }
  } else if (!research.summary && !(research.verified && research.verified.length)) {
    return { ok: false, reason: 'no story details available' };
  }
  // The Hindi headlines, so the writer copies the names from them (19 Dec 2026: "नेटनेगेट", "शोभा अख़्तर").
  research.headline_sources = [{ title: pick.title.replace(/\s+-\s+[^-]+$/, ''), source: pick.source || '' }]
    .concat((pick.news || []).map(n => ({ title: n.title, source: n.source || '' }))).filter(h => h.title).slice(0, 7);
  research.headlines = unique_(research.headline_sources.map(h => h.title)).slice(0, 6);
  // Reels: as many cards (and slides) as the story's details need.
  const flexible = single && CFG.HOURLY_AS_REEL;
  // Language (NewsLang.js): state news in the state's language, international news in English, the rest in Hindi.
  const langInfo = flexible ? newsLanguageFor_(pick.title, research.headlines.slice(1))
    : { lang: newsLangMode_() === 'english' ? 'en' : 'hi', why: 'tech' };
  const lang = langInfo.lang;
  research.lang = lang;
  research.lang_why = langInfo.why;
  const norm = raw => normaliseStory_(Object.assign({}, raw, { lang: lang, head_hi: (raw && raw.head_hi) || written.head_hi }));
  const written = writeStory_(research, flexible) || {};
  // Hourly news must be new: drop a story whose main event is older than CFG.HOURLY_MAX_EVENT_AGE_DAYS.
  const eventDate = String(written.event_date || '').trim();
  // Not for the chosen Google News pages (pick.main): Google lists them as new (MAIN_NEWS_FRESH_HOURS), and the writer's
  // date can be wrong ("Haryana Samwad 2026 Live" got 2026-01-01).
  if (single && !pick.main && eventAgeDays_(eventDate) > CFG.HOURLY_MAX_EVENT_AGE_DAYS) {
    return { ok: false, reason: `old news: the main event is from ${eventDate}` };
  }
  let story = norm(written);
  let problems = checkStory_(story, flexible);
  if (problems.length) {
    story = norm(fixStory_(story, problems, research, flexible));
    problems = checkStory_(story, flexible);
    const fatal = problems.filter(p => /is empty|must be in |no links allowed/.test(p));
    if (strictVerify ? problems.length : fatal.length) {
      return { ok: false, reason: 'writing problems: ' + problems.join('; ') };
    }
  }
  if (strictVerify) {
    let issues = factCheck_(story, research);
    if (issues.length) {
      console.log('Fact check: ' + issues.join(' | '));
      story = norm(fixStory_(story, issues, research, flexible));
      issues = checkStory_(story, flexible).concat(factCheck_(story, research));
      if (issues.length) return { ok: false, reason: 'fact check: ' + issues.join('; ') };
    }
  }
  story.kind = pick.kind || 'tech';
  story.event_date = eventDate;
  const deadline = Date.now() + (flexible ? CFG.NEWS_PHOTO_BUDGET_S : CFG.PHOTO_BUDGET_S) * 1000;
  // One-image posts need 1 photo; big news posts have at most 3 slides (slidePlan_), so 3 photos are enough.
  // News posts come in mixed formats (NewsStyles.js).
  // Format: the story decides (decideNewsStyle_) unless CFG.NEWS_STYLE_MODE is 'pattern'.
  const styleInfo = flexible && CFG.NEWS_STYLE_MODE === 'auto' ? decideNewsStyle_(story) : null;
  let style = flexible ? (styleInfo ? styleInfo.style : plannedNewsStyle_()) : '';
  let photos = [];
  // Quote cards (Hindi and English): a person's own words on their photo, an image post (NewsStyles.js).
  let quote = early ? early.quote
    : flexible && quoteLang_(lang) && quoteTurn_() ? verifiedQuote_(written, research, lang) : null;
  if (quote) {
    photos = early ? early.photos : speakerPhoto_(quote, Date.now() + 25000);
    if (photos.length) {
      style = 'quote';
      story.quote = quote;
    } else {
      quote = null; // no photo of the speaker: an ordinary news post instead
    }
  }
  // Quotes only (CFG.NEWS_QUOTES_ONLY): no checked quote with a photo of the speaker, no post.
  if (flexible && CFG.NEWS_QUOTES_ONLY && !quote) {
    return { ok: false, reason: 'quotes only: ' + (QUOTE_WHY_ || 'no quote checked word for word against the headlines, or no free photo of the speaker') };
  }
  if (!quote) {
    photos = findPhotos_(photoArticles_(research, pick), story, research, deadline,
      single ? (flexible ? photosForStyle_(style, story) : 1)
        : story.kind === 'news' ? 3 : CFG.PHOTOS_WANTED, null, flexible ? CFG.NEWS_PHOTO_CHECKS : 0);
  }
  if (!photos.length && photoRequired_() && !(pick.main && CFG.NEWS_WITHOUT_PHOTO)) {
    return { ok: false, reason: 'no usable photo of this story was found (every post must have photos)' };
  }
  if (flexible) {
    if (!quote) style = finalNewsStyle_(style, story, photos);
    newsStyleDone_(style);
  }
  story.photo_credits = unique_(photos.map(p => p.credit).filter(Boolean));
  // Quality Gate (QualityGateHook.js): fixes known wrong names on the slides and caption, then checks the post.
  const gateFixes = qualityGateFix_(story, research);
  story.caption = single ? buildSingleCaption_(story) : buildCaption_(story);
  const gate = qualityGateReview_(story, research, pick);
  if (!gate.ok) return { ok: false, reason: 'quality gate: ' + gate.reasons.join('; ') };
  story.caption = gate.caption;
  const gateNote = qualityGateNote_(gateFixes.concat(gate.fixes), gate.warnings);
  return {
    ok: true, pick: pick, research: research, story: story, photos: photos, format: single ? 'single' : 'carousel', style: style,
    notes: `${photoNote_(photos)}; ${single ? (flexible ? `${style} (${newsPlan_({ style: style, story: story }).length} slides)` : 'one image')
      : slidePlan_(story.kind, photos.length).length + ' slides'}${flexible ? `; ${lang} (${langInfo.why})${styleInfo ? `; ${style}: ${styleInfo.why}` : ''}` : ''}${gateNote}`,
  };
}

/** Days since a YYYY-MM-DD date (negative for a future date), or -Infinity when there is no readable date. */
function eventAgeDays_(d) {
  const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return -Infinity;
  const today = nowIst_('yyyy-MM-dd').split('-').map(Number);
  return (Date.UTC(today[0], today[1] - 1, today[2]) - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000;
}

function photoRequired_() {
  return prop_('REQUIRE_PHOTO', 'true').toLowerCase() !== 'false';
}

function photoNote_(photos) {
  return photos.length
    ? `${photos.length} photo(s) from ` + unique_(photos.map(p => p.outlet || hostOf_(p.article))).join(', ')
    : 'No usable photo found; text-only cover.';
}

/** Saves found photos into the post folder; returns what post.json keeps about them. */
function savePhotos_(folder, photos) {
  return photos.map((ph, i) => {
    const ext = String(ph.blob.getName() || 'photo.jpg').split('.').pop();
    const file = folder.createFile(ph.blob.copyBlob().setName(`photo-${i + 1}.${ext}`));
    return {
      fileId: file.getId(), w: ph.w, h: ph.h, posX: ph.posX, posY: ph.posY, fit: ph.fit || 'cover',
      article: ph.article, outlet: ph.outlet, url: ph.url, credit: ph.credit || '',
    };
  });
}

/** Adds photos to a saved post that has fewer than PHOTOS_WANTED (keeps the ones it has). True if any were added. */
function addPhotosToSaved_(post, folder, budgetS) {
  const have = post.photos || [];
  const articles = [];
  const it = folder.getFilesByName('research.txt');
  if (it.hasNext()) {
    const part = it.next().getBlob().getDataAsString('UTF-8').split(/\nARTICLES:\n/)[1] || '';
    part.split('\n').forEach(line => {
      const m = line.match(/^(https?:\/\/\S+)\s*\|\s*(.*)$/);
      if (m && !SKIP_HOSTS.test(hostOf_(m[1]))) articles.push({ url: m[1], outlet: m[2].trim() || hostOf_(m[1]) });
    });
  }
  const found = findPhotos_(articles, post.story, { summary: post.summary || '' }, Date.now() + budgetS * 1000,
    CFG.PHOTOS_WANTED - have.length, have.map(p => p.url));
  if (!found.length) return false;
  const added = savePhotos_(folder, found);
  added.forEach((p, i) => {
    const file = DriveApp.getFileById(p.fileId);
    file.setName(file.getName().replace(/^photo-\d+/, `photo-${have.length + i + 1}`));
  });
  // Real photos before logos, so the cover gets a photo.
  post.photos = have.concat(added).sort((a, b) => (a.fit === 'contain') - (b.fit === 'contain'));
  post.photo = post.photos[0];
  post.story.photo_credits = unique_(post.photos.map(p => p.credit).filter(Boolean));
  return true;
}

function savePrepared_(p) {
  const folder = postFolder_(p.story.slug);
  const photos = savePhotos_(folder, p.photos || []);
  const photo = photos[0] || null;
  const post = {
    date: nowIst_('yyyy-MM-dd'),
    created: nowIst_('yyyy-MM-dd HH:mm'),
    pick: { tier: p.pick.tier, kind: p.pick.kind || 'tech', title: p.pick.title, why: p.pick.why || '' },
    format: p.format || 'carousel',
    style: p.style || '',
    story: p.story,
    photo: photo,
    photos: photos,
    event_date: p.research.date,
    summary: p.research.summary,
    facts: p.research.verified.map(f => `${f.n}. ${f.text}`),
  };
  writeFile_(folder, 'post.json', JSON.stringify(post, null, 2), 'application/json');
  writeFile_(folder, 'caption.txt', p.story.caption);
  writeFile_(folder, 'research.txt', researchReport_(p.research));
  return folder;
}

function researchReport_(r) {
  return [
    'DATE: ' + r.date,
    'SUMMARY: ' + r.summary,
    '',
    'FACTS (✓ = confirmed by two sources through Google Search, ✗ = not used):',
  ].concat(r.facts.map(f => `${f.ok ? '✓' : '✗'} ${f.n}. ${f.text}   {search sources: ${f.domains.join(', ') || 'none'}}`))
    .concat(['', 'ARTICLES:'])
    .concat(r.articles.map(a => `${a.url} | ${a.outlet}`))
    .join('\n');
}

/** Draws the images for a prepared post and publishes it (or, in test mode, emails a preview). */
function publishRow_(row) {
  const info = logRows_().find(r => r.row === row);
  if (!info || info.status !== 'ready') return;
  setLog_(row, { status: 'drawing' });
  const folder = DriveApp.getFolderById(String(info.folderId));
  if (folder.getFilesByName('published.json').hasNext()) {
    console.log('Already published in ' + folder.getName() + '; skipping duplicate Buffer send.');
    return;
  }
  const post = readPost_(folder);
  const s = post.story;
  // Never a news post without a photo, whatever prepared it.
  if (post.format === 'single' && photoRequired_() && !CFG.NEWS_WITHOUT_PHOTO && !postPhotos_(post).length) {
    setLog_(row, { status: 'skipped', notes: [info.notes, 'Not posted: no photo.'].filter(Boolean).join('\n') });
    return;
  }
  const out = renderAndCheck_(post, folder);
  out.images.forEach(b => folder.createFile(b.copyBlob()));
  const qaNote = out.problems.map(p => `slide ${p.index + 1}: ${p.problem}`).join('; ');
  const notes = [info.notes, qaNote ? 'Image check: ' + qaNote : ''].filter(Boolean).join('\n');
  const preview = [s.caption, 'Drive folder: ' + folder.getUrl()];

  if (out.problems.length && prop_('QA_STRICT', 'true') !== 'false') {
    setLog_(row, { status: 'needs review', notes: notes });
    notify_('@' + CFG.HANDLE + ': post held for review',
      ['The image check still found layout problems, so nothing was posted: ' + qaNote].concat(preview), out.images, true);
    return;
  }
  if (!isLive_()) {
    setLog_(row, { status: 'test (not posted)', notes: notes });
    notify_('@' + CFG.HANDLE + ' TEST: ' + s.head,
      ['MODE is test, so this was NOT posted. When posts look right, set the script property MODE to live.'].concat(preview),
      out.images);
    return;
  }
  setLog_(row, { status: 'posting' });
  const urls = out.images.map(uploadImage_);
  // Hourly news: a reel with music (CFG.HOURLY_AS_REEL); the image goes instead only when the reel was not sent.
  let sent = null;
  let reelNote = '';
  let video = '';
  if (post.format === 'single' && CFG.HOURLY_AS_REEL && (post.style || 'reel') === 'reel') {
    try {
      video = reelUrl_(urls, postKind_(post));
    } catch (e) {
      reelNote = 'Reel not made, image posted instead: ' + e.message;
    }
    if (video) {
      const r = bufferReel_(video, s.caption);
      if (r.refused) reelNote = 'Buffer refused the reel, image posted instead: ' + r.refused;
      else {
        sent = r;
        reelNote = 'Posted as a reel with music.';
      }
    }
    if (reelNote) console.log(reelNote);
  }
  if (!sent) sent = bufferPost_(urls, s.caption, s.head);
  const x = postToX_(urls, s);
  const allNotes = [notes, reelNote, x.note].filter(Boolean).join('\n');
  writeFile_(folder, 'published.json', JSON.stringify({
    buffer_post_id: sent.id,
    status: sent.status,
    x_post_id: x.sent ? x.sent.id : '',
    x_status: x.sent ? x.sent.status : '',
    created: nowIst_(),
    urls: urls,
    reel: sent && video && !/image posted/.test(reelNote) ? video : '',
  }, null, 2), 'application/json');
  setLog_(row, { status: 'sent to Buffer', buffer: sent.id, notes: allNotes });
  // News posts are checked a few at a time by a later run (newsBufferCheck_), to save Google minutes and Buffer requests.
  if (!/^hourly/.test(String(info.tier || ''))) scheduleOnce_('checkPending', 4);
}

/** True only when the script property POST_TO_X is "true" (X posting was turned off on 2026-12-07). */
function xOn_() {
  return prop_('POST_TO_X', 'false').toLowerCase() === 'true';
}

/** Sends the post to X through Buffer, if X is on and an X channel is connected. Never throws: returns {sent, note} for the log. */
function postToX_(urls, s) {
  if (!xOn_()) return { sent: null, note: '' };
  try {
    const x = xChannel_();
    if (!x) return { sent: null, note: 'X: not posted (no X channel connected in Buffer)' };
    const sent = bufferXPost_(x.channelId, urls, xText_(s), s.head);
    return { sent: sent, note: 'X: sent to Buffer (' + sent.id + ')' };
  } catch (e) {
    console.warn('X error: ' + e.message);
    return { sent: null, note: 'X error: ' + e.message };
  }
}

/** The "X: ..." line of a log row's notes ('' if there is none). */
function xNoteLine_(notes) {
  return ((String(notes || '').match(/(?:^|\n)(X(?: error)?: [^\n]*)/) || [])[1] || '');
}

function continueRun() {
  timed_(continueRun_);
}

function continueRun_() {
  deleteTriggers_('continueRun');
  if (postingStopped_()) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    scheduleOnce_('continueRun', 2);
    return;
  }
  let row = null;
  try {
    const ready = logRows_().filter(r => r.status === 'ready');
    if (!ready.length) return;
    row = ready[ready.length - 1].row;
    publishRow_(row);
  } catch (e) {
    fail_(e, row);
  } finally {
    lock.releaseLock();
  }
}

function checkPending() {
  timed_(checkPending_);
}

function checkPending_() {
  deleteTriggers_('checkPending');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    scheduleOnce_('checkPending', 3);
    return;
  }
  try {
    if (updatePending_()) scheduleOnce_('checkPending', 5);
  } catch (e) {
    console.error('checkPending: ' + e.message);
  } finally {
    lock.releaseLock();
  }
}

/**
 * For the news runs: updates the rows handed to Buffer with ONE request for all of them (bufferSnapshot_), only when a
 * few are waiting or the saved list of recent Buffer posts (for the repeat check) has expired after 3 hours.
 */
function newsBufferCheck_() {
  const waiting = logRows_().filter(r => r.status === 'sent to Buffer' && r.buffer).length;
  if (waiting < 4 && CacheService.getScriptCache().get('BUFFER_TITLES') !== null) return;
  BUFFER_SNAPSHOT_ = bufferSnapshot_();
  updatePending_();
}

/** Updates rows that were handed to Buffer. Returns true while some are still on their way. */
function updatePending_() {
  let waiting = false;
  const rows = logRows_();
  rows.forEach(r => {
    let notes = String(r.notes || '');
    const xMatch = notes.match(/(?:^|\n)X: sent to Buffer \(([^)]+)\)/);
    let xJustDone = '';
    // Checked for 30 hours (retryXPost may send an older post); kept waiting for only the first 3.
    const age = Date.now() - r.time.getTime();
    if (xMatch && xBufferKey_() && age <= 30 * 3600000) {
      const xOld = xMatch[0].replace(/^\n/, '');
      try {
        const xp = bufferStatus_(xMatch[1], xBufferKey_());
        if (xp.status === 'sent') {
          xJustDone = xp.externalLink || 'posted';
          notes = notes.replace(xOld, 'X: ' + xJustDone);
          setLog_(r.row, { notes: notes });
          r.notes = notes;
        } else if (xp.status === 'error') {
          const xwhy = (xp.error && xp.error.message) || 'unknown error';
          notes = notes.replace(xOld, 'X error: ' + xwhy);
          setLog_(r.row, { notes: notes });
          r.notes = notes;
          notify_('@' + CFG.HANDLE + ': X could not post', [r.head, xwhy], null, true);
        } else if (age <= 3 * 3600000) {
          waiting = true;
        }
      } catch (e) {
        console.warn('Could not check X post status: ' + e.message);
      }
    }
    const xLine = xNoteLine_(notes);
    // Emails only for posts of the last day, so rows caught up late don't send a pile of old emails.
    const fresh = age <= 24 * 3600000;
    if (r.status === 'sent to Buffer' && r.buffer) {
      // One row whose status can't be read (e.g. the post was deleted in Buffer) must not stop the other rows.
      let p = null;
      let checkErr = '';
      try {
        p = (BUFFER_SNAPSHOT_ && BUFFER_SNAPSHOT_[String(r.buffer)]) || igPostStatus_(String(r.buffer));
        if (!p) checkErr = 'Buffer has no post with this id';
      } catch (e) {
        checkErr = e.message;
      }
      if (checkErr) {
        console.warn(`Could not check Buffer post ${r.buffer} (row ${r.row}): ${checkErr}`);
        if (age > 3 * 3600000) {
          setLog_(r.row, { status: 'unknown (check Buffer)', notes: [notes, 'Status check failed: ' + checkErr].filter(Boolean).join('\n') });
        } else {
          waiting = true;
        }
      } else if (p.status === 'sent') {
        setLog_(r.row, { status: 'posted', link: p.externalLink || '' });
        const msg = ['Instagram: ' + (p.externalLink || '(link not ready yet)')];
        if (xLine) msg.push(xLine);
        msg.push('Drive folder: ' + r.folder);
        if (fresh) notify_('@' + CFG.HANDLE + ': posted ✓ ' + r.head, msg);
      } else if (p.status === 'error') {
        const why = (p.error && p.error.message) || 'unknown error';
        setLog_(r.row, { status: 'Buffer error', notes: [notes, why].filter(Boolean).join('\n') });
        if (fresh) notify_('@' + CFG.HANDLE + ': Buffer could not post', [r.head, 'Instagram: ' + why].concat(xLine ? [xLine] : []), null, true);
      } else if (age > 3 * 3600000) {
        setLog_(r.row, { status: 'unknown (check Buffer)' });
      } else {
        waiting = true;
      }
    } else if (xJustDone) {
      notify_('@' + CFG.HANDLE + ': X posted ✓ ' + r.head, ['X: ' + xJustDone, 'Instagram: ' + (r.link || r.status || ''), 'Drive folder: ' + r.folder]);
    }
  });
  return waiting;
}

function fail_(e, row) {
  const msg = String((e && e.message) || e);
  console.error((e && e.stack) || msg);
  try {
    if (row) setLog_(row, { status: 'error', notes: msg });
    else addLog_({ status: 'error', notes: msg });
  } catch (e2) {
    console.error('Could not write the log: ' + e2.message);
  }
  notify_('@' + CFG.HANDLE + ': run failed', [msg], null, true);
}

/**
 * Draws the 5 slides from the built-in sample story. Photos: files named "sample-photo…" (JPEG/PNG) in the
 * Drive folder; without them (and with an AI key) photos for the sample story are looked up on Wikimedia Commons.
 */
function previewDesign() {
  const folder = postFolder_('design-preview');
  const story = Object.assign({}, EXAMPLE_POST);
  let photos = [];
  const it = rootFolder_().searchFiles("title contains 'sample-photo' and trashed = false");
  while (it.hasNext() && photos.length < CFG.PHOTOS_WANTED) {
    const f = it.next();
    const info = imageInfo_(f.getBlob().getBytes());
    if (info) photos.push({ fileId: f.getId(), w: info.w, h: info.h, posX: 50, posY: 45 });
  }
  if (!photos.length && hasAiKey_()) {
    const found = findPhotos_([], story, { summary: story.hook }, Date.now() + 80 * 1000);
    photos = savePhotos_(folder, found);
    story.photo_credits = unique_(photos.map(p => p.credit).filter(Boolean));
  }
  story.caption = buildCaption_(story);
  const post = { date: nowIst_('yyyy-MM-dd'), story: story, photo: photos[0] || null, photos: photos };
  const out = hasAiKey_()
    ? renderAndCheck_(post, folder)
    : Object.assign(renderPost_(post, folder), { problems: [] });
  out.images.forEach(b => folder.createFile(b.copyBlob()));
  const qa = out.problems.length
    ? 'Image check found: ' + out.problems.map(p => `slide ${p.index + 1}: ${p.problem}`).join('; ')
    : 'Image check: no problems found.';
  console.log(`Design preview saved: ${folder.getUrl()}\n${photoNote_(photos)}\n${qa}`);
  notify_('@' + CFG.HANDLE + ': design preview', [qa, photoNote_(photos), 'Drive folder: ' + folder.getUrl()], out.images, true);
}

/**
 * Run by hand: sends the latest published post of the last 24 hours to X if it has not gone there yet
 * (X failed, or X was not connected in Buffer at the time), using the images already uploaded.
 */
function retryXPost() {
  if (!xOn_()) {
    console.log('X posting is turned off. Set the script property POST_TO_X to true first.');
    return;
  }
  const x = xChannel_();
  if (!x) throw new Error('No X channel found in Buffer. Connect X in Buffer first, then run this again.');
  const target = logRows_().reverse().find(r => r.folderId && Date.now() - r.time.getTime() <= 24 * 3600000 &&
    DriveApp.getFolderById(String(r.folderId)).getFilesByName('published.json').hasNext());
  if (!target) {
    console.log('No post was published in the last 24 hours.');
    return;
  }
  const folder = DriveApp.getFolderById(String(target.folderId));
  const pub = JSON.parse(folder.getFilesByName('published.json').next().getBlob().getDataAsString('UTF-8'));
  if (pub.x_post_id) {
    console.log('This post was already sent to X: ' + pub.x_post_id + ' (' + target.head + ')');
    return;
  }
  const post = readPost_(folder);
  const xSent = bufferXPost_(x.channelId, pub.urls, xText_(post.story), post.story.head);
  pub.x_post_id = xSent.id;
  pub.x_status = xSent.status;
  writeFile_(folder, 'published.json', JSON.stringify(pub, null, 2), 'application/json');
  const line = 'X: sent to Buffer (' + xSent.id + ')';
  const old = String(target.notes || '');
  const notes = xNoteLine_(old) ? old.replace(xNoteLine_(old), line) : [old, line].filter(Boolean).join('\n');
  setLog_(target.row, { notes: notes });
  scheduleOnce_('checkPending', 4);
  console.log('Sent to X: ' + xSent.id + ' (' + target.head + ')');
}

/**
 * Rebuilds the latest post that was held ('needs review', e.g. by the image check) or failed ('error' in the
 * last 24 hours, e.g. Buffer not reachable) and was not published: adds photos up to PHOTOS_WANTED,
 * rebuilds the caption and slides, and publishes it (with MODE=test only a preview is emailed).
 * If the photo search took long, drawing and posting continue a minute later (continueRun), so one run
 * never hits the 6-minute limit halfway through posting.
 */
function republishNeedsReview() {
  const t0 = Date.now();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    console.log('Another run is active; try again in a moment.');
    return;
  }
  let targetRow = null;
  try {
    const target = logRows_().reverse().find(r => r.folderId && (r.status === 'needs review' ||
      (r.status === 'error' && Date.now() - r.time.getTime() < 24 * 3600000)));
    if (!target) {
      console.log('No held ("needs review") or failed ("error", last 24 h) post found in the log.');
      return;
    }
    targetRow = target.row;
    const folder = DriveApp.getFolderById(String(target.folderId));
    if (folder.getFilesByName('published.json').hasNext()) {
      console.log('Already published in ' + folder.getName() + '; skipping.');
      return;
    }
    const post = readPost_(folder);
    if ((post.photos || []).length < CFG.PHOTOS_WANTED) addPhotosToSaved_(post, folder, 90);
    if (!postPhotos_(post).length && photoRequired_()) {
      setLog_(target.row, { notes: 'Still no usable photo for this story, so it was not posted.' });
      console.log('No usable photo found for ' + folder.getName() + '; not posted.');
      return;
    }
    post.story.caption = captionFor_(post);
    writeFile_(folder, 'post.json', JSON.stringify(post, null, 2), 'application/json');
    writeFile_(folder, 'caption.txt', post.story.caption);
    for (let i = 1; i <= 5; i++) {
      const it = folder.getFilesByName(`slide-${i}.png`);
      while (it.hasNext()) it.next().setTrashed(true);
    }
    setLog_(target.row, { status: 'ready', notes: photoNote_(post.photos || (post.photo ? [post.photo] : [])) });
    if (secondsSince_(t0) < 100) {
      publishRow_(target.row);
    } else {
      scheduleOnce_('continueRun', 1);
      console.log(`Photos ready (${secondsSince_(t0)} s). Slides and posting continue in about a minute (continueRun).`);
    }
  } catch (e) {
    fail_(e, targetRow);
  } finally {
    lock.releaseLock();
  }
}

/** Queue items of CFG.REPOST_QUEUE not handled yet (handled ones are kept in the script property REPOST_DONE). */
function repostLeft_() {
  const done = prop_('REPOST_DONE', '').split(',');
  return CFG.REPOST_QUEUE.filter(item => done.indexOf(item.folderId) < 0);
}

/**
 * Daily at CFG.REPOST_HOUR: posts the next old post of CFG.REPOST_QUEUE (made for @thelumenhindi and still
 * relevant) to the current Instagram account. The post is rebuilt in a new Drive folder: its photos are copied,
 * more are looked up up to PHOTOS_WANTED, and the caption and slides are made again in the current design.
 * Items whose `until` day has passed, that can't be read, or that have no usable photo are skipped (the next
 * one is tried). An item counts as handled once it is tried, so a post Instagram refuses is not sent again.
 */
function repostRun() {
  if (postingStopped_()) return;
  const t0 = Date.now();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    console.warn('Another run is still working; the old post goes out tomorrow.');
    return;
  }
  let row = null;
  try {
    if (isLive_()) igChannel_(); // stops here (with an email) if the Instagram account is not connected in Buffer
    const today = nowIst_('yyyy-MM-dd');
    const markDone = id => {
      if (!isLive_()) return; // in test mode only a preview is emailed, so the item stays in the queue
      const done = prop_('REPOST_DONE', '').split(',').filter(Boolean).concat([id]);
      props_().setProperty('REPOST_DONE', done.join(','));
    };
    let tried = 0;
    for (const item of repostLeft_()) {
      if (tried >= 4 || secondsSince_(t0) > 150) break; // the rest waits for tomorrow
      tried++;
      if (item.until && today > item.until) {
        markDone(item.folderId);
        console.log(`Old post ${item.folderId} is out of date (last day ${item.until}); skipped.`);
        continue;
      }
      let oldFolder = null;
      let post = null;
      try {
        oldFolder = DriveApp.getFolderById(item.folderId);
        post = readPost_(oldFolder);
      } catch (e) {
        // A deleted folder or post is skipped for good; anything else (e.g. Drive not answering) stops this run
        // and the same post is tried again tomorrow.
        if (!/No item with the given ID|not found|Access denied/i.test(e.message)) throw e;
        markDone(item.folderId);
        console.warn(`Old post ${item.folderId} could not be read; skipped: ${e.message}`);
        continue;
      }
      markDone(item.folderId);
      const folder = postFolder_('repost ' + (post.story.slug || 'post'));
      const photos = (post.photos && post.photos.length ? post.photos : post.photo ? [post.photo] : []).map(p => {
        try {
          const f = DriveApp.getFileById(p.fileId);
          return Object.assign({}, p, { fileId: f.makeCopy(f.getName(), folder).getId() });
        } catch (e) {
          return null;
        }
      }).filter(Boolean);
      post.photos = photos;
      post.photo = photos[0] || null;
      const research = oldFolder.getFilesByName('research.txt');
      if (research.hasNext()) research.next().makeCopy('research.txt', folder);
      if (photos.length < CFG.PHOTOS_WANTED) addPhotosToSaved_(post, folder, 90);
      post.story.photo_credits = unique_((post.photos || []).map(p => p.credit).filter(Boolean));
      if (!postPhotos_(post).length && photoRequired_()) {
        addLog_({ status: 'skipped', tier: 'repost', head: post.story.head, folder: folder.getUrl(),
          notes: 'Old post not reposted: no usable photo found.' });
        continue;
      }
      post.story.caption = buildCaption_(post.story);
      post.repost_of = item.folderId;
      post.created = nowIst_('yyyy-MM-dd HH:mm');
      writeFile_(folder, 'post.json', JSON.stringify(post, null, 2), 'application/json');
      writeFile_(folder, 'caption.txt', post.story.caption);
      row = addLog_({
        status: 'ready', tier: 'repost', head: post.story.head, story: (post.pick && post.pick.title) || post.story.head,
        folder: folder.getUrl(), folderId: folder.getId(),
        notes: `Old post from ${post.date || '?'} (folder ${item.folderId}), rebuilt for @${CFG.HANDLE}\n` + photoNote_(post.photos),
      });
      if (secondsSince_(t0) < 100) {
        publishRow_(row);
      } else {
        scheduleOnce_('continueRun', 1);
        console.log('Slides and posting continue in a minute (continueRun).');
      }
      return;
    }
    if (!repostLeft_().length) console.log('All old posts are done.');
  } catch (e) {
    fail_(e, row);
  } finally {
    lock.releaseLock();
  }
}
