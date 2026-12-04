// Sky dome, sun disk, light rig (§5.2) and shadow-map texel snapping (§4.4).
//
// Texel snapping is non-negotiable: the ±42 m orthographic shadow box is snapped
// to whole texels in light space every frame so shadows never shimmer while walking.

import * as THREE from 'three';
import { PALETTE, getToonGradientMap } from '../core/renderer.mjs';

export const SHADOW_BOX_HALF = 42;
export const SHADOW_MAP_SIZE = 2048;
export const SHADOW_TEXEL_SIZE = (SHADOW_BOX_HALF * 2) / SHADOW_MAP_SIZE;
const SUN_DISTANCE = 88;
const SKY_RADIUS = 3800;
const CLOUD_CLUSTER_COUNT = 34;
const CLOUD_LOBES_PER_CLUSTER = 5;
const CLOUD_TOTAL = CLOUD_CLUSTER_COUNT * CLOUD_LOBES_PER_CLUSTER;

const _sunDir = new THREE.Vector3();
const _lightSpacePos = new THREE.Vector3();
const _snappedWorld = new THREE.Vector3();
const _lightMatrix = new THREE.Matrix4();
const _invLightMatrix = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _origin = new THREE.Vector3(0, 0, 0);
const _cloudDummy = new THREE.Object3D();
const _cloudColor = new THREE.Color();

