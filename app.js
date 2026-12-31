'use strict';

const el = id => document.getElementById(id);
const Engine = window.BeatEchoEngine;
const audio = window.BeatEchoAudio.createAudioEngine();

const LANG_KEY = 'beat-echo.language';
const MUTE_KEY = 'beat-echo.muted';
const METRO_KEY = 'beat-echo.metro';
const PROG_KEY = 'beat-echo.progress';

// Exported global state flag read by site.js canApplyUpdate() (0 = safe to reload, 1 = busy)
let count = 0;

function readStore(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStore(key, val) {
  try { localStorage.setItem(key, val); } catch {}
}
function removeStore(key) {
  try { localStorage.removeItem(key); } catch {}
}

// Language setup
const language = el('language');
const dialog = document.querySelector('dialog');
let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
if (!choice) choice = matchLanguage(readStore(LANG_KEY));

language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}
function tr(key) {
  const t = messages[currentLang()] || messages.en;
  return t[key] || messages.en[key] || key;
}

// Persistent preferences and records
let muted = readStore(MUTE_KEY) === '1';
audio.setMuted(muted);

let metroEnabled = readStore(METRO_KEY) !== '0';

let progress = Engine.sanitizeProgress(null);
try {
  const raw = readStore(PROG_KEY);
  if (raw) progress = Engine.sanitizeProgress(JSON.parse(raw));
} catch {}

function saveProgress() {
  try { writeStore(PROG_KEY, JSON.stringify(progress)); } catch {}
}

// Game State
let mode = 'campaign'; // 'campaign' | 'daily' | 'record' | 'shared'
let phase = 'idle';    // 'idle' | 'listen' | 'countin' | 'echo' | 'done' | 'replay' | 'recwait' | 'rec' | 'recReady' | 'preview'
let levelIndex = 0;
let recordBpm = 96;
let customGroove = null;
let sharedGroove = null;
let rawRecordHits = [];
let session = null;

// Scheduling & animation state
let runToken = 0;
let timers = [];
let rafId = 0;
let audioEpochSec = null;
let perfEpochMs = 0;
let toastTimer = 0;
let resetConfirmTimer = 0;
let resetConfirming = false;
let lastHitInfo = null; // { grade, deltaMs }
let currentCombo = 0;
let activeHits = [];    // rendered dots on timeline

const SVG_NS = 'http://www.w3.org/2000/svg';
const TL_LEFT = 42;
const TL_RIGHT = 626;
const TL_WIDTH = TL_RIGHT - TL_LEFT;
const LANE_Y = { hihat: 46, snare: 86, kick: 126 };
const VOICE_COLOR = { kick: '#b84a32', snare: '#245b6e', hihat: '#8a6d1f' };
const GRADE_COLOR = { perfect: '#236b47', good: '#a06b11', miss: '#b03a2e', extra: '#b03a2e' };

function svgNode(tag, attrs) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function showToast(text) {
  const node = el('toast');
  node.textContent = text;
  node.hidden = false;
  if (typeof node.showPopover === 'function') {
    try { node.showPopover(); } catch {}
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (typeof node.hidePopover === 'function') {
      try { node.hidePopover(); } catch {}
    }
    node.hidden = true;
  }, 1900);
}

function getActiveGroove() {
  if (mode === 'shared' && sharedGroove) return sharedGroove;
  if (mode === 'daily') return Engine.getDailyGroove(Engine.todayDateKey());
  if (mode === 'record') {
    if (customGroove && customGroove.bpm === recordBpm) return customGroove;
    return { id: 'custom', nameKey: 'customTitle', bpm: recordBpm, bars: 1, subdivision: 16, events: [] };
  }
  return Engine.LEVELS[levelIndex] || Engine.LEVELS[0];
}

function setPhase(next) {
  phase = next;
  count = (phase === 'idle' || phase === 'done' || phase === 'recReady') ? 0 : 1;
  updatePhaseUI();
}

function cancelScheduled() {
  runToken++;
  for (const id of timers) clearTimeout(id);
  timers = [];
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  audio.stopAll();
  audioEpochSec = null;
  perfEpochMs = 0;
  const head = el('tlPlayhead');
  if (head) head.setAttribute('opacity', '0');
}

function scheduleTimeout(fn, delayMs, token) {
  const id = setTimeout(() => {
    if (token !== runToken) return;
    fn();
  }, Math.max(0, Math.round(delayMs)));
  timers.push(id);
}

function startPlayhead(durationMs, token, epochAudioSec, epochPerfMs) {
  const head = el('tlPlayhead');
  const fallbackStart = Number.isFinite(epochPerfMs) ? epochPerfMs : performance.now();
  function tick() {
    if (token !== runToken) {
      head.setAttribute('opacity', '0');
      return;
    }
    const aNow = audio.getAudioTimeSec();
    const elapsed = (Number.isFinite(epochAudioSec) && aNow !== null)
      ? (aNow - epochAudioSec) * 1000
      : (performance.now() - fallbackStart);
    const ratio = Engine.clamp(elapsed / Math.max(1, durationMs), 0, 1);
    const x = TL_LEFT + ratio * TL_WIDTH;
    head.setAttribute('x1', x.toFixed(1));
    head.setAttribute('x2', x.toFixed(1));
    head.setAttribute('opacity', elapsed >= 0 ? '0.85' : '0');
    if (elapsed < durationMs) {
      rafId = requestAnimationFrame(tick);
    } else {
      head.setAttribute('opacity', '0');
      rafId = 0;
    }
  }
  rafId = requestAnimationFrame(tick);
}

