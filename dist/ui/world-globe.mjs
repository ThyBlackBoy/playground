// Full World Globe Labels & Locked-Regions Helper for MapLibre 3D Globe.
//
// Shows all continents & major countries with natural names across the spinning
// Earth while clearly keeping non-Nigerian regions marked as Locked (Coming Soon)
// and highlighting Nigeria as the currently unlocked 3D playable region.

export const WORLD_CONTINENT_LABELS = Object.freeze([
  { name: 'AFRICA', lat: 5.5, lng: 20.5, kind: 'continent' },
  { name: 'EUROPE', lat: 50.5, lng: 14.0, kind: 'continent' },
  { name: 'ASIA', lat: 36.0, lng: 88.0, kind: 'continent' },
  { name: 'NORTH AMERICA', lat: 44.0, lng: -101.0, kind: 'continent' },
  { name: 'SOUTH AMERICA', lat: -14.0, lng: -59.0, kind: 'continent' },
  { name: 'AUSTRALIA', lat: -25.0, lng: 134.0, kind: 'continent' }
]);

export const WORLD_COUNTRY_LABELS = Object.freeze([
  { name: 'Ghana', lat: 7.9, lng: -1.1 },
  { name: 'Cameroon', lat: 5.7, lng: 12.7 },
  { name: 'Benin', lat: 9.5, lng: 2.2 },
  { name: 'Niger', lat: 17.2, lng: 9.4 },
  { name: 'Chad', lat: 15.2, lng: 18.7 },
  { name: 'Côte d’Ivoire', lat: 7.6, lng: -5.5 },
  { name: 'Senegal', lat: 14.5, lng: -14.4 },
  { name: 'Morocco', lat: 31.8, lng: -6.5 },
  { name: 'Egypt', lat: 26.8, lng: 30.8 },
  { name: 'Ethiopia', lat: 9.0, lng: 39.5 },
  { name: 'Kenya', lat: 0.4, lng: 37.9 },
  { name: 'DR Congo', lat: -2.8, lng: 23.6 },
  { name: 'South Africa', lat: -29.0, lng: 24.5 },
  { name: 'United Kingdom', lat: 54.0, lng: -2.0 },
  { name: 'France', lat: 46.6, lng: 2.2 },
  { name: 'Germany', lat: 51.2, lng: 10.4 },
  { name: 'Spain', lat: 40.3, lng: -3.7 },
  { name: 'Saudi Arabia', lat: 24.0, lng: 45.0 },
  { name: 'UAE', lat: 24.2, lng: 54.4 },
  { name: 'India', lat: 21.0, lng: 78.9 },
  { name: 'China', lat: 35.8, lng: 104.1 },
  { name: 'Japan', lat: 36.2, lng: 138.2 },
  { name: 'United States', lat: 39.5, lng: -98.5 },
  { name: 'Canada', lat: 56.1, lng: -106.3 },
  { name: 'Brazil', lat: -10.8, lng: -53.0 },
  { name: 'Argentina', lat: -36.5, lng: -64.0 }
]);

/**
 * Mounts continent & locked-country labels onto the MapLibre 3D globe and returns
 * a zoom-sync helper so labels appear cleanly at world/continental zoom and fade
 * out once zoomed inside Nigeria.
 */
export function mountWorldGlobeLabels(map, onSelectLocked) {
  const continentEls = [];
  const countryEls = [];

  for (const c of WORLD_CONTINENT_LABELS) {
    const el = document.createElement('div');
    el.className = 'map-continent-label';
    el.textContent = c.name;
    el.style.cssText = [
      'font:900 11px ui-sans-serif,system-ui,sans-serif',
      'letter-spacing:0.18em',
      'color:rgba(42,56,66,0.68)',
      'text-shadow:0 1px 4px rgba(255,255,255,0.85)',
      'pointer-events:none',
      'white-space:nowrap'
    ].join(';');
    continentEls.push(el);
    new window.maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([c.lng, c.lat])
      .addTo(map);
  }

  for (const co of WORLD_COUNTRY_LABELS) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'map-locked-country';
    el.textContent = `${co.name} 🔒`;
    el.title = `${co.name} — Locked (Coming in future expansions)`;
    el.style.cssText = [
      'border:1px solid rgba(28,31,34,0.28)',
      'background:rgba(244,239,230,0.78)',
      'color:#3f484f',
      'padding:2px 6px',
      'border-radius:999px',
      'font:700 9.5px ui-sans-serif,system-ui,sans-serif',
      'cursor:pointer',
      'white-space:nowrap',
      'backdrop-filter:blur(2px)'
    ].join(';');
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (onSelectLocked) onSelectLocked(co.name, 'Locked Region', co.lat, co.lng);
    });
    countryEls.push(el);
    new window.maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([co.lng, co.lat])
      .addTo(map);
  }

  function syncVisibility() {
    const z = map.getZoom();
    const showCont = z < 3.6;
    const showCountries = z >= 2.2 && z < 5.4;
    for (let i = 0; i < continentEls.length; i++) {
      continentEls[i].style.display = showCont ? '' : 'none';
    }
    for (let i = 0; i < countryEls.length; i++) {
      countryEls[i].style.display = showCountries ? '' : 'none';
    }
  }

  syncVisibility();
  return { syncVisibility };
}
