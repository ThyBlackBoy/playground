// Character-vs-Environment Physics Engine for Great Wide Naija:
//  1. Real 3D Rigid-Body Pushable & Kickable Props (footballs, Lagos traffic cones, market crates, drums)
//     with momentum impulse, gravity, ground restitution bounce, slope downhill rolling & angular spin!
//  2. Solid Character-vs-Parked-Vehicle Body Collision (prevents walking through Danfo/Keke/Heli/Boats!)
//  3. Animated Coastal Water Wading & Rain-Puddle Splash Rings around player feet!
//  4. Procedural Footstep & Impact Thud SFX (water splash, cone knock, football kick!)

import * as THREE from 'three';

const GRAVITY = -19.5;
const RIPPLE_COUNT = 12;
const _normal = [0, 1, 0];
const _dummy = new THREE.Object3D();

export function createEnvironmentPhysics({ scene, terrain, loco, vehicles, getActiveVehicle }) {
  const group = new THREE.Group();
  group.name = 'EnvironmentPhysicsEngine';
  scene.add(group);

  let audioCtx = null;
  function playImpactTone(freq = 180, dur = 0.11, vol = 0.08, type = 'triangle') {
    if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!window.__gwnSharedAudioCtx) window.__gwnSharedAudioCtx = new AC();
      audioCtx = window.__gwnSharedAudioCtx;
      if (audioCtx.state === 'suspended') return;
      const now = audioCtx.currentTime;
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, now);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), now + dur);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(now); o.stop(now + dur + 0.02);
    } catch {}
  }

  // 1. Rigid-Body Interactive Street Props (Footballs, Traffic Cones, Wooden Crates, Oil Drums)
  const props = [];
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
  const drumMat = new THREE.MeshStandardMaterial({ color: 0x0e7c47, metalness: 0.45, roughness: 0.4 });

  const specs = [
    { kind: 'ball', geo: new THREE.SphereGeometry(0.28, 12, 10), mat: ballMat, r: 0.28, mass: 0.45, bounce: 0.72, drag: 0.985, ox: 3.2, oz: 2.8 },
    { kind: 'ball', geo: new THREE.SphereGeometry(0.28, 12, 10), mat: ballMat, r: 0.28, mass: 0.45, bounce: 0.72, drag: 0.985, ox: -5.4, oz: 4.5 },
    { kind: 'cone', geo: new THREE.ConeGeometry(0.26, 0.72, 10), mat: coneMat, r: 0.30, mass: 0.7, bounce: 0.38, drag: 0.94, ox: 5.8, oz: -2.6 },
    { kind: 'cone', geo: new THREE.ConeGeometry(0.26, 0.72, 10), mat: coneMat, r: 0.30, mass: 0.7, bounce: 0.38, drag: 0.94, ox: 7.4, oz: -3.2 },
    { kind: 'cone', geo: new THREE.ConeGeometry(0.26, 0.72, 10), mat: coneMat, r: 0.30, mass: 0.7, bounce: 0.38, drag: 0.94, ox: -4.2, oz: -5.0 },
    { kind: 'crate', geo: new THREE.BoxGeometry(0.75, 0.75, 0.75), mat: crateMat, r: 0.46, mass: 1.6, bounce: 0.24, drag: 0.90, ox: -6.5, oz: -2.2 },
    { kind: 'crate', geo: new THREE.BoxGeometry(0.75, 0.75, 0.75), mat: crateMat, r: 0.46, mass: 1.6, bounce: 0.24, drag: 0.90, ox: -7.5, oz: -2.6 },
    { kind: 'drum', geo: new THREE.CylinderGeometry(0.36, 0.36, 0.92, 12), mat: drumMat, r: 0.42, mass: 1.9, bounce: 0.28, drag: 0.92, ox: 8.2, oz: 5.5 }
  ];

  for (const sp of specs) {
    const mesh = new THREE.Mesh(sp.geo, sp.mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    props.push({
      ...sp,
      mesh,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      ax: 0, az: 0,
      kickCd: 0
    });
  }

  let seededX = 1e9, seededZ = 1e9;
  function seedPropsAround(cx, cz) {
    seededX = cx; seededZ = cz;
    for (const p of props) {
      p.x = cx + p.ox;
      p.z = cz + p.oz;
      p.y = terrain.height(p.x, p.z) + p.r;
      p.vx = 0; p.vy = 0; p.vz = 0;
      p.ax = 0; p.az = 0;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.set(0, 0, 0);
    }
  }

  // 2. Animated Water Wading & Rain-Puddle Splash Rings (1 InstancedMesh draw call)
  const rippleGeo = new THREE.RingGeometry(0.22, 0.36, 18).rotateX(-Math.PI * 0.5);
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xe0f7ff, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false });
  const rippleInst = new THREE.InstancedMesh(rippleGeo, rippleMat, RIPPLE_COUNT);
  rippleInst.frustumCulled = false;
  group.add(rippleInst);
  const ripples = Array.from({ length: RIPPLE_COUNT }, () => ({ x: 0, y: -999, z: 0, age: 1, life: 0.75 }));
  let rippleIdx = 0;
  let rippleTimer = 0;

  function spawnRipple(x, y, z) {
    const r = ripples[rippleIdx];
    rippleIdx = (rippleIdx + 1) % RIPPLE_COUNT;
    r.x = x; r.y = y + 0.06; r.z = z;
    r.age = 0; r.life = 0.72;
  }

  let canonicalHidden = false;

  function update(dt, focusPos, timeState) {
    if (canonicalHidden || !focusPos || !loco?.root) {
      group.visible = false;
      return;
    }
    group.visible = true;

    const pPos = loco.root.position;
    const pVel = loco.state?.vel || { x: 0, y: 0, z: 0 };
    const pSpd = Math.hypot(pVel.x, pVel.z);
    const activeVeh = getActiveVehicle?.();

    // Re-seed interactive props near player after teleport/long flight
    if (Math.hypot(pPos.x - seededX, pPos.z - seededZ) > 180) {
      seedPropsAround(pPos.x, pPos.z);
    }

    // 1. Solid Character-vs-Parked-Vehicle Body Collision (only when on foot!)
    if (!activeVeh && vehicles && loco.state?.grounded) {
      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        if (!v?.root?.visible) continue;
        const vx = v.root.position.x;
        const vz = v.root.position.z;
        const dx = pPos.x - vx;
        const dz = pPos.z - vz;
        const minR = 2.05;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < minR * minR) {
          const d = Math.sqrt(d2);
          const push = (minR - d) / d;
          pPos.x += dx * push;
          pPos.z += dz * push;
        }
      }
    }

    // 2. Real 3D Rigid-Body Prop Simulation (momentum transfer, gravity, bounce, slope rolling, spin!)
    const safeDt = Math.min(dt, 0.033);
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.kickCd > 0) p.kickCd -= safeDt;

      // Player foot / body impulse collision
      const dx = p.x - pPos.x;
      const dz = p.z - pPos.z;
      const dy = p.y - (pPos.y + 0.6);
      const hitR = p.r + 0.45;
      const d2 = dx * dx + dz * dz;
      if (d2 < hitR * hitR && Math.abs(dy) < 1.15) {
        const d = Math.sqrt(d2) || 0.001;
        const nx = dx / d;
        const nz = dz / d;
        const overlap = hitR - d;
        p.x += nx * overlap;
        p.z += nz * overlap;
        const kickPower = Math.max(2.6, pSpd * 2.15) / Math.sqrt(p.mass);
        p.vx = nx * kickPower + pVel.x * 0.45;
        p.vz = nz * kickPower + pVel.z * 0.45;
        p.vy = Math.max(p.vy, p.kind === 'ball' ? Math.min(7.5, kickPower * 0.65) : Math.min(3.5, kickPower * 0.35));
        if (p.kickCd <= 0) {
          p.kickCd = 0.28;
          playImpactTone(p.kind === 'ball' ? 140 : p.kind === 'drum' ? 210 : 280, 0.12, 0.08);
          try { navigator.vibrate?.(15); } catch {}
        }
      }

      // Gravity + Ground Slope Rolling + Restitution Bounce
      const gy = terrain.height(p.x, p.z) + p.r;
      if (p.y > gy + 0.02 || p.vy > 0) {
        p.vy += GRAVITY * safeDt;
      } else {
        // Apply real terrain downhill slope force so balls & drums roll naturally down Nigerian hills!
        terrain.normalInto(p.x, p.z, _normal);
        if (_normal[1] < 0.992) {
          p.vx += _normal[0] * 11.5 * safeDt;
          p.vz += _normal[2] * 11.5 * safeDt;
        }
      }

      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.z += p.vz * safeDt;

      const newGy = terrain.height(p.x, p.z) + p.r;
      if (p.y <= newGy) {
        p.y = newGy;
        if (p.vy < -1.4) {
          p.vy = -p.vy * p.bounce;
          if (p.kind === 'ball') playImpactTone(115, 0.07, 0.04);
        } else {
          p.vy = 0;
        }
        const damp = Math.pow(p.drag, safeDt * 60);
        p.vx *= damp;
        p.vz *= damp;
      }

      // Rolling angular rotation matched to ground travel distance
      p.ax += (p.vz * safeDt) / p.r;
      p.az -= (p.vx * safeDt) / p.r;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.set(p.ax, 0, p.az);
    }

    // 3. Water Wading & Rain-Puddle Splash Rings under player feet
    const inWater = Boolean(loco.state?.inWater);
    const inRain = Boolean(timeState?.seasonWeights?.rainy > 0.35);
    if ((inWater || (inRain && pSpd > 2.2)) && loco.state?.grounded) {
      rippleTimer += safeDt;
      if (rippleTimer >= (pSpd > 0.5 ? 0.16 : 0.55)) {
        rippleTimer = 0;
        spawnRipple(pPos.x, pPos.y, pPos.z);
        if (inWater && pSpd > 0.8) playImpactTone(340, 0.09, 0.04, 'sine');
      }
    }

    let anyRipple = false;
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      const r = ripples[i];
      if (r.age < r.life) {
        anyRipple = true;
        r.age += safeDt;
        const t = Math.min(1, r.age / r.life);
        _dummy.position.set(r.x, r.y, r.z);
        _dummy.scale.setScalar(0.8 + t * 3.8);
      } else {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
      }
      _dummy.updateMatrix();
      rippleInst.setMatrixAt(i, _dummy.matrix);
    }
    rippleInst.visible = anyRipple;
    if (anyRipple) rippleInst.instanceMatrix.needsUpdate = true;
  }

  return {
    group,
    seedPropsAround,
    setCanonicalHidden(h) { canonicalHidden = Boolean(h); if (canonicalHidden) group.visible = false; },
    update,
    dispose() {
      ballMat.dispose(); coneMat.dispose(); crateMat.dispose(); drumMat.dispose();
      rippleGeo.dispose(); rippleMat.dispose();
      scene.remove(group);
    }
  };
}
