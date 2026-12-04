// Shared PBR/Toon-Rim material factory for Live Real-Nigeria 3D Tiles (§1 split, zero behaviour change).

import * as THREE from 'three';
import { PALETTE, createToonRimMaterial } from '../core/renderer.mjs';
import {
  getBuildingFacadeTexture,
  getBuildingArmTexture,
  getGlassTowerTexture,
  getRoofArmTexture,
  getRoadTexture,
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
    map: getRoadTexture(),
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
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWaterTime;\nuniform float uWaterDaylight;\nvarying vec3 vWaterPos;')
      .replace(
        '#include <dithering_fragment>',
        `vec3 wV = normalize(vViewPosition);
         vec3 wN = normalize(vNormal);
         float r1 = sin(vWaterPos.x * 0.055 + uWaterTime * 1.35) * cos(vWaterPos.z * 0.044 - uWaterTime * 0.95);
         float r2 = sin((vWaterPos.x - vWaterPos.z) * 0.14 + uWaterTime * 2.15);
         float r3 = cos((vWaterPos.x * 0.27 + vWaterPos.z * 0.21) - uWaterTime * 2.85);
         vec3 ripN = normalize(wN + vec3((r1 * 0.055 + r3 * 0.025), 0.0, (r2 * 0.055 - r3 * 0.025)));
         float ndvW = clamp(dot(ripN, wV), 0.0, 1.0);
         float fresW = pow(1.0 - ndvW, 3.0);
         float swell = 0.5 + 0.5 * sin(vWaterPos.x * 0.018 + vWaterPos.z * 0.014 + uWaterTime * 0.65);
         float coastalBand = 0.5 + 0.5 * sin(vWaterPos.x * 0.008 - vWaterPos.z * 0.009);
         vec3 deepOcean = vec3(0.03, 0.17, 0.29);
         vec3 lagoonTeal = vec3(0.07, 0.36, 0.46);
         vec3 shallowTurquoise = vec3(0.14, 0.52, 0.58);
         vec3 waterCol = mix(deepOcean, lagoonTeal, swell);
         waterCol = mix(waterCol, shallowTurquoise, coastalBand * 0.38);
         vec3 skyRefl = mix(vec3(0.50, 0.74, 0.92), vec3(0.98, 0.88, 0.72), fresW * 0.55);
         vec3 sunTrackDir = normalize(vec3(0.45, 0.42, 0.78));
         float sunTight = pow(max(dot(reflect(-wV, ripN), sunTrackDir), 0.0), 48.0);
         float sunBroad = pow(max(dot(reflect(-wV, ripN), sunTrackDir), 0.0), 10.0);
         float foamCrest = smoothstep(0.76, 0.96, 0.5 + 0.5 * (r1 * 0.55 + r2 * 0.45)) * 0.22;
         vec3 finalWater = mix(waterCol, skyRefl, clamp(fresW * 0.78, 0.0, 0.76));
         finalWater += vec3(0.92, 0.96, 0.98) * foamCrest;
         finalWater += vec3(1.0, 0.93, 0.76) * (sunTight * 0.78 + sunBroad * 0.16);
         vec3 nightBase = vec3(0.028, 0.051, 0.086) + swell * vec3(0.022, 0.031, 0.044);
         vec3 nightReflection = vec3(0.094, 0.126, 0.188);
         vec3 nightWater = mix(nightBase, nightReflection, fresW * 0.64) + foamCrest * 0.12;
         gl_FragColor.rgb = mix(nightWater, finalWater, uWaterDaylight);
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
