/* Compass iOS v4.0 - Universal Decision & Research Studio
   Zero external dependencies. Shared parity engine (Web JS <-> Swift 6 Native Core),
   IndexedDB on-device private pack import/wipe, Ultra-Calm Triage, Clean Public edition,
   adaptive iPhone / iPad / Mac Wide Desk layouts, and 5 native languages (EN/DE-CH/IT/FR/ES). */
(function () {
  'use strict';

  const STORAGE_KEY_PERSONAL = 'compass_ios_state_personal_v3';
  const STORAGE_KEY_DEMO = 'compass_ios_state_demo_v3';
  const PREFS_KEY = 'compass_ios_prefs_v3';
  const IDB_NAME = 'compass_private_packs_v4';
  const IDB_STORE = 'packs';
  const IDB_PACK_KEY = 'personal_pack';
  const REDLINE_CYCLE = ['', 'KEEP', 'FIX', 'VERIFY', 'DROP', 'CARRY'];

  const SKIN_KEYWORDS = [
    '3d', 'isometric', 'isometrisch', 'isometrico', 'isometrique', 'rpg', 'dungeon', 'mazmorra',
    'castle', 'burg', 'castello', 'chateau', 'castillo', 'comic', 'skin', 'aesthetic', 'metaverse',
    'metaverso', 'metavers', 'avatar', 'walking', 'radial wheel', 'spell', 'zauberrad', 'hechizo',
    'gamified shell', 'neon', 'rts',
  ];
  const MECHANISM_KEYWORDS = [
    'cost', 'kosten', 'costo', 'cout', 'incentive', 'causal', 'kausal', 'causale', 'verification',
    'prufung', 'verifica', 'verificacion', 'benchmark', 'precedent', 'bias', 'biais', 'sesgo',
    'measurement', 'messung', 'misur', 'mesur', 'medir', 'aggregation', 'diversity', 'governance',
    'information', 'decision', 'entscheid', 'contract', 'equilibrium', 'experiment', 'rct',
    'overturn', 'taxonomy', 'bottleneck', 'deterministic', 'determinist', 'audit', 'trace', 'traza',
    'reasoning', 'theory', 'theorie', 'teoria', 'empirical', 'empiri', 'protocol', 'margin', 'marge',
    'telemetry', 'telemetr', 'pricing', 'tarif', 'preis', 'listino', 'precio',
  ];
  const FAST_TOOL_KEYWORDS = [
    'prompt', 'skill', 'plugin', 'mcp', 'agent', 'cli', 'harness', 'workflow', 'scraper', 'wrapper',
    'chrome', 'extension', 'hook', 'app', 'ui', 'dashboard', 'bot', 'alert', 'query', 'abfrage',
    'requete', 'consulta', 'checklist', 'tool', 'werkzeug',
  ];
  const CANON_KEYWORDS = [
    'theory', 'theorie', 'teoria', 'strategy', 'strategie', 'strategia', 'estrategia', 'organization',
    'causal', 'kausal', 'deliberation', 'diversification', 'agency', 'aggregation', 'econometric',
    'okonom', 'econometr', 'precedent', 'governance', 'journal', 'manuscript', 'experiment', 'rct',
    'microfoundations', 'exploration', 'exploitation', 'referee', 'gutachter', 'revisore', 'arbitre', 'arbitro',
  ];
  const STOPWORDS = new Set([
    'the', 'and', 'for', 'that', 'with', 'from', 'into', 'this', 'over', 'under', 'when', 'what',
    'which', 'their', 'they', 'have', 'been', 'were', 'will', 'would', 'could', 'should', 'about',
    'using', 'based', 'through', 'across', 'between', 'against', 'without', 'only', 'more', 'most',
    'than', 'then', 'each', 'every', 'other', 'such', 'also', 'just', 'like', 'very', 'your',
    'both', 'some', 'many', 'much', 'well', 'first', 'while', 'where', 'does', 'make', 'made',
    'used', 'uses', 'build', 'built', 'idea', 'system', 'model', 'models', 'paper', 'papers',
    'research', 'data', 'der', 'die', 'das', 'und', 'oder', 'ein', 'eine', 'einen', 'mit', 'von',
    'auf', 'fur', 'ist', 'sind', 'wie', 'nicht', 'che', 'per', 'con', 'una', 'del', 'della',
    'degli', 'les', 'des', 'une', 'pour', 'dans', 'avec', 'par', 'sur', 'que', 'los', 'las', 'para',
  ]);

  const I18N = window.CompassI18n;
  const t = (k) => I18N.t(k);

  let DATA = null;
  let STATE = null;
  let PREFS = null;
  let LIVE_HEALTH = null;
  let LIVE_STAKEHOLDERS = {};
  let SEARCH_INDEX = null;
  let AUDIO_CTX = null;
  let SYNC_STATE_KIND = 'offline';
  let SYNC_STATE_KEY = 'syncOffline';
  let HAS_IMPORTED_PACK = false;
  const IS_STANDALONE = Boolean(window.__COMPASS_EMBEDDED_DATA__);
  const IS_CLEAN_PUBLIC = Boolean(window.__COMPASS_CLEAN_PUBLIC__);

  const UI = {
    activeTab: 'triage',
    triageMode: 'swipe',
    queueSource: 'curated',
    queueFilterOpen: false,
    queueCards: [],
    undoStack: [],
    isCommitting: false,
    arenaPair: null,
    arenaBlind: true,
    redlineRefId: 'PRICING',
    redlineText: '',
    redlineTags: {},
    redlineNotes: {},
    radarResult: null,
    radarSteps: [false, false, false],
    radarLiveHits: null,
    peopleFilter: 'core',
    peopleQuery: '',
    atlasMode: 'models',
    atlasSearch: '',
    atlasModelFilter: 'ALL',
    atlasDomainFilter: 'ALL',
    atlasOnly3Step: false,
    atlasOnlyUnbuilt: false,
  };

  function isDemo() { return !DATA || (PREFS && PREFS.workspace === 'demo'); }

  /* =========================================================================
     ON-DEVICE INDEXEDDB PRIVATE PACK STORE (Survives Safari reload & offline)
     ========================================================================= */
  function idbOpen() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('no_idb')); return; }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbLoadPrivatePack() {
    try {
      const db = await idbOpen();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(IDB_PACK_KEY);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (_) {
      return null;
    }
  }

  async function idbSavePrivatePack(rawObj) {
    const db = await idbOpen();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(rawObj, IDB_PACK_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbDeletePrivatePack() {
    try {
      const db = await idbOpen();
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(IDB_PACK_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (_) {}
  }

  function isValidCompassPack(raw) {
    if (!raw || typeof raw !== 'object') return false;
    if (raw.schema === 'compass_web_v3_columnar') {
      return Array.isArray(raw.ideas_rows) && raw.ideas_lut && Array.isArray(raw.models);
    }
    return Array.isArray(raw.ideas) && Array.isArray(raw.models);
  }

  function esc(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function xmlEsc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function foldUnicode(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function nowCet() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function playClick(freq = 1280) {
    if (!PREFS || !PREFS.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!AUDIO_CTX) AUDIO_CTX = new AC();
      const osc = AUDIO_CTX.createOscillator();
      const gain = AUDIO_CTX.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, AUDIO_CTX.currentTime);
      osc.frequency.exponentialRampToValueAtTime(420, AUDIO_CTX.currentTime + 0.014);
      gain.gain.setValueAtTime(0.032, AUDIO_CTX.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, AUDIO_CTX.currentTime + 0.016);
      osc.connect(gain);
      gain.connect(AUDIO_CTX.destination);
      osc.start();
      osc.stop(AUDIO_CTX.currentTime + 0.018);
    } catch (_) {}
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2200);
  }

  /* =========================================================================
     COLUMNAR DATA HYDRATOR (Unpacks ~510 KB web bundle cleanly in < 2 ms)
     ========================================================================= */
  function hydrateWebData(raw) {
    if (!raw || raw.schema !== 'compass_web_v3_columnar') {
      raw.idf = raw.idf || {};
      return raw;
    }
    const lut = raw.ideas_lut;
    const ideas = raw.ideas_rows.map((r) => ({
      id: r[0],
      year: r[1],
      date: r[2],
      era: lut.era[r[3]] || '',
      wave: lut.wave[r[4]] || '',
      domain: lut.dom[r[5]] || '',
      title: r[6],
      mechanism: r[7],
      quote: r[8],
      tier: lut.tier[r[9]] || '',
      status: r[10],
      action_track: lut.track[r[11]] || '',
      prediction_verdict: lut.verdict[r[12]] || '',
      model_id: lut.model[r[13]] || '',
      secondary_models: (r[14] || []).map((idx) => lut.model[idx]).filter(Boolean),
      three_step: Boolean(r[15]),
      contradiction: r[16] || '',
      emergent_links: r[17] || [],
      e5_cos: r[18],
      prob_reflect: r[19],
      prob_cost: r[20],
      novelty: r[21],
      source_type: lut.src[r[22]] || '',
    }));

    const byId = new Map(ideas.map((x) => [x.id, x]));
    const arena_pool = (raw.arena_ids || []).map(([id, elo]) => {
      const it = byId.get(id);
      if (!it) return null;
      return {
        id: it.id, title: it.title, mechanism: it.mechanism, domain: it.domain,
        year: it.year, model_id: it.model_id, three_step: it.three_step,
        tier: it.tier, status: it.status, elo: elo || 1500,
      };
    }).filter(Boolean);

    return {
      meta: raw.meta,
      models: raw.models,
      contradictions: raw.contradictions,
      pillars: raw.pillars,
      exclusions: raw.exclusions,
      emergent: raw.emergent,
      default_ship_cap_3: raw.default_ship_cap_3,
      triage_queue: raw.triage_queue,
      arena_pool,
      ideas,
      manuscripts: raw.manuscripts || [],
      people: raw.people || [],
      idf: {},
    };
  }

  /* =========================================================================
     PREFERENCES & STRICTLY ISOLATED WORKSPACE STATE
     ========================================================================= */
  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY) || localStorage.getItem('compass_ios_prefs_v2');
      if (raw) return { theme: 'dark', layout: 'phone', lang: 'en', workspace: 'personal', showIds: false, cleanP0Shield: true, sound: false, ...JSON.parse(raw) };
    } catch (_) {}
    return {
      theme: 'dark',
      layout: 'phone',
      lang: 'en',
      workspace: 'personal',
      showIds: false,
      cleanP0Shield: true,
      sound: false,
    };
  }

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(PREFS)); } catch (_) {}
  }

  function emptyState() {
    return {
      updated_at: null,
      updated_at_ms: 0,
      verdicts: {},
      ship_cap_3: null,
      sparks: [],
      arena_elo: {},
      arena_history: [],
      arena_bias: { top: 0, bottom: 0 },
      stakeholder_notes: {},
      stakeholder_custom_wins: {},
      redlines: [],
      custom_queue_ids: [],
    };
  }

  function storageKeyFor(ws) {
    return ws === 'demo' ? STORAGE_KEY_DEMO : STORAGE_KEY_PERSONAL;
  }

  function loadLocalStateFor(ws) {
    try {
      const key = storageKeyFor(ws);
      let raw = localStorage.getItem(key);
      if (!raw && ws === 'personal') {
        raw = localStorage.getItem('compass_ios_state_v2') || localStorage.getItem('compass_ios_state_v1');
      }
      if (raw) return { ...emptyState(), ...JSON.parse(raw) };
    } catch (_) {}
    return emptyState();
  }

  function mergeStates(local, remote) {
    if (!remote || typeof remote !== 'object') return local;
    const rMs = typeof remote.updated_at_ms === 'number' ? remote.updated_at_ms : 0;
    const lMs = typeof local.updated_at_ms === 'number' ? local.updated_at_ms : 0;
    const base = rMs >= lMs ? { ...local, ...remote } : { ...remote, ...local };

    // Key-level merge verdicts by timestamp
    const mergedVerdicts = { ...(remote.verdicts || {}) };
    for (const [k, v] of Object.entries(local.verdicts || {})) {
      if (!mergedVerdicts[k] || (v.ts || '') >= (mergedVerdicts[k].ts || '')) mergedVerdicts[k] = v;
    }
    base.verdicts = mergedVerdicts;

    // Deduplicated sparks merge
    const seenSparks = new Set();
    const sparks = [];
    for (const sp of [...(local.sparks || []), ...(remote.sparks || [])]) {
      const key = sp.id || `${sp.ts}:${sp.text}`;
      if (!seenSparks.has(key)) { seenSparks.add(key); sparks.push(sp); }
    }
    sparks.sort((a, b) => (b.ts || '').localeCompare(a.ts || ''));
    base.sparks = sparks.slice(0, 60);

    // Merge stakeholder notes & wins
    const notes = { ...(remote.stakeholder_notes || {}) };
    for (const [pid, arr] of Object.entries(local.stakeholder_notes || {})) {
      const seen = new Set((notes[pid] || []).map((x) => `${x.ts}:${x.note}`));
      const combined = [...(notes[pid] || [])];
      for (const item of arr) {
        const k = `${item.ts}:${item.note}`;
        if (!seen.has(k)) { seen.add(k); combined.push(item); }
      }
      combined.sort((a, b) => (b.ts || '').localeCompare(a.ts || ''));
      notes[pid] = combined.slice(0, 20);
    }
    base.stakeholder_notes = notes;
    base.updated_at_ms = Math.max(lMs, rMs);
    return base;
  }

  function getActiveIdeas() { return isDemo() ? I18N.getDemo().ideas : DATA.ideas; }
  function getActiveArenaPool() { return isDemo() ? I18N.getDemo().arena_pool : DATA.arena_pool; }
  function getActivePeople() { return isDemo() ? I18N.getDemo().people : DATA.people; }
  function getActiveModels() { return isDemo() ? I18N.getDemo().models : DATA.models; }
  function getActiveEmergent() { return isDemo() ? I18N.getDemo().emergent : DATA.emergent; }
  function getActivePillars() { return isDemo() ? I18N.getDemo().pillars : DATA.pillars; }
  function getActiveExclusions() { return isDemo() ? I18N.getDemo().exclusions : DATA.exclusions; }
  function getActiveManuscripts() { return isDemo() ? [] : DATA.manuscripts; }
  function getActiveSlots() { return STATE.ship_cap_3; }

  function ensureStateDefaults() {
    const defaultSlots = isDemo() ? I18N.getDemo().slots : DATA.default_ship_cap_3;
    if (!STATE.ship_cap_3 || !Array.isArray(STATE.ship_cap_3) || STATE.ship_cap_3.length === 0) {
      STATE.ship_cap_3 = defaultSlots.map((s) => ({ ...s }));
    }
    STATE.verdicts = STATE.verdicts || {};
    STATE.sparks = STATE.sparks || [];
    STATE.arena_elo = STATE.arena_elo || {};
    STATE.arena_history = STATE.arena_history || [];
    STATE.arena_bias = STATE.arena_bias || { top: 0, bottom: 0 };
    STATE.stakeholder_notes = STATE.stakeholder_notes || {};
    STATE.stakeholder_custom_wins = STATE.stakeholder_custom_wins || {};
    STATE.redlines = STATE.redlines || [];
    STATE.custom_queue_ids = STATE.custom_queue_ids || [];
    for (const item of getActiveArenaPool()) {
      if (typeof STATE.arena_elo[item.id] !== 'number') STATE.arena_elo[item.id] = item.elo || 1500;
    }
  }

  let syncTimeout = null;
  function persistState(triggerRemote = true) {
    STATE.updated_at = nowCet();
    STATE.updated_at_ms = Date.now();
    try { localStorage.setItem(storageKeyFor(PREFS.workspace), JSON.stringify(STATE)); } catch (_) {}
    if (triggerRemote && LIVE_HEALTH && LIVE_HEALTH.ok && !IS_STANDALONE && !isDemo()) {
      clearTimeout(syncTimeout);
      syncTimeout = setTimeout(() => pushStateToMac(false), 450);
    }
  }

  async function pushStateToMac(notify = true) {
    if (IS_STANDALONE || !LIVE_HEALTH || !LIVE_HEALTH.ok || isDemo()) return false;
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(STATE),
      });
      if (res.ok) {
        updateSyncBadge('live', 'syncSynced');
        if (notify) showToast('Synced to ~/Documents/Tools/Compass_iOS/inbox/');
        return true;
      }
    } catch (_) {
      updateSyncBadge('offline', 'syncOffline');
    }
    return false;
  }

  function updateSyncBadge(stateKind, i18nKey) {
    SYNC_STATE_KIND = stateKind;
    SYNC_STATE_KEY = i18nKey;
    refreshSyncBadgeLabel();
  }

  function refreshSyncBadgeLabel() {
    const dot = document.getElementById('syncDot');
    const lbl = document.getElementById('syncLabel');
    const wsBadge = document.getElementById('wsBadge');
    if (wsBadge) wsBadge.style.display = isDemo() ? 'inline-flex' : 'none';
    if (isDemo()) {
      if (dot) dot.dataset.state = 'offline';
      if (lbl) lbl.textContent = t('syncDemo');
      return;
    }
    if (dot) dot.dataset.state = SYNC_STATE_KIND;
    if (lbl) lbl.textContent = t(SYNC_STATE_KEY);
  }

  function copyText(text, okMsg) {
    const label = okMsg || t('copied');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(label), () => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, okMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast(okMsg); } catch (_) { showToast(t('copied')); }
    ta.remove();
  }

  function wireDialogLightDismiss(dialog) {
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let downOut = false;
    dialog.addEventListener('pointerdown', (e) => { downOut = isOutside(e); });
    dialog.addEventListener('pointerup', (e) => { if (downOut && isOutside(e)) dialog.close(); });
  }

  /* Real Mobile Bottom Sheet Swipe-Down-to-Dismiss */
  function wireSheetSwipeDismiss(dialog) {
    if (!dialog) return;
    const handles = dialog.querySelectorAll('.sheet-grabber-wrap, .dlg-head');
    handles.forEach((handle) => {
      let startY = 0, dy = 0, active = false;
      handle.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, input')) return;
        // Only enable pull-to-dismiss when sheet is bottom-anchored
        if (window.matchMedia('(min-width: 620px) and (min-height: 700px) and (hover: hover)').matches) return;
        active = true;
        startY = e.clientY;
        dy = 0;
        dialog.style.transition = 'none';
        handle.setPointerCapture(e.pointerId);
      });
      handle.addEventListener('pointermove', (e) => {
        if (!active) return;
        dy = Math.max(0, e.clientY - startY);
        dialog.style.transform = `translateY(${dy}px)`;
        dialog.style.opacity = String(Math.max(0.45, 1 - dy / 360));
      });
      const finish = () => {
        if (!active) return;
        active = false;
        dialog.style.transition = '';
        if (dy > 88) {
          dialog.style.transform = '';
          dialog.style.opacity = '';
          dialog.close();
        } else {
          dialog.style.transform = '';
          dialog.style.opacity = '';
        }
      };
      handle.addEventListener('pointerup', finish);
      handle.addEventListener('pointercancel', finish);
    });
  }

  function openSheet(title, htmlContent) {
    const dlg = document.getElementById('sheetDialog');
    document.getElementById('sheetTitle').textContent = title;
    document.getElementById('sheetBody').innerHTML = htmlContent;
    dlg.returnValue = '';
    if (!dlg.open) dlg.showModal();
  }

  /* =========================================================================
     SHARED CANONICAL PARITY ENGINE (1:1 Match with Swift 6 Native Core)
     ========================================================================= */
  function stem(w) {
    const s = w.replace(/(ings|ing|ions|ion|ies|ied|ung|en|er|ed|es|s)$/, '');
    return s.length >= 3 ? s : w;
  }

  function tokenize(text) {
    return (foldUnicode(text).match(/[a-z0-9]{3,}/g) || []).filter((w) => !STOPWORDS.has(w) && !/^\d+$/.test(w));
  }

  function computeElo(rw, rl) {
    const exp = 1 / (1 + Math.pow(10, (rl - rw) / 400));
    return [Math.round(rw + 32 * (1 - exp)), Math.round(rl + 32 * (0 - (1 - exp)))];
  }

  function buildIndexFrom({ ideas = [], emergent = [], manuscripts = [], people = [], models = [] }) {
    const docs = [];
    const df = new Map();
    const corpus = [...ideas, ...emergent];
    for (const item of corpus) {
      const toks = new Set(tokenize(`${item.title} ${item.mechanism || item.insight || ''} ${item.domain || ''}`));
      for (const w of toks) df.set(w, (df.get(w) || 0) + 1);
    }
    const idfMap = new Map();
    const nDocs = Math.max(1, corpus.length);
    for (const [w, c] of df.entries()) {
      idfMap.set(w, Math.log((nDocs + 1) / (c + 1)) + 1.0);
    }

    const addDoc = (kind, id, year, badge, title, body, refObj) => {
      const toks = tokenize(`${title} ${body} ${id}`);
      const tokSet = new Set(toks);
      const stemSet = new Set(toks.map(stem).filter((s) => s.length >= 3));
      let normSq = 0;
      for (const w of tokSet) {
        const idf = idfMap.get(w) || 3.6;
        normSq += idf * idf;
      }
      docs.push({
        kind, id, year, badge, title,
        idLow: foldUnicode(id),
        titleLow: foldUnicode(title),
        searchBlob: foldUnicode(`${id} ${title} ${body} ${year || ''} ${badge || ''}`),
        tokSet, stemSet,
        norm: Math.sqrt(normSq) || 1,
        ref: refObj,
      });
    };

    for (const it of ideas) addDoc('idea', it.id, it.year, it.model_id, it.title, `${it.mechanism} ${it.domain}`, it);
    for (const em of emergent) addDoc('emergent', em.id, 2026, em.category, em.title, `${em.insight} ${em.parents}`, em);
    for (const m of manuscripts) addDoc('paper', m.id, m.as_of ? m.as_of.slice(0, 4) : '', m.stage, m.title, `${m.venue} ${m.role}`, m);
    for (const p of people) addDoc('person', p.id, '', p.category, p.name, `${p.institution} ${p.relationship} ${(p.paper_ids || []).join(' ')}`, p);
    for (const mm of models) addDoc('model', mm.id, '', mm.short, mm.name, mm.summary, mm);

    const stemMap = new Map();
    docs.forEach((d, idx) => {
      for (const s of d.stemSet) {
        let arr = stemMap.get(s);
        if (!arr) { arr = []; stemMap.set(s, arr); }
        arr.push(idx);
      }
    });

    return { docs, stemMap, idfMap };
  }

  function searchIndex(indexObj, rawQuery) {
    const q = foldUnicode(String(rawQuery || '').trim());
    if (!q || !indexObj) return [];
    const parts = q.split(/\s+/).filter(Boolean);
    const hits = [];
    for (const d of indexObj.docs) {
      if (parts.every((p) => d.searchBlob.includes(p))) {
        let score = 1;
        if (d.titleLow.includes(q)) score += 3;
        if (d.idLow === q) score += 5;
        hits.push({ d, score });
      }
    }
    hits.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.d.id.localeCompare(b.d.id)));
    return hits.map((h) => h.d);
  }

  function evaluateSpark(indexObj, input) {
    const tokens = tokenize(input);
    const qSet = new Set(tokens);
    const qStems = new Set(tokens.map(stem).filter((s) => s.length >= 3));
    const low = foldUnicode(input);

    let qNorm = 0;
    for (const w of qSet) {
      const idf = (indexObj && indexObj.idfMap.get(w)) || 4.8;
      qNorm += idf * idf;
    }
    qNorm = Math.sqrt(qNorm) || 1;

    const candIdx = new Set();
    if (indexObj) {
      for (const st of qStems) {
        const list = indexObj.stemMap.get(st);
        if (list) for (const idx of list) candIdx.add(idx);
      }
    }

    const scored = [];
    for (const idx of candIdx) {
      const d = indexObj.docs[idx];
      if (d.kind !== 'idea' && d.kind !== 'emergent') continue;
      let dot = 0;
      for (const w of qSet) {
        if (d.tokSet.has(w)) {
          const idf = indexObj.idfMap.get(w) || 3.6;
          dot += idf * idf;
        }
      }
      let stemHits = 0;
      for (const st of qStems) if (d.stemSet.has(st)) stemHits++;
      const stemRatio = qStems.size ? stemHits / qStems.size : 0;
      let titleBonus = 0;
      for (const st of qStems) if (d.titleLow.includes(st)) titleBonus += 0.09;
      const cos = dot / (qNorm * d.norm);
      const sim = cos * 0.72 + stemRatio * 0.42 + Math.min(0.28, titleBonus);
      if (sim > 0.10) scored.push({ doc: d, score: Math.min(0.99, sim) });
    }
    scored.sort((a, b) => {
      const diff = Math.round(b.score * 1e6) - Math.round(a.score * 1e6);
      return diff !== 0 ? diff : a.doc.id.localeCompare(b.doc.id);
    });
    const topMatches = scored.slice(0, 5);
    const maxSim = topMatches.length ? topMatches[0].score : 0;

    let provKey = 'radarGenuine';
    let provClass = 'pill-keep';
    const noveltyPct = Math.max(5, Math.min(99, Math.round((1 - maxSim) * 100)));
    if (maxSim >= 0.52) { provKey = 'radarRediscovery'; provClass = 'pill-drop'; }
    else if (maxSim >= 0.30) { provKey = 'radarAdjacent'; provClass = 'pill-fix'; }

    const skinHits = SKIN_KEYWORDS.filter((k) => low.includes(k));
    const mechHits = MECHANISM_KEYWORDS.filter((k) => low.includes(k));
    const analogyRisk = skinHits.length > 0 && skinHits.length >= mechHits.length;

    const s1 = /(cheap|zero|\bnull\b|free|kostenlos|kosten|gratuit|cero|collapse|kollaps|croll|effondr|caida|automate|automatis|fast|instant|\bllm\b|\bai\b|\bki\b|\bia\b|local|lokal)/i.test(low);
    const s2 = /(invert|flip|reverse|umkehr|kipp|ribalt|renvers|voltea|instead|statt|invece|outdated|veraltet|obsolet|zombie|legacy|bias|biais|sesgo|trap|replace|ersetz|against)/i.test(low);
    const s3 = /(deterministic|determinist|audit|benchmark|measure|mess|misur|mesur|medir|verify|verif|pruf|check|kontroll|gate|engine|graph|alert|trace|traza|\blog\b|protokoll|test|telemetr)/i.test(low);
    const steps = [s1, s2, s3];

    const fastHits = FAST_TOOL_KEYWORDS.filter((k) => low.includes(k)).length;
    const canonHits = CANON_KEYWORDS.filter((k) => low.includes(k)).length;
    let clock = { key: 'radarClockMed', descKey: 'radarClockMedDesc', cls: 'pill-verify' };
    if (canonHits > fastHits + 1) clock = { key: 'radarClockSlow', descKey: 'radarClockSlowDesc', cls: 'pill-keep' };
    else if (fastHits > canonHits) clock = { key: 'radarClockFast', descKey: 'radarClockFastDesc', cls: 'pill-fix' };

    const stepScore = (steps.filter(Boolean).length / 3) * 40;
    const mechScore = analogyRisk ? 4 : 28;
    const novScore = (noveltyPct / 100) * 32;
    const score = Math.round(Math.min(99, Math.max(8, stepScore + mechScore + novScore)));

    return {
      text: input, provKey, provClass, noveltyPct, topMatches, analogyRisk, skinHits, mechHits, clock, steps, score,
    };
  }

  function buildSearchIndex() {
    SEARCH_INDEX = buildIndexFrom({
      ideas: getActiveIdeas(),
      emergent: getActiveEmergent(),
      manuscripts: getActiveManuscripts(),
      people: getActivePeople(),
      models: getActiveModels(),
    });
  }

  /* =========================================================================
     BOOTSTRAP, APPEARANCE & WORKSPACE SWITCHING
     ========================================================================= */
  async function initApp() {
    PREFS = loadPrefs();
    I18N.setLang(PREFS.lang || 'en');
    applyAppearance();
    wireGlobalControls();

    if (IS_STANDALONE) {
      DATA = hydrateWebData(window.__COMPASS_EMBEDDED_DATA__);
      updateSyncBadge('offline', 'syncStandalone');
    } else if (IS_CLEAN_PUBLIC) {
      // Clean zero-personal-data public browser app: check IndexedDB for user's local imported pack
      const storedPack = await idbLoadPrivatePack();
      if (storedPack && isValidCompassPack(storedPack)) {
        DATA = hydrateWebData(storedPack);
        HAS_IMPORTED_PACK = true;
        updateSyncBadge('offline', 'syncStandalone');
      } else {
        DATA = null;
        PREFS.workspace = 'demo';
        updateSyncBadge('offline', 'syncDemo');
      }
      if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
    } else {
      try {
        const [dataRes, healthRes, stateRes] = await Promise.all([
          fetch('/api/data'),
          fetch('/api/health').catch(() => null),
          fetch('/api/state').catch(() => null),
        ]);
        if (!dataRes.ok) {
          if (dataRes.status === 401) {
            updateSyncBadge('offline', 'pairingNeeded');
            document.getElementById('triageContent').innerHTML =
              `<div class="surface-card"><div class="card-title">${esc(t('pairingExpired'))}</div><p class="card-body">${esc(t('pairingExpiredDesc'))}</p></div>`;
            return;
          }
          throw new Error(`HTTP ${dataRes.status}`);
        }
        DATA = hydrateWebData(await dataRes.json());
        if (healthRes && healthRes.ok) {
          LIVE_HEALTH = await healthRes.json();
          updateSyncBadge('live', 'syncLive');
        } else {
          updateSyncBadge('offline', 'syncOffline');
        }
        STATE = loadLocalStateFor(PREFS.workspace);
        if (stateRes && stateRes.ok && !isDemo()) {
          const remote = await stateRes.json();
          const lMs = typeof STATE.updated_at_ms === 'number' ? STATE.updated_at_ms : 0;
          const rMs = typeof remote.updated_at_ms === 'number' ? remote.updated_at_ms : 0;
          STATE = mergeStates(STATE, remote);
          if (lMs > rMs && LIVE_HEALTH && LIVE_HEALTH.ok) setTimeout(() => pushStateToMac(false), 600);
        }
        if (LIVE_HEALTH && LIVE_HEALTH.email_ledger_ready) {
          fetch('/api/live/stakeholders')
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d && d.available) {
                LIVE_STAKEHOLDERS = d.items || {};
                renderPeople();
              }
            })
            .catch(() => {});
        }
      } catch (err) {
        // Fallback seamlessly to IndexedDB private pack or Commercial Starter if offline
        const storedPack = await idbLoadPrivatePack();
        if (storedPack && isValidCompassPack(storedPack)) {
          DATA = hydrateWebData(storedPack);
          HAS_IMPORTED_PACK = true;
          updateSyncBadge('offline', 'syncStandalone');
        } else {
          DATA = null;
          PREFS.workspace = 'demo';
          updateSyncBadge('offline', 'syncDemo');
        }
      }
      if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    if (!STATE) STATE = loadLocalStateFor(isDemo() ? 'demo' : 'personal');
    ensureStateDefaults();
    buildSearchIndex();
    buildQueueCards();
    initRedlineFromCard(UI.queueCards[0] || (isDemo() ? I18N.getDemo().queue[0] : DATA.triage_queue[0]));
    applyStaticI18n();
    renderRadarSamples();
    updateRadarLatencyIdle();
    renderAll();
  }

  async function handlePrivatePackFile(file) {
    if (!file) return;
    try {
      const txt = await file.text();
      const raw = JSON.parse(txt);
      if (!isValidCompassPack(raw)) {
        showToast(t('packInvalid'));
        return;
      }
      await idbSavePrivatePack(raw);
      DATA = hydrateWebData(raw);
      HAS_IMPORTED_PACK = true;
      PREFS.workspace = 'personal';
      savePrefs();
      STATE = loadLocalStateFor('personal');
      ensureStateDefaults();
      UI.undoStack = [];
      UI.queueSource = 'curated';
      UI.arenaPair = null;
      UI.radarResult = null;
      buildSearchIndex();
      buildQueueCards();
      initRedlineFromCard(UI.queueCards[0] || DATA.triage_queue[0]);
      updateSyncBadge('offline', 'syncStandalone');
      renderRadarSamples();
      updateRadarLatencyIdle();
      renderAll();
      document.getElementById('sheetDialog').close();
      showToast(`${t('packImported')} (${DATA.ideas.length})`);
    } catch (_) {
      showToast(t('packInvalid'));
    }
  }

  async function handleWipePrivatePack() {
    await idbDeletePrivatePack();
    try { localStorage.removeItem(STORAGE_KEY_PERSONAL); } catch (_) {}
    HAS_IMPORTED_PACK = false;
    if (IS_CLEAN_PUBLIC) {
      DATA = null;
      PREFS.workspace = 'demo';
      savePrefs();
      STATE = loadLocalStateFor('demo');
      ensureStateDefaults();
      UI.undoStack = [];
      UI.arenaPair = null;
      UI.radarResult = null;
      buildSearchIndex();
      buildQueueCards();
      initRedlineFromCard(UI.queueCards[0] || I18N.getDemo().queue[0]);
      updateSyncBadge('offline', 'syncDemo');
      renderRadarSamples();
      updateRadarLatencyIdle();
      renderAll();
    }
    document.getElementById('sheetDialog').close();
    showToast(t('packWiped'));
  }

  function switchWorkspace(nextWs) {
    if (nextWs === 'personal' && !DATA) {
      document.getElementById('privatePackInput')?.click();
      return;
    }
    if (PREFS.workspace === nextWs) return;
    persistState(false);
    PREFS.workspace = nextWs;
    savePrefs();

    STATE = loadLocalStateFor(nextWs);
    ensureStateDefaults();

    UI.undoStack = [];
    UI.queueSource = 'curated';
    UI.queueFilterOpen = false;
    UI.arenaPair = null;
    UI.radarResult = null;
    UI.radarLiveHits = null;
    UI.atlasModelFilter = 'ALL';
    UI.atlasDomainFilter = 'ALL';
    UI.atlasSearch = '';
    UI.atlasOnly3Step = false;
    UI.atlasOnlyUnbuilt = false;

    const rOut = document.getElementById('radarOutput');
    if (rOut) rOut.innerHTML = '';
    const rInp = document.getElementById('radarInput');
    if (rInp) rInp.value = '';

    buildSearchIndex();
    buildQueueCards();
    initRedlineFromCard(UI.queueCards[0] || (isDemo() ? I18N.getDemo().queue[0] : DATA.triage_queue[0]));
    refreshSyncBadgeLabel();
    renderRadarSamples();
    updateRadarLatencyIdle();
    renderAll();
    showToast(isDemo() ? t('wsDemo') : t('wsPersonal'));
  }

  function applyAppearance() {
    document.documentElement.dataset.theme = PREFS.theme || 'dark';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', PREFS.theme === 'light' ? '#F6F4EE' : '#0B0D13');
    const shell = document.getElementById('appShell');
    if (shell) {
      const isIpadWide = window.innerWidth >= 840 && !window.matchMedia('(hover: hover)').matches;
      shell.dataset.layout = isIpadWide ? 'ipad' : (PREFS.layout || 'phone');
    }
  }

  function applyStaticI18n() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    const radarIn = document.getElementById('radarInput');
    if (radarIn) radarIn.placeholder = t('radarPlaceholder');
    const pplIn = document.getElementById('peopleSearch');
    if (pplIn) pplIn.placeholder = t('peopleSearch');
    const spotIn = document.getElementById('spotlightInput');
    if (spotIn) spotIn.placeholder = t('searchPlaceholder');
    updateScreenTitle();
    refreshSyncBadgeLabel();
    if (!UI.radarResult) updateRadarLatencyIdle();
  }

  function updateRadarLatencyIdle() {
    const el = document.getElementById('radarLatency');
    if (el) el.textContent = `${getActiveIdeas().length} ${t('radarIndexed')}`;
  }

  function updateScreenTitle() {
    const map = { triage: 'tabTriage', radar: 'tabRadar', people: 'tabPeople', atlas: 'tabAtlas' };
    const el = document.getElementById('screenTitle');
    if (el) el.textContent = t(map[UI.activeTab] || 'appName');
  }

  function wireGlobalControls() {
    const tabBtns = Array.from(document.querySelectorAll('.tab-btn'));
    tabBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabBtns.length) % tabBtns.length;
          tabBtns[nextIdx].focus();
          switchTab(tabBtns[nextIdx].dataset.tab);
        }
      });
    });

    document.getElementById('btnSpotlight').addEventListener('click', openSpotlight);
    document.getElementById('spotlightClose').addEventListener('click', () => document.getElementById('spotlightDialog').close());
    const spotInputEl = document.getElementById('spotlightInput');
    spotInputEl.addEventListener('input', (e) => renderSpotlightResults(e.target.value));
    spotInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        document.getElementById('spotlightDialog').close();
      }
    });

    document.getElementById('btnFocusRing').addEventListener('click', openFocusSheet);
    document.getElementById('btnControls').addEventListener('click', openControlsSheet);

    const packIn = document.getElementById('privatePackInput');
    if (packIn) {
      packIn.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f) handlePrivatePackFile(f);
      });
    }

    window.addEventListener('resize', applyAppearance);

    document.querySelectorAll('[data-atlas-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        UI.atlasMode = btn.dataset.atlasMode;
        document.querySelectorAll('[data-atlas-mode]').forEach((b) =>
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false')
        );
        renderAtlas();
      });
    });

    const sheetDlg = document.getElementById('sheetDialog');
    const spotDlg = document.getElementById('spotlightDialog');
    wireDialogLightDismiss(sheetDlg);
    wireDialogLightDismiss(spotDlg);
    wireSheetSwipeDismiss(sheetDlg);
    wireSheetSwipeDismiss(spotDlg);

    document.getElementById('sheetClose').addEventListener('click', () => sheetDlg.close());
    sheetDlg.addEventListener('close', () => {
      sheetDlg.returnValue = '';
      if ('speechSynthesis' in window && window.speechSynthesis.speaking) window.speechSynthesis.cancel();
    });
    spotDlg.addEventListener('close', () => { spotDlg.returnValue = ''; });

    document.getElementById('btnRadarScan').addEventListener('click', runRadarScan);
    document.getElementById('radarInput').addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') runRadarScan();
    });

    document.getElementById('peopleSearch').addEventListener('input', (e) => {
      UI.peopleQuery = foldUnicode(e.target.value.trim());
      renderPeople();
    });
    document.querySelectorAll('[data-pf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        UI.peopleFilter = btn.dataset.pf;
        document.querySelectorAll('[data-pf]').forEach((b) =>
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false')
        );
        renderPeople();
      });
    });

    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSpotlight();
        return;
      }
      if (UI.activeTab !== 'triage' || UI.triageMode !== 'swipe') return;
      if (document.querySelector('dialog[open]')) return;
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      if (e.key === 'ArrowRight') handleSwipeVerdict('promote');
      else if (e.key === 'ArrowLeft') handleSwipeVerdict('park');
      else if (e.key === 'ArrowUp') handleSwipeVerdict('defer');
    });
  }

  function switchTab(tab) {
    UI.activeTab = tab;
    const order = ['triage', 'radar', 'people', 'atlas'];
    const idx = Math.max(0, order.indexOf(tab));
    const pill = document.getElementById('tabActivePill');
    if (pill) pill.style.transform = `translateX(${idx * 100}%)`;

    document.querySelectorAll('.tab-btn').forEach((b) =>
      b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false')
    );
    document.querySelectorAll('.view-panel').forEach((p) =>
      p.classList.toggle('is-active', p.id === `panel-${tab}`)
    );
    updateScreenTitle();
    document.getElementById('mainView').scrollTop = 0;
    window.scrollTo(0, 0);
    playClick(920);
    if (tab === 'triage') renderTriage();
    else if (tab === 'radar') renderSparksLedger();
    else if (tab === 'people') renderPeople();
    else if (tab === 'atlas') renderAtlas();
  }

  function renderAll() {
    renderFocusRing();
    renderDeskRail();
    renderTriage();
    renderSparksLedger();
    renderPeople();
    renderAtlas();
    if (UI.radarResult) renderRadarOutput();
  }

  /* =========================================================================
     WIDE DESK PERSISTENT LEFT RAIL (Focus Slots + Live Telemetry)
     ========================================================================= */
  function renderDeskRail() {
    const rail = document.getElementById('deskRail');
    if (!rail || !STATE) return;
    const slots = getActiveSlots();
    const verdictCount = Object.keys(STATE.verdicts || {}).length;
    const sparkCount = (STATE.sparks || []).length;

    rail.innerHTML = `
      <div class="surface-card" style="padding:13px;gap:8px;">
        <div class="row-between">
          <span class="eyebrow eyebrow-gold">${esc(t('desktopRailTitle'))}</span>
          <button type="button" class="btn btn-sm" id="railEditFocus">${esc(t('editSlot'))}</button>
        </div>
        <div class="list-stack" style="gap:7px;">
          ${slots.map((s, idx) => `
            <button type="button" class="inset-box" data-rail-slot="${idx}" style="text-align:left;padding:9px 10px;cursor:pointer;">
              <div class="row-between">
                <span class="mono" style="font-size:0.66rem;color:var(--accent-gold);font-weight:700;">#${idx + 1}</span>
                <span class="mono muted" style="font-size:0.66rem;">${esc(s.deadline)}</span>
              </div>
              <div style="font-size:0.8rem;font-weight:650;margin-top:2px;line-height:1.28;">${esc(s.title)}</div>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="surface-card" style="padding:13px;gap:8px;">
        <span class="eyebrow">${esc(t('desktopRailStats'))}</span>
        <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
          <div class="kpi" style="padding:8px 6px;text-align:center;">
            <span class="kpi-val" style="font-size:1rem;">${UI.queueCards.length}</span>
            <span class="kpi-lbl" style="font-size:0.66rem;">${esc(t('queueShort'))}</span>
          </div>
          <div class="kpi" style="padding:8px 6px;text-align:center;">
            <span class="kpi-val" style="font-size:1rem;color:var(--sem-keep);">${verdictCount}</span>
            <span class="kpi-lbl" style="font-size:0.66rem;">${esc(t('verdictsShort'))}</span>
          </div>
          <div class="kpi" style="padding:8px 6px;text-align:center;">
            <span class="kpi-val" style="font-size:1rem;color:var(--accent-gold);">${sparkCount}</span>
            <span class="kpi-lbl" style="font-size:0.66rem;">${esc(t('sparksShort'))}</span>
          </div>
        </div>
      </div>
    `;

    rail.querySelector('#railEditFocus')?.addEventListener('click', openFocusSheet);
    rail.querySelectorAll('[data-rail-slot]').forEach((b) => b.addEventListener('click', openFocusSheet));
  }

  /* =========================================================================
     FOCUS RING PILL & ACTIVE FOCUS SHEET (SHIP-CAP-3)
     ========================================================================= */
  function renderFocusRing() {
    const slots = getActiveSlots();
    const filled = slots.filter((s) => s.ref_id !== 'OPEN').length;
    const textEl = document.getElementById('focusPillText');
    if (textEl) textEl.textContent = `${filled}/3`;
    const arc = document.getElementById('focusRingArc');
    if (arc) {
      const circ = 56.55;
      arc.setAttribute('stroke-dashoffset', (circ * (1 - filled / 3)).toFixed(2));
    }
  }

  function openFocusSheet() {
    const slots = getActiveSlots();
    openSheet(t('focusSheetTitle'), `
      <p class="card-body">${esc(t('focusSheetSub'))}</p>
      <div class="list-stack">
        ${slots.map((s, idx) => `
          <div class="surface-card" style="padding:12px;border-radius:16px;background:var(--bg-surface-2);">
            <div class="row-between">
              <span class="pill pill-gold">Slot ${idx + 1}${PREFS.showIds ? ' · ' + esc(s.ref_id) : ''}</span>
              <span class="muted mono">${esc(s.deadline)}</span>
            </div>
            <div style="font-size:0.95rem;font-weight:700;">${esc(s.title)}</div>
            <div class="card-body" style="font-size:0.82rem;">${esc(s.status)}</div>
            <div class="row wrap" style="margin-top:4px;">
              <button type="button" class="btn btn-sm" data-slot-edit="${idx}">${esc(t('editSlot'))}</button>
              ${s.ref_id !== 'OPEN' ? `<button type="button" class="btn btn-sm" style="color:var(--sem-keep);" data-slot-free="${idx}">${esc(t('freeSlot'))}</button>` : ''}
            </div>
            <div class="inline-form" id="slotForm-${idx}" style="display:none;margin-top:6px;">
              <input type="text" class="field" id="slotTitle-${idx}" value="${esc(s.title)}">
              <input type="text" class="field" id="slotDue-${idx}" value="${esc(s.deadline)}">
              <div class="row-between">
                <button type="button" class="btn btn-sm" data-slot-cancel="${idx}">${esc(t('cancel'))}</button>
                <button type="button" class="btn btn-primary btn-sm" data-slot-save="${idx}">${esc(t('saveSlot'))}</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `);

    document.querySelectorAll('[data-slot-edit]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = b.dataset.slotEdit;
        const f = document.getElementById(`slotForm-${idx}`);
        f.style.display = f.style.display === 'none' ? 'flex' : 'none';
        document.getElementById(`slotTitle-${idx}`)?.focus();
      });
    });
    document.querySelectorAll('[data-slot-cancel]').forEach((b) => {
      b.addEventListener('click', () => { document.getElementById(`slotForm-${b.dataset.slotCancel}`).style.display = 'none'; });
    });
    document.querySelectorAll('[data-slot-save]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.slotSave);
        const nt = document.getElementById(`slotTitle-${idx}`).value.trim();
        const nd = document.getElementById(`slotDue-${idx}`).value.trim();
        if (nt) {
          STATE.ship_cap_3[idx].title = nt;
          if (nd) STATE.ship_cap_3[idx].deadline = nd;
          persistState();
          renderFocusRing();
          renderDeskRail();
          openFocusSheet();
          showToast(t('slotUpdated'));
        }
      });
    });
    document.querySelectorAll('[data-slot-free]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.slotFree);
        STATE.ship_cap_3[idx] = {
          slot: idx + 1, id: `SHIP-0${idx + 1}`, ref_id: 'OPEN',
          title: t('openFocusTitle'), deadline: t('openFocusReady'), coauthors: t('openFocusAvail'),
          status: t('openFocusStatus'),
        };
        persistState();
        renderFocusRing();
        renderDeskRail();
        openFocusSheet();
        playClick(1480);
        showToast(t('slotFreed'));
      });
    });
  }

  /* =========================================================================
     STUDIO CONTROLS SHEET (In-Place State Updates, Zero DOM/Focus Thrash)
     ========================================================================= */
  function buildExportPayload() {
    return {
      exported_at: nowCet(),
      source: 'Compass iOS v3.0',
      workspace: PREFS.workspace,
      language: PREFS.lang,
      ship_cap_3: STATE.ship_cap_3,
      verdicts: STATE.verdicts,
      sparks: STATE.sparks,
      arena_bias: STATE.arena_bias,
      arena_top_10: Object.entries(STATE.arena_elo).sort((a, b) => b[1] - a[1]).slice(0, 10),
      stakeholder_notes: STATE.stakeholder_notes,
      redlines: STATE.redlines.slice(0, 10),
    };
  }

  function buildExportMarkdown() {
    const p = buildExportPayload();
    const lines = [`# Compass Decision Brief (${p.exported_at})`, '', `## ${t('focusSheetTitle')}`];
    for (const s of p.ship_cap_3) lines.push(`- Slot ${s.slot} (${s.deadline}): ${s.title}`);
    lines.push('', `## ${t('logTitle')}`);
    const vs = Object.values(p.verdicts);
    if (vs.length) vs.forEach((v) => lines.push(`- **${v.action.toUpperCase()}**: ${v.title}${v.note ? ` (${v.note})` : ''}`));
    else lines.push(`- ${t('searchNoHits')}`);
    lines.push('', `## ${t('sparksTitle')}`);
    if (p.sparks.length) p.sparks.slice(0, 10).forEach((s) => lines.push(`- [${s.tag}] ${s.text} (${s.score || 0}/100)`));
    else lines.push(`- ${t('searchNoHits')}`);
    return lines.join('\n');
  }

  function openControlsSheet(preserveScroll = 0) {
    const hasLan = LIVE_HEALTH && LIVE_HEALTH.lan_url;
    const qrSvg = hasLan && window.CompassQR ? window.CompassQR.toSVG(LIVE_HEALTH.lan_url, 164) : '';

    openSheet(t('settingsTitle'), `
      <div>
        <div class="eyebrow" style="margin-bottom:6px;">${esc(t('langSection'))}</div>
        <div class="segmented" role="group" aria-label="Language switcher">
          ${I18N.LANGS.map((l) => `
            <button type="button" class="seg-btn" data-set-lang="${l.code}" aria-pressed="${PREFS.lang === l.code ? 'true' : 'false'}">${l.label}</button>
          `).join('')}
        </div>
      </div>

      <div>
        <div class="eyebrow" style="margin-bottom:6px;">${esc(t('workspaceSection'))}</div>
        <div class="segmented" role="group" aria-label="Workspace selector">
          <button type="button" class="seg-btn" data-set-ws="personal" aria-pressed="${PREFS.workspace === 'personal' ? 'true' : 'false'}">${esc(t('wsPersonal'))}</button>
          <button type="button" class="seg-btn" data-set-ws="demo" aria-pressed="${PREFS.workspace === 'demo' ? 'true' : 'false'}">${esc(t('wsDemo'))}</button>
        </div>
      </div>

      <div>
        <div class="eyebrow" style="margin-bottom:6px;">${esc(t('appearanceSection'))}</div>
        <div class="segmented" role="group" aria-label="Theme selector" style="margin-bottom:8px;">
          <button type="button" class="seg-btn" data-set-theme="dark" aria-pressed="${PREFS.theme === 'dark' ? 'true' : 'false'}">${esc(t('themeDark'))}</button>
          <button type="button" class="seg-btn" data-set-theme="light" aria-pressed="${PREFS.theme === 'light' ? 'true' : 'false'}">${esc(t('themeLight'))}</button>
        </div>
        <div class="segmented desktop-only-grid" role="group" aria-label="Layout selector" style="margin-bottom:8px;">
          <button type="button" class="seg-btn" data-set-layout="phone" aria-pressed="${PREFS.layout === 'phone' ? 'true' : 'false'}">${esc(t('layoutPhone'))}</button>
          <button type="button" class="seg-btn" data-set-layout="desk" aria-pressed="${PREFS.layout === 'desk' ? 'true' : 'false'}">${esc(t('layoutDesk'))}</button>
        </div>
        <div class="settings-group">
          <label class="setting-row" for="swIds">
            <span>${esc(t('idsLabel'))}</span>
            <button type="button" role="switch" class="ios-switch" id="swIds" aria-checked="${PREFS.showIds ? 'true' : 'false'}"></button>
          </label>
          <label class="setting-row" for="swShield">
            <span>${esc(t('shieldLabel'))}</span>
            <button type="button" role="switch" class="ios-switch" id="swShield" aria-checked="${PREFS.cleanP0Shield ? 'true' : 'false'}"></button>
          </label>
          <label class="setting-row" for="swSound">
            <span>${esc(t('soundLabel'))}</span>
            <button type="button" role="switch" class="ios-switch" id="swSound" aria-checked="${PREFS.sound ? 'true' : 'false'}"></button>
          </label>
        </div>
      </div>

      <div class="inset-box">
        <span class="inset-label">${esc(t('privatePackSection'))}</span>
        <p class="card-body" style="font-size:0.8rem;margin-bottom:8px;">${esc(DATA ? t('packLoadedSub') : t('packEmptySub'))}</p>
        <div class="row wrap">
          <button type="button" class="btn btn-primary btn-sm" id="btnImportPack">${esc(t('importPackBtn'))}</button>
          ${HAS_IMPORTED_PACK ? `<button type="button" class="btn btn-sm" style="color:var(--sem-drop);" id="btnWipePack">${esc(t('wipePackBtn'))}</button>` : ''}
        </div>
      </div>

      ${hasLan ? `
        <div class="inset-box" style="text-align:center;">
          <span class="inset-label">${esc(t('syncSection'))}</span>
          <div style="padding:8px;background:#fff;border-radius:14px;display:inline-flex;margin:6px 0;">${qrSvg}</div>
          <p class="card-body" style="font-size:0.8rem;">${esc(t('qrGuide'))}</p>
          <div class="row" style="justify-content:center;margin-top:8px;">
            <span class="pill pill-gold">PIN: ${esc(LIVE_HEALTH.pairing_pin)}</span>
            <button type="button" class="btn btn-sm" id="btnCopyLanUrl">${esc(t('copyUrl'))}</button>
          </div>
        </div>
      ` : ''}

      <div class="brief-actions">
        ${!IS_STANDALONE && LIVE_HEALTH && !isDemo() ? `<button type="button" class="btn btn-primary btn-sm" id="btnForceMacSync">${esc(t('syncNow'))}</button>` : ''}
        <button type="button" class="btn btn-sm" id="btnCopyMd">${esc(t('copyMd'))}</button>
        <button type="button" class="btn btn-sm" id="btnCopyJson">${esc(t('copyJson'))}</button>
        <button type="button" class="btn btn-sm" id="btnDownloadJson">${esc(t('downloadJson'))}</button>
        <button type="button" class="btn btn-sm" id="btnOpenPrivacy">${esc(t('privacyLink'))}</button>
      </div>
    `);

    const bodyEl = document.getElementById('sheetBody');
    if (preserveScroll && bodyEl) bodyEl.scrollTop = preserveScroll;

    document.querySelectorAll('[data-set-lang]').forEach((b) => {
      b.addEventListener('click', () => {
        const scrollTop = bodyEl ? bodyEl.scrollTop : 0;
        PREFS.lang = b.dataset.setLang;
        I18N.setLang(PREFS.lang);
        savePrefs();
        if (isDemo()) {
          // Refresh localized demo queue & index cleanly when switching language in Demo mode
          buildSearchIndex();
          buildQueueCards();
        }
        applyStaticI18n();
        renderRadarSamples();
        renderAll();
        openControlsSheet(scrollTop);
        showToast(I18N.getLangMeta().name);
      });
    });

    document.querySelectorAll('[data-set-ws]').forEach((b) => {
      b.addEventListener('click', () => {
        const nextWs = b.dataset.setWs;
        if (nextWs === 'personal' && !DATA) {
          document.getElementById('privatePackInput')?.click();
          return;
        }
        document.querySelectorAll('[data-set-ws]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
        switchWorkspace(nextWs);
      });
    });

    document.querySelectorAll('[data-set-theme]').forEach((b) => {
      b.addEventListener('click', () => {
        PREFS.theme = b.dataset.setTheme;
        savePrefs();
        applyAppearance();
        document.querySelectorAll('[data-set-theme]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
        if (UI.activeTab === 'atlas' && UI.atlasMode === 'models') renderAtlas();
      });
    });

    document.querySelectorAll('[data-set-layout]').forEach((b) => {
      b.addEventListener('click', () => {
        PREFS.layout = b.dataset.setLayout;
        savePrefs();
        applyAppearance();
        document.querySelectorAll('[data-set-layout]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
        renderDeskRail();
      });
    });

    document.getElementById('swIds').addEventListener('click', (e) => {
      PREFS.showIds = !PREFS.showIds;
      savePrefs();
      e.currentTarget.setAttribute('aria-checked', PREFS.showIds ? 'true' : 'false');
      renderAll();
    });
    document.getElementById('swShield').addEventListener('click', (e) => {
      PREFS.cleanP0Shield = !PREFS.cleanP0Shield;
      savePrefs();
      e.currentTarget.setAttribute('aria-checked', PREFS.cleanP0Shield ? 'true' : 'false');
      renderPeople();
    });
    document.getElementById('swSound').addEventListener('click', (e) => {
      PREFS.sound = !PREFS.sound;
      savePrefs();
      e.currentTarget.setAttribute('aria-checked', PREFS.sound ? 'true' : 'false');
      if (PREFS.sound) playClick(1400);
    });

    document.getElementById('btnImportPack')?.addEventListener('click', () => document.getElementById('privatePackInput')?.click());
    document.getElementById('btnWipePack')?.addEventListener('click', handleWipePrivatePack);
    document.getElementById('btnOpenPrivacy')?.addEventListener('click', () => {
      if (IS_STANDALONE) {
        openSheet(t('privacyTitle'), `<p class="card-body">${esc(t('privacySummary'))}</p>`);
      } else {
        window.open('./privacy.html', '_blank', 'noopener');
      }
    });
    document.getElementById('btnCopyLanUrl')?.addEventListener('click', () => copyText(LIVE_HEALTH.lan_url, t('pinCopied')));
    document.getElementById('btnForceMacSync')?.addEventListener('click', () => pushStateToMac(true));
    document.getElementById('btnCopyMd').addEventListener('click', () => copyText(buildExportMarkdown(), t('mdCopied')));
    document.getElementById('btnCopyJson').addEventListener('click', () => copyText(JSON.stringify(buildExportPayload(), null, 2), t('jsonCopied')));
    document.getElementById('btnDownloadJson').addEventListener('click', () => {
      const jsonStr = JSON.stringify(buildExportPayload(), null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `compass-${PREFS.workspace}-${nowCet().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  /* =========================================================================
     INSTANT SPOTLIGHT SEARCH (Synchronous iOS Keyboard Focus + Scoped Index)
     ========================================================================= */
  function openSpotlight() {
    const dlg = document.getElementById('spotlightDialog');
    const inp = document.getElementById('spotlightInput');
    inp.value = '';
    document.getElementById('spotlightStats').textContent = isDemo() ? t('searchEmptyDemo') : t('searchEmptyPersonal');
    document.getElementById('spotlightResults').innerHTML = '';
    dlg.returnValue = '';
    if (!dlg.open) dlg.showModal();
    // Synchronous focus inside user click gesture unlocks iOS Safari keyboard reliably
    inp.focus();
  }

  function renderSpotlightResults(rawQuery) {
    const q = foldUnicode(rawQuery.trim());
    const statsEl = document.getElementById('spotlightStats');
    const outEl = document.getElementById('spotlightResults');
    if (!q || !SEARCH_INDEX) {
      statsEl.textContent = isDemo() ? t('searchEmptyDemo') : t('searchEmptyPersonal');
      outEl.innerHTML = '';
      return;
    }
    const t0 = performance.now();
    const hits = searchIndex(SEARCH_INDEX, rawQuery);
    const dt = (performance.now() - t0).toFixed(1);
    statsEl.textContent = `${hits.length} ${t('hitsLabel')} · ${dt} ms`;

    outEl.innerHTML = hits.slice(0, 24).map((d) => `
      <button type="button" class="list-row" data-spot-kind="${esc(d.kind)}" data-spot-id="${esc(d.id)}">
        <div class="row-between">
          <span class="eyebrow eyebrow-gold">${esc(d.kind.toUpperCase())}${PREFS.showIds ? ' · ' + esc(d.id) : ''}</span>
          <span class="pill">${esc(d.badge || d.year || '')}</span>
        </div>
        <div style="font-size:0.9rem;font-weight:650;">${esc(d.title)}</div>
      </button>
    `).join('') || `<p class="muted">${esc(t('searchNoHits'))}</p>`;

    outEl.querySelectorAll('[data-spot-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.spotKind;
        const id = btn.dataset.spotId;
        document.getElementById('spotlightDialog').close();
        if (kind === 'idea') {
          const it = getActiveIdeas().find((x) => x.id === id);
          if (it) openIdeaModal(it);
        } else if (kind === 'person') {
          const p = getActivePeople().find((x) => x.id === id);
          if (p) openStakeholderBrief(p);
        } else if (kind === 'emergent') {
          const em = getActiveEmergent().find((x) => x.id === id);
          if (em) openEmergentModal(em);
        } else if (kind === 'paper') {
          const m = getActiveManuscripts().find((x) => x.id === id);
          if (m) openSheet(m.title, `<div class="meta-row"><span class="pill pill-gold">${esc(m.id)}</span><span class="pill">${esc(m.stage)}</span></div><p class="card-body">${esc(m.venue || '')}</p>`);
        } else if (kind === 'model') {
          UI.atlasModelFilter = id;
          UI.atlasDomainFilter = 'ALL';
          UI.atlasMode = 'ideas';
          syncAtlasSegButtons();
          switchTab('atlas');
        }
      });
    });
  }

  /* =========================================================================
     TAB 1: TRIAGE (QUEUE, BLIND A/B, REDLINE, LOG)
     ========================================================================= */
  function buildQueueCards() {
    let cards = [];
    if (isDemo()) {
      cards = I18N.getDemo().queue.slice();
    } else if (UI.queueSource === 'curated') {
      cards = DATA.triage_queue.slice();
      for (const cid of STATE.custom_queue_ids || []) {
        const idea = DATA.ideas.find((x) => x.id === cid);
        if (idea && !cards.some((c) => c.ref_id === idea.id)) cards.unshift(ideaToTriageCard(idea, 'Atlas Queue'));
      }
    } else if (UI.queueSource === 'unbuilt_t1') {
      cards = DATA.ideas
        .filter((x) => (x.tier === 'Tier_1_Top_Priority' || x.tier === 'Tier_1_Build_Winner') && !x.status.toLowerCase().includes('built'))
        .slice(0, 30)
        .map((x) => ideaToTriageCard(x, t('srcUnbuilt')));
    } else if (UI.queueSource === 'three_step') {
      cards = DATA.ideas
        .filter((x) => x.three_step && x.status.toLowerCase().includes('dormant'))
        .slice(0, 30)
        .map((x) => ideaToTriageCard(x, t('srcThreeStep')));
    } else if (UI.queueSource === 'm04_novelty') {
      cards = DATA.ideas
        .filter((x) => x.model_id === 'M04' || (x.novelty !== null && x.novelty >= 0.08))
        .sort((a, b) => (b.novelty || 0) - (a.novelty || 0))
        .slice(0, 30)
        .map((x) => ideaToTriageCard(x, t('srcNovelty')));
    } else {
      cards = DATA.ideas.slice(0, 40).map((x) => ideaToTriageCard(x, `${x.year}`));
    }

    const active = [];
    const deferred = [];
    for (const c of cards) {
      const v = STATE.verdicts[c.card_id];
      if (!v) active.push(c);
      else if (v.action === 'defer') deferred.push({ card: c, t: v.deferred_at || 0 });
    }
    deferred.sort((a, b) => a.t - b.t);
    UI.queueCards = active.concat(deferred.map((x) => x.card));
    updateTriageBadge();
  }

  function ideaToTriageCard(idea, kind) {
    return {
      card_id: `IDEA-${idea.id}`,
      kind,
      ref_id: idea.id,
      deadline: String(idea.year || 'Archive'),
      title: idea.title,
      lead_win: idea.mechanism || '',
      decision_prompt: `${idea.status}`,
      model_ids: [idea.model_id, ...(idea.secondary_models || [])].filter(Boolean),
      three_step: idea.three_step,
      horizon: idea.domain,
      tier: idea.tier,
      quote: idea.quote,
      e5_novelty: idea.novelty,
      redline_sample: idea.mechanism || idea.title,
    };
  }

  function updateTriageBadge() {
    const b = document.getElementById('triageBadge');
    if (!b) return;
    b.textContent = String(UI.queueCards.length);
    b.style.display = UI.queueCards.length > 0 ? 'inline-flex' : 'none';
  }

  function openTriageToolsSheet() {
    const verdictCount = Object.keys(STATE.verdicts || {}).length;
    openSheet(t('triageTools'), `
      <div class="list-stack">
        <button type="button" class="tool-tile" data-pick-tool="arena">
          <div>
            <div style="font-size:0.94rem;font-weight:700;">${esc(t('segArena'))}</div>
            <div class="muted">${esc(t('arenaEyebrow'))}</div>
          </div>
          <span class="muted">›</span>
        </button>
        <button type="button" class="tool-tile" data-pick-tool="redline">
          <div>
            <div style="font-size:0.94rem;font-weight:700;">${esc(t('segRedline'))}</div>
            <div class="muted">${esc(t('redlineEyebrow'))}</div>
          </div>
          <span class="muted">›</span>
        </button>
        <button type="button" class="tool-tile" data-pick-tool="log">
          <div>
            <div style="font-size:0.94rem;font-weight:700;">${esc(t('segLog'))} (${verdictCount})</div>
            <div class="muted">${esc(t('logTitle'))}</div>
          </div>
          <span class="muted">›</span>
        </button>
      </div>
    `);
    document.querySelectorAll('[data-pick-tool]').forEach((b) => {
      b.addEventListener('click', () => {
        UI.triageMode = b.dataset.pickTool;
        document.getElementById('sheetDialog').close();
        renderTriage();
      });
    });
  }

  function renderTriage() {
    renderFocusRing();
    renderDeskRail();
    const root = document.getElementById('triageContent');
    if (!root) return;
    if (UI.triageMode === 'swipe') {
      renderSwipeDeck(root);
      return;
    }
    const backBar = `
      <div class="triage-util-bar">
        <button type="button" class="util-pill" id="btnBackToQueue">← ${esc(t('backToQueue'))}</button>
        <button type="button" class="util-pill" id="btnOpenTriageTools">${esc(t('triageTools'))} ▾</button>
      </div>
      <div id="triageSubBody" class="list-stack"></div>
    `;
    root.innerHTML = backBar;
    document.getElementById('btnBackToQueue').addEventListener('click', () => { UI.triageMode = 'swipe'; renderTriage(); });
    document.getElementById('btnOpenTriageTools').addEventListener('click', openTriageToolsSheet);
    const subRoot = document.getElementById('triageSubBody');
    if (UI.triageMode === 'arena') renderBlindArena(subRoot);
    else if (UI.triageMode === 'redline') renderRedlineCue(subRoot);
    else renderVerdictLog(subRoot);
  }

  function renderSwipeDeck(root) {
    const sources = [
      ['curated', t('srcCurated')],
      ['unbuilt_t1', t('srcUnbuilt')],
      ['three_step', t('srcThreeStep')],
      ['m04_novelty', t('srcNovelty')],
      ['all', t('srcArchive')],
    ];
    const currentSrcLabel = (sources.find(([k]) => k === UI.queueSource) || sources[0])[1];
    const top = UI.queueCards[0];
    const next = UI.queueCards[1];

    root.innerHTML = `
      <div class="triage-util-bar">
        ${!isDemo() ? `
          <button type="button" class="util-pill" id="btnToggleStreamFilter" aria-expanded="${UI.queueFilterOpen ? 'true' : 'false'}">
            <span>${esc(currentSrcLabel)}</span><span style="opacity:0.65;">▾</span>
          </button>
        ` : `<span class="eyebrow eyebrow-gold" style="padding-left:4px;">${esc(t('segSwipe'))}</span>`}
        <button type="button" class="util-pill" id="btnOpenTriageTools">
          <span>${esc(t('triageTools'))}</span><span style="opacity:0.65;">▾</span>
        </button>
      </div>

      ${!isDemo() && UI.queueFilterOpen ? `
        <div class="chip-scroller" role="group" aria-label="Queue filter">
          ${sources.map(([k, lbl]) => `
            <button type="button" class="chip" data-qsrc="${k}" aria-pressed="${UI.queueSource === k ? 'true' : 'false'}">${esc(lbl)}</button>
          `).join('')}
        </div>
      ` : ''}

      ${top ? `
        <div class="deck-stage" id="deckStage">
          ${next ? '<div class="swipe-card-back" aria-hidden="true"></div>' : ''}
          <article class="swipe-card" id="activeSwipeCard">
            <span class="swipe-stamp stamp-promote" id="stampPromote">${esc(t('stampPromote'))}</span>
            <span class="swipe-stamp stamp-park" id="stampPark">${esc(t('stampPark'))}</span>
            <span class="swipe-stamp stamp-defer" id="stampDefer">${esc(t('stampDefer'))}</span>

            <div class="row-between">
              <span class="eyebrow eyebrow-gold">${esc(top.kind)}</span>
              <span class="pill">${PREFS.showIds ? esc(top.ref_id) + ' · ' : ''}${esc(top.deadline)}</span>
            </div>

            <h2 class="serif-title" style="font-size:1.24rem;">${esc(top.title)}</h2>

            <div class="inset-box is-win">
              <span class="inset-label">${esc(t('leadWinLabel'))}</span>
              ${esc(top.lead_win)}
            </div>

            <p class="card-body">${esc(top.decision_prompt)}</p>

            <div class="meta-row">
              ${PREFS.showIds ? (top.model_ids || []).map((m) => `<span class="pill">${esc(m)}</span>`).join('') : ''}
              ${top.three_step ? `<span class="pill pill-keep">${esc(t('chip3Step'))}</span>` : ''}
              <span class="pill">${esc(top.horizon || '')}</span>
            </div>

            <div class="row-between" style="padding-top:6px;border-top:1px solid var(--border-hairline);">
              <span class="muted mono">${UI.queueCards.length} ${esc(t('cardsLeft'))}</span>
              <div class="row">
                ${UI.undoStack.length ? `<button type="button" class="btn btn-sm" id="btnUndoSwipe">${esc(t('undoLast'))}</button>` : ''}
                <button type="button" class="btn btn-sm" id="btnCardRedline">${esc(t('redlineBtn'))}</button>
                <button type="button" class="btn btn-sm" id="btnCardInspect">${esc(t('detailsBtn'))}</button>
              </div>
            </div>
          </article>
        </div>

        <div class="action-bar">
          <button type="button" class="act-btn act-park" id="actPark"><span>✕</span><span>${esc(t('actPark'))}</span></button>
          <button type="button" class="act-btn act-defer" id="actDefer"><span>↑</span><span>${esc(t('actDefer'))}</span></button>
          <button type="button" class="act-btn act-note" id="actNote"><span>✎</span><span>${esc(t('actNote'))}</span></button>
          <button type="button" class="act-btn act-promote" id="actPromote"><span>✓</span><span>${esc(t('actPromote'))}</span></button>
        </div>
      ` : `
        <div class="surface-card" style="text-align:center;padding:28px 18px;">
          <div class="eyebrow eyebrow-gold">Compass</div>
          <h2 class="serif-title">${esc(t('queueClearTitle'))}</h2>
          <p class="card-body">${esc(t('queueClearSub'))}</p>
          <div class="row" style="justify-content:center;margin-top:8px;">
            <button type="button" class="btn btn-primary btn-sm" id="btnResetDeck">${esc(t('reloadQueue'))}</button>
            <button type="button" class="btn btn-sm" id="btnJumpExport">${esc(t('exportBrief'))}</button>
          </div>
        </div>
      `}
    `;

    document.getElementById('btnToggleStreamFilter')?.addEventListener('click', () => {
      UI.queueFilterOpen = !UI.queueFilterOpen;
      renderTriage();
    });
    document.getElementById('btnOpenTriageTools')?.addEventListener('click', openTriageToolsSheet);

    root.querySelectorAll('[data-qsrc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        UI.queueSource = btn.dataset.qsrc;
        UI.queueFilterOpen = false;
        buildQueueCards();
        renderTriage();
      });
    });

    if (top) {
      wireSwipeGesture(document.getElementById('activeSwipeCard'));
      document.getElementById('actPark').addEventListener('click', () => handleSwipeVerdict('park'));
      document.getElementById('actDefer').addEventListener('click', () => handleSwipeVerdict('defer'));
      document.getElementById('actPromote').addEventListener('click', () => handleSwipeVerdict('promote'));
      document.getElementById('actNote').addEventListener('click', () => openNoteForCard(top));
      document.getElementById('btnCardInspect').addEventListener('click', () => openCardDetail(top));
      document.getElementById('btnCardRedline').addEventListener('click', () => {
        initRedlineFromCard(top);
        UI.triageMode = 'redline';
        document.querySelectorAll('[data-triage-mode]').forEach((b) =>
          b.setAttribute('aria-pressed', b.dataset.triageMode === 'redline' ? 'true' : 'false')
        );
        renderTriage();
      });
      document.getElementById('btnUndoSwipe')?.addEventListener('click', undoLastSwipe);
    } else {
      document.getElementById('btnResetDeck')?.addEventListener('click', () => {
        const list = isDemo() ? I18N.getDemo().queue : DATA.triage_queue;
        for (const c of list) delete STATE.verdicts[c.card_id];
        UI.queueSource = 'curated';
        persistState();
        buildQueueCards();
        renderTriage();
      });
      document.getElementById('btnJumpExport')?.addEventListener('click', () => openControlsSheet());
    }
  }

  /* Swipe Gesture with Horizontal/Upward Axis Lock (Lets vertical page scroll flow freely!) */
  function wireSwipeGesture(card) {
    if (!card) return;
    let startX = 0, startY = 0, dx = 0, dy = 0, tracking = false, axis = null;
    const pStamp = document.getElementById('stampPromote');
    const kStamp = document.getElementById('stampPark');
    const dStamp = document.getElementById('stampDefer');

    const resetCard = () => {
      card.style.transform = '';
      if (pStamp) pStamp.style.opacity = '0';
      if (kStamp) kStamp.style.opacity = '0';
      if (dStamp) dStamp.style.opacity = '0';
    };

    card.addEventListener('pointerdown', (e) => {
      if (UI.isCommitting || e.target.closest('button')) return;
      tracking = true;
      axis = null;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0; dy = 0;
    });

    card.addEventListener('pointermove', (e) => {
      if (!tracking) return;
      dx = e.clientX - startX;
      dy = e.clientY - startY;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);

      if (!axis) {
        if (adx < 10 && ady < 10) return;
        if (adx > ady * 1.1) {
          axis = 'x';
          card.classList.add('is-dragging');
          card.setPointerCapture(e.pointerId);
        } else if (dy < -16 && adx < 24) {
          axis = 'up';
          card.classList.add('is-dragging');
          card.setPointerCapture(e.pointerId);
        } else {
          // Downward vertical scroll: yield cleanly to browser scroll
          tracking = false;
          return;
        }
      }

      if (axis === 'x') {
        card.style.transform = `translate3d(${dx}px, ${dy * 0.25}px, 0) rotate(${(dx * 0.04).toFixed(2)}deg)`;
        if (pStamp) pStamp.style.opacity = String(Math.max(0, Math.min(1, (dx - 24) / 68)));
        if (kStamp) kStamp.style.opacity = String(Math.max(0, Math.min(1, (-dx - 24) / 68)));
        if (dStamp) dStamp.style.opacity = '0';
      } else if (axis === 'up') {
        card.style.transform = `translate3d(${dx * 0.25}px, ${Math.min(0, dy)}px, 0)`;
        if (dStamp) dStamp.style.opacity = String(Math.max(0, Math.min(1, (-dy - 28) / 62)));
      }
    });

    const finishDrag = () => {
      if (!tracking) return;
      tracking = false;
      card.classList.remove('is-dragging');
      const top = UI.queueCards[0];
      if (axis === 'x' && dx > 86) {
        const slots = getActiveSlots();
        const needsGate = top && slots.findIndex((s) => s.ref_id === 'OPEN') === -1 && !slots.some((s) => s.ref_id === top.ref_id);
        if (needsGate) {
          resetCard();
          openFocusGateSheet(top, '');
        } else {
          animateAndCommit(card, 'promote', 420, 20, 14);
        }
      } else if (axis === 'x' && dx < -86) {
        animateAndCommit(card, 'park', -420, 20, -14);
      } else if (axis === 'up' && dy < -86) {
        animateAndCommit(card, 'defer', 0, -340, 0);
      } else {
        resetCard();
      }
      axis = null;
    };

    card.addEventListener('pointerup', finishDrag);
    card.addEventListener('pointercancel', finishDrag);
  }

  function animateAndCommit(card, action, tx, ty, rot) {
    if (UI.isCommitting) return;
    UI.isCommitting = true;
    card.style.transform = `translate3d(${tx}px, ${ty}px, 0) rotate(${rot}deg)`;
    card.style.opacity = '0';
    setTimeout(() => {
      UI.isCommitting = false;
      handleSwipeVerdict(action);
    }, 155);
  }

  function handleSwipeVerdict(action, note = '') {
    if (UI.isCommitting) return;
    const top = UI.queueCards[0];
    if (!top) return;
    const prevSlots = STATE.ship_cap_3.map((s) => ({ ...s }));
    if (action === 'promote') {
      const openIdx = STATE.ship_cap_3.findIndex((s) => s.ref_id === 'OPEN');
      const already = STATE.ship_cap_3.some((s) => s.ref_id === top.ref_id);
      if (openIdx === -1 && !already) {
        openFocusGateSheet(top, note);
        return;
      }
      if (openIdx !== -1 && !already) {
        STATE.ship_cap_3[openIdx] = {
          slot: openIdx + 1, id: `SHIP-0${openIdx + 1}`, ref_id: top.ref_id,
          title: top.title, deadline: top.deadline || 'Active',
          coauthors: 'Committed from Queue', status: top.lead_win,
        };
      }
    }
    commitVerdict(top, action, note, prevSlots);
  }

  function openFocusGateSheet(card, note) {
    const prevSlots = STATE.ship_cap_3.map((s) => ({ ...s }));
    const slots = getActiveSlots();
    openSheet(t('focusSheetTitle'), `
      <p class="card-body">${esc(t('focusReplacePrompt'))}</p>
      <div class="list-stack">
        ${slots.map((s, idx) => `
          <button type="button" class="list-row" data-swap-slot="${idx}">
            <div class="row-between">
              <span class="pill pill-gold">${esc(t('replaceSlot'))} ${idx + 1}</span>
              <span class="muted mono">${esc(s.deadline)}</span>
            </div>
            <strong style="font-size:0.88rem;">${esc(s.title)}</strong>
          </button>
        `).join('')}
      </div>
      <div class="brief-actions">
        <button type="button" class="btn btn-sm" id="btnTagPaperQ">${esc(t('tagPaperQueue'))}</button>
        <button type="button" class="btn btn-sm" id="btnTagDisp">${esc(t('tagDisposable'))}</button>
      </div>
    `);
    document.querySelectorAll('[data-swap-slot]').forEach((b) => {
      b.addEventListener('click', () => {
        const idx = Number(b.dataset.swapSlot);
        STATE.ship_cap_3[idx] = {
          slot: idx + 1, id: `SHIP-0${idx + 1}`, ref_id: card.ref_id,
          title: card.title, deadline: card.deadline || 'Active',
          coauthors: 'Focus swap', status: card.lead_win,
        };
        document.getElementById('sheetDialog').close();
        commitVerdict(card, 'commit_slot_' + (idx + 1), note, prevSlots);
      });
    });
    document.getElementById('btnTagPaperQ').addEventListener('click', () => {
      document.getElementById('sheetDialog').close();
      commitVerdict(card, 'paper_queue', note, prevSlots);
    });
    document.getElementById('btnTagDisp').addEventListener('click', () => {
      document.getElementById('sheetDialog').close();
      commitVerdict(card, 'think_disposable', note, prevSlots);
    });
  }

  function commitVerdict(card, action, note = '', prevSlots = null) {
    UI.undoStack.push({
      card_id: card.card_id,
      prev: STATE.verdicts[card.card_id] || null,
      prevSlots: prevSlots || STATE.ship_cap_3.map((s) => ({ ...s })),
    });
    STATE.verdicts[card.card_id] = {
      ref_id: card.ref_id,
      title: card.title,
      action,
      note,
      ts: nowCet(),
      deferred_at: action === 'defer' ? Date.now() : null,
    };
    persistState();
    buildQueueCards();
    renderTriage();
    playClick(action.startsWith('promote') || action.startsWith('commit') ? 1480 : 880);
    showToast(`${action.replace(/_/g, ' ').toUpperCase()}`);
  }

  function undoLastSwipe() {
    const last = UI.undoStack.pop();
    if (!last) return;
    if (last.prev) STATE.verdicts[last.card_id] = last.prev;
    else delete STATE.verdicts[last.card_id];
    if (last.prevSlots) STATE.ship_cap_3 = last.prevSlots;
    persistState();
    buildQueueCards();
    renderTriage();
    showToast(t('undoLast'));
  }

  function openNoteForCard(card) {
    openSheet(card.title.slice(0, 34), `
      <textarea class="field" id="cardNoteInput" rows="3" placeholder="${esc(t('notePlaceholder'))}"></textarea>
      <div class="brief-actions">
        <button type="button" class="btn btn-primary btn-sm" id="btnNotePromote">${esc(t('actPromote'))}</button>
        <button type="button" class="btn btn-sm" id="btnNoteDefer">${esc(t('actDefer'))}</button>
        <button type="button" class="btn btn-sm" style="color:var(--sem-drop);grid-column:span 2;" id="btnNotePark">${esc(t('actPark'))}</button>
      </div>
    `);
    const ta = document.getElementById('cardNoteInput');
    ta.focus();
    document.getElementById('btnNotePromote').addEventListener('click', () => { const v = ta.value.trim(); document.getElementById('sheetDialog').close(); handleSwipeVerdict('promote', v); });
    document.getElementById('btnNoteDefer').addEventListener('click', () => { const v = ta.value.trim(); document.getElementById('sheetDialog').close(); handleSwipeVerdict('defer', v); });
    document.getElementById('btnNotePark').addEventListener('click', () => { const v = ta.value.trim(); document.getElementById('sheetDialog').close(); handleSwipeVerdict('park', v); });
  }

  function openCardDetail(card) {
    const idea = getActiveIdeas().find((x) => x.id === card.ref_id);
    const paper = getActiveManuscripts().find((x) => x.id === card.ref_id);
    openSheet(PREFS.showIds ? `${card.ref_id}` : card.kind, `
      <h3 class="serif-title">${esc(card.title)}</h3>
      <div class="meta-row">
        <span class="pill pill-gold">${esc(card.kind)}</span>
        ${card.three_step ? `<span class="pill pill-keep">${esc(t('chip3Step'))}</span>` : ''}
        ${PREFS.showIds ? (card.model_ids || []).map((m) => `<span class="pill">${esc(m)}</span>`).join('') : ''}
      </div>
      <p class="card-body">${esc(card.lead_win)}</p>
      ${idea && idea.quote ? `<details open><summary>${esc(t('verbatimQuote'))} (${esc(idea.date || idea.year)})</summary><p class="card-body" style="font-style:italic;">"${esc(idea.quote)}"</p></details>` : ''}
      ${idea ? `
        <div class="kpi-grid">
          <div class="kpi"><span class="kpi-val">${idea.novelty === null ? 'NULL' : idea.novelty.toFixed(4)}</span><span class="kpi-lbl">${idea.novelty === null ? esc(t('wave4Unbenchmarked')) : esc(t('archiveNovelty'))}</span></div>
          <div class="kpi"><span class="kpi-val">${idea.e5_cos === null ? 'NULL' : idea.e5_cos.toFixed(4)}</span><span class="kpi-lbl">${idea.e5_cos === null ? esc(t('zeroCoercion')) : esc(t('cosineAnchor'))}</span></div>
        </div>
      ` : ''}
      ${paper ? `<p class="card-body">${esc(paper.stage)} · ${esc(paper.venue)}</p>` : ''}
    `);
  }

  /* --- BLIND A/B ARENA (Workspace-Scoped!) --- */
  function pickArenaPair() {
    const pool = getActiveArenaPool();
    if (pool.length < 2) return null;
    const i = Math.floor(Math.random() * pool.length);
    let j = Math.floor(Math.random() * (pool.length - 1));
    if (j >= i) j++;
    return Math.random() < 0.5 ? [pool[i], pool[j]] : [pool[j], pool[i]];
  }

  function renderBlindArena(root) {
    const pool = getActiveArenaPool();
    if (!UI.arenaPair || !pool.some((x) => x.id === UI.arenaPair[0].id)) UI.arenaPair = pickArenaPair();
    const [topItem, botItem] = UI.arenaPair || [];
    if (!topItem || !botItem) return;
    const bias = STATE.arena_bias;
    const total = bias.top + bias.bottom;
    const botPct = total ? Math.round((bias.bottom / total) * 100) : 50;
    const biasAlert = total >= 6 && Math.abs(botPct - 50) >= 20;

    const topRanked = pool.slice()
      .sort((a, b) => (STATE.arena_elo[b.id] || 1500) - (STATE.arena_elo[a.id] || 1500))
      .slice(0, 5);

    root.innerHTML = `
      <div class="surface-card" style="padding:12px;">
        <div class="row-between">
          <span class="mono muted" style="font-size:0.74rem;">${esc(t('arenaBiasLabel'))}: ${bias.top} / ${bias.bottom} (${total ? botPct + '% B' : '0'})</span>
          <button type="button" class="btn btn-sm" id="btnToggleBlind">${esc(UI.arenaBlind ? t('arenaBlindOn') : t('arenaBlindOff'))}</button>
        </div>
        ${biasAlert ? `<div class="inset-box is-warn"><span class="inset-label">${esc(t('biasAlertLabel'))}</span>${esc(t('arenaBiasAlert'))}</div>` : ''}
      </div>

      <div class="surface-card">
        <div class="row-between">
          <div>
            <div class="eyebrow eyebrow-gold">${esc(t('arenaEyebrow'))}</div>
            <h2 class="serif-title">${esc(t('arenaTitle'))}</h2>
          </div>
          <button type="button" class="btn btn-sm" id="btnSkipPair">${esc(t('arenaSkip'))}</button>
        </div>
        <div class="arena-pair">
          <button type="button" class="arena-card" id="btnPickTop">
            <div class="row-between">
              <span class="pill pill-gold">${esc(t('arenaOptA'))}</span>
              <span class="muted mono" style="font-size:0.7rem;">${UI.arenaBlind ? esc(t('arenaHidden')) : `${esc(topItem.id)} · ${Math.round(STATE.arena_elo[topItem.id] || 1500)}`}</span>
            </div>
            <strong style="font-size:0.95rem;line-height:1.3;">${esc(topItem.title)}</strong>
            <p class="card-body">${esc(topItem.mechanism)}</p>
          </button>

          <button type="button" class="arena-card" id="btnPickBottom">
            <div class="row-between">
              <span class="pill pill-verify">${esc(t('arenaOptB'))}</span>
              <span class="muted mono" style="font-size:0.7rem;">${UI.arenaBlind ? esc(t('arenaHidden')) : `${esc(botItem.id)} · ${Math.round(STATE.arena_elo[botItem.id] || 1500)}`}</span>
            </div>
            <strong style="font-size:0.95rem;line-height:1.3;">${esc(botItem.title)}</strong>
            <p class="card-body">${esc(botItem.mechanism)}</p>
          </button>
        </div>
      </div>

      <div class="surface-card">
        <div class="eyebrow">${esc(t('arenaBoardTitle'))}</div>
        <div class="list-stack">
          ${topRanked.map((it, idx) => `
            <div class="row-between" style="padding:5px 0;border-bottom:1px solid var(--border-hairline);">
              <div style="min-width:0;">
                <span class="mono" style="color:var(--accent-gold);font-weight:700;font-size:0.76rem;">#${idx + 1}${PREFS.showIds ? ' ' + esc(it.id) : ''}</span>
                <div style="font-size:0.85rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.title)}</div>
              </div>
              <span class="pill">${Math.round(STATE.arena_elo[it.id] || 1500)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    document.getElementById('btnToggleBlind').addEventListener('click', () => { UI.arenaBlind = !UI.arenaBlind; renderTriage(); });
    document.getElementById('btnSkipPair').addEventListener('click', () => { UI.arenaPair = pickArenaPair(); renderTriage(); });
    document.getElementById('btnPickTop').addEventListener('click', () => voteArena(topItem, botItem, 'top'));
    document.getElementById('btnPickBottom').addEventListener('click', () => voteArena(botItem, topItem, 'bottom'));
  }

  function voteArena(winner, loser, pos) {
    const rw = STATE.arena_elo[winner.id] || 1500;
    const rl = STATE.arena_elo[loser.id] || 1500;
    const [nw, nl] = computeElo(rw, rl);
    STATE.arena_elo[winner.id] = nw;
    STATE.arena_elo[loser.id] = nl;
    STATE.arena_bias[pos] = (STATE.arena_bias[pos] || 0) + 1;
    STATE.arena_history.unshift({ winner: winner.id, loser: loser.id, pos, ts: nowCet() });
    STATE.arena_history = STATE.arena_history.slice(0, 60);
    persistState();
    playClick(1360);
    showToast(`Elo ${STATE.arena_elo[winner.id]}`);
    UI.arenaPair = pickArenaPair();
    renderTriage();
  }

  /* --- REDLINE CUE --- */
  function initRedlineFromCard(card) {
    if (!card) return;
    UI.redlineRefId = card.ref_id || 'CUSTOM';
    UI.redlineText = card.redline_sample || card.lead_win || '';
    UI.redlineTags = {};
    UI.redlineNotes = {};
  }

  function splitSentences(text) {
    return text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  }

  function compileSteeringPacket() {
    const sents = splitSentences(UI.redlineText);
    const tagged = [];
    sents.forEach((s, idx) => {
      const tag = UI.redlineTags[idx];
      if (tag) {
        const noteAttr = UI.redlineNotes[idx] ? ` note="${xmlEsc(UI.redlineNotes[idx])}"` : '';
        tagged.push(`  <item priority="${tagged.length + 1}" tag="${xmlEsc(tag)}"${noteAttr}>${xmlEsc(s)}</item>`);
      }
    });
    return `<steering_packet ref="${xmlEsc(UI.redlineRefId)}" compiled="${xmlEsc(nowCet())}">\n${tagged.length ? tagged.join('\n') : '  <!-- Tap sentences above to tag KEEP / FIX / VERIFY / DROP / CARRY -->'}\n</steering_packet>`;
  }

  function renderRedlineCue(root) {
    const sents = splitSentences(UI.redlineText);
    const packet = compileSteeringPacket();
    const taggedCount = Object.values(UI.redlineTags).filter(Boolean).length;

    root.innerHTML = `
      <div class="surface-card">
        <div class="row-between">
          <div>
            <div class="eyebrow eyebrow-gold">${esc(t('redlineEyebrow'))}</div>
            <h2 class="serif-title">${esc(t('redlineTitle'))}</h2>
          </div>
          <button type="button" class="btn btn-sm" id="btnPasteCustom">${esc(t('redlinePaste'))}</button>
        </div>
        <p class="muted">${esc(t('redlineSub'))}</p>
        <div class="list-stack">
          ${sents.map((s, idx) => {
            const tag = UI.redlineTags[idx] || '';
            const note = UI.redlineNotes[idx] || '';
            return `
              <div class="redline-sent" data-tag="${esc(tag)}">
                <div class="row-between">
                  <button type="button" class="pill ${tag ? 'pill-' + (tag === 'CARRY' ? 'gold' : tag.toLowerCase()) : ''}" data-sent-cycle="${idx}">${tag || esc(t('untagged'))}</button>
                  <button type="button" class="btn btn-sm" data-sent-note="${idx}">${esc(note ? t('redlineEditDirective') : t('redlineDirective'))}</button>
                </div>
                <button type="button" class="redline-main-btn" data-sent-cycle="${idx}">${esc(s)}</button>
                ${note ? `<div class="muted mono" style="color:var(--accent-gold);">${esc(note)}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
        <div class="code-box">${esc(packet)}</div>
        <div class="row-between wrap">
          <span class="muted mono">${taggedCount} ${esc(t('spansLabel'))}</span>
          <div class="row">
            <button type="button" class="btn btn-sm" id="btnSaveRedline">${esc(t('redlineSave'))}</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnCopyRedline">${esc(t('redlineCopy'))}</button>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-sent-cycle]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.dataset.sentCycle);
        const cur = UI.redlineTags[idx] || '';
        const next = REDLINE_CYCLE[(REDLINE_CYCLE.indexOf(cur) + 1) % REDLINE_CYCLE.length];
        if (next) UI.redlineTags[idx] = next;
        else delete UI.redlineTags[idx];
        playClick(1100);
        renderTriage();
      });
    });

    root.querySelectorAll('[data-sent-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.sentNote);
        openSheet(`${t('sentenceLabel')} ${idx + 1}`, `
          <p class="card-body">${esc(sents[idx] || '')}</p>
          <input type="text" class="field" id="redlineNoteField" value="${esc(UI.redlineNotes[idx] || '')}" placeholder="${esc(t('directivePlaceholder'))}">
          <div class="row-between">
            <button type="button" class="btn btn-sm" id="btnClearRedlineNote">${esc(t('resetBtn'))}</button>
            <button type="button" class="btn btn-primary btn-sm" id="btnSaveRedlineNote">${esc(t('saveSlot'))}</button>
          </div>
        `);
        document.getElementById('redlineNoteField').focus();
        document.getElementById('btnClearRedlineNote').addEventListener('click', () => { delete UI.redlineNotes[idx]; document.getElementById('sheetDialog').close(); renderTriage(); });
        document.getElementById('btnSaveRedlineNote').addEventListener('click', () => {
          const val = document.getElementById('redlineNoteField').value.trim();
          if (val) { UI.redlineNotes[idx] = val; if (!UI.redlineTags[idx]) UI.redlineTags[idx] = 'FIX'; }
          else delete UI.redlineNotes[idx];
          document.getElementById('sheetDialog').close();
          renderTriage();
        });
      });
    });

    document.getElementById('btnPasteCustom').addEventListener('click', () => {
      openSheet(t('redlinePaste'), `
        <textarea class="field" id="customRedlineArea" rows="6">${esc(UI.redlineText)}</textarea>
        <button type="button" class="btn btn-primary" id="btnApplyRedlineText">${esc(t('saveSlot'))}</button>
      `);
      document.getElementById('btnApplyRedlineText').addEventListener('click', () => {
        const txt = document.getElementById('customRedlineArea').value.trim();
        if (txt) {
          UI.redlineRefId = 'CUSTOM'; UI.redlineText = txt; UI.redlineTags = {}; UI.redlineNotes = {};
          document.getElementById('sheetDialog').close(); renderTriage();
        }
      });
    });

    document.getElementById('btnCopyRedline').addEventListener('click', () => copyText(packet, t('xmlCopied')));
    document.getElementById('btnSaveRedline').addEventListener('click', () => {
      STATE.redlines.unshift({ ref_id: UI.redlineRefId, ts: nowCet(), summary: `${taggedCount} ${t('spansLabel')}`, packet });
      STATE.redlines = STATE.redlines.slice(0, 30);
      persistState();
      showToast(t('packetSaved'));
    });
  }

  function renderVerdictLog(root) {
    const entries = Object.entries(STATE.verdicts).reverse();
    root.innerHTML = `
      <div class="surface-card">
        <div class="row-between">
          <div>
            <div class="eyebrow">${esc(t('logTitle'))}</div>
            <h2 class="serif-title">${entries.length}</h2>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btnOpenLogExport">${esc(t('exportBrief'))}</button>
        </div>
        ${entries.length ? entries.map(([, v]) => `
          <div style="padding:8px 0;border-bottom:1px solid var(--border-hairline);">
            <div class="row-between">
              <span class="mono muted" style="font-size:0.72rem;">${esc(v.ts)}</span>
              <span class="pill ${v.action.startsWith('promote') || v.action.startsWith('commit') ? 'pill-keep' : (v.action === 'park' ? 'pill-drop' : 'pill-fix')}">${esc(v.action.toUpperCase())}</span>
            </div>
            <div style="font-size:0.89rem;font-weight:650;margin-top:3px;">${esc(v.title)}</div>
            ${v.note ? `<div class="muted">${esc(v.note)}</div>` : ''}
          </div>
        `).join('') : `<p class="card-body">${esc(t('logEmpty'))}</p>`}
      </div>
    `;
    document.getElementById('btnOpenLogExport').addEventListener('click', () => openControlsSheet());
  }

  /* =========================================================================
     TAB 2: RADAR (SUB-2MS UNICODE INVERTED SCAN + ANIMATED SWISS DIAL)
     ========================================================================= */
  function renderRadarSamples() {
    const wrap = document.getElementById('radarSamples');
    if (!wrap) return;
    const samples = I18N.getSampleSparks(PREFS.workspace);
    wrap.innerHTML = samples.map((s, idx) =>
      `<button type="button" class="chip" data-sample-spark="${idx}">${esc(s.label)}</button>`
    ).join('');
    wrap.querySelectorAll('[data-sample-spark]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const currentSamples = I18N.getSampleSparks(PREFS.workspace);
        const item = currentSamples[Number(btn.dataset.sampleSpark)];
        if (item) {
          document.getElementById('radarInput').value = item.text;
          runRadarScan();
        }
      });
    });
  }

  function runRadarScan() {
    const input = document.getElementById('radarInput').value.trim();
    if (input.length < 6) { showToast(t('radarShortMsg')); return; }

    const t0 = performance.now();
    const res = evaluateSpark(SEARCH_INDEX, input);
    const dt = (performance.now() - t0).toFixed(1);
    document.getElementById('radarLatency').textContent = `${dt} ms`;

    UI.radarSteps = res.steps.slice();
    UI.radarResult = res;
    UI.radarLiveHits = null;
    playClick(1200);
    renderRadarOutput();

    if (!IS_STANDALONE && !IS_CLEAN_PUBLIC && LIVE_HEALTH && LIVE_HEALTH.seb_search_ready && !isDemo()) {
      fetch(`/api/live/radar?q=${encodeURIComponent(input.slice(0, 100))}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && d.available && UI.radarResult && UI.radarResult.text === input) {
            UI.radarLiveHits = d.hits || [];
            renderRadarOutput();
          }
        })
        .catch(() => {});
    }
  }

  function computeRadarScore(r) {
    const stepScore = (UI.radarSteps.filter(Boolean).length / 3) * 40;
    const mechScore = r.analogyRisk ? 4 : 28;
    const novScore = (r.noveltyPct / 100) * 32;
    return Math.round(Math.min(99, Math.max(8, stepScore + mechScore + novScore)));
  }

  /* Smooth In-Place Radial Dial Update (Zero Scroll Jump / Zero Focus Loss) */
  function updateRadarDialInPlace() {
    const r = UI.radarResult;
    if (!r) return;
    const score = computeRadarScore(r);
    const circ = 201.06;
    const dashOff = (circ * (1 - score / 100)).toFixed(1);
    const stepCount = UI.radarSteps.filter(Boolean).length;

    const arc = document.getElementById('radarDialArc');
    const val = document.getElementById('radarDialVal');
    const wrap = document.getElementById('radarDialWrap');
    const badge = document.getElementById('radarStepBadge');

    if (arc) arc.setAttribute('stroke-dashoffset', dashOff);
    if (val) val.textContent = String(score);
    if (wrap) wrap.setAttribute('aria-label', `${t('radarScoreLabel')} ${score} / 100`);
    if (badge) {
      badge.className = `pill ${stepCount === 3 ? 'pill-keep' : ''}`;
      badge.textContent = stepCount === 3 ? t('radarOpBadgeFull') : `${stepCount}/3`;
    }
  }

  function renderRadarOutput() {
    const out = document.getElementById('radarOutput');
    const r = UI.radarResult;
    if (!out || !r) return;

    const score = computeRadarScore(r);
    const circ = 201.06;
    const dashOff = (circ * (1 - score / 100)).toFixed(1);
    const stepCount = UI.radarSteps.filter(Boolean).length;

    out.innerHTML = `
      <div class="surface-card">
        <div class="radar-hero">
          <div class="radial-dial" id="radarDialWrap" role="img" aria-label="${esc(t('radarScoreLabel'))} ${score} / 100">
            <svg viewBox="0 0 78 78">
              <circle cx="39" cy="39" r="32" fill="none" stroke="var(--bg-surface-2)" stroke-width="5.5"/>
              <circle class="radial-arc" id="radarDialArc" cx="39" cy="39" r="32" fill="none" stroke="${r.analogyRisk ? 'var(--sem-drop)' : 'var(--accent-gold)'}" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${dashOff}" transform="rotate(-90 39 39)"/>
            </svg>
            <span class="radial-val" id="radarDialVal">${score}</span>
          </div>
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;">
            <span class="eyebrow">${esc(t('radarProvTitle'))}</span>
            <span class="pill ${r.provClass}" style="align-self:flex-start;">${esc(t(r.provKey))}</span>
            <span class="muted mono">${esc(t('radarNoveltyLabel'))}: P${r.noveltyPct}</span>
          </div>
        </div>

        <div class="list-stack" style="margin-top:4px;">
          ${r.topMatches.length ? r.topMatches.map(({ doc, score: sc }) => `
            <button type="button" class="list-row" data-radar-doc="${esc(doc.id)}" data-radar-kind="${esc(doc.kind)}" style="padding:9px 11px;">
              <div class="row-between">
                <span class="mono" style="font-size:0.72rem;color:var(--accent-gold);font-weight:700;">${PREFS.showIds ? esc(doc.id) + ' · ' : ''}${esc(doc.year)}</span>
                <span class="pill">${Math.round(sc * 100)}%</span>
              </div>
              <div style="font-size:0.85rem;font-weight:600;">${esc(doc.title)}</div>
            </button>
          `).join('') : `<p class="muted">${esc(t('radarNoMatches'))}</p>`}
        </div>

        ${UI.radarLiveHits && UI.radarLiveHits.length ? `
          <details>
            <summary>Live Mac seb-search (${UI.radarLiveHits.length})</summary>
            <div class="list-stack">
              ${UI.radarLiveHits.map((h) => `<div class="muted mono" style="font-size:0.71rem;">[${esc(h.scope)}] ${esc(h.line)}</div>`).join('')}
            </div>
          </details>
        ` : ''}
      </div>

      <div class="surface-card">
        <div class="row-between wrap">
          <span class="eyebrow">${esc(t('radarOpTitle'))}</span>
          <span class="pill ${stepCount === 3 ? 'pill-keep' : ''}" id="radarStepBadge">${stepCount === 3 ? esc(t('radarOpBadgeFull')) : `${stepCount}/3`}</span>
        </div>
        <label class="step-check"><input type="checkbox" data-step-idx="0" ${UI.radarSteps[0] ? 'checked' : ''}><span>${esc(t('radarStep1'))}</span></label>
        <label class="step-check"><input type="checkbox" data-step-idx="1" ${UI.radarSteps[1] ? 'checked' : ''}><span>${esc(t('radarStep2'))}</span></label>
        <label class="step-check"><input type="checkbox" data-step-idx="2" ${UI.radarSteps[2] ? 'checked' : ''}><span>${esc(t('radarStep3'))}</span></label>
      </div>

      <div class="desk-two-col">
        <div class="surface-card">
          <div class="eyebrow">${esc(t('radarAnalogyTitle'))}</div>
          <span class="pill ${r.analogyRisk ? 'pill-drop' : 'pill-keep'}" style="align-self:flex-start;">${esc(r.analogyRisk ? t('radarSkinWarn') : t('radarMechPass'))}</span>
          <p class="card-body">${esc(r.analogyRisk ? t('radarSkinDesc') : t('radarMechDesc'))}</p>
        </div>

        <div class="surface-card">
          <div class="eyebrow">${esc(t('radarClockTitle'))}</div>
          <span class="pill ${r.clock.cls}" style="align-self:flex-start;">${esc(t(r.clock.key))}</span>
          <p class="card-body">${esc(t(r.clock.descKey))}</p>
        </div>
      </div>

      <div class="surface-card">
        <div class="eyebrow eyebrow-gold">${esc(t('radarCommitTitle'))}</div>
        <p class="muted">${esc(t('radarCommitSub'))}</p>
        <div class="brief-actions">
          <button type="button" class="btn btn-sm" data-commit-spark="THINK-DISPOSABLE">${esc(t('commitToy'))}</button>
          <button type="button" class="btn btn-sm" style="color:var(--sem-verify);" data-commit-spark="PAPER-QUEUE">${esc(t('commitPaper'))}</button>
          <button type="button" class="btn btn-primary btn-sm" data-commit-spark="SHIP-CAP-3">${esc(t('commitShip'))}</button>
          <button type="button" class="btn btn-sm" style="color:var(--sem-drop);" data-commit-spark="KILL-NOW">${esc(t('commitKill'))}</button>
        </div>
      </div>
    `;

    out.querySelectorAll('[data-step-idx]').forEach((cb) => {
      cb.addEventListener('change', () => {
        UI.radarSteps[Number(cb.dataset.stepIdx)] = cb.checked;
        playClick(1080);
        updateRadarDialInPlace();
      });
    });
    out.querySelectorAll('[data-radar-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.radarDoc;
        if (btn.dataset.radarKind === 'emergent') {
          const em = getActiveEmergent().find((x) => x.id === id);
          if (em) openEmergentModal(em);
        } else {
          const idea = getActiveIdeas().find((x) => x.id === id);
          if (idea) openIdeaModal(idea);
        }
      });
    });
    out.querySelectorAll('[data-commit-spark]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.commitSpark;
        const liveScore = computeRadarScore(r);
        const liveSteps = UI.radarSteps.filter(Boolean).length;
        STATE.sparks.unshift({
          id: `SPK-${Date.now().toString(36).slice(-4).toUpperCase()}`,
          text: r.text, tag, score: liveScore, verdict: t(r.provKey),
          novelty_pct: r.noveltyPct, three_step_score: liveSteps,
          horizon: t(r.clock.key), analogy_risk: r.analogyRisk, ts: nowCet(),
        });
        STATE.sparks = STATE.sparks.slice(0, 60);
        persistState();
        renderSparksLedger();
        renderDeskRail();
        playClick(1440);
        showToast(tag);
      });
    });
  }

  function renderSparksLedger() {
    const wrap = document.getElementById('sparksLedger');
    if (!wrap) return;
    if (!STATE.sparks.length) { wrap.innerHTML = ''; return; }
    wrap.innerHTML = `
      <div class="surface-card">
        <div class="eyebrow">${esc(t('sparksTitle'))} (${STATE.sparks.length})</div>
        ${STATE.sparks.slice(0, 12).map((sp) => `
          <div style="padding:8px 0;border-bottom:1px solid var(--border-hairline);">
            <div class="row-between wrap">
              <span class="pill ${sp.tag === 'SHIP-CAP-3' ? 'pill-keep' : (sp.tag === 'KILL-NOW' ? 'pill-drop' : 'pill-gold')}">${esc(sp.tag)}</span>
              <span class="muted mono">${sp.score ? sp.score + '/100 · ' : ''}P${sp.novelty_pct} · ${esc(sp.ts)}</span>
            </div>
            <div style="font-size:0.85rem;margin-top:4px;">${esc(sp.text)}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  /* =========================================================================
     TAB 3: PEOPLE ("WHO KNOWS WHAT?" + MULTILINGUAL TTS WITH VOICE MATCH)
     ========================================================================= */
  function renderPeople() {
    const list = document.getElementById('peopleList');
    if (!list || !STATE) return;

    const filterRow = document.getElementById('peopleFilters');
    if (filterRow) filterRow.style.display = isDemo() ? 'none' : 'flex';

    const badge = document.getElementById('peopleLiveBadge');
    const liveAvailable = !isDemo() && Object.keys(LIVE_STAKEHOLDERS).length > 0 && !PREFS.cleanP0Shield;
    if (badge) badge.textContent = liveAvailable ? t('badgeLiveMail') : t('badgeShareSafe');

    const deadlinePids = new Set(['PER-001', 'PER-002', 'PER-003', 'PER-004', 'PER-005', 'PER-006', 'PER-012', 'PER-078']);
    let rows = getActivePeople().slice();
    if (!isDemo()) {
      if (UI.peopleFilter === 'core') rows = rows.filter((p) => p.category === 'coauthor' || p.paper_ids.length > 0);
      else if (UI.peopleFilter === 'deadlines') rows = rows.filter((p) => deadlinePids.has(p.id));
      else if (UI.peopleFilter === 'team') rows = rows.filter((p) => (p.institution || '').toLowerCase().includes('team'));
    }
    if (UI.peopleQuery) {
      rows = rows.filter((p) => foldUnicode(`${p.name} ${p.institution} ${p.relationship} ${(p.paper_ids || []).join(' ')} ${p.id}`).includes(UI.peopleQuery));
    }

    list.innerHTML = rows.slice(0, 60).map((p) => {
      const initials = p.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
      const live = liveAvailable ? LIVE_STAKEHOLDERS[p.id] : null;
      const logged = (STATE.stakeholder_notes[p.id] || [])[0];
      return `
        <button type="button" class="list-row" data-person-id="${esc(p.id)}">
          <div class="row-between">
            <div class="row" style="min-width:0;">
              <span class="avatar-dot">${esc(initials)}</span>
              <div style="min-width:0;">
                <div style="font-size:0.95rem;font-weight:700;">${esc(p.name)}</div>
                <div class="muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(p.relationship)}</div>
              </div>
            </div>
            ${PREFS.showIds ? `<span class="pill">${esc(p.id)}</span>` : '<span class="muted">›</span>'}
          </div>
          <div class="meta-row">
            ${(p.paper_ids || []).slice(0, 3).map((pap) => `<span class="pill">${esc(pap)}</span>`).join('')}
            ${live ? `<span class="pill pill-verify">${esc(live.weekday)} ${esc((live.latest_cet || '').slice(0, 10))}</span>` : ''}
            ${logged ? `<span class="pill pill-keep">${esc(logged.ts.slice(5, 16))}</span>` : ''}
          </div>
        </button>
      `;
    }).join('') || `<div class="surface-card"><p class="muted">${esc(t('searchNoHits'))}</p></div>`;

    list.querySelectorAll('[data-person-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const person = getActivePeople().find((x) => x.id === btn.dataset.personId);
        if (person) openStakeholderBrief(person);
      });
    });
  }

  function buildSpokenBlockText(person, wins, leaveOut, ask) {
    return [
      `${t('spokenLead')} ${person.name}.`,
      t('spokenStart'),
      ...wins.map((w) => w.replace(/\(.*?\)/g, '').trim()),
      t('spokenOmit'),
      ...leaveOut,
      t('spokenAsk'),
      ask,
    ].join(' ');
  }

  function pickVoiceForLang(ttsCode) {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    const prefix = ttsCode.slice(0, 2).toLowerCase();
    return voices.find((v) => v.lang && v.lang.toLowerCase() === ttsCode.toLowerCase()) ||
           voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(prefix)) ||
           null;
  }

  function openStakeholderBrief(person) {
    const customWins = STATE.stakeholder_custom_wins[person.id] || [];
    const wins = [...customWins, ...person.lead_wins];
    const ask = person.binary_ask;
    const live = (!isDemo() && !PREFS.cleanP0Shield) ? LIVE_STAKEHOLDERS[person.id] : null;
    const logs = STATE.stakeholder_notes[person.id] || [];
    const spoken = buildSpokenBlockText(person, wins, person.leave_out, ask);

    const manuscripts = getActiveManuscripts();
    const papersHtml = (person.paper_ids || []).map((pid) => {
      const m = manuscripts.find((x) => x.id === pid);
      return m ? `<div class="pill" style="white-space:normal;">${PREFS.showIds ? esc(m.id) + ': ' : ''}${esc(m.title)}</div>` : '';
    }).join('');

    openSheet(person.name, `
      <div class="meta-row">
        ${PREFS.showIds ? `<span class="pill">${esc(person.id)}</span>` : ''}
        <span class="pill">${esc(person.institution || person.category)}</span>
      </div>

      ${live ? `
        <div class="inset-box">
          <span class="inset-label">${esc(t('briefLiveMail'))}</span>
          <div style="font-weight:650;">${esc(live.subject)}</div>
          <div class="muted mono" style="margin-top:2px;">${esc(live.weekday)} ${esc(live.latest_cet)} · ${live.unread_count} ${esc(t('unreadLabel'))}</div>
        </div>
      ` : ''}

      <div class="inset-box is-win">
        <span class="inset-label">${esc(t('briefWinsTitle'))}</span>
        <ul style="margin:4px 0 0 16px;padding:0;display:flex;flex-direction:column;gap:5px;">
          ${wins.map((w) => `<li>${esc(w)}</li>`).join('')}
        </ul>
      </div>

      <div class="inset-box">
        <span class="inset-label">${esc(t('briefLeaveOutTitle'))}</span>
        <ul style="margin:4px 0 0 16px;padding:0;color:var(--ink-secondary);display:flex;flex-direction:column;gap:4px;">
          ${person.leave_out.map((o) => `<li>${esc(o)}</li>`).join('')}
        </ul>
      </div>

      <div class="inset-box" style="background:var(--accent-gold-soft);border-color:var(--accent-gold-border);">
        <span class="inset-label" style="color:var(--accent-gold);">${esc(t('briefAskTitle'))}</span>
        <div style="font-weight:650;">${esc(ask)}</div>
      </div>

      ${papersHtml ? `<div class="list-stack"><div class="eyebrow">${esc(t('briefPapersTitle'))}</div>${papersHtml}</div>` : ''}

      <div class="brief-actions">
        <button type="button" class="btn btn-primary btn-sm" id="btnSpeakBrief">▶ ${esc(t('briefListen'))}</button>
        <button type="button" class="btn btn-sm" id="btnCopyBrief">${esc(t('briefCopy'))}</button>
        <button type="button" class="btn btn-sm" id="btnAddWin">${esc(t('briefAddWin'))}</button>
        <button type="button" class="btn btn-sm" id="btnLogUpdate">${esc(t('briefLogSent'))}</button>
      </div>

      <div class="inline-form" id="briefInlineForm" style="display:none;">
        <label class="eyebrow" id="briefFormLabel" for="briefFormInput">Entry</label>
        <input type="text" class="field" id="briefFormInput">
        <div class="row-between">
          <button type="button" class="btn btn-sm" id="btnBriefFormCancel">${esc(t('cancel'))}</button>
          <button type="button" class="btn btn-primary btn-sm" id="btnBriefFormSave">${esc(t('saveSlot'))}</button>
        </div>
      </div>

      ${logs.length ? `
        <details open>
          <summary>${esc(t('briefLogSent'))} (${logs.length})</summary>
          <div class="list-stack">
            ${logs.slice(0, 6).map((lg) => `<div style="font-size:0.82rem;padding:4px 0;border-bottom:1px solid var(--border-hairline);"><span class="mono muted">${esc(lg.ts)}</span><div>${esc(lg.note)}</div></div>`).join('')}
          </div>
        </details>
      ` : ''}
    `);

    document.getElementById('btnSpeakBrief').addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (!('speechSynthesis' in window)) { showToast(t('speechUnavailable')); return; }
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        btn.textContent = `▶ ${t('briefListen')}`;
        return;
      }
      const u = new SpeechSynthesisUtterance(spoken);
      const ttsLang = I18N.getLangMeta().tts;
      u.lang = ttsLang;
      const v = pickVoiceForLang(ttsLang);
      if (v) u.voice = v;
      u.rate = 1.03;
      btn.textContent = `■ ${t('briefStop')}`;
      const restore = () => { btn.textContent = `▶ ${t('briefListen')}`; };
      u.onend = restore;
      u.onerror = restore;
      window.speechSynthesis.speak(u);
    });

    document.getElementById('btnCopyBrief').addEventListener('click', () => copyText(spoken, t('briefCopied')));

    let formMode = null;
    const openForm = (mode, lbl) => {
      formMode = mode;
      document.getElementById('briefFormLabel').textContent = lbl;
      const inp = document.getElementById('briefFormInput');
      inp.value = '';
      document.getElementById('briefInlineForm').style.display = 'flex';
      inp.focus();
    };
    document.getElementById('btnAddWin').addEventListener('click', () => openForm('win', t('briefAddWin')));
    document.getElementById('btnLogUpdate').addEventListener('click', () => openForm('log', t('briefLogSent')));
    document.getElementById('btnBriefFormCancel').addEventListener('click', () => { document.getElementById('briefInlineForm').style.display = 'none'; });
    document.getElementById('btnBriefFormSave').addEventListener('click', () => {
      const val = document.getElementById('briefFormInput').value.trim();
      if (!val) return;
      if (formMode === 'win') {
        STATE.stakeholder_custom_wins[person.id] = [val, ...(STATE.stakeholder_custom_wins[person.id] || [])];
      } else {
        STATE.stakeholder_notes[person.id] = [{ ts: nowCet(), note: val }, ...(STATE.stakeholder_notes[person.id] || [])];
      }
      persistState();
      renderPeople();
      openStakeholderBrief(person);
      showToast(t('saved'));
    });
  }

  /* =========================================================================
     TAB 4: ATLAS (PATTERNS + 12x6 MATRIX + ARCHIVE + LAWS + ONTOLOGY)
     ========================================================================= */
  function renderAtlas() {
    const root = document.getElementById('atlasContent');
    if (!root || !STATE) return;
    if (UI.atlasMode === 'models') renderAtlasModels(root);
    else if (UI.atlasMode === 'ideas') renderAtlasIdeas(root);
    else if (UI.atlasMode === 'emergent') renderAtlasEmergent(root);
    else renderAtlasOntology(root);
  }

  function syncAtlasSegButtons() {
    document.querySelectorAll('[data-atlas-mode]').forEach((b) =>
      b.setAttribute('aria-pressed', b.dataset.atlasMode === UI.atlasMode ? 'true' : 'false')
    );
  }

  /* Dynamic, WCAG-Tokenized Behavioral Chart SVG (Dark >= 6.8:1, Light >= 5.9:1) */
  function renderBehavioralSVG(models) {
    const W = 356, H = 148, padL = 24, padR = 10, padT = 20, padB = 24;
    const step = models.length > 1 ? (W - padL - padR) / (models.length - 1) : 0;
    const plotH = H - padT - padB;
    const minMax = (fn) => {
      const vals = models.map(fn);
      const lo = Math.min(...vals);
      const hi = Math.max(...vals);
      const span = hi - lo || 0.01;
      return [lo - span * 0.12, hi + span * 0.12];
    };
    const [nLo, nHi] = minMax((m) => m.novelty);
    const [cLo, cHi] = minMax((m) => m.prob_cost);
    const [rLo, rHi] = minMax((m) => m.prob_reflect);

    const buildPath = (fn, lo, hi) => models.map((m, i) => {
      const x = padL + i * step;
      const y = padT + plotH * (1 - (fn(m) - lo) / (hi - lo));
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

    const peakOf = (fn, lo, hi, colVar) => {
      let bestIdx = 0;
      models.forEach((m, i) => { if (fn(m) > fn(models[bestIdx])) bestIdx = i; });
      const norm = (fn(models[bestIdx]) - lo) / (hi - lo);
      return { lbl: models[bestIdx].id, idx: bestIdx, norm, col: colVar };
    };

    const peaks = [
      peakOf((m) => m.novelty, nLo, nHi, 'var(--chart-novelty)'),
      peakOf((m) => m.prob_cost, cLo, cHi, 'var(--chart-cost)'),
      peakOf((m) => m.prob_reflect, rLo, rHi, 'var(--chart-reflect)'),
    ];

    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Behavioral signature chart">
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="var(--border-strong)" stroke-width="1"/>
        <path d="${buildPath((m) => m.novelty, nLo, nHi)}" fill="none" stroke="var(--chart-novelty)" stroke-width="2.1"/>
        <path d="${buildPath((m) => m.prob_cost, cLo, cHi)}" fill="none" stroke="var(--chart-cost)" stroke-width="2.1" stroke-dasharray="4 2.5"/>
        <path d="${buildPath((m) => m.prob_reflect, rLo, rHi)}" fill="none" stroke="var(--chart-reflect)" stroke-width="2.1"/>
        ${peaks.map((pk) => {
          const x = padL + pk.idx * step;
          const y = padT + plotH * (1 - pk.norm);
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="${pk.col}"/><text x="${x.toFixed(1)}" y="${Math.max(12, y - 6).toFixed(1)}" text-anchor="middle" fill="${pk.col}" font-size="8.5" font-family="ui-monospace,monospace" font-weight="700">${esc(pk.lbl)}</text>`;
        }).join('')}
        ${models.map((m, i) => `<text x="${(padL + i * step).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--ink-muted)" font-size="8" font-family="ui-monospace,monospace">${esc(m.id)}</text>`).join('')}
      </svg>
    `;
  }

  function renderAtlasModels(root) {
    const models = getActiveModels();
    const isLight = PREFS.theme === 'light';

    if (isDemo()) {
      root.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi"><span class="kpi-val">${getActiveIdeas().length}</span><span class="kpi-lbl">${esc(t('demoKpi1'))}</span></div>
          <div class="kpi"><span class="kpi-val">3 Max</span><span class="kpi-lbl">${esc(t('demoKpi2'))}</span></div>
          <div class="kpi"><span class="kpi-val" style="color:var(--accent-gold);">3.90x</span><span class="kpi-lbl">${esc(t('demoKpi3'))}</span></div>
          <div class="kpi"><span class="kpi-val">&lt; 2 ms</span><span class="kpi-lbl">${esc(t('demoKpi4'))}</span></div>
        </div>
        <div class="desk-two-col">
          ${models.map((m) => `
            <div class="surface-card">
              <div class="row-between">
                <span class="mono" style="font-size:0.75rem;color:var(--accent-gold);font-weight:700;">${esc(m.id)} · ${m.share_pct}%</span>
                <span class="muted" style="font-size:0.71rem;">${esc(m.era_group)}</span>
              </div>
              <h3 class="serif-title" style="font-size:1.05rem;">${esc(m.name)}</h3>
              <p class="card-body">${esc(m.summary)}</p>
              <div class="row-between wrap">
                <span class="pill">${esc(m.peak_badge || '')}</span>
                <button type="button" class="btn btn-sm" data-jump-model="${esc(m.id)}">${esc(t('atlasIdeas'))} →</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
      root.querySelectorAll('[data-jump-model]').forEach((b) => {
        b.addEventListener('click', () => { UI.atlasModelFilter = b.dataset.jumpModel; UI.atlasMode = 'ideas'; syncAtlasSegButtons(); renderAtlas(); });
      });
      return;
    }

    const domShort = {
      'AI Architecture & Epistemology': 'AI',
      'Empirical Methods & Metascience': 'Methods',
      'Software, Hardware & Spatial UI': 'Software',
      'Strategy & Organization Theory': 'Strategy',
      'Ventures & Business Models': 'Ventures',
      'Writing, Media & Pedagogy': 'Writing',
    };
    const domains = DATA.meta.domains;

    root.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi"><span class="kpi-val">${DATA.meta.total_ideas_full_archive}</span><span class="kpi-lbl">${esc(t('kpiIdeas'))}</span></div>
        <div class="kpi"><span class="kpi-val">${DATA.meta.four_wave_replication_pct}%</span><span class="kpi-lbl">${esc(t('kpiMatch'))}</span></div>
        <div class="kpi"><span class="kpi-val" style="color:var(--accent-gold);">${DATA.meta.three_step_gold_lift.toFixed(2)}x</span><span class="kpi-lbl">${esc(t('kpiLift'))}</span></div>
        <div class="kpi"><span class="kpi-val">0 / 24</span><span class="kpi-lbl">${esc(t('kpiGap'))}</span></div>
      </div>

      <div class="surface-card">
        <div class="eyebrow">${esc(t('peaksTitle'))}</div>
        ${renderBehavioralSVG(models)}
        <div class="meta-row">
          <span class="pill" style="color:var(--chart-novelty);">● Novelty (M04)</span>
          <span class="pill" style="color:var(--chart-cost);">◆ Cost (M08)</span>
          <span class="pill" style="color:var(--chart-reflect);">● Reflect (M06)</span>
        </div>
      </div>

      <div class="surface-card">
        <div>
          <div class="eyebrow">${esc(t('matrixTitle'))}</div>
          <p class="muted">${esc(t('matrixSub'))}</p>
        </div>
        <div class="matrix-wrap">
          <table class="matrix-tbl">
            <thead><tr><th>ID</th>${domains.map((d) => `<th>${esc(domShort[d] || d)}</th>`).join('')}</tr></thead>
            <tbody>
              ${models.map((m) => `
                <tr>
                  <td>${esc(m.id)}</td>
                  ${domains.map((d) => {
                    const n = m.by_domain[d] || 0;
                    const isGap = m.id === 'M06' && (d.includes('Software') || d.includes('Ventures'));
                    const maxA = isLight ? 0.25 : 0.36;
                    const alpha = n > 0 ? Math.min(maxA, 0.09 + n / 90) : 0;
                    const rgb = isLight ? '122,83,13' : '226,183,95';
                    const bg = n > 0 ? `background:rgba(${rgb},${alpha.toFixed(2)});color:var(--ink-primary);` : '';
                    return `<td><button type="button" class="mx-cell ${n === 0 ? (isGap ? 'is-whitespace' : 'is-zero') : ''}" style="${bg}" data-mx-model="${esc(m.id)}" data-mx-domain="${esc(d)}">${n}</button></td>`;
                  }).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="desk-two-col">
        ${models.map((m) => `
          <div class="surface-card">
            <div class="row-between">
              <span class="mono" style="font-size:0.75rem;color:var(--accent-gold);font-weight:700;">${esc(m.id)} · ${m.waves.total} (${m.share_pct}%)</span>
              <span class="muted" style="font-size:0.71rem;">${esc(m.era_group)}</span>
            </div>
            <h3 class="serif-title" style="font-size:1.05rem;">${esc(m.name)}</h3>
            <p class="card-body">${esc(m.summary)}</p>
            <div class="row-between wrap">
              ${m.peak_badge ? `<span class="pill">${esc(m.peak_badge)}</span>` : '<span class="muted mono">Nov ' + m.novelty.toFixed(4) + '</span>'}
              <button type="button" class="btn btn-sm" data-jump-model="${esc(m.id)}">${esc(t('atlasIdeas'))} →</button>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="surface-card">
        <div class="eyebrow">${esc(t('contradictionsTitle'))}</div>
        ${DATA.contradictions.map((c) => `
          <details>
            <summary><span class="mono" style="color:var(--accent-gold);">${esc(c.id)}</span> · ${esc(c.name)} (${c.ideas_count})</summary>
            <p class="card-body">${esc(c.description)}</p>
            <p class="card-body" style="margin-top:6px;color:var(--sem-keep);">${esc(c.countermeasure)}</p>
          </details>
        `).join('')}
      </div>
    `;

    root.querySelectorAll('[data-mx-model]').forEach((b) => {
      b.addEventListener('click', () => {
        if (Number(b.textContent) === 0) { showToast(`${t('whiteSpaceLabel')}: ${b.dataset.mxModel} × ${b.dataset.mxDomain}`); return; }
        UI.atlasModelFilter = b.dataset.mxModel;
        UI.atlasDomainFilter = b.dataset.mxDomain;
        UI.atlasMode = 'ideas';
        syncAtlasSegButtons();
        renderAtlas();
      });
    });
    root.querySelectorAll('[data-jump-model]').forEach((b) => {
      b.addEventListener('click', () => {
        UI.atlasModelFilter = b.dataset.jumpModel;
        UI.atlasDomainFilter = 'ALL';
        UI.atlasMode = 'ideas';
        syncAtlasSegButtons();
        renderAtlas();
      });
    });
  }

  function getFilteredAtlasIdeas() {
    const q = foldUnicode(UI.atlasSearch.trim());
    return getActiveIdeas().filter((it) => {
      if (UI.atlasModelFilter !== 'ALL' && it.model_id !== UI.atlasModelFilter) return false;
      if (UI.atlasDomainFilter !== 'ALL' && it.domain !== UI.atlasDomainFilter) return false;
      if (UI.atlasOnly3Step && !it.three_step) return false;
      if (UI.atlasOnlyUnbuilt && !(it.tier.includes('Tier_1') && !it.status.toLowerCase().includes('built'))) return false;
      if (q && !foldUnicode(`${it.id} ${it.title} ${it.mechanism} ${it.domain} ${it.model_id} ${it.year}`).includes(q)) return false;
      return true;
    });
  }

  function renderAtlasIdeasResultsOnly() {
    const allIdeas = getActiveIdeas();
    const filtered = getFilteredAtlasIdeas();
    const cEl = document.getElementById('atlasCountLabel');
    if (cEl) cEl.textContent = `${filtered.length} / ${allIdeas.length}`;
    const rBtn = document.getElementById('btnClearAtlas');
    const hasF = UI.atlasModelFilter !== 'ALL' || UI.atlasDomainFilter !== 'ALL' || UI.atlasOnly3Step || UI.atlasOnlyUnbuilt || UI.atlasSearch.trim();
    if (rBtn) rBtn.style.display = hasF ? 'inline-flex' : 'none';

    const listEl = document.getElementById('atlasIdeasResults');
    if (!listEl) return;
    listEl.innerHTML = filtered.slice(0, 80).map((it) => `
      <button type="button" class="list-row" data-open-idea="${esc(it.id)}">
        <div class="row-between">
          <span class="mono" style="font-size:0.73rem;color:var(--accent-gold);font-weight:700;">${PREFS.showIds ? esc(it.id) + ' · ' : ''}${esc(it.year)} · ${esc(it.model_id)}</span>
          <span class="pill ${it.three_step ? 'pill-keep' : ''}">${it.three_step ? '3-Step' : esc(it.wave)}</span>
        </div>
        <div style="font-size:0.91rem;font-weight:650;line-height:1.3;">${esc(it.title)}</div>
        <div class="muted" style="line-height:1.4;">${esc((it.mechanism || '').slice(0, 130))}${(it.mechanism || '').length > 130 ? '...' : ''}</div>
      </button>
    `).join('') || `<div class="surface-card"><p class="muted">${esc(t('searchNoHits'))}</p></div>`;

    listEl.querySelectorAll('[data-open-idea]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = allIdeas.find((x) => x.id === b.dataset.openIdea);
        if (it) openIdeaModal(it);
      });
    });
  }

  function renderAtlasIdeas(root) {
    const models = getActiveModels();
    root.innerHTML = `
      <div class="surface-card" style="gap:9px;">
        <div class="row-between">
          <span class="eyebrow" id="atlasCountLabel"></span>
          <button type="button" class="btn btn-sm" id="btnClearAtlas" style="display:none;">${esc(t('resetBtn'))}</button>
        </div>
        <input type="search" class="field" id="atlasSearchInput" value="${esc(UI.atlasSearch)}" placeholder="${esc(t('atlasSearchPh'))}" aria-label="Search archive">
        <div class="chip-scroller">
          <button type="button" class="chip" id="chip3Step" aria-pressed="${UI.atlasOnly3Step ? 'true' : 'false'}">${esc(t('chip3Step'))}</button>
          ${!isDemo() ? `<button type="button" class="chip" id="chipUnbuilt" aria-pressed="${UI.atlasOnlyUnbuilt ? 'true' : 'false'}">${esc(t('chipUnbuilt'))}</button>` : ''}
          ${['ALL', ...models.map((m) => m.id)].map((mid) => `
            <button type="button" class="chip" data-am="${mid}" aria-pressed="${UI.atlasModelFilter === mid ? 'true' : 'false'}">${mid}</button>
          `).join('')}
        </div>
        ${UI.atlasDomainFilter !== 'ALL' ? `<div class="meta-row"><span class="pill pill-gold">${esc(UI.atlasDomainFilter)}</span></div>` : ''}
      </div>
      <div class="list-stack" id="atlasIdeasResults"></div>
    `;
    renderAtlasIdeasResultsOnly();

    document.getElementById('atlasSearchInput').addEventListener('input', (e) => {
      UI.atlasSearch = e.target.value;
      renderAtlasIdeasResultsOnly();
    });
    document.getElementById('btnClearAtlas').addEventListener('click', () => {
      UI.atlasSearch = ''; UI.atlasModelFilter = 'ALL'; UI.atlasDomainFilter = 'ALL'; UI.atlasOnly3Step = false; UI.atlasOnlyUnbuilt = false;
      renderAtlas();
    });
    document.getElementById('chip3Step').addEventListener('click', () => { UI.atlasOnly3Step = !UI.atlasOnly3Step; renderAtlas(); });
    document.getElementById('chipUnbuilt')?.addEventListener('click', () => { UI.atlasOnlyUnbuilt = !UI.atlasOnlyUnbuilt; renderAtlas(); });
    root.querySelectorAll('[data-am]').forEach((b) => { b.addEventListener('click', () => { UI.atlasModelFilter = b.dataset.am; renderAtlas(); }); });
  }

  function openIdeaModal(idea) {
    openSheet(PREFS.showIds ? `${idea.id} · ${idea.year}` : String(idea.year || 'Archive'), `
      <div class="meta-row">
        <span class="pill pill-gold">${esc(idea.model_id)}</span>
        <span class="pill">${esc(idea.domain)}</span>
        ${idea.three_step ? `<span class="pill pill-keep">${esc(t('chip3Step'))}</span>` : ''}
      </div>
      <h3 class="serif-title">${esc(idea.title)}</h3>
      <p class="card-body">${esc(idea.mechanism)}</p>
      ${idea.quote ? `<details open><summary>${esc(t('verbatimQuote'))} (${esc(idea.date || idea.year)})</summary><p class="card-body" style="font-style:italic;">"${esc(idea.quote)}"</p></details>` : ''}
      <div class="kpi-grid">
        <div class="kpi"><span class="kpi-val">${idea.novelty === null ? 'NULL' : idea.novelty.toFixed(4)}</span><span class="kpi-lbl">${idea.novelty === null ? esc(t('wave4Unbenchmarked')) : esc(t('e5Novelty'))}</span></div>
        <div class="kpi"><span class="kpi-val">${idea.prob_cost === null ? 'NULL' : idea.prob_cost.toFixed(3)}</span><span class="kpi-lbl">${idea.prob_cost === null ? esc(t('zeroCoercion')) : esc(t('costProb'))}</span></div>
      </div>
      <div class="brief-actions">
        ${!isDemo() ? `<button type="button" class="btn btn-primary btn-sm" id="btnSendIdeaTriage">${esc(t('sendToQueue'))}</button>` : ''}
        <button type="button" class="btn btn-sm" id="btnCopyIdeaJson">${esc(t('copyProvenance'))}</button>
      </div>
    `);
    document.getElementById('btnSendIdeaTriage')?.addEventListener('click', () => {
      if (!STATE.custom_queue_ids.includes(idea.id)) {
        STATE.custom_queue_ids.unshift(idea.id);
        delete STATE.verdicts[`IDEA-${idea.id}`];
        persistState();
      }
      UI.queueSource = 'curated';
      buildQueueCards();
      document.getElementById('sheetDialog').close();
      switchTab('triage');
      showToast(`${t('queued')} ${idea.id}`);
    });
    document.getElementById('btnCopyIdeaJson').addEventListener('click', () => {
      copyText(`${idea.id} (${idea.year}, ${idea.model_id}): ${idea.title}\n${idea.mechanism}`, t('copied'));
    });
  }

  function openEmergentModal(em) {
    openSheet(em.id, `
      <span class="pill pill-gold" style="align-self:flex-start;">${esc(em.category)}</span>
      <h3 class="serif-title">${esc(em.title)}</h3>
      <p class="card-body">${esc(em.insight)}</p>
      <div class="inset-box is-win"><span class="inset-label">${esc(t('nextAction'))}</span>${esc(em.next_step)}</div>
      <p class="muted">${esc(em.parents)}</p>
    `);
  }

  function renderAtlasEmergent(root) {
    root.innerHTML = `
      <div class="desk-two-col">
        ${getActiveEmergent().map((e) => `
          <div class="surface-card">
            <div class="row-between wrap">
              <span class="pill pill-gold">${esc(e.id)}</span>
              <span class="muted" style="font-size:0.71rem;">${esc(e.category)}</span>
            </div>
            <h3 class="serif-title" style="font-size:1.05rem;">${esc(e.title)}</h3>
            <p class="card-body">${esc(e.insight)}</p>
            <div class="inset-box is-win"><span class="inset-label">${esc(t('nextAction'))}</span>${esc(e.next_step)}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderAtlasOntology(root) {
    const thesis = isDemo() ? I18N.getDemo().thesis : t('coreThesisText');
    const pillars = getActivePillars();
    const exclusions = getActiveExclusions();

    root.innerHTML = `
      <div class="surface-card">
        <div class="eyebrow eyebrow-gold">${esc(t('coreThesisEyebrow'))}</div>
        <p class="card-body" style="color:var(--ink-primary);">${esc(thesis)}</p>
      </div>
      <div class="desk-two-col">
        ${pillars.map((p) => `
          <div class="surface-card">
            <div class="eyebrow">${esc(p.id)} · ${esc(p.subtitle)}</div>
            <h3 class="serif-title">${esc(p.title)}</h3>
            <p class="card-body">${esc(p.core_question)}</p>
            <div class="meta-row">${(p.papers || []).map((pap) => `<span class="pill">${esc(pap)}</span>`).join('')}</div>
            <details><summary>${esc(t('multiAgentLabel'))}</summary><p class="card-body">${esc(p.agent_counterpart)}</p></details>
          </div>
        `).join('')}
      </div>
      <div class="surface-card">
        <div class="eyebrow">${esc(t('exclusionsEyebrow'))}</div>
        ${exclusions.map((ex) => `
          <div style="padding:7px 0;border-bottom:1px solid var(--border-hairline);">
            <div style="font-size:0.87rem;font-weight:650;color:var(--sem-drop);">✕ ${esc(ex.item)}</div>
            <div class="muted" style="margin-top:2px;">${esc(ex.reason)}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  window.__COMPASS_ENGINE__ = {
    foldUnicode,
    tokenize,
    stem,
    hydrateWebData,
    buildIndexFrom,
    searchIndex,
    evaluateSpark,
    computeElo,
  };

  document.addEventListener('DOMContentLoaded', initApp);
})();
