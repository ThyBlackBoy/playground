// Full-screen wardrobe mirror. Drag the view to orbit. The character stays put.

export function createWardrobeRoom({ wardrobe, aerial, camRig, loco, onToast, canOpen }) {
  let open = false;
  let autoSpin = true;
  let tab = 'clothes';
  const savedCam = { yaw: 0, pitch: 0.12, distance: 6 };

  const TABS = [
    ['clothes', 'Clothes'],
    ['heads', 'Head'],
    ['kicks', 'Kicks'],
    ['gear', 'Gear'],
    ['wings', 'Wingsuit'],
    ['boosts', 'Booster']
  ];

  const root = document.createElement('aside');
  root.id = 'wardrobeRoom';
  root.hidden = true;
  root.innerHTML = `
    <style>
      #wardrobeRoom{position:fixed;top:16px;left:16px;bottom:16px;width:min(380px,92vw);z-index:40;
        display:flex;flex-direction:column;gap:8px;padding:14px;border-radius:18px;
        background:rgba(16,24,32,.9);color:#f8f4e8;border:2px solid #f2b705;
        box-shadow:0 12px 40px rgba(0,0,0,.4);font-family:ui-sans-serif,system-ui,sans-serif}
      #wardrobeRoom[hidden]{display:none}
      #wardrobeRoom h2{margin:0;font-size:18px}
      #wardrobeRoom p{margin:0;font-size:12px;opacity:.8}
      #wrTabs,#wrList{display:flex;flex-wrap:wrap;gap:6px}
      #wrList{overflow:auto;align-content:flex-start}
      #wardrobeRoom button{border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);
        color:#f8f4e8;border-radius:999px;padding:7px 10px;font-weight:800;cursor:pointer}
      #wardrobeRoom button.on{background:#0e7c47;border-color:#4ade80}
      #wrRow{display:flex;gap:6px}
    </style>
    <h2>Wardrobe</h2>
    <p>Drag the scene to spin her. Press C or Escape to close.</p>
    <div id="wrTabs"></div>
    <div id="wrList"></div>
    <div id="wrRow">
      <button type="button" id="wrSpin">Spinning</button>
      <button type="button" id="wrClose">Close</button>
    </div>
  `;
  document.body.appendChild(root);
  const tabsEl = root.querySelector('#wrTabs');
  const listEl = root.querySelector('#wrList');
  const spinBtn = root.querySelector('#wrSpin');

  function previewForTab() {
    if (!open) return;
    if (tab === 'wings') aerial?.setGearPreview?.('wing');
    else if (tab === 'boosts') aerial?.setGearPreview?.('boost');
    else aerial?.setGearPreview?.('off');
  }

  function paint() {
    tabsEl.innerHTML = '';
    for (const [id, label] of TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.className = id === tab ? 'on' : '';
      btn.addEventListener('click', () => {
        tab = id;
        previewForTab();
        paint();
      });
      tabsEl.appendChild(btn);
    }
    listEl.innerHTML = '';
    const items = wardrobe.catalog[tab] || [];
    const slot = tab === 'clothes' ? 'cloth'
      : tab === 'heads' ? 'head'
        : tab === 'kicks' ? 'feet'
          : tab === 'gear' ? 'gear'
            : tab === 'wings' ? 'wing' : 'boost';
    const current = wardrobe.loadout[slot];
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = item.id === current ? 'on' : '';
      btn.textContent = item.name;
      btn.title = item.desc || '';
      btn.addEventListener('click', () => {
        wardrobe.setPiece(slot, item.id, false);
        onToast?.(`${item.name}`);
        paint();
      });
      listEl.appendChild(btn);
    }
    spinBtn.textContent = autoSpin ? 'Spinning' : 'Spin off';
    spinBtn.className = autoSpin ? 'on' : '';
  }

  function openRoom() {
    if (open) return true;
    if (canOpen && !canOpen()) return false;
    savedCam.yaw = camRig.state.yaw;
    savedCam.pitch = camRig.state.pitch;
    savedCam.distance = camRig.state.currentDistance;
    camRig.state.currentDistance = 3.6;
    camRig.state.pitch = 0.15;
    open = true;
    root.hidden = false;
    previewForTab();
    paint();
    onToast?.('Wardrobe — drag to look around her');
    return true;
  }

  function closeRoom() {
    if (!open) return;
    open = false;
    root.hidden = true;
    aerial?.setGearPreview?.('off');
    camRig.state.yaw = savedCam.yaw;
    camRig.state.pitch = savedCam.pitch;
    camRig.state.currentDistance = savedCam.distance;
    if (loco?.root) camRig.snapImmediate(loco.root.position, loco.state || {});
  }

  spinBtn.addEventListener('click', () => {
    autoSpin = !autoSpin;
    paint();
  });
  root.querySelector('#wrClose').addEventListener('click', closeRoom);

  return {
    get isOpen() { return open; },
    get autoSpin() { return autoSpin; },
    open: openRoom,
    close: closeRoom,
    toggle() {
      if (open) closeRoom();
      else openRoom();
    }
  };
}
