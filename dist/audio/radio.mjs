// Naija FM — Live Nigerian Afrobeats FM + Dedicated Fela Kuti Afrobeat Shrine Collection.
//
// Two collections inside Naija FM:
//  1. Live Naija FM (6 real HTTPS live Nigerian Afrobeats & Lagos FM broadcasts)
//  2. Fela Kuti · Afrobeat Shrine (Live Afrobeat Jazz stream + 8 long-track Fela-style brass/percussion grooves)

export const AFROBEATS_SONGS = Object.freeze([
  {
    id: 'softlife-afrofusion',
    category: 'live',
    title: 'Softlife Afrofusion 24/7',
    artist: 'Live Nigeria · Afrobeats & Amapiano',
    streamUrl: 'https://a10.asurahosting.com:7540/radio.mp3',
    live: true,
    bpm: 108,
    style: 'afrobeats',
    scale: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25],
    bass: [65.41, 87.31, 98.00, 73.42],
    leadType: 'triangle'
  },
  {
    id: 'cool-fm-lagos',
    category: 'live',
    title: 'Cool FM 96.9 Lagos',
    artist: 'Live Lagos FM · Top Afrobeats Hits',
    streamUrl: 'https://coolfmlagos969-atunwadigital.streamguys1.com/coolfmlagos969',
    live: true,
    bpm: 113,
    style: 'amapiano',
    scale: [220.00, 261.63, 293.66, 329.63, 392.00, 440.00],
    bass: [55.00, 65.41, 73.42, 82.41],
    leadType: 'sine'
  },
  {
    id: 'rhythm-937-lagos',
    category: 'live',
    title: 'Rhythm 93.7 FM Lagos',
    artist: 'Live Lagos · Urban Afrobeats & Vibes',
    streamUrl: 'https://rhythmfmlagos-atunwadigital.streamguys1.com/rhythmfmlagos',
    live: true,
    bpm: 105,
    style: 'afrobeats',
    scale: [329.63, 392.00, 440.00, 493.88, 587.33, 659.25],
    bass: [82.41, 65.41, 98.00, 73.42],
    leadType: 'triangle'
  },
  {
    id: 'wazobia-951-lagos',
    category: 'live',
    title: 'Wazobia FM 95.1 Lagos',
    artist: 'Live Pidgin & Street Afrobeats',
    streamUrl: 'https://wazobiafmlagos951-atunwadigital.streamguys1.com/wazobiafmlagos951',
    live: true,
    bpm: 116,
    style: 'afrobeat-horns',
    scale: [293.66, 349.23, 392.00, 440.00, 523.25, 587.33],
    bass: [73.42, 73.42, 87.31, 98.00],
    leadType: 'sawtooth'
  },
  {
    id: 'bigfm-afrobeats',
    category: 'live',
    title: 'bigFM Afrobeats & Dancehall',
    artist: '24/7 Non-Stop Popular Afrobeats',
    streamUrl: 'https://stream.bigfm.de/dancehall/mp3-128/radio-browser',
    live: true,
    bpm: 110,
    style: 'afrobeats',
    scale: [246.94, 293.66, 329.63, 369.99, 440.00, 493.88],
    bass: [61.74, 82.41, 73.42, 92.50],
    leadType: 'triangle'
  },
  {
    id: 'afrofusion-gospel',
    category: 'live',
    title: 'Afrofusion Gospel Radio',
    artist: 'Live Nigeria · Afro-Gospel Praise',
    streamUrl: 'https://a10.asurahosting.com:7120/radio.mp3',
    live: true,
    bpm: 102,
    style: 'highlife',
    scale: [293.66, 329.63, 369.99, 440.00, 493.88, 587.33],
    bass: [73.42, 98.00, 110.00, 73.42],
    leadType: 'sine'
  },
  // --- Dedicated Fela Kuti · Afrobeat Shrine Collection ---
  {
    id: 'fela-afrojazz-live',
    category: 'fela',
    title: 'Afrobeat & Jazz Live 24/7',
    artist: 'Shrine Live Stream · Classic Afrobeat',
    streamUrl: 'https://radio.nitro-server.uk/listen/frobeatsazzadio/radio.mp3',
    live: true,
    bpm: 116,
    style: 'fela-shrine',
    scale: [293.66, 349.23, 392.00, 440.00, 523.25, 587.33],
    bass: [73.42, 73.42, 87.31, 98.00],
    leadType: 'sawtooth'
  },
  {
    id: 'fela-water-no-get-enemy',
    category: 'fela',
    title: 'Water No Get Enemy (Long Jam)',
    artist: 'Fela Shrine · Extended Brass Groove',
    bpm: 114,
    style: 'fela-shrine',
    scale: [261.63, 311.13, 349.23, 392.00, 466.16, 523.25],
    bass: [65.41, 65.41, 77.78, 87.31],
    leadType: 'sawtooth'
  },
  {
    id: 'fela-zombie-horns',
    category: 'fela',
    title: 'Zombie (Kalakuta Marching Horns)',
    artist: 'Fela Shrine · 122 BPM Driving Brass',
    bpm: 122,
    style: 'fela-shrine',
    scale: [293.66, 349.23, 392.00, 440.00, 523.25, 587.33],
    bass: [73.42, 87.31, 73.42, 98.00],
    leadType: 'sawtooth'
  },
  {
    id: 'fela-gentleman',
    category: 'fela',
    title: 'Gentleman (Lagos 1973 Session)',
    artist: 'Fela Shrine · Tenor Sax & Organ',
    bpm: 116,
    style: 'fela-shrine',
    scale: [220.00, 261.63, 293.66, 329.63, 392.00, 440.00],
    bass: [55.00, 55.00, 65.41, 73.42],
    leadType: 'sawtooth'
  },
  {
    id: 'fela-lady',
    category: 'fela',
    title: 'Lady (Shrine Horn Anthem)',
    artist: 'Fela Shrine · Classic Afrobeat',
    bpm: 118,
    style: 'fela-shrine',
    scale: [246.94, 293.66, 329.63, 369.99, 440.00, 493.88],
    bass: [61.74, 73.42, 82.41, 61.74],
    leadType: 'sawtooth'
  },
  {
    id: 'fela-expensive-shit',
    category: 'fela',
    title: 'Expensive Shit (Deep Pocket)',
    artist: 'Fela Shrine · Long Percussion Jam',
    bpm: 112,
    style: 'fela-shrine',
    scale: [233.08, 277.18, 311.13, 349.23, 415.30, 466.16],
    bass: [58.27, 58.27, 69.30, 77.78],
    leadType: 'sawtooth'
  },
  {
    id: 'fela-sorrow-tears-blood',
    category: 'fela',
    title: 'Sorrow, Tears & Blood (Midnight)',
    artist: 'Fela Shrine · Slow Burning Brass',
    bpm: 104,
    style: 'fela-shrine',
    scale: [196.00, 233.08, 261.63, 293.66, 349.23, 392.00],
    bass: [49.00, 58.27, 65.41, 49.00],
    leadType: 'triangle'
  },
  {
    id: 'fela-shakara',
    category: 'fela',
    title: 'Shakara Oloje (Extended Cut)',
    artist: 'Fela Shrine · High-Energy Brass',
    bpm: 120,
    style: 'fela-shrine',
    scale: [329.63, 392.00, 440.00, 493.88, 587.33, 659.25],
    bass: [82.41, 82.41, 98.00, 110.00],
    leadType: 'sawtooth'
  },
  {
    id: 'fela-itt',
    category: 'fela',
    title: 'ITT · International Thief Thief',
    artist: 'Fela Shrine · Relentless Rhythm',
    bpm: 115,
    style: 'fela-shrine',
    scale: [277.18, 329.63, 369.99, 415.30, 493.88, 554.37],
    bass: [69.30, 82.41, 69.30, 92.50],
    leadType: 'sawtooth'
  }
]);

