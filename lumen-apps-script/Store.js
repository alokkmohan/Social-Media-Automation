/** Google Drive folder per post, a Google Sheet log of every run, and email reports. */

const LOG_COLS = ['Time (IST)', 'Status', 'Source', 'Headline', 'Story picked', 'Buffer post id',
  'Instagram link', 'Drive folder', 'Notes', 'Folder id'];
const COL = { time: 1, status: 2, tier: 3, head: 4, story: 5, buffer: 6, link: 7, folder: 8, notes: 9, folderId: 10 };

function rootFolder_() {
  const id = prop_('ROOT_FOLDER_ID', '');
  if (id) {
    try {
      return DriveApp.getFolderById(id);
    } catch (e) {
      console.warn('Saved Drive folder not found, creating a new one.');
    }
  }
  const f = DriveApp.createFolder(CFG.ROOT_FOLDER);
  props_().setProperty('ROOT_FOLDER_ID', f.getId());
  return f;
}

function postFolder_(slug) {
  return rootFolder_().createFolder(`${nowIst_('yyyy-MM-dd HHmm')} ${slug}`);
}

function logSheet_() {
  const id = prop_('LOG_SHEET_ID', '');
  let ss = null;
  if (id) {
    try {
      ss = SpreadsheetApp.openById(id);
    } catch (e) {
      console.warn('Saved log sheet not found, creating a new one.');
    }
  }
  if (!ss) {
    ss = SpreadsheetApp.create(CFG.LOG_SHEET);
    ss.setSpreadsheetTimeZone(CFG.TZ);
    DriveApp.getFileById(ss.getId()).moveTo(rootFolder_());
    props_().setProperty('LOG_SHEET_ID', ss.getId());
    const sh = ss.getSheets()[0];
    sh.setName('Log');
    sh.getRange(1, 1, 1, LOG_COLS.length).setValues([LOG_COLS]).setFontWeight('bold').setBackground(CFG.YELLOW);
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
    [140, 130, 110, 420, 260, 140, 220, 220, 420, 80].forEach((w, i) => sh.setColumnWidth(i + 1, w));
  }
  return ss.getSheets()[0];
}

function cell_(v) {
  let s = String(v == null ? '' : v);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s.length > 45000 ? s.slice(0, 45000) : s;
}

function addLog_(o) {
  const sh = logSheet_();
  const row = LOG_COLS.map(() => '');
  row[0] = new Date();
  Object.keys(o).forEach(k => { if (COL[k] && k !== 'time') row[COL[k] - 1] = cell_(o[k]); });
  sh.appendRow(row);
  return sh.getLastRow();
}

function setLog_(rowNum, o) {
  const sh = logSheet_();
  Object.keys(o).forEach(k => { if (COL[k] && k !== 'time') sh.getRange(rowNum, COL[k]).setValue(cell_(o[k])); });
}

function logRows_() {
  const values = logSheet_().getDataRange().getValues();
  return values.slice(1).map((r, i) => {
    const o = { row: i + 2 };
    Object.keys(COL).forEach(k => { o[k] = r[COL[k] - 1]; });
    o.time = o.time instanceof Date ? o.time : new Date(o.time);
    return o;
  });
}

/** Headlines and source titles already used in the last REPEAT_DAYS days (log sheet + Buffer). */
function recentTopics_(news) {
  const since = Date.now() - CFG.REPEAT_DAYS * 86400000;
  const out = [];
  // Newest first, so the latest posts are never cut off by the limit below (13 Dec 2026: the same tiger story twice).
  logRows_().slice().reverse().forEach(r => {
    if (!isNaN(r.time) && r.time.getTime() >= since && !/^(skipped|error)/.test(r.status)) {
      if (r.head) out.push(r.head);
      if (r.story) out.push(r.story);
    }
  });
  if (news) {
    // The titles kept by bufferSnapshot_ (no extra Buffer request).
    try {
      JSON.parse(CacheService.getScriptCache().get('BUFFER_TITLES') || '[]').forEach(t => out.push(t));
    } catch (e) {
      console.warn('Saved Buffer titles: ' + e.message);
    }
  } else if (prop_('BUFFER_API_KEY_INSTAGRAM', '')) {
    try {
      bufferRecent_(CFG.REPEAT_DAYS).forEach(t => out.push(t));
    } catch (e) {
      console.warn('Could not read recent Buffer posts: ' + e.message);
    }
  }
  return unique_(out).slice(0, news ? 300 : 60); // news: up to 48 posts a day, so 60 titles would not cover a day
}

