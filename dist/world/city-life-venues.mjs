import { coastalVenue } from './coastal-stops.mjs';
import { buildIjagunCampus } from './ijagun-campus.mjs';
import { ABEOKUTA_ROUTE } from './abeokuta-route.mjs';
// Lagos Life & PH Life (Port Harcourt Life) — Authentic City Districts,
// Real-GPS Iconic Venues, and Authored 3D Landmark Hubs.
//
// Zero new materials: reuses getCachedToonMaterial(...) so materialCount stays <= 28.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getCachedToonMaterial, PALETTE, ENVIRONMENT_UNIFORMS } from '../core/renderer.mjs';
import { IJAGUN_DROP, latLngToLocal } from './geo.mjs';
import { NIGERIA_FUEL_STATIONS, buildFuelStationMesh } from './naija-fuel-stations.mjs';
import { NIGERIA_CIVIC_VENUES, buildCompoundMesh, buildHospitalMesh, buildSchoolMesh } from './naija-civic-kit.mjs';
import { LAGOS_SOCIAL_HUBS, buildFreedomParkMesh, buildIcmMallMesh, buildElegushiHubMesh } from './naija-social-hubs.mjs';
import { LAGOS_SKYLINE_TOWERS, buildNecomHouseMesh, buildAzuriTowersMesh, buildCivicTowersMesh, buildUnionBankMesh, buildEkoTower2Mesh, buildIkoyiGlassTowerMesh } from './lagos-skyline-towers.mjs';
import { LAGOS_CORRIDOR_VENUES, buildBlueLineViaductGroup, buildApapaPortMesh, buildKetuBrtMesh, buildYabaCorridorMesh, buildIddoParkMesh } from './lagos-corridor-landmarks.mjs';
import { NIGERIA_MOTOR_PARKS, buildMotorParkMesh, playMotorParkCallout } from './naija-motor-parks.mjs';

// Oshodi hero-zone kit: one vertex-coloured merged mesh per venue (1 draw call).
// paintKitGeo tints a part-geometry with its material colour so the whole kit
// renders through a single shared vertex-colour material (0 new materials).
const _kitCol = new THREE.Color();
function paintKitGeo(geo, mat) {
  _kitCol.setHex(mat && mat.color ? mat.color.getHex() : 0xffffff);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = _kitCol.r; arr[i * 3 + 1] = _kitCol.g; arr[i * 3 + 2] = _kitCol.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  return geo;
}
let _kitMat = null;
function getKitMat() {
  if (!_kitMat) {
    // World-space procedural PBR material for all authored Lagos landmarks:
    // adds weathered concrete micro-grain, glass curtain-wall mullions + sky reflection,
    // ground-contact AO, and warm glowing night windows with 0 extra draw calls & 0 new cached materials.
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.14
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uKitNight = ENVIRONMENT_UNIFORMS.uNight;
      shader.uniforms.uKitRain = ENVIRONMENT_UNIFORMS.uRain;
      shader.uniforms.uKitSnow = ENVIRONMENT_UNIFORMS.uSnow;
      shader.uniforms.uKitTime = ENVIRONMENT_UNIFORMS.uEnvTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vKitPos;\nvarying vec3 vKitNrm;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvKitPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvKitNrm = normalize(mat3(modelMatrix) * objectNormal);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uKitNight;\nuniform float uKitRain;\nuniform float uKitSnow;\nuniform float uKitTime;\nvarying vec3 vKitPos;\nvarying vec3 vKitNrm;\nfloat kitHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
        .replace('#include <dithering_fragment>', `
          // 1. Weathered architectural concrete / ribbed steel micro-grain
          float grain = kitHash(floor(vKitPos.xz * 1.4 + vKitPos.y * 0.9)) * 0.08 - 0.04;
          float panelLine = step(0.94, fract(vKitPos.y * 0.34)) * 0.07;
          gl_FragColor.rgb *= (1.0 + grain - panelLine);
          // 2. Ground-contact ambient occlusion so landmarks sit firmly planted
          if (abs(vKitNrm.y) < 0.5) {
            gl_FragColor.rgb *= mix(0.76, 1.0, smoothstep(0.0, 2.8, vKitPos.y));
          }
          // 3. Weather-reactive crystal-clear skyscraper glass reflection + blazing sun glare when looking up!
          vec3 kN = normalize(vNormal);
          vec3 kV = normalize(vViewPosition);
          float kFres = pow(1.0 - clamp(dot(kN, kV), 0.0, 1.0), 2.6);
          float isGlass = smoothstep(0.05, 0.14, gl_FragColor.b - gl_FragColor.r) * step(0.12, gl_FragColor.b) * step(abs(vKitNrm.y), 0.4);
          if (isGlass > 0.05) {
            vec2 mUv = fract(vec2((vKitPos.x + vKitPos.z) * 0.42, vKitPos.y * 0.32));
            float mullion = step(0.91, mUv.x) + step(0.89, mUv.y);
            // Weather-adaptive reflection sky color: sapphire sun -> stormy slate rain -> icy snow -> molten sunset
            vec3 skyRefl = vec3(0.46, 0.76, 0.98);
            skyRefl = mix(skyRefl, vec3(0.36, 0.44, 0.54), clamp(uKitRain, 0.0, 1.0));
            skyRefl = mix(skyRefl, vec3(0.82, 0.92, 1.0), clamp(uKitSnow, 0.0, 1.0));
            skyRefl = mix(skyRefl, vec3(1.0, 0.68, 0.34), clamp(uKitNight * 1.4, 0.0, 1.0));
            float sunGlare = pow(max(dot(reflect(-kV, kN), normalize(vec3(0.45, 0.72, 0.52))), 0.0), 36.0);
            float sunnyClear = (1.0 - clamp(uKitRain + uKitSnow * 0.7 + uKitNight, 0.0, 1.0));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, skyRefl, isGlass * clamp(0.24 + kFres * 0.62, 0.0, 0.78));
            gl_FragColor.rgb += vec3(1.0, 0.97, 0.88) * (sunGlare * isGlass * sunnyClear * 0.85);
            gl_FragColor.rgb *= (1.0 - clamp(mullion, 0.0, 1.0) * isGlass * 0.32);
          }
          // 4. Warm night interior window illumination on tall Lagos towers & landmarks
          if (uKitNight > 0.01 && abs(vKitNrm.y) < 0.35 && vKitPos.y > 4.0) {
            vec2 wc = vec2(floor((vKitPos.x + vKitPos.z) * 0.42), floor(vKitPos.y * 0.32));
            vec2 wu = fract(vec2((vKitPos.x + vKitPos.z) * 0.42, vKitPos.y * 0.32));
            float inW = step(0.18, wu.x) * step(wu.x, 0.82) * step(0.22, wu.y) * step(wu.y, 0.78);
            float r = kitHash(wc);
            float on = smoothstep(0.08 + r * 0.55, 0.22 + r * 0.55, uKitNight) * step(0.38, r);
            vec3 wCol = r > 0.82 ? vec3(0.78, 0.93, 1.0) : vec3(1.0, 0.82, 0.44);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, wCol, inW * on * (0.55 + 0.35 * isGlass));
          }
          #include <dithering_fragment>
        `);
    };
    _kitMat = mat;
  }
  return _kitMat;
}

