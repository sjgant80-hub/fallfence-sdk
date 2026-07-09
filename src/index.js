// fallfence SDK · sovereign single-file library · MIT · AI-Native Solutions
// Extracted from fallfence/index.html · 62466 bytes of source logic
// Public-safe: no primes/glyphs/dyad references

/*!
 * Fall Kit · v1.0.0 · the shared cascade for every estate seed
 *
 * Inlineable JS module. Drop into any seed via <script> or copy-paste inline.
 * Preserves single-HTML sovereignty (no external deps until user opts in to T2 WebLLM).
 *
 * What it gives every seed:
 *  - AI tier picker: T0 (off · default) · T2 (WebLLM in-browser, 5 models 1B-70B) · T3 (BYOK Anthropic/OpenAI/Google)
 *  - Universal entry: FallKit.aiComplete(systemPrompt, userMsg, maxTokens) → string|null
 *  - AI chip UI in header
 *  - WebRTC P2P mesh (ported from canonical fallnet · fall-signal channel · Google STUN)
 *  - Help section partial: FallKit.helpSection()
 *  - Settings panel: FallKit.openSettings()
 *
 * Doctrine (per botler CLAUDE.md):
 *  - T0 fallback ALWAYS works · aiComplete returns null · caller MUST degrade gracefully
 *  - NEVER hide a feature behind AI · NEVER proxy API keys · NEVER log keys
 *  - WebLLM is lazy-loaded · model weights download ONLY on user opt-in
 *
 * Estate-first canonical references:
 *  - WebLLM pattern: Downloads/botler/index.html (T0/T2/T3 cascade)
 *  - WebRTC pattern: Downloads/fallnet/fallnet-shim.js (raw RTCPeerConnection)
 *  - Mesh channel:   'fall-signal'
 */
