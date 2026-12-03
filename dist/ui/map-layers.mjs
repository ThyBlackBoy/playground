import { getOvertureSource } from '../world/overture-source.mjs';
import { NIGERIA_BOUNDS } from '../world/geo.mjs';

const BUILDINGS_ATTRIBUTION = '? <a href="https://overturemaps.org/" target="_blank" rel="noopener">Overture Maps</a> contributors';
const FALLBACK_LAYER = 'gwn-3d-buildings';
const DETAIL_LAYER = 'gwn-detailed-buildings';
const MIN_DETAIL_ZOOM = 12.2;
let protocol;

const fallbackHeight = [
  'match', ['get', 'class'], 'commercial', 12, 'industrial', 9,
  'civic', 9, 'apartments', 11, 5.8
];

async function attachDetailedBuildings(map) {
  const { archive, Protocol, url } = await getOvertureSource();
  await archive.getHeader();
  if (!protocol) {
    protocol = new Protocol();
    window.maplibregl.addProtocol('pmtiles', protocol.tile);
  }
  protocol.add(archive);
  const { minLng, minLat, maxLng, maxLat } = NIGERIA_BOUNDS;
  map.addSource('overture-buildings', {
    type: 'vector', url: `pmtiles://${url}`,
    bounds: [minLng, minLat, maxLng, maxLat], minzoom: 12,
    attribution: BUILDINGS_ATTRIBUTION
  });
  const baseHeight = ['max', 0, ['to-number', ['get', 'min_height'], 0]];
  const height = ['max', ['+', baseHeight, 1], ['to-number', ['coalesce', ['get', 'height'], fallbackHeight], fallbackHeight]];
  const roofColor = ['match', ['slice', ['to-string', ['get', 'id']], -1],
    ['0', '2', 'a', 'c'], '#a97865',
    ['1', '7', 'b'], '#a39a86',
    ['5', '6', 'e'], '#8f99a0', '#c6c6c2'];
  map.addLayer({
    id: DETAIL_LAYER, type: 'fill-extrusion', source: 'overture-buildings',
    'source-layer': 'building', minzoom: MIN_DETAIL_ZOOM,
    filter: ['!=', ['get', 'is_underground'], true],
    paint: {
      'fill-extrusion-color': ['interpolate', ['linear'], ['zoom'],
        12.2, ['case', ['>=', height, 20], '#9fb0c4', '#b7bcc4'],
        15.5, ['case', ['>=', height, 20], '#a0abbd', roofColor]],
      'fill-extrusion-height': height, 'fill-extrusion-base': baseHeight,
      'fill-extrusion-vertical-gradient': true
    }
  }, 'om-water-labels');
  // Keep the base buildings visible until the detailed source has loaded data.
  const sync = () => {
    if (!map.isSourceLoaded('overture-buildings')) return;
    const showDetail = map.getZoom() >= MIN_DETAIL_ZOOM &&
      map.querySourceFeatures('overture-buildings', { sourceLayer: 'building' }).length > 0;
    const next = showDetail ? 'none' : 'visible';
    if (map.getLayoutProperty(FALLBACK_LAYER, 'visibility') !== next) {
      map.setLayoutProperty(FALLBACK_LAYER, 'visibility', next);
    }
  };
  map.on('moveend', sync);
  map.on('idle', sync);
}

// Apple Maps-Grade Vector Cartography Layers for Great Wide Naija (OpenFreeMap OpenMapTiles).
//
// Layers full landuse, beaches, airport runways, complete road hierarchy, 3D extruded buildings,
// AND crisp Noto Sans labels for every Nigerian city, town, neighborhood, village, street name,
// highway, river/lagoon, mountain peak, and Point of Interest (markets, hospitals, malls,
// airports, universities, stadiums, beaches, hotels, mosques, churches) across all 36 states + FCT!

export const PLANET_SOURCE_URL = 'https://tiles.openfreemap.org/planet';
export const MAP_GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

