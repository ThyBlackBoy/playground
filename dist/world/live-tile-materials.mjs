// Shared PBR/Toon-Rim material factory for Live Real-Nigeria 3D Tiles (§1 split, zero behaviour change).

import * as THREE from 'three';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import {
  getBuildingFacadeTexture,
  getBuildingArmTexture,
  getGlassTowerTexture,
  getRoofArmTexture,
  getLagosLiveRoadTexture,
  getRoadArmTexture
} from './textures.mjs';

export function createLiveTileMaterials() {
  const liveTexLoader = new THREE.TextureLoader();
  const loadTilePbr = (file, rep = 2) => {
    const t = liveTexLoader.load(new URL(`../assets/textures/${file}`, import.meta.url).href);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    t.anisotropy = 8;
    return t;
  };
  let tileMapsAttached = false;
  function ensureTileNormalMaps() {
    if (tileMapsAttached) return;
    tileMapsAttached = true;
    const wallPlasterNor = loadTilePbr('wall_plaster_nor.jpg', 2);
    const roofZincDiff = loadTilePbr('roof_zinc_diff.jpg', 2);
    roofZincDiff.colorSpace = THREE.SRGBColorSpace;
    const roofZincNor = loadTilePbr('roof_zinc_nor.jpg', 2);
    const liveAsphaltNor = loadTilePbr('asphalt_nor.jpg', 1);

    wallMat.normalMap = wallPlasterNor;
    wallMat.normalScale = new THREE.Vector2(0.55, 0.55);
    wallMat.needsUpdate = true;

    roofMat.map = roofZincDiff;
    roofMat.normalMap = roofZincNor;
    roofMat.normalScale = new THREE.Vector2(0.75, 0.75);
    roofMat.needsUpdate = true;

    roadMat.normalMap = liveAsphaltNor;
    roadMat.normalScale = new THREE.Vector2(0.6, 0.6);
    roadMat.needsUpdate = true;
  }

  const wallArm = getBuildingArmTexture();
  const roofArm = getRoofArmTexture();
  const roadArm = getRoadArmTexture();

  // Packed _arm textures (R=AO, G=Roughness, B=Metalness): 1 sampler instead of 3 (§3)!
  const wallMat = createToonRimMaterial('streetWall', {
    color: 0xffffff,
    vertexColors: true,
    rimAlpha: 0.048,
    map: getBuildingFacadeTexture(),
    aoMap: wallArm,
    roughnessMap: wallArm,
    metalnessMap: wallArm
  });

  const glassWallMat = createToonRimMaterial('lagosGlassTower', {
    color: 0xffffff,
    vertexColors: true,
    rimAlpha: 0.032,
    map: getGlassTowerTexture()
  });

  const roofMat = createToonRimMaterial('streetRoof', {
    color: 0xffffff,
    vertexColors: true,
    rimAlpha: 0.055,
    aoMap: roofArm,
    roughnessMap: roofArm,
    metalnessMap: roofArm
  });

  const roadMat = createToonRimMaterial('streetRoad', {
    color: 0xffffff,
    vertexColors: true,
    rimAlpha: 0.025,
    map: getLagosLiveRoadTexture(),
    aoMap: roadArm,
    roughnessMap: roadArm,
    metalnessMap: roadArm
  });
  roadMat.polygonOffset = true;
  roadMat.polygonOffsetFactor = -2;

  const waterUniforms = { uTime: { value: 0 }, uDaylight: { value: 1 } };
  const waterMat = createToonRimMaterial('water', { color: 0x1b5c7a, rimAlpha: 0.014 });
  waterMat.polygonOffset = true;
  waterMat.polygonOffsetFactor = -3;
  waterMat.polygonOffsetUnits = -3;
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterUniforms.uTime;
    shader.uniforms.uWaterDaylight = waterUniforms.uDaylight;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 shoreData;\nvarying vec2 vShoreData;\nvarying vec3 vWaterPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvShoreData = shoreData;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWaterTime;\nuniform float uWaterDaylight;\nvarying vec2 vShoreData;\nvarying vec3 vWaterPos;')
      .replace(
        '#include <dithering_fragment>',
        `vec3 wV = normalize(vViewPosition);
         vec3 wN = normalize(vNormal);
         // 4-octave wind-driven lagoon swell + capillary ripples (zero texture fetches)
         float t = uWaterTime;
         float w1 = sin(vWaterPos.x * 0.048 + vWaterPos.z * 0.022 + t * 1.15);
         float w2 = cos(vWaterPos.x * 0.036 - vWaterPos.z * 0.062 - t * 0.92);
         float w3 = sin((vWaterPos.x * 0.145 - vWaterPos.z * 0.118) + t * 2.15);
         float w4 = cos((vWaterPos.x * 0.31 + vWaterPos.z * 0.26) - t * 3.05);
         float nx = w1 * 0.048 + w3 * 0.036 + w4 * 0.018;
         float nz = w2 * 0.048 - w3 * 0.032 + w4 * 0.016;
         float distW = length(vViewPosition);
         float rippleAtten = 1.0 - smoothstep(120.0, 900.0, distW);
         vec3 ripN = normalize(wN + vec3(nx, 0.0, nz) * (0.35 + 0.65 * rippleAtten));
         float ndvW = clamp(dot(ripN, wV), 0.0, 1.0);
         float fresW = pow(1.0 - ndvW, 3.6);
         float swell = 0.5 + 0.5 * sin(vWaterPos.x * 0.014 + vWaterPos.z * 0.011 + t * 0.52);
         float coastalBand = 0.5 + 0.5 * sin(vWaterPos.x * 0.0065 - vWaterPos.z * 0.0075);
         // Realistic Lagos Lagoon / Atlantic palette: deep navy channel -> lagoon emerald-teal -> shallow coastal turquoise
         vec3 deepOcean = vec3(0.024, 0.125, 0.225);
         vec3 lagoonTeal = vec3(0.055, 0.275, 0.345);
         vec3 shallowCoastal = vec3(0.105, 0.385, 0.405);
         vec3 waterCol = mix(deepOcean, lagoonTeal, swell * 0.72 + 0.18);
         waterCol = mix(waterCol, shallowCoastal, coastalBand * 0.34);
         // Fresnel sky & horizon reflection
         vec3 skyZenithRefl = vec3(0.36, 0.64, 0.88);
         vec3 skyHorizonRefl = vec3(0.94, 0.86, 0.74);
         vec3 skyRefl = mix(skyZenithRefl, skyHorizonRefl, clamp(fresW * 0.78 + smoothstep(250.0, 1800.0, distW) * 0.35, 0.0, 1.0));
         // Crisp dual-lobe sun glitter track across the ripples
         vec3 reflDir = reflect(-wV, ripN);
         vec3 sunTrackDir = normalize(vec3(0.45, 0.38, 0.78));
         float sunDot = max(dot(reflDir, sunTrackDir), 0.0);
         float sunSparkle = pow(sunDot, 140.0) * 1.15 * rippleAtten;
         float sunTight = pow(sunDot, 36.0) * 0.52;
         float sunBroad = pow(sunDot, 8.0) * 0.14;
         // Silky wind-rippled lagoon surface + drifting overhead cloud shadows
         float cloudShad = 0.88 + 0.12 * sin(vWaterPos.x * 0.0026 + t * 0.08) * cos(vWaterPos.z * 0.0022 + t * 0.06);
         vec3 finalWater = mix(waterCol, skyRefl, clamp(0.10 + fresW * 0.84, 0.0, 0.86)) * cloudShad;
         finalWater += vec3(1.0, 0.94, 0.78) * (sunSparkle + sunTight + sunBroad) * cloudShad;
         // Distance atmospheric perspective haze matching Lagos horizon
         float waterHaze = smoothstep(320.0, 2600.0, distW) * 0.52;
         finalWater = mix(finalWater, vec3(0.76, 0.84, 0.90), waterHaze);
         // Night Lagos lagoon with warm sodium bridge-lamp shimmer on the ripples
         vec3 nightBase = vec3(0.018, 0.038, 0.068) + swell * vec3(0.016, 0.026, 0.042);
         vec3 nightReflection = vec3(0.075, 0.115, 0.185);
         float nightCityGlint = pow(max(0.0, w3 * w4), 4.0) * fresW * 0.28 * rippleAtten;
         vec3 nightWater = mix(nightBase, nightReflection, fresW * 0.68) + vec3(1.0, 0.78, 0.42) * nightCityGlint;
         vec3 waterLit = mix(nightWater, finalWater, uWaterDaylight);
         if (vShoreData.x > 0.0) {
           float depth = vShoreData.y;
           float bankMask = (1.0 - smoothstep(0.48, 1.0, depth)) * rippleAtten;
           float crossWave = w1 * 0.055 + w2 * 0.045;
           float phase = depth * 2.7 + t * 0.43 + crossWave;
           float front = smoothstep(0.83, 0.99, fract(phase));
           float secondary = smoothstep(0.91, 0.995, fract(depth * 4.1 + t * 0.62 - crossWave));
           float brokenFoam = 0.58 + 0.42 * clamp(w3 * w4 + 0.33, 0.0, 1.0);
           float crest = max(front, secondary * 0.55) * brokenFoam * bankMask * vShoreData.x;
           vec3 bankTint = mix(vec3(0.046, 0.095, 0.126), vec3(0.21, 0.61, 0.61), uWaterDaylight);
           waterLit = mix(waterLit, bankTint, bankMask * (0.18 + vShoreData.x * 0.36));
           waterLit = mix(waterLit, mix(vec3(0.29, 0.38, 0.49), vec3(0.91, 0.97, 0.94), uWaterDaylight), crest);
         }
         gl_FragColor.rgb = waterLit;
         #include <dithering_fragment>`
      );
  };
  waterMat.customProgramCacheKey = () => 'lagoon-water-pbr';

  const trunkMat = createToonRimMaterial('trunk', { color: PALETTE.earthWet, rimAlpha: 0.055 });
  const canopyMat = createToonRimMaterial('canopy', { color: PALETTE.foliageMid, rimAlpha: 0.055 });
  const canopyUniforms = { uSeasonLush: { value: 1.0 } };
  const prevCanopyCompile = canopyMat.onBeforeCompile;
  canopyMat.onBeforeCompile = (shader, r) => {
    prevCanopyCompile?.(shader, r);
    shader.uniforms.uWindTime = waterUniforms.uTime;
    shader.uniforms.uSeasonLush = canopyUniforms.uSeasonLush;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;\nuniform float uSeasonLush;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float swayH = max(0.0, transformed.y - 1.2);
        // Live seasonal foliage fullness: lush full crown in rainy season, lean dry crown in harmattan!
        float crownScale = mix(0.68, 1.18, clamp(uSeasonLush, 0.0, 1.0));
        transformed.y = 1.2 + swayH * crownScale;
        transformed.x += sin(uWindTime * 2.1 + position.z * 0.8) * swayH * 0.055;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSeasonLush;')
      .replace('#include <dithering_fragment>', `
        vec3 dryTint = vec3(0.76, 0.62, 0.34);
        vec3 lushTint = vec3(0.24, 0.64, 0.30);
        gl_FragColor.rgb = mix(gl_FragColor.rgb * dryTint * 1.45, gl_FragColor.rgb * lushTint * 1.55, clamp(uSeasonLush, 0.0, 1.0));
        #include <dithering_fragment>`);
  };
  canopyMat.customProgramCacheKey = () => 'seasonal-canopy-wind';

  const horizonGeo = new THREE.PlaneGeometry(36000, 36000).rotateX(-Math.PI * 0.5);
  const horizonMat = new THREE.MeshToonMaterial({ color: 0x2b6da8 });

  return {
    loadTilePbr,
    ensureTileNormalMaps,
    wallMat,
    glassWallMat,
    roofMat,
    roadMat,
    waterUniforms,
    waterMat,
    trunkMat,
    canopyMat,
    canopyUniforms,
    horizonGeo,
    horizonMat
  };
}