export const LAGOS_LIFE_VENUES = Object.freeze([
  { id: 'third-mainland-bridge', city: 'lagos', name: 'Third Mainland Bridge', district: 'Lagos Lagoon · Adekunle', category: 'Landmark', lat: 6.4848, lng: 3.3962, style: 'billboard', reply: 'Cruising the iconic Third Mainland Bridge & Adekunle Interchange over Lagos Lagoon!' },
  { id: 'lekki-ikoyi-bridge', city: 'lagos', name: 'Lekki–Ikoyi Link Bridge', district: 'Ikoyi–Lekki Waterfront', category: 'Landmark', lat: 6.4450, lng: 3.4535, style: 'billboard', reply: 'Beneath the cable-stayed Y-pylon of Lekki-Ikoyi Link Bridge!' },
  { id: 'ikeja-city-mall', city: 'lagos', name: 'Ikeja City Mall (Shoprite)', district: 'Alausa · Ikeja', category: 'Shopping', lat: 6.6143, lng: 3.3582, style: 'hall', reply: 'Shopping, cinema & food court at Ikeja City Mall (ICM), Alausa!' },
  { id: 'allen-avenue-ikeja', city: 'lagos', name: 'Allen Avenue & Ikeja GRA', district: 'Ikeja Mainland', category: 'Business', lat: 6.6018, lng: 3.3515, style: 'tower', reply: 'Cruising Allen Avenue, banks, plazas & leafy Ikeja GRA!' },
  { id: 'alausa-secretariat', city: 'lagos', name: 'Alausa Secretariat', district: 'Ikeja · Lagos State HQ', category: 'Civic', lat: 6.6176, lng: 3.3571, style: 'dome', reply: 'Lagos State Government Secretariat & gardens at Alausa, Ikeja!' },
  { id: 'banana-island', city: 'lagos', name: 'Banana Island Estate', district: 'Ikoyi Luxury Estate', category: 'Estate', lat: 6.4655, lng: 3.4525, style: 'tower', reply: 'Waterfront mansions & private boulevard inside Banana Island, Ikoyi!' },
  { id: 'vgc-estate', city: 'lagos', name: 'Victoria Garden City (VGC)', district: 'Lekki-Epe Estate', category: 'Estate', lat: 6.4618, lng: 3.5558, style: 'park', reply: 'Tree-lined avenues & gated residences of Victoria Garden City (VGC)!' },
  { id: 'magodo-gra', city: 'lagos', name: 'Magodo GRA Phase 2', district: 'Shangisha · Mainland', category: 'Estate', lat: 6.6168, lng: 3.3812, style: 'park', reply: 'Hillside estates & clean paved streets of Magodo GRA Phase 2!' },
  { id: 'festac-town', city: 'lagos', name: 'Festac Town', district: 'Amuwo-Odofin', category: 'Estate', lat: 6.4664, lng: 3.2835, style: 'hall', reply: 'Historic FESTAC 77 avenues, plazas & festival heritage in Festac Town!' },
  { id: 'amala-shitta', city: 'lagos', name: 'Amala Shitta', district: 'Surulere (Mainland)', category: 'Food', lat: 6.4972, lng: 3.3568, style: 'canopy', reply: 'Hot amala, ewedu & gbegiri at Amala Shitta, Surulere — energy fully restored!' },
  { id: 'new-afrika-shrine', city: 'lagos', name: 'New Afrika Shrine', district: 'Ikeja (Mainland)', category: 'Nightlife', lat: 6.6184, lng: 3.3596, style: 'hall', reply: 'Afrobeat horns blasting at the New Afrika Shrine, Ikeja — Lagos never sleeps!' },
  { id: 'computer-village', city: 'lagos', name: 'Computer Village', district: 'Ikeja (Mainland)', category: 'Market', lat: 6.5947, lng: 3.3418, style: 'market', reply: 'Browsing phones, laptops & gadgets in Computer Village, Otigba Street!' },
  { id: 'cchub-yaba', city: 'lagos', name: 'CcHub (Co-Creation Hub)', district: 'Yaba (Mainland)', category: 'Tech', lat: 6.5095, lng: 3.3711, style: 'tower', reply: 'Shipping code & pitching startups at CcHub, Silicon Lagoon Yaba!' },
  { id: 'oga-sunday-viewing', city: 'lagos', name: 'Oga Sunday Viewing Centre', district: 'Surulere (Mainland)', category: 'Leisure', lat: 6.5025, lng: 3.3612, style: 'canopy', reply: 'Packed matchday crowd roaring at Oga Sunday Viewing Centre, Surulere!' },
  { id: 'balogun-market', city: 'lagos', name: 'Balogun Market', district: 'Lagos Island', category: 'Market', lat: 6.4549, lng: 3.3886, style: 'market', reply: 'Bustling fabrics, trade & hustle across Balogun Market, Lagos Island!' },
  { id: 'marina-towers', city: 'lagos', name: 'Marina Corporate Towers', district: 'Marina CBD (Island)', category: 'Work', lat: 6.4478, lng: 3.3942, style: 'tower', reply: 'High-rise finance & ocean views along Marina CBD!' },
  { id: 'lagos-central-mosque', city: 'lagos', name: 'Lagos Central Mosque', district: 'Lagos Island', category: 'Civic', lat: 6.4567, lng: 3.3897, style: 'dome', reply: 'Peaceful reflection beneath the golden domes of Lagos Central Mosque.' },
  { id: 'quilox-vi', city: 'lagos', name: 'Quilox Nightclub', district: 'Victoria Island', category: 'Nightlife', lat: 6.4316, lng: 3.4342, style: 'hall', reply: 'VIP lights & Afrobeats DJ set spinning at Quilox, Ozumba Mbadiwe VI!' },
  { id: 'eko-hotels', city: 'lagos', name: 'Eko Hotels & Suites', district: 'Victoria Island', category: 'Leisure', lat: 6.4258, lng: 3.4304, style: 'tower', reply: 'Oceanfront breeze & luxury skyline views at Eko Hotels & Suites, VI!' },
  { id: 'ifitness-ikoyi', city: 'lagos', name: 'i-Fitness & Ikoyi Golf Club', district: 'Ikoyi (Island)', category: 'Fitness', lat: 6.4518, lng: 3.4355, style: 'park', reply: 'Morning workout & green fairways at Ikoyi Club!' },
  { id: 'the-palms-lekki', city: 'lagos', name: 'The Palms Shopping Mall', district: 'Lekki (Island)', category: 'Shopping', lat: 6.4359, lng: 3.4513, style: 'hall', reply: 'Shopping, cinema & coffee runs at The Palms Mall, Lekki!' },
  { id: 'lekki-billboard-row', city: 'lagos', name: 'Lekki Billboard Row', district: 'Lekki Phase 1', category: 'Business', lat: 6.4426, lng: 3.4728, style: 'billboard', reply: 'Prime Lekki-Epe Expressway billboard corridor glowing over traffic!' },
  coastalVenue('elegushi-beach'),
  { id: 'landmark-beach', city: 'lagos', name: 'Landmark Beach', district: 'Victoria Island', category: 'Beach', lat: 6.4231, lng: 3.4438, style: 'beach', reply: 'Boardwalk cabanas, turquoise surf & jetski rides at Landmark Beach, VI!' },
  { id: 'oniru-beach', city: 'lagos', name: 'Oniru Private Beach', district: 'Victoria Island', category: 'Beach', lat: 6.4222, lng: 3.4575, style: 'beach', reply: 'Golden sand, palm shade & Atlantic breeze at Oniru Private Beach!' },
  coastalVenue('kuramo-beach'),
  coastalVenue('eko-atlantic-beach'),
  coastalVenue('tarkwa-bay'),
  coastalVenue('lekki-beach'),
  { id: 'atican-beach', city: 'lagos', name: 'Atican Beach', district: 'Ajah Waterfront', category: 'Beach', lat: 6.4328, lng: 3.5880, style: 'beach', reply: 'Clean white shoreline, ocean breeze & jetskis at Atican Beach, Ajah!' },
  { id: 'ilashe-beach', city: 'lagos', name: 'Ilashe Private Beach', district: 'Badagry Creek', category: 'Beach', lat: 6.4120, lng: 3.2980, style: 'beach', reply: 'Private palm-lined resort cove & lagoon cruises at Ilashe Beach!' },
  { id: 'oshodi-interchange', city: 'lagos', name: 'Oshodi Transport Interchange', district: 'Oshodi · Mainland', category: 'Transit', lat: 6.5538, lng: 3.3421, style: 'motor-park', reply: 'Danfos, BRT buses & the footbridge crowds of Oshodi Interchange — Lagos in full motion!' },
  { id: 'makoko-stilts', city: 'lagos', name: 'Makoko Stilt Village', district: 'Lagos Lagoon · Makoko', category: 'Waterfront', lat: 6.4985, lng: 3.3919, style: 'stilt', reply: 'Canoes gliding between timber stilts — the floating fishing community of Makoko!' },
  { id: 'epe-fish-market', city: 'lagos', name: 'Oluwo Fish Market', district: 'Epe Lagoon', category: 'Market', lat: 6.5800, lng: 3.9950, style: 'market', reply: 'Fresh croaker, tilapia & smoked fish straight off the Epe Lagoon boats!' },
  { id: 'badagry-heritage', city: 'lagos', name: 'Badagry Heritage Museum', district: 'Badagry Coast', category: 'Civic', lat: 6.4155, lng: 2.8810, style: 'dome', reply: 'Stories of the Point of No Return at the Badagry Heritage Museum.' },
  { id: 'ikorodu-garage', city: 'lagos', name: 'Ikorodu Garage Roundabout', district: 'Ikorodu · Mainland', category: 'Transit', lat: 6.6150, lng: 3.5050, style: 'motor-park', reply: 'Buses loading for Ketu, Ojota & the Island at Ikorodu Garage!' },
  { id: 'ojota-motor-park', city: 'lagos', name: 'Ojota Motor Park', district: 'Ojota & Ketu', category: 'Transit', lat: 6.5875, lng: 3.3790, style: 'motor-park', reply: 'Yellow danfos & interstate coaches humming at Ojota Motor Park!' },
  { id: 'festac-gate', city: 'lagos', name: 'Festac Gate & First Avenue', district: 'Amuwo-Odofin', category: 'Landmark', lat: 6.4690, lng: 3.2870, style: 'billboard', reply: 'Through the iconic FESTAC 77 gate into the festival town avenues!' },
  { id: 'tejuosho-yaba', city: 'lagos', name: 'Tejuosho Market', district: 'Yaba · Mainland', category: 'Market', lat: 6.5070, lng: 3.3690, style: 'market', reply: 'Fabrics, food & four floors of trade at Tejuosho Market, Yaba!' },
  { id: 'teslim-balogun', city: 'lagos', name: 'Teslim Balogun Stadium', district: 'Surulere · Mainland', category: 'Leisure', lat: 6.4960, lng: 3.3600, style: 'stadium', reply: 'Matchday roar at Teslim Balogun Stadium bowl!' },
  { id: 'oworonshoki-end', city: 'lagos', name: 'Oworonshoki Expressway End', district: 'Third Mainland · Oworonshoki', category: 'Landmark', lat: 6.5466, lng: 3.3978, style: 'billboard', reply: 'End of the 11.8 km Third Mainland run — Oworonshoki meets the expressway!' },
  { id: 'mma-airport', city: 'lagos', name: 'Murtala Muhammed Airport', district: 'Ikeja Transit Hub', category: 'Transit', lat: 6.5774, lng: 3.3212, style: 'airport', reply: 'Cleared for takeoff! Open Phone (N) to hop straight to Port Harcourt Airport.' },
  { id: 'ikeja-gra-allen', city: 'lagos', name: 'Ikeja GRA & Allen Avenue', district: 'Ikeja GRA', category: 'Business', lat: 6.6018, lng: 3.3515, style: 'ikeja-gra', reply: 'Banks, plazas and leafy avenues of Ikeja GRA and Allen Avenue!' },
  { id: 'ikeja-under-bridge', city: 'lagos', name: 'Ikeja Under Bridge', district: 'Ikeja', category: 'Transit', lat: 6.5965, lng: 3.3435, style: 'motor-park', reply: 'Danfos loading under Ikeja bridge - Computer Village just ahead!' },
  { id: 'surulere-shitta', city: 'lagos', name: 'Surulere & Adeniran Ogunsanya', district: 'Surulere', category: 'Market', lat: 6.4972, lng: 3.3568, style: 'market', reply: 'Amala joints, malls and the Teslim Balogun roar in Surulere!' },
  { id: 'yaba-tejuosho', city: 'lagos', name: 'Yaba & Tejuosho Market', district: 'Yaba', category: 'Market', lat: 6.5070, lng: 3.3690, style: 'market', reply: 'Fabrics and four floors of trade at Tejuosho, Yaba!' },
  { id: 'lekki-phase1', city: 'lagos', name: 'Lekki Phase 1 & Admiralty', district: 'Lekki', category: 'Estate', lat: 6.4359, lng: 3.4513, style: 'luxury', reply: 'Gated terraces, Admiralty Way lounges and Lekki luxury!' },
  { id: 'ikoyi-banana', city: 'lagos', name: 'Ikoyi & Banana Island', district: 'Ikoyi', category: 'Estate', lat: 6.4655, lng: 3.4525, style: 'luxury', reply: 'Waterfront mansions and private boulevards of Banana Island!' },
  { id: 'vi-eko', city: 'lagos', name: 'Victoria Island & Eko Atlantic', district: 'Victoria Island', category: 'Business', lat: 6.4281, lng: 3.4219, style: 'tower', reply: 'Glass towers, Eko Atlantic skyline and VI nightlife!' },
  { id: 'unilag-akoka', city: 'lagos', name: 'UNILAG Akoka Campus', district: 'Akoka · Mainland', category: 'Campus', lat: 6.5158, lng: 3.3892, style: 'campus', reply: 'Welcome to UNILAG Akoka — Jaja, Moremi, Eni Njoku halls, the Senate House dome and the lagoon-front library!' },
  { id: 'lasu-ojo', city: 'lagos', name: 'LASU Ojo Main Campus', district: 'Ojo · Mainland', category: 'Campus', lat: 6.4641, lng: 3.2033, style: 'campus', reply: 'LASU Ojo — faculties row, hostels and the main auditorium. We are LASU, we are proud!' },
  { id: 'yabatech-yaba', city: 'lagos', name: 'YabaTech Campus', district: 'Yaba · Mainland', category: 'Campus', lat: 6.5095, lng: 3.3750, style: 'campus', reply: 'Yaba College of Technology — workshops, hostels and the historic clock tower!' },
  { id: 'laspotech-ikorodu', city: 'lagos', name: 'LASPOTECH Ikorodu', district: 'Ikorodu · Mainland', category: 'Campus', lat: 6.6160, lng: 3.5080, style: 'campus', reply: 'Lagos State Polytechnic Ikorodu — ND/HND blocks and the sports complex!' },
  { id: 'pau-lekki', city: 'lagos', name: 'Pan-Atlantic University', district: 'Lekki · Island', category: 'Campus', lat: 6.4766, lng: 3.6090, style: 'campus', reply: 'Pan-Atlantic University Lekki — lakeside LBS, hostels and the chapel dome!' },
  { id: 'caleb-imota', city: 'lagos', name: 'Caleb University Imota', district: 'Ikorodu · Mainland', category: 'Campus', lat: 6.6480, lng: 3.5030, style: 'campus', reply: 'Caleb University Imota — faith-based campus with the multipurpose hall!' },
  { id: 'covenant-ota', city: 'ogun', name: 'Covenant University Ota', district: 'Ota · Ogun State', category: 'Campus', lat: 6.6718, lng: 3.1580, style: 'campus', reply: 'Covenant University Canaanland — the glass chapel, hostels and the CUCR dome!' },
  { id: 'bells-ota', city: 'ogun', name: 'Bells University Ota', district: 'Ota · Ogun State', category: 'Campus', lat: 6.6860, lng: 3.1680, style: 'campus', reply: 'Bells University of Technology Ota — engineering blocks and studios!' },
  { id: 'babcock-ilishan', city: 'ogun', name: 'Babcock University Ilishan', district: 'Ilishan-Remo · Ogun State', category: 'Campus', lat: 6.8940, lng: 3.7170, style: 'campus', reply: 'Babcock University Ilishan-Remo — stadium, hostels and the seminary bell tower!' },
  { id: 'oou-ago-iwoye', city: 'ogun', name: 'OOU Ago-Iwoye', district: 'Ago-Iwoye · Ogun State', category: 'Campus', lat: 6.9480, lng: 3.9170, style: 'campus', reply: 'Olabisi Onabanjo University Ago-Iwoye — permanent site faculties and hostels!' },
  { id: 'funaab-alabata', city: 'ogun', name: 'FUNAAB Alabata', district: 'Abeokuta · Ogun State', category: 'Campus', lat: 7.2280, lng: 3.4320, style: 'campus', reply: 'Federal University of Agriculture Abeokuta — farm fields, Senate building and hostels!' },
  { id: 'tasued-ijebuode', city: 'ogun', name: 'TASUED Ijagun', district: 'Ijebu-Ode · Ogun State', category: 'Campus', lat: 6.8410, lng: 3.9170, style: 'campus', reply: 'Tai Solarin University of Education Ijagun — colleges row and the education stadium!' },
  { id: 'mapoly-abeokuta', city: 'ogun', name: 'MAPOLY Ojere', district: 'Abeokuta · Ogun State', category: 'Campus', lat: 7.1470, lng: 3.3610, style: 'campus', reply: 'Moshood Abiola Polytechnic Ojere — ND/HND blocks and the Ojere stadium!' },
  { id: 'sango-ota-hub', city: 'ogun', name: 'Sango-Ota Industrial Hub', district: 'Ota · Ogun State', category: 'Market', lat: 6.6880, lng: 3.2330, style: 'market', reply: 'Sango-Ota factories, toll gate traffic and the Joju market bustle!' },
  { id: 'ijebuode-hub', city: 'ogun', name: 'Ijebu-Ode Market & Awujale Palace', district: 'Ijebu-Ode · Ogun State', category: 'Civic', lat: 6.8250, lng: 3.9170, style: 'dome', reply: 'Ijebu-Ode — Ita Osu market, Ojude Oba parade ground and the Awujale palace!' },
  { id: 'sagamu-hub', city: 'ogun', name: 'Sagamu & Remo Markets', district: 'Sagamu · Ogun State', category: 'Market', lat: 6.8450, lng: 3.6450, style: 'market', reply: 'Sagamu kola-nut trade and the Remo township stadium!' },
  { id: 'mowe-ibafo-hub', city: 'ogun', name: 'Mowe-Ibafo Corridor', district: 'Lagos-Ibadan Express · Ogun', category: 'Transit', lat: 6.7950, lng: 3.4350, style: 'motor-park', reply: 'Mowe-Ibafo corridor — Redemption Camp traffic and long danfo queues!' },
  { id: 'kano-kurmi', city: 'kano', name: 'Kurmi Market & Emir Palace', district: 'Kano Old City', category: 'Market', lat: 12.0022, lng: 8.5169, style: 'kano-market', reply: 'Kurmi dye pits, grains and the great Kano walls!' },
  { id: 'kano-dawanau', city: 'kano', name: 'Dawanau Grain Market', district: 'Kano', category: 'Market', lat: 12.0450, lng: 8.4450, style: 'market', reply: 'Grain pyramids of Dawanau, Kano!' },
  { id: 'abuja-eagle', city: 'abuja', name: 'Eagle Square & CBD', district: 'Central Abuja', category: 'Civic', lat: 9.0580, lng: 7.4890, style: 'abuja-civic', reply: 'Eagle Square parades and the CBD towers of Abuja!' },
  { id: 'abuja-aso', city: 'abuja', name: 'Aso Rock & National Assembly', district: 'Three Arms Zone', category: 'Civic', lat: 9.0833, lng: 7.5361, style: 'dome', reply: 'Aso Rock watching over the Three Arms Zone!' },
  { id: 'enugu-coal', city: 'enugu', name: 'Enugu GRA & Polo Park', district: 'Enugu', category: 'Shopping', lat: 6.4584, lng: 7.4951, style: 'hall', reply: 'Coal City hills and Polo Park shopping, Enugu!' },
  { id: 'ibadan-cocoa', city: 'oyo', name: 'Cocoa House & Dugbe', district: 'Ibadan', category: 'Business', lat: 7.38786, lng: 3.87926, style: 'landmark', reply: 'The first skyscraper - Cocoa House, Ibadan!' },
  { ...ABEOKUTA_ROUTE, city: 'ogun', district: 'Itoku Adire Market', category: 'Market', style: 'adire', reply: 'Itoku traders display indigo adire cloth. Follow the trail onward to the Olumo Rock lookout.' },
  { id: 'abeokuta-olumo', city: 'ogun', name: 'Kuto Market', district: 'Abeokuta', category: 'Market', lat: 7.13918, lng: 3.35038, style: 'market', reply: 'Food traders and produce stalls at Kuto Market, Abeokuta.' },
  { id: 'benin-ring', city: 'edo', name: 'Ring Road & Oba Palace', district: 'Benin City', category: 'Civic', lat: 6.3328, lng: 5.6222, style: 'dome', reply: 'Bronze heritage at Oba Palace!' },
  { id: 'calabar-tinapa', city: 'cross-river', name: 'Tinapa & Marina Resort', district: 'Calabar', category: 'Beach', lat: 4.9615, lng: 8.3165, style: 'beach', reply: 'Carnival city waterfront at Tinapa!' },
  { id: 'owerri-concord', city: 'imo', name: 'Heroes Square & Concord', district: 'Owerri', category: 'Leisure', lat: 5.4836, lng: 7.0333, style: 'hall', reply: 'Hospitality capital boulevards of New Owerri!' },
  { id: 'aba-ariaria2', city: 'abia', name: 'Ariaria International Market', district: 'Aba', category: 'Market', lat: 5.1066, lng: 7.3667, style: 'market', reply: 'Made-in-Nigeria craft across Ariaria, Aba!' },
  { id: 'jos-terminus', city: 'plateau', name: 'Terminus & Rayfield', district: 'Jos', category: 'Market', lat: 9.9285, lng: 8.8921, style: 'market', reply: 'Cool highland breeze over Terminus market, Jos!' },
  { id: 'kaduna-crocodile', city: 'kaduna', name: 'Gamji Park & Barnawa', district: 'Kaduna', category: 'Leisure', lat: 10.5105, lng: 7.4165, style: 'park', reply: 'River Kaduna parklands and Barnawa avenues!' },
  { id: 'maiduguri-shehu', city: 'borno', name: 'Shehu Palace & Monday Market', district: 'Maiduguri', category: 'Market', lat: 11.8311, lng: 13.1510, style: 'market', reply: 'Shehu Palace and the great Monday Market!' },
  { id: 'sokoto-waziri', city: 'sokoto', name: 'Sultan Palace & Waziri Junaidu', district: 'Sokoto', category: 'Civic', lat: 13.0622, lng: 5.2339, style: 'dome', reply: 'Seat of the Caliphate - historic Sokoto!' },
  { id: 'ilorin-emir2', city: 'kwara', name: 'Emir Palace & Post Office', district: 'Ilorin', category: 'Civic', lat: 8.4966, lng: 4.5421, style: 'dome', reply: 'Harmony State heritage in Ilorin!' },
  { id: 'onitsha-main', city: 'anambra', name: 'Onitsha Main Market', district: 'Onitsha', category: 'Market', lat: 6.1560, lng: 6.7840, style: 'market', reply: 'The biggest market - Onitsha Main Market!' },
  { id: 'warri-effurun2', city: 'delta', name: 'Effurun Roundabout & DSC', district: 'Warri', category: 'Business', lat: 5.5544, lng: 5.7932, style: 'tower', reply: 'Oil City energy at Effurun roundabout!' },
  { id: 'akure-alagbaka', city: 'ondo', name: 'Alagbaka & Idanre Hills', district: 'Akure', category: 'Leisure', lat: 7.2571, lng: 5.2058, style: 'park', reply: 'Government avenues and Idanre Hills views, Akure!' },
  { id: 'ado-ekiti2', city: 'ekiti', name: 'Fajuyi Park & Ado Hills', district: 'Ado-Ekiti', category: 'Leisure', lat: 7.6211, lng: 5.2214, style: 'park', reply: 'Fountain city parks of Ado-Ekiti!' },
  { id: 'yenagoa-oxbow', city: 'bayelsa', name: 'Ox-Bow Lake & Peace Park', district: 'Yenagoa', category: 'Beach', lat: 4.9267, lng: 6.2676, style: 'beach', reply: 'Creek-city calm at Ox-Bow Lake, Yenagoa!' },
  { id: 'uyo-ibom', city: 'akwa', name: 'Ibom Plaza', district: 'Uyo', category: 'Landmark', lat: 5.0450, lng: 7.9350, style: 'park', reply: 'An urban plaza in central Uyo.' },
  { id: 'bauchi-yankari', city: 'bauchi', name: 'Yankari Gate & Emir Palace', district: 'Bauchi', category: 'Leisure', lat: 10.3158, lng: 9.8442, style: 'park', reply: 'Safari gateway and palace heritage of Bauchi!' },
  { id: 'yola-jimeta', city: 'adamawa', name: 'Jimeta Market & Benue Bridge', district: 'Yola', category: 'Market', lat: 9.2035, lng: 12.4954, style: 'market', reply: 'Riverfront trade at Jimeta market, Yola!' },
  { id: 'gombe-pantami', city: 'gombe', name: 'Pantami Stadium & Emir Palace', district: 'Gombe', category: 'Civic', lat: 10.2897, lng: 11.1673, style: 'dome', reply: 'Jewel in the Savannah - Gombe!' },
  { id: 'kastina-gobarau', city: 'katsina', name: 'Gobarau Minaret & Emir Palace', district: 'Katsina', category: 'Civic', lat: 12.9908, lng: 7.6018, style: 'dome', reply: 'Ancient Gobarau minaret over Katsina!' },
  { id: 'minna-gurara', city: 'niger', name: 'Minna & Gurara Falls Road', district: 'Minna', category: 'Leisure', lat: 9.6139, lng: 6.5569, style: 'park', reply: 'Power State avenues toward Gurara Falls!' },
  { id: 'lafia-emu', city: 'nasarawa', name: 'Lafia Modern Market', district: 'Lafia', category: 'Market', lat: 8.4939, lng: 8.5153, style: 'market', reply: 'Solid minerals trade at Lafia modern market!' },
  { id: 'dutse-rock', city: 'jigawa', name: 'Dutse Rock & Emir Palace', district: 'Dutse', category: 'Civic', lat: 11.7562, lng: 9.3389, style: 'dome', reply: 'Rock city heritage of Dutse!' },
  { id: 'jalingo-mambilla', city: 'taraba', name: 'Jalingo Market & Mambilla Gate', district: 'Jalingo', category: 'Market', lat: 8.8937, lng: 11.3596, style: 'market', reply: 'Highland gateway trade at Jalingo!' },
  { id: 'damaturu-potiskum', city: 'yobe', name: 'Damaturu Market & Potiskum Road', district: 'Damaturu', category: 'Market', lat: 11.7470, lng: 11.9608, style: 'market', reply: 'Sahel trade hub of Damaturu!' },
  { id: 'gusau-tudun', city: 'zamfara', name: 'Tudun Wada & Gusau Market', district: 'Gusau', category: 'Market', lat: 12.1628, lng: 6.6614, style: 'market', reply: 'Farming city bustle of Gusau!' },
  { id: 'lokoja-confluence2', city: 'kogi', name: 'Confluence Beach & Mount Patti', district: 'Lokoja', category: 'Beach', lat: 7.8023, lng: 6.7333, style: 'beach', reply: 'Where Niger meets Benue - Lokoja confluence!' },
  { id: 'makurdi-wurukum', city: 'benue', name: 'Wurukum Market & Benue Bridge', district: 'Makurdi', category: 'Market', lat: 7.7345, lng: 8.5340, style: 'market', reply: 'Food basket trade at Wurukum, Makurdi!' },
  { id: 'abakaliki-centenary', city: 'ebonyi', name: 'Centenary City & Salt Market', district: 'Abakaliki', category: 'Market', lat: 6.3249, lng: 8.1137, style: 'market', reply: 'Salt of the nation - Abakaliki centenary city!' },
  { id: 'ajah-sangotedo', city: 'lagos', name: 'Ajah & Sangotedo', district: 'Ajah', category: 'Market', lat: 6.4550, lng: 3.5850, style: 'market', reply: 'Sprawling Ajah markets and estates down the Lekki-Epe express!' },
  { id: 'surulere-stadium', city: 'lagos', name: 'Teslim Balogun Stadium', district: 'Surulere', category: 'Leisure', lat: 6.4998, lng: 3.3560, style: 'park', reply: 'Matchday roar at Teslim Balogun Stadium, Surulere!' },
{ id: 'tbs-racecourse', city: 'lagos', name: 'TBS Memorial Arches', district: 'Lagos Island', category: 'Landmark', lat: 6.4485, lng: 3.4015, style: 'arches', reply: 'White memorial arches and clock tower of Tafawa Balewa Square!' },
{ id: 'cms-marina-wrap', city: 'lagos', name: 'CMS Marina Trophy Towers', district: 'Marina Waterfront', category: 'Landmark', lat: 6.4458, lng: 3.3910, style: 'trophy-towers', reply: 'Twin waterfront towers wrapped in the giant gold trophy banner!' },
{ id: 'obalende-ferry', city: 'lagos', name: 'CMS Ferry Terminal', district: 'Marina Waterfront', category: 'Waterfront', lat: 6.4442, lng: 3.3925, style: 'ferry', reply: 'Yellow lagoon ferries loading at the CMS terminal!' },
{ id: 'agege-motor-flyover', city: 'lagos', name: 'Agege Motor Rd Flyover', district: 'Mushin Mainland', category: 'Transit', lat: 6.5410, lng: 3.3310, style: 'flyover', reply: 'Danfos streaming over the Agege Motor Road flyover!' },
{ id: 'maryland-gateway', city: 'lagos', name: 'Maryland Gateway Roundabout', district: 'Ikeja Mainland', category: 'Landmark', lat: 6.5570, lng: 3.3660, style: 'gateway', reply: 'Gateway sculptures around the Maryland roundabout!' },
  { id: 'yaba-market', city: 'lagos', name: 'Yaba Market & UNILAG Gate', district: 'Yaba', category: 'Market', lat: 6.5100, lng: 3.3710, style: 'market', reply: 'Student hustle and fabric rows at Yaba market!' },
  { id: 'lekki-conservation', city: 'lagos', name: 'Lekki Conservation Centre', district: 'Lekki', category: 'Leisure', lat: 6.4412, lng: 3.5353, style: 'park', reply: 'Canopy walkway high above Lekki mangroves!' },
  { id: 'ikoyi-club', city: 'lagos', name: 'Ikoyi Club & Golf Course', district: 'Ikoyi', category: 'Leisure', lat: 6.4490, lng: 3.4290, style: 'park', reply: 'Fairways and old-money calm at Ikoyi Club!' },
  { id: 'vi-landmark', city: 'lagos', name: 'Landmark Centre & Hard Rock', district: 'Victoria Island', category: 'Business', lat: 6.4230, lng: 3.4450, style: 'tower', reply: 'Events and ocean breeze at Landmark Centre, VI!' }
]);

