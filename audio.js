'use strict';

(function (root) {
  function createAudioEngine() {
    let ctx = null;
    let master = null;
    let compressor = null;
    let scheduleBus = null;
    let noiseBuffer = null;
    let muted = false;

    function createScheduleBus(c) {
      const bus = c.createGain();
      bus.gain.setValueAtTime(1, c.currentTime);
      bus.connect(compressor);
      return bus;
    }

    function ensureContext() {
      if (ctx) return ctx;
      const AudioCtor = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtor) return null;
      ctx = new AudioCtor({ latencyHint: 'interactive' });
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);

      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : 0.88, ctx.currentTime);
      compressor.connect(master);
      master.connect(ctx.destination);

      scheduleBus = createScheduleBus(ctx);

      // Pre-generate deterministic noise buffer (0.3s) for snappy snare and hi-hat.
      const sampleCount = Math.floor(ctx.sampleRate * 0.3);
      noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let seed = 0x517cc1b7;
      for (let i = 0; i < sampleCount; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        data[i] = (seed / 0xffffffff) * 2 - 1;
      }
      return ctx;
    }

    function stopAll() {
      if (!ctx || !compressor) return;
      if (scheduleBus) {
        try {
          scheduleBus.gain.cancelScheduledValues(ctx.currentTime);
          scheduleBus.gain.setValueAtTime(0, ctx.currentTime);
          scheduleBus.disconnect();
        } catch {}
      }
      scheduleBus = createScheduleBus(ctx);
    }

    function unlock() {
      const c = ensureContext();
      if (!c) return Promise.resolve(null);
      if (c.state === 'suspended' && typeof c.resume === 'function') {
        return Promise.race([
          c.resume().then(() => c).catch(() => c),
          new Promise(resolve => setTimeout(() => resolve(c), 120))
        ]);
      }
      return Promise.resolve(c);
    }

    function setMuted(flag) {
      muted = Boolean(flag);
      if (master && ctx) {
        master.gain.setTargetAtTime(muted ? 0 : 0.88, ctx.currentTime, 0.01);
      }
    }

    function isMuted() {
      return muted;
    }

    function getAudioTimeSec() {
      if (ctx && ctx.state === 'running') return ctx.currentTime;
      return null;
    }

    function getOutputNode(scheduled) {
      if (scheduled && scheduleBus) return scheduleBus;
      return compressor;
    }

    function triggerKick(atTime) {
      const c = ensureContext();
      const dest = getOutputNode(Number.isFinite(atTime));
      if (!c || !dest || muted) return;
      const t = Number.isFinite(atTime) ? Math.max(c.currentTime, atTime) : c.currentTime;

      // Deep punchy sine body
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.065);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.24);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(1.05, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.36);

      // Subtle beater click transient
      const click = c.createOscillator();
      const clickGain = c.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(880, t);
      click.frequency.exponentialRampToValueAtTime(140, t + 0.016);
      clickGain.gain.setValueAtTime(0.32, t);
      clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
      click.connect(clickGain);
      clickGain.connect(dest);
      click.start(t);
      click.stop(t + 0.022);
    }

    function triggerSnare(atTime) {
      const c = ensureContext();
      const dest = getOutputNode(Number.isFinite(atTime));
      if (!c || !dest || !noiseBuffer || muted) return;
      const t = Number.isFinite(atTime) ? Math.max(c.currentTime, atTime) : c.currentTime;

      // Snappy filtered noise wire burst
      const noise = c.createBufferSource();
      noise.buffer = noiseBuffer;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1950, t);
      filter.Q.setValueAtTime(0.85, t);
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(750, t);

      const nGain = c.createGain();
      nGain.gain.setValueAtTime(0.85, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.165);

      noise.connect(filter);
      filter.connect(hp);
      hp.connect(nGain);
      nGain.connect(dest);
      noise.start(t);
      noise.stop(t + 0.18);

      // Punchy shell tone
      const body = c.createOscillator();
      const bGain = c.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(215, t);
      body.frequency.exponentialRampToValueAtTime(112, t + 0.075);
      bGain.gain.setValueAtTime(0.55, t);
      bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      body.connect(bGain);
      bGain.connect(dest);
      body.start(t);
      body.stop(t + 0.11);
    }

    function triggerHiHat(atTime) {
      const c = ensureContext();
      const dest = getOutputNode(Number.isFinite(atTime));
      if (!c || !dest || !noiseBuffer || muted) return;
      const t = Number.isFinite(atTime) ? Math.max(c.currentTime, atTime) : c.currentTime;

      const noise = c.createBufferSource();
      noise.buffer = noiseBuffer;
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(7600, t);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(10400, t);
      bp.Q.setValueAtTime(1.1, t);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.56, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.062);

      noise.connect(hp);
      hp.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      noise.start(t);
      noise.stop(t + 0.075);
    }

    function triggerClick(atTime, accented) {
      const c = ensureContext();
      const dest = getOutputNode(true);
      if (!c || !dest || muted) return;
      const t = Number.isFinite(atTime) ? Math.max(c.currentTime, atTime) : c.currentTime;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(accented ? 1240 : 860, t);
      gain.gain.setValueAtTime(accented ? 0.14 : 0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.032);
    }

    function playVoice(voice, atTime) {
      if (voice === 'kick') triggerKick(atTime);
      else if (voice === 'snare') triggerSnare(atTime);
      else if (voice === 'hihat') triggerHiHat(atTime);
    }

    return {
      unlock,
      stopAll,
      setMuted,
      isMuted,
      getAudioTimeSec,
      playVoice,
      triggerClick
    };
  }

  root.BeatEchoAudio = { createAudioEngine };
})(typeof globalThis !== 'undefined' ? globalThis : this);