function getElapsedFromEpochMs() {
  const aNow = audio.getAudioTimeSec();
  if (audioEpochSec !== null && aNow !== null) {
    return (aNow - audioEpochSec) * 1000;
  }
  return performance.now() - perfEpochMs;
}

// Rendering Timeline SVG
function renderTimeline() {
  const groove = getActiveGroove();
  const totalMs = Engine.totalDurationMs(groove);
  const grid = el('tlGrid');
  const targets = el('tlTargets');
  const hitsGroup = el('tlHits');
  grid.textContent = '';
  targets.textContent = '';
  hitsGroup.textContent = '';

  const bars = groove.bars || 1;
  const sub = groove.subdivision || 16;
  const totalSteps = bars * sub;
  const stepsPerBeat = sub / 4;

  // Lane labels and subtle horizontal guide lines
  const laneLabels = [
    ['hihat', 'H'],
    ['snare', 'S'],
    ['kick', 'K']
  ];
  for (const [voice, label] of laneLabels) {
    const y = LANE_Y[voice];
    grid.appendChild(svgNode('line', {
      x1: TL_LEFT, y1: y, x2: TL_RIGHT, y2: y,
      stroke: '#ddd8cc', 'stroke-width': 1.5
    }));
    const txt = svgNode('text', {
      x: 20, y: y + 4,
      'text-anchor': 'middle',
      fill: VOICE_COLOR[voice],
      'font-size': 12,
      'font-weight': 700,
      'font-family': 'ui-monospace, Menlo, monospace'
    });
    txt.textContent = label;
    grid.appendChild(txt);
  }

  // Beat and subdivision vertical grid lines
  for (let s = 0; s <= totalSteps; s++) {
    const x = TL_LEFT + (s / totalSteps) * TL_WIDTH;
    const isBar = s % sub === 0;
    const isBeat = s % stepsPerBeat === 0;
    grid.appendChild(svgNode('line', {
      x1: x.toFixed(1), y1: 22, x2: x.toFixed(1), y2: 146,
      stroke: isBar ? '#9da39e' : isBeat ? '#c9c4b8' : '#e6e2d7',
      'stroke-width': isBar ? 1.8 : isBeat ? 1.2 : 0.8
    }));
    if (isBeat && s < totalSteps) {
      const beatNum = (Math.floor(s / stepsPerBeat) % 4) + 1;
      const lbl = svgNode('text', {
        x: (x + 3).toFixed(1), y: 15,
        fill: beatNum === 1 ? '#1f2522' : '#737b75',
        'font-size': 10,
        'font-weight': beatNum === 1 ? 700 : 600,
        'font-family': 'ui-monospace, Menlo, monospace'
      });
      lbl.textContent = isBar && bars > 1 ? String(Math.floor(s / sub) + 1) + '.' + beatNum : String(beatNum);
      grid.appendChild(lbl);
    }
  }

  // Target note markers
  const showGhost = (phase === 'echo' || phase === 'done' || phase === 'replay');
  const events = groove.events || [];
  events.forEach((ev, idx) => {
    const x = TL_LEFT + Engine.clamp(ev.timeMs / Math.max(1, totalMs), 0, 1) * TL_WIDTH;
    const y = LANE_Y[ev.voice];
    const fill = VOICE_COLOR[ev.voice];
    const node = svgNode('circle', {
      cx: x.toFixed(1), cy: y, r: showGhost ? 7.5 : 8.5,
      fill: showGhost ? '#fbfaf5' : fill,
      stroke: fill,
      'stroke-width': showGhost ? 2 : 0,
      opacity: showGhost ? 0.82 : 0.96,
      'data-target': idx
    });
    targets.appendChild(node);
  });

  // Render recorded/judged hit dots & ms offset connectors
  for (const h of activeHits) {
    const hx = TL_LEFT + Engine.clamp(h.timeMs / Math.max(1, totalMs), 0, 1) * TL_WIDTH;
    const y = LANE_Y[h.voice];
    if (Number.isFinite(h.targetTimeMs)) {
      const tx = TL_LEFT + Engine.clamp(h.targetTimeMs / Math.max(1, totalMs), 0, 1) * TL_WIDTH;
      hitsGroup.appendChild(svgNode('line', {
        x1: tx.toFixed(1), y1: y, x2: hx.toFixed(1), y2: y,
        stroke: GRADE_COLOR[h.grade] || '#58615c',
        'stroke-width': 2.5,
        'stroke-linecap': 'round'
      }));
    }
    const dotColor = h.grade ? (GRADE_COLOR[h.grade] || VOICE_COLOR[h.voice]) : VOICE_COLOR[h.voice];
    hitsGroup.appendChild(svgNode('circle', {
      cx: hx.toFixed(1), cy: y, r: h.grade ? 5.2 : 7,
      fill: dotColor,
      stroke: '#fbfaf5',
      'stroke-width': 1.5
    }));
  }

  // Highlight missed targets in done & replay phases
  if ((phase === 'done' || phase === 'replay') && session && session.missed) {
    for (const m of session.missed) {
      const mx = TL_LEFT + Engine.clamp(m.targetTimeMs / Math.max(1, totalMs), 0, 1) * TL_WIDTH;
      const y = LANE_Y[m.voice];
      hitsGroup.appendChild(svgNode('line', {
        x1: (mx - 5).toFixed(1), y1: y - 5, x2: (mx + 5).toFixed(1), y2: y + 5,
        stroke: '#b03a2e', 'stroke-width': 2.2, 'stroke-linecap': 'round'
      }));
      hitsGroup.appendChild(svgNode('line', {
        x1: (mx + 5).toFixed(1), y1: y - 5, x2: (mx - 5).toFixed(1), y2: y + 5,
        stroke: '#b03a2e', 'stroke-width': 2.2, 'stroke-linecap': 'round'
      }));
    }
  }
}