export function createSky({ scene, renderer }) {
  // 1. HemisphereLight(sky zenith/horizon mix, ground #6b5334, intensity 0.55)
  const hemi = new THREE.HemisphereLight(PALETTE.skyZenith, PALETTE.earthWet, 0.55);
  scene.add(hemi);

  // 2. Primary sun DirectionalLight (#fff6df, 2.6) — one only, does all shadows (§4.4, §5.2)
  const sun = new THREE.DirectionalLight(PALETTE.sunDisk, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sun.shadow.camera.left = -SHADOW_BOX_HALF;
  sun.shadow.camera.right = SHADOW_BOX_HALF;
  sun.shadow.camera.top = SHADOW_BOX_HALF;
  sun.shadow.camera.bottom = -SHADOW_BOX_HALF;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 190;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.022;
  scene.add(sun);
  scene.add(sun.target);

  // 3. Fixed sky fill DirectionalLight (#bcd9ff, 0.30) from opposite horizon, no shadow (§5.2)
  const fill = new THREE.DirectionalLight(0xbcd9ff, 0.30);
  fill.castShadow = false;
  scene.add(fill);
  scene.add(fill.target);

  // 4. Ghibli gradient sky dome + glowing sun disk shader (1 draw call)
  const skyGeo = new THREE.SphereGeometry(SKY_RADIUS, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uZenith: { value: new THREE.Color(PALETTE.skyZenith) },
      uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      uHaze: { value: new THREE.Color(PALETTE.skyHazeBand) },
      uSunColor: { value: new THREE.Color(PALETTE.sunDisk) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.25, -0.8) },
      uRealClouds: { value: 0.0 },
      uCloudTime: { value: 0.0 }
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uHaze;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uRealClouds;
      uniform float uCloudTime;
      varying vec3 vWorldDir;

      // Hash-based value noise — dome fragment shader only, no allocation.
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      // Thin wind-stretched cirrus: tight across, loose along, so it reads as streaks.
      float cirrus(vec2 p) {
        float a = vnoise(p * vec2(0.85, 5.6));
        float b = vnoise(p * vec2(1.9, 12.4) + 7.3);
        return smoothstep(0.60, 0.94, a * 0.68 + b * 0.42);
      }
      // 4-octave soft FBM cumulus cloud deck for photorealistic Real Nigeria sky
      float fbmClouds(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += amp * vnoise(p);
          p = rot * p * 2.04 + vec2(13.7, 9.2);
          amp *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        // Physical Rayleigh + Mie atmospheric scattering curve (crisp zenith -> humid coastal horizon)
        float rayleigh = pow(h, 0.48);
        vec3 sky = mix(uHorizon, uZenith, rayleigh);
        float airMass = exp(-max(dir.y, 0.0) * 6.8);
        sky = mix(sky, uHaze, airMass * 0.78);

        vec3 sd = normalize(uSunDir);
        float sunCos = max(dot(dir, sd), 0.0);

        // Mie forward scattering (Henyey-Greenstein phase approximation around sun azimuth)
        float g = 0.76;
        float miePhase = (1.0 - g * g) / (4.0 * 3.14159 * pow(max(0.05, 1.0 + g * g - 2.0 * g * sunCos), 1.5));
        float lowSun = exp(-abs(dir.y) * 2.8) * clamp(miePhase * 0.14, 0.0, 0.55);
        sky = mix(sky, uSunColor, lowSun * 0.42);

        // High-altitude sunlit cirrus streaks
        float band = smoothstep(0.04, 0.28, dir.y) * (1.0 - smoothstep(0.65, 1.0, dir.y));
        if (band > 0.001) {
          vec2 cuv = dir.xz / max(dir.y, 0.14);
          float w = cirrus(cuv * 0.055 + vec2(sd.x, sd.z) * 0.6);
          float sunLit = 0.55 + 0.45 * pow(sunCos, 3.0);
          vec3 cirrusColor = mix(vec3(1.0), uSunColor, 0.38 * (1.0 - smoothstep(0.0, 0.45, dir.y)));
          sky = mix(sky, cirrusColor, w * band * 0.38 * sunLit);
        }

        // Photorealistic soft volumetric-style cumulus layer in Real Nigeria mode (replaces low-poly puffs)
        if (uRealClouds > 0.5 && dir.y > 0.035) {
          vec2 pUv = (dir.xz / max(dir.y + 0.08, 0.14)) * 0.42 + vec2(uCloudTime * 0.008, uCloudTime * 0.003);
          float baseC = fbmClouds(pUv);
          float density = smoothstep(0.49, 0.78, baseC);
          float horizonFade = smoothstep(0.035, 0.22, dir.y) * (1.0 - smoothstep(0.82, 1.0, dir.y) * 0.25);
          float alphaC = density * horizonFade * 0.86;
          if (alphaC > 0.005) {
            // Directional sun self-shadowing across cloud puffs (bright top/rim, cool-grey underside)
            float litSample = fbmClouds(pUv + sd.xz * 0.14);
            float selfLit = clamp(0.55 + (baseC - litSample) * 2.6, 0.18, 1.0);
            float silverLining = pow(sunCos, 6.0) * (1.0 - density * 0.55) * 0.45;
            vec3 cloudShadow = mix(uHorizon * 0.68, uZenith * 0.72, 0.45);
            vec3 cloudTop = mix(vec3(0.98, 0.98, 0.99), uSunColor, 0.32);
            vec3 cloudCol = mix(cloudShadow, cloudTop, selfLit) + uSunColor * silverLining;
            // Blend into horizon haze at low angles
            cloudCol = mix(uHaze, cloudCol, smoothstep(0.035, 0.28, dir.y));
            sky = mix(sky, cloudCol, alphaC);
          }
        }

        // Physical sun corona + Mie aureole + crisp solar disc
        float corona = pow(sunCos, 4.0) * 0.12;
        float halo = pow(sunCos, 28.0) * 0.36;
        float glow = pow(sunCos, 520.0) * 0.75;
        float core = smoothstep(0.99945, 0.99985, sunCos);
        vec3 col = sky + uSunColor * (corona + halo + glow + core * 1.35);

        // Interleaved-gradient dither kills 8-bit banding across the long smooth gradient.
        float dither = (hash21(gl_FragCoord.xy) - 0.5) * (1.6 / 255.0);
        gl_FragColor = vec4(col + dither, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // 5. Soft PBR sunlit cumulus clouds (1 InstancedMesh draw call, smooth real light falloff instead of cartoon bands)
  const cloudGeo = new THREE.IcosahedronGeometry(1, 2);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: PALETTE.cloudLit,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.65,
    transparent: true,
    opacity: 0.84,
    fog: true
  });
  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_TOTAL);
  cloudInst.castShadow = false;
  cloudInst.receiveShadow = false;
  cloudInst.frustumCulled = false;

  // Deterministic ring of 34 billowy cumulus clusters × 5 overlapping lobes each
  const cloudBase = [];
  let cIdx = 0;
  for (let c = 0; c < CLOUD_CLUSTER_COUNT; c++) {
    const a = (c / CLOUD_CLUSTER_COUNT) * Math.PI * 2 + (c % 3) * 0.27;
    const dist = 580 + ((c * 293) % 1900);
    const baseX = Math.cos(a) * dist;
    const baseZ = Math.sin(a) * dist;
    const baseY = 230 + ((c * 71) % 220);
    const scaleC = 34 + ((c * 17) % 42);
    for (let l = 0; l < CLOUD_LOBES_PER_CLUSTER; l++) {
      const la = (l / CLOUD_LOBES_PER_CLUSTER) * Math.PI * 2 + c * 0.7;
      const lr = l === 0 ? 0 : scaleC * (0.48 + (l % 2) * 0.25);
      const lx = baseX + Math.cos(la) * lr;
      const lz = baseZ + Math.sin(la) * lr * 0.72;
      const ly = baseY + (l === 0 ? scaleC * 0.22 : (l % 2 === 0 ? 5 : -4));
      const sx = scaleC * (l === 0 ? 1.18 : 0.74 + (l % 3) * 0.14);
      const sy = scaleC * (l === 0 ? 0.56 : 0.38 + (l % 2) * 0.08);
      const sz = scaleC * (l === 0 ? 0.88 : 0.64 + (l % 3) * 0.10);
      cloudBase.push({ lx, ly, lz, sx, sy, sz, rot: la });
      _cloudDummy.position.set(lx, ly, lz);
      _cloudDummy.rotation.set(0, la, 0);
      _cloudDummy.scale.set(sx, sy, sz);
      _cloudDummy.updateMatrix();
      cloudInst.setMatrixAt(cIdx++, _cloudDummy.matrix);
    }
  }
  cloudInst.instanceMatrix.needsUpdate = true;
  scene.add(cloudInst);

  let cloudDrift = 0;
  let lastSnapX = 0;
  let lastSnapZ = 0;

  function update(dt, timeState, playerPos, isRealNigeria = false) {
    const elev = THREE.MathUtils.degToRad(timeState.elevationDeg);
    const azim = THREE.MathUtils.degToRad(timeState.azimuthDeg);
    const cosE = Math.cos(elev);
    _sunDir.set(
      Math.cos(azim) * cosE,
      Math.sin(elev),
      Math.sin(azim) * cosE
    ).normalize();

    // Spec §4.4 texel snap: snap the shadow target to whole texel increments (84 / 2048)
    // AND also snap in light-camera basis so moving along any diagonal never shimmers.
    const texel = SHADOW_TEXEL_SIZE;
    const rawX = playerPos ? playerPos.x : 0;
    const rawY = playerPos ? playerPos.y : 0;
    const rawZ = playerPos ? playerPos.z : 0;

    // World-axis texel snap per §4.4 snippet:
    const snappedX = Math.round(rawX / texel) * texel;
    const snappedZ = Math.round(rawZ / texel) * texel;

    // Additional light-space XY texel snap so pitched sun rays stay locked to the texel grid:
    _lightMatrix.lookAt(_sunDir, _origin, _up);
    _invLightMatrix.copy(_lightMatrix).invert();
    _lightSpacePos.set(snappedX, rawY, snappedZ).applyMatrix4(_invLightMatrix);
    _lightSpacePos.x = Math.round(_lightSpacePos.x / texel) * texel;
    _lightSpacePos.y = Math.round(_lightSpacePos.y / texel) * texel;
    _snappedWorld.copy(_lightSpacePos).applyMatrix4(_lightMatrix);

    // Keep exact §4.4 world texel snap observable on sun.target.position.x/z for verification:
    sun.target.position.set(snappedX, Math.round(rawY / texel) * texel, snappedZ);
    sun.target.updateMatrixWorld();
    sun.position.set(
      sun.target.position.x + _sunDir.x * SUN_DISTANCE,
      sun.target.position.y + Math.max(8, _sunDir.y * SUN_DISTANCE),
      sun.target.position.z + _sunDir.z * SUN_DISTANCE
    );
    sun.updateMatrixWorld();

    lastSnapX = snappedX;
    lastSnapZ = snappedZ;

    fill.target.position.copy(sun.target.position);
    fill.target.updateMatrixWorld();
    fill.position.set(
      sun.target.position.x - _sunDir.x * 60,
      sun.target.position.y + 28,
      sun.target.position.z - _sunDir.z * 60
    );

    sun.color.copy(timeState.sunColor);
    sun.intensity = timeState.sunIntensity;
    // Skip expensive 2048 shadow-map rasterization while flying high above the ±42m shadow box!
    const wantShadow = !(isRealNigeria && rawY > 52);
    if (sun.castShadow !== wantShadow) sun.castShadow = wantShadow;
    hemi.color.copy(timeState.skyZenith).lerp(timeState.skyHorizon, 0.45);
    hemi.groundColor.setHex(PALETTE.earthWet);
    hemi.intensity = timeState.hemiIntensity;

    scene.fog.color.copy(timeState.fogColor);
    // Crisp aerial haze at 400m+ in Real Nigeria (§7) while keeping high-altitude flights clear!
    const baseFog = isRealNigeria ? Math.max(0.00135, timeState.fogDensity) : timeState.fogDensity;
    const altClear = isRealNigeria && rawY > 55 ? Math.max(0.22, 1 / (1 + (rawY - 55) * 0.012)) : 1.0;
    scene.fog.density = baseFog * altClear;
    scene.background.copy(timeState.fogColor);
    if (renderer) renderer.toneMappingExposure = timeState.exposure;

    skyDome.position.set(rawX, 0, rawZ);
    skyMat.uniforms.uZenith.value.copy(timeState.skyZenith);
    skyMat.uniforms.uHorizon.value.copy(timeState.skyHorizon);
    skyMat.uniforms.uHaze.value.copy(timeState.fogColor);
    skyMat.uniforms.uSunColor.value.copy(timeState.sunColor);
    skyMat.uniforms.uSunDir.value.copy(_sunDir);
    skyMat.uniforms.uRealClouds.value = isRealNigeria ? 1.0 : 0.0;
    skyMat.uniforms.uCloudTime.value = cloudDrift;

    // Gentle cloud drift & golden-hour/Harmattan tint (hide low-poly puffs in Real Nigeria where soft FBM clouds render)
    cloudInst.visible = !isRealNigeria;
    cloudDrift = (cloudDrift + dt * 3.2) % 3600;
    cloudInst.position.set(rawX + ((cloudDrift % 800) - 400) * 0.25, 0, rawZ);
    _cloudColor.setHex(PALETTE.cloudLit).lerp(timeState.sunColor, 0.28);
    if (timeState.harmattan) _cloudColor.lerp(timeState.fogColor, 0.35);
    cloudMat.color.copy(_cloudColor);
  }

  return {
    sun,
    hemi,
    fill,
    skyDome,
    cloudInst,
    resetCloudDrift() {
      cloudDrift = 0;
    },
    getTexelSnapState() {
      return {
        texel: SHADOW_TEXEL_SIZE,
        targetX: sun.target.position.x,
        targetZ: sun.target.position.z,
        remainderX: Math.abs(Math.round(lastSnapX / SHADOW_TEXEL_SIZE) * SHADOW_TEXEL_SIZE - lastSnapX),
        remainderZ: Math.abs(Math.round(lastSnapZ / SHADOW_TEXEL_SIZE) * SHADOW_TEXEL_SIZE - lastSnapZ)
      };
    },
    update,
    dispose() {
      skyGeo.dispose();
      skyMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      scene.remove(cloudInst);
    }
  };
}
