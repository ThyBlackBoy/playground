// In-Game Naija Phone Overlay (Feature #7 Upgraded):
//  - 🏙️ Life: 32 Lagos Life & PH Life real-GPS venues
//  - 🎵 Naija FM: 8 selectable Afrobeats songs with Now Playing bar, Play/Pause & Prev/Next
//  - ✈️ Air & Boost: Multi-Stage Supersonic/Hypersonic Boost Gears + Mid-Air Plane/Jet/Chopper Switcher
//  - 👕 Fits: 5 visible 3D Nigerian costumes & outfits (auto-shows character in 3D view)
//  - 📍 Spots & 💍 Rings: Bookmarked GPS spots + Sky-Ring Time Trials

import { LAGOS_LIFE_VENUES, PH_LIFE_VENUES } from '../world/city-life-venues.mjs';

export function createNaijaPhone({
  radio,
  wardrobe,
  persistence,
  skyRings,
  aerial,
  getCurrentGps,
  onTeleportBookmark,
  onStartRings,
  onEnsureCharacterVisible,
  onToast
}) {
  let open = false;
  let activeTab = 'radio';
  let activeCity = 'lagos';
  const gallery = [];

  const style = document.createElement('style');
  style.textContent = `
    #phoneToggleBtn {
      position: fixed; top: 12px; right: 472px;
      padding: 7px 13px; background: rgba(244, 235, 217, 0.94); color: #1c1f22;
      border: 2px solid #1c1f22; border-radius: 999px;
      font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
      font-size: 12px; font-weight: 800; cursor: pointer;
      box-shadow: 0 4px 16px rgba(0,0,0,0.28); z-index: 7;
    }
    #phoneToggleBtn:hover { background: #f2b705; }
    #naijaPhone {
      position: fixed; bottom: 54px; right: 16px; width: 328px; max-height: 468px;
      background: rgba(244, 235, 217, 0.97); color: #1c1f22;
      border: 3px solid #1c1f22; border-radius: 22px; padding: 12px;
      font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
      box-shadow: 0 16px 40px rgba(0,0,0,0.42); z-index: 9;
      display: flex; flex-direction: column; gap: 9px;
    }
    #naijaPhone[hidden] { display: none; }
    .np-head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 900; }
    .np-tabs { display: flex; gap: 3px; flex-wrap: wrap; }
    .np-tab {
      flex: 1; border: 2px solid #1c1f22; background: #fff8ea; border-radius: 10px;
      padding: 5px 4px; font-size: 10.5px; font-weight: 800; cursor: pointer; white-space: nowrap;
    }
    .np-tab.active { background: #e87a38; color: #fff; }
    .np-body { display: flex; flex-direction: column; gap: 6px; overflow-y: auto; max-height: 340px; }
    .np-item {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 7px 10px; border: 2px solid #1c1f22; border-radius: 12px;
      background: #fff8ea; cursor: pointer; font-size: 12px; font-weight: 800; text-align: left;
    }
    .np-item:hover { background: #f2b705; }
    .np-item.active { background: #0e7c47; color: #fff; }
    .np-sub { font-size: 10px; font-weight: 600; opacity: 0.85; display: block; }
    .np-row { display: flex; gap: 5px; }
    .np-input {
      flex: 1; border: 2px solid #1c1f22; border-radius: 10px; padding: 6px 8px;
      font-size: 12px; font-weight: 700; background: #fff;
    }
    .np-sec { font-size: 10.5px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.05em; color: #474d52; margin-top: 2px; }
    .np-gallery { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .np-thumb { width: 100%; border-radius: 8px; border: 2px solid #1c1f22; cursor: pointer; }
  `;
  document.head.appendChild(style);

  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'phoneToggleBtn';
  toggleBtn.type = 'button';
  toggleBtn.textContent = '📱 Phone · FM · Jets (N)';
  toggleBtn.title = 'Open Naija Phone: Afrobeats Songs, Supersonic Jets, Outfits & Lagos/PH Life';
  document.body.appendChild(toggleBtn);

  const panel = document.createElement('div');
  panel.id = 'naijaPhone';
  panel.hidden = true;
  document.body.appendChild(panel);

  function render() {
    if (!open) return;
    panel.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'np-head';
    const curSong = radio.currentSong;
    head.innerHTML = `<span>🇳🇬 NAIJA PHONE ${radio.isPlaying ? '· 🎵 ' + curSong.title.slice(0, 16) : ''}</span>`;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'np-tab';
    closeBtn.style.flex = '0 0 auto';
    closeBtn.style.padding = '3px 9px';
    closeBtn.textContent = '✕';
    closeBtn.onclick = () => setOpen(false);
    head.appendChild(closeBtn);
    panel.appendChild(head);

    const tabs = document.createElement('div');
    tabs.className = 'np-tabs';
    for (const [id, label] of [
      ['radio', '🎵 FM'],
      ['air', '✈️ Air'],
      ['wardrobe', '👕 Fits'],
      ['cities', '🏙️ Life'],
      ['bookmarks', '📍 Spots']
    ]) {
      const b = document.createElement('button');
      b.className = 'np-tab' + (activeTab === id ? ' active' : '');
      b.textContent = label;
      b.onclick = () => { activeTab = id; render(); };
      tabs.appendChild(b);
    }
    panel.appendChild(tabs);

    const body = document.createElement('div');
    body.className = 'np-body';

    if (activeTab === 'radio') {
      // Top playback control bar (Prev / Play-Pause / Next)
      const ctrlRow = document.createElement('div');
      ctrlRow.className = 'np-row';
      const prevBtn = document.createElement('button');
      prevBtn.className = 'np-tab';
      prevBtn.textContent = '⏮ Prev';
      prevBtn.onclick = () => {
        const s = radio.prevSong();
        if (onToast) onToast(`🎵 Naija FM: "${s.title}" (${s.bpm} BPM)`);
        render();
      };
      const playBtn = document.createElement('button');
      playBtn.className = 'np-tab active';
      playBtn.textContent = radio.isPlaying ? '⏸ Pause FM' : '▶ Play FM';
      playBtn.onclick = () => {
        const on = radio.togglePlay();
        if (onToast) onToast(on ? `🎵 Playing "${radio.currentSong.title}"` : '🔇 Naija FM Paused');
        render();
      };
      const nextBtn = document.createElement('button');
      nextBtn.className = 'np-tab';
      nextBtn.textContent = 'Next ⏭ (R)';
      nextBtn.onclick = () => {
        const s = radio.nextSong();
        if (onToast) onToast(`🎵 Naija FM: "${s.title}" (${s.bpm} BPM)`);
        render();
      };
      ctrlRow.append(prevBtn, playBtn, nextBtn);
      body.appendChild(ctrlRow);

      for (const song of radio.songs) {
        const isCurrent = radio.isPlaying && radio.currentSong.id === song.id;
        const b = document.createElement('button');
        b.className = 'np-item' + (isCurrent ? ' active' : '');
        b.innerHTML = `<span>${song.title}<span class="np-sub">${song.artist} · ${song.bpm} BPM</span></span><span>${isCurrent ? '🔊' : '▶'}</span>`;
        b.onclick = () => {
          radio.playSongById(song.id);
          if (onToast) onToast(`🎵 Now Playing: "${song.title}" — ${song.artist}`);
          render();
        };
        body.appendChild(b);
      }
    } else if (activeTab === 'air') {
      const av = aerial?.airVehicles;
      if (av) {
        const sec1 = document.createElement('div');
        sec1.className = 'np-sec';
        sec1.textContent = 'Mid-Air Transport Mode (Press X in Air)';
        body.appendChild(sec1);
        for (const m of av.modes) {
          const isCur = av.currentMode.id === m.id;
          const b = document.createElement('button');
          b.className = 'np-item' + (isCur ? ' active' : '');
          b.innerHTML = `<span>${m.icon} ${m.name}<span class="np-sub">Switch mid-air or launch now</span></span><span>${isCur ? 'ACTIVE' : 'Fly'}</span>`;
          b.onclick = () => {
            av.setAirCraftMode(m.id);
            av.setBoostGear(m.defaultGear);
            if (!aerial.state.active) aerial.startFlight({});
            else aerial.setAerialMode('FLIGHT');
            if (onToast) onToast(`${m.icon} Switched to ${m.name} (${av.currentGear.name})!`);
            render();
          };
          body.appendChild(b);
        }

        const sec2 = document.createElement('div');
        sec2.className = 'np-sec';
        sec2.textContent = 'Supersonic Boost Speed Gear (Press B or 1–4)';
        body.appendChild(sec2);
        for (const g of av.gears) {
          const isCur = av.currentGear.id === g.id;
          const b = document.createElement('button');
          b.className = 'np-item' + (isCur ? ' active' : '');
          b.innerHTML = `<span>⚡ ${g.label}<span class="np-sub">Hold Shift + W in flight for ${g.boostSpd} m/s boost</span></span><span>${isCur ? '✓' : 'Set'}</span>`;
          b.onclick = () => {
            av.setBoostGear(g.id);
            if (onToast) onToast(`⚡ Flight Speed: ${g.label}`);
            render();
          };
          body.appendChild(b);
        }
      }
    } else if (activeTab === 'wardrobe') {
      const hint = document.createElement('div');
      hint.className = 'np-sec';
      hint.textContent = 'Select Costume & 3D Headgear (Press O anytime)';
      body.appendChild(hint);
      for (const fit of wardrobe.outfits) {
        const isAct = wardrobe.current.id === fit.id;
        const b = document.createElement('button');
        b.className = 'np-item' + (isAct ? ' active' : '');
        b.innerHTML = `<span>${fit.name}<span class="np-sub">${fit.desc}</span></span><span>${isAct ? '✓ Wearing' : 'Wear'}</span>`;
        b.onclick = () => {
          if (onEnsureCharacterVisible) onEnsureCharacterVisible();
          wardrobe.setOutfitById(fit.id, true);
          render();
        };
        body.appendChild(b);
      }
    } else if (activeTab === 'cities') {
      const cityBar = document.createElement('div');
      cityBar.className = 'np-row';
      for (const [cid, label] of [['lagos', '🌆 Lagos Life (16)'], ['ph', '🌴 PH Life (16)']]) {
        const b = document.createElement('button');
        b.className = 'np-tab' + (activeCity === cid ? ' active' : '');
        b.textContent = label;
        b.onclick = () => { activeCity = cid; render(); };
        cityBar.appendChild(b);
      }
      body.appendChild(cityBar);

      const list = activeCity === 'ph' ? PH_LIFE_VENUES : LAGOS_LIFE_VENUES;
      for (const v of list) {
        const b = document.createElement('button');
        b.className = 'np-item';
        b.innerHTML = `<span>${v.name}<span class="np-sub">${v.district} · ${v.category}</span></span><span>🪂 Go</span>`;
        b.onclick = () => {
          setOpen(false);
          if (onTeleportBookmark) onTeleportBookmark({ name: v.name, lat: v.lat, lng: v.lng });
        };
        body.appendChild(b);
      }
    } else if (activeTab === 'bookmarks') {
      const launch = document.createElement('button');
      launch.className = 'np-item active';
      launch.innerHTML = `<span>💍 ${skyRings.active ? 'Restart Sky-Ring Course' : 'Start Sky-Ring Time Trial'}<span class="np-sub">8 golden aerial rings + ghost trail</span></span><span>⚡</span>`;
      launch.onclick = () => {
        setOpen(false);
        if (onStartRings) onStartRings();
      };
      body.appendChild(launch);

      const addRow = document.createElement('div');
      addRow.className = 'np-row';
      const inp = document.createElement('input');
      inp.className = 'np-input';
      inp.placeholder = 'Bookmark current GPS spot…';
      const saveBtn = document.createElement('button');
      saveBtn.className = 'np-tab active';
      saveBtn.style.flex = '0 0 auto';
      saveBtn.style.padding = '6px 10px';
      saveBtn.textContent = '+ Save';
      saveBtn.onclick = () => {
        const gps = getCurrentGps ? getCurrentGps() : { lat: 6.4281, lng: 3.4219, name: 'Saved Spot' };
        const label = inp.value.trim() || gps.name || 'Saved Spot';
        persistence.addBookmark(label, gps.lat, gps.lng);
        if (onToast) onToast(`Bookmarked "${label}"!`);
        render();
      };
      addRow.append(inp, saveBtn);
      body.appendChild(addRow);

      for (const bm of persistence.profile.bookmarks) {
        const b = document.createElement('button');
        b.className = 'np-item';
        b.innerHTML = `<span>${bm.name}<span class="np-sub">${bm.lat.toFixed(4)}°N, ${bm.lng.toFixed(4)}°E</span></span><span>🪂 Go</span>`;
        b.onclick = () => {
          setOpen(false);
          if (onTeleportBookmark) onTeleportBookmark(bm);
        };
        body.appendChild(b);
      }
    }

    panel.appendChild(body);
  }

  function setOpen(next) {
    open = Boolean(next);
    panel.hidden = !open;
    if (open) render();
  }

  function toggle() {
    setOpen(!open);
  }

  function addPhoto(dataUrl) {
    if (!dataUrl) return;
    gallery.unshift(dataUrl);
    if (gallery.length > 8) gallery.length = 8;
  }

  toggleBtn.addEventListener('click', toggle);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyN' && !e.repeat && document.activeElement?.tagName !== 'INPUT') {
      toggle();
    }
  });

  return {
    get isOpen() { return open; },
    setOpen,
    toggle,
    render,
    addPhoto
  };
}
