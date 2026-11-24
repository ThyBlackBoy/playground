// Game clock, 6 interpolated day/night keyframes, and Harmattan weather overlay (§5.2, §12).
//
// Starts at goldenHour (17.5 = 17:30) for M0 so the player spawns on a warm Ghibli-lit
// Nigerian hillside right out of the box.

import * as THREE from 'three';

export const GAME_SECONDS_PER_REAL_SECOND = 40;
export const GOLDEN_HOUR = 14.5;
export const SEASONS = Object.freeze(['sunny', 'harmattan', 'rainy', 'snow']);
export const MONTHS = Object.freeze([
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
]);

/** Maps calendar month (1..12) to its season (Charlie-style calendar rewind). */
export function seasonForMonth(monthNum) {
  const m = Math.max(1, Math.min(12, Math.floor(monthNum)));
  if (m === 1) return 'snow';
  if (m >= 2 && m <= 4) return 'sunny';
  if (m >= 5 && m <= 10) return 'rainy';
  return 'harmattan'; // Nov–Dec
}

export function defaultMonthForSeason(season) {
  if (season === 'snow') return 1;
  if (season === 'rainy') return 8; // August peak
  if (season === 'harmattan') return 12; // December Harmattan
  return 3; // March sunny dry season
}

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
    elevationDeg: 42,
    azimuthDeg: 105,
    sunColor: 0xfffaf0,
    sunIntensity: 2.65,
    skyZenith: 0x1e78cf,
    skyHorizon: 0xbde0f8,
    fogColor: 0xcbe6f8,
    fogDensity: 0.00020,
    hemiIntensity: 0.64,
    exposure: 1.06
  },
  {
    name: 'noon',
    hour: 13.0,
    elevationDeg: 68,
    azimuthDeg: 165,
    sunColor: 0xfffdf5,
    sunIntensity: 2.85,
    skyZenith: 0x1870c8,
    skyHorizon: 0xb8dff8,
    fogColor: 0xc8e4f7,
    fogDensity: 0.00017,
    hemiIntensity: 0.68,
    exposure: 1.06
  },
  {
    name: 'goldenHour',
    hour: 17.5,
    elevationDeg: 18,
    azimuthDeg: 248,
    sunColor: 0xffd088,
    sunIntensity: 2.55,
    skyZenith: 0x2a69b0,
    skyHorizon: 0xf4d2a6,
    fogColor: 0xebd0aa,
    fogDensity: 0.00028,
    hemiIntensity: 0.58,
    exposure: 1.12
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
const _cSeason = new THREE.Color();

export function createTime({ startHour = GOLDEN_HOUR, paused = true, harmattan = false, season = 'sunny' } = {}) {
  let hour = ((startHour % 24) + 24) % 24;
  let isPaused = paused;
  let targetSeason = harmattan ? 'harmattan' : (SEASONS.includes(season) ? season : 'sunny');
  let month = defaultMonthForSeason(targetSeason);
  const weights = {
    sunny: targetSeason === 'sunny' ? 1 : 0,
    harmattan: targetSeason === 'harmattan' ? 1 : 0,
    rainy: targetSeason === 'rainy' ? 1 : 0,
    snow: targetSeason === 'snow' ? 1 : 0
  };
  let lightningTimer = 3.2;
  let lightningFlash = 0;

  const state = {
    hour,
    month,
    monthName: MONTHS[month - 1],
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
    harmattan: targetSeason === 'harmattan',
    season: targetSeason,
    seasonWeights: weights,
    windStrength: 0.24,
    lightningFlash: 0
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

    // Smoothly blend seasonal atmosphere overlays (Sunny, Harmattan, Rainy Storm, Winter Snow)
    state.season = targetSeason;
    state.harmattan = weights.harmattan > 0.5;
    state.windStrength = 0.24 * weights.sunny + 0.42 * weights.harmattan + 0.78 * weights.rainy + 0.36 * weights.snow;
    state.lightningFlash = lightningFlash;

    if (weights.harmattan > 0.001) {
      const w = weights.harmattan;
      state.fogDensity *= (1 + 2.0 * w);
      state.fogColor.lerp(_cSeason.setHex(0xd8c9a8), 0.78 * w);
      state.skyHorizon.lerp(_cSeason.setHex(0xd8c9a8), 0.65 * w);
      state.sunIntensity *= (1 - 0.30 * w);
    }
    if (weights.rainy > 0.001) {
      const w = weights.rainy;
      state.fogDensity *= (1 + 2.2 * w);
      state.skyZenith.lerp(_cSeason.setHex(0x27394c), 0.82 * w);
      state.skyHorizon.lerp(_cSeason.setHex(0x637688), 0.82 * w);
      state.fogColor.lerp(_cSeason.setHex(0x5b6e80), 0.82 * w);
      state.sunColor.lerp(_cSeason.setHex(0xb8cadc), 0.75 * w);
      state.sunIntensity *= (1 - 0.58 * w);
      state.hemiIntensity = state.hemiIntensity * (1 - 0.22 * w) + lightningFlash * 1.4;
      if (lightningFlash > 0.02) {
        state.skyHorizon.lerp(_cSeason.setHex(0xe8f2ff), lightningFlash * 0.65);
        state.fogColor.lerp(_cSeason.setHex(0xd8e8fa), lightningFlash * 0.5);
      }
    }
    if (weights.snow > 0.001) {
      const w = weights.snow;
      state.fogDensity *= (1 + 1.8 * w);
      state.skyZenith.lerp(_cSeason.setHex(0x7ea2c8), 0.72 * w);
      state.skyHorizon.lerp(_cSeason.setHex(0xdfe9f4), 0.84 * w);
      state.fogColor.lerp(_cSeason.setHex(0xdbe6f2), 0.84 * w);
      state.sunColor.lerp(_cSeason.setHex(0xf2f7ff), 0.72 * w);
      state.sunIntensity *= (1 - 0.16 * w);
      state.hemiIntensity *= (1 + 0.18 * w);
    }
  }

  function setSeason(nextSeason, instant = false, syncMonth = true) {
    if (!SEASONS.includes(nextSeason)) return;
    targetSeason = nextSeason;
    if (syncMonth) {
      month = defaultMonthForSeason(nextSeason);
      state.month = month;
      state.monthName = MONTHS[month - 1];
    }
    if (instant) {
      for (const s of SEASONS) weights[s] = s === targetSeason ? 1 : 0;
      lightningFlash = 0;
    }
    sampleKeyframes(hour);
  }

  function setMonth(nextMonth, instant = false) {
    const m = Math.max(1, Math.min(12, Math.round(nextMonth)));
    month = m;
    state.month = m;
    state.monthName = MONTHS[m - 1];
    setSeason(seasonForMonth(m), instant, false);
  }

  sampleKeyframes(hour);

  return {
    state,
    seasons: SEASONS,
    months: MONTHS,
    setHour(nextHour) {
      hour = ((nextHour % 24) + 24) % 24;
      sampleKeyframes(hour);
    },
    getHour() {
      return hour;
    },
    setMonth,
    getMonth() {
      return month;
    },
    isPaused() {
      return isPaused;
    },
    setPaused(p) {
      isPaused = !!p;
    },
    setSeason,
    getSeason() {
      return targetSeason;
    },
    cycleSeason() {
      const idx = (SEASONS.indexOf(targetSeason) + 1) % SEASONS.length;
      setSeason(SEASONS[idx], false);
      return targetSeason;
    },
    setHarmattan(enabled) {
      setSeason(enabled ? 'harmattan' : 'sunny', true);
    },
    update(dt) {
      const safeDt = Math.min(0.05, Math.max(0, dt || 0));
      if (!isPaused) {
        hour = (hour + (safeDt * GAME_SECONDS_PER_REAL_SECOND) / 3600) % 24;
      }
      const alpha = 1 - Math.exp(-2.8 * safeDt);
      for (const s of SEASONS) {
        const want = s === targetSeason ? 1 : 0;
        weights[s] += (want - weights[s]) * alpha;
        if (Math.abs(want - weights[s]) < 0.002) weights[s] = want;
      }
      // Subtle tropical lightning flashes during Rainy Season
      if (weights.rainy > 0.65 && safeDt > 0) {
        lightningTimer -= safeDt;
        if (lightningTimer <= 0) {
          lightningFlash = 0.85;
          lightningTimer = 4.5 + ((Math.sin(hour * 91.7) * 0.5 + 0.5) * 5.0);
        }
      }
      lightningFlash *= Math.exp(-7.5 * safeDt);
      if (lightningFlash < 0.01) lightningFlash = 0;

      sampleKeyframes(hour);
    },
    dispose() {}
  };
}
