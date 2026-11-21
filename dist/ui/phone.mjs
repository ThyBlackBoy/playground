// In-Game Naija Phone Overlay (Feature #7).
//
// Press N (or click the compact Phone button) to slide up a Ghibli-parchment
// handheld with 4 tabs:
//   1. Radio (Afrobeats / Highlife / Abuja Lo-Fi procedural stations)
//   2. Wardrobe (5 Nigerian & Hero outfits)
//   3. Bookmarks (save current GPS spot + 1-click Sky-Drop, stored in IndexedDB)
//   4. Rings & Photos (launch Sky-Ring Time Trial + view Photo Mode gallery)

import { LAGOS_LIFE_VENUES, PH_LIFE_VENUES } from '../world/city-life-venues.mjs';

export function createNaijaPhone({
  radio,
  wardrobe,
  persistence,
  skyRings,
  getCurrentGps,
  onTeleportBookmark,
  onStartRings,
  onToast
}) {
  let open = false;
  let activeTab = 'cities';
  let activeCity = 'lagos';
  const gallery = [];

  // Inject compact Phone button + drawer directly so index.html stays super clean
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
      position: fixed; bottom: 54px; right: 16px; width: 310px; max-height: 440px;
      background: rgba(244, 235, 217, 0.97); color: #1c1f22;
      border: 3px solid #1c1f22; border-radius: 22px; padding: 12px;
      font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
      box-shadow: 0 16px 40px rgba(0,0,0,0.42); z-index: 9;
      display: flex; flex-direction: column; gap: 10px;
    }
    #naijaPhone[hidden] { display: none; }
    .np-head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 900; }
    .np-tabs { display: flex; gap: 4px; }
    .np-tab {
      flex: 1; border: 2px solid #1c1f22; background: #fff8ea; border-radius: 10px;
      padding: 5px 4px; font-size: 11px; font-weight: 800; cursor: pointer;
    }
    .np-tab.active { background: #e87a38; color: #fff; }
    .np-body { display: flex; flex-direction: column; gap: 7px; overflow-y: auto; max-height: 310px; }
    .np-item {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 8px 10px; border: 2px solid #1c1f22; border-radius: 12px;
      background: #fff8ea; cursor: pointer; font-size: 12px; font-weight: 800; text-align: left;
    }
    .np-item:hover { background: #f2b705; }
    .np-item.active { background: #0e7c47; color: #fff; }
    .np-sub { font-size: 10px; font-weight: 600; opacity: 0.8; display: block; }
    .np-row { display: flex; gap: 6px; }
    .np-input {
      flex: 1; border: 2px solid #1c1f22; border-radius: 10px; padding: 6px 8px;
      font-size: 12px; font-weight: 700; background: #fff;
    }
    .np-gallery { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .np-thumb { width: 100%; border-radius: 8px; border: 2px solid #1c1f22; cursor: pointer; }
  `;
  document.head.appendChild(style);

  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'phoneToggleBtn';
  toggleBtn.type = 'button';
  toggleBtn.textContent = '📱 Phone (N)';
  toggleBtn.title = 'Open Naija Phone: Afrobeats Radio, Wardrobe, Bookmarks & Sky Rings';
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
    head.innerHTML = `<span>🇳🇬 NAIJA PHONE</span>`;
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
      ['cities', '🏙️ Life'],
      ['radio', '🎵 Radio'],
      ['wardrobe', '👕 Fits'],
      ['bookmarks', '📍 Spots'],
      ['trials', '💍 Rings']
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

    if (activeTab === 'cities') {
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
    } else if (activeTab === 'radio') {
      for (const st of radio.stations) {
        const b = document.createElement('button');
        b.className = 'np-item' + (radio.stationId === st.id ? ' active' : '');
        b.innerHTML = `<span>${st.name}<span class="np-sub">${st.bpm ? st.bpm + ' BPM · Live Synth' : 'Muted'}</span></span><span>${radio.stationId === st.id ? '🔊' : '▶'}</span>`;
        b.onclick = () => {
          radio.setStation(st.id);
          if (onToast) onToast(`Radio: ${st.name}`);
          render();
        };
        body.appendChild(b);
      }
    } else if (activeTab === 'wardrobe') {
      for (const fit of wardrobe.outfits) {
        const isAct = wardrobe.current.id === fit.id;
        const b = document.createElement('button');
        b.className = 'np-item' + (isAct ? ' active' : '');
        b.innerHTML = `<span>${fit.name}<span class="np-sub">${fit.desc}</span></span><span>${isAct ? '✓' : 'Wear'}</span>`;
        b.onclick = () => {
          wardrobe.setOutfitById(fit.id, true);
          render();
        };
        body.appendChild(b);
      }
    } else if (activeTab === 'bookmarks') {
      const addRow = document.createElement('div');
      addRow.className = 'np-row';
      const inp = document.createElement('input');
      inp.className = 'np-input';
      inp.placeholder = 'Name current spot…';
      const saveBtn = document.createElement('button');
      saveBtn.className = 'np-tab active';
      saveBtn.style.flex = '0 0 auto';
      saveBtn.style.padding = '6px 10px';
      saveBtn.textContent = '+ Save';
      saveBtn.onclick = () => {
        const gps = getCurrentGps ? getCurrentGps() : { lat: 6.4281, lng: 3.4219, name: 'Saved Spot' };
        const label = inp.value.trim() || gps.name || 'Saved Spot';
        persistence.addBookmark(label, gps.lat, gps.lng);
        if (onToast) onToast(`Bookmarked "${label}" to IndexedDB!`);
        render();
      };
      addRow.appendChild(inp);
      addRow.appendChild(saveBtn);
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
    } else if (activeTab === 'trials') {
      const launch = document.createElement('button');
      launch.className = 'np-item active';
      launch.innerHTML = `<span>${skyRings.active ? 'Restart Sky-Ring Course Here' : 'Start Sky-Ring Time Trial'}<span class="np-sub">8 golden aerial rings + ghost trail</span></span><span>⚡</span>`;
      launch.onclick = () => {
        setOpen(false);
        if (onStartRings) onStartRings();
      };
      body.appendChild(launch);

      const bests = persistence.profile.bestRingTimes || {};
      const bestKeys = Object.keys(bests);
      if (bestKeys.length > 0) {
        const rec = document.createElement('div');
        rec.style.fontSize = '11px';
        rec.style.fontWeight = '700';
        rec.textContent = 'Best Times: ' + bestKeys.map((k) => `${k} ${bests[k]}s`).join(' · ');
        body.appendChild(rec);
      }

      if (gallery.length > 0) {
        const gTitle = document.createElement('div');
        gTitle.style.fontSize = '11px';
        gTitle.style.fontWeight = '800';
        gTitle.textContent = `Photo Roll (${gallery.length}) — Press P for Photo Mode`;
        body.appendChild(gTitle);
        const grid = document.createElement('div');
        grid.className = 'np-gallery';
        for (const url of gallery) {
          const img = document.createElement('img');
          img.className = 'np-thumb';
          img.src = url;
          img.onclick = () => window.open(url, '_blank');
          grid.appendChild(img);
        }
        body.appendChild(grid);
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
    if (open && activeTab === 'trials') render();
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
    addPhoto
  };
}
