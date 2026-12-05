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
  let crowdGain = null;
  let waterGain = null;
  let waterFilter = null;
  let cricketGain = null;
  let engineOsc = null;
  let engineFilter = null;
  let engineGain = null;
  let noiseBuf = null;
  let ambClock = 0;
  let lastHorn = -Infinity;
  let lastImpact = -Infinity;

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
      noiseBuf = buf;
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

      // 4. Lagos street crowd chatter channel (band-limited murmur)
      const crowdSrc = ctx.createBufferSource();
      crowdSrc.buffer = buf;
      crowdSrc.loop = true;
      crowdSrc.playbackRate.value = 0.5;
      const crowdFilter = ctx.createBiquadFilter();
      crowdFilter.type = 'bandpass';
      crowdFilter.frequency.value = 700;
      crowdFilter.Q.value = 0.6;
      crowdGain = ctx.createGain();
      crowdGain.gain.value = 0;
      crowdSrc.connect(crowdFilter).connect(crowdGain).connect(masterGain);
      crowdSrc.start();

      // 5. Coastal lagoon wave surf & bridge breeze channel
      const waterSrc = ctx.createBufferSource();
      waterSrc.buffer = buf;
      waterSrc.loop = true;
      waterSrc.playbackRate.value = 0.42;
      waterFilter = ctx.createBiquadFilter();
      waterFilter.type = 'lowpass';
      waterFilter.frequency.value = 280;
      waterGain = ctx.createGain();
      waterGain.gain.value = 0;
      waterSrc.connect(waterFilter).connect(waterGain).connect(masterGain);
      waterSrc.start();

      // 6. Night tropical cricket ambience (gentle modulated 4.1 kHz chirp bed)
      const cricketOsc = ctx.createOscillator();
      cricketOsc.type = 'sine';
      cricketOsc.frequency.value = 4120;
      cricketGain = ctx.createGain();
      cricketGain.gain.value = 0;
      cricketOsc.connect(cricketGain).connect(masterGain);
      cricketOsc.start();

      // 7. Procedural vehicle engine RPM synthesis (Danfo diesel, Keke 2-stroke, Boat, Heli)
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 260;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(masterGain);
      engineOsc.start();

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

  function triggerThunder(delaySec = 0) {
  if (!unlocked || muted || !ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime + Math.max(0, delaySec);
  const dur = 1.4;
  const src = ctx.createBufferSource();
  const sr = ctx.sampleRate;
  const buf = ctx.createBuffer(1, Math.floor(sr * dur), sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sr * 0.45));
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(900, now);
  f.frequency.exponentialRampToValueAtTime(90, now + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.4, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + dur);
  src.connect(f).connect(g).connect(masterGain);
  src.start(now);
}
function onFirstGesture() {
    ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function playVehicleImpact(strength) {
    if (!unlocked || muted || !noiseBuf || ctx.state !== 'running' || strength < 2) return;
    const now = ctx.currentTime;
    if (now - lastImpact < 0.32) return;
    lastImpact = now;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    src.buffer = noiseBuf;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1050, now);
    filter.frequency.exponentialRampToValueAtTime(130, now + 0.22);
    filter.Q.value = 1.45;
    gain.gain.setValueAtTime(Math.min(0.65, strength * 0.065), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    src.connect(filter).connect(gain).connect(masterGain);
    src.start(now, 0, 0.24);
    if (strength >= 5) playTrafficHorn(0, 3);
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

  function update(dt, aerialState, timeState, localRain = 0, bridgeRun = false, onBridge = false) {
    if (!unlocked || !ctx || ctx.state !== 'running') return;
    ambClock += dt;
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
    const deckRush = bridgeRun && isAir ? Math.max(0, 1 - aerialState.agl / 32) * speedFrac * 0.12 : 0;
    const targetWindGain = isAir ? 0.025 + speedFrac * 0.48 + deckRush : 0.02 + harmW * 0.09 + rainW * 0.07;
    const targetWindFreq = 200 + speedFrac * 1650 + (boosting ? 350 : 0);
    windGain.gain.setTargetAtTime(targetWindGain, now, 0.09);
    windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.09);

    // Aerodynamic stall buffet + boost jet rumble
    const targetRumble = isAir ? Math.min(0.55, turb * 0.45 + (boosting ? 0.28 : 0)) : rainW * 0.08;
    rumbleGain.gain.setTargetAtTime(targetRumble, now, 0.08);

    // Rain patter
    rainGain.gain.setTargetAtTime(rainW * 0.16, now, 0.15);
    // Lagos street crowd murmur near ground in city areas (softer out over lagoon bridges)
    const nearGround = isAir ? Math.max(0, 1 - (aerialState.agl || 0) / 60) : 1;
    if (crowdGain) crowdGain.gain.setTargetAtTime(nearGround * (onBridge ? 0.018 : 0.05), now, 0.2);

    // Coastal lagoon surf swell on bridges / low coastal flight
    if (waterGain && waterFilter) {
      const waveLfo = 0.6 + 0.4 * Math.sin(ambClock * 0.65);
      const wantWater = (onBridge || bridgeRun) ? nearGround * 0.095 * waveLfo : 0;
      waterGain.gain.setTargetAtTime(wantWater, now, 0.25);
      waterFilter.frequency.setTargetAtTime(210 + waveLfo * 180, now, 0.25);
    }

    // Tropical night crickets after dusk when dry and near ground
    if (cricketGain) {
      const hr = timeState?.hour ?? 14;
      const isNight = (hr >= 18.8 || hr <= 5.5) ? 1 : 0;
      const chirp = Math.sin(ambClock * 18.0) > 0.2 && Math.sin(ambClock * 2.1) > -0.1 ? 1 : 0;
      const wantCricket = isNight && rainW < 0.25 && !onBridge ? nearGround * 0.008 * chirp : 0;
      cricketGain.gain.setTargetAtTime(wantCricket, now, 0.04);
    }
  }

  /** Smooth procedural engine RPM pitch & filter sweep for the active drivable vehicle. */
  function updateVehicleEngine(activeVehicle) {
    if (!unlocked || !ctx || ctx.state !== 'running' || !engineGain || !engineOsc) return;
    const now = ctx.currentTime;
    if (muted || !activeVehicle) {
      engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const spd = Math.abs(activeVehicle.state?.speed || 0);
    const kind = String(activeVehicle.id || activeVehicle.kind || 'danfo').toLowerCase();
    // Simulate 4-gear RPM sawtooth progression
    const gearMod = (spd % 7.5) / 7.5;
    let baseFreq = 52 + gearMod * 56 + Math.min(1, spd / 28) * 42;
    let cutoff = 240 + Math.min(1, spd / 24) * 420;
    if (activeVehicle.kind === 'executive-sedan') { baseFreq = 66 + gearMod * 42 + spd * 2.8; cutoff = 375 + spd * 23; }
    else if (kind.includes('keke')) { baseFreq = 82 + gearMod * 78 + spd * 2.2; cutoff = 420 + spd * 18; }
    else if (kind.includes('heli')) { baseFreq = 36 + Math.min(1, spd / 35) * 48; cutoff = 190 + spd * 6; }
    else if (kind.includes('boat')) { baseFreq = 62 + spd * 3.2; cutoff = 310 + spd * 14; }
    engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    engineFilter.frequency.setTargetAtTime(cutoff, now, 0.06);
    engineGain.gain.setTargetAtTime(0.055 + Math.min(0.085, spd * 0.0035), now, 0.08);
  }

  /** Roadside Afrobeats speaker: distance-attenuated kick + hat + mallet note (Roadmap #97). */
  function playRoadsideBeat(distance = 0, variant = 0) {
    if (!unlocked || muted || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const falloff = Math.max(0, 1 - Math.max(0, distance) / 34);
    const vol = falloff * falloff * 0.13;
    if (vol < 0.002) return;
    const now = ctx.currentTime;

    const kick = ctx.createOscillator();
    kick.type = 'sine';
    kick.frequency.setValueAtTime(112, now);
    kick.frequency.exponentialRampToValueAtTime(48, now + 0.13);
    const kickGain = ctx.createGain();
    kickGain.gain.setValueAtTime(vol, now);
    kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    kick.connect(kickGain).connect(masterGain);
    kick.start(now);
    kick.stop(now + 0.26);

    const hat = ctx.createBufferSource();
    hat.buffer = noiseBuf;
    const hatFilter = ctx.createBiquadFilter();
    hatFilter.type = 'highpass';
    hatFilter.frequency.value = 6200;
    const hatGain = ctx.createGain();
    hatGain.gain.setValueAtTime(vol * 0.42, now + 0.14);
    hatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    hat.connect(hatFilter).connect(hatGain).connect(masterGain);
    hat.start(now + 0.14, Math.random() * 1.2, 0.1);
    hat.onended = () => { try { hatGain.disconnect(); } catch {} };
    kick.onended = () => { try { kickGain.disconnect(); } catch {} };

    const notes = [196, 220, 261.63, 174.61, 246.94];
    const mallet = ctx.createOscillator();
    mallet.type = 'triangle';
    mallet.frequency.value = notes[Math.abs(Math.floor(variant)) % notes.length];
    const malletGain = ctx.createGain();
    malletGain.gain.setValueAtTime(vol * 0.32, now);
    malletGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    mallet.connect(malletGain).connect(masterGain);
    mallet.start(now);
    mallet.stop(now + 0.2);
    mallet.onended = () => { try { malletGain.disconnect(); } catch {} };
  }

  /** Surface-aware footstep tap: asphalt, bridge hollow concrete, wet puddle splash, or dirt/grass crunch. */
  function playFootstep(surface = 'asphalt', isSprint = false) {
    if (!unlocked || muted || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const gain = ctx.createGain();
    const vol = isSprint ? 0.075 : 0.048;
    if (surface === 'wet') {
      filter.frequency.value = 2600 + Math.random() * 600;
      filter.Q.value = 1.4;
    } else if (surface === 'bridge') {
      filter.frequency.value = 780 + Math.random() * 180;
      filter.Q.value = 2.4;
    } else if (surface === 'asphalt') {
      filter.frequency.value = 1150 + Math.random() * 250;
      filter.Q.value = 1.8;
    } else {
      filter.frequency.value = 480 + Math.random() * 160;
      filter.Q.value = 1.1;
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter).connect(gain).connect(masterGain);
    src.start(now, Math.random() * 1.4, 0.08);
    src.onended = () => { try { gain.disconnect(); } catch {} };
  }

  return {
    triggerSonicBoom,
    triggerThunder,
    playTrafficHorn,
    playVehicleImpact,
    updateVehicleEngine,
    playFootstep,
    playRoadsideBeat,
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
