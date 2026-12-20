/**
 * Free AI providers: Mistral AI (MISTRAL_API_KEY), Groq (GROQ_API_KEY), and Gemini (GEMINI_API_KEY).
 * Supports automatic multi-model and multi-provider fallback on 429 quota errors.
 */

let LAST_MISTRAL_MS_ = 0;
// Set for one run to put an AI first (the hourly check uses Groq first); '' = the AI_PROVIDER script property.
let PREFER_PROVIDER_ = '';

function aiPref_() {
  return (PREFER_PROVIDER_ || prop_('AI_PROVIDER', 'auto')).toLowerCase();
}

function configuredProviders_() {
  const pref = aiPref_();
  const avail = [];
  if (prop_('MISTRAL_API_KEY', '')) avail.push('mistral');
  if (prop_('GROQ_API_KEY', '')) avail.push('groq');
  if (prop_('GEMINI_API_KEY', '')) avail.push('gemini');
  if (pref !== 'auto' && avail.indexOf(pref) >= 0) {
    return [pref].concat(avail.filter(p => p !== pref));
  }
  return avail;
}

function hasAiKey_() {
  return configuredProviders_().length > 0;
}

function testAi_() {
  const providers = configuredProviders_();
  if (!providers.length) throw new Error('No AI API key is set (MISTRAL_API_KEY, GROQ_API_KEY, or GEMINI_API_KEY).');
  const results = [];
  providers.forEach(p => {
    try {
      if (p === 'mistral') {
        callMistral_([{ role: 'user', content: 'Reply with JSON: {"ok": true}' }], { json: true, label: 'setup' });
        results.push('Mistral OK (' + (CacheService.getScriptCache().get('mistral_model') || prop_('MISTRAL_MODEL', 'mistral-small-latest')) + ')');
      } else if (p === 'groq') {
        callGroq_([{ role: 'user', content: 'Reply with JSON: {"ok": true}' }], { json: true, label: 'setup' });
        results.push('Groq OK (' + (CacheService.getScriptCache().get('groq_model') || groqCandidates_(false)[0]) + ')');
      } else {
        callGemini_({ contents: [{ role: 'user', parts: [{ text: 'Reply with: OK' }] }] }, 'setup');
        results.push('Gemini OK (' + geminiModel_() + ')');
      }
    } catch (e) {
      results.push(p + ' problem: ' + e.message);
    }
  });
  return results.join(' | ');
}