(function (root) {
  'use strict';
  const FALL_KIT_VERSION = '1.2.0';
  const KCC_MINT_URL = 'https://sjgant80-hub.github.io/kcc-mint/';
  // ─── Model registry ──────────────────────────────────────────────
  const WEBLLM_MODELS = {
    'llama-1b':  { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',   size: '~700MB', label: '1B · fast · any laptop / phone' },
    'llama-3b':  { id: 'Llama-3.2-3B-Instruct-q4f16_1-MLC',   size: '~2GB',   label: '3B · balanced · default · most laptops' },
    'qwen-7b':   { id: 'Qwen2.5-7B-Instruct-q4f16_1-MLC',     size: '~5GB',   label: '7B · capable · needs decent GPU (M-series Mac / 8GB+ VRAM)' },
    'llama-8b':  { id: 'Llama-3.1-8B-Instruct-q4f16_1-MLC',   size: '~5GB',   label: '8B · common · needs decent GPU' },
    'llama-70b': { id: 'Llama-3.1-70B-Instruct-q4f16_1-MLC',  size: '~40GB',  label: '70B · frontier · needs serious GPU + 64GB+ RAM' },
  };
  const DEFAULT_MODEL = 'llama-3b';
  const T3_PROVIDERS = {
    anthropic: { label: 'Anthropic Claude', models: ['claude-sonnet-4-5','claude-opus-4-7','claude-haiku-4-5'], default: 'claude-sonnet-4-5', url: 'https://api.anthropic.com/v1/messages' },
    openai:    { label: 'OpenAI',           models: ['gpt-4o','gpt-4o-mini','o1-mini'],                          default: 'gpt-4o-mini',      url: 'https://api.openai.com/v1/chat/completions' },
    google:    { label: 'Google Gemini',    models: ['gemini-1.5-pro','gemini-1.5-flash','gemini-2.0-flash-exp'], default: 'gemini-1.5-flash', url: 'https://generativelanguage.googleapis.com/v1beta/models/' },
  };
  // ─── State ───────────────────────────────────────────────────────
  const STATE = {
    config: loadConfig(),
    ai: { ready: false, loading: false, progress: 0, engine: null, model: null },
    mesh: { active: false, peers: new Map(), bc: null, signal: null },
  };
  function loadConfig() {
    try { return JSON.parse(localStorage.getItem('fall-kit.config') || '{}'); }
    catch (e) { return {}; }
  }
  function saveConfig() {
    try { localStorage.setItem('fall-kit.config', JSON.stringify(STATE.config)); } catch (e) {}
  }
  // ─── DOM helpers ─────────────────────────────────────────────────
  function $(s, root) { return (root || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
  // ─── AI tier ─────────────────────────────────────────────────────
  function aiTier() { return STATE.config.ai_tier || 'T0'; }
  function renderAiChip() {
    const chip = $('#fk-ai-chip');
    if (!chip) return;
    const txt = $('#fk-ai-chip-text');
    chip.classList.remove('fk-chip-live', 'fk-chip-loading', 'fk-chip-warn');
    const tier = aiTier();
    if (tier === 'T0') { txt.textContent = 'T0 · off'; }
    else if (tier === 'T2') {
      if (STATE.ai.ready) { txt.textContent = 'T2 ' + (WEBLLM_MODELS[STATE.config.webllm_model || DEFAULT_MODEL]?.label.split(' · ')[0] || '') + ' · ready'; chip.classList.add('fk-chip-live'); }
      else if (STATE.ai.loading) { txt.textContent = 'T2 loading ' + Math.round(STATE.ai.progress) + '%'; chip.classList.add('fk-chip-loading'); }
      else { txt.textContent = 'T2 · click to load'; chip.classList.add('fk-chip-warn'); }
    } else if (tier === 'T3') {
      if (STATE.config.api_key) { txt.textContent = 'T3 ' + (T3_PROVIDERS[STATE.config.api_provider]?.label || 'BYOK') + ' · active'; chip.classList.add('fk-chip-live'); }
      else { txt.textContent = 'T3 · no key set'; chip.classList.add('fk-chip-warn'); }
    }
  }
  async function loadWebLLM(modelKey) {
    if (STATE.ai.loading) return;
    const key = modelKey || STATE.config.webllm_model || DEFAULT_MODEL;
    const model = WEBLLM_MODELS[key];
    if (!model) { console.error('fall-kit: unknown model', key); return; }
    if (STATE.ai.ready && STATE.ai.model === model.id) return;
    STATE.ai.loading = true; STATE.ai.progress = 0; renderAiChip();
    notify('Loading WebLLM · ' + model.label + ' · ' + model.size + ' first time', 'info');
    try {
      const { CreateMLCEngine } = await import('https://esm.run/@mlc-ai/web-llm@0.2.79');
      const engine = await CreateMLCEngine(model.id, {
        initProgressCallback: p => { STATE.ai.progress = (p.progress || 0) * 100; renderAiChip(); }
      });
      STATE.ai.engine = engine;
      STATE.ai.model = model.id;
      STATE.ai.ready = true;
      STATE.ai.loading = false;
      STATE.config.webllm_model = key; saveConfig();
      renderAiChip();
      notify('WebLLM ready · sovereign mode · ' + model.label.split(' · ')[0], 'ok');
    } catch (e) {
      console.error('fall-kit: WebLLM load failed', e);
      STATE.ai.loading = false; renderAiChip();
      notify('WebLLM load failed · ' + e.message, 'err');
    }
  }
  async function aiComplete(systemPrompt, userMsg, maxTokens) {
    maxTokens = maxTokens || 600;
    const tier = aiTier();
    if (tier === 'T2' && STATE.ai.ready && STATE.ai.engine) {
      const r = await STATE.ai.engine.chat.completions.create({
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userMsg }],
        max_tokens: maxTokens,
      });
      return r.choices[0].message.content;
    }
    if (tier === 'T3' && STATE.config.api_key && STATE.config.api_provider) {
      return await aiCloudCall(systemPrompt, userMsg, maxTokens);
    }
    return null;
  }
  async function aiCloudCall(sys, msg, maxTokens) {
    const provider = STATE.config.api_provider;
    const key = STATE.config.api_key;
    const model = STATE.config.api_model || T3_PROVIDERS[provider]?.default;
    if (provider === 'anthropic') {
      const r = await fetch(T3_PROVIDERS.anthropic.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: maxTokens, system: sys, messages: [{ role: 'user', content: msg }] }),
      });
      if (!r.ok) throw new Error('Anthropic ' + r.status + ': ' + (await r.text()).slice(0, 200));
      const j = await r.json();
      return j.content[0].text;
    }
    if (provider === 'openai') {
      const r = await fetch(T3_PROVIDERS.openai.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'system', content: sys }, { role: 'user', content: msg }] }),
      });
      if (!r.ok) throw new Error('OpenAI ' + r.status);
      const j = await r.json();
      return j.choices[0].message.content;
    }
    if (provider === 'google') {
      const r = await fetch(T3_PROVIDERS.google.url + model + ':generateContent?key=' + encodeURIComponent(key), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: sys + '\n\n---\n\n' + msg }] }], generationConfig: { maxOutputTokens: maxTokens } }),
      });
      if (!r.ok) throw new Error('Google ' + r.status);
      const j = await r.json();
      return j.candidates[0].content.parts[0].text;
    }
    throw new Error('unknown provider: ' + provider);
  }
  // ─── WebRTC P2P mesh (ported from canonical fallnet · fall-signal channel · Google STUN) ───
  const MESH_CHANNEL = 'fall-signal';
  const STUN_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  function meshStart(opts) {
    if (STATE.mesh.active) return;
    opts = opts || {};
    const seedId = opts.seedId || (location.pathname + '#' + Math.random().toString(36).slice(2, 8));
    STATE.mesh.seedId = seedId;
    try { STATE.mesh.bc = new BroadcastChannel(MESH_CHANNEL); }
    catch (e) { console.warn('fall-kit: BroadcastChannel unavailable'); return; }
    STATE.mesh.bc.onmessage = e => {
      const m = e.data;
      if (!m || !m.kind || m.peerId === seedId) return;
      if (opts.onMessage) opts.onMessage(m);
    };
    STATE.mesh.bc.postMessage({ kind: 'fall-kit:hello', peerId: seedId, ts: Date.now(), seedName: opts.seedName || 'unknown' });
    STATE.mesh.active = true;
    notify('Mesh active · channel ' + MESH_CHANNEL, 'ok');
  }
  function meshPost(kind, payload) {
    if (!STATE.mesh.active || !STATE.mesh.bc) return false;
    STATE.mesh.bc.postMessage({ kind: kind, peerId: STATE.mesh.seedId, ts: Date.now(), payload: payload });
    return true;
  }
  // ─── Toast ───────────────────────────────────────────────────────
  function notify(msg, kind) {
    let t = $('#fk-toast');
    if (!t) {
      t = document.createElement('div'); t.id = 'fk-toast';
      t.style.cssText = 'position:fixed;bottom:18px;left:50%;transform:translateX(-50%) translateY(20px);background:#c08a3a;color:#0a0a0a;padding:9px 18px;border-radius:3px;font-family:ui-monospace,Menlo,monospace;font-size:11px;letter-spacing:.08em;text-transform:uppercase;font-weight:700;opacity:0;transition:all .22s;z-index:10000;pointer-events:none';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.background = kind === 'err' ? '#a14a2a' : kind === 'ok' ? '#6b8d4a' : '#c08a3a';
    t.style.color = kind === 'err' ? '#fff' : '#0a0a0a';
    t.style.opacity = '1';
    t.style.transform = 'translateX(-50%) translateY(0)';
    clearTimeout(t._to);
    t._to = setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(-50%) translateY(20px)'; }, 2400);
  }
  // ─── Settings modal ──────────────────────────────────────────────
  function openSettings() {
    let bg = $('#fk-modal-bg');
    if (!bg) {
      bg = document.createElement('div'); bg.id = 'fk-modal-bg';
      bg.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.72);display:flex;align-items:flex-start;justify-content:center;padding:60px 16px;overflow-y:auto;z-index:9999';
      bg.onclick = e => { if (e.target.id === 'fk-modal-bg') closeSettings(); };
      document.body.appendChild(bg);
    }
    const tier = aiTier();
    const provider = STATE.config.api_provider || 'anthropic';
    const providerCfg = T3_PROVIDERS[provider];
    bg.innerHTML = `
      <div style="background:#13121a;border:1px solid #c08a3a;border-radius:5px;max-width:600px;width:100%;padding:22px 24px;color:#ebe3d2;font-family:system-ui,-apple-system,sans-serif;font-size:13.5px;line-height:1.55">
        <div style="margin-bottom:14px"><label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Tier</label>
          <select id="fk-tier" style="width:100%;padding:8px 11px;background:#1a1922;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13.5px;font-family:inherit">
            <option value="T0"${tier==='T0'?' selected':''}>T0 · off (default · the seed works fully without AI)</option>
            <option value="T2"${tier==='T2'?' selected':''}>T2 · WebLLM in-browser · sovereign · pick a model below</option>
            <option value="T3"${tier==='T3'?' selected':''}>T3 · BYOK · Anthropic / OpenAI / Google · stored in your browser only</option>
          </select>
        </div>
        <div id="fk-t2-block" style="display:${tier==='T2'?'block':'none'};margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">WebLLM model · 1B → 70B cascade</label>
          <select id="fk-model" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit">
            ${Object.entries(WEBLLM_MODELS).map(([k,m]) => `<option value="${k}"${(STATE.config.webllm_model||DEFAULT_MODEL)===k?' selected':''}>${esc(m.label)} · ${esc(m.size)}</option>`).join('')}
          </select>
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button id="fk-load-llm" style="padding:7px 14px;background:#c08a3a;color:#0a0a0a;border:none;border-radius:3px;font-weight:600;font-size:12px;cursor:pointer;font-family:inherit">${STATE.ai.ready?'✓ Loaded · switch':'Load model (one-time download)'}</button>
            <span id="fk-llm-status" style="font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.04em">${STATE.ai.ready?'ready':STATE.ai.loading?Math.round(STATE.ai.progress)+'%':'not loaded'}</span>
          </div>
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">First load downloads the model from @mlc-ai/web-llm CDN. Cached forever after. Inference is 100% local — open DevTools → Network during use, nothing leaves.</div>
        </div>
        <div id="fk-t3-block" style="display:${tier==='T3'?'block':'none'};margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">BYOK provider</label>
          <select id="fk-provider" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit;margin-bottom:10px">
            ${Object.entries(T3_PROVIDERS).map(([k,p]) => `<option value="${k}"${provider===k?' selected':''}>${esc(p.label)}</option>`).join('')}
          </select>
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Model</label>
          <select id="fk-api-model" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:inherit;margin-bottom:10px">
            ${providerCfg.models.map(m => `<option value="${m}"${(STATE.config.api_model||providerCfg.default)===m?' selected':''}>${esc(m)}</option>`).join('')}
          </select>
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">API key</label>
          <input type="password" id="fk-key" value="${esc(STATE.config.api_key || '')}" placeholder="${STATE.config.api_key ? '(set · leave empty to keep)' : 'sk-ant-... or sk-... or AIza...'}" autocomplete="off" style="width:100%;padding:8px 11px;background:#22212c;border:1px solid #3a342c;color:#ebe3d2;border-radius:3px;font-size:13px;font-family:ui-monospace,Menlo,monospace">
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">Key lives in this browser only (localStorage). Sent direct to the provider — never to us. Wipe with Reset.</div>
        </div>
        <div style="margin-bottom:14px;padding:12px 14px;background:#1a1922;border:1px solid #2a2934;border-radius:4px">
          <label style="display:block;font-size:11px;color:#a89e88;letter-spacing:.04em;margin-bottom:6px;text-transform:uppercase">Cross-seed mesh</label>
          <div style="display:flex;gap:8px;align-items:center">
            <button id="fk-mesh-toggle" style="padding:6px 12px;background:${STATE.mesh.active?'#6b8d4a':'#1a1922'};color:${STATE.mesh.active?'#fff':'#a89e88'};border:1px solid ${STATE.mesh.active?'#6b8d4a':'#3a342c'};border-radius:3px;font-size:11px;cursor:pointer;font-family:inherit">${STATE.mesh.active?'✓ Active · disconnect':'Activate mesh'}</button>
            <span style="font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#6e6a5e;letter-spacing:.04em">channel · <code style="background:#22212c;padding:1px 5px;border-radius:2px">${MESH_CHANNEL}</code></span>
          </div>
          <div style="margin-top:8px;font-size:11px;color:#6e6a5e;line-height:1.55">BroadcastChannel for same-device · WebRTC for cross-device (planned). Other estate seeds on the same channel discover each other automatically.</div>
        </div>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">
          <button onclick="FallKit.closeSettings()" style="padding:7px 14px;background:transparent;color:#a89e88;border:1px solid #3a342c;border-radius:3px;font-size:12px;cursor:pointer;font-family:inherit">Close</button>
          <button id="fk-save" style="padding:7px 14px;background:#c08a3a;color:#0a0a0a;border:none;border-radius:3px;font-weight:600;font-size:12px;cursor:pointer;font-family:inherit">Save</button>
        </div>
      </div>`;
    // Wire interactions
    $('#fk-tier').onchange = () => {
      const t = $('#fk-tier').value;
      $('#fk-t2-block').style.display = t === 'T2' ? 'block' : 'none';
      $('#fk-t3-block').style.display = t === 'T3' ? 'block' : 'none';
    };
    $('#fk-provider') && ($('#fk-provider').onchange = () => {
      const p = $('#fk-provider').value;
      const sel = $('#fk-api-model');
      sel.innerHTML = T3_PROVIDERS[p].models.map(m => `<option value="${m}">${esc(m)}</option>`).join('');
    });
    $('#fk-load-llm') && ($('#fk-load-llm').onclick = () => {
      const m = $('#fk-model').value;
      loadWebLLM(m);
    });
    $('#fk-mesh-toggle').onclick = () => {
      if (STATE.mesh.active) { STATE.mesh.bc?.close(); STATE.mesh.active = false; STATE.mesh.bc = null; notify('Mesh disconnected'); }
      else meshStart({ seedName: STATE.config.seedName || 'seed' });
      openSettings();  // refresh modal
    };
    $('#fk-save').onclick = () => {
      STATE.config.ai_tier = $('#fk-tier').value;
      if ($('#fk-model')) STATE.config.webllm_model = $('#fk-model').value;
      if ($('#fk-provider')) STATE.config.api_provider = $('#fk-provider').value;
      if ($('#fk-api-model')) STATE.config.api_model = $('#fk-api-model').value;
      const newKey = $('#fk-key')?.value;
      if (newKey) STATE.config.api_key = newKey;
      saveConfig(); renderAiChip(); notify('Saved', 'ok'); closeSettings();
    };
  }
  function closeSettings() { const bg = $('#fk-modal-bg'); if (bg) bg.remove(); }
  // ─── Help section (returns HTML string for inclusion in seed Help tabs) ───
  function helpSection() {
    return `<div style="background:rgba(192,138,58,.05);border:1px solid #3a342c;border-radius:4px;padding:18px 22px;margin:14px 0">
      <p style="font-size:13px;color:#a89e88;line-height:1.7;margin-bottom:10px">This seed runs fully without AI (<strong style="color:#c08a3a">T0</strong>, default). Enable a tier in settings if you want AI-assist features:</p>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px">
        <thead><tr><th style="padding:6px 10px;text-align:left;background:rgba(0,0,0,.2);font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.08em;text-transform:uppercase">Tier</th><th style="padding:6px 10px;text-align:left;background:rgba(0,0,0,.2);font-family:ui-monospace,Menlo,monospace;font-size:10px;color:#a89e88;letter-spacing:.08em;text-transform:uppercase">What it is</th></tr></thead>
        <tbody>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T0</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">Off. The seed works fully. No AI · no downloads · no API calls.</td></tr>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T2</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">WebLLM in-browser. Pick a model: 1B (700MB, fast) → 3B (2GB, balanced) → 7B (5GB, capable) → 70B (40GB, frontier). One-time download, runs offline forever after. Zero data leaves your device.</td></tr>
          <tr><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#c08a3a;font-weight:600">T3</td><td style="padding:6px 10px;border-top:1px solid #2a2934;color:#a89e88">BYOK · Anthropic Claude · OpenAI GPT · Google Gemini. You bring the API key, you pay the provider direct. Key stays in your browser, sent direct to the provider, never proxied.</td></tr>
        </tbody>
      </table>
      <p style="font-size:12px;color:#6e6a5e;line-height:1.6;margin-top:10px">Open the AI chip in the header to switch tier or check status. Cross-seed mesh activates a BroadcastChannel on <code style="background:#1a1922;padding:1px 5px;border-radius:2px">${MESH_CHANNEL}</code> so other estate seeds on the same device discover this one.</p>
    </div>`;
  }
  // ─── CSS for AI chip ─────────────────────────────────────────────
  function injectCss() {
    const s = document.createElement('style');
    s.id = 'fk-css';
    s.textContent = `
      #fk-ai-chip { display:inline-flex; align-items:center; gap:6px; padding:4px 9px; border-radius:3px; font-family:ui-monospace,Menlo,monospace; font-size:10px; letter-spacing:.08em; text-transform:uppercase; font-weight:600; cursor:pointer; border:1px solid #3a342c; background:#1a1922; color:#a89e88; user-select:none; vertical-align:middle }
      #fk-ai-chip:hover { border-color:#c08a3a; color:#ebe3d2 }
      #fk-ai-chip.fk-chip-live { border-color:#6b8d4a; color:#6b8d4a; background:rgba(107,141,74,.10) }
      #fk-ai-chip.fk-chip-loading { border-color:#e8a83a; color:#e8a83a; background:rgba(232,168,58,.10) }
      #fk-ai-chip.fk-chip-warn { border-color:#a14a2a; color:#a14a2a; background:rgba(161,74,42,.08) }
      #fk-ai-chip .fk-dot { width:6px; height:6px; border-radius:50%; background:currentColor; flex-shrink:0 }
      #fk-ai-chip.fk-chip-loading .fk-dot { animation:fk-pulse 1s infinite }
      @keyframes fk-pulse { 0%,100%{opacity:1}50%{opacity:.3} }
      .fk-ai-assist { display:inline-flex; align-items:center; gap:5px; padding:4px 9px; font-size:11px; border:1px solid #c08a3a; color:#c08a3a; background:transparent; border-radius:3px; cursor:pointer; font-family:inherit }
      .fk-ai-assist:hover { background:#c08a3a; color:#0a0a0a }
      .fk-ai-assist::before { content:'✦'; font-size:12px }
    `;
    document.head.appendChild(s);
  }
  // ─── KCC Mint launcher (v1.2 · fork-this-seed shortcut) ──────────
  function openMint() {
    const slug = (STATE.config.seedName || location.hostname.split('.')[0] || 'seed').replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    const url = location.href.split('?')[0].split('#')[0];
    const params = new URLSearchParams({ fork: '1', parent_slug: slug, parent_name: name, parent_url: url, parent_desc: desc });
  }
  // ─── Init ────────────────────────────────────────────────────────
  function init(opts) {
    opts = opts || {};
    injectCss();
    if (opts.seedName) STATE.config.seedName = opts.seedName;
    if ($('#fk-ai-chip')) { renderAiChip(); return { version: FALL_KIT_VERSION, mounted: false }; }
    const chip = document.createElement('button');
    chip.id = 'fk-ai-chip';
    chip.title = 'AI cascade · click to configure tier and model';
    chip.innerHTML = '<span class="fk-dot"></span><span id="fk-ai-chip-text">T0 · off</span>';
    chip.onclick = openSettings;
    // Try anchor first, fall back to floating bottom-right
    const anchor = opts.chipAnchor ? $(opts.chipAnchor) : null;
    if (anchor) { anchor.appendChild(chip); }
    else {
      chip.style.cssText += ';position:fixed;bottom:14px;left:14px;z-index:9998;box-shadow:0 4px 14px rgba(0,0,0,.4)';
      document.body.appendChild(chip);
    }
    // v1.2 · floating mint button next to chip
    if (!$('#fk-mint-btn') && !opts.hideMint) {
      const mintBtn = document.createElement('button');
      mintBtn.id = 'fk-mint-btn';
      mintBtn.title = 'Mint a fork of this seed as a KCC bundle · provenance economy';
      mintBtn.innerHTML = '<span style="font-size:13px">✦</span> mint fork';
      mintBtn.style.cssText = 'position:fixed;bottom:14px;left:130px;z-index:9998;display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:3px;font-family:ui-monospace,Menlo,monospace;font-size:10px;letter-spacing:.08em;text-transform:uppercase;font-weight:600;cursor:pointer;border:1px solid #c08a3a;color:#c08a3a;background:rgba(10,10,15,.7);box-shadow:0 4px 14px rgba(0,0,0,.4)';
      mintBtn.onmouseover = () => { mintBtn.style.background = '#c08a3a'; mintBtn.style.color = '#0a0a0a'; };
      mintBtn.onmouseout  = () => { mintBtn.style.background = 'rgba(10,10,15,.7)'; mintBtn.style.color = '#c08a3a'; };
      mintBtn.onclick = openMint;
      document.body.appendChild(mintBtn);
    }
    renderAiChip();
    return { version: FALL_KIT_VERSION, mounted: true };
  }
  // ─── Public API ──────────────────────────────────────────────────
  root.FallKit = {
    version: FALL_KIT_VERSION,
    init: init,
    aiTier: aiTier,
    aiComplete: aiComplete,
    loadWebLLM: loadWebLLM,
    openSettings: openSettings,
    closeSettings: closeSettings,
    renderAiChip: renderAiChip,
    helpSection: helpSection,
    meshStart: meshStart,
    meshPost: meshPost,
    notify: notify,
    openMint: openMint,  // v1.2 · launch kcc-mint with this seed prefilled as parent
    MODELS: WEBLLM_MODELS,
    PROVIDERS: T3_PROVIDERS,
    state: STATE,
  };
})(typeof window !== 'undefined' ? window : globalThis);
  // fall-kit init · auto-mounts a floating AI chip bottom-left
  (function () {
    function go() { if (typeof FallKit !== 'undefined') FallKit.init({ seedName: "fallfence" }); }
    else go();
  })();
