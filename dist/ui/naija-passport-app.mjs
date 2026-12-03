// Batch 5 (Features #41-#50): Phone Passport, Top 15 Wonders, Photo Filters, Quick Time/Weather & Mission Hub.

export const TOP_15_WONDERS = Object.freeze([
  { name: 'Zuma Rock, Suleja', lat: 9.1306, lng: 7.2336 },
  { name: 'Third Mainland Bridge, Lagos', lat: 6.4986, lng: 3.4008 },
  { name: 'Victoria Island Skyline', lat: 6.4281, lng: 3.4219 },
  { name: 'Lekki–Ikoyi Link Bridge', lat: 6.4472, lng: 3.4576 },
  { name: 'Eko Atlantic City', lat: 6.4105, lng: 3.4125 },
  { name: 'National Theatre, Iganmu', lat: 6.4765, lng: 3.3692 },
  { name: 'Aso Rock & Abuja Mosque', lat: 9.0615, lng: 7.4900 },
  { name: 'Olumo Rock, Abeokuta', lat: 7.1670, lng: 3.3422 },
  { name: 'Obudu Mountain Resort', lat: 6.3820, lng: 9.3738 },
  { name: 'Yankari Game Reserve', lat: 9.7540, lng: 10.5060 },
  { name: 'Kano Ancient City Walls', lat: 12.0022, lng: 8.5167 },
  { name: 'Idanre Hills, Ondo', lat: 7.1066, lng: 5.1072 },
  { name: 'Erin Ijesha Waterfalls', lat: 7.5681, lng: 4.8897 },
  { name: 'Benin Royal Palace', lat: 6.3350, lng: 5.6221 },
  { name: 'Port Harcourt Waterfront', lat: 4.7774, lng: 7.0134 },
  { name: 'UNILAG Akoka Campus', lat: 6.5158, lng: 3.3892 },
  { name: 'LASU Ojo Campus', lat: 6.4641, lng: 3.2033 },
  { name: 'Covenant University, Ota', lat: 6.6718, lng: 3.1580 },
  { name: 'Olumo Rock & Kuto Market', lat: 7.1670, lng: 3.3422 },
  { name: 'Ijebu-Ode Ojude Oba Ground', lat: 6.8250, lng: 3.9170 }
]);

const PHOTO_FILTERS = [
  { id: 'none', label: '☀️ Crisp', css: '' },
  { id: 'golden', label: '🌅 Golden', css: 'contrast(1.08) saturate(1.22) sepia(0.14)' },
  { id: 'fela70s', label: '🎷 70s Fela', css: 'contrast(1.14) saturate(1.12) sepia(0.32) hue-rotate(-6deg)' },
  { id: 'cyber', label: '🌃 Cyber', css: 'contrast(1.18) saturate(1.32) hue-rotate(12deg)' }
];

let activeFilterId = 'none';

