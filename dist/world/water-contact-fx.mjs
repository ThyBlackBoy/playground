import * as THREE from 'three';

const CAPACITY = 80;
const scratch = new THREE.Object3D();

export function splashRadius(age, strength) {
  return (0.2 + Math.sqrt(Math.max(0, age)) * 2.45) * strength;
}

export function createWaterContactEffects(scene, camera) {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const style = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 2), 2);
  style.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('splashStyle', style);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      attribute vec2 splashStyle;
      varying vec2 vSplashUv;
      varying vec2 vSplashStyle;
      void main() {
        vSplashUv = uv * 2.0 - 1.0;
        vSplashStyle = splashStyle;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vSplashUv;
      varying vec2 vSplashStyle;
      void main() {
        float r = length(vSplashUv);
        float ring = smoothstep(0.66, 0.78, r) * (1.0 - smoothstep(0.83, 1.0, r));
        float drop = 1.0 - smoothstep(0.25, 1.0, r);
        float alpha = mix(ring, drop, vSplashStyle.x) * vSplashStyle.y;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(0.78, 0.91, 0.96, alpha);
      }`
  });
  const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);

  const particles = Array.from({ length: CAPACITY }, () => ({ age: 0, life: 0, x: 0, y: 0, z: 0, kind: 0, size: 1, vx: 0, vz: 0, lift: 0 }));
  let cursor = 0;
  let active = 0;
  function spawn(x, y, z, kind, size, life, vx, vz, lift) {
    const p = particles[cursor];
    cursor = (cursor + 1) % CAPACITY;
    if (p.life <= 0) active++;
    p.age = 0; p.life = life; p.x = x; p.y = y; p.z = z;
    p.kind = kind; p.size = size; p.vx = vx; p.vz = vz; p.lift = lift;
  }

  return {
    splash(x, y, z, strength, spray = true) {
      spawn(x, y, z, 0, strength, spray ? 0.87 : 0.58, 0, 0, 0);
      if (!spray) return;
      for (let i = 0; i < 7; i++) {
        const angle = i * 2.399963 + cursor * 0.68;
        const speed = (1.1 + (i % 3) * 0.42) * strength;
        spawn(x, y, z, 1, 0.11 + i * 0.007, 0.45 + (i % 3) * 0.06,
          Math.cos(angle) * speed, Math.sin(angle) * speed, 1.8 + strength * 0.85);
      }
    },
    update(dt) {
      if (!active) { mesh.visible = false; return; }
      let count = 0;
      for (const p of particles) {
        if (p.life <= 0) continue;
        p.age += dt;
        if (p.age >= p.life) { p.life = 0; active--; continue; }
        const age = p.age;
        const lift = Math.max(0, p.lift * age - 4.9 * age * age);
        scratch.position.set(p.x + p.vx * age, p.y + 0.055 + lift, p.z + p.vz * age);
        if (p.kind) scratch.quaternion.copy(camera.quaternion);
        else scratch.rotation.set(-Math.PI * 0.5, 0, 0);
        scratch.scale.setScalar(p.kind ? p.size * (1 - age * 0.7) : splashRadius(age, p.size));
        scratch.updateMatrix();
        mesh.setMatrixAt(count, scratch.matrix);
        style.setXY(count++, p.kind, (1 - age / p.life) * (p.kind ? 0.92 : 0.64));
      }
      mesh.visible = count > 0;
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      style.needsUpdate = true;
    },
    clear() {
      for (const p of particles) p.life = 0;
      active = 0;
      mesh.count = 0;
      mesh.visible = false;
    }
  };
}
