// Nationwide Nigerian Motor Parks & Garages (12 Iconic Parks across Lagos, Ogun, Oyo, Abuja, Rivers, Anambra, Kano & Enugu)
// Features:
//  - Authored 3D Motor Park structure (1 merged draw call per park, 0 new cached materials):
//    shaded loading bays, parked Danfos & interstate luxury coaches, ticket booth, green/yellow park arch
//  - Authentic destination callout jingle via Web Speech API when visiting or passing near each park!

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const NIGERIA_MOTOR_PARKS = Object.freeze([
  {
    id: 'park-ojota-ketu', city: 'lagos', name: 'Ojota / Ketu Motor Park', district: 'Ikorodu Rd · Lagos', category: 'Motor Park',
    lat: 6.5878, lng: 3.3792, style: 'motor-park', fleet: 'danfo-interstate',
    callout: 'Ijebu Ode! Ijebu Ode! Oru! Awa! Ijebu Ode! Ibadan Express, enter with your change o!',
    reply: '🚌 Ojota/Ketu Garage: "Ijebu-Ode! Oru! Awa! Ijebu-Ode! Enter, one chance left!"'
  },
  {
    id: 'park-oshodi-interchange', city: 'lagos', name: 'Oshodi Transport Interchange', district: 'Oshodi · Lagos Mainland', category: 'Motor Park',
    lat: 6.5562, lng: 3.3446, style: 'motor-park', fleet: 'brt-danfo',
    callout: 'Ikeja Along! Abule Egba! Sango Ota! CMS! Mile Two! Enter quick, bus dey move!',
    reply: '🚌 Oshodi Terminal: "Ikeja Along! Abule Egba! Sango! CMS! Mile 2!"'
  },
  {
    id: 'park-berger-ojodu', city: 'lagos', name: 'Ojodu Berger Motor Park', district: 'Lagos–Ibadan Expy', category: 'Motor Park',
    lat: 6.6458, lng: 3.3742, style: 'motor-park', fleet: 'interstate',
    callout: 'Ibadan! Iwo Road! Challenge! Abeokuta! Shagamu! Express bus dey move now!',
    reply: '🚌 Berger Garage: "Ibadan! Iwo Road! Challenge! Abeokuta! Express!"'
  },
  {
    id: 'park-jibowu-yaba', city: 'lagos', name: 'Jibowu Interstate Luxury Park', district: 'Yaba · Lagos', category: 'Motor Park',
    lat: 6.5198, lng: 3.3688, style: 'motor-park', fleet: 'luxury-coach',
    callout: 'Benin! Warri! Onitsha! Enugu! Owerri! Abuja luxury coach boarding now at Jibowu!',
    reply: '🚌 Jibowu Park (GIGM/ABC/Peace): "Benin! Warri! Onitsha! Enugu! Abuja boarding!"'
  },
  {
    id: 'park-mazamaza-mile2', city: 'lagos', name: 'Mazamaza / Mile 2 Garage', district: 'Badagry Expy · Lagos', category: 'Motor Park',
    lat: 6.4638, lng: 3.3145, style: 'motor-park', fleet: 'danfo-interstate',
    callout: 'Badagry! Seme Border! Cotonou! Festac! Alaba International! Enter with your change!',
    reply: '🚌 Mazamaza / Mile 2 Park: "Badagry! Seme! Festac! Alaba International!"'
  },
  {
    id: 'park-iwo-road-ibadan', city: 'ibadan', name: 'Iwo Road / Ojoo Motor Park', district: 'Ibadan · Oyo State', category: 'Motor Park',
    lat: 7.4024, lng: 3.9431, style: 'motor-park', fleet: 'interstate',
    callout: 'Lagos Berger! Oshodi! Ife! Osogbo! Ilorin! Ogbomoso! Iwo Road express dey load!',
    reply: '🚌 Iwo Road Garage Ibadan: "Lagos Berger! Oshodi! Ife! Osogbo! Ilorin!"'
  },
  {
    id: 'park-kuto-abeokuta', city: 'abeokuta', name: 'Kuto / Lafenwa Motor Park', district: 'Abeokuta · Ogun State', category: 'Motor Park',
    lat: 7.1398, lng: 3.3532, style: 'motor-park', fleet: 'danfo-interstate',
    callout: 'Lagos Oshodi! Sango Ota! Ijebu Ode! Ibadan! Kuto garage dey move o!',
    reply: '🚌 Kuto Park Abeokuta: "Lagos Oshodi! Sango! Ijebu-Ode! Ibadan!"'
  },
  {
    id: 'park-utako-abuja', city: 'abuja', name: 'Utako / Jabi Motor Park', district: 'Utako · Abuja FCT', category: 'Motor Park',
    lat: 9.0672, lng: 7.4426, style: 'motor-park', fleet: 'luxury-coach',
    callout: 'Kaduna! Kano! Jos! Lokoja! Enugu! Lagos night bus boarding at Utako Park!',
    reply: '🚌 Utako Park Abuja: "Kaduna! Kano! Jos! Lokoja! Enugu! Lagos!"'
  },
  {
    id: 'park-waterlines-ph', city: 'ph', name: 'Waterlines / Mile 1 Motor Park', district: 'Aba Road · Port Harcourt', category: 'Motor Park',
    lat: 4.8124, lng: 7.0075, style: 'motor-park', fleet: 'interstate',
    callout: 'Aba! Owerri! Warri! Yenagoa! Uyo! Calabar! Waterlines bus dey load!',
    reply: '🚌 Waterlines Park PH: "Aba! Owerri! Warri! Yenagoa! Uyo! Calabar!"'
  },
  {
    id: 'park-upper-iweka', city: 'onitsha', name: 'Upper Iweka Motor Park', district: 'Onitsha · Anambra', category: 'Motor Park',
    lat: 6.1332, lng: 6.7918, style: 'motor-park', fleet: 'luxury-coach',
    callout: 'Enugu! Awka! Aba! Lagos Jibowu! Abuja! Asaba! Upper Iweka express!',
    reply: '🚌 Upper Iweka Park Onitsha: "Enugu! Awka! Aba! Lagos Jibowu! Abuja!"'
  },
  {
    id: 'park-naibawa-kano', city: 'kano', name: 'Naibawa / Yankaba Motor Park', district: 'Zaria Rd · Kano', category: 'Motor Park',
    lat: 11.9362, lng: 8.5568, style: 'motor-park', fleet: 'interstate',
    callout: 'Kaduna! Zaria! Katsina! Sokoto! Maiduguri! Abuja! Naibawa park dey load!',
    reply: '🚌 Naibawa Garage Kano: "Kaduna! Zaria! Katsina! Sokoto! Abuja!"'
  },
  {
    id: 'park-holy-ghost-enugu', city: 'enugu', name: 'Holy Ghost / Old Park', district: 'Coal City · Enugu', category: 'Motor Park',
    lat: 6.4375, lng: 7.4922, style: 'motor-park', fleet: 'luxury-coach',
    callout: 'Nsukka! Abakaliki! Onitsha! Owerri! Port Harcourt! Lagos! Holy Ghost Park!',
    reply: '🚌 Holy Ghost Park Enugu: "Nsukka! Abakaliki! Onitsha! Owerri! PH! Lagos!"'
  }
]);