const HINDI_STOPWORDS = /^(के|की|का|कि|को|ने|से|में|पर|है|हैं|था|थी|थे|और|भी|ही|तो|लिए|नहीं|क्या|यह|वह|ये|वो|एक|अब|कैसे|क्यों|बाद|साथ|तक|जो|हुआ|हुई|किया|गया|गई|कर|करने|रहा|रही|रहे|सकता|सकती|होगा|होगी)$/;

/** Lower-case words of a title, English and Hindi (Devanagari) alike; the danda "।" is a separator. */
function topicWords_(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\u0900-\u0963\u0966-\u097f]+/g, ' ').trim().split(/\s+/).filter(Boolean);
}

/**
 * Returns true if candidate `title` strongly overlaps with any recently posted source/headline.
 * Hindi words count too (13 Dec 2026: a Hindi Dainik Bhaskar title was posted twice), and a short title
 * (2-3 distinctive words, e.g. the trend "india vs sri lanka") is a repeat when all its words are in one recent title.
 */
function isDuplicateTopic_(title, recent) {
  const words = unique_(topicWords_(title)).filter(w => !SEARCH_STOPWORDS.test(w) && !HINDI_STOPWORDS.test(w) && w.length >= 3);
  if (words.length < 2) return false;
  const need = Math.min(words.length, Math.max(3, Math.ceil(words.length * 0.55)));
  return recent.some(r => {
    const rw = topicWords_(r);
    const shared = words.filter(w => rw.indexOf(w) >= 0).length;
    return shared >= need;
  });
}

/** Hours elapsed since the latest live news post (or Infinity if none). Old posts (repostRun) are not counted. */
function lastLivePostAgeHours_() {
  let latest = 0;
  logRows_().forEach(r => {
    if (!isNaN(r.time) && !/^(repost|hourly)/.test(String(r.tier || '')) && /^(posted|sent to Buffer|posting)$/i.test(String(r.status || ''))) {
      const ms = r.time.getTime();
      if (ms > latest) latest = ms;
    }
  });
  return latest ? (Date.now() - latest) / 3600000 : Infinity;
}

function writeFile_(folder, name, content, mime) {
  const old = folder.getFilesByName(name);
  while (old.hasNext()) old.next().setTrashed(true);
  return folder.createFile(name, content, mime || MimeType.PLAIN_TEXT);
}

function readPost_(folder) {
  const it = folder.getFilesByName('post.json');
  if (!it.hasNext()) throw new Error('post.json not found in ' + folder.getName());
  return JSON.parse(it.next().getBlob().getDataAsString('UTF-8'));
}

function escapeHtml_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Email report to the owner. `always` reports (errors, previews) are sent even when NOTIFY=errors. */
function notify_(subject, paragraphs, images, always) {
  if (!always && prop_('NOTIFY', 'all') === 'errors') return;
  let to = prop_('NOTIFY_EMAIL', '');
  if (!to) {
    try {
      to = Session.getEffectiveUser().getEmail();
    } catch (e) {
      to = '';
    }
  }
  if (!to) return;
  const inline = {};
  let html = paragraphs.map(p => `<p style="font-family:sans-serif">${escapeHtml_(p).replace(/\n/g, '<br>')}</p>`).join('');
  (images || []).forEach((b, i) => {
    inline['s' + i] = b;
    html += `<img src="cid:s${i}" width="270" style="margin:4px;border:1px solid #ddd">`;
  });
  try {
    MailApp.sendEmail({ to: to, subject: subject, htmlBody: html, inlineImages: inline, name: '@' + CFG.HANDLE + ' bot' });
  } catch (e) {
    console.warn('Email not sent: ' + e.message);
  }
}
