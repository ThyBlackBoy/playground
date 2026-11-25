// GTA / Lagos Life Interactive Smartphone State Machine & Shell (N key).
// UI panel renderers split into phone-panels.mjs (§1, <= 700 lines, zero behaviour change).

import { PHONE_CSS, createPhonePanelRenderers } from './phone-panels.mjs';

export function createNaijaPhone(deps) {
  const { radio, wardrobe, multiplayer, onEnsureCharacterVisible, onToast } = deps;

  const state = {
    open: false,
    activeApp: 'home',
    activeCity: 'lagos',
    activeRadioTab: 'live',
    authMode: 'signup',
    unreadChat: 0
  };

  const style = document.createElement('style');
  style.textContent = PHONE_CSS;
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

  let renderActiveApp = null;

  function setOpen(next) {
    state.open = Boolean(next);
    panel.hidden = !state.open;
    radio.setYouTubeDockVisible?.(state.open && state.activeApp === 'radio');
    if (state.open) renderBody();
  }

  function renderBody() {
    updateStatusBar();
    radio.setYouTubeDockVisible?.(state.open && state.activeApp === 'radio');
    screenEl.innerHTML = '';
    renderActiveApp?.(state.activeApp);
  }

  renderActiveApp = createPhonePanelRenderers({
    screenEl,
    state,
    deps,
    setOpen,
    renderBody
  });

  toggleBtn.addEventListener('click', () => setOpen(!state.open));
  panel.querySelector('#npCloseBtn').addEventListener('click', () => setOpen(false));
  panel.querySelector('#npHomeBtn').addEventListener('click', () => { state.activeApp = 'home'; renderBody(); });
  panel.querySelector('#npBackBtn').addEventListener('click', () => {
    if (state.activeApp === 'home') setOpen(false);
    else { state.activeApp = 'home'; renderBody(); }
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (e.code === 'KeyN') setOpen(!state.open);
    else if (e.code === 'KeyR') {
      const s = radio.nextSong();
      onToast?.(`Naija FM Live: ${s.title}`);
      if (state.open && state.activeApp === 'radio') renderBody();
    } else if (e.code === 'KeyO') {
      onEnsureCharacterVisible?.();
      wardrobe.cycleOutfit();
      if (state.open && state.activeApp === 'outfits') renderBody();
    }
  });

  return {
    get open() { return state.open; },
    setOpen,
    notifyChat() {
      if (!state.open || state.activeApp !== 'chat') state.unreadChat++;
      if (state.open) renderBody();
    },
    refresh() {
      if (state.open) renderBody();
    },
    render() {
      if (state.open) renderBody();
    },
    addPhoto() {},
    dispose() {
      toggleBtn.remove();
      panel.remove();
      style.remove();
    }
  };
}