function pulseTargetMarker(idx) {
  const node = document.querySelector('[data-target="' + idx + '"]');
  if (!node) return;
  const baseR = (phase === 'echo' || phase === 'done' || phase === 'replay') ? '7.5' : '8.5';
  node.setAttribute('r', '12.5');
  node.setAttribute('opacity', '1');
  setTimeout(() => {
    node.setAttribute('r', baseR);
  }, 130);
}

function flashPad(voice) {
  const id = voice === 'kick' ? 'padKick' : voice === 'snare' ? 'padSnare' : 'padHihat';
  const btn = el(id);
  if (!btn) return;
  btn.classList.add('hit');
  clearTimeout(btn._hitTimer);
  btn._hitTimer = setTimeout(() => btn.classList.remove('hit'), 105);
}

function formatSignedMs(ms) {
  if (!Number.isFinite(ms)) return '—';
  if (ms === 0) return '0 ms';
  return (ms > 0 ? '+' : '') + Math.round(ms) + ' ms';
}

function updateDiagUI(stats) {
  const isRecordOnly = mode === 'record' && !session && phase !== 'listen' && phase !== 'countin' && phase !== 'echo' && phase !== 'done' && phase !== 'replay';
  el('diagRow').classList.toggle('record-mode', isRecordOnly);

  const lastCell = el('lastOffset').parentElement;
  if (lastHitInfo) {
    lastCell.setAttribute('data-grade', lastHitInfo.grade);
    el('lastGrade').textContent = tr(lastHitInfo.grade);
    el('lastOffset').textContent = lastHitInfo.deltaMs !== null ? formatSignedMs(lastHitInfo.deltaMs) : tr(lastHitInfo.grade);
  } else {
    lastCell.removeAttribute('data-grade');
    el('lastGrade').textContent = tr('hitsLabel');
    const recHits = customGroove ? customGroove.events.length : activeHits.length;
    el('lastOffset').textContent = isRecordOnly ? String(recHits) + ' / ' + Engine.MAX_EVENTS : '—';
  }

  const idleHint = el('resultIdleHint');
  const statsWrap = el('resultStatsWrap');

  if (stats) {
    el('statAcc').textContent = stats.accuracy + '%';
    el('statCombo').textContent = String(stats.maxCombo);
    if (stats.meanDeltaMs !== null) {
      el('statAvg').textContent = formatSignedMs(stats.meanDeltaMs);
    } else {
      el('statAvg').textContent = '—';
    }
    idleHint.hidden = true;
    statsWrap.hidden = false;
    el('resultRank').textContent = stats.rank;
    el('resultRank').setAttribute('data-rank', stats.rank);
    el('resultBreakdown').textContent = 'P ' + stats.perfect + ' · G ' + stats.good + ' · M ' + stats.miss + ' · X ' + stats.extra;
    el('resultScore').textContent = String(stats.score);
  } else {
    el('statAcc').textContent = '—';
    el('statCombo').textContent = String(currentCombo);
    el('statAvg').textContent = '—';
    statsWrap.hidden = true;
    idleHint.hidden = false;
    idleHint.textContent = isRecordOnly ? tr('recHint') : tr('windowHint');
  }
}

function updateModeTabs() {
  el('modeCampaign').classList.toggle('active', mode === 'campaign');
  el('modeDaily').classList.toggle('active', mode === 'daily');
  el('modeRecord').classList.toggle('active', mode === 'record');
  el('modeCampaign').setAttribute('aria-selected', String(mode === 'campaign'));
  el('modeDaily').setAttribute('aria-selected', String(mode === 'daily'));
  el('modeRecord').setAttribute('aria-selected', String(mode === 'record'));

  el('campaignBar').hidden = mode !== 'campaign';
  el('dailyBar').hidden = mode !== 'daily';
  el('recordBar').hidden = mode !== 'record';
  el('sharedBar').hidden = mode !== 'shared';
}