export function renderPassportHub({
  screenEl,
  appHeader,
  gameplay,
  aerialPack,
  vehiclePack,
  minigames,
  time,
  onTeleportBookmark,
  onToast,
  setOpen,
  renderBody
}) {
  const save = gameplay?.save || { naira: 0, xp: 0, visitedStates: [], tokensCollected: 0, missionsDone: 0 };
  const rank = gameplay?.rank || { title: 'JJC Explorer' };
  const pb = aerialPack?.personalBests || { topKph: 0, bestGlideM: 0 };

  appHeader('🏆 Naija Passport & Hub', `₦${(save.naira || 0).toLocaleString()}`);

  // #41 Rank, Wallet, XP & Personal Bests Card
  const card = document.createElement('div');
  card.className = 'np-card';
  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <div style="font-size:13px;font-weight:900;color:#f2b705;">👑 ${rank.title}</div>
      <span style="font-size:11px;font-weight:900;color:#4ade80;">₦${(save.naira || 0).toLocaleString()}</span>
    </div>
    <div class="np-sub">XP: ${save.xp} · States: ${save.visitedStates.length}/37 · Tokens: ${save.tokensCollected}</div>
    <div class="np-sub">Top Speed: ${pb.topKph} km/h · Best Glide: ${pb.bestGlideM} m</div>
  `;
  screenEl.appendChild(card);

  // #45 Quick Actions & Express Missions
  const actTitle = document.createElement('div');
  actTitle.className = 'np-sub';
  actTitle.style.fontWeight = '800';
  actTitle.textContent = '🎯 Express Missions & Actions';
  screenEl.appendChild(actTitle);

  const mRow = document.createElement('div');
  mRow.className = 'np-row';
  for (const [lbl, fn] of [
    ['🚌 Danfo Job', () => { gameplay?.startMission?.('danfo', window.__gw?.getPlayerPos?.()); setOpen(false); }],
    ['📦 Sky Courier', () => { gameplay?.startMission?.('courier', window.__gw?.getPlayerPos?.()); setOpen(false); }],
    ['📸 Photo Hunt', () => { minigames?.startGame?.('landmark-hunt'); setOpen(false); }],
    ['⚽ Street Ball', () => { minigames?.startGame?.('football-rush'); setOpen(false); }]
  ]) {
    const b = document.createElement('button');
    b.className = 'np-item active'; b.style.flex = '1'; b.style.justifyContent = 'center'; b.style.padding = '6px';
    b.textContent = lbl;
    b.addEventListener('click', fn);
    mRow.appendChild(b);
  }
  screenEl.appendChild(mRow);

  const qRow = document.createElement('div');
  qRow.className = 'np-row';
  for (const [lbl, fn] of [
    ['🌀 Roll (Z)', () => { aerialPack?.triggerBarrelRoll?.(); setOpen(false); }],
    ['🎬 Orbit (K)', () => { vehiclePack?.toggleOrbitMode?.(); setOpen(false); }],
    ['👋 Greet (U)', () => { vehiclePack?.triggerWaveGreeting?.(); setOpen(false); }]
  ]) {
    const b = document.createElement('button');
    b.className = 'np-item'; b.style.flex = '1'; b.style.justifyContent = 'center'; b.style.padding = '5px 3px'; b.style.fontSize = '9.5px';
    b.textContent = lbl;
    b.addEventListener('click', fn);
    qRow.appendChild(b);
  }
  screenEl.appendChild(qRow);

  // #43 Photo Studio Live Filters
  const fTitle = document.createElement('div');
  fTitle.className = 'np-sub';
  fTitle.style.fontWeight = '800';
  fTitle.textContent = '📸 Photo Studio Live Filters';
  screenEl.appendChild(fTitle);

  const fRow = document.createElement('div');
  fRow.className = 'np-row';
  for (const flt of PHOTO_FILTERS) {
    const b = document.createElement('button');
    b.className = `np-item${activeFilterId === flt.id ? ' active' : ''}`;
    b.style.flex = '1'; b.style.justifyContent = 'center'; b.style.padding = '5px 2px'; b.style.fontSize = '9.5px';
    b.textContent = flt.label;
    b.addEventListener('click', () => {
      activeFilterId = flt.id;
      const stg = document.getElementById('stage');
      if (stg) stg.style.filter = flt.css;
      onToast?.(`Filter: ${flt.label}`);
      renderBody();
    });
    fRow.appendChild(b);
  }
  screenEl.appendChild(fRow);

  // #44 Quick Time of Day Pills
  if (time) {
    const tRow = document.createElement('div');
    tRow.className = 'np-row';
    for (const [lbl, hr] of [['🌄 Dawn', 6.4], ['☀️ Noon', 13.0], ['🌅 Gold', 17.5], ['🌙 Night', 21.5]]) {
      const b = document.createElement('button');
      b.className = 'np-item'; b.style.flex = '1'; b.style.justifyContent = 'center'; b.style.padding = '5px 2px'; b.style.fontSize = '9.5px';
      b.textContent = lbl;
      b.addEventListener('click', () => {
        time.setHour?.(hr);
        onToast?.(`Time set: ${lbl}`);
      });
      tRow.appendChild(b);
    }
    screenEl.appendChild(tRow);
  }

  // #28 Daily Challenges
  const challenges = gameplay?.getDailyChallenges?.() || [];
  if (challenges.length > 0) {
    const cCard = document.createElement('div');
    cCard.className = 'np-card';
    cCard.innerHTML = `<div style="font-size:11px;font-weight:900;margin-bottom:4px;">📋 Daily Naija Challenges</div>` +
      challenges.map((c) => `<div class="np-sub">${c.done ? '✅' : '⬜'} ${c.label} (${c.progress}/${c.target})</div>`).join('');
    screenEl.appendChild(cCard);
  }

  // #42 Top 15 Nigerian Wonders Instant Sky-Drop
  const wTitle = document.createElement('div');
  wTitle.className = 'np-sub';
  wTitle.style.fontWeight = '800';
  wTitle.textContent = '⚡ Top 15 Nigerian Wonders (1-Tap Drop)';
  screenEl.appendChild(wTitle);

  for (const w of TOP_15_WONDERS) {
    const b = document.createElement('button');
    b.className = 'np-item';
    b.innerHTML = `<span>🇳🇬 ${w.name}</span><span>Drop ▶</span>`;
    b.addEventListener('click', () => {
      onTeleportBookmark?.(w);
      setOpen(false);
    });
    screenEl.appendChild(b);
  }
}
