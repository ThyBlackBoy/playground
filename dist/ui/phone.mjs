// GTA / Lagos Life Interactive Smartphone UI (N key):
// Realistic smartphone bezel, 5G status bar, 3x3 app launcher, Supabase Profile,
// Contacts (Friends + Room Codes + Join GPS), Live Chat & Emotes, Lagos Beaches & Jetski/Boat,
// Live Afrobeats Naija FM, Air/Boost Rides, Outfits, City Trips & GPS Bookmarks.

import { LAGOS_LIFE_VENUES, PH_LIFE_VENUES, STATE_HOTSPOT_VENUES } from '../world/city-life-venues.mjs';
import { renderPassportHub } from './naija-passport-app.mjs';
import { renderProExpansionApp, renderIwajuApp } from './exp-phone-pro.mjs';

const NIGERIA_STATES = [
  'Lagos', 'Abuja FCT', 'Rivers', 'Kano', 'Oyo', 'Ogun', 'Enugu', 'Kaduna',
  'Delta', 'Edo', 'Anambra', 'Akwa Ibom', 'Cross River', 'Imo', 'Kwara', 'Plateau'
];

const APPS = [
  { id: 'profile', icon: '👤', label: 'Profile', bg: 'linear-gradient(135deg,#0e7c47,#17b96b)' },
  { id: 'contacts', icon: '👥', label: 'Contacts', bg: 'linear-gradient(135deg,#2563eb,#38bdf8)' },
  { id: 'chat', icon: '💬', label: 'Chat', bg: 'linear-gradient(135deg,#16a34a,#4ade80)' },
  { id: 'beaches', icon: '🏖️', label: 'Beaches', bg: 'linear-gradient(135deg,#0284c7,#06b6d4)' },
  { id: 'games', icon: '🎮', label: 'Games', bg: 'linear-gradient(135deg,#e11d48,#f43f5e)' },
  { id: 'radio', icon: '🎵', label: 'Naija FM', bg: 'linear-gradient(135deg,#ea580c,#f59e0b)' },
  { id: 'life', icon: '🏙️', label: 'City Life', bg: 'linear-gradient(135deg,#7c3aed,#c084fc)' },
  { id: 'air', icon: '🛩️', label: 'Rides', bg: 'linear-gradient(135deg,#dc2626,#fb7185)' },
  { id: 'outfits', icon: '👕', label: 'Fits', bg: 'linear-gradient(135deg,#d97706,#facc15)' },
  { id: 'passport', icon: '🏆', label: 'Passport', bg: 'linear-gradient(135deg,#0f766e,#10b981)' },
  { id: 'pro', icon: '⚡', label: 'Naija Pro', bg: 'linear-gradient(135deg,#7c3aed,#ec4899)' },
  { id: 'iwaju', icon: '🦎', label: 'Iwájú', bg: 'linear-gradient(135deg,#0891b2,#06b6d4)' }
];