export const STATE_HOTSPOT_VENUES = Object.freeze([
  { id: 'gwarinpa-estate-abuja', city: 'abuja', name: 'Gwarinpa Estate', district: 'Abuja FCT', category: 'Estate', lat: 9.1086, lng: 7.4042, style: 'hall', reply: 'West Africa\'s largest housing estate — wide avenues of Gwarinpa, Abuja!' },
  { id: 'wuse2-abuja', city: 'abuja', name: 'Wuse II & Aminu Kano', district: 'Abuja FCT', category: 'Shopping', lat: 9.0764, lng: 7.4760, style: 'tower', reply: 'Cafes, boutiques & nightspots along Aminu Kano Crescent, Wuse II!' },
  { id: 'jabi-lake-abuja', city: 'abuja', name: 'Jabi Lake & Mall', district: 'Abuja FCT', category: 'Beach', lat: 9.0765, lng: 7.4252, style: 'beach', reply: 'Lakefront boats, jetskis & sunset boardwalk at Jabi Lake, Abuja!' },
  { id: 'millennium-park-abuja', city: 'abuja', name: 'Millennium Park', district: 'Maitama · Abuja FCT', category: 'Leisure', lat: 9.0715, lng: 7.4988, style: 'park', reply: 'Lush green gardens & fountains at Millennium Park, Maitama!' },
  { id: 'kano-emir-palace', city: 'kano', name: 'Gidan Rumfa (Emir Palace)', district: 'Kano State', category: 'Civic', lat: 11.9958, lng: 8.5167, style: 'dome', reply: 'Historic Hausa mud-brick arches at the Emir of Kano Palace!' },
  { id: 'olumo-rock-abeokuta', city: 'ogun', name: 'Olumo Rock', district: 'Abeokuta · Ogun State', category: 'Leisure', lat: 7.1672, lng: 3.3426, style: 'landmark', reply: 'Panoramic granite views across Abeokuta from Olumo Rock!' },
  { id: 'cocoa-house-ibadan', city: 'oyo', name: 'Cocoa House', district: 'Ibadan · Oyo State', category: 'Business', lat: 7.38786, lng: 3.87926, style: 'landmark', reply: 'West Africa\'s iconic first skyscraper — Cocoa House, Ibadan!' },
  { id: 'second-niger-bridge', city: 'anambra', name: 'Second Niger Bridge', district: 'Onitsha · Anambra / Delta', category: 'Landmark', lat: 6.1312, lng: 6.7625, style: 'nig-bridge', reply: 'Crossing the majestic Second Niger Bridge linking Anambra and Delta!' },
  coastalVenue('ibeno-beach-akwa'),
  coastalVenue('finima-beach'),
  { id: 'calabar-marina', city: 'cross-river', name: 'Calabar Marina & Tinapa', district: 'Cross River State', category: 'Beach', lat: 4.9615, lng: 8.3165, style: 'beach', reply: 'Riverfront boardwalk, boats & carnival breeze at Calabar Marina!' },
  { id: 'polo-park-enugu', city: 'enugu', name: 'Polo Park & Enugu GRA', district: 'Enugu State', category: 'Shopping', lat: 6.4584, lng: 7.4951, style: 'hall', reply: 'Vibrant Coal City shopping & hillside views at Polo Park, Enugu!' },
  { id: 'benin-ring-road', city: 'edo', name: 'Oba Palace & Ring Road', district: 'Benin City · Edo State', category: 'Civic', lat: 6.3328, lng: 5.6222, style: 'dome', reply: 'Royal Benin bronze heritage at King\'s Square & Oba Palace!' },
  { id: 'kaduna-gamji', city: 'kaduna', name: 'Gamji Gate & Barnawa GRA', district: 'Kaduna State', category: 'Leisure', lat: 10.5105, lng: 7.4165, style: 'park', reply: 'River Kaduna parklands & vibrant city avenues of Kaduna!' },
  { id: 'jos-wildlife', city: 'plateau', name: 'Jos Plateau & Rayfield', district: 'Jos · Plateau State', category: 'Leisure', lat: 9.8965, lng: 8.8583, style: 'park', reply: 'Cool highland breeze & granite formations of Jos, Home of Peace!' },
  { id: 'owerri-heroes', city: 'imo', name: 'Heroes Square & New Owerri', district: 'Imo State', category: 'Leisure', lat: 5.4836, lng: 7.0333, style: 'hall', reply: 'Hospitality capital — boulevards & nightlife of New Owerri!' },
  { id: 'warri-effurun', city: 'delta', name: 'Warri & Effurun GRA', district: 'Delta State', category: 'Business', lat: 5.5544, lng: 5.7932, style: 'tower', reply: 'Oil City energy, river creeks & bustling roads of Warri!' },
  { id: 'ilorin-emir', city: 'kwara', name: 'Ilorin Emir Palace & GRA', district: 'Kwara State', category: 'Civic', lat: 8.4966, lng: 4.5421, style: 'dome', reply: 'Harmony State heritage & modern avenues in Ilorin!' },
  { id: 'sokoto-sultan', city: 'sokoto', name: 'Sultan Palace & Caliphate Square', district: 'Sokoto State', category: 'Civic', lat: 13.0622, lng: 5.2339, style: 'dome', reply: 'Seat of the Caliphate — historic northern architecture of Sokoto!' },
  { id: 'maiduguri-shehu', city: 'borno', name: 'Shehu Palace & Maiduguri Hub', district: 'Borno State', category: 'Civic', lat: 11.8311, lng: 13.1510, style: 'dome', reply: 'Home of Peace — wide tree-lined avenues of Maiduguri!' },
  { id: 'lokoja-confluence', city: 'kogi', name: 'Niger-Benue Confluence', district: 'Lokoja · Kogi State', category: 'Beach', lat: 7.8023, lng: 6.7333, style: 'beach', reply: 'Where the great Rivers Niger and Benue meet at Lokoja!' },
  { id: 'makurdi-benue', city: 'benue', name: 'Makurdi River Benue Bridge', district: 'Benue State', category: 'Landmark', lat: 7.7345, lng: 8.5340, style: 'billboard', reply: 'Food Basket of the Nation — sweeping views over River Benue!' },
  { id: 'akure-idanre', city: 'ondo', name: 'Akure Alagbaka & Idanre', district: 'Ondo State', category: 'Leisure', lat: 7.2571, lng: 5.2058, style: 'pleasure-park', reply: 'Sunshine State capital & majestic hills of Ondo!' },
  { id: 'osogbo-grove', city: 'osun', name: 'Osun-Osogbo Sacred Grove', district: 'Osogbo, Osun State', category: 'Heritage', lat: 7.75556, lng: 4.55222, style: 'grove', reply: 'A sacred forest along the Osun River, with shrines, paths and works of New Sacred Art.' },
  { id: 'ado-ekiti', city: 'ekiti', name: 'Ado-Ekiti Civic Centre', district: 'Ekiti State', category: 'Civic', lat: 7.6211, lng: 5.2214, style: 'hall', reply: 'Fountain of Knowledge — rolling green hills of Ado-Ekiti!' },
  { id: 'aba-ariaria', city: 'abia', name: 'Aba & Umuahia Hub', district: 'Abia State', category: 'Market', lat: 5.1066, lng: 7.3667, style: 'market', reply: 'Made-in-Nigeria craftsmanship & bustling commerce in Abia!' },
  { id: 'abakaliki-ebonyi', city: 'ebonyi', name: 'Abakaliki Centenary City', district: 'Ebonyi State', category: 'Civic', lat: 6.3249, lng: 8.1137, style: 'tower', reply: 'Salt of the Nation — modern flyovers & malls of Abakaliki!' },
  { id: 'yenagoa-bayelsa', city: 'bayelsa', name: 'Yenagoa Ox-Bow Lake', district: 'Bayelsa State', category: 'Beach', lat: 4.9267, lng: 6.2676, style: 'beach', reply: 'Glory of All Lands — serene Ox-Bow Lake waterfront in Yenagoa!' },
  { id: 'bauchi-yankari', city: 'bauchi', name: 'Bauchi & Yankari Reserve', district: 'Bauchi State', category: 'Leisure', lat: 10.3158, lng: 9.8442, style: 'park', reply: 'Pearl of Tourism — warm springs & savanna wildlife of Bauchi!' },
  { id: 'yola-adamawa', city: 'adamawa', name: 'Yola & Jimeta Riverfront', district: 'Adamawa State', category: 'Civic', lat: 9.2035, lng: 12.4954, style: 'dome', reply: 'Land of Beauty — Benue valley vistas of Yola!' },
  { id: 'gombe-hub', city: 'gombe', name: 'Gombe Jewel Square', district: 'Gombe State', category: 'Civic', lat: 10.2897, lng: 11.1673, style: 'hall', reply: 'Jewel in the Savannah — sunlit boulevards of Gombe!' },
  { id: 'katsina-hub', city: 'katsina', name: 'Katsina Emirate & Gobarau', district: 'Katsina State', category: 'Civic', lat: 12.9908, lng: 7.6018, style: 'dome', reply: 'Historic Gobarau Minaret & northern heritage of Katsina!' },
  { id: 'minna-niger', city: 'niger', name: 'Minna & Gurara Falls Hub', district: 'Niger State', category: 'Leisure', lat: 9.6139, lng: 6.5569, style: 'park', reply: 'Power State — wide vistas from Minna to Zuma Rock!' },
  { id: 'lafia-nasarawa', city: 'nasarawa', name: 'Lafia City Hub', district: 'Nasarawa State', category: 'Civic', lat: 8.4939, lng: 8.5153, style: 'hall', reply: 'Home of Solid Minerals — gateway hills of Nasarawa!' },
  { id: 'kebbi-argungu', city: 'kebbi', name: 'Argungu Fishing Festival', district: 'Matan Fada, Kebbi State', category: 'Heritage', lat: 12.7574, lng: 4.5102, style: 'festival-bank', reply: 'At the Matan Fada River, fishers compete for the largest catch using hand nets and calabashes.' },
  { id: 'dutse-jigawa', city: 'jigawa', name: 'Dutse Rock City', district: 'Jigawa State', category: 'Civic', lat: 11.7562, lng: 9.3389, style: 'pleasure-park', reply: 'The New World — granite outcrops & clean avenues of Dutse!' },
  { id: 'jalingo-taraba', city: 'taraba', name: 'Jalingo & Mambilla Gateway', district: 'Taraba State', category: 'Leisure', lat: 8.8937, lng: 11.3596, style: 'park', reply: 'Nature\'s Gift to the Nation — lush highlands of Taraba!' },
  { id: 'damaturu-yobe', city: 'yobe', name: 'Damaturu Sahel Square', district: 'Yobe State', category: 'Civic', lat: 11.7470, lng: 11.9608, style: 'dome', reply: 'Pride of the Sahel — sunlit plains of Damaturu, Yobe!' },
  { id: 'gusau-zamfara', city: 'zamfara', name: 'Gusau City Centre', district: 'Zamfara State', category: 'Civic', lat: 12.1628, lng: 6.6614, style: 'hall', reply: 'Farming is Our Pride — northern crossroads of Gusau!' }
]);