function updateSubbarUI() {
  const groove = getActiveGroove();
  const barTag = groove.bars + ' ' + tr('barLabel');
  const subTag = groove.subdivision === 12 ? '3T' : '16';
  el('stageMeta').textContent = groove.bpm + ' BPM · ' + barTag + ' · ' + subTag;

  if (mode === 'campaign') {
    const lvNum = levelIndex + 1;
    el('lvlTitle').textContent = 'L' + lvNum + ' · ' + tr(groove.nameKey);
    const best = progress.best[groove.id];
    el('lvlBest').textContent = best ? (best.rank + ' ' + best.acc + '%') : '';
    el('lvlPrev').disabled = levelIndex <= 0;
    el('lvlNext').disabled = levelIndex >= Engine.LEVELS.length - 1;
  } else if (mode === 'daily') {
    const key = groove.dateKey || Engine.todayDateKey();
    el('dailySeed').textContent = '#' + key;
    const best = progress.daily[key];
    el('dailyBest').textContent = best ? (best.rank + ' ' + best.acc + '%') : '';
  } else if (mode === 'record') {
    el('recBpm').textContent = String(recordBpm);
    const cnt = customGroove ? customGroove.events.length : rawRecordHits.length;
    el('recCount').textContent = cnt + ' / ' + Engine.MAX_EVENTS;
    el('bpmDown').disabled = recordBpm <= Engine.MIN_BPM || phase === 'rec' || phase === 'recwait';
    el('bpmUp').disabled = recordBpm >= Engine.MAX_BPM || phase === 'rec' || phase === 'recwait';
  } else if (mode === 'shared' && sharedGroove) {
    el('sharedMeta').textContent = sharedGroove.bpm + ' BPM · ' + sharedGroove.events.length;
  }

  const shareable = (groove.events && groove.events.length > 0);
  const shareBtn = el('shareBtn');
  shareBtn.disabled = !shareable;
  shareBtn.classList.toggle('ready', shareable && (phase === 'done' || phase === 'recReady'));
}

function updatePhaseUI() {
  el('phaseDot').setAttribute('data-phase', phase);
  let labelKey = 'phaseIdle';
  if (phase === 'listen') labelKey = 'phaseListen';
  else if (phase === 'countin') labelKey = 'phaseCountIn';
  else if (phase === 'echo') labelKey = 'phaseEcho';
  else if (phase === 'done') labelKey = 'phaseDone';
  else if (phase === 'replay') labelKey = 'phaseReplay';
  else if (phase === 'recwait') labelKey = 'phaseRecWait';
  else if (phase === 'rec') labelKey = 'phaseRec';
  else if (phase === 'recReady') labelKey = 'phaseRecReady';
  else if (phase === 'preview') labelKey = 'phasePreview';
  el('phaseLabel').textContent = tr(labelKey);

  const primary = el('primaryBtn');
  const pLabel = el('primaryLabel');
  const secondary = el('secondaryBtn');
  const tertiary = el('tertiaryBtn');
  primary.classList.toggle('recording', phase === 'rec' || phase === 'recwait');

  if (mode === 'record') {
    const hasCustom = Boolean(customGroove && customGroove.events.length > 0);
    const busy = phase === 'recwait' || phase === 'rec' || phase === 'preview' || phase === 'listen' || phase === 'countin' || phase === 'echo' || phase === 'replay';
    primary.disabled = busy;
    if (hasCustom) {
      pLabel.textContent = tr('btnTest');
      secondary.hidden = false;
      secondary.textContent = phase === 'done' || phase === 'replay' ? tr('btnReplay') : tr('btnPreview');
      secondary.disabled = busy;
      tertiary.hidden = false;
      tertiary.textContent = tr('clear');
      tertiary.disabled = busy;
    } else {
      pLabel.textContent = tr('btnRec');
      secondary.hidden = true;
      secondary.disabled = true;
      tertiary.hidden = true;
      tertiary.disabled = true;
    }
  } else {
    const busy = phase === 'listen' || phase === 'countin' || phase === 'echo' || phase === 'replay';
    primary.disabled = busy;
    if (phase === 'done' || phase === 'replay') {
      const canAdvance = mode === 'campaign' && levelIndex < Engine.LEVELS.length - 1 && session && session.stats && session.stats.accuracy >= 65;
      pLabel.textContent = canAdvance ? tr('btnNext') : tr('btnRetry');
      secondary.hidden = false;
      secondary.textContent = tr('btnReplay');
      secondary.disabled = busy;
      tertiary.hidden = !canAdvance;
      tertiary.textContent = tr('btnRetry');
      tertiary.disabled = busy;
    } else {
      pLabel.textContent = mode === 'shared' ? tr('btnPlayChallenge') : tr('btnListen');
      secondary.hidden = true;
      secondary.disabled = true;
      tertiary.hidden = true;
      tertiary.disabled = true;
    }
  }
}