export function createNaijaPhone({
  radio,
  wardrobe,
  persistence,
  skyRings,
  aerial,
  multiplayer,
  miniGames,
  quality,
  photoreal3D,
  gameplayPack,
  aerialPack,
  vehiclePack,
  atmospherePack,
  rpgPack,
  controlsPack,
  iwajuPack,
  studioAvatar,
  time,
  getCurrentGps,
  onTeleportBookmark,
  onStartRings,
  onSpawnWatercraft,
  onEnsureCharacterVisible,
  onToast
}) {
  let open = false;
  let activeApp = 'home';
  let activeCity = 'lagos';
  let activeRadioTab = 'live'; // 'live' | 'fela'
  let authMode = 'signup'; // 'signup' | 'signin'
  let unreadChat = 0;

  const style = document.createElement('style');
  style.textContent = `
    #phoneToggleBtn{position:fixed;top:12px;right:472px;padding:7px 13px;background:linear-gradient(135deg,#101820,#1c2c24);color:#f8f4e8;border:2px solid #f2b705;border-radius:999px;font-family:ui-sans-serif,system-ui,sans-serif;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.34);z-index:7}
    #phoneToggleBtn:hover{background:#f2b705;color:#101820}
    #naijaPhone{position:fixed;bottom:50px;right:16px;width:312px;height:530px;background:#0d1318;color:#f4f6f8;border:4px solid #1f2933;border-radius:34px;padding:10px 11px;font-family:ui-sans-serif,system-ui,sans-serif;box-shadow:0 22px 52px rgba(0,0,0,.62),inset 0 0 0 1.5px rgba(255,255,255,.12);z-index:9;display:flex;flex-direction:column;overflow:hidden}
    #naijaPhone[hidden]{display:none}
    .np-notch{width:96px;height:14px;background:#050709;border-radius:0 0 12px 12px;margin:-10px auto 4px;display:flex;align-items:center;justify-content:center;gap:6px}
    .np-speaker{width:34px;height:3px;border-radius:3px;background:#26313c}
    .np-cam{width:6px;height:6px;border-radius:50%;background:#1e3a5f}
    .np-status{display:flex;align-items:center;justify-content:space-between;font-size:10px;font-weight:800;color:#cbd5e1;padding:0 6px 6px;border-bottom:1px solid rgba(255,255,255,.08)}
    .np-screen{flex:1;display:flex;flex-direction:column;gap:8px;overflow-y:auto;padding:8px 3px 6px;background:radial-gradient(circle at 20% 0%,rgba(14,124,71,.22),rgba(13,19,24,.96) 65%);border-radius:18px}
    .np-appbar{display:flex;align-items:center;justify-content:space-between;padding:4px 8px;background:rgba(255,255,255,.06);border-radius:12px;font-size:12.5px;font-weight:900;color:#f8fafc}
    .np-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:11px 8px;padding:8px 6px}
    .np-appicon{display:flex;flex-direction:column;align-items:center;gap:5px;background:none;border:none;color:#f8fafc;cursor:pointer;padding:2px}
    .np-appicon-box{width:58px;height:58px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-size:25px;box-shadow:0 6px 14px rgba(0,0,0,.35),inset 0 1px 1px rgba(255,255,255,.35);transition:transform .12s ease;position:relative}
    .np-appicon:hover .np-appicon-box{transform:scale(1.07)}
    .np-appicon-lbl{font-size:10.5px;font-weight:700;color:#e2e8f0}
    .np-badge{position:absolute;top:-4px;right:-4px;background:#ef4444;color:#fff;font-size:9px;font-weight:900;border-radius:999px;padding:1px 5px}
    .np-card{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:9px 10px;display:flex;flex-direction:column;gap:5px}
    .np-item{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:8px 10px;border:1px solid rgba(255,255,255,.14);border-radius:12px;background:rgba(255,255,255,.07);color:#f8fafc;cursor:pointer;font-size:11.5px;font-weight:800;text-align:left}
    .np-item:hover{background:rgba(242,183,5,.22);border-color:#f2b705}
    .np-item.active{background:#0e7c47;border-color:#4ade80;color:#fff}
    .np-sub{font-size:10px;font-weight:600;color:#94a3b8;display:block;margin-top:1px}
    .np-item.active .np-sub{color:#d1fae5}
    .np-row{display:flex;gap:5px}
    .np-input,.np-select{flex:1;border:1.5px solid rgba(255,255,255,.18);border-radius:10px;padding:7px 9px;font-size:11.5px;font-weight:700;background:rgba(10,15,20,.85);color:#f8fafc;min-width:0}
    .np-sec{font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:.06em;color:#f2b705;padding:2px 4px 0}
    .np-nav{display:flex;align-items:center;justify-content:space-around;padding:6px 8px 2px;border-top:1px solid rgba(255,255,255,.08)}
    .np-navbtn{background:rgba(255,255,255,.08);color:#e2e8f0;border:none;border-radius:999px;padding:5px 14px;font-size:11px;font-weight:800;cursor:pointer}
    .np-navbtn:hover{background:#f2b705;color:#0d1318}
    .np-chatlog{display:flex;flex-direction:column;gap:5px;max-height:225px;overflow-y:auto;padding:4px;background:rgba(0,0,0,.25);border-radius:12px}
    .np-msg{background:rgba(255,255,255,.08);border-radius:10px;padding:6px 8px;font-size:11px;line-height:1.3}
    .np-msg b{color:#f2b705}
  `;
  document.head.appendChild(style);

  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'phoneToggleBtn';
  toggleBtn.type = 'button';
  toggleBtn.textContent = '📱 Naija Phone (N)';
  toggleBtn.title = 'Open Interactive Naija Smartphone (Profile, Contacts, Chat, Beaches, FM, Rides)';
  document.body.appendChild(toggleBtn);

  const panel = document.createElement('div');
  panel.id = 'naijaPhone';
  panel.hidden = true;
  panel.innerHTML = `
    <div class="np-notch"><div class="np-speaker"></div><div class="np-cam"></div></div>
    <div class="np-status">
      <span id="npStatusLeft">5G NAIJA · 📶</span>
      <span id="npClock">12:00 WAT</span>
      <span id="npStatusRight">🔋 94%</span>
    </div>
    <div class="np-screen" id="npScreen"></div>
    <div class="np-nav">
      <button class="np-navbtn" id="npBackBtn" type="button">◀ Back</button>
      <button class="np-navbtn" id="npHomeBtn" type="button">⌂ Home</button>
      <button class="np-navbtn" id="npCloseBtn" type="button">✕ Close</button>
    </div>
  `;
  document.body.appendChild(panel);

  const screenEl = panel.querySelector('#npScreen');
  const clockEl = panel.querySelector('#npClock');
  const statusLeftEl = panel.querySelector('#npStatusLeft');

  function updateStatusBar() {
    const now = new Date();
    clockEl.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} WAT`;
    const peers = multiplayer?.onlinePeers?.length || 0;
    statusLeftEl.textContent = `5G NAIJA · ${peers + 1} online`;
  }

  function appHeader(title, rightText = '') {
    const h = document.createElement('div');
    h.className = 'np-appbar';
    h.innerHTML = `<span>${title}</span><span style="font-size:10px;color:#f2b705;">${rightText}</span>`;
    screenEl.appendChild(h);
  }

  function renderHome() {
    const prof = multiplayer?.profile;
    const banner = document.createElement('div');
    banner.className = 'np-card';
    banner.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="font-size:13px;font-weight:900;color:#fff;">${prof ? prof.display_name : 'Naija Explorer (Guest)'}</div>
          <div class="np-sub">${prof ? `${prof.home_state} · Code: ${prof.friend_code}` : 'Tap Profile to save & add friends'}</div>
        </div>
        <span style="font-size:10px;font-weight:800;background:#0e7c47;padding:3px 7px;border-radius:999px;">${multiplayer?.roomCode || 'LAGOS'}</span>
      </div>
    `;
    screenEl.appendChild(banner);

    const grid = document.createElement('div');
    grid.className = 'np-grid';
    for (const app of APPS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'np-appicon';
      const badge = app.id === 'chat' && unreadChat > 0 ? `<span class="np-badge">${unreadChat}</span>` : '';
      btn.innerHTML = `
        <div class="np-appicon-box" style="background:${app.bg};">${app.icon}${badge}</div>
        <span class="np-appicon-lbl">${app.label}</span>
      `;
      btn.addEventListener('click', () => {
        activeApp = app.id;
        if (app.id === 'chat') unreadChat = 0;
        renderBody();
      });
      grid.appendChild(btn);
    }
    screenEl.appendChild(grid);

    const miniRadio = document.createElement('button');
    miniRadio.type = 'button';
    miniRadio.className = `np-item${radio.isPlaying ? ' active' : ''}`;
    miniRadio.innerHTML = `<span>🎵 ${radio.currentSong.title}<span class="np-sub">${radio.isPlaying ? radio.streamStatus : 'Tap to play live Afrobeats FM'}</span></span><span>${radio.isPlaying ? '⏸' : '▶'}</span>`;
    miniRadio.addEventListener('click', () => {
      radio.togglePlay();
      renderBody();
    });
    screenEl.appendChild(miniRadio);

    if (quality) {
      const qRow = document.createElement('div');
      qRow.className = 'np-row';
      for (const [qid, qlbl] of [['low', 'LOW'], ['medium', 'MED · PBR'], ['high', 'HIGH · GTAO']]) {
        const qb = document.createElement('button');
        qb.type = 'button';
        qb.className = `np-item${quality.id === qid ? ' active' : ''}`;
        qb.style.flex = '1'; qb.style.justifyContent = 'center'; qb.style.padding = '5px 4px'; qb.style.fontSize = '9.5px';
        qb.textContent = qlbl;
        qb.addEventListener('click', () => {
          quality.set(qid);
          renderBody();
        });
        qRow.appendChild(qb);
      }
      screenEl.appendChild(qRow);
    }

    if (photoreal3D) {
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = `np-item${photoreal3D.enabled ? ' active' : ''}`;
      pBtn.innerHTML = `<span>🌍 Photoreal 3D Cities<span class="np-sub">${photoreal3D.status}</span></span><span>${photoreal3D.enabled ? 'ON' : 'Setup'}</span>`;
      pBtn.addEventListener('click', () => {
        if (photoreal3D.enabled) {
          photoreal3D.setConfig({ active: false });
          onToast?.('Switched to PBR OpenFreeMap 3D');
          renderBody();
          return;
        }
        const key = window.prompt('Enter your Google Maps Platform API key (free $200/mo tier) to stream Photorealistic 3D Cities:', photoreal3D.apiKey || '');
        if (key && key.trim()) {
          photoreal3D.setConfig({ key: key.trim(), active: true });
          renderBody();
        }
      });
      screenEl.appendChild(pBtn);
    }
  }

  function renderProfile() {
    appHeader('👤 My Naija Profile', multiplayer?.profile ? 'Cloud Synced' : 'Supabase');
    const prof = multiplayer?.profile;

    if (prof) {
      const card = document.createElement('div');
      card.className = 'np-card';
      card.innerHTML = `
        <div style="font-size:14px;font-weight:900;">${prof.display_name} <span style="color:#4ade80;font-size:11px;">@${prof.username}</span></div>
        <div class="np-sub">Friend Code: <b style="color:#f2b705;">${prof.friend_code}</b> (Share with friends!)</div>
        <div class="np-sub">Home State: ${prof.home_state} · Outfit: ${prof.outfit}</div>
      `;
      screenEl.appendChild(card);

      const nameIn = document.createElement('input');
      nameIn.className = 'np-input';
      nameIn.value = prof.display_name || '';
      nameIn.placeholder = 'Display Name';
      const stateSel = document.createElement('select');
      stateSel.className = 'np-select';
      for (const st of NIGERIA_STATES) {
        const opt = document.createElement('option');
        opt.value = st; opt.textContent = st;
        if (st === prof.home_state) opt.selected = true;
        stateSel.appendChild(opt);
      }
      const bioIn = document.createElement('input');
      bioIn.className = 'np-input';
      bioIn.value = prof.bio || '';
      bioIn.placeholder = 'Short bio...';
      const saveBtn = document.createElement('button');
      saveBtn.className = 'np-item active';
      saveBtn.textContent = '💾 Save Profile to Supabase';
      saveBtn.addEventListener('click', async () => {
        const res = await multiplayer.updateProfile({
          display_name: nameIn.value.trim() || prof.display_name,
          home_state: stateSel.value,
          bio: bioIn.value.trim()
        });
        onToast?.(res.error ? `Error: ${res.error}` : 'Profile saved to Supabase!');
        renderBody();
      });
      const outBtn = document.createElement('button');
      outBtn.className = 'np-item';
      outBtn.textContent = '🚪 Sign Out';
      outBtn.addEventListener('click', async () => {
        await multiplayer.signOut();
        onToast?.('Signed out');
        renderBody();
      });
      screenEl.append(nameIn, stateSel, bioIn, saveBtn, outBtn);
      return;
    }

    const modeRow = document.createElement('div');
    modeRow.className = 'np-row';
    for (const [id, lbl] of [['signup', 'Create Profile'], ['signin', 'Sign In']]) {
      const b = document.createElement('button');
      b.className = `np-item${authMode === id ? ' active' : ''}`;
      b.style.flex = '1';
      b.textContent = lbl;
      b.addEventListener('click', () => { authMode = id; renderBody(); });
      modeRow.appendChild(b);
    }
    screenEl.appendChild(modeRow);

    const emailIn = document.createElement('input');
    emailIn.className = 'np-input'; emailIn.type = 'email'; emailIn.placeholder = 'Email address';
    const passIn = document.createElement('input');
    passIn.className = 'np-input'; passIn.type = 'password'; passIn.placeholder = 'Password (6+ chars)';
    screenEl.append(emailIn, passIn);

    let nameIn = null; let stateSel = null; let genderSel = null;
    if (authMode === 'signup') {
      nameIn = document.createElement('input');
      nameIn.className = 'np-input'; nameIn.placeholder = 'Display Name (e.g. LagosBoss)';
      genderSel = document.createElement('select');
      genderSel.className = 'np-select';
      genderSel.innerHTML = '<option value="female">Character: Female Explorer</option><option value="male">Character: Male Explorer</option>';
      genderSel.value = wardrobe.gender || 'female';
      genderSel.addEventListener('change', () => {
        onEnsureCharacterVisible?.();
        wardrobe.setGender?.(genderSel.value);
      });
      stateSel = document.createElement('select');
      stateSel.className = 'np-select';
      for (const st of NIGERIA_STATES) {
        const opt = document.createElement('option');
        opt.value = st; opt.textContent = `Home State: ${st}`;
        stateSel.appendChild(opt);
      }
      screenEl.append(nameIn, genderSel, stateSel);
    }

    const submit = document.createElement('button');
    submit.className = 'np-item active';
    submit.textContent = authMode === 'signup' ? '🚀 Create My Naija Profile' : '🔓 Sign In';
    submit.addEventListener('click', async () => {
      submit.textContent = 'Connecting...';
      const res = authMode === 'signup'
        ? await multiplayer.signUp({
            email: emailIn.value.trim(),
            password: passIn.value,
            displayName: nameIn.value.trim(),
            homeState: stateSel.value,
            gender: genderSel?.value || 'female',
            outfit: wardrobe.current?.id || 'explorer'
          })
        : await multiplayer.signIn({ email: emailIn.value.trim(), password: passIn.value });
      if (res.error) onToast?.(res.error);
      else {
        if (res.profile?.gender) wardrobe.setGender?.(res.profile.gender);
        onToast?.(`Welcome ${res.profile?.display_name || 'Explorer'}!`);
      }
      renderBody();
    });
    screenEl.appendChild(submit);
  }

  function renderContacts() {
    appHeader('👥 Contacts & Rooms', multiplayer?.roomCode || 'LAGOS-PUBLIC');

    const secRoom = document.createElement('div');
    secRoom.className = 'np-sec';
    secRoom.textContent = 'Public State Lobbies & Private Room Code';
    screenEl.appendChild(secRoom);

    const roomRow = document.createElement('div');
    roomRow.className = 'np-row';
    const roomIn = document.createElement('input');
    roomIn.className = 'np-input';
    roomIn.placeholder = 'Room code (e.g. CREW-4821)';
    roomIn.value = multiplayer?.roomCode || '';
    const joinBtn = document.createElement('button');
    joinBtn.className = 'np-item active';
    joinBtn.textContent = 'Join';
    joinBtn.addEventListener('click', async () => {
      const code = await multiplayer.joinRoom(roomIn.value);
      onToast?.(`Joined Live Room: ${code}`);
      renderBody();
    });
    roomRow.append(roomIn, joinBtn);
    screenEl.appendChild(roomRow);

    const pubRow = document.createElement('div');
    pubRow.className = 'np-row';
    pubRow.style.flexWrap = 'wrap';
    for (const r of multiplayer?.PUBLIC_ROOMS || []) {
      const b = document.createElement('button');
      b.className = `np-item${multiplayer.roomCode === r.code ? ' active' : ''}`;
      b.style.padding = '5px 8px'; b.style.fontSize = '10px';
      b.textContent = r.label.replace(' Lobby', '');
      b.addEventListener('click', async () => {
        await multiplayer.joinRoom(r.code);
        onToast?.(`Switched to ${r.label}`);
        renderBody();
      });
      pubRow.appendChild(b);
    }
    screenEl.appendChild(pubRow);

    const secAdd = document.createElement('div');
    secAdd.className = 'np-sec';
    secAdd.textContent = 'Add Friend by Code or Username';
    screenEl.appendChild(secAdd);

    const addRow = document.createElement('div');
    addRow.className = 'np-row';
    const codeIn = document.createElement('input');
    codeIn.className = 'np-input';
    codeIn.placeholder = 'Friend Code (NG-4821) or @user';
    const addBtn = document.createElement('button');
    addBtn.className = 'np-item active';
    addBtn.textContent = '+ Add';
    addBtn.addEventListener('click', async () => {
      const res = await multiplayer.addFriendByCode(codeIn.value);
      onToast?.(res.error || `Added ${res.added.display_name}!`);
      if (!res.error) codeIn.value = '';
      renderBody();
    });
    addRow.append(codeIn, addBtn);
    screenEl.appendChild(addRow);

    const secOnline = document.createElement('div');
    secOnline.className = 'np-sec';
    secOnline.textContent = `Friends & Players Here (${(multiplayer?.friends?.length || 0)} saved · ${(multiplayer?.onlinePeers?.length || 0)} nearby)`;
    screenEl.appendChild(secOnline);

    const peers = multiplayer?.onlinePeers || [];
    for (const p of peers) {
      const b = document.createElement('button');
      b.className = 'np-item';
      b.innerHTML = `<span>🟢 ${p.display_name}<span class="np-sub">Live in ${multiplayer.roomCode} · ${p.home_state || 'Nigeria'}</span></span><span>Join GPS</span>`;
      b.addEventListener('click', () => {
        if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) {
          onTeleportBookmark?.({ name: `${p.display_name}'s Spot`, lat: p.lat, lng: p.lng });
          setOpen(false);
        } else onToast?.(`${p.display_name} is in Zuma Sandbox`);
      });
      screenEl.appendChild(b);
    }

    for (const f of multiplayer?.friends || []) {
      const b = document.createElement('button');
      b.className = 'np-item';
      b.innerHTML = `<span>👤 ${f.display_name} (${f.friend_code})<span class="np-sub">${f.last_place || f.home_state}</span></span><span>${f.last_lat ? '📍 Join' : 'Chat'}</span>`;
      b.addEventListener('click', () => {
        if (Number.isFinite(f.last_lat) && Number.isFinite(f.last_lng)) {
          onTeleportBookmark?.({ name: `${f.display_name} · ${f.last_place || f.home_state}`, lat: f.last_lat, lng: f.last_lng });
          setOpen(false);
        } else { activeApp = 'chat'; renderBody(); }
      });
      screenEl.appendChild(b);
    }
  }

  function renderChat() {
    appHeader('💬 Live Naija Chat', multiplayer?.roomCode || 'LAGOS');

    const log = document.createElement('div');
    log.className = 'np-chatlog';
    const msgs = multiplayer?.messages || [];
    if (msgs.length === 0) {
      log.innerHTML = '<div class="np-sub" style="padding:10px;text-align:center;">No messages yet — say hi to your crew!</div>';
    } else {
      for (const m of msgs) {
        const d = document.createElement('div');
        d.className = 'np-msg';
        d.innerHTML = `<b>${m.sender_name || 'Explorer'}:</b> ${m.body}`;
        log.appendChild(d);
      }
    }
    screenEl.appendChild(log);
    log.scrollTop = log.scrollHeight;

    const emRow = document.createElement('div');
    emRow.className = 'np-row';
    for (const [em, txt] of [['👋', '👋 Waves hello!'], ['💃', '💃 Afrobeat dance!'], ['🔥', '🔥 Lagos vibes!'], ['🚤', '🚤 Pull up to the beach!']]) {
      const b = document.createElement('button');
      b.className = 'np-item'; b.style.flex = '1'; b.style.justifyContent = 'center'; b.style.padding = '5px';
      b.textContent = em;
      b.addEventListener('click', () => {
        multiplayer?.sendChatMessage(txt, em);
        onToast?.(txt);
        renderBody();
      });
      emRow.appendChild(b);
    }
    screenEl.appendChild(emRow);

    const row = document.createElement('div');
    row.className = 'np-row';
    const inp = document.createElement('input');
    inp.className = 'np-input';
    inp.placeholder = 'Message friends in room...';
    const send = document.createElement('button');
    send.className = 'np-item active';
    send.textContent = 'Send';
    const doSend = () => {
      if (!inp.value.trim()) return;
      multiplayer?.sendChatMessage(inp.value.trim());
      inp.value = '';
      renderBody();
    };
    send.addEventListener('click', doSend);
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') doSend(); });
    row.append(inp, send);
    screenEl.appendChild(row);
  }

  function renderBeaches() {
    appHeader('🏖️ Nigerian Beaches & Water', 'Jetski & Boat');

    const craftRow = document.createElement('div');
    craftRow.className = 'np-row';
    const skiBtn = document.createElement('button');
    skiBtn.className = 'np-item active'; skiBtn.style.flex = '1';
    skiBtn.textContent = '🚤 Ride Jetski';
    skiBtn.addEventListener('click', () => { onSpawnWatercraft?.('jetski'); setOpen(false); });
    const boatBtn = document.createElement('button');
    boatBtn.className = 'np-item'; boatBtn.style.flex = '1';
    boatBtn.textContent = '⛵ Ride Boat';
    boatBtn.addEventListener('click', () => { onSpawnWatercraft?.('boat'); setOpen(false); });
    craftRow.append(skiBtn, boatBtn);
    screenEl.appendChild(craftRow);

    const sec = document.createElement('div');
    sec.className = 'np-sec';
    sec.textContent = 'All Lagos Beaches & Coastal Resorts';
    screenEl.appendChild(sec);

    const beaches = [
      ...LAGOS_LIFE_VENUES.filter((v) => v.category === 'Beach'),
      ...STATE_HOTSPOT_VENUES.filter((v) => v.category === 'Beach')
    ];
    for (const v of beaches) {
      const b = document.createElement('button');
      b.className = 'np-item';
      b.innerHTML = `<span>🏖️ ${v.name}<span class="np-sub">${v.district}</span></span><span>Go ▶</span>`;
      b.addEventListener('click', () => {
        onTeleportBookmark?.({ name: v.name, lat: v.lat, lng: v.lng });
        setOpen(false);
      });
      screenEl.appendChild(b);
    }
  }

  function renderRadio() {
    appHeader('🎵 Naija FM Live', radio.isPlaying ? '🔴 ON AIR' : 'Paused');
    const now = radio.currentSong;
    const ctrl = document.createElement('div');
    ctrl.className = 'np-card';
    ctrl.innerHTML = `<div style="font-size:12.5px;font-weight:900;">${now.title}</div><div class="np-sub">${now.artist} · ${radio.streamStatus}</div>`;
    const row = document.createElement('div');
    row.className = 'np-row';
    for (const [lbl, fn] of [['⏮', () => radio.prevSong()], [radio.isPlaying ? '⏸ Pause' : '▶ Play Live', () => radio.togglePlay()], ['⏭', () => radio.nextSong()]]) {
      const b = document.createElement('button');
      b.className = 'np-item'; b.style.flex = '1'; b.style.justifyContent = 'center';
      b.textContent = lbl;
      b.addEventListener('click', () => { fn(); renderBody(); });
      row.appendChild(b);
    }
    const vol = document.createElement('input');
    vol.type = 'range'; vol.min = '0'; vol.max = '1'; vol.step = '0.05'; vol.value = String(radio.volume ?? 0.78);
    vol.style.width = '100%';
    vol.addEventListener('input', () => radio.setVolume?.(parseFloat(vol.value)));
    ctrl.append(row, vol);
    screenEl.appendChild(ctrl);

    const tabRow = document.createElement('div');
    tabRow.className = 'np-row';
    for (const [tid, tlbl] of [['live', '📻 Naija FM'], ['afrobeats', '🔥 Afrobeats'], ['fela', '🎷 Fela Shrine']]) {
      const tb = document.createElement('button');
      tb.className = `np-item${activeRadioTab === tid ? ' active' : ''}`;
      tb.style.flex = '1'; tb.style.justifyContent = 'center'; tb.style.padding = '5px 3px'; tb.style.fontSize = '10px';
      tb.textContent = tlbl;
      tb.addEventListener('click', () => { activeRadioTab = tid; renderBody(); });
      tabRow.appendChild(tb);
    }
    screenEl.appendChild(tabRow);

    const filtered = radio.songs.filter((s) => (s.category || 'live') === activeRadioTab);
    for (const s of filtered) {
      const b = document.createElement('button');
      b.className = `np-item${radio.stationId === s.id ? ' active' : ''}`;
      const icon = s.category === 'fela' ? '🎷' : s.category === 'afrobeats' ? '🔥' : '📻';
      b.innerHTML = `<span>${icon} ${s.title}<span class="np-sub">${s.artist}</span></span><span>${radio.stationId === s.id ? '🔊' : '▶'}</span>`;
      b.addEventListener('click', () => {
        radio.playSongById(s.id);
        onToast?.(`Tuned: ${s.title}`);
        renderBody();
      });
      screenEl.appendChild(b);
    }
  }

  function renderLife() {
    appHeader('🏙️ City Life & State Hubs', 'Real GPS');
    const row = document.createElement('div');
    row.className = 'np-row';
    for (const [id, lbl] of [['lagos', 'Lagos'], ['ph', 'Port Harcourt'], ['states', '36 States']]) {
      const b = document.createElement('button');
      b.className = `np-item${activeCity === id ? ' active' : ''}`;
      b.style.flex = '1'; b.style.justifyContent = 'center'; b.style.padding = '6px';
      b.textContent = lbl;
      b.addEventListener('click', () => { activeCity = id; renderBody(); });
      row.appendChild(b);
    }
    screenEl.appendChild(row);
    const list = activeCity === 'lagos' ? LAGOS_LIFE_VENUES : activeCity === 'ph' ? PH_LIFE_VENUES : STATE_HOTSPOT_VENUES;
    for (const v of list) {
      const b = document.createElement('button');
      b.className = 'np-item';
      b.innerHTML = `<span>${v.name}<span class="np-sub">${v.district} · ${v.category}</span></span><span>Drop ▶</span>`;
      b.addEventListener('click', () => {
        onTeleportBookmark?.({ name: v.name, lat: v.lat, lng: v.lng });
        setOpen(false);
      });
      screenEl.appendChild(b);
    }
  }

  function renderAir() {
    appHeader('🛩️ Jets, Boost & Water', 'Instant Switch');
    const craftRow = document.createElement('div');
    craftRow.className = 'np-row';
    for (const [mode, lbl] of [['jetski', '🚤 Beach Jetski'], ['boat', '⛵ Lagoon Boat']]) {
      const b = document.createElement('button');
      b.className = 'np-item active'; b.style.flex = '1'; b.textContent = lbl;
      b.addEventListener('click', () => { onSpawnWatercraft?.(mode); setOpen(false); });
      craftRow.appendChild(b);
    }
    screenEl.appendChild(craftRow);

    if (aerial?.airVehicles) {
      const curCraft = aerial.airVehicles.getAirCraftMode();
      for (const m of aerial.airVehicles.modes) {
        const b = document.createElement('button');
        b.className = `np-item${curCraft === m.id ? ' active' : ''}`;
        b.innerHTML = `<span>${m.label}<span class="np-sub">Press X mid-air to switch</span></span><span>${curCraft === m.id ? 'Active' : 'Fly'}</span>`;
        b.addEventListener('click', () => {
          aerial.airVehicles.setAirCraftMode(m.id);
          if (!aerial.state.active) aerial.startFlight({});
          onToast?.(`Switched to ${m.label}`);
          renderBody();
        });
        screenEl.appendChild(b);
      }
      const curGear = aerial.getBoostGear();
      for (const g of aerial.boostGears) {
        const b = document.createElement('button');
        b.className = `np-item${curGear.id === g.id ? ' active' : ''}`;
        b.innerHTML = `<span>⚡ ${g.label}<span class="np-sub">${g.speed} m/s · Press B</span></span><span>${curGear.id === g.id ? 'ON' : 'Set'}</span>`;
        b.addEventListener('click', () => {
          aerial.setBoostGear(g.id);
          if (!aerial.state.active) aerial.startFlight({});
          onToast?.(`Boost: ${g.label}`);
          renderBody();
        });
        screenEl.appendChild(b);
      }
    }
    const ringBtn = document.createElement('button');
    ringBtn.className = 'np-item active';
    ringBtn.textContent = '💍 Start Sky-Ring Time Trial';
    ringBtn.addEventListener('click', () => { onStartRings?.(); setOpen(false); });
    screenEl.appendChild(ringBtn);
  }

  function renderGames() {
    appHeader('🎮 Naija Games & Races', '7 Playable');
    for (const g of miniGames?.games || []) {
      const active = miniGames.activeGame === g.id;
      const b = document.createElement('button');
      b.className = `np-item${active ? ' active' : ''}`;
      b.innerHTML = `<span>${g.icon} ${g.name}<span class="np-sub">${g.desc}</span></span><span>${active ? 'Playing' : 'Play ▶'}</span>`;
      b.addEventListener('click', () => {
        miniGames.startGame(g.id);
        setOpen(false);
      });
      screenEl.appendChild(b);
    }
  }

  function renderOutfits() {
    appHeader('👕 Character & Fits', wardrobe.gender === 'male' ? 'Male' : 'Female');
    if (studioAvatar) {
      const sTitle = document.createElement('div');
      sTitle.className = 'np-sub'; sTitle.style.fontWeight = '800';
      sTitle.textContent = '✨ Studio Mixamo PBR .glb Avatars';
      screenEl.appendChild(sTitle);
      for (const av of studioAvatar.avatars) {
        const isAct = studioAvatar.currentId === av.id;
        const ab = document.createElement('button');
        ab.className = `np-item${isAct ? ' active' : ''}`;
        ab.innerHTML = `<span>${av.label}<span class="np-sub">${av.desc}</span></span><span>${isAct ? 'Active' : 'Use'}</span>`;
        ab.addEventListener('click', async () => {
          onEnsureCharacterVisible?.();
          await studioAvatar.setAvatar(av.id);
          renderBody();
        });
        screenEl.appendChild(ab);
      }
    }
    const gRow = document.createElement('div');
    gRow.className = 'np-row';
    for (const [gid, lbl] of [['female', '👩 Female'], ['male', '👨 Male']]) {
      const gb = document.createElement('button');
      gb.className = `np-item${wardrobe.gender === gid ? ' active' : ''}`;
      gb.style.flex = '1'; gb.style.justifyContent = 'center';
      gb.textContent = lbl;
      gb.addEventListener('click', () => {
        onEnsureCharacterVisible?.();
        wardrobe.setGender?.(gid);
        multiplayer?.updateProfile?.({ gender: gid });
        onToast?.(`Character switched to ${lbl}`);
        renderBody();
      });
      gRow.appendChild(gb);
    }
    screenEl.appendChild(gRow);
    for (const o of wardrobe.outfits) {
      const active = wardrobe.current?.id === o.id;
      const b = document.createElement('button');
      b.className = `np-item${active ? ' active' : ''}`;
      b.innerHTML = `<span>${o.name}<span class="np-sub">${o.desc}</span></span><span>${active ? 'Wearing' : 'Wear'}</span>`;
      b.addEventListener('click', () => {
        onEnsureCharacterVisible?.();
        wardrobe.setOutfitById(o.id);
        multiplayer?.updateProfile?.({ outfit: o.id });
        renderBody();
      });
      screenEl.appendChild(b);
    }
  }

  function renderSpots() {
    appHeader('📌 Saved GPS Spots', 'Synced');
    const row = document.createElement('div');
    row.className = 'np-row';
    const inp = document.createElement('input');
    inp.className = 'np-input'; inp.placeholder = 'Save current spot name...';
    const saveBtn = document.createElement('button');
    saveBtn.className = 'np-item active'; saveBtn.textContent = 'Save';
    saveBtn.addEventListener('click', () => {
      const gps = getCurrentGps?.();
      if (!gps) return;
      const entry = persistence.addBookmark(inp.value || gps.name || 'My Spot', gps.lat, gps.lng);
      inp.value = '';
      onToast?.(`Bookmarked: ${entry.name}`);
      renderBody();
    });
    row.append(inp, saveBtn);
    screenEl.appendChild(row);
    for (const bm of persistence.profile.bookmarks) {
      const b = document.createElement('button');
      b.className = 'np-item';
      b.innerHTML = `<span>📍 ${bm.name}<span class="np-sub">${bm.lat.toFixed(4)}, ${bm.lng.toFixed(4)}</span></span><span>Go ▶</span>`;
      b.addEventListener('click', () => { onTeleportBookmark?.(bm); setOpen(false); });
      screenEl.appendChild(b);
    }
  }

  function renderBody() {
    updateStatusBar();
    radio.setYouTubeDockVisible?.(open && activeApp === 'radio');
    screenEl.innerHTML = '';
    if (activeApp === 'home') renderHome();
    else if (activeApp === 'profile') renderProfile();
    else if (activeApp === 'contacts') renderContacts();
    else if (activeApp === 'chat') renderChat();
    else if (activeApp === 'beaches') renderBeaches();
    else if (activeApp === 'games') renderGames();
    else if (activeApp === 'radio') renderRadio();
    else if (activeApp === 'life') renderLife();
    else if (activeApp === 'air') renderAir();
    else if (activeApp === 'outfits') renderOutfits();
    else if (activeApp === 'spots') renderSpots();
    else if (activeApp === 'passport') renderPassportHub({
      screenEl, appHeader, gameplay: gameplayPack, aerialPack, vehiclePack, time,
      onTeleportBookmark, onToast, setOpen, renderBody
    });
    else if (activeApp === 'pro') renderProExpansionApp({
      screenEl, appHeader, gameplayPack, rpgPack, atmospherePack, controlsPack,
      getCurrentGps, onToast, setOpen, renderBody
    });
    else if (activeApp === 'iwaju') renderIwajuApp({
      screenEl, appHeader, iwajuPack, setOpen, renderBody
    });
  }

  function setOpen(next) {
    open = Boolean(next);
    panel.hidden = !open;
    radio.setYouTubeDockVisible?.(open && activeApp === 'radio');
    if (open) renderBody();
  }

  toggleBtn.addEventListener('click', () => setOpen(!open));
  panel.querySelector('#npCloseBtn').addEventListener('click', () => setOpen(false));
  panel.querySelector('#npHomeBtn').addEventListener('click', () => { activeApp = 'home'; renderBody(); });
  panel.querySelector('#npBackBtn').addEventListener('click', () => {
    if (activeApp === 'home') setOpen(false);
    else { activeApp = 'home'; renderBody(); }
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (e.code === 'KeyN') setOpen(!open);
    else if (e.code === 'KeyR') {
      const s = radio.nextSong();
      onToast?.(`Naija FM Live: ${s.title}`);
      if (open && activeApp === 'radio') renderBody();
    } else if (e.code === 'KeyO') {
      onEnsureCharacterVisible?.();
      wardrobe.cycleOutfit();
      if (open && activeApp === 'outfits') renderBody();
    }
  });

  return {
    get open() { return open; },
    setOpen,
    notifyChat() {
      if (!open || activeApp !== 'chat') unreadChat++;
      if (open) renderBody();
    },
    refresh() {
      if (open) renderBody();
    },
    addPhoto() {},
    dispose() {
      toggleBtn.remove();
      panel.remove();
      style.remove();
    }
  };
}