const _c = new THREE.Color();
function box(w, h, d, x, y, z, hex) {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(x, y, z);
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  _c.setHex(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Builds a detailed 1-draw-call Nigerian Motor Park with loading bays, parked Danfos/coaches & entry arch. */
export function buildMotorParkMesh(venue, kitMat) {
  const tarmac = 0x3b4048, canopy = 0x1b4d3e, yellow = 0xf2b705, white = 0xf4f6f8, black = 0x1a1e24, coachCol = venue.fleet === 'luxury-coach' ? 0xc62828 : venue.fleet === 'brt-danfo' ? 0x1565c0 : 0xf2b705;
  const parts = [
    // Paved garage apron + black-and-yellow striped perimeter curb
    box(46, 0.36, 32, 0, 0.18, 0, tarmac),
    box(46, 0.32, 0.45, 0, 0.42, 16, yellow),
    // Main loading terminal canopy & dispatch ticket office
    box(36, 0.55, 10, 0, 5.2, -9, canopy),
    ...[-14, -4, 4, 14].map((x) => box(0.55, 5.0, 0.55, x, 2.6, -9, yellow)),
    box(10, 3.6, 5.5, -14, 1.9, -11, white),
    box(10.4, 0.6, 5.8, -14, 3.9, -11, canopy),
    // Iconic Nigerian Motor Park entrance gantry arch
    box(1.2, 6.2, 1.2, -7.5, 3.1, 15.2, canopy),
    box(1.2, 6.2, 1.2, 7.5, 3.1, 15.2, canopy),
    box(17.2, 1.35, 1.4, 0, 6.3, 15.2, canopy),
    box(15.2, 0.48, 1.45, 0, 6.3, 15.2, yellow)
  ];
  // Parked loading buses (Danfos & interstate coaches lined up at the bays)
  for (let b = 0; b < 3; b++) {
    const bx = -8 + b * 9.5;
    const isCoach = venue.fleet === 'luxury-coach' || (venue.fleet === 'interstate' && b === 1);
    const len = isCoach ? 9.6 : 5.2;
    const h = isCoach ? 3.2 : 2.3;
    parts.push(box(2.5, h, len, bx, h * 0.5 + 0.55, 1.5, b === 0 ? yellow : coachCol));
    parts.push(box(2.56, 0.35, len + 0.05, bx, 1.3, 1.5, black));
    parts.push(box(2.58, 0.85, len * 0.78, bx, h * 0.68 + 0.4, 1.5, 0x1e3448));
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const mesh = new THREE.Mesh(merged, kitMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

let _lastCalloutAt = 0;
let _lastParkId = null;

/** Speaks the authentic Nigerian bus-park conductor destination callout (debounced, zero external audio files needed). */
export function playMotorParkCallout(venue, onToast) {
  if (!venue?.callout) return;
  const now = performance.now();
  if (venue.id === _lastParkId && (now - _lastCalloutAt) < 28000) return;
  if ((now - _lastCalloutAt) < 10000) return;
  _lastCalloutAt = now;
  _lastParkId = venue.id;
  onToast?.(venue.reply, 5.5);
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(venue.callout);
      u.rate = 1.18;
      u.pitch = 0.96;
      u.volume = 0.85;
      window.speechSynthesis.speak(u);
    }
  } catch {}
}
