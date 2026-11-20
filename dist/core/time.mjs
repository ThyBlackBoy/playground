// Game clock, 6 interpolated day/night keyframes, and Harmattan weather overlay (§5.2, §12).
//
// Starts at goldenHour (17.5 = 17:30) for M0 so the player spawns on a warm Ghibli-lit
// Nigerian hillside right out of the box.

import * as THREE from 'three';

export const GAME_SECONDS_PER_REAL_SECOND = 40;
export const GOLDEN_HOUR = 17.5;

// 6 keyframes per §5.2: dawn 06:00, morning 09:00, noon 13:00,
// goldenHour 17:30, dusk 18:45, night 21:00.
const KEYFRAMES = [
  {
    name: 'dawn',
    hour: 6.0,
    elevationDeg: 10,
    azimuthDeg: 82,
    sunColor: 0xffb978,
    sunIntensity: 1.75,
    skyZenith: 0x3b6fa6,
    skyHorizon: 0xf2c5a0,
    fogColor: 0xf0cdb0,
    fogDensity: 0.00135,
    hemiIntensity: 0.48,
    exposure: 1.12
  },
  {
    name: 'morning',
    hour: 9.0,
    elevationDeg: 40,
    azimuthDeg: 105,
    sunColor: 0xfff6df,
    sunIntensity: 2.45,
    skyZenith: 0x3f8fd0,
    skyHorizon: 0xd8ecf4,
    fogColor: 0xf6e7c8,
    fogDensity: 0.00095,
    hemiIntensity: 0.55,
    exposure: 1.05
  },
  {
    name: 'noon',
    hour: 13.0,
    elevationDeg: 72,
    azimuthDeg: 165,
    sunColor: 0xfff6df,
    sunIntensity: 2.6,
    skyZenith: 0x3f8fd0,
    skyHorizon: 0xd8ecf4,
    fogColor: 0xf6e7c8,
    fogDensity: 0.00085,
    hemiIntensity: 0.55,
    exposure: 1.05
  },
  {
    name: 'goldenHour',
    hour: 17.5,
    elevationDeg: 16,
    azimuthDeg: 248,
    sunColor: 0xffcc7a,
    sunIntensity: 2.35,
    skyZenith: 0x3a6ea8,
    skyHorizon: 0xf6d3a4,
    fogColor: 0xf4cfa0,
    fogDensity: 0.00115,
    hemiIntensity: 0.54,
    exposure: 1.14
  },
  {
    name: 'dusk',
    hour: 18.75,
    elevationDeg: 4,
    azimuthDeg: 262,
    sunColor: 0xe67e50,
    sunIntensity: 1.1,
    skyZenith: 0x243b61,
    skyHorizon: 0xd98a6c,
    fogColor: 0xc47e68,
    fogDensity: 0.0014,
    hemiIntensity: 0.42,
    exposure: 1.25
  },
  {
    name: 'night',
    hour: 21.0,
    elevationDeg: -22,
    azimuthDeg: 290,
    sunColor: 0x4b6587,
    sunIntensity: 0.18,
    skyZenith: 0x0f1a2c,
    skyHorizon: 0x22344f,
    fogColor: 0x1a273b,
    fogDensity: 0.0015,
    hemiIntensity: 0.25,
    exposure: 1.18
  }
];

const _cA = new THREE.Color();
const _cB = new THREE.Color();

export function createTime({ startHour = GOLDEN_HOUR, paused = true, harmattan = false } = {}) {
  let hour = ((startHour % 24) + 24) % 24;
  let isPaused = paused;
  let isHarmattan = harmattan;

  const state = {
    hour,
    elevationDeg: 16,
    azimuthDeg: 248,
    sunColor: new THREE.Color(0xffcc7a),
    sunIntensity: 2.35,
    skyZenith: new THREE.Color(0x3a6ea8),
    skyHorizon: new THREE.Color(0xf6d3a4),
    fogColor: new THREE.Color(0xf4cfa0),
    fogDensity: 0.00115,
    hemiIntensity: 0.54,
    exposure: 1.14,
    harmattan: isHarmattan
  };

  function sampleKeyframes(h) {
    let i0 = KEYFRAMES.length - 1;
    let i1 = 0;
    for (let i = 0; i < KEYFRAMES.length; i++) {
      if (h >= KEYFRAMES[i].hour) {
        i0 = i;
        i1 = (i + 1) % KEYFRAMES.length;
      }
    }
    const k0 = KEYFRAMES[i0];
    const k1 = KEYFRAMES[i1];
    let span = k1.hour - k0.hour;
    if (span <= 0) span += 24;
    let elapsed = h - k0.hour;
    if (elapsed < 0) elapsed += 24;
    const t = span > 0 ? Math.min(1, Math.max(0, elapsed / span)) : 0;

    state.hour = h;
    state.elevationDeg = k0.elevationDeg + (k1.elevationDeg - k0.elevationDeg) * t;
    state.azimuthDeg = k0.azimuthDeg + (k1.azimuthDeg - k0.azimuthDeg) * t;
    state.sunIntensity = k0.sunIntensity + (k1.sunIntensity - k0.sunIntensity) * t;
    state.fogDensity = k0.fogDensity + (k1.fogDensity - k0.fogDensity) * t;
    state.hemiIntensity = k0.hemiIntensity + (k1.hemiIntensity - k0.hemiIntensity) * t;
    state.exposure = k0.exposure + (k1.exposure - k0.exposure) * t;

    state.sunColor.copy(_cA.setHex(k0.sunColor)).lerp(_cB.setHex(k1.sunColor), t);
    state.skyZenith.copy(_cA.setHex(k0.skyZenith)).lerp(_cB.setHex(k1.skyZenith), t);
    state.skyHorizon.copy(_cA.setHex(k0.skyHorizon)).lerp(_cB.setHex(k1.skyHorizon), t);
    state.fogColor.copy(_cA.setHex(k0.fogColor)).lerp(_cB.setHex(k1.fogColor), t);

    // Harmattan overlay (§5.2): fog density ×3, colour #d8c9a8, sun intensity ×0.7.
    state.harmattan = isHarmattan;
    if (isHarmattan) {
      state.fogDensity *= 3;
      state.fogColor.lerp(_cA.setHex(0xd8c9a8), 0.78);
      state.skyHorizon.lerp(_cA.setHex(0xd8c9a8), 0.65);
      state.sunIntensity *= 0.7;
    }
  }

  sampleKeyframes(hour);

  return {
    state,
    setHour(nextHour) {
      hour = ((nextHour % 24) + 24) % 24;
      sampleKeyframes(hour);
    },
    getHour() {
      return hour;
    },
    setPaused(p) {
      isPaused = !!p;
    },
    setHarmattan(enabled) {
      isHarmattan = !!enabled;
      sampleKeyframes(hour);
    },
    update(dt) {
      if (!isPaused) {
        hour = (hour + (dt * GAME_SECONDS_PER_REAL_SECOND) / 3600) % 24;
      }
      sampleKeyframes(hour);
    },
    dispose() {}
  };
}
