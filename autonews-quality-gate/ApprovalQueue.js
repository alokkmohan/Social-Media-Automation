/**
 * ApprovalQueue.js — rokee gayi posts ko Google Sheet mein rakhta hai; aap "approve" column mein
 * TRUE (checkbox) karein, agla run unhe post karega. Bilkul free (Google Sheets + Apps Script).
 *
 * Ek baar setup: ek nayi Google Sheet banayein, uska ID Script properties mein QG_SHEET_ID naam se daalein.
 * Columns apne-aap ban jaate hain: id | samay | action | headline | kaaran | auto-fix | approve | posted | payload
 */
var QGQ_SHEET = 'Approval';

function QGQ_sheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('QG_SHEET_ID');
  if (!id) throw new Error('Script property QG_SHEET_ID nahi mila');
  var ss = SpreadsheetApp.openById(id);
  var sh = ss.getSheetByName(QGQ_SHEET) || ss.insertSheet(QGQ_SHEET);
  if (sh.getLastRow() === 0) {
    sh.appendRow(['id', 'samay', 'action', 'headline', 'kaaran', 'auto-fix', 'approve', 'posted', 'payload']);
    sh.setFrozenRows(1);
  }
  return sh;
}

/** HOLD ya DEFER wali post ko sheet mein daalein. post = jo bhi object aapka Main.js post karne mein use karta hai. */
function QGQ_add(post, result) {
  var sh = QGQ_sheet_();
  var id = Utilities.getUuid().slice(0, 8);
  sh.appendRow([id, new Date(), result.action, result.headline, result.reasons.join(' | '),
    result.fixes.join(' | '), false, '', JSON.stringify(post)]);
  sh.getRange(sh.getLastRow(), 7).insertCheckboxes();
  return id;
}

/**
 * Post karne layak qatarein: aapne approve tick kiya ho (HOLD), ya DEFER ho aur ab din ho.
 * Har item: {row, post}. Post ho jaane par QGQ_markPosted(row) bulayein.
 */
function QGQ_ready(now) {
  var sh = QGQ_sheet_(), last = sh.getLastRow(), out = [];
  if (last < 2) return out;
  var hour = new Date((now || new Date()).getTime() + 330 * 60000).getUTCHours();
  var rows = sh.getRange(2, 1, last - 1, 9).getValues();
  rows.forEach(function (r, i) {
    if (r[7]) return; // pehle hi post
    var ok = (r[2] === 'HOLD' && r[6] === true) || (r[2] === 'DEFER' && hour >= 6);
    if (ok) out.push({ row: i + 2, post: JSON.parse(r[8]) });
  });
  return out;
}

function QGQ_markPosted(row) {
  QGQ_sheet_().getRange(row, 8).setValue(new Date());
}