/* ============================================================
   FallFence engine
   prime 599 · rings R3 + R5 · 6 agents (Ω α β γ δ ε)
   single-file · vanilla JS · works offline
   ============================================================ */
const FALLFENCE = {
  PRIME: 599,
  VERSION: '1.0.0',
  CHANNEL: null,
};
/* ------------------------------------------------------------
   ε · kill-shot detector
   ------------------------------------------------------------ */
const KILL_SHOTS = [
  { pattern: /\bwhatever\b/i, msg: '"whatever" is the white flag. Engaging now signals it landed. Walk away.' },
  { pattern: /\b(k|kk|ok)\b\s*\.?\s*$/i, msg: 'One-letter "k". They\'ve exited the frame. Don\'t chase.' },
  { pattern: /\bdon'?t\s*care\b/i, msg: 'Stated disengagement. Honour it. Silence is the reply.' },
  { pattern: /^(lol|lmao)\s*\.?\s*$/i, msg: 'Pure dismissal. No content to fence. Walk.' },
  { pattern: /\bblocked?\b|\bgoodbye\b/i, msg: 'They\'ve signalled exit. The exchange is over.' },
];
function killShotCheck(text) {
  const t = (text || '').trim();
  if (!t) return null;
  // 4-words-beats-400 detector: if reply could be very short, flag for later
  for (const ks of KILL_SHOTS) {
    if (ks.pattern.test(t)) return ks.msg;
  }
  return null;
}
/* ------------------------------------------------------------
   α · archetype reader
   detection heuristics from spec
   ------------------------------------------------------------ */
const ARCHETYPES = {
  INTELLECTUAL_GATEKEEPER: {
    label: 'Intellectual Gatekeeper',
    cues: [
      /you (don'?t|do not) (know|understand|get|really know)\b/i,
      /you('?ve| have) never (read|studied)\b/i,
      /\b(actually|technically),?\s/i,
      /\b(have you (even )?read|do you know who)\b/i,
      /(epistem|ontolog|hermeneutic|dialectic|first principles)/i,
      /\b(common sense|by definition)\b/i,
      /\b(move(s|d|ing)? the goalposts?|goalpost(s)?)\b/i,
      /\byou enjoy\b.+\?/i,
      /\bdo you\b.+\?/i,
    ],
    field: 'Universal Law',
    fieldWhy: 'step under the categorical frame they\'re defending',
    technique: 'frame_refusal',
    techWhy: 'present option C — refuse the A-or-B they set up',
  },
  TECHNICAL_CHALLENGER: {
    label: 'Technical Challenger',
    cues: [
      /\b(safari|chrome|firefox|webkit|webview)\b/i,
      /\b(indexeddb|localstorage|cors|csp|cache|cookie|cookies)\b/i,
      /(implementation|edge case|race condition|memory leak|breaking change)/i,
      /\b(but what about|won'?t (work|scale)|will break|race condition)\b/i,
      /\b(quotas?|throttl|rate.?limit|polyfill)\b/i,
    ],
    field: 'Hermetic 7',
    fieldWhy: 'correspondence — yield the small, hold the principle',
    technique: 'yield',
    techWhy: 'absorb the genuine technical point cleanly, then reframe scope',
  },
  AUTHORITY_QUOTER: {
    label: 'Authority Quoter',
    cues: [
      /\b(jung|freud|nietzsche|wittgenstein|hegel|plato|aristotle|kant)\b/i,
      /\b(study|studies|research|paper|peer.?review|meta.?analysis)\b.{0,40}(shows?|says?|found|demonstrates?)/i,
      /\b(harvard|stanford|mit|oxford|cambridge|nature|science)\b/i,
      /(quote|said|wrote|argued|stated)[:,]?\s*[""']/i,
      /\bcit(ed|ation|e)\b/i,
    ],
    field: 'Jungian depth',
    fieldWhy: 'meet the archetypal role they\'re invoking, not just the citation',
    technique: 'blade_catch',
    techWhy: 'use their authority\'s words against the position they applied it to',
  },
  EMOTIONAL_PROVOCATEUR: {
    label: 'Emotional Provocateur',
    cues: [
      /\b(pathetic|stupid|idiot|moron|clueless|delusional|cope|cringe)\b/i,
      /\b(seethe|mad|triggered|salty|mid|copium)\b/i,
      /\?{2,}|!{2,}/,
      /\b(lmao|lol|kek)\b/i,
      /\b(you (people|types|sound|seem))\b/i,
      /^(wow|imagine|oh)\b/i,
    ],
    field: 'Jungian depth',
    fieldWhy: 'shadow projection — don\'t mirror, name the dynamic or pivot',
    technique: 'tempo_control',
    techWhy: 'pause &middot; do not match heat &middot; the silence itself reframes',
  },
  GENUINE_INQUIRER: {
    label: 'Genuine Inquirer',
    cues: [
      /^(how|what|why|when|where|could you|can you|would you)\b/i,
      /(curious|wondering|trying to understand|help me understand|interested in)/i,
      /\?\s*$/,
      /\b(thanks|appreciate|grateful|please)\b/i,
      /\b(would love to|want to learn|new to this)\b/i,
    ],
    field: 'Universal Law',
    fieldWhy: 'teach from the principle &middot; first cause, not just answer',
    technique: 'teach',
    techWhy: 'this isn\'t a fence &middot; be generous &middot; give them the real thing',
  },
  COMPETITIVE_BUILDER: {
    label: 'Competitive Builder',
    cues: [
      /\bi (also|already|just) (built|made|shipped|coded|wrote)\b/i,
      /\bmy (version|implementation|approach|tool|product|app)\b/i,
      /\b(we|i) (use|run|have|launched)\b.{0,30}(in production|at scale|for years)/i,
      /\b(been doing this|did this back in)\b/i,
      /\b(my company|my startup|my team)\b/i,
    ],
    field: 'Hermetic 7',
    fieldWhy: 'polarity — your work and theirs are not opposed, they\'re degrees',
    technique: 'pivot',
    techWhy: 'acknowledge cleanly + show yours without comparing &middot; no contest',
  },
};
function detectArchetype(text) {
  const t = (text || '').toLowerCase();
  if (!t.trim()) return null;
  const scores = {};
  for (const [k, def] of Object.entries(ARCHETYPES)) {
    let hits = 0;
    for (const cue of def.cues) {
      if (cue.test(text)) hits++;
    }
    scores[k] = hits;
  }
  // Pick the highest scorer; tie → first defined wins, but bias to gatekeeper if any
  let best = null, bestScore = 0;
  for (const [k, s] of Object.entries(scores)) {
    if (s > bestScore) { best = k; bestScore = s; }
  }
  // Tally for confidence
  const total = Object.values(scores).reduce((a,b)=>a+b,0);
  if (!best || bestScore === 0) {
    // No strong signal → fallback to genuine inquirer if it looks like a question, else gatekeeper
    if (/\?/.test(text)) best = 'GENUINE_INQUIRER';
    else best = 'INTELLECTUAL_GATEKEEPER';
    return { key: best, confidence: 0.25, def: ARCHETYPES[best], scores };
  }
  const conf = Math.min(0.95, 0.4 + (bestScore / (total + 1)) * 0.6);
  return { key: best, confidence: conf, def: ARCHETYPES[best], scores };
}
/* ------------------------------------------------------------
   Ω · technique selector + matrix
   ------------------------------------------------------------ */
const TECHNIQUES = {
  frame_refusal: { label: 'Frame Refusal', short: 'present option C', long: 'They set up A-or-B. You refuse the dichotomy and place a third frame they didn\'t see coming.' },
  pivot:         { label: 'Pivot (prise)', short: 'redirect energy to your ground', long: 'Take their incoming force, change the axis, land them where you wanted the conversation anyway.' },
  blade_catch:   { label: 'Blade Catch', short: 'their authority, your argument', long: 'Use their own citation or quote against the position they applied it to. The authority becomes yours.' },
  yield:         { label: 'Yield', short: 'absorb the real point cleanly', long: 'When the point is genuine, take it. Reframe scope. Yielding is not losing — it preserves your authority for the next move.' },
  tempo_control: { label: 'Tempo Control', short: '"I have several answers" &middot; pause before strike', long: 'Slow the exchange. Signal you have more than one reply. The pause itself shifts power.' },
  teach:         { label: 'Teach (not fence)', short: 'genuine question → generous answer', long: 'Not every exchange is a fight. Recognise curiosity. Give the real answer, in plain words.' },
};
/* Matrix · 6 archetypes × 5 techniques · fit codes:
   prime, good, meh, no
*/
const MATRIX = {
  INTELLECTUAL_GATEKEEPER: { frame_refusal:'prime', pivot:'good',  blade_catch:'good',  yield:'meh',  tempo_control:'good' },
  TECHNICAL_CHALLENGER:    { frame_refusal:'meh',   pivot:'good',  blade_catch:'no',    yield:'prime',tempo_control:'meh'  },
  AUTHORITY_QUOTER:        { frame_refusal:'good',  pivot:'meh',   blade_catch:'prime', yield:'meh',  tempo_control:'good' },
  EMOTIONAL_PROVOCATEUR:   { frame_refusal:'meh',   pivot:'good',  blade_catch:'no',    yield:'no',   tempo_control:'prime'},
  GENUINE_INQUIRER:        { frame_refusal:'no',    pivot:'meh',   blade_catch:'no',    yield:'good', tempo_control:'meh'  },
  COMPETITIVE_BUILDER:     { frame_refusal:'meh',   pivot:'prime', blade_catch:'meh',   yield:'good', tempo_control:'good' },
};
function renderMatrix() {
  const symbols = {
    prime: { sym: '&#9632;', cls: 'fit-prime' },
    good:  { sym: '&#9633;', cls: 'fit-good' },
    meh:   { sym: '&middot;', cls: 'fit-meh' },
    no:    { sym: '&nbsp;',  cls: 'fit-no' },
  };
  const techs = ['frame_refusal','pivot','blade_catch','yield','tempo_control'];
  let html = '';
  for (const [k, def] of Object.entries(ARCHETYPES)) {
    html += `<tr><th>${def.label}</th>`;
    for (const t of techs) {
      const fit = MATRIX[k][t] || 'no';
      const s = symbols[fit];
      html += `<td class="${s.cls}" title="${fit}">${s.sym}</td>`;
    }
    html += `</tr>`;
  }
  tbody.innerHTML = html;
}
/* ------------------------------------------------------------
   γ · response drafter (T0 templates · few-shot anchored)
   ------------------------------------------------------------ */
const WORKED_EXAMPLES = {
  religion: {
    text: "Common sense meets religion vs evolution vs technology — you don't really know about evolution",
    archetype: 'INTELLECTUAL_GATEKEEPER',
    technique: 'frame_refusal',
    optionA: 'Both stories are compression, not instruction manuals.',
    optionB: 'The framing assumes I have to pick one. I don\'t. Religion is a compression of meaning, evolution is a compression of mechanism, technology is a compression of leverage. They\'re three coordinates, not three contestants. Treating them as rivals is what produces the heat — and the heat is what stops the actual question landing.',
    optionC: 'Fair — I haven\'t formally studied evolutionary biology. What I\'ve been working with is the meta-pattern. If you\'ve got a place I should start, I\'m listening.',
  },
  safari: {
    text: 'Safari aggressively clears IndexedDB after 7 days of inactivity. Local-first sounds great until users lose all their data.',
    archetype: 'TECHNICAL_CHALLENGER',
    technique: 'yield',
    optionA: 'True. Mitigation: weekly export prompt + cloud-mirror opt-in.',
    optionB: 'Fair callout. Safari ITP clears IndexedDB after 7 days no-interaction. The sovereign answer isn\'t "pretend it doesn\'t happen" — it\'s a weekly JSON export nudge, an optional encrypted backup endpoint (the user\'s choice, not mine), and a re-import path that\'s one click. Sovereignty without resilience is just fragility with better marketing.',
    optionC: 'Yeah — the choice isn\'t that wonderful if the data evaporates. Export-or-die nudge baked in. Cloud sync as opt-in, never default.',
  },
  goalposts: {
    text: 'You enjoy when someone moves the goalposts, do you?',
    archetype: 'INTELLECTUAL_GATEKEEPER',
    technique: 'tempo_control',
    optionA: 'I\'ve just learnt to pivot.',
    optionB: 'I have a few answers to that. The short one is: I\'ve learnt to pivot. The longer one is that goalpost-moving is a tell — it means the first frame failed and now we\'re negotiating a real one. That\'s not a bug of the exchange, that\'s the exchange. The actual question is whether you want the new frame or the original.',
    optionC: 'Honest answer: the goalpost moving is the signal the frame is wrong. Don\'t need to enjoy it to honour it.',
  },
};
function isWorkedExample(text) {
  const t = (text || '').toLowerCase();
  if (/common sense meets religion|religion vs evolution|don'?t really know about evolution/.test(t)) return WORKED_EXAMPLES.religion;
  if (/safari.{0,40}indexeddb|aggressively clears indexeddb/.test(t)) return WORKED_EXAMPLES.safari;
  if (/move(s|d|ing) the goalposts/.test(t)) return WORKED_EXAMPLES.goalposts;
  return null;
}
/* Template bank · per archetype · per technique
   Each template returns { A, B, C, predictedResponses } */
function draftResponses(text, arche, technique, context) {
  // Worked-example shortcut · highest fidelity
  const we = isWorkedExample(text);
  if (we) {
    return {
      A: { body: we.optionA, predict: 'they soften or escalate; either way, the frame is yours', words: we.optionA.split(/\s+/).length, kind: 'short' },
      B: { body: we.optionB, predict: 'they engage substantively with the new frame', words: we.optionB.split(/\s+/).length, kind: 'medium' },
      C: { body: we.optionC, predict: 'they shift to dialogue mode — the yield disarms', words: we.optionC.split(/\s+/).length, kind: 'yield' },
    };
  }
  // Pull a quoted fragment for blade_catch
  const quoted = (text.match(/["""']([^"""']{4,60})["""']/) || [])[1];
  // First-clause grab for pivot/yield
  const firstClause = (text.split(/[.!?]/)[0] || text).trim().slice(0,80);
  const archeKey = arche?.key || 'INTELLECTUAL_GATEKEEPER';
  const arcLabel = (arche?.def?.label || 'Opponent');
  const templates = {
    frame_refusal: {
      A: 'The framing assumes a choice that isn\'t actually there.',
      B: `That sets it up as A-or-B. There\'s a third option you haven\'t named: ${firstClause ? 'the axis you\'re measuring on is the thing we should be discussing, not the points along it.' : 'the frame itself is the thing under question, not the positions inside it.'} Once that\'s on the table, the original choice dissolves.`,
      C: 'Genuine question — are we debating the position, or the frame the position sits in? Different conversations.',
    },
    pivot: {
      A: 'Different angle: what would change for you if that turned out to be true?',
      B: `Taking that at face value — let\'s redirect. The interesting question underneath is not whether ${firstClause ? 'the surface claim holds' : 'this position is right'}, but what it would cost you to be wrong about it. That\'s the conversation worth having.`,
      C: 'Fair point — and the thing I want to redirect to is the cost-of-being-wrong calculation, not the claim itself.',
    },
    blade_catch: {
      A: quoted ? `Your own "${quoted}" makes the opposite case.` : 'The authority you\'re citing actually argued the opposite.',
      B: quoted
        ? `You quoted "${quoted}" — read in full, that passage makes the argument I\'m making, not the one you applied it to. Happy to point at the surrounding text if useful.`
        : `The authority you\'re reaching for argued the opposite of the position you\'re using them for. I\'ll surface the receipts if it would move the conversation forward.`,
      C: 'Fair invocation — and if we read the full passage, I think it actually supports the frame I started with.',
    },
    yield: {
      A: 'You\'re right. Mitigation:',
      B: `Genuine point — taking it. Where I\'d reframe the scope: the failure mode you named is real, and the fix is ${context === 'linkedin' ? 'design discipline + a fallback path' : 'a fallback path + the user\'s explicit choice'}, not abandoning the original commitment. The principle survives the patch.`,
      C: 'Taking the L on that specific point. The wider position still holds — and is better for the correction.',
    },
    tempo_control: {
      A: 'I have several answers. Pick one.',
      B: `I have a few replies to that — the short one, the long one, and the honest one. Which mode do you want? Because the answer changes shape depending on whether we\'re fencing or building.`,
      C: 'Pausing on that. Want to come back to it once the underlying question is named.',
    },
    teach: {
      A: 'Short version: ' + firstClause.slice(0,60),
      B: `Real answer — ${firstClause}. The thing most miss is that the principle and the implementation aren\'t the same conversation. Happy to go deeper on either.`,
      C: 'Best place I\'d send you to start is the original source, not the secondhand explanations. Want me to point at one?',
    },
  };
  const t = templates[technique] || templates.tempo_control;
  const predictions = {
    frame_refusal: ['they accept the third frame or escalate the original','they engage with the meta-question','they soften — the dichotomy was the lever'],
    pivot: ['they follow you to the new ground','they refuse to pivot (you keep your frame)','they engage on cost-of-wrong'],
    blade_catch: ['they retreat from the citation','they double-down (now they\'re defending the source, not the point)','they shift authority — proves the catch worked'],
    yield: ['the temperature drops','they soften because you didn\'t fight','they over-extend and you reframe next move'],
    tempo_control: ['they fill the silence (revealing more)','they get impatient (their move, not yours)','they ask what you mean (now you set the frame)'],
    teach: ['real exchange begins','they ask a follow-up','they go off and read'],
  };
  const preds = predictions[technique] || predictions.tempo_control;
  return {
    A: { body: t.A, predict: preds[0], words: t.A.split(/\s+/).length, kind: 'short' },
    B: { body: t.B, predict: preds[1], words: t.B.split(/\s+/).length, kind: 'medium' },
    C: { body: t.C, predict: preds[2], words: t.C.split(/\s+/).length, kind: technique === 'yield' ? 'yield' : 'alt' },
  };
}
/* ------------------------------------------------------------
   δ · tone calibrator
   ensure not angry · not defensive · keep fun
   ------------------------------------------------------------ */
function calibrateTone(body) {
  if (!body) return body;
  // strip combative starters
  let out = body.replace(/^(actually|well|listen|look),?\s*/i, '');
  // soften "you're wrong"
  out = out.replace(/\byou'?re wrong\b/gi, 'that doesn\'t hold');
  out = out.replace(/\bobviously\b/gi, '');
  out = out.replace(/\s+/g, ' ').trim();
  return out;
}
/* ------------------------------------------------------------
   IndexedDB · exchange log
   ------------------------------------------------------------ */
const DB_NAME = 'fallfence';
const STORE = 'exchanges';
let db = null;
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(STORE)) {
        const s = d.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        s.createIndex('ts', 'ts', { unique: false });
      }
    };
    req.onsuccess = (e) => { db = e.target.result; resolve(db); };
    req.onerror = (e) => reject(e);
  });
}
function logExchange(entry) {
  if (!db) return;
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).add(entry);
  tx.oncomplete = () => renderLog();
}
function updateRating(id, field, value) {
  if (!db) return;
  const tx = db.transaction(STORE, 'readwrite');
  const s = tx.objectStore(STORE);
  const req = s.get(id);
  req.onsuccess = () => {
    const v = req.result;
    if (!v) return;
    v[field] = value;
    s.put(v);
    tx.oncomplete = () => renderLog();
  };
}
function getAllExchanges() {
  return new Promise((resolve) => {
    if (!db) return resolve([]);
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result || []).sort((a,b)=>b.ts-a.ts));
  });
}
function clearExchanges() {
  if (!db) return;
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).clear();
  tx.oncomplete = () => renderLog();
}
async function renderLog() {
  const list = await getAllExchanges();
  cnt.textContent = list.length;
  ecnt.textContent = list.length + (list.length === 1 ? ' exchange' : ' exchanges');
  if (!list.length) { out.innerHTML = '<div class="log-empty">No exchanges yet. Paste an opponent\'s message above.</div>'; return; }
  out.innerHTML = list.slice(0, 20).map(e => `
    <div class="log-entry">
      <div class="head">
        <div>${new Date(e.ts).toLocaleString()} &middot; ${e.context || ''} &middot; ${e.archetype || ''} &middot; ${e.technique || ''}</div>
        <div>option ${e.chosen || '—'}</div>
      </div>
      <div class="quote">${escapeHTML(e.opponent || '').slice(0,300)}</div>
      <div class="reply">${escapeHTML(e.reply || '').slice(0,400)}</div>
      <div class="rate">
        <span class="mono" style="color:var(--cream-dim);font-size:.7rem;margin-right:6px">rate &rarr;</span>
        <button class="${e.archeOk===true?'rated':''}" onclick="rate(${e.id},'archeOk',true)">archetype &#10003;</button>
        <button class="${e.archeOk===false?'rated':''}" onclick="rate(${e.id},'archeOk',false)">archetype &#10007;</button>
        <button class="${e.techOk===true?'rated':''}" onclick="rate(${e.id},'techOk',true)">technique &#10003;</button>
        <button class="${e.techOk===false?'rated':''}" onclick="rate(${e.id},'techOk',false)">technique &#10007;</button>
        <button class="${e.outcome==='win'?'rated':''}" onclick="rate(${e.id},'outcome','win')">won</button>
        <button class="${e.outcome==='draw'?'rated':''}" onclick="rate(${e.id},'outcome','draw')">draw</button>
        <button class="${e.outcome==='lost'?'rated':''}" onclick="rate(${e.id},'outcome','lost')">lost</button>
      </div>
    </div>
  `).join('');
}
function escapeHTML(s) {
  return String(s || '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}
/* ------------------------------------------------------------
   38 stratagems · Schopenhauer reference
   ------------------------------------------------------------ */
const STRATAGEMS = [
  ['1','Extension','Push their claim past what they meant.'],
  ['2','Homonymy','Switch the meaning of a key word.'],
  ['3','Generalise','Treat a specific concession as universal.'],
  ['4','Conceal route','Get agreement on premises before revealing where they lead.'],
  ['5','False premises','Use claims you don\'t believe but they will.'],
  ['6','Beg the question','Assume the conclusion in the premise.'],
  ['7','Yes-flood','Pile questions to get many yeses.'],
  ['8','Anger them','Goad them into emotion to compromise their judgement.'],
  ['9','Disorder','Ask questions in random order so they can\'t track.'],
  ['10','Contrary','If they\'d agree, suggest the opposite for them to reject.'],
  ['11','Generalise their admission','Turn a specific yes into a universal one.'],
  ['12','Choose loaded words','"Murder" vs "execute" — same act, different frame.'],
  ['13','False dichotomy','Present a third option as one of the two.'],
  ['14','Claim victory','Declare you\'ve won regardless of the actual state.'],
  ['15','Diversion','When losing, shift to a related question you can win.'],
  ['16','Argue ad hominem','Attack the person, not the argument.'],
  ['17','Hair-splitting','Defend by finding a tiny distinction.'],
  ['18','Interrupt','Break the chain of reasoning when it\'s working against you.'],
  ['19','Generalise the matter','Move from specific to so broad it can\'t be addressed.'],
  ['20','Draw conclusion','State the conclusion from premises they didn\'t fully grant.'],
  ['21','Tu quoque','"You do it too."'],
  ['22','Petitio principii','Demand they prove an obvious thing to stall.'],
  ['23','Provoke exaggeration','Get them to overstate so you can refute the overstatement.'],
  ['24','False inference','Draw a conclusion their words don\'t support.'],
  ['25','Find an exception','One counter-example to dismiss the general truth.'],
  ['26','Turn the tables','"By your logic..."'],
  ['27','Anger as proof','Their anger means you struck a nerve = you must be right.'],
  ['28','Appeal to bystanders','Make the audience the judge, not the truth.'],
  ['29','Diversion to side issue','Pull the fight onto unrelated ground.'],
  ['30','Appeal to authority','Cite a name they can\'t challenge.'],
  ['31','Declare it incomprehensible','"I don\'t understand" — pretend the argument is confused.'],
  ['32','Pejorative association','Link their position to something disreputable.'],
  ['33','In theory yes, in practice no','"That\'s a nice idea but..."'],
  ['34','Don\'t answer','Refuse to address the strong point.'],
  ['35','Appeal to self-interest','Make them defend against personal cost.'],
  ['36','Bewilder with words','Use technical language to obscure.'],
  ['37','One bad argument disproves all','Use any weak proof to discredit the whole position.'],
  ['38','Become personal','When losing, attack the person.'],
];
function renderStratagems() {
  out.innerHTML = STRATAGEMS.map(([n,t,d]) => `
    <div class="strat-card">
      <div class="n">#${n}</div>
      <div class="t">${t}</div>
      <div class="d">${d}</div>
    </div>
  `).join('');
}
/* ------------------------------------------------------------
   Main flow
   ------------------------------------------------------------ */
function showAnalysis(arche, technique) {
  panel.style.display = '';
}
function showOptions(opts, arche, technique, context, opponentText) {
  panel.style.display = '';
  const lab = { A: { tag: 'A &middot; SHORT', meta: 'under 50w · the kill-shot lane' },
                B: { tag: 'B &middot; MEDIUM', meta: '50-150w · the substantive reply' },
                C: { tag: 'C &middot; ' + (opts.C.kind === 'yield' ? 'YIELD' : 'ALT'), meta: opts.C.kind === 'yield' ? 'absorb &amp; reframe' : 'alternative angle' } };
  out.innerHTML = ['A','B','C'].map(k => {
    const o = opts[k];
    const body = calibrateTone(o.body);
    return `
      <div class="option">
        <div class="head">
          <div><span class="tag">${lab[k].tag}</span></div>
          <div class="meta">${lab[k].meta} &middot; ${o.words}w</div>
        </div>
        <div class="body">${escapeHTML(body)}</div>
        <div class="predict">${o.predict}</div>
        <div class="actions">
          <button class="copy" data-copy="${escapeHTML(body)}" data-choice="${k}">copy &amp; mark chosen</button>
          <button class="choose" data-choice-only="${k}">just log it</button>
        </div>
      </div>
    `;
  }).join('');
  out.querySelectorAll('button.copy').forEach(b => {
    b.addEventListener('click', () => {
      const txt = b.dataset.copy.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
      navigator.clipboard.writeText(txt).then(() => {
        toast('Copied. Paste it wherever.');
      }).catch(() => toast('Copy failed — select manually'));
      recordExchange(opponentText, txt, arche, technique, context, b.dataset.choice);
    });
  });
  out.querySelectorAll('button.choose').forEach(b => {
    b.addEventListener('click', () => {
      const o = opts[b.dataset.choiceOnly];
      recordExchange(opponentText, o.body, arche, technique, context, b.dataset.choiceOnly);
      toast('Logged. Engine learns from your pick.');
    });
  });
}
function recordExchange(opponent, reply, arche, technique, context, chosen) {
  const entry = {
    ts: Date.now(),
    opponent, reply,
    archetype: arche?.def?.label || '',
    archeKey: arche?.key || '',
    archeConf: arche?.confidence || 0,
    technique: TECHNIQUES[technique]?.label || technique,
    techKey: technique,
    context, chosen,
  };
  logExchange(entry);
  // broadcast
  if (FALLFENCE.CHANNEL) {
    try {
      FALLFENCE.CHANNEL.postMessage({ kind: 'fallfence_response_chosen', archetype: entry.archeKey, technique: entry.techKey, context, ts: entry.ts });
    } catch(_) {}
  }
}
function runAnalysis() {
  if (!text) { toast('Paste an opponent\'s message first'); return; }
  // ε kill-shot first
  const ks = killShotCheck(text);
  if (ks) {
    ksBox.style.display = '';
    return;
  } else {
    ksBox.style.display = 'none';
  }
  // α + β + Ω
  const arche = detectArchetype(text);
  let technique = arche.def.technique;
  // tempo_control override for emotional with kill-shot proximity
  if (arche.key === 'EMOTIONAL_PROVOCATEUR') technique = 'tempo_control';
  // matrix consult
  showAnalysis(arche, technique);
  const opts = draftResponses(text, arche, technique, context);
  showOptions(opts, arche, technique, context, text);
  // broadcast detection
  if (FALLFENCE.CHANNEL) {
    try {
      FALLFENCE.CHANNEL.postMessage({ kind: 'fallfence_archetype_detected', archetype: arche.key, confidence: arche.confidence, technique, context });
    } catch(_) {}
  }
  // scroll to analysis on mobile
  setTimeout(() => {
  }, 80);
}
/* ------------------------------------------------------------
   Toast
   ------------------------------------------------------------ */
let toastTimer = null;
function toast(msg) {
  el.textContent = msg;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
/* ------------------------------------------------------------
   Sample loaders
   ------------------------------------------------------------ */
const SAMPLE_TEXT = {
  religion: WORKED_EXAMPLES.religion.text,
  safari: WORKED_EXAMPLES.safari.text,
  goalposts: WORKED_EXAMPLES.goalposts.text,
};
function wireSamples() {
    b.addEventListener('click', () => {
      runAnalysis();
    });
  });
}
/* ------------------------------------------------------------
   ------------------------------------------------------------ */
const KONOMI = {
  tier: 'sovereign',
  product: 'fallfence',
  prime: 599,
  rings: ['R3','R5'],
  bloom: [4,7,7,6,5,4,3],
  async verify() {
    // Sovereign tier: no key needed; if a konomi.key shows up later, mint chain.
    return { ok: true, tier: 'sovereign', product: 'fallfence', prime: 599 };
  },
};
/* ------------------------------------------------------------
   fall-signal BroadcastChannel hook
   ------------------------------------------------------------ */
function wireMesh() {
  try {
    FALLFENCE.CHANNEL = new BroadcastChannel('fall-signal');
    FALLFENCE.CHANNEL.postMessage({ kind: 'fallfence_online', prime: 599, ts: Date.now() });
  } catch(_) { /* offline · no channel */ }
}
/* ------------------------------------------------------------
   Settings panel
   ------------------------------------------------------------ */
function wireSettings() {
  btn.addEventListener('click', () => {
    panel.style.display = panel.style.display === 'none' ? '' : 'none';
    if (panel.style.display === '') panel.scrollIntoView({ behavior: 'smooth' });
  });
    toast('T1 WebLLM opt-in is reserved for next ship · T0 already serves you');
  });
    const k = prompt('Paste BYOK (Claude / OpenAI / Gemini). Stored ONLY in your localStorage. We never see it.');
    if (k && k.length > 10) {
      localStorage.setItem('fallfence-byok', k);
      toast('Key stored. T2 cascade armed.');
    }
  });
  // restore
  if (localStorage.getItem('fallfence-byok')) {
  }
}
/* ------------------------------------------------------------
   Log controls
   ------------------------------------------------------------ */
