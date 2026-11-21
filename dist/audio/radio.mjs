// Naija FM — 8-Song Selectable Afrobeats Background Jukebox & Sky-Ring Chimes.
//
// Lets the player choose from 8 distinct Afrobeats, Amapiano, Highlife, Alte,
// and Fela-inspired Afrobeat songs playing continuously in the background,
// with Play/Pause, Next/Previous Song, and direct song selection from the Naija Phone.

export const AFROBEATS_SONGS = Object.freeze([
  {
    id: 'lagos-midnight',
    title: 'Lagos Midnight Cruise',
    artist: 'Naija FM · Afrobeats Anthem',
    bpm: 108,
    style: 'afrobeats',
    scale: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25],
    bass: [65.41, 87.31, 98.00, 73.42],
    leadType: 'triangle'
  },
  {
    id: 'eko-logdrum',
    title: 'Eko Log-Drum Bounce',
    artist: 'VI Lounge · Afro-Amapiano',
    bpm: 113,
    style: 'amapiano',
    scale: [220.00, 261.63, 293.66, 329.63, 392.00, 440.00],
    bass: [55.00, 65.41, 73.42, 82.41],
    leadType: 'sine'
  },
  {
    id: 'garden-city-ph',
    title: 'Garden City Groove (PH)',
    artist: 'Port Harcourt Life · Highlife',
    bpm: 102,
    style: 'highlife',
    scale: [293.66, 329.63, 369.99, 440.00, 493.88, 587.33],
    bass: [73.42, 98.00, 110.00, 73.42],
    leadType: 'sine'
  },
  {
    id: 'vi-lights',
    title: 'Victoria Island Lights',
    artist: 'Ozumba Mbadiwe · Alte Sunset',
    bpm: 96,
    style: 'alte',
    scale: [246.94, 293.66, 329.63, 369.99, 440.00, 493.88],
    bass: [61.74, 82.41, 73.42, 92.50],
    leadType: 'triangle'
  },
  {
    id: 'shrine-horns',
    title: 'New Afrika Shrine Horns',
    artist: 'Ikeja Live · Classic Afrobeat',
    bpm: 118,
    style: 'afrobeat-horns',
    scale: [293.66, 349.23, 392.00, 440.00, 523.25, 587.33],
    bass: [73.42, 73.42, 87.31, 98.00],
    leadType: 'sawtooth'
  },
  {
    id: 'lekki-drive',
    title: 'Lekki Link Bridge Drive',
    artist: 'Island Breeze · Afro-Fusion',
    bpm: 105,
    style: 'afrobeats',
    scale: [329.63, 392.00, 440.00, 493.88, 587.33, 659.25],
    bass: [82.41, 65.41, 98.00, 73.42],
    leadType: 'triangle'
  },
  {
    id: 'abuja-night',
    title: 'Abuja Night Express',
    artist: 'Central District · Afro-LoFi',
    bpm: 86,
    style: 'lofi',
    scale: [196.00, 220.00, 246.94, 293.66, 329.63, 392.00],
    bass: [49.00, 65.41, 55.00, 73.42],
    leadType: 'sine'
  },
  {
    id: 'supersonic-eagles',
    title: 'Super Eagles Supersonic',
    artist: 'Mach 18 · Flight Mix',
    bpm: 124,
    style: 'amapiano',
    scale: [329.63, 392.00, 440.00, 523.25, 587.33, 659.25],
    bass: [82.41, 98.00, 110.00, 65.41],
    leadType: 'triangle'
  }
]);

