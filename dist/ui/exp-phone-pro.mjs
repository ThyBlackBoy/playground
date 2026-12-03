// Expansion Pack E (Features #131-#150): Phone Pro Hub — Naija Shop, Achievements, 15-Q Trivia Quiz, Paint/Summon & Events.

import { SHOP_ITEMS, ACHIEVEMENTS_LIST } from '../world/exp-rpg-pack.mjs';
import { PAINT_PRESETS } from '../world/exp-controls-pack.mjs';

const NAIJA_TRIVIA = [
  { q: 'Which iconic Lagos bridge connects the Mainland to Lagos Island?', opts: ['Third Mainland Bridge', 'Carter Tunnel', 'Eko Skyway'], ans: 0 },
  { q: 'What is the official slogan of Lagos State?', opts: ['Centre of Unity', 'Centre of Excellence', 'Coal City'], ans: 1 },
  { q: 'Who pioneered the Afrobeat music genre in Lagos?', opts: ['Fela Anikulapo Kuti', 'Bob Marley', 'Hugh Masekela'], ans: 0 },
  { q: 'Which famous monolith stands near Suleja on the Abuja–Kaduna road?', opts: ['Olumo Rock', 'Zuma Rock', 'Idanre Hill'], ans: 1 },
  { q: 'What is the capital city of Nigeria?', opts: ['Lagos', 'Abuja', 'Kano'], ans: 1 },
  { q: 'Which Nigerian state is known as the "Coal City State"?', opts: ['Enugu', 'Rivers', 'Ogun'], ans: 0 },
  { q: 'What are the iconic yellow commercial buses in Lagos called?', opts: ['Matatu', 'Danfo', 'Trotro'], ans: 1 },
  { q: 'How many states does Nigeria have (excluding FCT)?', opts: ['30', '36', '42'], ans: 1 },
  { q: 'Which famous resort sits high on the Sankwala Mountains in Cross River?', opts: ['Obudu Mountain Resort', 'Yankari', 'Ikogosi'], ans: 0 },
  { q: 'What is the official currency of Nigeria?', opts: ['Cedi', 'Naira', 'Shilling'], ans: 1 },
  { q: 'Which river meets the Niger River at Lokoja?', opts: ['River Benue', 'River Ogun', 'River Osun'], ans: 0 },
  { q: 'Which Nigerian city is famous for its ancient terracotta & brass walls?', opts: ['Benin City', 'Ibadan', 'Jos'], ans: 0 },
  { q: 'What is the slogan of Rivers State?', opts: ['Sunshine State', 'Treasure Base of the Nation', 'Gateway State'], ans: 1 },
  { q: 'Which famous rock fortress is located in Abeokuta, Ogun State?', opts: ['Olumo Rock', 'Aso Rock', 'Zuma Rock'], ans: 0 },
  { q: 'Which popular Nigerian dish sparks friendly West African debates?', opts: ['Jollof Rice', 'Sushi', 'Paella'], ans: 0 }
];

const NAIJA_PROVERBS = [
  '“No matter how hot your anger is, it cannot cook yam.”',
  '“A bird that flies off the earth and lands on an anthill is still on the ground.”',
  '“When the music changes, so does the dance.”',
  '“Smooth seas do not make skillful sailors.”'
];

let proTab = 'shop'; // 'shop' | 'events' | 'achieve' | 'trivia'
let triviaIdx = 0;

