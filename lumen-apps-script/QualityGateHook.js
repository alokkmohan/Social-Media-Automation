/**
 * QualityGateHook.js: joins QualityGate.js (QG) to the news pipeline. Called from prepareStory_ (Main.js).
 * Switch: CFG.QUALITY_GATE_ON (Config.js). Nothing here posts, deletes or changes Buffer.
 */

/** Text fields of a story that appear on the slides or in the caption. */
const QG_TEXT_FIELDS = ['pill', 'head', 'head_marked', 'sub', 'background_title', 'background', 'shock', 'news_title',
  'news', 'q', 'hook', 'caption_context', 'caption_shock', 'caption_question', 'quote'];
const QG_QUESTION_FIELDS = ['q', 'news_title', 'caption_question'];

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
    checkHeadline: story.lang && story.lang !== 'hi' ? (story.head_hi || '') : '',
    photoCredits: (story.photo_credits || []).join('; '), postedAt: new Date(), recent: qgRecent_(), approved: false,
  });
  // A post in another language must carry its Hindi headline, or its names cannot be checked.
  if (story.lang && story.lang !== 'hi' && !story.head_hi) {
    r.reasons.push('हिंदी शीर्षक (head_hi) नहीं मिला, इसलिए नाम जाँचे नहीं जा सके');
    if (r.action === 'POST') r.action = 'HOLD';
  }
  if (r.action !== 'POST') console.log(`Quality gate ${r.action}: ${r.reasons.join(' | ')}`);
  return { ok: r.action === 'POST', caption: r.caption, reasons: r.reasons, fixes: r.fixes, warnings: r.warnings };
}

/** A short note for the log sheet. */
function qualityGateNote_(fixes, warnings) {
  const parts = [];
  if (fixes && fixes.length) parts.push('gate fixed: ' + fixes.join(', '));
  if (warnings && warnings.length) parts.push('gate note: ' + warnings.join(', '));
  return parts.length ? '; ' + parts.join('; ') : '';
}