export function createRadio() {
  let ctx = null;
  let playing = false;
  let songIndex = 0;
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
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.014);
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

  function playSongById(id) {
    if (id === 'off') {
      playing = false;
      return null;
    }
    const idx = AFROBEATS_SONGS.findIndex((s) => s.id === id);
    if (idx >= 0) songIndex = idx;
    playing = true;
    stepIndex = 0;
    stepAccum = 0;
    ensureCtx();
    return AFROBEATS_SONGS[songIndex];
  }

  function togglePlay() {
    playing = !playing;
    if (playing) ensureCtx();
    return playing;
  }

  function nextSong() {
    songIndex = (songIndex + 1) % AFROBEATS_SONGS.length;
    playing = true;
    stepIndex = 0;
    stepAccum = 0;
    ensureCtx();
    return AFROBEATS_SONGS[songIndex];
  }

  function prevSong() {
    songIndex = (songIndex - 1 + AFROBEATS_SONGS.length) % AFROBEATS_SONGS.length;
    playing = true;
    stepIndex = 0;
    stepAccum = 0;
    ensureCtx();
    return AFROBEATS_SONGS[songIndex];
  }

  function update(dt) {
    if (!playing || dt <= 0) return;
    const song = AFROBEATS_SONGS[songIndex];
    if (!song) return;

    const sixteenth = 60 / song.bpm / 4;
    stepAccum += dt;
    if (stepAccum < sixteenth) return;
    stepAccum -= sixteenth;

    const s = stepIndex % 16;
    const bar = (stepIndex >> 4) % 4;
    stepIndex++;

    const rootBass = song.bass[bar % song.bass.length];

    // 1. Syncopated Nigerian Afrobeats / Amapiano Log-Drum & Kick
    if (song.style === 'amapiano') {
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 12 || s === 14) {
        const mult = (s === 10 || s === 14) ? 2.2 : 1.6;
        playTone(rootBass * mult, 0.19, 'sine', 0.13, 0.44);
      }
    } else if (song.style === 'highlife') {
      if (s === 0 || s === 6 || s === 8 || s === 12) {
        playTone(rootBass * 1.5, 0.22, 'sine', 0.11, 0.68);
      }
    } else {
      // Classic 3-3-2 Afrobeats bounce
      if (s === 0 || s === 6 || s === 10 || s === 14) {
        playTone(rootBass * 1.75, 0.17, 'sine', 0.12, 0.48);
      }
    }

    // 2. Woodblock / Rimshot clave (signature Nigerian 3-2 clave pattern)
    if (s === 3 || s === 6 || s === 10 || s === 12) {
      playTone(620 + (bar % 2) * 80, 0.045, 'triangle', 0.042, 0.55);
    }

    // 3. Warm Chord Pad on beat 0 and beat 8
    if (s === 0 || s === 8) {
      const c1 = song.scale[(bar * 2) % song.scale.length] * 0.5;
      const c2 = song.scale[(bar * 2 + 2) % song.scale.length] * 0.5;
      playTone(c1, 0.42, 'sine', 0.038);
      playTone(c2, 0.42, 'sine', 0.032);
    }

    // 4. Melodic Lead (Marimba / Guitar / Afrobeat Horns)
    const hitPattern = song.style === 'afrobeat-horns'
      ? (s === 0 || s === 2 || s === 4 || s === 7 || s === 10 || s === 13)
      : (s === 0 || s === 4 || s === 7 || s === 9 || s === 12 || s === 15);
    if (hitPattern) {
      const noteIdx = (s * 2 + bar * 3 + (stepIndex >> 5)) % song.scale.length;
      const freq = song.scale[noteIdx];
      const gain = song.leadType === 'sawtooth' ? 0.032 : 0.058;
      playTone(freq, 0.20, song.leadType, gain);
    }
  }

  return {
    songs: AFROBEATS_SONGS,
    stations: AFROBEATS_SONGS,
    get isPlaying() { return playing; },
    get currentSong() { return AFROBEATS_SONGS[songIndex]; },
    get stationId() { return playing ? AFROBEATS_SONGS[songIndex].id : 'off'; },
    setStation: playSongById,
    playSongById,
    togglePlay,
    nextSong,
    prevSong,
    playRingChime,
    update
  };
}