export function renderIwajuApp({ screenEl, appHeader, iwajuPack, setOpen, renderBody }) {
  appHeader('🦎 Iwájú · Future Lagos', iwajuPack?.enabled ? 'ACTIVE' : 'PAUSED');

  const heroCard = document.createElement('div');
  heroCard.className = 'np-card';
  heroCard.style.borderColor = '#06f9f9';
  heroCard.innerHTML = `<div style="font-size:11.5px;font-weight:900;color:#06f9f9;">Africanfuturist Nigeria (Eko 2045)</div><div class="np-sub">Hover-Danfos, Micro-Chopper Kekes, Otin Cyber-Agama Companion, Sky-Hawker Drones & Island vs. Mainland Holograms!</div>`;
  screenEl.appendChild(heroCard);

  const actions = [
    ['🚌 Pilot Iwájú Hover-Danfo (U)', () => { iwajuPack?.pilotIwajuCraft?.('hover_danfo'); setOpen(false); }],
    ['🛺 Pilot Flying Aero-Keke (U)', () => { iwajuPack?.pilotIwajuCraft?.('aero_keke'); setOpen(false); }],
    [
      `🦎 Otin "Ija Mode" Shield (K): ${iwajuPack?.ijaMode ? 'ENGAGED ⚡' : 'Standby'}`,
      () => { iwajuPack?.toggleIjaMode?.(); renderBody(); }
  ],
  [
          `Agama Companion: ${iwajuPack?.agamaFollow ? 'Following' : 'Parked'}`,
         () => { iwajuPack?.setAgamaFollow?.(!iwajuPack?.agamaFollow); renderBody(); }
    ],
    ['🏙️ Drop: Island Skyline (VI & Ikoyi)', () => { iwajuPack?.jumpToIwajuDistrict?.('island'); setOpen(false); }],
    ['🔧 Drop: Mainland Tech Hub (Yaba)', () => { iwajuPack?.jumpToIwajuDistrict?.('mainland'); setOpen(false); }],
    [
      `✨ Iwájú Sky-Traffic & Holograms: ${iwajuPack?.enabled ? 'ON' : 'OFF'}`,
      () => { iwajuPack?.setEnabled?.(!iwajuPack.enabled); renderBody(); }
    ]
  ];

  for (const [label, fn] of actions) {
    const b = document.createElement('button');
    b.className = `np-item${label.includes('ENGAGED') ? ' active' : ''}`;
    b.textContent = label;
    b.addEventListener('click', fn);
    screenEl.appendChild(b);
  }
}

