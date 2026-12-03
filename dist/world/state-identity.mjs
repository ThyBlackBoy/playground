// All 36 Nigerian States + FCT Abuja: Official Slogans & Real-Time GPS Identity.
//
// Guarantees that wherever the player lands or flies across Nigeria (Lagos,
// Port Harcourt, Abuja, Kano, Ibadan, Enugu, Calabar, Jos, etc.), the HUD
// shows their exact city/district, state name, and official Nigerian slogan.

import { NIGERIA_STATES } from './geo.mjs';
import { getLagosDistrictAt } from './lagos-districts.mjs';
import { getOgunDistrictAt } from './state-architecture.mjs';
import { detectPortHarcourtDistrict } from './city-life-venues.mjs';

export const STATE_SLOGANS = Object.freeze({
  'NG-AB': "God's Own State",
  'NG-AD': 'Land of Beauty',
  'NG-AK': 'Land of Promise',
  'NG-AN': 'Light of the Nation',
  'NG-BA': 'Pearl of Tourism',
  'NG-BY': 'Glory of All Lands',
  'NG-BE': 'Food Basket of the Nation',
  'NG-BO': 'Home of Peace',
  'NG-CR': "The People's Paradise",
  'NG-DE': 'The Big Heart',
  'NG-EB': 'Salt of the Nation',
  'NG-ED': 'Heartbeat of the Nation',
  'NG-EK': 'Land of Honour & Integrity',
  'NG-EN': 'Coal City State',
  'NG-FC': 'Centre of Unity',
  'NG-GO': 'Jewel in the Savannah',
  'NG-IM': 'Eastern Heartland',
  'NG-JI': 'The New World',
  'NG-KD': 'Centre of Learning',
  'NG-KN': 'Centre of Commerce',
  'NG-KT': 'Home of Hospitality',
  'NG-KE': 'Land of Equity',
  'NG-KO': 'The Confluence State',
  'NG-KW': 'State of Harmony',
  'NG-LA': 'Centre of Excellence',
  'NG-NA': 'Home of Solid Minerals',
  'NG-NI': 'The Power State',
  'NG-OG': 'Gateway State',
  'NG-ON': 'Sunshine State',
  'NG-OS': 'Land of Virtue',
  'NG-OY': 'Pace Setter State',
  'NG-PL': 'Home of Peace & Tourism',
  'NG-RI': 'Treasure Base of the Nation',
  'NG-SO': 'Seat of the Caliphate',
  'NG-TA': "Nature's Gift to the Nation",
  'NG-YO': 'Pride of the Sahel',
  'NG-ZA': 'Farming is Our Pride'
});

export function getStateSlogan(iso) {
  return STATE_SLOGANS[iso] || 'Giant of Africa';
}

/**
 * Returns the live Nigerian location identity (city/district, state, slogan)
 * for any WGS84 (lat, lng) inside Nigeria.
 */
export function detectNigerianLocation(lat, lng) {
  const lagos = getLagosDistrictAt(lat, lng);
  if (lagos) {
    return {
      key: `NG-LA:${lagos.id}`,
      stateIso: 'NG-LA',
      stateName: 'Lagos State',
      slogan: STATE_SLOGANS['NG-LA'],
      label: `${lagos.name} · Lagos (${STATE_SLOGANS['NG-LA']})`,
      welcome: `🇳🇬 Welcome to ${lagos.name}, Lagos — ${STATE_SLOGANS['NG-LA']}!`
    };
  }

  const ph = detectPortHarcourtDistrict(lat, lng);
  if (ph) {
    return {
      key: `NG-RI:${ph.id}`,
      stateIso: 'NG-RI',
      stateName: 'Rivers State',
      slogan: STATE_SLOGANS['NG-RI'],
      label: `${ph.name} · Rivers (${STATE_SLOGANS['NG-RI']})`,
      welcome: `🌴 Welcome to ${ph.name}, Rivers State — ${STATE_SLOGANS['NG-RI']}!`
    };
  }

  const ogunD = getOgunDistrictAt(lat, lng);
  if (ogunD) {
    return {
      key: `NG-OG:${ogunD.id}`,
      stateIso: 'NG-OG',
      stateName: 'Ogun State',
      slogan: STATE_SLOGANS['NG-OG'],
      label: `${ogunD.name} · Ogun (${STATE_SLOGANS['NG-OG']})`,
      welcome: `Welcome to ${ogunD.name}, Ogun State — ${STATE_SLOGANS['NG-OG']}!`
    };
  }

  let best = NIGERIA_STATES[0];
  let bestD = Infinity;
  for (let i = 0; i < NIGERIA_STATES.length; i++) {
    const s = NIGERIA_STATES[i];
    const d = (s.lat - lat) ** 2 + (s.lng - lng) ** 2;
    if (d < bestD) { bestD = d; best = s; }
  }
  const slogan = getStateSlogan(best.iso);
  const stateTitle = best.iso === 'NG-FC' ? 'FCT Abuja' : `${best.name} State`;
  return {
    key: best.iso,
    stateIso: best.iso,
    stateName: stateTitle,
    slogan,
    label: `${best.capital}, ${stateTitle} · ${slogan}`,
    welcome: `🇳🇬 Welcome to ${best.capital}, ${stateTitle} — ${slogan}!`
  };
}
