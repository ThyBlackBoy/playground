// Procedural WebAudio Afrobeats / Highlife / Lo-Fi Radio + Sky-Ring Chimes (Feature #7).
//
// Zero external audio assets — synthesizes warm pentatonic log-drum & marimba
// grooves on demand inside the browser's AudioContext.

export const RADIO_STATIONS = Object.freeze([
  { id: 'off', name: 'Radio Off', bpm: 0 },
  { id: 'afrobeats', name: 'Lagos Afrobeats FM', bpm: 108 },
  { id: 'highlife', name: 'Highlife Sunset 99.5', bpm: 96 },
  { id: 'lofi', name: 'Abuja Chill Lo-Fi', bpm: 78 }
]);

// Pentatonic frequencies (C major / A minor warm Nigerian grooves)
const AFRO_MELODY = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];
const LOG_BASS = [65.41, 73.42, 82.41, 98.00, 110.00];

export function createRadio() {
  let ctx = null;
  let stationId = 'off';
  let stepIndex = 0;
  let stepAccum = 0;

  function ensureCtx() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  }

  function playTone(freq, dur, type, gainPeak, pitchDrop = 0) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (pitchDrop > 0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * pitchDrop), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playRingChime(index = 0) {
    const base = 523.25 * Math.pow(1.06, index % 8);
    playTone(base, 0.22, 'triangle', 0.14);
    setTimeout(() => playTone(base * 1.25, 0.28, 'sine', 0.11), 65);
  }

  function setStation(id) {
    stationId = RADIO_STATIONS.some((s) => s.id === id) ? id : 'off';
    stepIndex = 0;
    stepAccum = 0;
    if (stationId !== 'off') ensureCtx();
    return stationId;
  }

  function update(dt) {
    if (stationId === 'off' || dt <= 0) return;
    const st = RADIO_STATIONS.find((s) => s.id === stationId);
    if (!st || !st.bpm) return;

    const sixteenth = 60 / st.bpm / 4;
    stepAccum += dt;
    if (stepAccum < sixteenth) return;
    stepAccum -= sixteenth;

    const s = stepIndex % 16;
    stepIndex++;

    if (stationId === 'afrobeats') {
      // Classic 3-3-2 Afrobeats / Amapiano log-drum bounce
      if (s === 0 || s === 6 || s === 10 || s === 14) {
        const bass = LOG_BASS[(stepIndex >> 2) % LOG_BASS.length];
        playTone(bass * 1.8, 0.16, 'sine', 0.12, 0.48);
      }
      if (s === 3 || s === 7 || s === 11 || s === 15) {
        playTone(190, 0.05, 'triangle', 0.045, 0.6);
      }
      if (s === 0 || s === 4 || s === 9 || s === 12) {
        const note = AFRO_MELODY[(s * 3 + (stepIndex >> 4)) % AFRO_MELODY.length];
        playTone(note, 0.18, 'triangle', 0.055);
      }
    } else if (stationId === 'highlife') {
      if (s === 0 || s === 8) playTone(82.41, 0.22, 'sine', 0.09, 0.7);
      if (s % 2 === 0) {
        const note = AFRO_MELODY[(s + (stepIndex >> 3)) % AFRO_MELODY.length] * 1.25;
        playTone(note, 0.22, 'sine', 0.05);
      }
    } else if (stationId === 'lofi') {
      if (s === 0 || s === 10) playTone(65.41, 0.35, 'sine', 0.08, 0.85);
      if (s === 0 || s === 6 || s === 12) {
        const note = AFRO_MELODY[(s + (stepIndex >> 4)) % AFRO_MELODY.length] * 0.75;
        playTone(note, 0.45, 'triangle', 0.04);
      }
    }
  }

  return {
    stations: RADIO_STATIONS,
    get stationId() { return stationId; },
    setStation,
    playRingChime,
    update
  };
}