export function renderProExpansionApp({
  screenEl,
  appHeader,
  gameplayPack,
  rpgPack,
  atmospherePack,
  controlsPack,
  getCurrentGps,
  onToast,
  setOpen,
  renderBody
}) {
  const naira = gameplayPack?.save?.naira || 0;
  appHeader('⚡ Naija Pro · v2.0 (150+)', `₦${naira.toLocaleString()}`);

  const tabRow = document.createElement('div');
  tabRow.className = 'np-row';
  for (const [id, lbl] of [['shop', '🛒 Shop'], ['events', '🎆 Pro'], ['achieve', '🏅 Badges'], ['trivia', '🧠 Trivia']]) {
    const b = document.createElement('button');
    b.className = `np-item${proTab === id ? ' active' : ''}`;
    b.style.flex = '1'; b.style.justifyContent = 'center'; b.style.padding = '5px 2px'; b.style.fontSize = '9.5px';
    b.textContent = lbl;
    b.addEventListener('click', () => { proTab = id; renderBody(); });
    tabRow.appendChild(b);
  }
  screenEl.appendChild(tabRow);

  if (proTab === 'shop') {
    const prov = document.createElement('div');
    prov.className = 'np-card';
    prov.innerHTML = `<div class="np-sub" style="color:#f2b705;">${NAIJA_PROVERBS[Math.floor(Date.now() / 15000) % NAIJA_PROVERBS.length]}</div>`;
    screenEl.appendChild(prov);

    for (const item of SHOP_ITEMS) {
      const owned = item.type === 'upgrade' && rpgPack?.hasUpgrade?.(item.id);
      const b = document.createElement('button');
      b.className = `np-item${owned ? ' active' : ''}`;
      b.innerHTML = `<span>${item.name}<span class="np-sub">${owned ? 'Owned & Active' : `₦${item.price.toLocaleString()}`}</span></span><span>${owned ? '✅' : 'Buy'}</span>`;
      b.addEventListener('click', () => {
        const res = rpgPack?.buyItem?.(item.id);
        if (res && !res.ok) onToast?.(res.msg);
        renderBody();
      });
      screenEl.appendChild(b);
    }
    return;
  }

  if (proTab === 'events') {
    const pos = () => window.__gw?.getPlayerPos?.();
    const btns = [
      ['🎆 Launch Fireworks (I)', () => { atmospherePack?.launchFireworks?.(); setOpen(false); }],
      [`✈️ Auto-Pilot: ${controlsPack?.autoPilot ? 'ON' : 'OFF'} (L)`, () => { controlsPack?.toggleAutoPilot?.(); renderBody(); }],
      ['🛑 Airbrake Hover', () => { controlsPack?.triggerAirbrake?.(); setOpen(false); }],
      ['🎁 Spawn Mystery Crate', () => { rpgPack?.spawnMysteryCrate?.(pos()); setOpen(false); }],
      ['💍 Start 5-Ring Rush', () => { rpgPack?.startRingRush?.(pos()); setOpen(false); }],
      ['🎯 Place Skydive Bullseye', () => { rpgPack?.startBullseyeDrop?.(pos()); setOpen(false); }],
      ['🚗 Summon Danfo Here', () => { controlsPack?.summonVehicle?.(0); setOpen(false); }],
      ['🛺 Summon Keke Here', () => { controlsPack?.summonVehicle?.(1); setOpen(false); }],
      [`🕒 Cycle: ${controlsPack?.timelapseLabel || 'Paused'}`, () => { controlsPack?.cycleTimelapse?.(); renderBody(); }],
      ['🤳 Toggle Selfie Cam', () => { controlsPack?.toggleSelfie?.(); setOpen(false); }],
      [`🔊 SFX: ${atmospherePack?.sfxMuted ? 'Muted' : 'ON'}`, () => { atmospherePack?.setSfxMuted?.(!atmospherePack.sfxMuted); renderBody(); }],
      ['📍 Copy Live GPS Coords', () => {
        const g = getCurrentGps?.();
        if (g) {
          navigator.clipboard?.writeText?.(`${g.lat.toFixed(5)}, ${g.lng.toFixed(5)} (${g.name})`).catch(() => {});
          onToast?.(`📍 Copied GPS: ${g.lat.toFixed(4)}, ${g.lng.toFixed(4)}`);
        }
      }],
      ['❓ Controls Cheat-Sheet', () => { controlsPack?.toggleHelp?.(); setOpen(false); }]
    ];
    for (const [lbl, fn] of btns) {
      const b = document.createElement('button');
      b.className = 'np-item';
      b.textContent = lbl;
      b.addEventListener('click', fn);
      screenEl.appendChild(b);
    }

    const pTitle = document.createElement('div');
    pTitle.className = 'np-sub'; pTitle.style.fontWeight = '800'; pTitle.textContent = '🎨 Repaint All Vehicles';
    screenEl.appendChild(pTitle);
    const pRow = document.createElement('div');
    pRow.className = 'np-row';
    pRow.style.flexWrap = 'wrap';
    for (const pr of PAINT_PRESETS) {
      const pb = document.createElement('button');
      pb.className = 'np-item';
      pb.style.flex = '1 0 46%'; pb.style.fontSize = '10px'; pb.style.padding = '5px';
      pb.textContent = pr.label;
      pb.addEventListener('click', () => controlsPack?.paintVehicles?.(pr.hex, pr.label));
      pRow.appendChild(pb);
    }
    screenEl.appendChild(pRow);
    return;
  }

  if (proTab === 'achieve') {
    const st = rpgPack?.state || { achievements: [], totalKm: 0, peakAltM: 0 };
    const statCard = document.createElement('div');
    statCard.className = 'np-card';
    statCard.innerHTML = `
      <div style="font-size:12px;font-weight:900;color:#f2b705;">🛣️ Odometer: ${(st.totalKm || 0).toFixed(2)} km</div>
      <div class="np-sub">Peak Altitude: ${st.peakAltM || 0} m · Badges: ${st.achievements.length}/${ACHIEVEMENTS_LIST.length}</div>
    `;
    screenEl.appendChild(statCard);
    for (const a of ACHIEVEMENTS_LIST) {
      const unlocked = st.achievements.includes(a.id);
      const row = document.createElement('div');
      row.className = 'np-card';
      row.style.opacity = unlocked ? '1' : '0.62';
      row.innerHTML = `<div style="font-size:11.5px;font-weight:800;">${unlocked ? '✅' : '🔒'} ${a.title}</div><div class="np-sub">${a.desc}</div>`;
      screenEl.appendChild(row);
    }
    return;
  }

  // Trivia Quiz Tab (₦750 per right answer!)
  const item = NAIJA_TRIVIA[triviaIdx % NAIJA_TRIVIA.length];
  const qCard = document.createElement('div');
  qCard.className = 'np-card';
  qCard.innerHTML = `<div style="font-size:12px;font-weight:900;color:#f2b705;">Question ${(triviaIdx % NAIJA_TRIVIA.length) + 1}/${NAIJA_TRIVIA.length} (+₦750)</div><div style="font-size:12px;margin-top:5px;">${item.q}</div>`;
  screenEl.appendChild(qCard);
  item.opts.forEach((opt, idx) => {
    const b = document.createElement('button');
    b.className = 'np-item';
    b.textContent = opt;
    b.addEventListener('click', () => {
      if (idx === item.ans) {
        gameplayPack?.award?.({ naira: 750, xp: 80, reason: '🧠 Correct Naija Trivia!' });
        rpgPack?.unlockAchievement?.('trivia_wiz');
      } else {
        onToast?.(`Not quite! Answer: ${item.opts[item.ans]}`);
      }
      triviaIdx++;
      renderBody();
    });
    screenEl.appendChild(b);
  });
}