export const PH_LIFE_VENUES = Object.freeze([
  { id: 'ph-pleasure-park', city: 'ph', name: 'Port Harcourt Pleasure Park', district: 'Rumuola / Aba Road', category: 'Leisure', lat: 4.8327, lng: 7.0185, style: 'pleasure-park', reply: 'Climbing tower, lake pedal boats & Kada Cinema at PH Pleasure Park!' },
  { id: 'mama-ibiba-bole', city: 'ph', name: "Mama Ibiba's Bole Spot", district: 'Rumuokoro', category: 'Food', lat: 4.8672, lng: 6.9992, style: 'canopy', reply: 'Smoky roasted plantain (Bole), grilled fish & pepper sauce at Rumuokoro!' },
  { id: 'mile-one-market', city: 'ph', name: 'Mile One Market & Flyover', district: 'Diobu / Mile 1', category: 'Market', lat: 4.7918, lng: 6.9996, style: 'market', reply: 'Vibrant trading stalls beneath the iconic Mile One Flyover, Diobu!' },
  { id: 'garrison-flyover', city: 'ph', name: 'Garrison Junction & Flyover', district: 'Garrison / Aba Rd', category: 'Transit', lat: 4.8058, lng: 7.0079, style: 'billboard', reply: 'Heart of Aba Road — Garrison Flyover connecting Old Township to GRA!' },
  { id: 'playhouse-gra', city: 'ph', name: 'Playhouse (King Perekule)', district: 'New GRA Phase 2', category: 'Nightlife', lat: 4.8195, lng: 6.9964, style: 'hall', reply: 'VIP tables, Afrobeats & Garden City nightlife at Playhouse, New GRA!' },
  { id: 'orange-room-gra', city: 'ph', name: 'Orange Room Lounge', district: 'New GRA', category: 'Nightlife', lat: 4.8242, lng: 6.9918, style: 'hall', reply: 'Smooth sunset cocktails & live grooves at Orange Room Lounge, PH!' },
  { id: 'stadium-road-hub', city: 'ph', name: 'Stadium Road Commercial Strip', district: 'Stadium Road', category: 'Business', lat: 4.8286, lng: 7.0112, style: 'tower', reply: 'Bustling cafés, banks & city energy along Stadium Road, Port Harcourt!' },
  { id: 'brick-house-gra', city: 'ph', name: 'Rivers State Brick House', district: 'Old GRA', category: 'Civic', lat: 4.7834, lng: 7.0124, style: 'dome', reply: 'Historic Rivers State Government House ("Brick House") in tree-lined Old GRA.' },
  { id: 'ph-golf-club', city: 'ph', name: 'Port Harcourt Golf Club', district: 'Old GRA (Forces Ave)', category: 'Leisure', lat: 4.7875, lng: 7.0172, style: 'park', reply: 'Lush 18-hole fairways along Forces Avenue, Old GRA!' },
  { id: 'corpus-christi-dline', city: 'ph', name: 'Corpus Christi Cathedral', district: 'D-Line', category: 'Civic', lat: 4.8024, lng: 7.0038, style: 'dome', reply: 'Graceful sanctuary & community landmark in the heart of D-Line.' },
  { id: 'isaac-boro-park', city: 'ph', name: 'Isaac Boro Park', district: 'Old Township', category: 'Leisure', lat: 4.7822, lng: 7.0056, style: 'park', reply: 'Standing by the historic monument in Isaac Boro Park, Old Township!' },
  { id: 'creek-road-market', city: 'ph', name: 'Creek Road Market', district: 'Old Township', category: 'Market', lat: 4.7625, lng: 7.0195, style: 'market', reply: 'Fresh Niger Delta seafood, periwinkles & spices at Creek Road Market!' },
  { id: 'abonnema-wharf', city: 'ph', name: 'Abonnema Wharf', district: 'Waterside', category: 'Waterfront', lat: 4.7695, lng: 6.9958, style: 'jetty', reply: 'River canoes & cool Delta breeze along Abonnema Wharf!' },
  { id: 'bonny-jetty', city: 'ph', name: 'Bonny Jetty & Nembe Waterside', district: 'Waterside', category: 'Waterfront', lat: 4.7568, lng: 7.0226, style: 'jetty', reply: 'Speedboats boarding for Bonny Island at Nembe Waterside Jetty!' },
  { id: 'ph-refinery', city: 'ph', name: 'Port Harcourt Refinery', district: 'Alesa-Eleme', category: 'Work', lat: 4.7732, lng: 7.0998, style: 'tower', reply: 'Industrial energy hub of Rivers State at Alesa-Eleme!' },
  { id: 'ph-airport', city: 'ph', name: 'Port Harcourt Int\'l Airport', district: 'Omagwa Transit Hub', category: 'Transit', lat: 5.0155, lng: 6.9496, style: 'airport', reply: 'Garden City runway ready! Open Phone (N) to fly back to Lagos MMA.' },
  { id: 'rivers-bonny', city: 'rivers', name: 'Bonny Island NLNG Terminal', district: 'Bonny Rivers State', category: 'Waterfront', lat: 4.4391, lng: 7.1717, style: 'jetty', reply: 'Gas terminals and Atlantic surf at Bonny Island, Rivers!' },
  { id: 'rivers-opobo', city: 'rivers', name: 'Opobo Waterfront King Jaja', district: 'Opobo Rivers State', category: 'Market', lat: 4.5142, lng: 7.5411, style: 'market', reply: 'Historic trading port of King Jaja of Opobo!' },
  { id: 'rivers-degema', city: 'rivers', name: 'Degema Sombreiro River', district: 'Degema Rivers State', category: 'Waterfront', lat: 4.7567, lng: 6.7711, style: 'stilt', reply: 'Creek stilt villages along the Sombreiro, Degema!' },
  { id: 'rivers-omoku', city: 'rivers', name: 'Omoku Egbema Oil Hub', district: 'Omoku Rivers State', category: 'Business', lat: 5.3422, lng: 6.6583, style: 'tower', reply: 'Oil-city commerce at Omoku, Rivers State!' },
]);

export const ALL_CITY_LIFE_VENUES = Object.freeze([...LAGOS_LIFE_VENUES, ...PH_LIFE_VENUES, ...STATE_HOTSPOT_VENUES, ...NIGERIA_FUEL_STATIONS, ...NIGERIA_CIVIC_VENUES, ...LAGOS_SOCIAL_HUBS, ...LAGOS_SKYLINE_TOWERS, ...LAGOS_CORRIDOR_VENUES, ...NIGERIA_MOTOR_PARKS]);

export const PORT_HARCOURT_DISTRICTS = Object.freeze([
  { id: 'ph-old-gra', name: 'Old GRA · Port Harcourt', lat: 4.785, lng: 7.014, radiusKm: 1.8 },
  { id: 'ph-new-gra', name: 'New GRA · Port Harcourt', lat: 4.821, lng: 6.994, radiusKm: 2.2 },
  { id: 'ph-dline', name: 'D-Line · Port Harcourt', lat: 4.803, lng: 7.004, radiusKm: 1.4 },
  { id: 'ph-diobu', name: 'Diobu / Mile 1 · PH', lat: 4.792, lng: 6.998, radiusKm: 1.6 },
  { id: 'ph-garrison', name: 'Garrison · Aba Road PH', lat: 4.807, lng: 7.010, radiusKm: 1.5 },
  { id: 'ph-rumuola', name: 'Rumuola · Pleasure Park PH', lat: 4.833, lng: 7.018, radiusKm: 1.9 },
  { id: 'ph-stadium', name: 'Stadium Road · PH', lat: 4.828, lng: 7.010, radiusKm: 1.5 },
  { id: 'ph-rumuokoro', name: 'Rumuokoro · Port Harcourt', lat: 4.867, lng: 6.999, radiusKm: 2.4 },
  { id: 'ph-township', name: 'Old Township & Waterside · PH', lat: 4.764, lng: 7.016, radiusKm: 2.2 },
  { id: 'ph-eleme', name: 'Alesa-Eleme · Port Harcourt', lat: 4.775, lng: 7.100, radiusKm: 3.0 },
  { id: 'ph-omagwa', name: 'Omagwa Airport · PH', lat: 5.015, lng: 6.950, radiusKm: 3.2 }
]);

export function detectPortHarcourtDistrict(lat, lng) {
  if (lat < 4.65 || lat > 5.12 || lng < 6.82 || lng > 7.22) return null;
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < PORT_HARCOURT_DISTRICTS.length; i++) {
    const d = PORT_HARCOURT_DISTRICTS[i];
    const km = Math.hypot((lat - d.lat) * 111.0, (lng - d.lng) * 110.5);
    if (km <= d.radiusKm && km < bestDist) {
      bestDist = km;
      best = d;
    }
  }
  return best || { id: 'ph-metro', name: 'Port Harcourt (Garden City)' };
}

