// Procedural WebAudio Flight & Nigerian Seasonal Soundscape (zero external audio files).
//
// Lazily initializes AudioContext on first user gesture (so headless Playwright and
// autoplay-blocked browsers produce zero errors) and synthesizes:
//   - Airspeed-scaled wind rush (bandpass noise sweeping 180 Hz → 1,900 Hz)
//   - Sonic Power-Boost ignition sub-bass thump & jet whoosh
//   - Aerodynamic stall / G-force turbulence rumble
//   - Seasonal ambience (tropical rain patter, Harmattan wind, gentle breeze)

export function createSoundEngine() {
  let ctx = null;
  let masterGain = null;
  let windFilter = null;
  let windGain = null;
  let rumbleFilter = null;
  let rumbleGain = null;
  let rainFilter = null;
  let rainGain = null;
  let unlocked = false;
  let muted = false;
  let wasBoosting = false;
  let lastHorn = -Infinity;

  function ensureContext() {
    if (unlocked || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.32;
      masterGain.connect(ctx.destination);

      // Shared 2-second looping white noise buffer for wind, rumble & rain
      const sampleRate = ctx.sampleRate;
      const len = sampleRate * 2;
      const buf = ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      let seed = 1337;
      for (let i = 0; i < len; i++) {
        seed = (seed * 16807) % 2147483647;
        data[i] = (seed / 1073741823.5) - 1.0;
      }

      // 1. Flight wind rush channel
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 260;
      windFilter.Q.value = 0.85;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter).connect(windGain).connect(masterGain);
      windSrc.start();

      // 2. Stall turbulence & jet rumble channel
      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = buf;
      rumbleSrc.loop = true;
      rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 110;
      rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0;
      rumbleSrc.connect(rumbleFilter).connect(rumbleGain).connect(masterGain);
      rumbleSrc.start();

      // 3. Seasonal rain patter channel
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buf;
      rainSrc.loop = true;
      rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1800;
      rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter).connect(rainGain).connect(masterGain);
      rainSrc.start();

      unlocked = true;
    } catch {
      unlocked = false;
    }
  }

  /** Deep sub-bass sonic-boom thump when igniting Shift Power Boost. */
  function triggerSonicBoom() {
    if (!unlocked || muted || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.36);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g).connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  function onFirstGesture() {
    ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function playTrafficHorn(distance, variant) {
    if (!unlocked || muted || !ctx || ctx.state !== 'running' || distance > 42) return;
    const now = ctx.currentTime;
    if (now - lastHorn < 0.55) return;
    lastHorn = now;
    const gain = ctx.createGain();
    const peak = 0.16 / (1 + distance * 0.055);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.025);
    gain.gain.setValueAtTime(peak, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    gain.connect(masterGain);
    for (const note of [0, 1]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 318 + (variant % 5) * 16 + note * 86;
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.25);
      if (note === 1) osc.onended = () => gain.disconnect();
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
  }

  function update(dt, aerialState, timeState, localRain = 0) {
    if (!unlocked || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (muted) {
      masterGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    masterGain.gain.setTargetAtTime(0.32, now, 0.08);

    const isAir = Boolean(aerialState && aerialState.active);
    const spd = isAir ? (aerialState.airspeed || 0) : 0;
    const turb = isAir ? (aerialState.turbulence || 0) : 0;
    const boosting = Boolean(isAir && aerialState.boosting);

    if (boosting && !wasBoosting) triggerSonicBoom();
    wasBoosting = boosting;

    const w = timeState?.seasonWeights;
    const rainW = Math.max(w?.rainy || 0, localRain);
    const harmW = w?.harmattan || 0;

    // Wind rush scales with airspeed + Harmattan breeze
    const speedFrac = Math.min(1, spd / 88);
    const targetWindGain = isAir ? 0.06 + speedFrac * 0.48 : 0.02 + harmW * 0.09 + rainW * 0.07;
    const targetWindFreq = 200 + speedFrac * 1650 + (boosting ? 350 : 0);
    windGain.gain.setTargetAtTime(targetWindGain, now, 0.09);
    windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.09);

    // Aerodynamic stall buffet + boost jet rumble
    const targetRumble = isAir ? Math.min(0.55, turb * 0.45 + (boosting ? 0.28 : 0)) : rainW * 0.08;
    rumbleGain.gain.setTargetAtTime(targetRumble, now, 0.08);

    // Rain patter
    rainGain.gain.setTargetAtTime(rainW * 0.16, now, 0.15);
  }

  return {
    triggerSonicBoom,
    playTrafficHorn,
    setMuted(m) { muted = Boolean(m); },
    isMuted: () => muted,
    update,
    dispose() {
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', onFirstGesture);
        window.removeEventListener('keydown', onFirstGesture);
      }
      if (ctx) ctx.close().catch(() => {});
    }
  };
}
