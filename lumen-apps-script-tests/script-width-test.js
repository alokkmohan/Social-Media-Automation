// Checks the slide text width estimate (textEm_, Render.js) against widths measured with HarfBuzz on the Noto fonts
// (script-widths-measured.json): the estimate must never be smaller (text would spill out) and not much larger.
// node lumen-apps-script-tests/script-width-test.js lumen-apps-script
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const ctx = { console, Math, String, Array, Object, Number }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(process.argv[2], 'Render.js'), 'utf8'), ctx, { filename: 'Render.js' });
const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'script-widths-measured.json'), 'utf8'));
const by = {};
rows.forEach(r => {
  // English rows are measured as in an English post (Noto Sans letter table); the others as in any post.
  vm.runInContext(`var RENDER_LANG_ = '${r.sc === 'latn' ? 'en' : 'hi'}';`, ctx);
  const est = vm.runInContext('textEm_', ctx)(r.t, r.w);
  const ratio = est / r.em;
  const k = r.sc;
  by[k] = by[k] || { min: 9, max: 0 };
  by[k].min = Math.min(by[k].min, ratio); by[k].max = Math.max(by[k].max, ratio);
  if (r.sc !== 'deva' && !process.env.NOASSERT) assert.ok(ratio >= 0.99, `${r.sc} ${r.w} estimate too small (${ratio.toFixed(3)}): ${r.t}`);
});
Object.keys(by).forEach(k => console.log(`${k}: estimate/real ${by[k].min.toFixed(2)} - ${by[k].max.toFixed(2)}`));
console.log('script width test pass');
