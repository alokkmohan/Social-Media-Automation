# lumen-apps-script ke test (Node, laptop par; Apps Script mein push nahi hote)

```
node lumen-apps-script-tests/gate-unit-test.js
node lumen-apps-script-tests/hook-test.js lumen-apps-script
node lumen-apps-script-tests/format-language-test.js lumen-apps-script
node lumen-apps-script-tests/script-width-test.js lumen-apps-script
node lumen-apps-script-tests/english-test.js lumen-apps-script
node lumen-apps-script-tests/quotes-only-test.js lumen-apps-script
node lumen-apps-script-tests/replay.js lumen-apps-script-tests/autonews-posts-dec16-19.json
```

- `gate-unit-test.js`: QualityGate.js ke 11 test.
- `hook-test.js`: asli Config.js, Writer.js aur QualityGateHook.js ko sandbox mein chala kar 8 test (naam sudhar, galat
  naam par post rukna, dhundhle srot ki jagah Google News ke outlet, doharav, galat photo credit, gate off).
- `format-language-test.js`: reel/photo/album का चुनाव, राज्य/देश से भाषा, fonts/labels, दूसरी भाषा की post पर gate (21 test),
  और 47 असली शीर्षकों की भाषा।
- `english-test.js`: sirf English mode (CFG.NEWS_LANG_MODE english): English Google News, writer, gate ke English niyam, English slide chaudai (21 test).
- `quotes-only-test.js`: sirf-quote mode, prepareStory_ se poora raasta (AI, research aur photo ke stub ke saath), 5 test.
- `script-width-test.js`: slides par Tamil, Bangla, Gujarati, Punjabi, Odia, Telugu, Kannada, Malayalam text ki chaudai ka andaza
  HarfBuzz se naapi asli chaudai (Noto fonts) se kam na ho.
- `replay.js`: 16-19 Dec 2026 ki 47 asli posts par gate (sakht niyamon ke saath, sab flag on).
