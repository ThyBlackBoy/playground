// Naija FM — Live Nigerian Afrobeats FM + Official Fela Kuti Full-Length Track Player.
//
// Two real-audio collections (zero fake synth placeholders for Fela!):
//  1. Live Naija FM: 6 live HTTPS Nigerian Afrobeats & Lagos FM radio streams
//  2. Fela Kuti · Afrobeat Shrine: 7 verified official full-length Fela Kuti tracks via official YouTube embed
//     plus 24/7 live Afrobeat & Jazz FM — persists cleanly in background when you close the phone!

export const AFROBEATS_SONGS = Object.freeze([
  // --- 1. Live Nigerian FM Stations (Lagos, Ibadan, Abeokuta, Enugu — Direct Native HTML5 Audio!) ---
  {
    id: 'cool-fm-lagos',
    category: 'live',
    title: 'Cool FM 96.9 Lagos',
    artist: 'Live Lagos FM · Top Afrobeats Hits',
    streamUrl: 'https://coolfmlagos969-atunwadigital.streamguys1.com/coolfmlagos969'
  },
  {
    id: 'rhythm-937-lagos',
    category: 'live',
    title: 'Rhythm 93.7 FM Lagos',
    artist: 'Live Lagos · Urban Afrobeats & Vibes',
    streamUrl: 'https://rhythmfmlagos-atunwadigital.streamguys1.com/rhythmfmlagos'
  },
  {
    id: 'wazobia-951-lagos',
    category: 'live',
    title: 'Wazobia FM 95.1 Lagos',
    artist: 'Live Pidgin & Street Afrobeats',
    streamUrl: 'https://wazobiafmlagos951-atunwadigital.streamguys1.com/wazobiafmlagos951'
  },
  {
    id: 'nigeria-info-993',
    category: 'live',
    title: 'Nigeria Info 99.3 FM Lagos',
    artist: 'Live Lagos News, Sports & Naija Talk',
    streamUrl: 'https://nigeriainfofmlagos993-atunwadigital.streamguys1.com/nigeriainfofmlagos993'
  },
  {
    id: 'metro-977-lagos',
    category: 'live',
    title: 'Metro 97.7 FM Lagos',
    artist: 'Live Lagos Music & City Life',
    streamUrl: 'https://go.webgateready.com/metrofm/radio.mp3'
  },
  {
    id: 'bond-929-lagos',
    category: 'live',
    title: 'Bond 92.9 FM Lagos',
    artist: 'Live Yoruba, Pidgin & Lagos Hits',
    streamUrl: 'https://go.webgateready.com/bondfm'
  },
  {
    id: 'splash-1055-ibadan',
    category: 'live',
    title: 'Splash FM 105.5 Ibadan',
    artist: 'Live Ibadan · Oyo State Integrity FM',
    streamUrl: 'https://edge.mixlr.com/channel/cfeki'
  },
  {
    id: 'splash-abeokuta',
    category: 'live',
    title: 'Splash FM 106.7 Abeokuta',
    artist: 'Live Ogun State · Afrobeats & Culture',
    streamUrl: 'https://stream.zeno.fm/m9x6zr5trp8uv'
  },
  {
    id: 'urban-radio-enugu',
    category: 'live',
    title: 'Urban Radio 94.5 FM Enugu',
    artist: 'Live Coal City · Eastern Naija Hits',
    streamUrl: 'https://edge.mixlr.com/channel/cfldr'
  },
  {
    id: 'yes-fm-ibadan',
    category: 'live',
    title: 'Yes FM 101.7 Ibadan',
    artist: 'Live Ibadan · Fresh Naija Music',
    streamUrl: 'https://stream.zeno.fm/kqgbf9g3mfhvv'
  },
  {
    id: 'afrofusion-gospel',
    category: 'live',
    title: 'Afrofusion Gospel Radio',
    artist: 'Live Nigeria · Afro-Gospel Praise',
    streamUrl: 'https://a10.asurahosting.com:7120/radio.mp3'
  },
  // --- 2. 24/7 Non-Stop Afrobeats & Amapiano Mixtapes (Full Vocals — Direct Native Mobile Audio!) ---
  {
    id: 'softlife-afrofusion',
    category: 'afrobeats',
    title: 'Softlife Afrofusion 24/7 Mix',
    artist: 'Non-Stop Afrobeats & Amapiano Vocals',
    streamUrl: 'https://a10.asurahosting.com:7540/radio.mp3'
  },
  {
    id: 'bigfm-afrobeats',
    category: 'afrobeats',
    title: 'bigFM Afrobeats & Dancehall',
    artist: '24/7 Top Afrobeats Hits & Mixtapes',
    streamUrl: 'https://stream.bigfm.de/dancehall/mp3-128/radio-browser'
  },
  {
    id: 'world-afrobeats-247',
    category: 'afrobeats',
    title: 'World Music Afrobeats 24/7',
    artist: 'Non-Stop Vocal Afrobeats & Highlife',
    streamUrl: 'https://streaming.exclusive.radio/er/afrobeats/icecast.audio'
  },
  {
    id: 'afrobeat-n1-fm',
    category: 'afrobeats',
    title: 'Afrobeat N1 FM Lagos Mix',
    artist: '24/7 Lagos Afrobeats & Club Mixtape',
    streamUrl: 'https://streamer.radio.co/s919e54210/listen'
  },
  {
    id: 'afrobeat-intl-mix',
    category: 'afrobeats',
    title: 'Afrobeat International 24/7',
    artist: 'Global Afrobeats & West African Hits',
    streamUrl: 'https://listen.radioking.com/radio/397789/stream/449770'
  },
  {
    id: 'radiotiwa-lagos',
    category: 'afrobeats',
    title: 'RadioTiwa Naija Afrobeats',
    artist: '24/7 Pure Nigerian Afrobeats Mixtape',
    streamUrl: 'https://stream.zeno.fm/tvqvamkwe5zuv'
  },
  {
    id: 'gangan-radio-naija',
    category: 'afrobeats',
    title: 'GanGan Radio Naija Party Mix',
    artist: 'Non-Stop Naija Street & Party Vibes',
    streamUrl: 'https://stream.zeno.fm/9reuhyz8up8uv'
  },
  // --- Official Fela Kuti Full-Length Real Tracks (All 7 Originals Restored!) ---
  {
    id: 'fela-water-no-get-enemy',
    category: 'fela',
    title: 'Water No Get Enemy (Full Track)',
    artist: 'Fela Kuti · Official Full Release',
    youtubeId: 'kisTH3SFegc'
  },
  {
    id: 'fela-zombie',
    category: 'fela',
    title: 'Zombie (Full Track)',
    artist: 'Fela Kuti · Official Full Release',
    youtubeId: 'qk3U9Pqy9R0'
  },
  {
    id: 'fela-gentleman',
    category: 'fela',
    title: 'Gentleman (Full LP Track)',
    artist: 'Fela Kuti · Official Full Release',
    youtubeId: 'amW0M3_xeyE'
  },
  {
    id: 'fela-expensive-shit',
    category: 'fela',
    title: 'Expensive Shit (Full Track)',
    artist: 'Fela Kuti · Official Full Release',
    youtubeId: '0cpkCP29Dhg'
  },
  {
    id: 'fela-sorrow-tears-blood',
    category: 'fela',
    title: 'Sorrow, Tears & Blood (Extended)',
    artist: 'Fela Kuti · Original Extended Version',
    youtubeId: 'tj1wpNuQRaM'
  },
  {
    id: 'fela-shakara',
    category: 'fela',
    title: 'Shakara (Official Audio)',
    artist: 'Fela Kuti · Official Release',
    youtubeId: '0cS4iF1Eggc'
  },
  {
    id: 'fela-itt',
    category: 'fela',
    title: 'International Thief Thief (I.T.T.)',
    artist: 'Fela Kuti · Official Full Release',
    youtubeId: 'jptR_YwCs3o'
  },
  // --- Native Mobile Background Fela & Afrobeat Shrine Streams (Instant 1-Tap on Phone!) ---
  {
    id: 'fela-shrine-special',
    category: 'fela',
    title: '📱 Fela Kuti · Shrine Special (Mobile MP3)',
    artist: 'Direct Mobile Background Audio (No Popup)',
    streamUrl: 'https://archive.org/download/PanAfricanHourFelaKutiRadioDocumentaryPt.2/fela2.mp3'
  },
  {
    id: 'fela-afrobeat-mix',
    category: 'fela',
    title: '📱 Lagos Afrobeat Shrine Mix (Mobile MP3)',
    artist: 'Direct Mobile Background Audio (No Popup)',
    streamUrl: 'https://archive.org/download/AfrobeatMix/AfrobeatMix.mp3'
  },
  {
    id: 'fela-afrojazz-live',
    category: 'fela',
    title: '📱 Afrobeat & Jazz Live 24/7 FM',
    artist: 'Live Classic Afrobeat Radio Stream',
    streamUrl: 'https://radio.nitro-server.uk/listen/frobeatsazzadio/radio.mp3'
  },
  {
    id: 'fela-afrobeat-intl',
    category: 'fela',
    title: '📱 Afrobeat International Shrine Radio',
    artist: '24/7 Non-Stop Afrobeat & Lagos Horns',
    streamUrl: 'https://listen.radioking.com/radio/397789/stream/449770'
  }
]);