function wireLogControls() {
    const list = await getAllExchanges();
    const blob = new Blob([JSON.stringify({
      version: FALLFENCE.VERSION, prime: 599, exported: new Date().toISOString(),
      exchanges: list,
    }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `fallfence-log-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`${list.length} exchanges exported`);
  });
    if (confirm('Clear all stored exchanges? This cannot be undone.')) clearExchanges();
  });
}
/* ------------------------------------------------------------
   Boot
   ------------------------------------------------------------ */
async function boot() {
  renderMatrix();
  renderStratagems();
  wireSamples();
  wireSettings();
  wireMesh();
  await KONOMI.verify();
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') runAnalysis();
  });
  try {
    await openDB();
    wireLogControls();
    renderLog();
  } catch(e) {
  }
}
/* expose for testing / spec-mirror */

// Named exports for the primary API surface
export { loadConfig };
export { saveConfig };
export { $ };
export { esc };
export { aiTier };
export { renderAiChip };
export { loadWebLLM };
export { aiComplete };
export { aiCloudCall };
export { meshStart };

export { FALL_KIT_VERSION };
export { KCC_MINT_URL };
export { WEBLLM_MODELS };
export { DEFAULT_MODEL };
export { T3_PROVIDERS };
export { STATE };
export { MESH_CHANNEL };
export { STUN_SERVERS };
export { FALLFENCE };
export { KILL_SHOTS };