function updateMuteUI() {
  el('muteBtn').setAttribute('aria-pressed', String(muted));
  el('muteBtn').setAttribute('aria-label', tr(muted ? 'unmute' : 'mute'));
  el('muteIconOn').hidden = muted;
  el('muteIconOff').hidden = !muted;
}

function refreshAllUI() {
  updateModeTabs();
  updateSubbarUI();
  updatePhaseUI();
  updateMuteUI();
  el('metroToggle').checked = metroEnabled;
  renderTimeline();
  updateDiagUI(session && (phase === 'done' || phase === 'replay') ? session.stats : null);
}

// Round Orchestration
async function startListenAndEcho() {
  const groove = getActiveGroove();
  if (!groove.events || groove.events.length === 0) return;

  cancelScheduled();
  const token = runToken;
  await audio.unlock();
  if (token !== runToken) return;

  session = Engine.createJudgeSession(groove);
  activeHits = [];
  lastHitInfo = null;
  currentCombo = 0;

  const beatMs = Engine.beatDurationMs(groove.bpm);
  const totalMs = Engine.totalDurationMs(groove);
  const leadSec = 0.08;
  const ctxTime = audio.getAudioTimeSec();
  const baseAudioSec = ctxTime !== null ? ctxTime + leadSec : null;
  const basePerfMs = performance.now() + leadSec * 1000;

  const countInStartMs = totalMs;
  const echoStartOffsetMs = countInStartMs + beatMs * 4;

  // Pre-anchor echo beat-1 zero point so early taps during late count-in (-130ms) register accurately.
  audioEpochSec = baseAudioSec !== null ? baseAudioSec + echoStartOffsetMs / 1000 : null;
  perfEpochMs = basePerfMs + echoStartOffsetMs;

  setPhase('listen');
  updateSubbarUI();
  updateDiagUI(null);
  renderTimeline();

  // Play AI Demo groove with WebAudio lookahead scheduling
  scheduleTimeout(() => {
    startPlayhead(totalMs, token, baseAudioSec, basePerfMs);
  }, leadSec * 1000, token);

  groove.events.forEach((ev, idx) => {
    if (baseAudioSec !== null) {
      audio.playVoice(ev.voice, baseAudioSec + ev.timeMs / 1000);
    } else {
      scheduleTimeout(() => audio.playVoice(ev.voice), leadSec * 1000 + ev.timeMs, token);
    }
    scheduleTimeout(() => {
      flashPad(ev.voice);
      pulseTargetMarker(idx);
    }, leadSec * 1000 + ev.timeMs, token);
  });

  // Subtle count-in (4 beats) transitioning smoothly into player's echo turn
  scheduleTimeout(() => {
    setPhase('countin');
    renderTimeline();
  }, leadSec * 1000 + countInStartMs, token);

  for (let b = 0; b < 4; b++) {
    const tMs = countInStartMs + b * beatMs;
    if (baseAudioSec !== null) {
      audio.triggerClick(baseAudioSec + tMs / 1000, b === 0);
    } else {
      scheduleTimeout(() => audio.triggerClick(undefined, b === 0), leadSec * 1000 + tMs, token);
    }
    scheduleTimeout(() => {
      el('phaseLabel').textContent = tr('phaseCountIn') + ' ' + (b + 1);
    }, leadSec * 1000 + tMs, token);
  }

  scheduleTimeout(() => {
    setPhase('echo');
    renderTimeline();
    startPlayhead(totalMs, token, audioEpochSec, perfEpochMs);

    if (metroEnabled) {
      const totalBeats = 4 * (groove.bars || 1);
      for (let b = 0; b < totalBeats; b++) {
        const beatOffsetSec = b * (beatMs / 1000);
        if (audioEpochSec !== null) {
          audio.triggerClick(audioEpochSec + beatOffsetSec, b % 4 === 0);
        } else {
          scheduleTimeout(() => audio.triggerClick(undefined, b % 4 === 0), b * beatMs, token);
        }
      }
    }
  }, leadSec * 1000 + echoStartOffsetMs, token);

  // Give a small grace tail (170ms) so slightly late final hits still register cleanly
  scheduleTimeout(() => {
    finishEchoRound();
  }, leadSec * 1000 + echoStartOffsetMs + totalMs + 170, token);
}

// Replay only the reference demo while preserving the player's last hit overlay & score banner
async function replayDemoOnly() {
  const groove = (session && session.groove) ? session.groove : getActiveGroove();
  if (!groove.events || groove.events.length === 0) return;

  cancelScheduled();
  const token = runToken;
  await audio.unlock();
  if (token !== runToken) return;

  const totalMs = Engine.totalDurationMs(groove);
  const leadSec = 0.06;
  const ctxTime = audio.getAudioTimeSec();
  const baseAudioSec = ctxTime !== null ? ctxTime + leadSec : null;
  const basePerfMs = performance.now() + leadSec * 1000;

  setPhase('replay');
  renderTimeline();
  updateDiagUI(session ? session.stats : null);

  scheduleTimeout(() => {
    startPlayhead(totalMs, token, baseAudioSec, basePerfMs);
  }, leadSec * 1000, token);

  groove.events.forEach((ev, idx) => {
    if (baseAudioSec !== null) {
      audio.playVoice(ev.voice, baseAudioSec + ev.timeMs / 1000);
    } else {
      scheduleTimeout(() => audio.playVoice(ev.voice), leadSec * 1000 + ev.timeMs, token);
    }
    scheduleTimeout(() => {
      flashPad(ev.voice);
      pulseTargetMarker(idx);
    }, leadSec * 1000 + ev.timeMs, token);
  });

  scheduleTimeout(() => {
    setPhase('done');
    renderTimeline();
    updateDiagUI(session ? session.stats : null);
  }, leadSec * 1000 + totalMs + 120, token);
}

