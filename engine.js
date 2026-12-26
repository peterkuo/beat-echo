'use strict';

(function (root) {
  const VOICES = ['kick', 'snare', 'hihat'];
  const VOICE_INDEX = { kick: 0, snare: 1, hihat: 2 };
  const WINDOWS = { perfect: 25, good: 60, miss: 130 };
  const MAX_EVENTS = 32;
  const MIN_BPM = 60;
  const MAX_BPM = 160;
  const BASE64_URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function beatDurationMs(bpm) {
    return 60000 / bpm;
  }

  function barDurationMs(bpm) {
    return (60000 / bpm) * 4;
  }

  function totalDurationMs(groove) {
    return barDurationMs(groove.bpm) * (groove.bars || 1);
  }

  function stepsToEvents(bpm, subdivision, pattern) {
    const barMs = barDurationMs(bpm);
    const stepMs = barMs / subdivision;
    const events = [];
    for (const [step, voice] of pattern) {
      if (!Object.hasOwn(VOICE_INDEX, voice)) continue;
      events.push({
        voice,
        step,
        timeMs: Math.round(step * stepMs)
      });
    }
    return sortEvents(events);
  }

  function sortEvents(events) {
    return events.slice().sort((a, b) => {
      if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
      return VOICE_INDEX[a.voice] - VOICE_INDEX[b.voice];
    });
  }

  function makeLevel(id, nameKey, bpm, bars, subdivision, pattern) {
    return {
      id,
      nameKey,
      bpm,
      bars,
      subdivision,
      events: stepsToEvents(bpm, subdivision, pattern)
    };
  }

  // 10 handcrafted grooves progressing from simple four-on-the-floor to syncopated funk, triplets and 2-bar breaks.
  const LEVELS = [
    makeLevel('l1', 'lvl1', 90, 1, 16, [
      [0, 'kick'], [0, 'hihat'],
      [4, 'snare'],
      [8, 'kick'], [8, 'hihat'],
      [12, 'snare']
    ]),
    makeLevel('l2', 'lvl2', 96, 1, 16, [
      [0, 'kick'], [2, 'hihat'],
      [4, 'snare'], [6, 'hihat'],
      [8, 'kick'], [10, 'hihat'],
      [12, 'snare'], [14, 'hihat']
    ]),
    makeLevel('l3', 'lvl3', 96, 1, 16, [
      [0, 'kick'], [0, 'hihat'],
      [2, 'hihat'],
      [4, 'snare'],
      [7, 'kick'],
      [8, 'kick'], [8, 'hihat'],
      [12, 'snare'], [14, 'hihat']
    ]),
    makeLevel('l4', 'lvl4', 100, 1, 16, [
      [0, 'kick'], [2, 'hihat'],
      [4, 'snare'], [6, 'kick'],
      [8, 'hihat'], [10, 'kick'],
      [12, 'snare'], [14, 'hihat']
    ]),
    makeLevel('l5', 'lvl5', 104, 1, 16, [
      [0, 'kick'], [2, 'hihat'],
      [3, 'kick'],
      [4, 'snare'], [6, 'hihat'],
      [8, 'kick'], [10, 'hihat'],
      [11, 'kick'],
      [12, 'snare'], [14, 'hihat'], [15, 'snare']
    ]),
    makeLevel('l6', 'lvl6', 98, 1, 16, [
      [0, 'kick'], [0, 'hihat'],
      [2, 'hihat'],
      [4, 'snare'],
      [6, 'kick'], [8, 'hihat'],
      [9, 'snare'],
      [10, 'kick'],
      [12, 'snare'], [12, 'hihat'],
      [14, 'hihat']
    ]),
    // Triplet shuffle (12 steps per bar: 4 beats x 3 subdivisions)
    makeLevel('l7', 'lvl7', 92, 1, 12, [
      [0, 'kick'], [0, 'hihat'],
      [2, 'hihat'],
      [3, 'snare'], [5, 'hihat'],
      [6, 'kick'], [6, 'hihat'],
      [8, 'hihat'],
      [9, 'snare'], [11, 'hihat']
    ]),
    makeLevel('l8', 'lvl8', 88, 1, 12, [
      [0, 'kick'], [2, 'hihat'],
      [3, 'snare'], [5, 'kick'],
      [6, 'hihat'], [8, 'kick'],
      [9, 'snare'], [10, 'hihat'],
      [11, 'snare']
    ]),
    // 2-bar syncopated breakbeat (32 16th steps)
    makeLevel('l9', 'lvl9', 98, 2, 16, [
      [0, 'kick'], [0, 'hihat'],
      [4, 'snare'], [6, 'kick'],
      [8, 'hihat'], [10, 'kick'],
      [12, 'snare'], [14, 'hihat'],
      [16, 'kick'], [18, 'hihat'],
      [20, 'snare'], [22, 'hihat'],
      [24, 'kick'], [25, 'kick'],
      [28, 'snare'], [30, 'kick'], [31, 'snare']
    ]),
    // 2-bar triplet & ghost finale (24 triplet steps)
    makeLevel('l10', 'lvl10', 96, 2, 12, [
      [0, 'kick'], [0, 'hihat'],
      [2, 'hihat'], [3, 'snare'],
      [5, 'kick'], [6, 'kick'],
      [8, 'hihat'], [9, 'snare'], [11, 'hihat'],
      [12, 'kick'], [14, 'hihat'],
      [15, 'snare'], [17, 'kick'],
      [18, 'hihat'], [20, 'kick'],
      [21, 'snare'], [22, 'hihat'], [23, 'snare']
    ])
  ];

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function todayDateKey(date) {
    const d = date instanceof Date ? date : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function getDailyGroove(dateKey) {
    const key = /^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || '')) ? String(dateKey) : todayDateKey();
    const rng = mulberry32(hashString('beat-echo-daily:' + key));
    const isTriplet = rng() < 0.35;
    const subdivision = isTriplet ? 12 : 16;
    const bpm = isTriplet ? 86 + Math.floor(rng() * 19) : 92 + Math.floor(rng() * 21);
    const pattern = [];
    const used = new Map();

    function add(step, voice) {
      if (step < 0 || step >= subdivision) return;
      const list = used.get(step) || [];
      if (list.includes(voice) || list.length >= 2) return;
      list.push(voice);
      used.set(step, list);
      pattern.push([step, voice]);
    }

    // Anchor downbeat and backbeat so every daily groove feels musical.
    add(0, 'kick');
    const beat2 = subdivision / 4;
    const beat3 = subdivision / 2;
    const beat4 = (subdivision * 3) / 4;
    add(beat2, 'snare');
    add(beat4, 'snare');

    if (rng() < 0.72) add(beat3, 'kick');
    if (rng() < 0.65) add(0, 'hihat');

    // Syncopated kicks
    const kickPool = isTriplet ? [5, 8, 10, 11] : [3, 6, 7, 10, 11, 14];
    const kickCount = 1 + (rng() < 0.65 ? 1 : 0);
    for (let i = 0; i < kickCount; i++) {
      const idx = Math.floor(rng() * kickPool.length);
      add(kickPool.splice(idx, 1)[0], 'kick');
    }

    // Crisp hi-hat pulse / skips
    const hatPool = isTriplet ? [2, 5, 6, 8, 11] : [2, 4, 6, 8, 10, 12, 14];
    const hatCount = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < hatCount && hatPool.length; i++) {
      const idx = Math.floor(rng() * hatPool.length);
      add(hatPool.splice(idx, 1)[0], 'hihat');
    }

    // Occasional ghost snare turnaround
    if (rng() < 0.55) {
      const ghostPool = isTriplet ? [7, 11] : [7, 9, 13, 15];
      add(ghostPool[Math.floor(rng() * ghostPool.length)], 'snare');
    }

    return {
      id: 'daily-' + key,
      dateKey: key,
      nameKey: 'dailyTitle',
      bpm,
      bars: 1,
      subdivision,
      events: stepsToEvents(bpm, subdivision, pattern)
    };
  }

  function bytesToBase64Url(bytes) {
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const has1 = i + 1 < bytes.length;
      const has2 = i + 2 < bytes.length;
      const b1 = has1 ? bytes[i + 1] : 0;
      const b2 = has2 ? bytes[i + 2] : 0;
      out += BASE64_URL[b0 >> 2];
      out += BASE64_URL[((b0 & 3) << 4) | (b1 >> 4)];
      if (has1) out += BASE64_URL[((b1 & 15) << 2) | (b2 >> 6)];
      if (has2) out += BASE64_URL[b2 & 63];
    }
    return out;
  }

  function base64UrlToBytes(str) {
    if (typeof str !== 'string' || str.length === 0 || str.length > 200) return null;
    if (!/^[A-Za-z0-9\-_]+$/.test(str)) return null;
    if (str.length % 4 === 1) return null;
    const out = [];
    for (let i = 0; i < str.length; i += 4) {
      const c0 = BASE64_URL.indexOf(str[i]);
      const c1 = BASE64_URL.indexOf(str[i + 1]);
      const c2 = i + 2 < str.length ? BASE64_URL.indexOf(str[i + 2]) : -1;
      const c3 = i + 3 < str.length ? BASE64_URL.indexOf(str[i + 3]) : -1;
      if (c0 < 0 || c1 < 0) return null;
      out.push((c0 << 2) | (c1 >> 4));
      if (c2 >= 0) out.push(((c1 & 15) << 4) | (c2 >> 2));
      if (c3 >= 0) out.push(((c2 & 3) << 6) | c3);
    }
    return Uint8Array.from(out);
  }

  // Binary format v1: [flags, bpm, count] + count * uint16((deltaMs << 4) | (voiceIdx << 2))
  // flags: bits 0-3 = version (1), bit 4 = bars===2, bit 5 = subdivision===12
  function encodeGroove(groove) {
    if (!groove || !Array.isArray(groove.events)) return null;
    const bpm = Math.round(clamp(Number(groove.bpm) || 96, MIN_BPM, MAX_BPM));
    const bars = groove.bars === 2 ? 2 : 1;
    const subdivision = groove.subdivision === 12 ? 12 : 16;
    const maxMs = Math.round(barDurationMs(bpm) * bars);

    const cleaned = sortEvents(
      groove.events
        .filter(ev => ev && Object.hasOwn(VOICE_INDEX, ev.voice) && Number.isFinite(ev.timeMs))
        .map(ev => ({
          voice: ev.voice,
          timeMs: clamp(Math.round(ev.timeMs), 0, Math.max(0, maxMs - 1))
        }))
    ).slice(0, MAX_EVENTS);

    if (cleaned.length === 0) return null;
    const bytes = new Uint8Array(3 + cleaned.length * 2);
    bytes[0] = 1 | (bars === 2 ? 0x10 : 0) | (subdivision === 12 ? 0x20 : 0);
    bytes[1] = bpm;
    bytes[2] = cleaned.length;

    let prevMs = 0;
    for (let i = 0; i < cleaned.length; i++) {
      const ev = cleaned[i];
      const delta = ev.timeMs - prevMs;
      if (delta < 0 || delta > 4095) return null;
      prevMs = ev.timeMs;
      const word = (delta << 4) | (VOICE_INDEX[ev.voice] << 2);
      bytes[3 + i * 2] = (word >> 8) & 0xff;
      bytes[4 + i * 2] = word & 0xff;
    }
    return bytesToBase64Url(bytes);
  }

  function decodeGroove(token) {
    const bytes = base64UrlToBytes(token);
    if (!bytes || bytes.length < 5) return null;
    const flags = bytes[0];
    if ((flags & 0x0f) !== 1) return null;
    if ((flags & 0xc0) !== 0) return null;
    const bars = (flags & 0x10) ? 2 : 1;
    const subdivision = (flags & 0x20) ? 12 : 16;
    const bpm = bytes[1];
    const count = bytes[2];
    if (bpm < MIN_BPM || bpm > MAX_BPM) return null;
    if (count < 1 || count > MAX_EVENTS) return null;
    if (bytes.length !== 3 + count * 2) return null;

    const maxMs = Math.round(barDurationMs(bpm) * bars);
    const events = [];
    let currentMs = 0;
    for (let i = 0; i < count; i++) {
      const word = (bytes[3 + i * 2] << 8) | bytes[4 + i * 2];
      const reserved = word & 0x03;
      if (reserved !== 0) return null;
      const voiceIdx = (word >> 2) & 0x03;
      if (voiceIdx > 2) return null;
      const delta = word >> 4;
      currentMs += delta;
      if (currentMs >= maxMs + 4) return null;
      events.push({
        voice: VOICES[voiceIdx],
        timeMs: clamp(currentMs, 0, Math.max(0, maxMs - 1))
      });
    }

    return {
      id: 'shared',
      nameKey: 'sharedTitle',
      bpm,
      bars,
      subdivision,
      events
    };
  }

  function parseHashGroove(hash) {
    if (typeof hash !== 'string' || !hash) return null;
    const raw = hash.startsWith('#') ? hash.slice(1) : hash;
    const params = new URLSearchParams(raw);
    const token = params.get('r');
    if (!token) return null;
    return decodeGroove(token);
  }

  function normalizeRecordedHits(rawHits, bpm) {
    const safeBpm = Math.round(clamp(Number(bpm) || 96, MIN_BPM, MAX_BPM));
    const maxMs = Math.round(barDurationMs(safeBpm));
    const sorted = sortEvents(
      (Array.isArray(rawHits) ? rawHits : [])
        .filter(h => h && Object.hasOwn(VOICE_INDEX, h.voice) && Number.isFinite(h.timeMs))
        .map(h => ({
          voice: h.voice,
          timeMs: clamp(Math.round(h.timeMs), 0, maxMs - 1)
        }))
    );

    // Filter accidental contact double-bounce (< 35ms on same voice)
    const deduped = [];
    const lastByVoice = { kick: -1000, snare: -1000, hihat: -1000 };
    for (const ev of sorted) {
      if (ev.timeMs - lastByVoice[ev.voice] < 35) continue;
      lastByVoice[ev.voice] = ev.timeMs;
      deduped.push(ev);
      if (deduped.length >= MAX_EVENTS) break;
    }

    return {
      id: 'custom',
      nameKey: 'customTitle',
      bpm: safeBpm,
      bars: 1,
      subdivision: 16,
      events: deduped
    };
  }

  function scaleGrooveBpm(groove, newBpm) {
    if (!groove || !Array.isArray(groove.events)) return null;
    const oldBpm = Math.round(clamp(Number(groove.bpm) || 96, MIN_BPM, MAX_BPM));
    const safeNewBpm = Math.round(clamp(Number(newBpm) || oldBpm, MIN_BPM, MAX_BPM));
    const bars = groove.bars === 2 ? 2 : 1;
    const ratio = oldBpm / safeNewBpm;
    const maxMs = Math.round(barDurationMs(safeNewBpm) * bars);
    const events = sortEvents(
      groove.events
        .filter(ev => ev && Object.hasOwn(VOICE_INDEX, ev.voice) && Number.isFinite(ev.timeMs))
        .map(ev => ({
          voice: ev.voice,
          timeMs: clamp(Math.round(ev.timeMs * ratio), 0, Math.max(0, maxMs - 1))
        }))
    ).slice(0, MAX_EVENTS);
    return {
      id: groove.id || 'custom',
      nameKey: groove.nameKey || 'customTitle',
      bpm: safeNewBpm,
      bars,
      subdivision: groove.subdivision === 12 ? 12 : 16,
      events
    };
  }

  function createJudgeSession(groove) {
    const targetEvents = sortEvents(groove.events || []).map((ev, index) => ({
      index,
      voice: ev.voice,
      timeMs: ev.timeMs
    }));
    return {
      groove,
      durationMs: totalDurationMs(groove),
      targetEvents,
      matched: targetEvents.map(() => false),
      hits: [],
      missed: [],
      stats: null
    };
  }

  function judgeHit(session, voice, timeMs) {
    if (!Object.hasOwn(VOICE_INDEX, voice) || !Number.isFinite(timeMs)) return null;
    const roundedMs = Math.round(timeMs);
    let bestIdx = -1;
    let bestAbs = Infinity;

    for (let i = 0; i < session.targetEvents.length; i++) {
      if (session.matched[i]) continue;
      const target = session.targetEvents[i];
      if (target.voice !== voice) continue;
      const absDiff = Math.abs(roundedMs - target.timeMs);
      if (absDiff <= WINDOWS.miss && absDiff < bestAbs) {
        bestAbs = absDiff;
        bestIdx = i;
      }
    }

    let record;
    if (bestIdx !== -1) {
      session.matched[bestIdx] = true;
      const target = session.targetEvents[bestIdx];
      const deltaMs = roundedMs - target.timeMs;
      const abs = Math.abs(deltaMs);
      const grade = abs <= WINDOWS.perfect ? 'perfect' : abs <= WINDOWS.good ? 'good' : 'miss';
      record = {
        voice,
        timeMs: roundedMs,
        targetIndex: bestIdx,
        targetTimeMs: target.timeMs,
        deltaMs,
        grade
      };
    } else {
      record = {
        voice,
        timeMs: roundedMs,
        targetIndex: -1,
        targetTimeMs: null,
        deltaMs: null,
        grade: 'extra'
      };
    }
    session.hits.push(record);
    return record;
  }

  function finalizeSession(session) {
    const missed = [];
    for (let i = 0; i < session.targetEvents.length; i++) {
      if (!session.matched[i]) {
        const target = session.targetEvents[i];
        missed.push({
          voice: target.voice,
          targetIndex: i,
          targetTimeMs: target.timeMs,
          deltaMs: null,
          grade: 'miss'
        });
      }
    }
    session.missed = missed;

    const totalTargets = session.targetEvents.length;
    let perfect = 0;
    let good = 0;
    let lateMiss = 0;
    let extra = 0;
    let deltaSum = 0;
    let absSum = 0;
    let matchedCount = 0;

    // Combo in chronological order of hits and missed targets
    const timeline = [];
    for (const h of session.hits) {
      if (h.grade === 'perfect') perfect++;
      else if (h.grade === 'good') good++;
      else if (h.grade === 'miss') lateMiss++;
      else if (h.grade === 'extra') extra++;

      if (h.deltaMs !== null) {
        deltaSum += h.deltaMs;
        absSum += Math.abs(h.deltaMs);
        matchedCount++;
      }
      timeline.push({ t: h.targetTimeMs ?? h.timeMs, ok: h.grade === 'perfect' || h.grade === 'good' });
    }
    for (const m of missed) {
      timeline.push({ t: m.targetTimeMs, ok: false });
    }
    timeline.sort((a, b) => a.t - b.t);

    let combo = 0;
    let maxCombo = 0;
    for (const item of timeline) {
      if (item.ok) {
        combo++;
        if (combo > maxCombo) maxCombo = combo;
      } else {
        combo = 0;
      }
    }

    const denom = Math.max(1, totalTargets + extra);
    const accuracy = Math.round(clamp(((perfect * 100 + good * 60) / denom), 0, 100));
    const score = Math.max(0, perfect * 100 + good * 60 + maxCombo * 15 - extra * 25);
    const meanDeltaMs = matchedCount > 0 ? Math.round(deltaSum / matchedCount) : null;
    const meanAbsMs = matchedCount > 0 ? Math.round(absSum / matchedCount) : null;
    const rank = accuracy >= 92 ? 'S' : accuracy >= 80 ? 'A' : accuracy >= 65 ? 'B' : accuracy >= 45 ? 'C' : 'D';

    session.stats = {
      totalTargets,
      perfect,
      good,
      miss: lateMiss + missed.length,
      missedCount: missed.length,
      extra,
      maxCombo,
      accuracy,
      score,
      meanDeltaMs,
      meanAbsMs,
      rank
    };
    return session.stats;
  }

  function sanitizeProgress(raw) {
    const empty = { best: {}, unlocked: 1, daily: {} };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
    const best = {};
    if (raw.best && typeof raw.best === 'object' && !Array.isArray(raw.best)) {
      for (const lv of LEVELS) {
        const entry = raw.best[lv.id];
        if (!entry || typeof entry !== 'object') continue;
        const acc = Number(entry.acc);
        const score = Number(entry.score);
        if (!Number.isFinite(acc) || !Number.isFinite(score)) continue;
        best[lv.id] = {
          acc: clamp(Math.round(acc), 0, 100),
          score: Math.max(0, Math.round(score)),
          rank: typeof entry.rank === 'string' && /^[SABCD]$/.test(entry.rank) ? entry.rank : 'D',
          meanAbs: Number.isFinite(entry.meanAbs) ? Math.round(entry.meanAbs) : null
        };
      }
    }
    const daily = {};
    if (raw.daily && typeof raw.daily === 'object' && !Array.isArray(raw.daily)) {
      for (const [k, entry] of Object.entries(raw.daily)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !entry || typeof entry !== 'object') continue;
        const acc = Number(entry.acc);
        const score = Number(entry.score);
        if (!Number.isFinite(acc) || !Number.isFinite(score)) continue;
        daily[k] = {
          acc: clamp(Math.round(acc), 0, 100),
          score: Math.max(0, Math.round(score)),
          rank: typeof entry.rank === 'string' && /^[SABCD]$/.test(entry.rank) ? entry.rank : 'D'
        };
      }
    }
    const rawUnlocked = Number(raw.unlocked);
    const unlocked = Number.isFinite(rawUnlocked) ? clamp(Math.floor(rawUnlocked), 1, LEVELS.length) : 1;
    return { best, unlocked, daily };
  }

  const api = {
    VOICES,
    VOICE_INDEX,
    WINDOWS,
    MAX_EVENTS,
    MIN_BPM,
    MAX_BPM,
    LEVELS,
    clamp,
    beatDurationMs,
    barDurationMs,
    totalDurationMs,
    sortEvents,
    todayDateKey,
    getDailyGroove,
    encodeGroove,
    decodeGroove,
    parseHashGroove,
    normalizeRecordedHits,
    scaleGrooveBpm,
    createJudgeSession,
    judgeHit,
    finalizeSession,
    sanitizeProgress
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.BeatEchoEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
