import { ABEOKUTA_ROUTE } from './abeokuta-route.mjs';
// Nationwide Assigned Nigerian Street Life (All 36 States + FCT + Sandbox):
//   1. Map-Anchored & Procedural Open-Air Nigerian Markets (4 distinct stalls + wares + Traders & Shoppers)
//   2. Typical Nigerian Roadside Stores, Provision Shops & Blue POS Kiosks with Assigned Shopkeepers
//   3. Assigned LASTMA / State Traffic Wardens on Real Road Intersections Directing Traffic (`TrafficDirect`)
//   4. Popular Nigerian Agberos (Motor-Park Touts / Conductors) at Bus Stops with Regional Pidgin Callouts (`AgberoHail`)

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { getCachedToonMaterial, PALETTE } from '../core/renderer.mjs';
import { latLngToLocal } from './geo.mjs';
import { detectNigerianLocation } from './state-identity.mjs';
import { spawnRiggedNpcInstance, waitUntilGameplayLive } from './life.mjs';

// 39 Real-GPS Flagship Nigerian Markets across ALL 36 States + FCT!
export const NIGERIA_MARKETS = Object.freeze([
  { state: 'Lagos', name: 'Balogun Market · Lagos Island', lat: 6.4549, lng: 3.3886 },
  { state: 'Lagos', name: 'Computer Village · Ikeja', lat: 6.5947, lng: 3.3418 },
  { state: 'Lagos', name: 'Mile 12 Food Market · Ketu', lat: 6.6056, lng: 3.3958 },
  { state: 'FCT Abuja', name: 'Wuse Market · Abuja FCT', lat: 9.0694, lng: 7.4658 },
  { state: 'Rivers', name: 'Mile One Market · Port Harcourt', lat: 4.7918, lng: 6.9996 },
  { state: 'Kano', name: 'Kurmi & Kantin Kwari Market · Kano', lat: 12.0022, lng: 8.5168 },
  { state: 'Oyo', name: 'Bodija Market · Ibadan', lat: 7.4352, lng: 3.9142 },
  { state: 'Anambra', name: 'Onitsha Main Market', lat: 6.1492, lng: 6.7745 },
  { state: 'Abia', name: 'Ariaria International Market · Aba', lat: 5.1158, lng: 7.3385 },
  { state: 'Enugu', name: 'Ogbete Main Market · Enugu', lat: 6.4385, lng: 7.4865 },
  { state: 'Kaduna', name: 'Sheikh Abubakar Gumi Central Market · Kaduna', lat: 10.5215, lng: 7.4322 },
  { state: 'Edo', name: 'Oba Market · Ring Road Benin City', lat: 6.3348, lng: 5.6205 },
  { state: 'Plateau', name: 'Terminus Main Market · Jos', lat: 9.9218, lng: 8.8895 },
  { state: 'Cross River', name: 'Watt Market · Calabar', lat: 4.9542, lng: 8.3225 },
  { state: 'Delta', name: 'Igbudu Market · Warri', lat: 5.5186, lng: 5.7565 },
  { state: 'Lagos', name: 'UNILAG Akoka & Jaja Hall · Student Row', lat: 6.5158, lng: 3.3892 },
  { state: 'Lagos', name: 'LASU Ojo & Iyana-Iba Student Market', lat: 6.4641, lng: 3.2033 },
  { state: 'Ogun', name: 'Covenant Canaanland & Sango Student Hub', lat: 6.6718, lng: 3.1580 },
  { ...ABEOKUTA_ROUTE, state: 'Ogun', name: 'Itoku Adire Market' },
  { state: 'Ogun', name: 'Kuto Market · Abeokuta', lat: 7.1452, lng: 3.3482 },
  { state: 'Ondo', name: 'Oja Oba Market · Akure', lat: 7.2525, lng: 5.1950 },
  { state: 'Osun', name: 'Oja Oba · Osogbo', lat: 7.7712, lng: 4.5568 },
  { state: 'Ekiti', name: 'Oja Oba · Ado-Ekiti', lat: 7.6235, lng: 5.2225 },
  { state: 'Kwara', name: 'Ipata & Mandate Market · Ilorin', lat: 8.4895, lng: 4.5542 },
  { state: 'Imo', name: 'Eke Ukwu / Relief Market · Owerri', lat: 5.4795, lng: 7.0358 },
  { state: 'Akwa Ibom', name: 'Itam & Akpan Andem Market · Uyo', lat: 5.0345, lng: 7.9185 },
  { state: 'Bayelsa', name: 'Swali Ultra-Modern Market · Yenagoa', lat: 4.9125, lng: 6.2615 },
  { state: 'Ebonyi', name: 'Abakpa / International Market · Abakaliki', lat: 6.3235, lng: 8.1112 },
  { state: 'Benue', name: 'Makurdi Modern Market', lat: 7.7285, lng: 8.5215 },
  { state: 'Kogi', name: 'Lokoja International Market', lat: 7.8185, lng: 6.7385 },
  { state: 'Niger', name: 'Suleja & Minna Modern Market', lat: 9.1805, lng: 7.1795 },
  { state: 'Nasarawa', name: 'Lafia Modern Market', lat: 8.4912, lng: 8.5185 },
  { state: 'Borno', name: 'Maiduguri Monday Market', lat: 11.8395, lng: 13.1525 },
  { state: 'Sokoto', name: 'Sokoto Central Market', lat: 13.0585, lng: 5.2285 },
  { state: 'Katsina', name: 'Katsina Central Market', lat: 12.9925, lng: 7.6065 },
  { state: 'Bauchi', name: 'Muda Lawal Market · Bauchi', lat: 10.3125, lng: 9.8465 },
  { state: 'Gombe', name: 'Gombe Main Market', lat: 10.2865, lng: 11.1695 },
  { state: 'Adamawa', name: 'Jimeta Modern Market · Yola', lat: 9.2765, lng: 12.4485 },
  { state: 'Taraba', name: 'Jalingo Main Market', lat: 8.8955, lng: 11.3625 },
  { state: 'Kebbi', name: 'Birnin Kebbi Central Market', lat: 12.4565, lng: 4.1995 },
  { state: 'Jigawa', name: 'Dutse Ultra-Modern Market', lat: 11.7585, lng: 9.3415 },
  { state: 'Yobe', name: 'Damaturu Bayan Tasha Market', lat: 11.7495, lng: 11.9635 },
  { state: 'Zamfara', name: 'Gusau Tudun Wada Market', lat: 12.1655, lng: 6.6645 }
]);

