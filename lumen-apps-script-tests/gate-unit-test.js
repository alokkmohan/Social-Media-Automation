// Chhote test: node test/unit.js
var QG = require('../lumen-apps-script/QualityGate.js'), assert = require('assert'), n = 0;
function t(name, fn) { fn(); n++; console.log('ok - ' + name); }
var noon = '2026-12-19T06:30:00Z'; // 12:00 IST
var base = { isReel: true, postedAt: noon, recent: [], caption: '' };
function post(o) { var x = {}; for (var k in base) x[k] = base[k]; for (k in o) x[k] = o[k]; return QG.reviewPost(x); }
var good = 'ISRO ने नया उपग्रह लॉन्च किया\n\nविवरण...\n\nस्रोत: AajTak, The Hindu\n\n#ISRO';

t('saaf tech khabar din mein POST hoti hai', function () {
  var r = post({ headline: 'ISRO ने नया उपग्रह लॉन्च किया', caption: good });
  assert.strictEqual(r.action, 'POST', JSON.stringify(r.reasons));
});
t('raat 2 baje DEFER', function () {
  var r = post({ headline: 'ISRO ने नया उपग्रह लॉन्च किया', caption: good, postedAt: '2026-12-18T20:30:00Z' });
  assert.strictEqual(r.action, 'DEFER');
});
t('srot se naam bigda to HOLD (Netanyahu)', function () {
  var r = post({ headline: 'नेटन्याहू ने रैली की योजना बनाई', caption: good.replace('ISRO ने नया उपग्रह लॉन्च किया', 'नेटन्याहू ने रैली की योजना बनाई'),
    sourceText: 'नेतन्याहू ने चुनाव हारने के बाद रैली की योजना बनाई - Reuters', approved: true });
  assert.strictEqual(r.action, 'HOLD');
  assert.ok(r.reasons.join(' ').indexOf('नेतन्याहू') !== -1, JSON.stringify(r.reasons));
});
t('vibhakti ka antar naam ki galti nahi', function () {
  var r = post({ headline: 'खिलाड़ियों की नीलामी पूरी', caption: good.replace('ISRO ने नया उपग्रह लॉन्च किया', 'खिलाड़ियों की नीलामी पूरी'),
    sourceText: 'IPL में खिलाड़ी की नीलामी पूरी हुई' });
  assert.ok(r.reasons.join(' ').indexOf('मेल नहीं') === -1, JSON.stringify(r.reasons));
});
t('jaani galti apne-aap sudhrti hai', function () {
  var r = post({ headline: 'शोभा अख़्तर ने विराट से अपील की', caption: good });
  assert.ok(r.headline.indexOf('शोएब अख़्तर') === 0);
});
t('political post approval bina HOLD, jhuka sawal badla', function () {
  var cap = 'अदालत ने FIR का आदेश दिया\n\nक्या यह राजनीतिक उत्पीड़न है?\n\nस्रोत: BBC, AajTak';
  var r = post({ headline: 'अदालत ने FIR का आदेश दिया', caption: cap });
  assert.strictEqual(r.action, 'HOLD');
  assert.ok(r.caption.indexOf('उत्पीड़न') === -1);
  var r2 = post({ headline: 'अदालत ने FIR का आदेश दिया', caption: cap, approved: true });
  assert.strictEqual(r2.action, 'POST', JSON.stringify(r2.reasons));
});
t('dhundhla srot HOLD', function () {
  var r = post({ headline: 'ISRO ने नया उपग्रह लॉन्च किया', caption: good.replace('AajTak, The Hindu', 'Sports Reports') });
  assert.strictEqual(r.action, 'HOLD');
});
t('image post HOLD', function () {
  assert.strictEqual(post({ headline: 'ISRO ने नया उपग्रह लॉन्च किया', caption: good, isReel: false }).action, 'HOLD');
});
t('Kohli PSL doharav SKIP (Hindi/English naam)', function () {
  var r = post({ headline: 'PSL मालिकों ने कोहली को 450 करोड़ की पेशकश की', caption: good,
    recent: [{ headline: 'PSL टीम ने Kohli को 461 करोड़ का ऑफर दिया', at: '2026-12-19T03:24:00Z' }] });
  assert.strictEqual(r.action, 'SKIP');
});
t('alag khabar doharav nahi', function () {
  var r = post({ headline: 'ISRO ने नया उपग्रह लॉन्च किया', caption: good,
    recent: [{ headline: 'PSL टीम ने Kohli को 461 करोड़ का ऑफर दिया', at: '2026-12-19T03:24:00Z' }] });
  assert.strictEqual(r.action, 'POST');
});
t('ललित मोदी rajneeti nahi', function () {
  var r = post({ headline: 'ललित मोदी ने PSL ऑफर का मज़ाक उड़ाया', caption: good });
  assert.strictEqual(r.action, 'POST', JSON.stringify(r.reasons));
});
console.log(n + ' tests pass');