export function createCityLifeVenues({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'CityLifeVenues';
  scene.add(group);

  // Reuse existing cached material keys -> 0 new materials!
  const goldMat = getCachedToonMaterial('danfoYellow', { color: PALETTE.goldAccent });
  const greenMat = getCachedToonMaterial('propSign', { color: 0x0e7c47 });
  const concreteMat = getCachedToonMaterial('concrete', { color: PALETTE.concrete });
  const blueMat = getCachedToonMaterial('roofPaint', { color: PALETTE.roofPaint });
  const roofMat = getCachedToonMaterial('zumaHero', { color: PALETTE.roofRust });

  const campusColliders = [];
  let built = [];
  let activeVenues = [];
  const _pt = { x: 0, z: 0 };
  const _promptObj = { id: '', prompt: '', reply: '' };

  function clear() {
    campusColliders.length = 0;
    for (const m of built) {
      group.remove(m);
      m.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
    built = [];
    activeVenues = [];
  }

  function buildVenueMesh(venue, x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.name = venue.id;

    if (venue.id === 'tasued-ijebuode') {
      buildIjagunCampus(g, terrain, getKitMat(), campusColliders);
    } else if (venue.style === 'fuel-station') {
      g.add(buildFuelStationMesh(venue, getKitMat()));
    } else if (venue.style === 'compound') {
      g.add(buildCompoundMesh(getKitMat()));
    } else if (venue.style === 'hospital') {
      g.add(buildHospitalMesh(getKitMat()));
    } else if (venue.style === 'school') {
      g.add(buildSchoolMesh(getKitMat()));
    } else if (venue.style === 'freedom-park') {
      g.add(buildFreedomParkMesh(getKitMat()));
    } else if (venue.style === 'icm-mall') {
      g.add(buildIcmMallMesh(getKitMat()));
    } else if (venue.style === 'elegushi-hub') {
      g.add(buildElegushiHubMesh(getKitMat()));
    } else if (venue.style === 'necom-house') {
      g.add(buildNecomHouseMesh(getKitMat()));
    } else if (venue.style === 'azuri-towers') {
      g.add(buildAzuriTowersMesh(getKitMat()));
    } else if (venue.style === 'civic-towers') {
      g.add(buildCivicTowersMesh(getKitMat()));
    } else if (venue.style === 'union-bank') {
      g.add(buildUnionBankMesh(getKitMat()));
    } else if (venue.style === 'eko-tower-2') {
      g.add(buildEkoTower2Mesh(getKitMat()));
    } else if (venue.style === 'heritage-place') {
      g.add(buildIkoyiGlassTowerMesh(getKitMat(), false));
    } else if (venue.style === 'kingsway-tower') {
      g.add(buildIkoyiGlassTowerMesh(getKitMat(), true));
    } else if (venue.style === 'blue-line-viaduct') {
      g.add(buildBlueLineViaductGroup(getKitMat()));
    } else if (venue.style === 'apapa-port') {
      g.add(buildApapaPortMesh(getKitMat()));
    } else if (venue.style === 'ketu-brt') {
      g.add(buildKetuBrtMesh(getKitMat()));
    } else if (venue.style === 'yaba-corridor') {
      g.add(buildYabaCorridorMesh(getKitMat()));
    } else if (venue.style === 'iddo-park') {
      g.add(buildIddoParkMesh(getKitMat()));
    } else if (venue.style === 'motor-park') {
      g.add(buildMotorParkMesh(venue, getKitMat()));
    } else if (venue.style === 'adire') {
      const parts = [];
      const indigo = [0x182949, 0x344a78, 0x27386e, 0x3d5b8a];
      const cream = 0xe0cda8;
      const box = (w, h, d, x, y, z, color) => {
        const geo = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
        const colors = new Float32Array(geo.attributes.position.count * 3);
        const tint = new THREE.Color(color);
        for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        parts.push(geo);
      };
      // Two sheltered trading rows face a clear lane through the market.
      for (const side of [-1, 1]) {
        for (let stall = 0; stall < 7; stall++) {
          const z = (stall - 3) * 5;
          const shade = indigo[stall % indigo.length];
          box(5.2, 3.1, 0.24, side * 10, 1.55, z, cream);
          box(0.24, 3.1, 4.8, side * 12.5, 1.55, z, cream);
          box(5.5, 0.28, 5.1, side * 10.1, 3.2, z, 0x87564a);
          box(0.14, 3, 0.14, side * 7.4, 1.5, z + 2.35, 0x59433d);
          box(1.3, 0.85, 3.5, side * 8, 0.43, z, 0x7b5136);
          box(0.06, 1.5, 2.8, side * 7.3, 2.18, z, shade);
          for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 6; col++) {
              const offset = (row % 2) * 0.08;
              box(0.02, 0.11, 0.12, side * 7.26, 1.66 + row * 0.43,
                z - 1.05 + col * 0.42 + offset, cream);
            }
          }
          box(0.48, 1.3, 0.42, side * 9.2, 0.75, z + 0.7, indigo[(stall + 1) % 4]);
          box(0.34, 0.32, 0.34, side * 9.2, 1.55, z + 0.7, 0x653d2c);
        }
      }
      const mesh = new THREE.Mesh(mergeGeometries(parts, false), getKitMat());
      parts.forEach((part) => part.dispose());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    } else if (venue.style === 'festival-bank') {
      // Spectator and weigh-in areas inspired by the Argungu festival photos.
      const parts = [];
      const box = (w, h, d, px, py, pz, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d).translate(px, py, pz);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          box(13, 0.35 + i * 0.4, 1.15, side * 10, 0.175 + i * 0.2, -6 - i * 1.1, concreteMat);
        }
        for (const dx of [-6, 6]) {
          box(0.15, 4.8, 0.15, side * 10 + dx, 2.4, -9, roofMat);
        }
        box(13.5, 0.25, 5.4, side * 10, 4.8, -7.5, roofMat);
      }
      box(5, 0.45, 3.8, 0, 0.23, -4, concreteMat);
      box(2.4, 0.15, 1.0, 0, 1.3, -4, roofMat);
      for (const dx of [-1, 1]) box(0.12, 0.85, 0.12, dx, 0.85, -4, roofMat);
      const merged = mergeGeometries(parts, false);
      parts.forEach((geo) => geo.dispose());
      g.add(new THREE.Mesh(merged, getKitMat()));
    } else if (venue.style === 'grove') {
      // Forest-edge approach inspired by the UNESCO site map. The sacred
      // sculptures and shrine interiors need their own site references.
      const pieces = [];
      for (let i = 0; i < 26; i++) {
        const tx = (i % 2 === 0 ? -1 : 1) * (5 + (i * 7 % 17));
        const tz = (i * 11 % 39) - 20;
        const base = terrain.height(x + tx, z + tz) - y;
        const h = 6 + i % 5;
        const trunk = new THREE.CylinderGeometry(0.2, 0.38, h, 5);
        trunk.translate(tx, base + h * 0.5, tz);
        const crown = new THREE.SphereGeometry(3 + i % 2, 7, 5);
        crown.scale(1, 0.8, 1);
        crown.translate(tx, base + h, tz);
        paintKitGeo(trunk, roofMat);
        paintKitGeo(crown, greenMat);
        pieces.push(trunk, crown);
      }
      const trees = mergeGeometries(pieces, false);
      pieces.forEach((geo) => geo.dispose());
      g.add(new THREE.Mesh(trees, getKitMat()));
    } else if (venue.style === 'landmark') {
      // The dedicated national landmark renderer owns the geometry.
    } else if (venue.style === 'nig-bridge') {
      // HERO Second Niger Bridge: twin pylons + cable fans + deck + lamps (0 new materials).
      const partsN = [];
      const partN = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsN.push(geo);
      };
      partN(60, 1.2, 8, 0, 6.0, 0, concreteMat);
      partN(60, 0.3, 8.6, 0, 6.7, 0, goldMat);
      for (const px of [-18, 18]) {
        partN(2.0, 22, 2.0, px, 11, 0, concreteMat);
        partN(2.6, 1.6, 2.6, px, 22.4, 0, goldMat);
        for (let c = 0; c < 5; c++) {
          partN(0.18, 9 + c * 1.6, 0.18, px - 8 + c * 3.2, 13.5 + c * 0.8, 0, blueMat);
          partN(0.18, 9 + c * 1.6, 0.18, px + 8 - c * 3.2, 13.5 + c * 0.8, 0, blueMat);
        }
      }
      for (let li = 0; li < 6; li++) { const lx = -25 + li * 10; partN(0.3, 7.0, 0.3, lx, 10.2, 3.6, concreteMat); partN(1.6, 0.3, 0.3, lx + 0.7, 13.6, 3.6, goldMat); }
      const mergedN = mergeGeometries(partsN, false);
      for (const gg of partsN) gg.dispose();
      const heroN = new THREE.Mesh(mergedN, getKitMat());
      heroN.castShadow = true; heroN.receiveShadow = true;
      g.add(heroN);
    } else if (venue.style === 'pleasure-park') {
      // HERO leisure park: tower + dome + pavilion + lake + bridge + benches + crowd (0 new materials).
      const partsP = [];
      const partP = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsP.push(geo);
      };
      partP(30, 0.4, 24, 0, 0.2, 4, greenMat);
      partP(10, 0.3, 24, 0, 0.4, 4, concreteMat);
      partP(30, 0.3, 3, 0, 0.4, 4, concreteMat);
      partP(6, 1.0, 6, -10, 0.7, 8, blueMat); partP(3.4, 2.0, 3.4, -10, 1.8, 8, goldMat);
      for (let b = 0; b < 3; b++) partP(3.0, 0.8, 1.0, -8 + b * 8, 0.6, 0, roofMat);
      for (let li = 0; li < 4; li++) { partP(0.5, 1.75, 0.5, -6 + li * 3.6, 0.9, 12 + (li % 2), li % 2 ? goldMat : blueMat); partP(0.6, 0.6, 0.6, -6 + li * 3.6, 1.95, 12 + (li % 2), greenMat); }
      for (let li = 0; li < 2; li++) { const lx = -12 + li * 24; partP(0.3, 7.0, 0.3, lx, 3.5, -6, concreteMat); partP(2.0, 0.3, 0.3, lx + 0.9, 6.9, -6, goldMat); }
      const mergedP = mergeGeometries(partsP, false);
      for (const gg of partsP) gg.dispose();
      const heroP = new THREE.Mesh(mergedP, getKitMat());
      heroP.castShadow = true; heroP.receiveShadow = true;
      g.add(heroP);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.2, 26, 6), goldMat);
      tower.position.set(0, 13, 0);
      g.add(tower);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(9.5, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), blueMat);
      dome.position.set(18, 0, -10);
      g.add(dome);
      const pav = new THREE.Mesh(new THREE.ConeGeometry(8.5, 4.5, 8), greenMat);
      pav.position.set(-15, 6.2, 8);
      g.add(pav);
    } else if (venue.style === 'canopy') {
      // HERO food spot: big canopy + counter + stools + sign + crowd + lamps (0 new materials).
      const partsC = [];
      const partC = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsC.push(geo);
      };
      partC(14, 0.7, 9, 0, 4.4, 0, roofMat);
      partC(12, 1.3, 0.5, 0, 5.4, 4.6, goldMat);
      partC(10, 1.1, 3, 0, 1.2, -1, concreteMat);
      partC(10.4, 0.3, 3.4, 0, 1.85, -1, goldMat);
      for (const px of [-6.2, 6.2]) for (const pz of [-4, 4]) partC(0.4, 4.4, 0.4, px, 2.2, pz, concreteMat);
      for (let i = 0; i < 4; i++) partC(0.8, 0.9, 0.8, -4.5 + i * 3, 0.45, 3.2, i % 2 ? greenMat : goldMat);
      for (let li = 0; li < 4; li++) { partC(0.5, 1.75, 0.5, -5 + li * 3.2, 0.9, 5.5 + (li % 2), li % 2 ? goldMat : blueMat); partC(0.6, 0.6, 0.6, -5 + li * 3.2, 1.95, 5.5 + (li % 2), greenMat); }
      partC(0.3, 7.0, 0.3, 9, 3.5, 2, concreteMat); partC(2.0, 0.3, 0.3, 9.9, 6.9, 2, goldMat);
      const mergedC = mergeGeometries(partsC, false);
      for (const gg of partsC) gg.dispose();
      const heroC = new THREE.Mesh(mergedC, getKitMat());
      heroC.castShadow = true; heroC.receiveShadow = true;
      g.add(heroC);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.7, 7.5), roofMat);
      roof.position.y = 4.2;
      g.add(roof);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.3, 0.5), goldMat);
      sign.position.set(0, 5.2, 3.8);
      g.add(sign);
      for (const px of [-4.8, 4.8]) {
        for (const pz of [-3.2, 3.2]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.2, 0.35), concreteMat);
          post.position.set(px, 2.1, pz);
          g.add(post);
        }
      }
    } else if (venue.style === 'market') {
      // HERO bazaar kit: double arcade rows + walkway + MARKET gantry + crowd (0 new materials).
      const parts = [];
      const partM = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      partM(30, 0.4, 12, 0, 0.2, 0, concreteMat);
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < 4; i++) {
          const sx = -13.5 + i * 9;
          const sz = r === 0 ? -4.5 : 4.5;
          partM(7.2, 2.8, 4.2, sx, 1.4, sz, (i + r) % 2 ? goldMat : concreteMat);
          partM(7.8, 0.45, 5.0, sx, 3.0, sz, (i + r) % 2 ? greenMat : roofMat);
        }
      }
      partM(1.0, 8.5, 1.0, -15, 4.25, 10, concreteMat);
      partM(1.0, 8.5, 1.0, 15, 4.25, 10, concreteMat);
      partM(30, 2.0, 0.8, 0, 8.8, 10, greenMat);
      partM(26, 1.0, 0.9, 0, 8.7, 10, goldMat);
      for (let li = 0; li < 6; li++) {
        partM(0.5, 1.75, 0.5, -7 + li * 2.2, 0.9, 0.2 + (li % 2), li % 2 ? goldMat : blueMat);
        partM(0.6, 0.6, 0.6, -7 + li * 2.2, 1.95, 0.2 + (li % 2), greenMat);
      }
      for (let li = 0; li < 2; li++) {
        const lx = -10 + li * 20;
        partM(0.3, 7.0, 0.3, lx, 3.5, -9, concreteMat);
        partM(2.0, 0.3, 0.3, lx + 0.9, 6.9, -9, goldMat);
      }
      const mergedM = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const heroM = new THREE.Mesh(mergedM, getKitMat());
      heroM.castShadow = true; heroM.receiveShadow = true;
      g.add(heroM);
      for (let i = -1; i <= 1; i++) {
        const stall = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.6, 5.2), i === 0 ? goldMat : concreteMat);
        stall.position.set(i * 8.2, 1.8, 0);
        g.add(stall);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.5, 6.0), i === 0 ? greenMat : roofMat);
        cap.position.set(i * 8.2, 3.85, 0);
        g.add(cap);
      }
    } else if (venue.style === 'motor-park') {
      // Oshodi hero zone 1: covered footbridge with stairs, danfo fleet row,
      // terminal shed, market arcade, BRT lane + OSHODI gantry sign (all merged, 0 new materials).
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      // Covered pedestrian footbridge spanning the expressway (Oshodi signature)
      part(46, 1.1, 3.4, 0, 6.4, -10, concreteMat);
      part(46, 1.0, 0.25, 0, 7.4, -11.6, goldMat);
      part(46, 1.0, 0.25, 0, 7.4, -8.4, goldMat);
      part(48, 0.35, 4.4, 0, 9.6, -10, roofMat);
      for (const px of [-21, -7, 7, 21]) {
        part(0.35, 2.2, 0.35, px, 8.4, -11.5, concreteMat);
        part(0.35, 2.2, 0.35, px, 8.4, -8.5, concreteMat);
      }
      for (const px of [-21, 21]) {
        part(1.6, 6.4, 2.8, px, 3.2, -10, concreteMat);
        part(6.5, 0.5, 3.4, px + (px < 0 ? -4.5 : 4.5), 3.1, -10, concreteMat);
        for (let st = 0; st < 6; st++) part(3.2, 0.28, 3.0, px + (px < 0 ? -4.5 : 4.5), 0.5 + st * 0.5, -10, concreteMat);
      }
      // Terminal shed with columns
      part(30, 0.6, 14, 0, 5.6, 8, roofMat);
      for (const px of [-13.5, -4.5, 4.5, 13.5]) {
        part(0.45, 5.6, 0.45, px, 2.8, 2.5, concreteMat);
        part(0.45, 5.6, 0.45, px, 2.8, 13.5, concreteMat);
      }
      // Danfo fleet row: 6 yellow buses with dark window bands + white roofs
      for (let i = 0; i < 6; i++) {
        const bx = -16 + i * 6.4;
        part(2.9, 1.7, 8.6, bx, 1.35, 8, goldMat);
        part(2.95, 0.8, 8.0, bx, 2.6, 8, blueMat);
        part(2.7, 0.25, 8.2, bx, 3.1, 8, concreteMat);
      }
      // BRT lane: red bus + lane markings
      part(3.0, 2.4, 11, 20, 1.7, 8, roofMat);
      part(3.05, 0.7, 10.4, 20, 2.6, 8, blueMat);
      // Market arcade: 5 stalls with striped canopy caps
      for (let i = 0; i < 5; i++) {
        const sx = -14 + i * 7;
        part(5.6, 2.6, 4.4, sx, 1.3, 20, i % 2 ? concreteMat : goldMat);
        part(6.2, 0.45, 5.2, sx, 2.85, 20, i % 2 ? greenMat : roofMat);
      }
      // OSHODI gantry sign across the road
      part(1.0, 9.5, 1.0, -17, 4.75, -2, concreteMat);
      part(1.0, 9.5, 1.0, 17, 4.75, -2, concreteMat);
      part(34, 2.2, 0.8, 0, 9.8, -2, greenMat);
      part(30, 1.1, 0.9, 0, 9.7, -2, goldMat);
      // Election posters plastered on footbridge piers (Lagos signature detail)
      for (let pi = 0; pi < 4; pi++) {
        const pcol = [goldMat, greenMat, blueMat, roofMat][pi % 4];
        part(1.3, 1.7, 0.12, -21.9, 2.2 + (pi % 2) * 1.9, -11.2 + (pi >> 1) * 2.2, pcol);
        part(1.3, 1.7, 0.12, 21.9, 2.2 + (pi % 2) * 1.9, -11.2 + (pi >> 1) * 2.2, pcol);
      }
      // Garage louts + crowd cluster under the shed (agbero gathering point)
      for (let li = 0; li < 5; li++) {
        part(0.5, 1.75, 0.5, -6 + li * 1.3, 0.9, 3.2 + (li % 2) * 1.1, li % 2 ? greenMat : goldMat);
        part(0.62, 0.62, 0.62, -6 + li * 1.3, 1.95, 3.2 + (li % 2) * 1.1, blueMat);
      }
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true;
      hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'stilt') {
      // HERO Makoko stilt village: hut rows + walkways + canoes + racks + crowd (0 new materials).
      const partsS = [];
      const partS = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsS.push(geo);
      };
      for (let r = 0; r < 2; r++) {
        for (let i = -1; i <= 1; i++) {
          const hx = i * 11, hz = r === 0 ? -8 : 6;
          partS(6.5, 3.0, 5.5, hx, 4.2, hz, (i + r) % 2 ? goldMat : concreteMat);
          partS(7.2, 0.5, 6.2, hx, 5.9, hz, roofMat);
          for (const [sx, sz] of [[-2.6, -2.2], [2.6, -2.2], [-2.6, 2.2], [2.6, 2.2]]) partS(0.45, 3.4, 0.45, hx + sx, 1.5, hz + sz, concreteMat);
        }
      }
      partS(34, 0.35, 2.2, 0, 3.1, -1, concreteMat);
      partS(2.2, 1.0, 9.5, -14, 0.7, 12, concreteMat);
      partS(2.2, 1.0, 9.5, 14, 0.7, 12, goldMat);
      partS(2.2, 1.0, 7.0, 0, 0.7, 14, concreteMat);
      for (let i = 0; i < 3; i++) partS(3.0, 0.25, 0.6, -8 + i * 8, 2.2, -1, roofMat);
      for (let li = 0; li < 4; li++) { partS(0.5, 1.75, 0.5, -6 + li * 3.4, 3.9, -1 + (li % 2), li % 2 ? goldMat : blueMat); partS(0.6, 0.6, 0.6, -6 + li * 3.4, 5.0, -1 + (li % 2), greenMat); }
      const mergedS = mergeGeometries(partsS, false);
      for (const gg of partsS) gg.dispose();
      const heroS = new THREE.Mesh(mergedS, getKitMat());
      heroS.castShadow = true; heroS.receiveShadow = true;
      g.add(heroS);
      const waterMat = getCachedToonMaterial('vehGlass', { color: PALETTE.waterSurface });
      const lagoon = new THREE.Mesh(new THREE.PlaneGeometry(90, 70).rotateX(-Math.PI * 0.5), waterMat);
      lagoon.position.set(0, 0.15, 0);
      g.add(lagoon);
      for (let i = -1; i <= 1; i++) {
        const hut = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.2, 5.5), i === 0 ? goldMat : concreteMat);
        hut.position.set(i * 11, 4.4, -8);
        g.add(hut);
        const hutRoof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.2, 4), roofMat);
        hutRoof.position.set(i * 11, 7.1, -8);
        hutRoof.rotation.y = Math.PI / 4;
        g.add(hutRoof);
        for (const [sx, sz] of [[-2.6, -2.2], [2.6, -2.2], [-2.6, 2.2], [2.6, 2.2]]) {
          const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.4, 6), concreteMat);
          stilt.position.set(i * 11 + sx, 1.5, -8 + sz);
          g.add(stilt);
        }
      }
      const walk = new THREE.Mesh(new THREE.BoxGeometry(34, 0.35, 2.2), concreteMat);
      walk.position.set(0, 3.1, -1);
      g.add(walk);
      for (const cx of [-14, 14]) {
        const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 9.5), concreteMat);
        hull.position.set(cx, 0.7, 12);
        g.add(hull);
      }
    } else if (venue.coastType) {
      // Keep the streamed terrain and water unobstructed. The stop is a small
      // shelter or lookout on the landward side of the mapped shoreline.
      const parts = [];
      const box = (w, h, d, dx, dy, dz, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        const floor = terrain.height(x + dx, z + dz) - y;
        geo.translate(dx, floor + dy, dz);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      if (venue.coastType === 'seawall' || venue.coastType === 'historic') {
        box(9, 0.16, 3.0, 0, 0.07, 0, concreteMat);
        for (const dx of [-3.5, 0, 3.5]) box(0.18, 1.1, 0.18, dx, 0.55, 1.2, concreteMat);
        box(7.2, 0.16, 0.16, 0, 1.04, 1.2, blueMat);
      } else {
        for (const dx of [-3.5, 3.5]) {
          for (const dz of [-1.4, 1.4]) box(0.16, 2.65, 0.16, dx, 1.33, dz, concreteMat);
          box(2.8, 0.18, 0.55, dx, 0.48, 0.6, roofMat);
          for (const lx of [-0.95, 0.95]) box(0.22, 0.45, 0.45, dx + lx, 0.225, 0.6, concreteMat);
          box(3.1, 0.22, 4.0, dx, 2.73, 0, venue.coastType === 'sheltered' ? roofMat : blueMat);
        }
      }
      const lookout = new THREE.Mesh(mergeGeometries(parts, false), getKitMat());
      lookout.castShadow = true;
      lookout.receiveShadow = true;
      g.add(lookout);
      for (const part of parts) part.dispose();
    } else if (venue.style === 'beach') {
      // HERO beach: sand + water + cabanas + pier + jetskis + arch + crowd + lamps (0 new materials).
      const partsB = [];
      const partB = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsB.push(geo);
      };
      partB(88, 0.45, 36, 0, 0.12, -10, goldMat);
      partB(5.5, 0.7, 28, 0, 0.55, 16, concreteMat);
      partB(9.0, 1.1, 1.2, 0, 5.2, 2, blueMat);
      partB(1.0, 5.2, 1.0, -4.2, 2.6, 2, concreteMat);
      partB(1.0, 5.2, 1.0, 4.2, 2.6, 2, concreteMat);
      for (const cx of [-18, -8, 10, 20]) { partB(0.3, 3.0, 0.3, cx, 1.5, -6, concreteMat); partB(4.4, 0.3, 4.4, cx, 3.1, -6, cx < 0 ? greenMat : roofMat); }
      partB(3.0, 0.8, 7.0, -6, 0.6, 24, blueMat);
      partB(3.0, 0.8, 7.0, 6, 0.6, 26, goldMat);
      for (let li = 0; li < 5; li++) { partB(0.5, 1.75, 0.5, -10 + li * 4.4, 0.9, -2 + (li % 2), li % 2 ? blueMat : goldMat); partB(0.6, 0.6, 0.6, -10 + li * 4.4, 1.95, -2 + (li % 2), greenMat); }
      for (let li = 0; li < 2; li++) { const lx = -14 + li * 28; partB(0.3, 7.0, 0.3, lx, 3.5, 6, concreteMat); partB(2.0, 0.3, 0.3, lx + 0.9, 6.9, 6, goldMat); }
      const mergedB = mergeGeometries(partsB, false);
      for (const gg of partsB) gg.dispose();
      const heroB = new THREE.Mesh(mergedB, getKitMat());
      heroB.castShadow = true; heroB.receiveShadow = true;
      g.add(heroB);
      const waterMat = getCachedToonMaterial('vehGlass', { color: PALETTE.waterSurface });
      const sand = new THREE.Mesh(new THREE.BoxGeometry(88, 0.45, 36), goldMat);
      sand.position.set(0, 0.12, -10);
      g.add(sand);
      const bayWater = new THREE.Mesh(new THREE.PlaneGeometry(160, 120).rotateX(-Math.PI * 0.5), waterMat);
      bayWater.position.set(0, 0.22, 66);
      g.add(bayWater);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.7, 28), concreteMat);
      pier.position.set(0, 0.55, 16);
      g.add(pier);
      for (const cx of [-18, -8, 10, 20]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.0, 6), concreteMat);
        post.position.set(cx, 1.5, -6);
        g.add(post);
        const umb = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.1, 8), cx < 0 ? greenMat : roofMat);
        umb.position.set(cx, 3.3, -6);
        g.add(umb);
      }
      const arch = new THREE.Mesh(new THREE.BoxGeometry(9.0, 1.1, 1.2), blueMat);
      arch.position.set(0, 5.2, 2);
      g.add(arch);
    } else if (venue.style === 'jetty') {
      // HERO jetty: long pier + shelter + boats + lamps + crowd (0 new materials).
      const partsJ = [];
      const partJ = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsJ.push(geo);
      };
      partJ(6.5, 1.2, 30, 0, 0.6, 0, concreteMat);
      partJ(7.0, 0.9, 2.2, 0, 5.4, -12, blueMat);
      partJ(0.5, 5.4, 0.5, -3.2, 2.7, -12, concreteMat);
      partJ(0.5, 5.4, 0.5, 3.2, 2.7, -12, concreteMat);
      partJ(7.4, 0.4, 6.0, 0, 6.0, -12, roofMat);
      partJ(3.0, 1.0, 9.0, -7, 0.5, 4, goldMat);
      partJ(3.0, 1.0, 9.0, 7, 0.5, 6, concreteMat);
      partJ(2.0, 1.2, 3.0, -7, 1.4, 2, blueMat);
      for (let li = 0; li < 3; li++) { partJ(0.5, 1.75, 0.5, -2 + li * 2.2, 1.6, -4 + (li % 2), li % 2 ? goldMat : greenMat); partJ(0.6, 0.6, 0.6, -2 + li * 2.2, 2.7, -4 + (li % 2), blueMat); }
      partJ(0.3, 6.5, 0.3, 0, 3.25, 12, concreteMat); partJ(1.8, 0.3, 0.3, 0.8, 6.4, 12, goldMat);
      const mergedJ = mergeGeometries(partsJ, false);
      for (const gg of partsJ) gg.dispose();
      const heroJ = new THREE.Mesh(mergedJ, getKitMat());
      heroJ.castShadow = true; heroJ.receiveShadow = true;
      g.add(heroJ);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.2, 24), concreteMat);
      pier.position.set(0, 0.6, 0);
      g.add(pier);
      const arch = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.9, 2.2), blueMat);
      arch.position.set(0, 5.4, -10);
      g.add(arch);
    } else if (venue.style === 'billboard') {
      // HERO gantry row: twin poles + big board + side boards + base + lamps (0 new materials).
      const partsBB = [];
      const partBB = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsBB.push(geo);
      };
      partBB(1.2, 14, 1.2, -7, 7, 0, concreteMat);
      partBB(1.2, 14, 1.2, 7, 7, 0, concreteMat);
      partBB(18, 6.5, 0.9, 0, 15.5, 0, goldMat);
      partBB(15, 4.5, 1.0, 0, 15.2, 0, blueMat);
      partBB(8, 3.0, 0.8, -14, 10, 2, greenMat);
      partBB(8, 3.0, 0.8, 14, 10, 2, roofMat);
      partBB(17, 0.6, 2.0, 0, 0.3, 0, concreteMat);
      for (let li = 0; li < 2; li++) { const lx = -9 + li * 18; partBB(0.3, 7.0, 0.3, lx, 3.5, 3, concreteMat); partBB(2.0, 0.3, 0.3, lx + 0.9, 6.9, 3, goldMat); }
      const mergedBB = mergeGeometries(partsBB, false);
      for (const gg of partsBB) gg.dispose();
      const heroBB = new THREE.Mesh(mergedBB, getKitMat());
      heroBB.castShadow = true; heroBB.receiveShadow = true;
      g.add(heroBB);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.75, 14, 6), concreteMat);
      pole.position.y = 7;
      g.add(pole);
      const board = new THREE.Mesh(new THREE.BoxGeometry(16, 6.5, 0.9), goldMat);
      board.position.y = 14.5;
      g.add(board);
    } else if (venue.style === 'dome') {
      // HERO civic kit: columned hall + gold dome + flag tower + plaza + crowd (0 new materials).
      const partsD = [];
      const partD = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsD.push(geo);
      };
      partD(18, 8, 13, 0, 4, -2, concreteMat);
      for (let i = 0; i < 5; i++) partD(0.7, 8, 0.7, -8 + i * 4, 4, 4.8, goldMat);
      partD(19, 1.0, 14.5, 0, 8.5, -2, goldMat);
      partD(26, 0.4, 18, 0, 0.2, 8, concreteMat);
      partD(1.1, 16, 1.1, 12, 8, 8, concreteMat);
      partD(2.4, 1.8, 0.3, 12, 15, 8, greenMat);
      partD(6, 3.0, 0.4, 0, 1.9, 4.7, blueMat);
      for (let li = 0; li < 4; li++) { partD(0.5, 1.75, 0.5, -6 + li * 3.4, 0.9, 10 + (li % 2), li % 2 ? greenMat : goldMat); partD(0.6, 0.6, 0.6, -6 + li * 3.4, 1.95, 10 + (li % 2), blueMat); }
      const mergedD = mergeGeometries(partsD, false);
      for (const gg of partsD) gg.dispose();
      const heroD = new THREE.Mesh(mergedD, getKitMat());
      heroD.castShadow = true; heroD.receiveShadow = true;
      g.add(heroD);
      const hall = new THREE.Mesh(new THREE.BoxGeometry(18, 9, 14), concreteMat);
      hall.position.y = 4.5;
      g.add(hall);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(6.5, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), goldMat);
      dome.position.y = 9.0;
      g.add(dome);
    } else if (venue.style === 'airport') {
      // HERO airport: terminal + tower + cab + runway strip + parked planes + lamps (0 new materials).
      const partsA = [];
      const partA = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsA.push(geo);
      };
      partA(28, 7.5, 14, 0, 3.75, 0, concreteMat);
      partA(30, 1.0, 16, 0, 7.9, 0, goldMat);
      partA(20, 2.5, 0.5, 0, 5.5, 7.2, blueMat);
      partA(60, 0.3, 10, 0, 0.15, 22, concreteMat);
      for (let i = 0; i < 6; i++) partA(3.0, 0.32, 0.8, -25 + i * 10, 0.32, 22, goldMat);
      partA(2.4, 24, 2.4, 18, 12, -4, blueMat);
      partA(5.0, 3.0, 5.0, 18, 25, -4, goldMat);
      partA(14, 1.6, 3.0, -14, 1.2, 22, blueMat);
      partA(3.0, 1.6, 14, -14, 1.2, 22, concreteMat);
      partA(12, 1.4, 2.6, 12, 1.1, 24, greenMat);
      partA(2.6, 1.4, 12, 12, 1.1, 24, concreteMat);
      for (let li = 0; li < 2; li++) { const lx = -16 + li * 32; partA(0.3, 8.0, 0.3, lx, 4.0, 14, concreteMat); partA(2.2, 0.3, 0.3, lx + 1.0, 7.9, 14, goldMat); }
      const mergedA = mergeGeometries(partsA, false);
      for (const gg of partsA) gg.dispose();
      const heroA = new THREE.Mesh(mergedA, getKitMat());
      heroA.castShadow = true; heroA.receiveShadow = true;
      g.add(heroA);
      const term = new THREE.Mesh(new THREE.BoxGeometry(28, 7.5, 14), concreteMat);
      term.position.y = 3.75;
      g.add(term);
      const ctrl = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.2, 24, 8), blueMat);
      ctrl.position.set(18, 12, -4);
      g.add(ctrl);
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 2.6, 3.5, 8), goldMat);
      cab.position.set(18, 25, -4);
      g.add(cab);
    } else if (venue.style === 'ikeja-gra') {
      // Ikeja GRA & Allen Avenue: bank row, office plaza, palm-lined avenue, BRT stop
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      // Bank row: 4 glass blocks with gold signage bands
      for (let i = 0; i < 4; i++) {
        const bx = -18 + i * 12;
        part(9, 14 + (i % 2) * 5, 8, bx, 7 + (i % 2) * 2.5, -8, blueMat);
        part(9.4, 1.2, 8.4, bx, 13.5 + (i % 2) * 5, -8, goldMat);
        part(7, 3.2, 0.4, bx, 2.2, -3.8, concreteMat);
      }
      // Office plaza + fountain court
      part(26, 0.5, 18, 0, 0.25, 8, concreteMat);
      part(6, 1.2, 6, 0, 0.9, 8, blueMat);
      part(4, 2.2, 4, 0, 2.0, 8, goldMat);
      // Palm-lined avenue: trunks + crowns
      for (let i = 0; i < 6; i++) {
        const px = -20 + i * 8;
        part(0.5, 6.5, 0.5, px, 3.25, 16, concreteMat);
        part(2.6, 1.0, 2.6, px, 6.9, 16, greenMat);
      }
      // BRT bus stop shelter + election posters on pillars
      part(10, 0.4, 3, 14, 3.4, 2, roofMat);
      part(0.4, 3.4, 0.4, 9.5, 1.7, 2, concreteMat);
      part(0.4, 3.4, 0.4, 18.5, 1.7, 2, concreteMat);
      for (let pi = 0; pi < 3; pi++) part(1.1, 1.5, 0.1, 9.5, 1.9, 2.25, [goldMat, greenMat, roofMat][pi], 0);
      // IKEJA gantry sign across Allen Avenue (mirrors OSHODI gantry)
      part(1.0, 9.5, 1.0, -17, 4.75, 22, concreteMat);
      part(1.0, 9.5, 1.0, 17, 4.75, 22, concreteMat);
      part(34, 2.2, 0.8, 0, 9.8, 22, blueMat);
      part(30, 1.1, 0.9, 0, 9.7, 22, goldMat);
      // Computer Village market arcade: 5 gadget stalls with striped canopy caps
      for (let i = 0; i < 5; i++) {
        const sx = -14 + i * 7;
        part(5.6, 2.6, 4.4, sx, 1.3, -20, i % 2 ? blueMat : concreteMat);
        part(6.2, 0.45, 5.2, sx, 2.85, -20, i % 2 ? goldMat : greenMat);
      }
      // Danfo fleet row: 4 yellow buses with dark window bands + white roofs
      for (let i = 0; i < 4; i++) {
        const bx = -12 + i * 6.4;
        part(2.9, 1.7, 8.6, bx, 1.35, -2, goldMat);
        part(2.95, 0.8, 8.0, bx, 2.6, -2, blueMat);
        part(2.7, 0.25, 8.2, bx, 3.1, -2, concreteMat);
      }
      // Garage louts + shopper crowd cluster on the plaza (agbero gathering point)
      for (let li = 0; li < 6; li++) {
        part(0.5, 1.75, 0.5, -6 + li * 1.3, 0.9, 6.5 + (li % 2) * 1.1, li % 2 ? blueMat : goldMat);
        part(0.62, 0.62, 0.62, -6 + li * 1.3, 1.95, 6.5 + (li % 2) * 1.1, greenMat);
      }
      // Allen Avenue street lamps row
      for (let li = 0; li < 4; li++) {
        const lx = -15 + li * 10;
        part(0.3, 7.5, 0.3, lx, 3.75, 12, concreteMat);
        part(2.2, 0.3, 0.3, lx + 1.0, 7.4, 12, goldMat);
      }
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'luxury') {
      // Lekki Phase 1 / Banana Island: gated terrace row, pool villa, palm court, gatehouse
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      // Gated terrace row: 5 duplexes with glass fronts + gold parapets
      for (let i = 0; i < 5; i++) {
        const tx = -20 + i * 10;
        part(8, 9, 7, tx, 4.5, -6, concreteMat);
        part(6.5, 4.5, 0.3, tx, 5.2, -2.4, blueMat);
        part(8.4, 0.8, 7.4, tx, 9.3, -6, goldMat);
      }
      // Pool villa: turquoise pool + deck + cabana
      part(12, 0.3, 7, 8, 0.35, 10, blueMat);
      part(14, 0.25, 9, 8, 0.2, 10, concreteMat);
      part(5, 2.6, 4, 16, 1.3, 14, goldMat);
      part(5.6, 0.4, 4.6, 16, 2.8, 14, roofMat);
      // Gatehouse + estate sign wall
      part(3, 3.4, 3, -14, 1.7, 12, concreteMat);
      part(16, 2.2, 0.6, -4, 1.6, 12, greenMat);
      part(13, 1.1, 0.7, -4, 1.6, 12, goldMat);
      // Palm court
      for (let i = 0; i < 5; i++) {
        const px = -16 + i * 8;
        part(0.5, 7, 0.5, px, 3.5, 2, concreteMat);
        part(2.8, 1.1, 2.8, px, 7.4, 2, greenMat);
      }
      // Residents + joggers on the boulevard + estate lamps + security barrier
      for (let li = 0; li < 5; li++) { part(0.5, 1.75, 0.5, -10 + li * 4.6, 0.9, 8 + (li % 2), li % 2 ? blueMat : goldMat); part(0.6, 0.6, 0.6, -10 + li * 4.6, 1.95, 8 + (li % 2), greenMat); }
      for (let li = 0; li < 3; li++) { const lx = -12 + li * 12; part(0.3, 7.5, 0.3, lx, 3.75, -12, concreteMat); part(2.2, 0.3, 0.3, lx + 1.0, 7.4, -12, goldMat); }
      part(6, 0.3, 0.3, -14, 1.2, 12, roofMat);
      part(0.4, 1.2, 0.4, -17, 0.6, 12, concreteMat);
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'kano-market') {
      // Kano Kurmi: dye-pit row, grain pyramids, city-wall gate arch, palace court
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      // City-wall gate arch (Kano signature): two towers + lintel
      part(3, 10, 3, -6, 5, -8, concreteMat);
      part(3, 10, 3, 6, 5, -8, concreteMat);
      part(15, 2.5, 3.2, 0, 10.5, -8, roofMat);
      part(11, 1.2, 3.4, 0, 9.2, -8, goldMat);
      // Dye pits: sunken indigo vats row
      for (let i = 0; i < 4; i++) {
        part(3.2, 1.0, 3.2, -12 + i * 4, 0.5, 4, concreteMat);
        part(2.6, 0.5, 2.6, -12 + i * 4, 0.9, 4, blueMat);
      }
      // Grain pyramids: stacked sack mounds
      for (let i = 0; i < 3; i++) {
        part(5, 1.6, 5, 8 + i * 6, 0.8, 6, goldMat);
        part(3.4, 1.4, 3.4, 8 + i * 6, 2.2, 6, goldMat);
        part(1.8, 1.2, 1.8, 8 + i * 6, 3.4, 6, roofMat);
      }
      // Palace court: columns + dome audience hall
      part(14, 5, 10, 0, 2.5, -20, concreteMat);
      for (let i = 0; i < 4; i++) part(0.6, 5, 0.6, -6 + i * 4, 2.5, -14.5, goldMat);
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'abuja-civic') {
      // Eagle Square: parade ground, grandstand, flag tower, ministry slabs
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      part(40, 0.4, 26, 0, 0.2, 0, concreteMat);
      part(40, 0.5, 2, 0, 0.45, -12, greenMat);
      part(40, 0.5, 2, 0, 0.45, 12, greenMat);
      // Grandstand steps
      for (let i = 0; i < 4; i++) part(30, 0.8, 2.2, 0, 0.8 + i * 0.8, -16 - i * 2.2, goldMat);
      part(30, 1.0, 3, 0, 4.6, -25, roofMat);
      // Flag tower + green-white-green mast bands
      part(1.2, 22, 1.2, 0, 11, 6, concreteMat);
      part(2.2, 2.0, 0.3, 0, 20, 6, greenMat);
      part(2.2, 1.0, 0.32, 0, 20, 6, concreteMat);
      // Ministry slabs flanking
      part(10, 18, 8, -26, 9, -6, blueMat);
      part(10, 14, 8, 26, 7, -6, blueMat);
      part(10.4, 1.2, 8.4, -26, 18.2, -6, goldMat);
      part(10.4, 1.2, 8.4, 26, 14.2, -6, goldMat);
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'tower') {
      // HERO business cluster: 3 glass slabs + plaza + fountain + palms + crowd (0 new materials).
      const partsT = [];
      const partT = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsT.push(geo);
      };
      partT(10, 26, 9, -12, 13, -6, blueMat); partT(10.4, 1.4, 9.4, -12, 26.4, -6, goldMat);
      partT(12, 18, 10, 2, 9, -8, blueMat); partT(12.4, 1.4, 10.4, 2, 18.4, -8, goldMat);
      partT(8, 12, 8, 14, 6, -4, concreteMat); partT(8.4, 1.2, 8.4, 14, 12.3, -4, goldMat);
      partT(5, 3.0, 0.4, -12, 2.0, -1.2, concreteMat); partT(5, 3.0, 0.4, 2, 2.0, -2.8, concreteMat);
      partT(28, 0.4, 16, 0, 0.2, 10, concreteMat);
      partT(6, 1.0, 6, 0, 0.7, 10, blueMat); partT(3.4, 2.0, 3.4, 0, 1.8, 10, goldMat);
      for (let i = 0; i < 4; i++) { const px = -12 + i * 8; partT(0.5, 6.5, 0.5, px, 3.25, 16, concreteMat); partT(2.6, 1.0, 2.6, px, 6.9, 16, greenMat); }
      for (let li = 0; li < 4; li++) { partT(0.5, 1.75, 0.5, -5 + li * 2.6, 0.9, 6 + (li % 2), li % 2 ? goldMat : greenMat); partT(0.6, 0.6, 0.6, -5 + li * 2.6, 1.95, 6 + (li % 2), blueMat); }
      for (let li = 0; li < 2; li++) { const lx = -8 + li * 16; partT(0.3, 7.5, 0.3, lx, 3.75, 2, concreteMat); partT(2.2, 0.3, 0.3, lx + 1.0, 7.4, 2, goldMat); }
      const mergedT = mergeGeometries(partsT, false);
      for (const gg of partsT) gg.dispose();
      const heroT = new THREE.Mesh(mergedT, getKitMat());
      heroT.castShadow = true; heroT.receiveShadow = true;
      g.add(heroT);
      const body = new THREE.Mesh(new THREE.BoxGeometry(14, 26, 12), blueMat);
      body.position.y = 13;
      g.add(body);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(15, 1.8, 13), goldMat);
      crown.position.y = 26.5;
      g.add(crown);
    } else if (venue.style === 'stadium') {
      // AFCON video: Teslim Balogun bowl - oval wall, red track ring, green pitch, grandstand, floodlights, trophy plinth.
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      part(56, 6, 40, 0, 3, 0, concreteMat);
      part(52, 0.5, 36, 0, 6.2, 0, roofMat);
      part(40, 0.6, 24, 0, 6.4, 0, greenMat);
      part(30, 0.4, 6, 0, 6.6, 0, concreteMat);
      part(24, 5, 8, 0, 8.5, -24, concreteMat);
      part(26, 0.8, 10, 0, 11.4, -24, goldMat);
      part(8, 2.5, 0.5, 0, 8.2, -19.8, blueMat);
      for (const fx of [-30, -10, 10, 30]) {
        part(0.6, 22, 0.6, fx, 11, 0, concreteMat);
        part(3.2, 1.4, 0.4, fx, 22.4, 0, goldMat);
      }
      for (let i = 0; i < 3; i++) part(10, 1.2, 6, -20 + i * 20, 0.6, 26, concreteMat);
      part(2.0, 2.0, 2.0, 14, 1.0, 26, goldMat);
      part(1.0, 2.2, 1.0, 14, 3.1, 26, blueMat);
      for (let li = 0; li < 6; li++) { part(0.5, 1.75, 0.5, -8 + li * 3.2, 0.9, 14 + (li % 2), li % 2 ? greenMat : goldMat); part(0.6, 0.6, 0.6, -8 + li * 3.2, 1.95, 14 + (li % 2), blueMat); }
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'arches') {
      // AFCON video: TBS memorial arches row + clock tower + parade ground.
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      part(60, 0.5, 44, 0, 0.25, 0, concreteMat);
      for (let i = 0; i < 7; i++) {
        const ax = -24 + i * 8;
        part(1.4, 11, 2.2, ax - 2.2, 5.5, 0, concreteMat);
        part(1.4, 11, 2.2, ax + 2.2, 5.5, 0, concreteMat);
        part(6.4, 1.6, 2.4, ax, 11.6, 0, concreteMat);
      }
      part(5, 26, 5, 0, 13, -18, concreteMat);
      part(6, 3.4, 0.6, 0, 22, -15.4, goldMat);
      part(6.4, 1.2, 6.4, 0, 26.4, -18, roofMat);
      part(0.4, 6, 0.4, 0, 29.5, -18, concreteMat);
      part(16, 3.5, 10, -20, 1.75, 14, greenMat);
      part(16, 3.5, 10, 20, 1.75, 14, greenMat);
      for (let li = 0; li < 4; li++) { part(0.5, 1.75, 0.5, -6 + li * 4, 0.9, 8 + (li % 2), li % 2 ? goldMat : greenMat); part(0.62, 0.62, 0.62, -6 + li * 4, 1.95, 8 + (li % 2), blueMat); }
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'trophy-towers') {
      // AFCON video: CMS Marina twin towers with gold trophy wrap on waterfront podium.
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      part(70, 0.6, 40, 0, 0.3, 6, concreteMat);
      for (const tx of [-13, 13]) {
        part(16, 44, 14, tx, 22.6, -6, blueMat);
        part(16.8, 1.6, 14.8, tx, 45.2, -6, goldMat);
        part(17, 20, 0.6, tx, 22, 1.2, goldMat);
        part(6, 8, 0.7, tx, 24, 1.3, concreteMat);
      }
      part(30, 3, 8, 0, 1.5, 20, goldMat);
      for (let li = 0; li < 4; li++) { const lx = -18 + li * 12; part(0.3, 8, 0.3, lx, 4, 20, concreteMat); part(2.0, 0.3, 0.3, lx + 0.9, 7.9, 20, goldMat); }
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'ferry') {
      // AFCON video: yellow lagoon ferries at floating pontoon terminal.
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      part(40, 0.6, 10, 0, 0.4, 0, concreteMat);
      part(18, 3.5, 6, 0, 2.2, -2, goldMat);
      part(19, 0.5, 7, 0, 4.2, -2, roofMat);
      for (const hz of [[-12, 10], [0, 12], [12, 10]]) {
        const hx = hz[0]; const zz = hz[1];
        part(3.2, 1.4, 11, hx, 0.9, zz, goldMat);
        part(2.8, 1.6, 8, hx, 2.4, zz, concreteMat);
        part(2.9, 0.7, 7, hx, 3.5, zz, blueMat);
      }
      for (let li = 0; li < 4; li++) { part(0.5, 1.75, 0.5, -8 + li * 5, 1.3, -2 + (li % 2), li % 2 ? blueMat : greenMat); part(0.62, 0.62, 0.62, -8 + li * 5, 2.35, -2 + (li % 2), goldMat); }
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'flyover') {
      // AFCON video: Agege Motor Rd flyover - elevated deck on piers with danfo stream.
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      part(64, 1.4, 10, 0, 7, 0, concreteMat);
      part(64, 0.25, 10.4, 0, 7.8, 0, goldMat);
      for (const px of [-24, -8, 8, 24]) part(2.2, 7, 8, px, 3.5, 0, concreteMat);
      for (let i = 0; i < 4; i++) {
        const bx = -20 + i * 13;
        part(2.9, 1.7, 5.5, bx, 9.0, 0, goldMat);
        part(2.95, 0.8, 5.0, bx, 10.2, 0, blueMat);
      }
      part(40, 0.4, 8, 0, 0.2, 14, concreteMat);
      for (let i = 0; i < 3; i++) part(4.5, 2.2, 3.5, -12 + i * 12, 1.3, 14, i % 2 ? goldMat : greenMat);
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'gateway') {
      // AFCON video: gateway roundabout - central monument, eagle sculpture, welcome wall, circulating danfos.
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      part(30, 0.5, 30, 0, 0.25, 0, concreteMat);
      part(8, 1.2, 8, 0, 1.1, 0, greenMat);
      part(1.6, 12, 1.6, 0, 7.5, 0, concreteMat);
      part(4.5, 3.0, 1.2, 0, 14.5, 0, goldMat);
      part(14, 2.4, 1.0, 0, 1.7, 12, greenMat);
      part(11, 1.2, 1.1, 0, 1.7, 12, goldMat);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        part(2.9, 1.7, 5.5, Math.cos(a) * 20, 1.35, Math.sin(a) * 20, goldMat, -a);
      }
      for (let li = 0; li < 4; li++) { const lx = -14 + li * 9; part(0.3, 7, 0.3, lx, 3.5, -14, concreteMat); part(2.0, 0.3, 0.3, lx + 0.9, 6.9, -14, goldMat); }
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else if (venue.style === 'campus') {
      // University campus: gate arch + admin block + lecture halls row + hostels + library + sports pitch.
      const parts = [];
      const part = (w, h, d, x, y, z, mat, ry = 0) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        if (ry) geo.rotateY(ry);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        parts.push(geo);
      };
      part(22, 1.0, 6, 0, 0.5, 26, concreteMat);        // entrance forecourt
      part(1.6, 9, 1.6, -6, 4.5, 26, concreteMat);      // gate pillars
      part(1.6, 9, 1.6, 6, 4.5, 26, concreteMat);
      part(14, 1.8, 1.8, 0, 9.6, 26, greenMat);         // gate beam + name board
      part(10, 1.0, 2.0, 0, 9.4, 26, goldMat);
      part(16, 10, 12, 0, 5, 8, concreteMat);          // admin / Senate block
      part(16.6, 1.4, 12.6, 0, 10.5, 8, goldMat);
      part(6, 4, 0.5, 0, 12.5, 8, blueMat);            // glass front
      for (let i = 0; i < 3; i++) {                     // lecture-hall row
        part(10, 6, 8, -18 + i * 18, 3, -6, i % 2 ? goldMat : concreteMat);
        part(10.6, 0.8, 8.6, -18 + i * 18, 6.3, -6, roofMat);
      }
      for (let i = 0; i < 2; i++) {                     // hostel blocks
        part(8, 12, 10, -14 + i * 28, 6, -22, blueMat);
        part(8.4, 1.0, 10.4, -14 + i * 28, 12.3, -22, goldMat);
      }
      part(12, 7, 10, 16, 3.5, 10, concreteMat);       // library block
      part(12.6, 1.0, 10.6, 16, 7.3, 10, greenMat);
      part(34, 0.4, 22, -2, 0.2, -38, greenMat);       // sports pitch
      part(34, 0.5, 2, -2, 0.45, -48, concreteMat);
      part(0.5, 7, 0.5, -20, 3.5, -38, concreteMat);   // goal posts
      part(0.5, 7, 0.5, 16, 3.5, -38, concreteMat);
      for (let li = 0; li < 4; li++) { const lx = -16 + li * 11; part(0.3, 7.5, 0.3, lx, 3.75, 20, concreteMat); part(2.2, 0.3, 0.3, lx + 1.0, 7.4, 20, goldMat); }
      for (let li = 0; li < 6; li++) { part(0.5, 1.75, 0.5, -10 + li * 4, 0.9, 16 + (li % 2), li % 2 ? blueMat : goldMat); part(0.6, 0.6, 0.6, -10 + li * 4, 1.95, 16 + (li % 2), greenMat); }
      const merged = mergeGeometries(parts, false);
      for (const gg of parts) gg.dispose();
      const hero = new THREE.Mesh(merged, getKitMat());
      hero.castShadow = true; hero.receiveShadow = true;
      g.add(hero);
    } else {
      // HERO hall/park kit: pavilion + marquee + plaza or lawn + palms + benches + crowd (0 new materials).
      const isPark = venue.style === 'park';
      const partsH = [];
      const partH = (w, h, d, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        geo.translate(x, y, z);
        paintKitGeo(geo, mat);
        partsH.push(geo);
      };
      partH(16, 7.5, 12, 0, 3.75, -4, isPark ? greenMat : blueMat);
      partH(14, 1.5, 0.6, 0, 6.2, 2.2, goldMat);
      partH(5, 3.0, 0.4, 0, 1.9, 2.1, concreteMat);
      partH(26, 0.4, 18, 0, 0.2, 10, isPark ? greenMat : concreteMat);
      if (isPark) { partH(8, 0.3, 18, 0, 0.4, 10, concreteMat); partH(26, 0.3, 3, 0, 0.4, 10, concreteMat); }
      partH(5, 1.0, 5, 8, 0.7, 12, blueMat); partH(2.6, 1.8, 2.6, 8, 1.7, 12, goldMat);
      for (let i = 0; i < 4; i++) { const px = -12 + i * 8; partH(0.5, 6.0, 0.5, px, 3.0, 16, concreteMat); partH(2.6, 1.0, 2.6, px, 6.4, 16, greenMat); }
      for (let b = 0; b < 2; b++) partH(3.0, 0.8, 1.0, -8 + b * 16, 0.6, 6, roofMat);
      for (let li = 0; li < 4; li++) { partH(0.5, 1.75, 0.5, -5 + li * 2.8, 0.9, 8 + (li % 2), li % 2 ? goldMat : blueMat); partH(0.6, 0.6, 0.6, -5 + li * 2.8, 1.95, 8 + (li % 2), greenMat); }
      for (let li = 0; li < 2; li++) { const lx = -10 + li * 20; partH(0.3, 7.0, 0.3, lx, 3.5, 0, concreteMat); partH(2.0, 0.3, 0.3, lx + 0.9, 6.9, 0, goldMat); }
      const mergedH = mergeGeometries(partsH, false);
      for (const gg of partsH) gg.dispose();
      const heroH = new THREE.Mesh(mergedH, getKitMat());
      heroH.castShadow = true; heroH.receiveShadow = true;
      g.add(heroH);
      const hall = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 12), venue.style === 'park' ? greenMat : blueMat);
      hall.position.y = 3.75;
      g.add(hall);
      const marquee = new THREE.Mesh(new THREE.BoxGeometry(14, 1.5, 0.6), goldMat);
      marquee.position.set(0, 6.2, 6.2);
      g.add(marquee);
    }

    // Floating golden venue beacon diamond overhead so players spot Lagos/PH Life venues from the sky
    if (venue.category !== 'Skyline') {
      const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), goldMat);
      beacon.position.y = venue.style === 'landmark' ? 112 : venue.style === 'tower' || venue.style === 'pleasure-park' ? 32 : 13;
      beacon.userData.isBeacon = true;
      g.add(beacon);
    }

    return g;
  }

  function rebuildForOrigin(origin) {
    clear();
    if (!terrain.realMode || !origin) return;

    for (let i = 0; i < ALL_CITY_LIFE_VENUES.length; i++) {
      const v = ALL_CITY_LIFE_VENUES[i];
      latLngToLocal(v.lat, v.lng, origin, _pt);
      if (Math.hypot(_pt.x, _pt.z) > 22000) continue;
      const y = terrain.height(_pt.x, _pt.z);
      const mesh = buildVenueMesh(v, _pt.x, y, _pt.z);
      group.add(mesh);
      built.push(mesh);
      activeVenues.push({ venue: v, x: _pt.x, y, z: _pt.z, mesh });
    }
  }

  let phase = 0;
  let _beaconTick = 0;
  function update(dt) {
    if (activeVenues.length === 0) return;
    phase += dt;
    // smoothed: beacons spin at ~30Hz instead of every frame, invisible to the eye
    if ((++_beaconTick % 2) !== 0) return;
    for (let i = 0; i < activeVenues.length; i++) {
      const m = activeVenues[i].mesh;
      const last = m.children[m.children.length - 1];
      if (last && last.userData.isBeacon) {
        last.rotation.y = phase * 1.4 + i;
      }
      if (activeVenues[i].venue.style === 'blue-line-viaduct') {
        const vGroup = m.children[0];
        const train = vGroup?.children?.[1];
        if (train && train.userData.isBlueLineTrain) {
          train.position.z = Math.sin(phase * 0.14) * 135;
        }
      }
    }
  }

  function findNearestInteractable(pos) {
    let best = null;
    let bestDist = 26;
    for (let i = 0; i < activeVenues.length; i++) {
      const av = activeVenues[i];
      const d = Math.hypot(pos.x - av.x, pos.z - av.z);
      if (d < bestDist) {
        bestDist = d;
        best = av;
      }
    }
    if (!best) return null;
    if (best.venue.callout) playMotorParkCallout(best.venue);
    _promptObj.id = best.venue.id;
    _promptObj.prompt = `Press E · Visit ${best.venue.name} (${best.venue.category})`;
    _promptObj.reply = best.venue.reply;
_promptObj.venue = best.venue;
    return _promptObj;
  }

  return {
    group,
    rebuildForOrigin,
    appendColliders(out) { out.push(...campusColliders); },
    update,
    findNearestInteractable,
    get activeCount() { return activeVenues.length; },
    dispose() {
      clear();
      scene.remove(group);
    }
  };
}