// Authentic Regional Agbero Motor-Park Callouts across Nigeria!
function getRegionalAgberoChants(origin) {
  if (!origin) {
    return [
      'ZUMA! SULEJA! IKEJA! ENTER WITH YOUR CHANGE O!',
      'OYA TWO SEAT REMAIN! HOLD YOUR ₦500!',
      'EXPRESS PARK! NO WASTE TIME O!'
    ];
  }
  const { lat, lng } = origin;
  if (lat < 6.8 && lng < 4.2) {
    return [
      'OSHODI! OBALENDE! CMS! ENTER WITH YOUR CHANGE O!',
      'IKEJA! LEKKI! AJAH! WOLE PELU CHANGE E!',
      'BERGER! YABA! OJUELEGBA — TWO SEAT REMAIN!'
    ];
  }
  if (lat > 8.4 && lat < 9.6 && lng > 6.8 && lng < 8.0) {
    return [
      'WUSE! BERGER! GWARINPA! ENTER FAST O!',
      'AREA 1! KUBWA! NYANYA STRAIGHT!',
      'MAITAMA! JABI! HOLD YOUR CHANGE O!'
    ];
  }
  if (lat < 5.6 && lng > 6.0 && lng < 8.6) {
    return [
      'MILE 1! RUMUOKORO! GARRISON! ENTER O!',
      'WATERLINES! GRA! BOLE JUNCTION STRAIGHT!',
      'OYA SHARP-SHARP! ONE SEAT REMAIN O!'
    ];
  }
  if (lat < 6.8 && lng >= 6.6) {
    return [
      'UPPER IWEKA! ARIARIA! HOLY GHOST PARK O!',
      'NEW MARKET! EXPRESS DEY MOVE NOW-NOW!',
      'ENTER WITH YOUR CHANGE O! CARRY GO!'
    ];
  }
  if (lat >= 6.8 && lat < 8.6 && lng < 5.8) {
    return [
      'IWO ROAD! CHALLENGE! DUGBE! WOLE PELU CHANGE!',
      'OJOO! RING ROAD! AKURE EXPRESS DEY MOVE!',
      'OWA! OWA! TWO PASSENGER REMAIN!'
    ];
  }
  return [
    'SABON GARI! CENTRAL MARKET! SHIGA MU TAFI!',
    'EXPRESS MOTOR PARK! ENTER FAST O!',
    'HOLD YOUR CHANGE O! DRIVER DEY MOVE!'
  ];
}