export function createRadio() {
  let ctx = null;
  let playing = false;
  let songIndex = 0;
  let volume = 0.82;
  let streamStatus = 'Off';

  const audioEl = typeof Audio !== 'undefined' ? new Audio() : null;
  if (audioEl) {
    audioEl.preload = 'none';
    audioEl.volume = volume;
    audioEl.addEventListener('playing', () => { streamStatus = 'LIVE ON AIR'; });
    audioEl.addEventListener('waiting', () => { if (playing) streamStatus = 'Buffering audio...'; });
    audioEl.addEventListener('error', () => { if (playing) streamStatus = 'Stream unavailable — try next track'; });
  }

  // Persistent official YouTube audio player host for the 7 original Fela tracks
  // (stays hidden off-screen on PC; tiny dismissible dock on mobile only when tapping a YouTube track)
  const isTouch = typeof window !== 'undefined' && (('ontouchstart' in window) || (navigator.maxTouchPoints > 0));
  let ytHost = null;
  let ytIframe = null;
  let ytMini = !isTouch;
  let ytDocked = false;
  if (typeof document !== 'undefined') {
    ytHost = document.createElement('div');
    ytHost.id = 'gwnFelaPlayerHost';
    ytHost.style.cssText = 'position:fixed;top:8px;left:8px;width:210px;height:136px;z-index:25;border-radius:10px;overflow:hidden;border:1.5px solid #f2b705;box-shadow:0 8px 24px rgba(0,0,0,0.55);background:#000;pointer-events:none;opacity:0;transform:scale(0.01);transform-origin:top left;transition:opacity .16s ease;';
    const ytBar = document.createElement('div');
    ytBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;background:#101418;color:#f2b705;font:800 9.5px/1 ui-sans-serif,system-ui,sans-serif;padding:4px 7px;';
    ytBar.innerHTML = '<span>🎷 Fela Kuti</span>';
    const minBtn = document.createElement('button');
    minBtn.type = 'button';
    minBtn.textContent = '— Hide';
    minBtn.style.cssText = 'background:rgba(242,183,5,.2);color:#fff;border:1px solid rgba(242,183,5,.5);border-radius:5px;padding:1px 6px;font:800 9px ui-sans-serif,system-ui,sans-serif;cursor:pointer;';
    minBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      ytMini = true;
      applyYouTubeLayout();
    });
    ytBar.appendChild(minBtn);
    ytIframe = document.createElement('iframe');
    ytIframe.style.cssText = 'width:100%;height:112px;border:0;display:block;';
    ytIframe.allow = 'autoplay; encrypted-media; picture-in-picture';
    ytIframe.referrerPolicy = 'strict-origin-when-cross-origin';
    ytIframe.addEventListener('load', () => {
      try {
        ytIframe.contentWindow?.postMessage('{"event":"command","func":"playVideo","args":""}', '*');
      } catch {}
    });
    ytHost.appendChild(ytBar);
    ytHost.appendChild(ytIframe);
    document.body.appendChild(ytHost);
  }

  function applyYouTubeLayout() {
    if (!ytHost) return;
    const song = AFROBEATS_SONGS[songIndex];
    const hasYt = Boolean(playing && song && song.youtubeId);
    if (!hasYt) {
      ytHost.style.opacity = '0';
      ytHost.style.pointerEvents = 'none';
      ytHost.style.transform = 'scale(0.01)';
      return;
    }
    if (isTouch && ytDocked && !ytMini) {
      ytHost.style.opacity = '1';
      ytHost.style.pointerEvents = 'auto';
      ytHost.style.transform = 'scale(1)';
    } else {
      // Keep cleanly invisible in-viewport so audio plays seamlessly in background with ZERO popup!
      ytHost.style.opacity = '0.005';
      ytHost.style.pointerEvents = 'none';
      ytHost.style.transform = 'scale(0.02)';
    }
  }

  function setYouTubeDockVisible(show) {
    ytDocked = Boolean(show);
    if (show && isTouch) ytMini = false;
    applyYouTubeLayout();
  }

  function stopYouTube() {
    if (ytIframe) ytIframe.src = 'about:blank';
    setYouTubeDockVisible(false);
  }

  function stopLiveAudio() {
    if (audioEl) {
      try {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
      } catch { /* ignore */ }
    }
  }

  function startCurrentTrack() {
    const song = AFROBEATS_SONGS[songIndex];
    if (!song) return;

    if (song.youtubeId) {
      stopLiveAudio();
      if (ytIframe) {
        ytIframe.src = `https://www.youtube.com/embed/${song.youtubeId}?autoplay=1&rel=0&playsinline=1&enablejsapi=1`;
      }
      streamStatus = '🎷 Official Fela Kuti Playing';
      setYouTubeDockVisible(true);
      return;
    }

    stopYouTube();
    if (audioEl && song.streamUrl) {
      try {
        audioEl.pause();
        audioEl.src = song.streamUrl;
        audioEl.volume = volume;
        streamStatus = song.category === 'fela' ? '🎷 Loading Fela & Afrobeat...' : 'Connecting live FM...';
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => { if (playing) streamStatus = 'Tap Play to start audio'; });
        }
      } catch {
        streamStatus = 'Stream error';
      }
    }
  }

  function playRingChime(index = 0) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25 * Math.pow(1.06, index % 8), now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.12 * volume, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  function playSongById(id) {
    if (id === 'off') {
      playing = false;
      streamStatus = 'Off';
      stopLiveAudio();
      stopYouTube();
      return null;
    }
    const idx = AFROBEATS_SONGS.findIndex((s) => s.id === id);
    if (idx >= 0) songIndex = idx;
    playing = true;
    startCurrentTrack();
    return AFROBEATS_SONGS[songIndex];
  }

  function togglePlay() {
    playing = !playing;
    if (playing) startCurrentTrack();
    else {
      streamStatus = 'Paused';
      stopLiveAudio();
      stopYouTube();
    }
    return playing;
  }

  function nextSong() {
    songIndex = (songIndex + 1) % AFROBEATS_SONGS.length;
    playing = true;
    startCurrentTrack();
    return AFROBEATS_SONGS[songIndex];
  }

  function prevSong() {
    songIndex = (songIndex - 1 + AFROBEATS_SONGS.length) % AFROBEATS_SONGS.length;
    playing = true;
    startCurrentTrack();
    return AFROBEATS_SONGS[songIndex];
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (audioEl) audioEl.volume = volume;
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
    setYouTubeDockVisible,
    setStation: playSongById,
    playSongById,
    togglePlay,
    nextSong,
    prevSong,
    playRingChime,
    update() {}
  };
}
