# autonews.ai Quality Gate (free)

Post jaane se pehle ki automatic jaanch, Google Apps Script ke liye. Koi paid tool nahi.

| File | Kaam |
| --- | --- |
| `QualityGate.js` | Har post ki jaanch: naam/tathya ki galti, doharav, dhundhle srot, comments ko srot banana, image post, galat photo credit, raat ki posting, jhuke hue sawal. Jaani galtiyan apne-aap sudharta hai. |
| `ApprovalQueue.js` | Rajneeti/court/crime jaisi khabar Google Sheet mein rukti hai; aap checkbox tick karein to agla run post karta hai. |
| `PROMPT_RULES.md` | Groq prompt mein jodne ke niyam taaki galti shuru mein hi kam ho. |
| `test/unit.js` | 11 chhote test. `node test/unit.js` |
| `test/replay.js` | 16-19 Dec ki 47 asli posts par gate chalata hai. `node test/replay.js test/autonews-posts-dec16-19.json` |

## Pichhli 47 posts par nateeja

Agar yeh gate pehle se laga hota: 12 post seedhe jaati, 29 aapki approval ya sudhar ke liye rukti, 6 doharav ke
karan chhod di jaati. 11 posts mein naam/shabd apne-aap sahi ho jaate (राहत गांधी → राहुल गांधी, शोभा अख़्तर →
शोएब अख़्तर, नेटनेगेट → नेतन्याहू, वैराग्य → अवैध...). Poora byora: `test/replay-output.txt`.

## Main.js mein kaise lagayein (lumen-apps-script)

1. `QualityGate.js` aur `ApprovalQueue.js` ko `lumen-apps-script` folder mein copy karein.
2. Ek nayi Google Sheet banayein; uska ID Script properties mein `QG_SHEET_ID` naam se daalein.
3. Main.js mein, jahan Buffer ko post bheji jaati hai, usse theek pehle:

```js
var r = QG.reviewPost({
  headline: story.headline,            // aapke code mein jo naam ho
  caption: caption,
  sourceText: sourceTitles.join('\n'), // Google News ke lekhon ke title + summary
  isReel: true,
  photoCredits: credits,
  postedAt: new Date(),
  recent: recentPosts,                 // published.json se pichhle 48 ghante: {headline, text, at}
  approved: false
});
if (r.action === 'POST') {
  postToBuffer(r.headline, r.caption /* sudhara hua */);
} else if (r.action === 'HOLD' || r.action === 'DEFER') {
  QGQ_add({ story: story, caption: r.caption }, r);   // sheet mein
} // SKIP: kuch nahi (doharav)
```

4. Har run ke shuru mein pehle sheet ki approved/subah wali posts bhejein:

```js
QGQ_ready().forEach(function (item) {
  postToBuffer(item.post.story.headline, item.post.caption);
  QGQ_markPosted(item.row);
});
```

5. `clasp push` karein. Pehle ek din `CONFIG` ko waise hi rehne dein aur sheet dekhein ki kya ruk raha hai.

`QG.CONFIG` mein samay, doharav ki seema aur approval wala niyam badal sakte hain.
