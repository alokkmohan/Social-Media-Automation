# lumen-apps-script ke test (Node, laptop par; Apps Script mein push nahi hote)

```
node lumen-apps-script-tests/gate-unit-test.js
node lumen-apps-script-tests/hook-test.js lumen-apps-script
node lumen-apps-script-tests/replay.js lumen-apps-script-tests/autonews-posts-dec16-19.json
```

- `gate-unit-test.js`: QualityGate.js ke 11 test.
- `hook-test.js`: asli Config.js, Writer.js aur QualityGateHook.js ko sandbox mein chala kar 8 test (naam sudhar, galat
  naam par post rukna, dhundhle srot ki jagah Google News ke outlet, doharav, galat photo credit, gate off).
- `replay.js`: 16-19 Dec 2026 ki 47 asli posts par gate (sakht niyamon ke saath, sab flag on).