function finishEchoRound() {
  if (!session) return;
  const stats = Engine.finalizeSession(session);
  setPhase('done');

  // Persist best records
  const groove = session.groove;
  if (mode === 'campaign') {
    const prev = progress.best[groove.id];
    if (!prev || stats.accuracy > prev.acc || (stats.accuracy === prev.acc && stats.score > prev.score)) {
      progress.best[groove.id] = {
        acc: stats.accuracy,
        score: stats.score,
        rank: stats.rank,
        meanAbs: stats.meanAbsMs
      };
      saveProgress();
    }
  } else if (mode === 'daily' && groove.dateKey) {
    const prev = progress.daily[groove.dateKey];
    if (!prev || stats.accuracy > prev.acc || (stats.accuracy === prev.acc && stats.score > prev.score)) {
      progress.daily[groove.dateKey] = {
        acc: stats.accuracy,
        score: stats.score,
        rank: stats.rank
      };
      saveProgress();
    }
  }

  updateSubbarUI();
  updateDiagUI(stats);
  renderTimeline();
}

async function startRecording() {
  cancelScheduled();
  const token = runToken;
  await audio.unlock();
  if (token !== runToken) return;

  session = null;
  rawRecordHits = [];
  activeHits = [];
  lastHitInfo = null;
  customGroove = null;

  const beatMs = Engine.beatDurationMs(recordBpm);
  const barMs = Engine.barDurationMs(recordBpm);
  const leadSec = 0.08;
  const ctxTime = audio.getAudioTimeSec();
  const baseAudioSec = ctxTime !== null ? ctxTime + leadSec : null;
  const basePerfMs = performance.now() + leadSec * 1000;
  const recStartMs = beatMs * 4;

  // Pre-anchor recording beat-1 zero point so early beat-1 hits during count-in are captured.
  audioEpochSec = baseAudioSec !== null ? baseAudioSec + recStartMs / 1000 : null;
  perfEpochMs = basePerfMs + recStartMs;

  setPhase('recwait');
  updateSubbarUI();
  updateDiagUI(null);
  renderTimeline();

  for (let b = 0; b < 4; b++) {
    const tMs = b * beatMs;
    if (baseAudioSec !== null) audio.triggerClick(baseAudioSec + tMs / 1000, b === 0);
    else scheduleTimeout(() => audio.triggerClick(undefined, b === 0), leadSec * 1000 + tMs, token);
    scheduleTimeout(() => {
      el('phaseLabel').textContent = tr('phaseRecWait') + ' ' + (b + 1);
    }, leadSec * 1000 + tMs, token);
  }

  scheduleTimeout(() => {
    setPhase('rec');
    startPlayhead(barMs, token, audioEpochSec, perfEpochMs);

    for (let b = 0; b < 4; b++) {
      if (audioEpochSec !== null) audio.triggerClick(audioEpochSec + (b * beatMs) / 1000, b === 0);
      else scheduleTimeout(() => audio.triggerClick(undefined, b === 0), b * beatMs, token);
    }
  }, leadSec * 1000 + recStartMs, token);

  scheduleTimeout(() => {
    if (rawRecordHits.length === 0) {
      setPhase('idle');
      showToast(tr('recEmpty'));
    } else {
      customGroove = Engine.normalizeRecordedHits(rawRecordHits, recordBpm);
      activeHits = [];
      setPhase('recReady');
    }
    updateSubbarUI();
    updateDiagUI(null);
    renderTimeline();
  }, leadSec * 1000 + recStartMs + barMs + 140, token);
}

async function previewCustomGroove() {
  if (!customGroove || !customGroove.events.length) return;
  cancelScheduled();
  const token = runToken;
  await audio.unlock();
  if (token !== runToken) return;

  const totalMs = Engine.totalDurationMs(customGroove);
  const leadSec = 0.06;
  const ctxTime = audio.getAudioTimeSec();
  const baseAudioSec = ctxTime !== null ? ctxTime + leadSec : null;
  const basePerfMs = performance.now() + leadSec * 1000;

  setPhase('preview');
  renderTimeline();
  scheduleTimeout(() => startPlayhead(totalMs, token, baseAudioSec, basePerfMs), leadSec * 1000, token);

  customGroove.events.forEach((ev, idx) => {
    if (baseAudioSec !== null) audio.playVoice(ev.voice, baseAudioSec + ev.timeMs / 1000);
    else scheduleTimeout(() => audio.playVoice(ev.voice), leadSec * 1000 + ev.timeMs, token);
    scheduleTimeout(() => {
      flashPad(ev.voice);
      pulseTargetMarker(idx);
    }, leadSec * 1000 + ev.timeMs, token);
  });

  scheduleTimeout(() => {
    setPhase('recReady');
    updateSubbarUI();
    renderTimeline();
  }, leadSec * 1000 + totalMs + 120, token);
}

