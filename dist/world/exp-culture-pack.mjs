// Expansion Pack B (Features #71-#90): Authentic Nigerian Street Culture, Suya Grill, Traffic Lights, Neon Billboards & Fountain.

import * as THREE from 'three';
import { spawnRiggedNpcInstance, waitUntilGameplayLive } from './life.mjs';

export function createCulturePack({ scene, terrain }) {
  const group = new THREE.Group();
  group.name = 'NaijaStreetCulturePack';
  scene.add(group);

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.45 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x008751, roughness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });

  // #71 Interactive Roadside Suya Grill & Warm Ember Glow
  const suyaGroup = new THREE.Group();
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.35, 10).rotateZ(Math.PI * 0.5), metalMat);
  drum.position.y = 0.95;
  const ember = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.52), new THREE.MeshBasicMaterial({ color: 0xff5500 }));
  ember.position.y = 1.38;
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.85, 0.75, 6), greenMat);
  canopy.position.y = 2.65;
  const standPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), woodMat);
  standPole.position.set(0.95, 1.25, 0);
  const suyaSmoke = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.38 }));
  suyaSmoke.position.y = 1.9;
  suyaGroup.add(drum, ember, canopy, standPole, suyaSmoke);
  group.add(suyaGroup);

  // #73 Lagos Iconic Yellow/Black BRT & Danfo Bus Stop Shelter
  const busStop = new THREE.Group();
  const bsRoof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.22, 2.2), yellowMat);
  bsRoof.position.y = 2.85;
  const bsBack = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.2, 0.12), metalMat);
  bsBack.position.set(0, 1.5, -0.95);
  const bsBench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 0.55), woodMat);
  bsBench.position.set(0, 0.55, -0.5);
  busStop.add(bsRoof, bsBack, bsBench);
  group.add(busStop);

  // #75 Glowing Lagos Neon Billboard ("EKO FOR SHOW · 5G NAIJA")
  const bbGroup = new THREE.Group();
  const bbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 8.5, 8), metalMat);
  bbPole.position.y = 4.25;
  const bbCanvas = document.createElement('canvas');
  bbCanvas.width = 512; bbCanvas.height = 192;
  const bctx = bbCanvas.getContext('2d');
  bctx.fillStyle = '#071b14'; bctx.fillRect(0, 0, 512, 192);
  bctx.strokeStyle = '#f2b705'; bctx.lineWidth = 10; bctx.strokeRect(8, 8, 496, 176);
  bctx.fillStyle = '#f2b705'; bctx.font = 'bold 46px sans-serif'; bctx.textAlign = 'center';
  bctx.fillText('EKO FOR SHOW · 5G NAIJA', 256, 84);
  bctx.fillStyle = '#4ade80'; bctx.font = 'bold 28px sans-serif';
  bctx.fillText('GREAT WIDE NAIJA · 36 STATES + FCT', 256, 140);
  const bbTex = new THREE.CanvasTexture(bbCanvas);
  bbTex.colorSpace = THREE.SRGBColorSpace;
  const bbBoard = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.4, 0.35), new THREE.MeshBasicMaterial({ map: bbTex }));
  bbBoard.position.y = 9.4;
  bbGroup.add(bbPole, bbBoard);
  group.add(bbGroup);

  // #77 Working Cycling Lagos Traffic Light (Red -> Amber -> Green)
  const tlGroup = new THREE.Group();
  const tlPole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.5, 6), metalMat);
  tlPole.position.y = 2.75;
  const tlBox = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.45, 0.45), metalMat);
  tlBox.position.set(0, 5.2, 0);
  const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const ambMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
  const grnMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
  const lR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), redMat); lR.position.set(0, 5.6, 0.22);
  const lA = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), ambMat); lA.position.set(0, 5.2, 0.22);
  const lG = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), grnMat); lG.position.set(0, 4.8, 0.22);
  tlGroup.add(tlPole, tlBox, lR, lA, lG);
  group.add(tlGroup);

  // #79 5G Telecom Mast Tower with Blinking Aviation Strobe
  const mastGroup = new THREE.Group();
  const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.65, 28, 6), whiteMat);
  mastPole.position.y = 14;
  const strobeMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), strobeMat);
  strobe.position.y = 28.4;
  mastGroup.add(mastPole, strobe);
  group.add(mastGroup);

  // #88 Animated Nigerian Independence Fountain with Rising Water Jets
  const fountain = new THREE.Group();
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.9, 0.85, 16), whiteMat);
  basin.position.y = 0.42;
  const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.15, 16), new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.3 }));
  waterDisc.position.y = 0.82;
  const jet = new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.2, 10), new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.65 }));
  jet.position.y = 2.4;
  fountain.add(basin, waterDisc, jet);
  group.add(fountain);

  // Rigged Mai Suya Chef at the Roadside Suya Stand + Waiting Commuter at the Lagos Bus Stop!
  const stallActors = [];
  let disposed = false;
  waitUntilGameplayLive().then(() => spawnRiggedNpcInstance({ archetypeIndex: 7, initialMode: 'Idle' })).then((actor) => {
    if (disposed || !actor) return;
    actor.holder.position.set(0, 0, -0.85);
    suyaGroup.add(actor.holder);
    stallActors.push(actor);
  }).catch(() => {});
  waitUntilGameplayLive().then(() => spawnRiggedNpcInstance({ archetypeIndex: 1, initialMode: 'Idle' })).then((actor) => {
    if (disposed || !actor) return;
    actor.holder.position.set(-0.8, 0, 0.25);
    busStop.add(actor.holder);
    stallActors.push(actor);
  }).catch(() => {});

  const stallPosition = new THREE.Vector3();
  let seededX = 1e9, seededZ = 1e9;
  let clock = 0;
  let canonicalHidden = false;

  function placeAround(cx, cz) {
    seededX = cx; seededZ = cz;
    const place = (obj, ox, oz, yaw = 0) => {
      const x = cx + ox, z = cz + oz;
      obj.position.set(x, terrain.height(x, z), z);
      obj.rotation.y = yaw;
    };
    place(suyaGroup, -14, -12, 0.4);
    place(busStop, 16, -15, -0.35);
    place(bbGroup, 36, -46, -0.25);
    place(tlGroup, 10, 14, Math.PI);
    place(mastGroup, -42, -48, 0);
    place(fountain, -22, 16, 0);
  }

  function update(dt, focusPos) {
    if (canonicalHidden || !focusPos || (terrain.realMode && terrain.isBridgeAt?.(focusPos.x, focusPos.z))) {
      group.visible = false;
      return;
    }
    group.visible = true;
    clock += dt;

    if (Math.hypot(focusPos.x - seededX, focusPos.z - seededZ) > 380) {
      placeAround(focusPos.x, focusPos.z);
    }

    // Suya smoke rise + Fountain jet pulse + Rigged stall citizens
    suyaSmoke.position.y = 1.7 + ((clock * 0.85) % 1.4);
    suyaSmoke.scale.setScalar(0.7 + ((clock * 0.85) % 1.4) * 0.6);
    jet.scale.y = 0.78 + Math.sin(clock * 6.5) * 0.24;
    const safeDt = Math.min(dt, 0.05);
    if (safeDt > 0 && Math.hypot(focusPos.x - seededX, focusPos.z - seededZ) < 85) {
      for (let i = 0; i < stallActors.length; i++) {
        const actor = stallActors[i];
        actor.holder.getWorldPosition(stallPosition);
        actor.holder.visible = !terrain.isWaterAt?.(stallPosition.x, stallPosition.z);
        if (actor.holder.visible) actor.mixer.update(safeDt);
      }
    }

    // Cycling Traffic Light (every 4s)
    const phase = Math.floor(clock / 4) % 3;
    redMat.color.setHex(phase === 0 ? 0xef4444 : 0x331111);
    ambMat.color.setHex(phase === 1 ? 0xf59e0b : 0x332200);
    grnMat.color.setHex(phase === 2 ? 0x22c55e : 0x0a3318);

    // Blinking 5G Mast Strobe
    strobeMat.color.setHex(Math.sin(clock * 5.2) > 0.2 ? 0xff1e1e : 0x440000);
  }

  return {
    group,
    setCanonicalHidden(h) { canonicalHidden = Boolean(h); if (canonicalHidden) group.visible = false; },
    update,
    dispose() {
      disposed = true;
      bbTex.dispose();
      metalMat.dispose(); yellowMat.dispose(); greenMat.dispose(); whiteMat.dispose(); woodMat.dispose();
      scene.remove(group);
    }
  };
}
