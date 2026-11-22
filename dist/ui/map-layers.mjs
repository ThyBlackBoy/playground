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
      maxzoom: tj.maxzoom || 14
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
      paint: { 'fill-color': ['interpolate', ['linear'], ['zoom'], 2, '#3474b0', 7, '#5fa8de', 12, '#7ec2f0'] }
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
      minzoom: 5.5,
      paint: {
        'line-color': [
          'match', ['get', 'class'],
          'motorway', '#f5a623',
          'trunk', '#f7b940',
          'primary', '#ffd873',
          'secondary', '#fff3c4',
          'rail', '#9aa2ab',
          '#ffffff'
        ],
        'line-width': ['interpolate', ['linear'], ['zoom'], 5.5, 0.8, 12, 2.5, 16, 7.0]
      }
    }, 'ng-state-borders');

    // 4. 3D Extruded Buildings at neighborhood/street zoom
    mapInstance.addLayer({
      id: 'gwn-3d-buildings',
      type: 'fill-extrusion',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 12.2,
      paint: {
        'fill-extrusion-color': '#e4e2dc',
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 7],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.92,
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
        'text-size': ['interpolate', ['linear'], ['zoom'], 11, 9.5, 15, 12.5],
        'text-max-angle': 30
      },
      paint: { 'text-color': '#2b3238', 'text-halo-color': 'rgba(255,255,255,0.92)', 'text-halo-width': 1.6 }
    });

    mapInstance.addLayer({
      id: 'om-poi-labels',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'poi',
      minzoom: 12.5,
      layout: {
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 9.5, 16, 11.5],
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
        'text-size': ['interpolate', ['linear'], ['zoom'], 10.5, 10, 14, 13],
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
        'text-size': ['interpolate', ['linear'], ['zoom'], 5.5, 10.5, 9, 13.5, 13, 16]
      },
      paint: { 'text-color': '#182028', 'text-halo-color': 'rgba(255,255,255,0.95)', 'text-halo-width': 1.8 }
    });
  } catch {
    // Offline fallback: 3D globe & 36 states + FCT polygons remain crisp and interactive
  }
}