// Instant drum pad hit handler (multi-touch & keyboard)
function triggerPad(voice) {
  audio.unlock();
  audio.playVoice(voice);
  flashPad(voice);

  if ((phase === 'echo' || phase === 'countin') && session) {
    const elapsedMs = getElapsedFromEpochMs();
    if (elapsedMs >= -Engine.WINDOWS.miss && elapsedMs <= session.durationMs + 170) {
      const record = Engine.judgeHit(session, voice, elapsedMs);
      if (record) {
        activeHits.push(record);
        lastHitInfo = { grade: record.grade, deltaMs: record.deltaMs };
        if (record.grade === 'perfect' || record.grade === 'good') currentCombo++;
        else currentCombo = 0;
        renderTimeline();
        updateDiagUI(null);
      }
    }
  } else if (phase === 'rec' || phase === 'recwait') {
    const elapsedMs = getElapsedFromEpochMs();
    const barMs = Engine.barDurationMs(recordBpm);
    if (elapsedMs >= -80 && elapsedMs <= barMs + 100 && rawRecordHits.length < Engine.MAX_EVENTS) {
      const hit = { voice, timeMs: Engine.clamp(Math.round(elapsedMs), 0, Math.round(barMs) - 1) };
      rawRecordHits.push(hit);
      activeHits.push(hit);
      el('recCount').textContent = rawRecordHits.length + ' / ' + Engine.MAX_EVENTS;
      el('lastOffset').textContent = rawRecordHits.length + ' / ' + Engine.MAX_EVENTS;
      renderTimeline();
    }
  }
}

// Share current groove as #r=... link
async function shareCurrentGroove() {
  const groove = getActiveGroove();
  const encoded = Engine.encodeGroove(groove);
  if (!encoded) {
    showToast(tr('recEmpty'));
    return;
  }
  const url = (location.protocol === 'file:' ? 'https://peterkuo.github.io/beat-echo/' : location.origin + location.pathname) + '#r=' + encoded;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      showToast(tr('copied'));
      return;
    }
  } catch {}
  try {
    const area = document.createElement('textarea');
    area.value = url;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    showToast(tr(ok ? 'copied' : 'copyFailed'));
  } catch {
    showToast(tr('copyFailed'));
  }
}

function switchMode(nextMode) {
  if (mode === nextMode && nextMode !== 'shared') return;
  cancelScheduled();
  mode = nextMode;
  session = null;
  activeHits = [];
  lastHitInfo = null;
  currentCombo = 0;
  setPhase(nextMode === 'record' && customGroove && customGroove.events.length ? 'recReady' : 'idle');
  refreshAllUI();
}

function loadHashChallenge() {
  const rawHash = location.hash;
  if (!rawHash || !rawHash.includes('r=')) return false;
  const decoded = Engine.parseHashGroove(rawHash);
  if (!decoded) {
    showToast(tr('badLink'));
    return false;
  }
  sharedGroove = decoded;
  switchMode('shared');
  showToast(tr('sharedHint'));
  return true;
}

// Translations (including webapp-kit feedback link via setAttribute)
function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
  el('shareBtn').setAttribute('aria-label', t.btnShare);
  el('lvlPrev').setAttribute('aria-label', code === 'zh-TW' ? '上一關' : 'Previous level');
  el('lvlNext').setAttribute('aria-label', code === 'zh-TW' ? '下一關' : 'Next level');
  el('bpmDown').setAttribute('aria-label', '− BPM');
  el('bpmUp').setAttribute('aria-label', '+ BPM');
  for (const node of document.querySelectorAll('[data-text]')) {
    const k = node.dataset.text;
    if (t[k]) node.textContent = t[k];
  }
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'beat-echo', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  refreshAllUI();
}

// Wire events
el('version').textContent = RELEASE + ' · Beta';
language.onchange = () => {
  choice = matchLanguage(language.value);
  if (choice) writeStore(LANG_KEY, choice);
  else removeStore(LANG_KEY);
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};
window.addEventListener('languagechange', () => { if (!choice) translate(); });

function resetConfirmState() {
  resetConfirming = false;
  clearTimeout(resetConfirmTimer);
  const btn = el('resetProgress');
  if (btn) {
    btn.classList.remove('confirming');
    btn.textContent = tr('resetProgress');
  }
}

el('help').onclick = () => {
  resetConfirmState();
  dialog.showModal();
};
el('close').onclick = () => {
  resetConfirmState();
  dialog.close();
};
dialog.addEventListener('close', resetConfirmState);
el('muteBtn').onclick = () => {
  muted = !muted;
  audio.unlock();
  audio.setMuted(muted);
  writeStore(MUTE_KEY, muted ? '1' : '0');
  updateMuteUI();
};