function geminiCandidates_(forGrounding) {
  const chosen = prop_('GEMINI_MODEL', '');
  // gemini-2.0-flash is retired (HTTP 404 "no longer available", 20 Dec 2026).
  const freeModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
  if (chosen) return unique_([chosen].concat(freeModels));
  if (forGrounding) {
    // Gemini 3+ models return HTTP 429 for google_search grounding on the Free Tier.
    return freeModels;
  }
  const cache = CacheService.getScriptCache();
  const cached = cache.get('gemini_model');
  const list = cached ? [cached] : [];
  try {
    const res = UrlFetchApp.fetch(`${CFG.GEMINI_API}/models?pageSize=100`, {
      headers: { 'x-goog-api-key': mustProp_('GEMINI_API_KEY') },
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() === 200) {
      const names = (JSON.parse(res.getContentText()).models || [])
        .filter(m => (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0)
        .map(m => String(m.name).replace(/^models\//, ''))
        .filter(n => /^gemini-\d+(\.\d+)?-flash(-lite)?$/.test(n));
      freeModels.forEach(m => { if (names.indexOf(m) >= 0) list.push(m); });
      names.forEach(m => list.push(m));
    }
  } catch (e) {
    console.warn('Could not list Gemini models: ' + e.message);
  }
  return unique_(list.concat(freeModels));
}

function geminiModel_() {
  return geminiCandidates_(false)[0];
}

function callGemini_(body, label, forGrounding) {
  const key = mustProp_('GEMINI_API_KEY');
  const models = geminiCandidates_(forGrounding);
  const cache = CacheService.getScriptCache();
  let last = '';
  for (const model of models) {
    const url = `${CFG.GEMINI_API}/models/${model}:generateContent`;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const res = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-goog-api-key': key },
        payload: JSON.stringify(body),
        muteHttpExceptions: true,
      });
      const code = res.getResponseCode();
      if (code === 200) {
        const data = JSON.parse(res.getContentText());
        const cand = (data.candidates || [])[0];
        const parts = (cand && cand.content && cand.content.parts) || [];
        const text = parts.filter(p => !p.thought).map(p => p.text || '').join('').trim();
        if (text) {
          if (!forGrounding) cache.put('gemini_model', model, 3600);
          return { text: text, grounding: (cand && cand.groundingMetadata) || null };
        }
        last = `${model} empty answer (` + (cand ? cand.finishReason : JSON.stringify(data.promptFeedback || {})) + ')';
        break;
      }
      last = `${model} HTTP ${code}: ${res.getContentText().slice(0, 260)}`;
      if (code === 404 || code === 400 || code === 429) break; // rotate immediately to next model
      if ([500, 502, 503, 504].indexOf(code) < 0) break;
      if (attempt < 2) Utilities.sleep(4000);
    }
  }
  throw new Error(`Gemini (${label}) failed: ${last}`);
}

function callOpenAiCompat_(endpoint, key, models, messages, opts) {
  opts = opts || {};
  const errs = [];
  for (const model of models) {
    let last = '';
    let useJsonFormat = Boolean(opts.json);
    for (let attempt = 1; attempt <= 2; attempt++) {
      if (opts.minGapMs && LAST_MISTRAL_MS_) {
        const wait = opts.minGapMs - (Date.now() - LAST_MISTRAL_MS_);
        if (wait > 0) Utilities.sleep(wait);
      }
      const payload = {
        model: model,
        messages: messages,
        temperature: opts.temperature == null ? 0.3 : opts.temperature,
      };
      if (useJsonFormat) payload.response_format = { type: 'json_object' };
      if (/qwen3\.8/i.test(model) && !opts.vision) payload.max_completion_tokens = 850;
      const res = UrlFetchApp.fetch(endpoint, {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + key },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true,
      });
      if (opts.minGapMs) LAST_MISTRAL_MS_ = Date.now();
      const code = res.getResponseCode();
      if (code === 200) {
        const data = JSON.parse(res.getContentText());
        const text = String((data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '').trim();
        if (text) {
          if (opts.cacheKey) CacheService.getScriptCache().put(opts.cacheKey, model, 3600);
          return text;
        }
        last = `${model} empty answer`;
        break;
      }
      const resText = res.getContentText();
      last = `${model} HTTP ${code}: ${resText.slice(0, 260)}`;
      if (code === 400 && useJsonFormat && /json_validate_failed/i.test(resText) && attempt < 2) {
        useJsonFormat = false;
        continue;
      }
      if (code === 429 && attempt < 2) {
        if (/Request too large/i.test(resText)) break;
        const m = resText.match(/try again in ([\d.]+)\s*s/i);
        const waitMs = m ? Math.ceil(Number(m[1]) * 1000) + 700 : 2500;
        // Per-minute limits (e.g. Groq vision) often ask for 20-40 s: the next model or provider is faster than waiting.
        if (waitMs > (opts.vision ? 6000 : 20000)) break;
        Utilities.sleep(waitMs);
        continue;
      }
      if ([400, 404, 429].indexOf(code) >= 0) break;
      if ([500, 502, 503, 504].indexOf(code) < 0) break;
      if (attempt < 2) Utilities.sleep(3000);
    }
    if (last) errs.push(last);
  }
  throw new Error(`${opts.name || 'API'} (${opts.label || 'call'}) failed: ${errs.slice(0, 3).join(' | ')}`);
}

function callMistral_(messages, opts) {
  opts = opts || {};
  const key = mustProp_('MISTRAL_API_KEY');
  const chosen = prop_('MISTRAL_MODEL', '');
  const models = opts.vision
    ? unique_([chosen, 'mistral-small-latest', 'pixtral-12b-2409'].filter(Boolean))
    : unique_([chosen, 'mistral-small-latest', 'mistral-medium-latest', 'open-mistral-nemo'].filter(Boolean));
  return callOpenAiCompat_(CFG.MISTRAL_API, key, models, messages,
    Object.assign({ name: 'Mistral', minGapMs: 1150, cacheKey: opts.vision ? '' : 'mistral_model' }, opts));
}

function groqCandidates_(vision) {
  const chosen = prop_('GROQ_MODEL', '');
  const fallback = vision
    ? ['qwen/qwen3.8-27b', 'meta-models/muse-spark-open', 'meta-llama/llama-4-scout-17b-16e-instruct']
    : ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'qwen/qwen3-32b', 'llama-3.1-8b-instant'];
  const key = mustProp_('GROQ_API_KEY');
  const cache = CacheService.getScriptCache();
  const listKey = vision ? 'groq_vision_models' : 'groq_text_models';
  let live = [];
  const cachedList = cache.get(listKey);
  if (cachedList) {
    try { live = JSON.parse(cachedList); } catch (e) { live = []; }
  }
  if (!live.length) {
    try {
      const url = CFG.GROQ_API.replace(/\/chat\/completions$/, '/models');
      const res = UrlFetchApp.fetch(url, {
        headers: { Authorization: 'Bearer ' + key },
        muteHttpExceptions: true,
      });
      if (res.getResponseCode() === 200) {
        const all = (JSON.parse(res.getContentText()).data || [])
          .filter(m => m && m.id && m.active !== false)
          .map(m => String(m.id))
          .filter(id => !/whisper|orpheus|prompt-guard|safeguard|playai|tts|guard/i.test(id));
        if (all.length) {
          live = all;
          cache.put(listKey, JSON.stringify(all), 3600);
        }
      }
    } catch (e) {
      console.warn('Could not list Groq models: ' + e.message);
    }
  }
  const preferred = chosen ? [chosen].concat(fallback) : fallback;
  if (!live.length) return unique_(preferred);
  const picked = [];
  if (chosen) picked.push(chosen);
  preferred.forEach(m => { if (live.indexOf(m) >= 0) picked.push(m); });
  if (vision) {
    live.filter(id => /vision|qwen3\.8|llama-4|muse-spark/i.test(id)).forEach(id => picked.push(id));
  } else {
    live.forEach(id => picked.push(id));
  }
  return unique_(picked.length ? picked : fallback);
}