export function createRadio() {
  let ctx = null;
  let playing = false;
  let songIndex = 0;
  let stepIndex = 0;
  let stepAccum = 0;
  let volume = 0.78;
  let usingLiveStream = false;
  let streamStatus = 'Off';

  const audioEl = typeof Audio !== 'undefined' ? new Audio() : null;
  if (audioEl) {
    audioEl.preload = 'none';
    audioEl.volume = volume;
    audioEl.addEventListener('playing', () => {
      usingLiveStream = true;
      streamStatus = 'LIVE ON AIR';
    });
    audioEl.addEventListener('waiting', () => {
      if (playing) streamStatus = 'Buffering live FM...';
    });
    audioEl.addEventListener('error', () => {
      if (!playing) return;
      usingLiveStream = false;
      streamStatus = 'Shrine Groove Engine';
      ensureCtx();
    });
  }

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

  function startCurrentStream() {
    const song = AFROBEATS_SONGS[songIndex];
    if (!song) return;
    usingLiveStream = false;
    if (audioEl && song.streamUrl) {
      try {
        audioEl.pause();
        audioEl.src = song.streamUrl;
        audioEl.volume = volume;
        streamStatus = 'Connecting live FM...';
        usingLiveStream = true;
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (!playing) return;
            usingLiveStream = false;
            streamStatus = 'Shrine Groove Engine';
            ensureCtx();
          });
        }
        return;
      } catch {
        usingLiveStream = false;
      }
    }
    if (audioEl) {
      try { audioEl.pause(); } catch { /* ignore */ }
    }
    streamStatus = song.category === 'fela' ? '🎷 Fela Shrine Long-Track' : 'Afrobeats Groove';
    ensureCtx();
  }

  function stopStream() {
    usingLiveStream = false;
    streamStatus = 'Off';
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
      } catch { /* ignore */ }
    }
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
    g.gain.linearRampToValueAtTime(gainPeak * volume, now + 0.012);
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
      stopStream();
      return null;
    }
    const idx = AFROBEATS_SONGS.findIndex((s) => s.id === id);
    if (idx >= 0) songIndex = idx;
    playing = true;
    stepIndex = 0;
    stepAccum = 0;
    startCurrentStream();
    return AFROBEATS_SONGS[songIndex];
  }

  function togglePlay() {
    playing = !playing;
    if (playing) startCurrentStream();
    else stopStream();
    return playing;
  }

  function nextSong() {
    songIndex = (songIndex + 1) % AFROBEATS_SONGS.length;
    playing = true;
    stepIndex = 0;
    stepAccum = 0;
    startCurrentStream();
    return AFROBEATS_SONGS[songIndex];
  }

  function prevSong() {
    songIndex = (songIndex - 1 + AFROBEATS_SONGS.length) % AFROBEATS_SONGS.length;
    playing = true;
    stepIndex = 0;
    stepAccum = 0;
    startCurrentStream();
    return AFROBEATS_SONGS[songIndex];
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (audioEl) audioEl.volume = volume;
  }

  function update(dt) {
    if (!playing || usingLiveStream || dt <= 0) return;
    const song = AFROBEATS_SONGS[songIndex];
    if (!song) return;

    const sixteenth = 60 / song.bpm / 4;
    stepAccum += dt;
    if (stepAccum < sixteenth) return;
    stepAccum -= sixteenth;

    const s = stepIndex % 16;
    const bar = (stepIndex >> 4) % 8;
    stepIndex++;

    const rootBass = song.bass[bar % song.bass.length];
    if (song.style === 'fela-shrine') {
      // Tony Allen Afrobeat kick + off-beat funky bass + brass stabs + shekere clave
      if (s === 0 || s === 6 || s === 10 || s === 14) {
        playTone(rootBass * 1.65, 0.16, 'sine', 0.13, 0.48);
      }
      if (s === 4 || s === 12) {
        playTone(rootBass * 2.0, 0.14, 'triangle', 0.08);
      }
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 12) {
        playTone(740 + (s % 3) * 90, 0.038, 'triangle', 0.036, 0.52);
      }
      // Hypnotic Fela brass horn call-and-response across 8-bar long-track cycle
      const hornPhase = bar >= 2 && (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14);
      if (hornPhase) {
        const noteIdx = (s + bar * 2) % song.scale.length;
        const f = song.scale[noteIdx];
        playTone(f, 0.22, 'sawtooth', 0.036);
        playTone(f * 0.5, 0.24, 'triangle', 0.042);
      }
      // Warm Rhodes organ chop on offbeats
      if (s === 2 || s === 6 || s === 10 || s === 14) {
        const chord = song.scale[(bar * 2) % song.scale.length] * 0.5;
        playTone(chord, 0.16, 'sine', 0.045);
      }
      return;
    }

    if (s === 0 || s === 6 || s === 10 || s === 14) {
      playTone(rootBass * 1.75, 0.17, 'sine', 0.12, 0.48);
    }
    if (s === 3 || s === 6 || s === 10 || s === 12) {
      playTone(620 + (bar % 2) * 80, 0.045, 'triangle', 0.042, 0.55);
    }
    if (s === 0 || s === 8) {
      const c1 = song.scale[(bar * 2) % song.scale.length] * 0.5;
      const c2 = song.scale[(bar * 2 + 2) % song.scale.length] * 0.5;
      playTone(c1, 0.42, 'sine', 0.038);
      playTone(c2, 0.42, 'sine', 0.032);
    }
  }

  return {
    songs: AFROBEATS_SONGS,
    stations: AFROBEATS_SONGS,
    get isPlaying() { return playing; },
    get currentSong() { return AFROBEATS_SONGS[songIndex]; },
    get stationId() { return playing ? AFROBEATS_SONGS[songIndex].id : 'off'; },
    get streamStatus() { return streamStatus; },
    get volume() { return volume; },
    setVolume,
    setStation: playSongById,
    playSongById,
    togglePlay,
    nextSong,
    prevSong,
    playRingChime,
    update
  };
}
