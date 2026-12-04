// Ponlai-Inspired Cinematic PBR Post-Processing Frame Graph for Great Wide Naija.
//
// Adapts HuberyLL/ponlai's cinematic browser render stages for Three.js r187:
//  - Pass 1: HDR Linear Scene RenderPass
//  - Pass 2: GTAOPass (Ground Truth Ambient Occlusion — High preset)
//  - Pass 3: UnrealBloomPass (Physically-inspired sun, water glint & night window glow)
//  - Pass 4: PonlaiGradePass (Atmospheric Sun Shafts, Purkinje Night Shift, Filmic LUT, CAS Micro-Sharpen, Vignette)
//  - Pass 5: OutputPass (ACES Filmic tone mapping + sRGB conversion)
//  - Dynamic Resolution Scaling to keep Intel UHD 620 & mobile GPUs smooth.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const PONLAI_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSunScreen: { value: new THREE.Vector2(0.32, 0.72) },
    uSunVis: { value: 0.65 },
    uNight: { value: 0.0 },
    uRain: { value: 0.0 },
    uSharpness: { value: 0.12 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform vec2 uSunScreen;
    uniform float uSunVis;
    uniform float uNight;
    uniform float uRain;
    uniform float uSharpness;
    varying vec2 vUv;

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 c  = texture2D(tDiffuse, vUv).rgb;
      vec3 n  = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
      vec3 s  = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
      vec3 e  = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
      vec3 w  = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;

      // 1. Contrast-Adaptive Micro-Sharpening (CAS-style) for razor-crisp edges on dynamic res
      vec3 blur = (n + s + e + w) * 0.25;
      vec3 detail = c - blur;
      float edgeClamp = clamp(length(detail) * 4.0, 0.0, 1.0);
      vec3 col = max(vec3(0.0), c + detail * (uSharpness * (1.0 - edgeClamp * 0.45)));

      // 2. Atmospheric Sun God-Ray Warm Halo (Ponlai-inspired forward scatter)
      if (uSunVis > 0.02) {
        vec2 dSun = vUv - uSunScreen;
        float aspect = uResolution.x / max(uResolution.y, 1.0);
        dSun.x *= aspect;
        float distSun = length(dSun);
        float halo = exp(-distSun * 3.1) * 0.14 * uSunVis * (1.0 - uNight * 0.85);
        float horizonGlow = smoothstep(0.15, 0.85, vUv.y) * exp(-distSun * 1.4) * 0.06 * uSunVis;
        col += vec3(1.0, 0.84, 0.56) * (halo + horizonGlow);
      }

      // 3. Filmic Local Contrast + Warm/Cool Nigerian Golden-Hour LUT Grade
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = mix(vec3(0.94, 0.98, 1.05), vec3(0.84, 0.92, 1.12), uNight); // Purkinje night shift
      vec3 highTint = mix(vec3(1.04, 1.01, 0.95), vec3(0.92, 0.96, 1.04), uRain * 0.6 + uNight * 0.5);
      col *= mix(shadowTint, highTint, smoothstep(0.08, 0.75, luma));

      // Gentle saturation boost for lush tropical foliage & sunlit terracotta
      float sat = mix(1.09, 0.94, uRain * 0.55 + uNight * 0.35);
      col = mix(vec3(luma), col, sat);

      // 4. Soft cinematic optical vignette (halved for clean realism §6)
      vec2 vPos = vUv * 2.0 - 1.0;
      float vig = 1.0 - dot(vPos, vPos) * 0.055;
      col *= clamp(vig, 0.86, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `
};

export function createPonlaiPipeline({ renderer, scene, camera, environmentUniforms }) {
  const isTouch = typeof window !== 'undefined' && (
    ('ontouchstart' in window) || (navigator.maxTouchPoints > 0) || window.matchMedia?.('(pointer: coarse)')?.matches
  );
  let enabled = true;
  let qualityId = 'medium';
  let dynScale = 0.9; // smoothed: start at 90%, upscale only when headroom confirmed
  let emaMs = 16.7;
  let lastFrameMs = performance.now();
  let lastResizeMs = performance.now();
  let width = Math.max(1, renderer.domElement.clientWidth || window.innerWidth || 1280);
  let height = Math.max(1, renderer.domElement.clientHeight || window.innerHeight || 720);

  let composer = null;
  let gtaoPass = null;
  let bloomPass = null;
  let gradePass = null;
  let outputPass = null;
  let broken = false;

  try {
    // Antialiasing: WebGLRenderer antialias:true only affects the DEFAULT framebuffer.
    // Once the scene renders into a composer target that MSAA is lost and every edge
    // turns jagged (the "sketchy" look). Give the composer an explicitly multisampled
    // target so geometry edges stay clean through the whole post chain.
    const _bufSize = renderer.getDrawingBufferSize(new THREE.Vector2());
    const _maxSamples = renderer.capabilities?.maxSamples ?? 0;
    const _msaaTarget = new THREE.WebGLRenderTarget(
      Math.max(1, _bufSize.x),
      Math.max(1, _bufSize.y),
      {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        samples: Math.min(4, _maxSamples),
        depthBuffer: true,
        stencilBuffer: false
      }
    );
    composer = new EffectComposer(renderer, _msaaTarget);
    composer.setPixelRatio(Math.min(isTouch ? 1.0 : 1.2, window.devicePixelRatio || 1));

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    // Pass 3: Physically-inspired subtle HDR Bloom (threshold 0.95, strength 0.18 — §6)
    bloomPass = new UnrealBloomPass(new THREE.Vector2(width * 0.5, height * 0.5), 0.18, 0.52, 0.95);
    bloomPass.enabled = false;
    composer.addPass(bloomPass);

    // Pass 4: Ponlai Filmic Grade + Sun Shafts + Purkinje Shift + CAS Micro-Sharpen
    gradePass = new ShaderPass(PONLAI_GRADE_SHADER);
    gradePass.uniforms.uResolution.value.set(width, height);
    composer.addPass(gradePass);

    // Pass 5: ACES Filmic Tone Mapping & sRGB Output
    // (Hardware 4x MSAA on _msaaTarget handles anti-aliasing cleanly without SMAAPass's black edge artifacts.)
    outputPass = new OutputPass();
    composer.addPass(outputPass);

    composer.setSize(width, height);
  } catch (err) {
    console.warn('[PonlaiPipeline] Falling back to direct WebGL render:', err);
    broken = true;
  }

  function ensureGtaoPass() {
    if (gtaoPass || broken || !composer) return;
    try {
      gtaoPass = new GTAOPass(scene, camera, width, height);
      gtaoPass.output = GTAOPass.OUTPUT.Default;
      gtaoPass.updateGtaoMaterial({
        radius: 0.48,
        distanceExponent: 1.75,
        thickness: 1.25,
        scale: 1.0,
        samples: 10
      });
      // Insert right after RenderPass (index 1)
      composer.insertPass(gtaoPass, 1);
    } catch {
      gtaoPass = null;
    }
  }

  function applyQuality(id = 'medium') {
    qualityId = id;
    if (broken || !composer) return;
    if (id === 'low') {
      enabled = false;
      if (gtaoPass) gtaoPass.enabled = false;
      if (bloomPass) bloomPass.enabled = false;
    } else if (id === 'high') {
      // Optimized High (Ultra): 4x hardware MSAA + half-res subtle HDR Bloom + Ponlai Filmic Grade + CAS sharpen.
      // Skips redundant full-scene-re-render GTAOPass (analytical ground/corner AO lives in PBR shaders at 0ms cost)
      // so Max Graphics runs silky 60 FPS without lag!
      enabled = true;
      if (gtaoPass) gtaoPass.enabled = false;
      if (bloomPass) {
        bloomPass.enabled = true;
        bloomPass.threshold = 0.94;
        bloomPass.strength = 0.20;
      }
      dynScale = 1.0;
    } else {
      // Medium (Balanced — crisp PonlaiGradePass + 4x MSAA without heavy 5-pass Bloom)
      enabled = true;
      if (gtaoPass) gtaoPass.enabled = false;
      if (bloomPass) bloomPass.enabled = false;
    }
    setSize(width, height);
  }

  function setSize(w, h) {
    width = Math.max(1, w || 1280);
    height = Math.max(1, h || 720);
    if (broken || !composer) return;
    const basePr = qualityId === 'high' ? (isTouch ? 1.15 : 1.35) : qualityId === 'low' ? 1.0 : (isTouch ? 1.0 : 1.2);
    const pr = Math.min(basePr, window.devicePixelRatio || 1) * dynScale;
    composer.setPixelRatio(Math.max(0.75, pr));
    composer.setSize(width, height);
    if (bloomPass) bloomPass.resolution.set(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    if (gradePass) gradePass.uniforms.uResolution.value.set(width * pr, height * pr);
  }

  function render() {
    if (broken || !enabled || !composer) {
      renderer.render(scene, camera);
      return;
    }

    const now = performance.now();
    const dtMs = Math.min(120, Math.max(4, now - lastFrameMs));
    lastFrameMs = now;
    emaMs = emaMs * 0.94 + dtMs * 0.06;

    // Cooldown-gated dynamic resolution scaling for both Medium & High so Max Graphics stays silky smooth!
    const isDeterministicPaused = typeof window !== 'undefined' && Boolean(window.__gw?.isRafPaused?.());
    const minScale = qualityId === 'high' ? 0.80 : 0.72;
    if (!isDeterministicPaused && (qualityId === 'medium' || qualityId === 'high') && (now - lastResizeMs) > 2000) {
      if (emaMs > 24 && dynScale > minScale) {
        dynScale = Math.max(minScale, dynScale - 0.06);
        lastResizeMs = now;
        setSize(width, height);
      } else if (emaMs < 13 && dynScale < 1.0) {
        dynScale = Math.min(1.0, dynScale + 0.04);
        lastResizeMs = now;
        setSize(width, height);
      }
    }

    if (gradePass && environmentUniforms) {
      gradePass.uniforms.uNight.value = environmentUniforms.uNight?.value || 0;
      gradePass.uniforms.uRain.value = environmentUniforms.uRain?.value || 0;
    }

    try {
      composer.render();
    } catch {
      broken = true;
      renderer.render(scene, camera);
    }
  }

  return {
    get enabled() { return enabled && !broken; },
    setEnabled(v) { enabled = Boolean(v); },
    applyQuality,
    setSize,
    render,
    dispose() {
      composer?.dispose?.();
      gtaoPass?.dispose?.();
      bloomPass?.dispose?.();
    }
  };
}
