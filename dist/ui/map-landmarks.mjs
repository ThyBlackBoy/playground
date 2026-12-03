import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { THIRD_MAINLAND_WAYPOINTS } from '../world/bridges.mjs';
import { latLngToLocal } from '../world/geo.mjs';
import { HERO_SPECS } from '../world/landmarks/nigeria-heroes.mjs';

const MIN_ZOOM = 12.5;

function buildBridge() {
  const origin = THIRD_MAINLAND_WAYPOINTS[0];
  const points = THIRD_MAINLAND_WAYPOINTS.map(({ lat, lng }) => latLngToLocal(lat, lng, origin));
  const segments = points.slice(1).map((point, index) => {
    const previous = points[index];
    const dx = point.x - previous.x;
    const dz = point.z - previous.z;
    return new THREE.BoxGeometry(32, 2, Math.hypot(dx, dz) + 9)
      .rotateY(Math.atan2(dx, dz))
      .translate((previous.x + point.x) / 2, 11.5, (previous.z + point.z) / 2);
  });
  const geometry = mergeGeometries(segments);
  segments.forEach((segment) => segment.dispose());
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#777977' }));
}

export function attachMapLandmarks(map) {
  const camera = new THREE.Camera();
  const scene = new THREE.Scene();
  const light = new THREE.DirectionalLight(0xfff2df, 2.1);
  light.position.set(-190, 360, -350);
  scene.add(light, new THREE.HemisphereLight(0xe9f1ff, 0xd3bd9b, 1.6));
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  const modelMatrix = new THREE.Matrix4();
  const bridge = {
    ...THIRD_MAINLAND_WAYPOINTS[0],
    cullLat: 6.505, cullLng: 3.407, radius: 0.052,
    build: buildBridge
  };
  const entries = [...HERO_SPECS, bridge].map((spec) => ({ spec, mesh: null }));
  let renderer;

  map.addLayer({
    id: 'gwn-landmark-models',
    type: 'custom',
    renderingMode: '3d',
    onAdd(_map, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
    },
    render(_gl, args) {
      if (map.getZoom() < MIN_ZOOM || !map.transform?.getMatrixForModel) return;
      const bounds = map.getBounds();
      renderer.resetState();
      for (const entry of entries) {
        const { spec } = entry;
        const radius = spec.radius ?? 0.003;
        const lat = spec.cullLat ?? spec.lat;
        const lng = spec.cullLng ?? spec.lng;
        if (lat + radius < bounds.getSouth() || lat - radius > bounds.getNorth()
          || lng + radius < bounds.getWest() || lng - radius > bounds.getEast()) continue;
        entry.mesh ??= spec.build(material);
        const transform = map.transform.getMatrixForModel([spec.lng, spec.lat], 0);
        camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix)
          .multiply(modelMatrix.fromArray(transform));
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        scene.add(entry.mesh);
        renderer.render(scene, camera);
        scene.remove(entry.mesh);
      }
    },
    onRemove() {
      for (const { mesh, spec } of entries) {
        mesh?.traverse((object) => { if (object.isMesh) object.geometry.dispose(); });
        if (spec === bridge) mesh?.material.dispose();
      }
      material.dispose();
      renderer?.dispose();
    }
  }, 'om-water-labels');
}
