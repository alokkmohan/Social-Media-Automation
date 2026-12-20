/**
 * QualityGateHook.js: joins QualityGate.js (QG) to the news pipeline. Called from prepareStory_ (Main.js).
 * Switch: CFG.QUALITY_GATE_ON (Config.js). Nothing here posts, deletes or changes Buffer.
 */

/** Text fields of a story that appear on the slides or in the caption. */
const QG_TEXT_FIELDS = ['pill', 'head', 'head_marked', 'sub', 'background_title', 'background', 'shock', 'news_title',
  'news', 'q', 'hook', 'caption_context', 'caption_shock', 'caption_question', 'quote'];
const QG_QUESTION_FIELDS = ['q', 'news_title', 'caption_question'];

/**
 * Names whose spelling may be corrected from the Google News headlines. Only long names (6+ characters) that are not also
 * ordinary Hindi words and are not close to one (so not मोदी / मोटी, गंभीर). Written without nukta and chandrabindu.
 * Any other mismatch is only written in the log sheet.
 */
const QG_KNOWN_NAMES = ['नेतन्याहू', 'जेलेंस्की', 'जिनपिंग', 'एर्दोगन', 'खामेनेई', 'जयशंकर', 'केजरीवाल', 'अखिलेश', 'तेजस्वी', 'फडणवीस',
  'सिद्धारमैया', 'स्टालिन', 'ओवैसी', 'मल्लिकार्जुन', 'प्रियंका', 'सीतारमण', 'चंद्रबाबू', 'तेंदुलकर', 'जसप्रीत', 'बुमराह',
  'हार्दिक', 'सूर्यकुमार', 'यशस्वी', 'जायसवाल', 'एपस्टीन', 'सहारनपुर'];

function qgSetup_() {
  QG.CONFIG.REQUIRE_APPROVAL_FOR_SENSITIVE = Boolean(CFG.QG_SENSITIVE_HOLD);
  QG.CONFIG.QUIET_HOURS_ON = Boolean(CFG.QG_QUIET_HOURS);
}

/** Google News outlet names of this story (real outlets that carried the headline). */
function qgOutlets_(research) {
  return ((research && research.headline_sources) || []).map(h => String(h.source || '').trim()).filter(Boolean);
}

/**
 * Before the caption is built: fixes known wrong names/words in every text field (slides and caption), makes loaded
 * questions neutral in sensitive news, and replaces vague source names ("Indian Media Outlets") with the real Google
 * News outlets. Returns the list of fixes.
 */
function qualityGateFix_(story, research) {
  if (!CFG.QUALITY_GATE_ON) return [];
  qgSetup_();
  const fixes = QG.fixStory(story, QG_TEXT_FIELDS.filter(f => f in story), QG_QUESTION_FIELDS);
  // Fix-only mode: a headline name that is one or two letters off a name in the Google News headlines takes the
  // headlines' spelling everywhere (नेतनयाहू → नेतन्याहू), instead of stopping the post.
  // Only names in QG_KNOWN_NAMES: an ordinary word must never be swapped (हराया → हटाया turns the news around).
  if (CFG.QG_FIX_ONLY) {
    const src = ((research && research.headlines) || []).join('\n');
    // Hindi: only names in QG_KNOWN_NAMES. English: only words of 5+ letters whose headline spelling is a name (written
    // with a capital in the middle of a headline), so ordinary words are never swapped (Shares / Shared): those are noted.
    QG.nearMissPairs(String(story.head || '') + '\n' + String(story.hook || ''), src)
      .filter(p => /[\u0900-\u097f]/.test(p[0])
        ? QG_KNOWN_NAMES.indexOf(p[1]) >= 0 && QG_KNOWN_NAMES.indexOf(p[0]) < 0
        : p[2] === true && p[0].length >= 5).forEach(([bad, good]) => {
      const re = new RegExp('(^|[^\\u0900-\\u097FA-Za-z])' + bad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[^\\u0900-\\u097FA-Za-z]|$)', 'g');
      let hit = false;
      QG_TEXT_FIELDS.forEach(f => {
        const v = story[f];
        const swap = x => (typeof x === 'string' && re.test(x) ? (hit = true, x.replace(re, '$1' + good)) : x);
        if (typeof v === 'string') { re.lastIndex = 0; story[f] = swap(v); }
        else if (Array.isArray(v)) story[f] = v.map(x => { re.lastIndex = 0; return swap(x); });
      });
      if (hit) fixes.push(bad + ' → ' + good + ' (Google News की spelling)');
    });
  }
  const before = (story.sources || []).join(', ');
  const cleaned = QG.cleanSources(story.sources || [], []);
  const filled = cleaned.length >= QG.CONFIG.MIN_NAMED_SOURCES ? cleaned : QG.cleanSources(cleaned, qgOutlets_(research));
  story.sources = filled.slice(0, 4);
  if (story.sources.join(', ') !== before) fixes.push('स्रोत: ' + (before || '(खाली)') + ' → ' + story.sources.join(', '));
  return fixes;
}

