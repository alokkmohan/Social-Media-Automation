// Pichhli 47 asli posts par gate chala kar dekhta hai ki kaun si rukti.
// Chalayein: node test/replay.js test/autonews-posts-dec16-19.json
var QG = require('../lumen-apps-script/QualityGate.js');
var fs = require('fs');
var posts = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
var count = { POST: 0, HOLD: 0, SKIP: 0, DEFER: 0 }, posted = [], fixed = 0, why = {};
posts.forEach(function (p) {
  var r = QG.reviewPost({ headline: p.headline, caption: p.caption, isReel: p.isReel, postedAt: p.at, recent: posted });
  count[r.action]++;
  if (r.fixes.length) fixed++;
  r.reasons.forEach(function (x) { var k = x.split(/[:(]/)[0].trim(); why[k] = (why[k] || 0) + 1; });
  // post hui maan lo (asli mein gayi thi), taaki doharav ki jaanch asli kram se ho
  posted.push({ headline: p.headline, text: p.caption.slice(0, 300), at: p.at });
  console.log('[' + r.action + '] ' + p.at.slice(5, 16) + ' ' + p.headline.slice(0, 60));
  r.fixes.forEach(function (f) { console.log('    fix: ' + f); });
  r.reasons.forEach(function (f) { console.log('    - ' + f); });
});
console.log('\nKul:', posts.length, JSON.stringify(count), 'auto-fix wali posts:', fixed);
console.log('Kaaran:', JSON.stringify(why, null, 1));