export async function attachLiveOpenFreeMapLayers(mapInstance) {
  try {
    const res = await fetch(PLANET_SOURCE_URL);
    if (!res.ok) return;
    const tj = await res.json();
    if (!mapInstance || !mapInstance.getStyle() || mapInstance.getSource('openmaptiles')) return;

    mapInstance.addSource('openmaptiles', {
      type: 'vector',
      tiles: tj.tiles,
      minzoom: tj.minzoom || 0,
      maxzoom: tj.maxzoom || 14,
      attribution: '? <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors ? <a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a>'
    });

    // 1. Natural landcover, parks, urban landuse & airport runways
    mapInstance.addLayer({
      id: 'om-landcover',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landcover',
      minzoom: 3,
      paint: {
        'fill-color': [
          'match', ['get', 'class'],
          'wood', '#c2dfba',
          'forest', '#b9dab0',
          'grass', '#d1e8c7',
          'sand', '#f2e8cc',
          'wetland', '#c7e2d5',
          '#cde4c5'
        ],
        'fill-opacity': 0.65
      }
    }, 'ng-state-fill');

    mapInstance.addLayer({
      id: 'om-landuse',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landuse',
      minzoom: 8,
      paint: {
        'fill-color': [
          'match', ['get', 'class'],
          'residential', '#eceae4',
          'commercial', '#f3e5dc',
          'retail', '#f5e2d8',
          'industrial', '#e4e2e8',
          'hospital', '#fae1e1',
          'school', '#f5ecd8',
          'university', '#f3ead4',
          'stadium', '#d6ead2',
          'pitch', '#c9e4c5',
          'cemetery', '#d9e5d6',
          '#ebe9e2'
        ],
        'fill-opacity': 0.72
      }
    }, 'ng-state-borders');

    mapInstance.addLayer({
      id: 'om-park',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'park',
      minzoom: 5,
      paint: { 'fill-color': '#bde0b4', 'fill-opacity': 0.72 }
    }, 'ng-state-borders');

    mapInstance.addLayer({
      id: 'om-aeroway',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'aeroway',
      minzoom: 10,
      paint: { 'fill-color': '#d7dae0', 'fill-opacity': 0.88 }
    }, 'ng-state-borders');

    // 2. Water polygons & waterways
    mapInstance.addLayer({
      id: 'om-water',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: { 'fill-color': ['interpolate', ['linear'], ['zoom'], 2, '#3474b0', 7, '#73a9c5', 12, '#95bfcc'] }
    }, 'ng-state-borders');

    mapInstance.addLayer({
      id: 'om-waterway',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'waterway',
      paint: { 'line-color': '#67b2e8', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.9, 14, 4.0] }
    }, 'ng-state-borders');

    mapInstance.addLayer({
      id: 'om-boundary',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['==', ['get', 'admin_level'], 2],
      paint: { 'line-color': '#8c969c', 'line-width': ['interpolate', ['linear'], ['zoom'], 2, 0.9, 6, 1.5], 'line-opacity': 0.72 }
    }, 'ng-state-borders');

    // 3. Complete Apple-style road hierarchy (casing + fill + rail)
    mapInstance.addLayer({
      id: 'om-roads-casing',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['!=', ['get', 'class'], 'ferry'],
      minzoom: 8,
      paint: {
        'line-color': '#c7c3ba',
        'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.8, 12, 4.0, 16, 9.5]
      }
    }, 'ng-state-borders');

    mapInstance.addLayer({
      id: 'om-roads',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      filter: ['!=', ['get', 'class'], 'ferry'],
      minzoom: 5.5,
      paint: {
        'line-color': [
          'match', ['get', 'class'],
          'motorway', '#d9a964',
          'trunk', '#e3bf82',
          'primary', '#ffd873',
          'secondary', '#fff3c4',
          'rail', '#9aa2ab',
          '#ffffff'
        ],
        'line-width': ['interpolate', ['linear'], ['zoom'], 5.5, 0.8, 12, 2.5, 16, 7.0]
      }
    }, 'ng-state-borders');

    // 4. 3D Extruded Buildings, visible from district zoom nationwide (height-exaggerated far, true near)
    const gwnBldHeight = ['to-number', ['coalesce', ['get', 'render_height'], ['get', 'height'], fallbackHeight], fallbackHeight];
    mapInstance.addLayer({
      id: 'gwn-3d-buildings',
      type: 'fill-extrusion',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 10.6,
      paint: {
        'fill-extrusion-color': ['match', ['get', 'class'],
          'commercial', '#cfd6dd', 'retail', '#d3d5d2', 'office', '#c3ccd4', 'hotel', '#d8cfc0',
          'industrial', '#b9bec4', 'school', '#ddd5c2', 'hospital', '#e0d4d2', 'church', '#e3dccf',
          'residential', '#d6cfc2', 'apartments', '#cfc9bd', 'house', '#d8cdb8', '#c9c7bf'],
        'fill-extrusion-height': ['*', gwnBldHeight, ['interpolate', ['linear'], ['zoom'], 10.6, 2.1, 12.5, 1.35, 14, 1.0]],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': ['interpolate', ['linear'], ['zoom'], 10.6, 0.96, 14, 0.92],
        'fill-extrusion-vertical-gradient': true
      }
    });

    // 5. Crisp Apple-Maps-style Labels: Water, Streets, POIs, Neighborhoods, Towns & Cities
    mapInstance.addLayer({
      id: 'om-water-labels',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'water_name',
      minzoom: 6,
      layout: {
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 6, 10, 12, 13],
        'text-letter-spacing': 0.12
      },
      paint: { 'text-color': '#1e5b8c', 'text-halo-color': 'rgba(255,255,255,0.85)', 'text-halo-width': 1.4 }
    });

    mapInstance.addLayer({
      id: 'om-street-labels',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'transportation_name',
      minzoom: 11,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 11, 8.5, 15, 11.0],
        'text-max-angle': 30
      },
      paint: { 'text-color': '#2b3238', 'text-halo-color': 'rgba(255,255,255,0.92)', 'text-halo-width': 1.6 }
    });

    mapInstance.addLayer({
      id: 'om-poi-labels',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'poi',
      minzoom: 12.0,
      layout: {
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 8.0, 16, 10.0],
        'text-max-width': 9,
        'text-optional': true
      },
      paint: {
        'text-color': [
          'match', ['get', 'class'],
          'hospital', '#b8252a',
          'park', '#266b3a',
          'school', '#7a521d',
          'college', '#7a521d',
          'stadium', '#266b3a',
          'shop', '#7d3c8c',
          'lodging', '#1d5f8f',
          '#3a444d'
        ],
        'text-halo-color': 'rgba(255,255,255,0.92)',
        'text-halo-width': 1.5
      }
    });

    mapInstance.addLayer({
      id: 'om-place-neighborhoods',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      minzoom: 10.5,
      filter: ['in', ['get', 'class'], ['literal', ['suburb', 'quarter', 'neighbourhood', 'village', 'hamlet']]],
      layout: {
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 10.5, 8.5, 14, 11.0],
        'text-transform': 'uppercase',
        'text-letter-spacing': 0.06
      },
      paint: { 'text-color': '#49545e', 'text-halo-color': 'rgba(255,255,255,0.9)', 'text-halo-width': 1.6 }
    });

    mapInstance.addLayer({
      id: 'om-place-cities',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      minzoom: 5.5,
      filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
      layout: {
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Bold'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 5.5, 9.0, 9, 11.5, 13, 14]
      },
      paint: { 'text-color': '#182028', 'text-halo-color': 'rgba(255,255,255,0.95)', 'text-halo-width': 1.8 }
    });
    attachDetailedBuildings(mapInstance).catch(() => {});
    import('./map-landmarks.mjs').then(({ attachMapLandmarks }) => {
      if (!mapInstance.getLayer('gwn-landmark-models')) attachMapLandmarks(mapInstance);
    }).catch(() => {});
  } catch {
    // Offline fallback: 3D globe & 36 states + FCT polygons remain crisp and interactive
  }
}