el('metroToggle').onchange = () => {
  metroEnabled = el('metroToggle').checked;
  writeStore(METRO_KEY, metroEnabled ? '1' : '0');
};

el('resetProgress').onclick = () => {
  const btn = el('resetProgress');
  if (!resetConfirming) {
    resetConfirming = true;
    btn.classList.add('confirming');
    btn.textContent = tr('resetConfirm');
    clearTimeout(resetConfirmTimer);
    resetConfirmTimer = setTimeout(resetConfirmState, 3000);
    return;
  }
  resetConfirmState();
  progress = Engine.sanitizeProgress(null);
  removeStore(PROG_KEY);
  updateSubbarUI();
  showToast(tr('resetDone'));
};

el('modeCampaign').onclick = () => switchMode('campaign');
el('modeDaily').onclick = () => switchMode('daily');
el('modeRecord').onclick = () => switchMode('record');
el('shareBtn').onclick = () => shareCurrentGroove();

el('lvlPrev').onclick = () => {
  if (levelIndex <= 0) return;
  cancelScheduled();
  levelIndex--;
  session = null;
  activeHits = [];
  lastHitInfo = null;
  currentCombo = 0;
  setPhase('idle');
  refreshAllUI();
};

el('lvlNext').onclick = () => {
  if (levelIndex >= Engine.LEVELS.length - 1) return;
  cancelScheduled();
  levelIndex++;
  session = null;
  activeHits = [];
  lastHitInfo = null;
  currentCombo = 0;
  setPhase('idle');
  refreshAllUI();
};

function adjustRecordBpm(delta) {
  const nextBpm = Engine.clamp(recordBpm + delta, Engine.MIN_BPM, Engine.MAX_BPM);
  if (nextBpm === recordBpm) return;
  cancelScheduled();
  recordBpm = nextBpm;
  session = null;
  activeHits = [];
  lastHitInfo = null;
  currentCombo = 0;
  if (customGroove && customGroove.events.length > 0) {
    customGroove = Engine.scaleGrooveBpm(customGroove, recordBpm);
    setPhase('recReady');
  } else {
    rawRecordHits = [];
    setPhase('idle');
  }
  refreshAllUI();
}

el('bpmDown').onclick = () => adjustRecordBpm(-4);
el('bpmUp').onclick = () => adjustRecordBpm(4);

el('exitShared').onclick = () => {
  sharedGroove = null;
  if (location.protocol !== 'file:' && location.hash) {
    history.replaceState(null, '', location.pathname + location.search);
  }
  switchMode('campaign');
};

el('primaryBtn').onclick = () => {
  if (mode === 'record') {
    if (customGroove && customGroove.events.length > 0) {
      startListenAndEcho();
    } else {
      startRecording();
    }
    return;
  }
  if (phase === 'done' && mode === 'campaign' && levelIndex < Engine.LEVELS.length - 1 && session && session.stats && session.stats.accuracy >= 65) {
    levelIndex++;
    session = null;
    activeHits = [];
    lastHitInfo = null;
    currentCombo = 0;
  }
  startListenAndEcho();
};

el('secondaryBtn').onclick = () => {
  if (mode === 'record') {
    if (phase === 'done' && session) {
      replayDemoOnly();
    } else if (customGroove && customGroove.events.length > 0) {
      previewCustomGroove();
    }
    return;
  }
  if (phase === 'done') {
    replayDemoOnly();
  }
};

el('tertiaryBtn').onclick = () => {
  if (mode === 'record') {
    cancelScheduled();
    customGroove = null;
    rawRecordHits = [];
    session = null;
    activeHits = [];
    lastHitInfo = null;
    currentCombo = 0;
    setPhase('idle');
    refreshAllUI();
    return;
  }
  startListenAndEcho();
};

// Multi-touch zero-latency drum pad wiring
for (const [id, voice] of [['padKick', 'kick'], ['padSnare', 'snare'], ['padHihat', 'hihat']]) {
  const btn = el(id);
  let pointerFiredAt = 0;
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    pointerFiredAt = performance.now();
    triggerPad(voice);
  });
  btn.addEventListener('click', () => {
    if (performance.now() - pointerFiredAt < 350) return;
    triggerPad(voice);
  });
}

// Keyboard shortcuts: D/F/J drum pads, Space start/retry, R replay
document.addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (dialog.open) return;
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'select' || tag === 'textarea') return;

  const key = e.key.toLowerCase();
  if (key === 'd') { e.preventDefault(); triggerPad('kick'); }
  else if (key === 'f') { e.preventDefault(); triggerPad('snare'); }
  else if (key === 'j') { e.preventDefault(); triggerPad('hihat'); }
  else if (key === ' ') {
    e.preventDefault();
    if (!el('primaryBtn').disabled) el('primaryBtn').click();
  } else if (key === 'r') {
    e.preventDefault();
    if (!el('secondaryBtn').disabled) el('secondaryBtn').click();
  }
});

window.addEventListener('hashchange', loadHashChallenge);

// Initial boot
translate();
if (!loadHashChallenge()) {
  refreshAllUI();
}

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
