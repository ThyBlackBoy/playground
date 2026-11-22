// Naija FM — Live Nigerian Afrobeats & Lagos FM Internet Radio + Offline Synth Fallback.
//
// Streams real live Afrobeats, Afrofusion, Amapiano & Lagos FM broadcasts directly via HTML5 Audio,
// with automatic graceful fallback to the built-in groove synth if offline or blocked.

export const AFROBEATS_SONGS = Object.freeze([
  {
    id: 'softlife-afrofusion',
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
    title: 'Afrofusion Gospel Radio',
    artist: 'Live Nigeria · Afro-Gospel Praise',
    streamUrl: 'https://a10.asurahosting.com:7120/radio.mp3',
    live: true,
    bpm: 102,
    style: 'highlife',
    scale: [293.66, 329.63, 369.99, 440.00, 493.88, 587.33],
    bass: [73.42, 98.00, 110.00, 73.42],
    leadType: 'sine'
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
      streamStatus = 'Offline Synth Fallback';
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
        usingLiveStream = true; // Suppress synth while live stream connects
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            if (!playing) return;
            usingLiveStream = false;
            streamStatus = 'Offline Synth Fallback';
            ensureCtx();
          });
        }
        return;
      } catch {
        usingLiveStream = false;
      }
    }
    streamStatus = 'Offline Synth Fallback';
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
    g.gain.linearRampToValueAtTime(gainPeak * volume, now + 0.014);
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
    // Only synthesize fallback groove when playing AND live FM stream is unavailable
    if (!playing || usingLiveStream || dt <= 0) return;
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