function makeSignboardMesh(title, subtitle, bgHex, borderHex, w = 3.6, h = 0.85) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 56);
  ctx.fillStyle = borderHex;
  ctx.font = '800 24px ui-sans-serif, system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, 0.10),
    new THREE.MeshBasicMaterial({ map: tex })
  );
}

const _chantMatCache = new Map();

function getCachedSpeechMat(txt, accent = '#f2b705') {
  const key = `${accent}:${txt}`;
  let mat = _chantMatCache.get(key);
  if (mat) return mat;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(12, 18, 24, 0.88)';
  ctx.beginPath();
  ctx.roundRect(8, 10, 496, 72, 22);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.font = '900 22px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(txt.slice(0, 44), 256, 54);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  _chantMatCache.set(key, mat);
  return mat;
}

function makeSpeechSprite(initialText) {
  const sprite = new THREE.Sprite(getCachedSpeechMat(initialText));
  sprite.scale.set(3.4, 0.64, 1);
  sprite.position.set(0, 2.25, 0);
  return {
    sprite,
    setText(txt, accent = '#f2b705') {
      sprite.material = getCachedSpeechMat(txt, accent);
    },
    dispose() {}
  };
}

export function createNaijaAssignedLife({ scene, terrain, liveTiles, gameplayPack, getActiveVehicle, onToast, onSolidsChanged }) {
  const group = new THREE.Group();
  group.name = 'NaijaAssignedStreetLife';
  scene.add(group);

  // Reuse cached materials so materialCount budget stays ultra-lean!
  const woodMat = getCachedToonMaterial('propGen', { color: 0x7c4a21 });
  const zincMat = getCachedToonMaterial('concrete', { color: PALETTE.concrete });
  const goldMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });
  const greenMat = getCachedToonMaterial('propSign', { color: 0x0e7c47 });
  const blueMat = getCachedToonMaterial('roofPaint', { color: 0x1d4ed8 });
  const redMat = getCachedToonMaterial('zumaHero', { color: 0xd93829 });
  const darkMat = getCachedToonMaterial('propLamp', { color: PALETTE.asphalt });

  // 1. Open-Air Nigerian Market Hub (4 Stalls + Baskets/Yams/Plantains/Fabrics + Banner)
  const marketHub = new THREE.Group();
  group.add(marketHub);
  const marketBanner = makeSignboardMesh('NIGERIAN OPEN MARKET', 'FRESH FOOD · ANKARA · PROVISIONS', '#064e3b', '#f2b705', 5.4, 1.0);
  marketBanner.position.set(0, 3.85, -3.4);
  const bPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.9, 6), darkMat);
  bPostL.position.set(-2.4, 1.95, -3.4);
  const bPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.9, 6), darkMat);
  bPostR.position.set(2.4, 1.95, -3.4);
  marketHub.add(marketBanner, bPostL, bPostR);

  const fallbackStalls = new THREE.Group();
  marketHub.add(fallbackStalls);
  const stallRoofMats = [greenMat, goldMat, blueMat, redMat];
  const wareMats = [redMat, goldMat, blueMat, greenMat];
  for (let i = 0; i < 4; i++) {
    const sx = (i - 1.5) * 4.4;
    const stall = new THREE.Group();
    stall.position.set(sx, 0, 0);

    // Wooden market table + legs
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.5), woodMat);
    tbl.position.y = 0.86;
    stall.add(tbl);
    for (const [lx, lz] of [[-1.4, -0.6], [1.4, -0.6], [-1.4, 0.6], [1.4, 0.6]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.86, 0.10), woodMat);
      leg.position.set(lx, 0.43, lz);
      stall.add(leg);
    }

    // Sloped corrugated / tarpaulin canopy + support poles
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.12, 2.5), stallRoofMats[i]);
    roof.position.set(0, 2.55, -0.1);
    roof.rotation.x = 0.12;
    stall.add(roof);
    for (const px of [-1.6, 1.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.55, 6), darkMat);
      p.position.set(px, 1.27, -0.9);
      stall.add(p);
    }

    // Authentic Nigerian market wares heaped on each table (tomato baskets, yam tubers, garri sacks, Ankara bolts)
    for (let b = -1; b <= 1; b++) {
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.28, 0.26, 8), woodMat);
      basket.position.set(b * 0.95, 1.05, 0.08);
      const heap = new THREE.Mesh(new THREE.SphereGeometry(0.33, 8, 6), wareMats[(i + b + 4) % 4]);
      heap.scale.set(1, 0.68, 1);
      heap.position.set(b * 0.95, 1.20, 0.08);
      stall.add(basket, heap);
    }
    // Sack of garri / rice beside table
    const sack = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.72, 8), zincMat);
    sack.position.set(1.35, 0.36, 0.92);
    stall.add(sack);

    fallbackStalls.add(stall);
  }

  // 2. Typical Nigerian Roadside Stores & Iconic Blue POS Kiosk Row
  const storesHub = new THREE.Group();
  group.add(storesHub);

  // Store A: Iconic Blue & Yellow Nigerian POS / Mobile Money Kiosk Booth
  const posBooth = new THREE.Group();
  posBooth.position.set(-6.2, 0, 0);
  const posBody = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.15, 1.55), blueMat);
  posBody.position.y = 1.07;
  const posWindow = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.78, 1.60), zincMat);
  posWindow.position.set(0, 1.42, 0);
  const posSign = makeSignboardMesh('POS · CASH · TRANSFER', 'AIRTIME · DATA · PAY BILLS', '#1e3a8a', '#facc15', 2.2, 0.58);
  posSign.position.set(0, 2.52, 0.65);
  posBooth.add(posBody, posWindow, posSign);
  storesHub.add(posBooth);

  // Store B: "MAMA NKECHI PROVISION & SUPER STORE" (Open metal shutters + stacked provision crates)
  const provShop = new THREE.Group();
  provShop.position.set(0, 0, 0);
  const provShell = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.1, 3.2), zincMat);
  provShell.position.y = 1.55;
  const provRoof = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.22, 3.8), redMat);
  provRoof.position.set(0, 3.2, 0.15);
  const provCounter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.92, 0.85), woodMat);
  provCounter.position.set(0, 0.46, 1.75);
  const provSign = makeSignboardMesh('MAMA NKECHI PROVISIONS', 'DRINKS · RICE · INDOMIE · BREAD', '#7c2d12', '#fde047', 4.4, 0.72);
  provSign.position.set(0, 3.68, 1.65);
  for (let c = -1; c <= 1; c++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.42, 0.48), c === 0 ? goldMat : greenMat);
    crate.position.set(c * 1.05, 1.13, 1.75);
    provShop.add(crate);
  }
  provShop.add(provShell, provRoof, provCounter, provSign);
  storesHub.add(provShop);

  // Store C: "CHUKS PHONES, POS & BARBING SALON"
  const techShop = new THREE.Group();
  techShop.position.set(5.8, 0, 0);
  const techShell = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.0, 3.0), zincMat);
  techShell.position.y = 1.5;
  const techRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 3.5), greenMat);
  techRoof.position.set(0, 3.1, 0.15);
  const techCounter = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.90, 0.78), darkMat);
  techCounter.position.set(0, 0.45, 1.65);
  const techSign = makeSignboardMesh('CHUKS PHONES & SALON', 'CHARGING · REPAIRS · CLIPPER CUT', '#065f46', '#f2b705', 4.1, 0.70);
  techSign.position.set(0, 3.56, 1.55);
  techShop.add(techShell, techRoof, techCounter, techSign);
  storesHub.add(techShop);

  // 3. Assigned LASTMA / State Traffic Warden Posts (2 road junction posts with cones)
  const trafficPosts = [new THREE.Group(), new THREE.Group()];
  for (const post of trafficPosts) {
    for (const cx of [-1.1, 1.1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 7), goldMat);
      cone.position.set(cx, 0.32, 0.55);
      post.add(cone);
    }
    group.add(post);
  }

  // 4. Nigerian Agbero Motor-Park Stops (3 stops across nearby roads with bench, sign & Pidgin callout sprite!)
  const agberoStops = [];
  const speechSprites = [];
  for (let i = 0; i < 3; i++) {
    const stop = new THREE.Group();
    if (i === 0) {
      const parkSign = makeSignboardMesh('DANFO & KEKE MOTOR PARK', 'ENTER WITH YOUR CHANGE O!', '#ca8a04', '#090d12', 3.1, 0.65);
      parkSign.position.set(-1.2, 2.45, -0.6);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.45, 6), darkMat);
      pole.position.set(-1.2, 1.22, -0.6);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.48), woodMat);
      bench.position.set(-1.2, 0.48, -0.2);
      stop.add(parkSign, pole, bench);
    }
    const bubble = makeSpeechSprite('OSHODI! WUSE! ENTER WITH YOUR CHANGE O!');
    stop.add(bubble.sprite);
    speechSprites.push(bubble);
    group.add(stop);
    agberoStops.push({ group: stop, bubble, actor: null, fareCooldown: 0 });
  }

  // Mount all Assigned Rigged Nigerian NPCs (Traders, Shoppers, Storekeepers, LASTMA Wardens, Agberos!)
  const allActors = [];
  const solidNpcs = [];
  const solidProps = [posBody, provShell, techShell, provCounter, techCounter, bPostL, bPostR];
  const colliders = [];
  const partBounds = new THREE.Box3();
  let disposed = false;
  let marketAsset = null;
  let showLagosMarket = false;
  const marketUrl = new URL('../assets/models/blender/lagos_market.glb', import.meta.url).href;
  waitUntilGameplayLive().then(() => {
    if (disposed) return;
    new GLTFLoader().load(marketUrl, ({ scene: asset }) => {
      if (disposed) {
        disposeMarketAsset(asset);
        return;
      }
      asset.traverse((part) => {
        if (part.isMesh) part.receiveShadow = true;
      });
      marketAsset = asset;
      marketHub.add(asset);
      asset.visible = showLagosMarket;
      fallbackStalls.visible = !showLagosMarket;
    }, undefined, (error) => console.warn('Using procedural market stalls', error));
  });

  function disposeMarketAsset(asset) {
    asset.traverse((part) => {
      if (!part.isMesh) return;
      part.geometry.dispose();
      part.material.dispose();
    });
  }

  async function mountAssignedActors() {
    const specs = [
      // 4 Market Traders behind the 4 stalls + 2 Market Customers in front!
      { parent: marketHub, arch: 3, mode: 'MarketVendor', x: -6.6, z: -0.95, yaw: 0 },
      { parent: marketHub, arch: 1, mode: 'MarketVendor', x: -2.2, z: -0.95, yaw: 0 },
      { parent: marketHub, arch: 7, mode: 'MarketVendor', x: 2.2, z: -0.95, yaw: 0 },
      { parent: marketHub, arch: 6, mode: 'MarketVendor', x: 6.6, z: -0.95, yaw: 0 },
      { parent: marketHub, arch: 2, mode: 'Idle', x: -6.2, z: 1.35, yaw: Math.PI },
      { parent: marketHub, arch: 5, mode: 'AfrobeatsDance', x: 2.4, z: 1.65, yaw: Math.PI },

      // 3 Roadside Storekeepers (POS Agent + Provision Mama + Phone/Salon Owner)
      { parent: posBooth, arch: 5, mode: 'MarketVendor', x: 0, z: 1.15, yaw: 0 },
      { parent: provShop, arch: 1, mode: 'MarketVendor', x: -0.4, z: 2.45, yaw: 0 },
      { parent: techShop, arch: 0, mode: 'Wave', x: 0.3, z: 2.35, yaw: 0 },

      // 2 LASTMA / State Traffic Officers on active road junctions!
      { parent: trafficPosts[0], arch: 4, mode: 'TrafficDirect', x: 0, z: 0, yaw: 0 },
      { parent: trafficPosts[1], arch: 4, mode: 'TrafficDirect', x: 0, z: 0, yaw: Math.PI * 0.5 },

      // 3 Nigerian Agberos at Motor Parks & Bus Stops!
      { parent: agberoStops[0].group, arch: 8, mode: 'AgberoHail', x: 0.5, z: 0.2, yaw: 0, agberoIdx: 0 },
      { parent: agberoStops[1].group, arch: 8, mode: 'AgberoHail', x: 0, z: 0, yaw: 0, agberoIdx: 1 },
      { parent: agberoStops[2].group, arch: 8, mode: 'AgberoHail', x: 0, z: 0, yaw: 0, agberoIdx: 2 }
    ];

    await waitUntilGameplayLive();
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      try {
        await waitUntilGameplayLive();
        const actor = await spawnRiggedNpcInstance({ archetypeIndex: s.arch, initialMode: s.mode });
        if (disposed) return;
        actor.holder.position.set(s.x, 0, s.z);
        actor.holder.rotation.y = s.yaw;
        actor.mixer.update(i * 0.23);
        s.parent.add(actor.holder);
        const solidHolder = { visible: false, position: new THREE.Vector3() };
        const solid = { holder: solidHolder, stumble: 0 };
        allActors.push({ actor, solidHolder, solid });
        solidNpcs.push(solid);
        if (s.agberoIdx !== undefined) agberoStops[s.agberoIdx].actor = actor;
      } catch {}
    }
  }
  // Pre-warm sandbox Agbero speech materials once at boot so runtime swaps are 0.00ms O(1)!
  for (const ch of getRegionalAgberoChants(null)) getCachedSpeechMat(ch);
  mountAssignedActors();

  let anchorX = 1e9;
  let anchorZ = 1e9;
  let lastOriginKey = '';
  let roadSyncedForAnchor = false;
  let clock = 0;
  let animTick = 0;
  let chantIdx = 0;
  let chantTimer = 0;
  let marketToastCooldown = 0;
  let activeMarketName = 'Community Open Market';
  let canonicalHidden = false;
  const _pt = { x: 0, z: 0 };

  function placeGroupOnTerrain(g, x, z, yaw = 0) {
    g.position.set(x, terrain.height(x, z), z);
    g.rotation.y = yaw;
  }

  function layoutZonesAround(cx, cz) {
    anchorX = cx;
    anchorZ = cz;
    roadSyncedForAnchor = false;
    showLagosMarket = Boolean(
      terrain.realMode && terrain.origin
      && detectNigerianLocation(terrain.origin.lat, terrain.origin.lng).stateIso === 'NG-LA'
    );
    if (marketAsset) marketAsset.visible = showLagosMarket;
    fallbackStalls.visible = !showLagosMarket;

    // 1. Check if we are within 2.8 km of ANY of the 39 Real-GPS Flagship Nigerian Markets!
    let mappedMarket = null;
    if (terrain.realMode && terrain.origin) {
      let bestD = 2800;
      for (let i = 0; i < NIGERIA_MARKETS.length; i++) {
        const m = NIGERIA_MARKETS[i];
        latLngToLocal(m.lat, m.lng, terrain.origin, _pt);
        const d = Math.hypot(_pt.x - cx, _pt.z - cz);
        if (d < bestD) {
          bestD = d;
          mappedMarket = { name: m.name, x: _pt.x, z: _pt.z };
        }
      }
    }

    const spots = terrain.realMode ? liveTiles?.getAllRoadSpots?.() : null;
    if (spots && spots.length >= 6) {
      roadSyncedForAnchor = true;
      // Find nearest road spots to player so stores, LASTMA & Agberos align cleanly with real streets!
      const sorted = spots
        .map((s) => ({ s, d: Math.hypot(s.x - cx, s.z - cz) }))
        .filter((e) => e.d > 10 && e.d < 160)
        .sort((a, b) => a.d - b.d);

      const r0 = sorted[0]?.s || spots[0];
      const r1 = sorted[Math.min(4, sorted.length - 1)]?.s || spots[1 % spots.length];
      const r2 = sorted[Math.min(9, sorted.length - 1)]?.s || spots[2 % spots.length];

      // Market: either exact mapped flagship market (if within 220m) or lively local market off road r1!
      if (mappedMarket && Math.hypot(mappedMarket.x - cx, mappedMarket.z - cz) < 220) {
        activeMarketName = mappedMarket.name;
        placeGroupOnTerrain(marketHub, mappedMarket.x, mappedMarket.z, 0);
      } else {
        activeMarketName = mappedMarket ? `${mappedMarket.name} District Market` : `${terrain.origin?.name || 'State'} Main Market`;
        const perpX = Math.cos(r1.yaw || 0) * 12;
        const perpZ = -Math.sin(r1.yaw || 0) * 12;
        placeGroupOnTerrain(marketHub, r1.x + perpX, r1.z + perpZ, (r1.yaw || 0) - Math.PI * 0.5);
      }

      // Roadside Stores & POS Kiosk lined neatly along road r0 shoulder!
      const sPerpX = -Math.cos(r0.yaw || 0) * 9.5;
      const sPerpZ = Math.sin(r0.yaw || 0) * 9.5;
      placeGroupOnTerrain(storesHub, r0.x + sPerpX, r0.z + sPerpZ, (r0.yaw || 0) + Math.PI * 0.5);

      // 2 LASTMA / State Traffic Wardens right on real road junctions!
      placeGroupOnTerrain(trafficPosts[0], r0.x + Math.cos(r0.yaw || 0) * 2.2, r0.z - Math.sin(r0.yaw || 0) * 2.2, (r0.yaw || 0) + Math.PI);
      placeGroupOnTerrain(trafficPosts[1], r2.x + Math.cos(r2.yaw || 0) * 2.2, r2.z - Math.sin(r2.yaw || 0) * 2.2, (r2.yaw || 0) + Math.PI);

      // 3 Agbero Motor-Park & Danfo Bus Stops right on the curb!
      const aSpots = [r0, r1, r2];
      for (let i = 0; i < 3; i++) {
        const rs = aSpots[i];
        const curbX = Math.cos(rs.yaw || 0) * 4.2 + Math.sin(rs.yaw || 0) * 6;
        const curbZ = -Math.sin(rs.yaw || 0) * 4.2 + Math.cos(rs.yaw || 0) * 6;
        placeGroupOnTerrain(agberoStops[i].group, rs.x + curbX, rs.z + curbZ, (rs.yaw || 0) - Math.PI * 0.5);
      }
    } else {
      // Sandbox (Zuma Village / Ikeja Street) or pre-road-stream fallback: rich layout right around player!
      activeMarketName = terrain.realMode
        ? `${terrain.origin?.name || 'Nigerian'} Open Market`
        : 'Suleja & Ikeja Open-Air Market';
      placeGroupOnTerrain(marketHub, cx - 22, cz + 18, 0.45);
      placeGroupOnTerrain(storesHub, cx + 22, cz + 16, -0.55);
      placeGroupOnTerrain(trafficPosts[0], cx + 8, cz - 12, 0.2);
      placeGroupOnTerrain(trafficPosts[1], cx - 12, cz - 22, -0.6);
      placeGroupOnTerrain(agberoStops[0].group, cx - 8, cz - 8, 0.35);
      placeGroupOnTerrain(agberoStops[1].group, cx + 16, cz - 14, -0.45);
      placeGroupOnTerrain(agberoStops[2].group, cx + 4, cz + 26, Math.PI);
    }

    // Refresh regional Agbero chants immediately for this state!
    const chants = getRegionalAgberoChants(terrain.realMode ? terrain.origin : null);
    for (let i = 0; i < agberoStops.length; i++) {
      agberoStops[i].bubble.setText(chants[i % chants.length]);
    }
    colliders.length = 0;
    for (const part of solidProps) {
      partBounds.setFromObject(part);
      colliders.push({ minX: partBounds.min.x, minY: partBounds.min.y, minZ: partBounds.min.z,
        maxX: partBounds.max.x, maxY: partBounds.max.y, maxZ: partBounds.max.z });
    }
    const halfW = 1.52, halfD = 0.62;
    const yaw = marketHub.rotation.y;
    const bx = Math.abs(Math.cos(yaw)) * halfW + Math.abs(Math.sin(yaw)) * halfD;
    const bz = Math.abs(Math.sin(yaw)) * halfW + Math.abs(Math.cos(yaw)) * halfD;
    for (const x of [-6.6, -2.2, 2.2, 6.6]) {
      const center = marketHub.localToWorld(partBounds.min.set(x, 0, 0));
      colliders.push({ minX: center.x - bx, minY: center.y, minZ: center.z - bz,
        maxX: center.x + bx, maxY: center.y + 1.25, maxZ: center.z + bz });
    }
    onSolidsChanged?.();
  }

  function update(dt, focusPos, timeState = null, localRain = 0) {
    if (canonicalHidden || !focusPos || (terrain.realMode && terrain.isBridgeAt?.(focusPos.x, focusPos.z))) {
      group.visible = false;
      return;
    }
    const highAir = focusPos.y > 105;
    group.visible = !highAir;
    if (highAir) return;

    const safeDt = Math.min(dt, 0.05);
    clock += safeDt;
    if (marketToastCooldown > 0) marketToastCooldown -= safeDt;

    const hr = timeState?.hour ?? 14;
    const isLateNight = hr >= 22.5 || hr < 5.5;
    const isMorning = hr >= 5.5 && hr < 10.5;
    const isEvening = hr >= 17.5 && hr < 22.5;
    const isRaining = localRain > 0.35;

    const originKey = terrain.realMode && terrain.origin
      ? `${terrain.origin.lat.toFixed(3)},${terrain.origin.lng.toFixed(3)}`
      : 'sandbox';
    if (originKey !== lastOriginKey || Math.hypot(focusPos.x - anchorX, focusPos.z - anchorZ) > 280) {
      lastOriginKey = originKey;
      layoutZonesAround(focusPos.x, focusPos.z);
    } else if (terrain.realMode && !roadSyncedForAnchor) {
      const spots = liveTiles?.getAllRoadSpots?.();
      if (spots && spots.length >= 6) layoutZonesAround(focusPos.x, focusPos.z);
    }

    // Time-of-day routine: quiet down market crowd late at night (keep every 3rd night-watchman active)
    // and orient nearby NPCs (< 7 m) toward the player for living street awareness.
    animTick = (animTick + 1) | 0;
    const oddFrame = animTick & 1;
    for (let i = 0; i < allActors.length; i++) {
      if ((i & 1) !== oddFrame) continue;
      const entry = allActors[i];
      entry.solid.stumble = Math.max(0, entry.solid.stumble - safeDt * 2);
      entry.actor.holder.rotation.z = Math.sin(entry.solid.stumble * 12) * entry.solid.stumble * 0.3;
      const nightRest = isLateNight && (i % 3 !== 0);
      entry.actor.holder.visible = !nightRest;
      if (nightRest) { entry.solidHolder.visible = false; continue; }
      const gp = entry.actor.holder.getWorldPosition(entry.solidHolder.position);
      if (terrain.isWaterAt?.(gp.x, gp.z)) {
        entry.actor.holder.visible = entry.solidHolder.visible = false;
        continue;
      }
      const dSq = (gp.x - focusPos.x) ** 2 + (gp.z - focusPos.z) ** 2;
      entry.solidHolder.visible = dSq < 5625;
      if (dSq < 49 && entry.actor.holder.parent) {
        const targetYaw = Math.atan2(focusPos.x - gp.x, focusPos.z - gp.z) - (entry.actor.holder.parent.rotation?.y || 0);
        entry.actor.holder.rotation.y += (targetYaw - entry.actor.holder.rotation.y) * Math.min(1, safeDt * 6);
      }
      if (dSq < 5625 && safeDt > 0) {
        entry.actor.update(safeDt * 2);
      }
    }

    // Context-aware time & weather greeting when entering the Nigerian Open-Air Market!
    const mDist = Math.hypot(focusPos.x - marketHub.position.x, focusPos.z - marketHub.position.z);
    if (mDist < 11 && marketToastCooldown <= 0) {
      marketToastCooldown = 32;
      const greeting = isRaining
        ? `🌧️ ${activeMarketName} — "Abeg rain dey fall, enter under canopy o!"`
        : isLateNight
          ? `🌙 ${activeMarketName} — Market closed for the night; security watch on duty.`
          : isMorning
            ? `🌅 ${activeMarketName} — "Good morning o! Fresh morning supply don land!"`
            : isEvening
              ? `🌇 ${activeMarketName} — "Evening boss! Suya & cold drinks hot for junction!"`
              : `🛒 ${activeMarketName} — Fresh Yams, Pepper, Provisions & Ankara Stalls!`;
      onToast?.(greeting);
    }

    // Cycle regional Agbero speech bubbles & check Danfo/Keke Motor-Park interaction!
    chantTimer += safeDt;
    if (chantTimer >= 4.2) {
      chantTimer = 0;
      chantIdx++;
      const chants = getRegionalAgberoChants(terrain.realMode ? terrain.origin : null);
      for (let i = 0; i < agberoStops.length; i++) {
        agberoStops[i].bubble.setText(chants[(chantIdx + i) % chants.length]);
      }
    }

    const veh = getActiveVehicle?.();
    for (let i = 0; i < agberoStops.length; i++) {
      const st = agberoStops[i];
      if (st.fareCooldown > 0) st.fareCooldown -= safeDt;
      const sp = st.group.position;
      const dist = Math.hypot(focusPos.x - sp.x, focusPos.z - sp.z);
      // Show floating Pidgin speech bubble only when player is within 28m so horizon stays clean!
      st.bubble.sprite.visible = dist < 28;
      if (dist < 14 && st.actor) {
        st.actor.holder.rotation.y = Math.atan2(focusPos.x - sp.x, focusPos.z - sp.z) - st.group.rotation.y;
      }
      if (veh && dist < 9.5 && st.fareCooldown <= 0) {
        st.fareCooldown = 22;
        st.bubble.setText('OYA OGA DRIVER, CARRY GO! CLEAR ROAD!!', '#4ade80');
        gameplayPack?.award?.({ naira: 300, xp: 40, reason: '🚌 Agbero Motor-Park Passenger Loaded!' });
      }
    }
  }

  return {
    group,
    markets: NIGERIA_MARKETS,
    get solidNpcs() { return group.visible ? solidNpcs : null; },
    appendColliders(out) {
      if (!canonicalHidden) for (const collider of colliders) out.push(collider);
    },
    setCanonicalHidden(h) {
      canonicalHidden = Boolean(h);
      if (canonicalHidden) group.visible = false;
    },
    update,
    dispose() {
      disposed = true;
      if (marketAsset) disposeMarketAsset(marketAsset);
      for (const b of speechSprites) b.dispose();
      scene.remove(group);
    }
  };
}