/** Recent posted headlines with their time, for the 48 h repeat check. */
function qgRecent_() {
  const since = Date.now() - 48 * 3600000;
  return logRows_().filter(r => !isNaN(r.time) && r.time.getTime() >= since && r.head &&
    /^(posted|sent to Buffer|posting|drawing|ready|unknown)/i.test(String(r.status || '')))
    // r.story is the Google News (Hindi) title, so a post in another language is still compared in Hindi.
    .map(r => ({ headline: String(r.head), text: String(r.head) + ' ' + String(r.story || ''), at: r.time }));
}

/** After the caption is built: {ok, caption, reasons, fixes, warnings}. ok false = do not post this story. */
function qualityGateReview_(story, research, pick) {
  if (!CFG.QUALITY_GATE_ON) return { ok: true, caption: story.caption, reasons: [], fixes: [], warnings: [] };
  qgSetup_();
  const slides = QG_TEXT_FIELDS.filter(f => f !== 'head').map(f => {
    const v = story[f];
    return Array.isArray(v) ? v.join('\n') : (typeof v === 'string' ? v : '');
  }).join('\n');
  const sourceText = ((research && research.headlines) || []).concat([pick && pick.title || '', research && research.summary || ''])
    .join('\n');
  const r = QG.reviewPost({
    headline: story.head, hook: story.hook, caption: story.caption, extraText: slides + '\n' + (story.head_hi || ''),
    sourceText: sourceText, sources: story.sources || [],
    checkHeadline: needsHeadHi_(story.lang) ? (story.head_hi || '') : '', lang: story.lang || 'hi',
    photoCredits: (story.photo_credits || []).join('; '), postedAt: new Date(), recent: qgRecent_(), approved: false,
  });
  // A post in another language must carry its Hindi headline, or its names cannot be checked (not in English-only mode,
  // where the Google News headlines are English: NewsLang.js needsHeadHi_).
  if (needsHeadHi_(story.lang) && !story.head_hi) {
    r.reasons.push('हिंदी शीर्षक (head_hi) नहीं मिला, इसलिए नाम जाँचे नहीं जा सके');
    if (r.action === 'POST') r.action = 'HOLD';
  }
  if (r.action !== 'POST') console.log(`Quality gate ${r.action}${CFG.QG_FIX_ONLY ? ' (fix only: posted anyway)' : ''}: ${r.reasons.join(' | ')}`);
  // Fix only (user, 20 Dec 2026: "Sirf sudhare, roke nahi"): the post always goes out with the fixes; what the gate
  // would have stopped is written in the log sheet's notes ("gate would stop: ...") so it can be looked at later.
  if (CFG.QG_FIX_ONLY && r.action !== 'POST') {
    return { ok: true, caption: r.caption, reasons: [], fixes: r.fixes,
      warnings: r.warnings.concat(['would stop (' + r.action + '): ' + r.reasons.join(' | ')]) };
  }
  return { ok: r.action === 'POST', caption: r.caption, reasons: r.reasons, fixes: r.fixes, warnings: r.warnings };
}

/** A short note for the log sheet. */
function qualityGateNote_(fixes, warnings) {
  const parts = [];
  if (fixes && fixes.length) parts.push('gate fixed: ' + fixes.join(', '));
  if (warnings && warnings.length) parts.push('gate note: ' + warnings.join(', '));
  return parts.length ? '; ' + parts.join('; ') : '';
}
