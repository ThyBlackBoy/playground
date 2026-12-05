import { DataTexture, LinearFilter, RedFormat, UnsignedByteType } from 'three';
import { shorelineEdges } from './shoreline.mjs';

export function rasterizeWetBeach(polygons, bounds, size = 512) {
  const dx = (bounds.maxX - bounds.minX) / size;
  const dz = (bounds.maxZ - bounds.minZ) / size;
  const stripWidth = 19;
  const fade = Math.max(dx, dz) * 0.65;
  let pixels = null;
  let remaining = 384;
  for (const polygon of polygons) {
    const outer = polygon[0].points;
    let winding = 0;
    for (let i = 0, j = outer.length - 2; i < outer.length; j = i, i += 2) {
      winding += outer[j] * outer[i + 1] - outer[i] * outer[j + 1];
    }
    const side = Math.sign(winding);
    if (!side) continue;
    for (const ring of polygon) {
      for (const [ax, az, bx, bz] of shorelineEdges(ring.points, bounds, remaining)) {
        if (!pixels) pixels = new Uint8Array(size * size);
        const vx = bx - ax, vz = bz - az;
        const length = Math.hypot(vx, vz);
        const tx = vx / length, tz = vz / length;
        const nx = tz * side, nz = -tx * side;
        const zLimit = Math.min(size - 1, Math.floor((Math.max(az, bz) + stripWidth - bounds.minZ) / dz));
        const zStart = Math.max(0, Math.floor((Math.min(az, bz) - stripWidth - bounds.minZ) / dz));
        for (let iz = zStart; iz <= zLimit; iz++) {
          const z = bounds.minZ + (iz + 0.5) * dz - az;
          const row = (size - 1 - iz) * size;
          let left = bounds.minX - ax, right = bounds.maxX - ax;
          const alongZ = z * tz, acrossZ = z * nz;
          if (Math.abs(tx) > 1e-8) {
            const a = (-fade - alongZ) / tx, b = (length + fade - alongZ) / tx;
            left = Math.max(left, Math.min(a, b)); right = Math.min(right, Math.max(a, b));
          } else if (alongZ < -fade || alongZ > length + fade) continue;
          if (Math.abs(nx) > 1e-8) {
            const a = -acrossZ / nx, b = (stripWidth - acrossZ) / nx;
            left = Math.max(left, Math.min(a, b)); right = Math.min(right, Math.max(a, b));
          } else if (acrossZ < 0 || acrossZ > stripWidth) continue;
          const first = Math.max(0, Math.ceil((ax + left - bounds.minX) / dx - 0.5));
          const last = Math.min(size - 1, Math.floor((ax + right - bounds.minX) / dx - 0.5));
          for (let ix = first; ix <= last; ix++) {
            const x = bounds.minX + (ix + 0.5) * dx - ax;
            const landward = x * nx + acrossZ;
            const falloff = Math.min(1, 1 - landward / stripWidth);
            pixels[row + ix] = Math.max(pixels[row + ix], Math.round(255 * falloff));
          }
        }
        remaining--;
      }
      if (remaining <= 0) return pixels;
    }
  }
  return pixels;
}

export function applyWetBeach(ground, pixels, uniforms, size = 512) {
  if (!pixels || ground.userData.wetBeach) return;
  const texture = new DataTexture(pixels, size, size, RedFormat, UnsignedByteType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  ground.userData.wetBeach = texture;
  const material = ground.material;
  material.onBeforeCompile = shader => {
    shader.uniforms.uWetBeach = { value: texture };
    shader.uniforms.uWetBeachTime = uniforms.uTime;
    shader.uniforms.uWetBeachLight = uniforms.uDaylight;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWetBeachUV;\nvarying vec3 vWetBeachWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWetBeachUV = uv;\nvWetBeachWorld = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uWetBeach;\nuniform float uWetBeachTime;\nuniform float uWetBeachLight;\nvarying vec2 vWetBeachUV;\nvarying vec3 vWetBeachWorld;')
      .replace('#include <dithering_fragment>', `
        float coast = texture2D(uWetBeach, vWetBeachUV).r;
        float wet = coast * smoothstep(0.04, 0.33, coast);
        float wash = 0.81 + 0.19 * sin(uWetBeachTime * 1.58 + coast * 7.0 + vWetBeachWorld.x * 0.04);
        vec3 beachView = normalize(cameraPosition - vWetBeachWorld);
        float glint = pow(1.0 - clamp(beachView.y, 0.0, 1.0), 5.0);
        gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - wet * wash * 0.32)
          + vec3(0.18, 0.26, 0.29) * glint * wet * uWetBeachLight;
        #include <dithering_fragment>`);
  };
  material.customProgramCacheKey = () => 'satellite-wet-beach';
  material.needsUpdate = true;
}