function callGroq_(messages, opts) {
  opts = opts || {};
  const key = mustProp_('GROQ_API_KEY');
  const models = groqCandidates_(Boolean(opts.vision));
  return callOpenAiCompat_(CFG.GROQ_API, key, models, messages,
    Object.assign({ name: 'Groq', cacheKey: opts.vision ? '' : 'groq_model' }, opts));
}

/** Answer using Google Search (Gemini only). Returns the text plus the web sources Gemini actually used. */
function askGrounded_(prompt, label) {
  const r = callGemini_({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.2 },
  }, label, true);
  const g = r.grounding || {};
  const chunks = (g.groundingChunks || []).map(c => {
    const w = c.web || {};
    return { uri: String(w.uri || ''), title: String(w.title || '').toLowerCase().replace(/^www\./, '') };
  });
  return {
    text: r.text.replace(/\*\*/g, ''),
    chunks: chunks,
    supports: g.groundingSupports || [],
    queries: g.webSearchQueries || [],
  };
}

function schemaSummary_(schema) {
  if (!schema) return '';
  return '\n\nReturn ONLY valid JSON matching this schema (no markdown fences, no extra text):\n' + JSON.stringify(schema);
}

/** Answer as JSON that follows `schema`. `images` (optional) are PNG/JPEG blobs the model should look at. */
function askJson_(prompt, schema, label, images) {
  const providers = configuredProviders_();
  if (!providers.length) throw new Error('No AI API key is set (MISTRAL_API_KEY, GROQ_API_KEY, or GEMINI_API_KEY).');
  const hasImages = Boolean(images && images.length);
  const errs = [];

  for (const provider of providers) {
    try {
      if (provider === 'gemini') {
        const parts = [{ text: prompt }];
        (images || []).forEach(b => parts.push({
          inline_data: { mime_type: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) },
        }));
        const r = callGemini_({
          contents: [{ role: 'user', parts: parts }],
          generationConfig: { temperature: 0.4, responseMimeType: 'application/json', responseSchema: schema },
        }, label, false);
        return parseJsonLoose_(r.text, label);
      }

      const content = hasImages
        ? [{ type: 'text', text: prompt + schemaSummary_(schema) }].concat(images.map(b => ({
          type: 'image_url',
          image_url: { url: `data:${b.getContentType()};base64,${Utilities.base64Encode(b.getBytes())}` },
        })))
        : prompt + schemaSummary_(schema);
      const messages = [
        { role: 'system', content: 'You are a precise assistant. Always respond with a single valid JSON object matching the requested schema.' },
        { role: 'user', content: content },
      ];
      const text = provider === 'mistral'
        ? callMistral_(messages, { json: true, vision: hasImages, label: label, temperature: 0.3 })
        : callGroq_(messages, { json: true, vision: hasImages, label: label, temperature: 0.3 });
      return parseJsonLoose_(text, label);
    } catch (e) {
      console.warn(`Provider ${provider} failed on ${label}: ${e.message}`);
      errs.push(e.message);
    }
  }
  throw new Error(`All AI providers failed (${label}): ${errs.join(' | ')}`);
}

function parseJsonLoose_(text, label) {
  const cleaned = String(text).replace(/<think>[\s\S]*?<\/think>/gi, '');
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1] : cleaned;
  const start = raw.search(/[\[{]/);
  const end = Math.max(raw.lastIndexOf('}'), raw.lastIndexOf(']'));
  if (start < 0 || end < start) throw new Error(`AI (${label}) gave no JSON: ${raw.slice(0, 200)}`);
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch (e) {
    throw new Error(`AI (${label}) gave broken JSON: ${raw.slice(0, 200)}`);
  }
}

/** Grounding links are Google redirect URLs; this returns the real article URL (or ''). */
function resolveUrl_(uri) {
  if (!/grounding-api-redirect/.test(uri)) return uri;
  try {
    const res = UrlFetchApp.fetch(uri, { followRedirects: false, muteHttpExceptions: true });
    return header_(res, 'Location');
  } catch (e) {
    return '';
  }
}
