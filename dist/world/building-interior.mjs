// Lightweight Procedural Enterable Building Interiors (Milestone 2).
//
// Lets the player step inside any live Nigerian building (press E near a building wall/entrance)
// into a clean, sunlit procedural interior room (tiled floor, painted walls, spinning ceiling fan,
// warm desk/seating, and panoramic windows looking out over the live sky).
// Built lazily on first entry (0 boot cost, 0 cached materials added).

import * as THREE from 'three';

const ROOM_W = 11.0;
const ROOM_D = 10.0;
const ROOM_H = 4.2;

export function createBuildingInterior({ scene, loco, camRig, hud }) {
  let active = false;
  let roomGroup = null;
  let fanBlades = null;
  const savedReturn = { x: 0, y: 0, z: 0, yaw: 0 };
  const roomOrigin = new THREE.Vector3(0, 620, 0); // High sunlit interior pocket with live sky view

  let enterLabel = 'Nigerian Building';
  function ensureRoomBuilt() {
    if (roomGroup) return;
    roomGroup = new THREE.Group();
    roomGroup.name = 'proceduralBuildingInterior';
    roomGroup.visible = false;

    const themeKey = /market/i.test(enterLabel) ? 'market' : /shrine|quilox|playhouse/i.test(enterLabel) ? 'shrine' : /shop|computer|village/i.test(enterLabel) ? 'shop' : null;
    const theme = themeKey ? SHOP_THEMES[themeKey] : null;
    const floorMat = new THREE.MeshLambertMaterial({ color: 0xdfd3be });
    const wallMat = new THREE.MeshLambertMaterial({ color: theme ? theme.wall : 0xf4efe6 });
    const accentMat = new THREE.MeshLambertMaterial({ color: theme ? theme.accent : 0x1e5c4a });
    const woodMat = new THREE.MeshLambertMaterial({ color: 0x7a4d2c });
    const metalMat = new THREE.MeshLambertMaterial({ color: 0x2b343d });
    const glassMat = new THREE.MeshBasicMaterial({ color: 0x9fd0f0, transparent: true, opacity: 0.22 });

    // Tiled floor & ceiling
    const floor = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.3, ROOM_D), floorMat);
    floor.position.set(0, -0.15, 0);
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.25, ROOM_D), wallMat);
    ceiling.position.set(0, ROOM_H + 0.12, 0);

    // Back wall + accent feature wall + left/right walls with panoramic window cutouts
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, ROOM_H, 0.28), accentMat);
    backWall.position.set(0, ROOM_H * 0.5, -ROOM_D * 0.5);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, ROOM_H, ROOM_D), wallMat);
    leftWall.position.set(-ROOM_W * 0.5, ROOM_H * 0.5, 0);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, ROOM_H, ROOM_D), wallMat);
    rightWall.position.set(ROOM_W * 0.5, ROOM_H * 0.5, 0);

    // Front panoramic window wall (low sill + upper lintel + glass pane looking out at live sky!)
    const frontSill = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 1.05, 0.28), wallMat);
    frontSill.position.set(0, 0.525, ROOM_D * 0.5);
    const frontTop = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.85, 0.28), wallMat);
    frontTop.position.set(0, ROOM_H - 0.425, ROOM_D * 0.5);
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W - 0.4, ROOM_H - 1.9), glassMat);
    frontGlass.position.set(0, 2.2, ROOM_D * 0.5 - 0.05);
    frontGlass.rotation.y = Math.PI;

    // Exit door frame on back wall
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.35, 0.12), woodMat);
    door.position.set(0, 1.18, -ROOM_D * 0.5 + 0.16);

    // Warm Nigerian lounge furniture: reception desk + coffee table + 2 sofas
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.85), woodMat);
    desk.position.set(-2.6, 0.48, -2.8);
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.46, 0.9), woodMat);
    table.position.set(2.2, 0.23, 0.4);
    const sofa = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.72, 0.85), accentMat);
    sofa.position.set(2.2, 0.36, -1.0);

    // Spinning ceiling fan
    fanBlades = new THREE.Group();
    fanBlades.position.set(0, ROOM_H - 0.32, 0);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 8), metalMat);
    fanBlades.add(hub);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.03, 0.18), woodMat);
      blade.rotation.y = (i * Math.PI) / 2;
      blade.position.set(Math.cos((i * Math.PI) / 2) * 0.78, -0.04, -Math.sin((i * Math.PI) / 2) * 0.78);
      fanBlades.add(blade);
    }

    // Warm interior point light (active only while inside)
    const lamp = new THREE.PointLight(0xffe6b8, 2.2, 18, 1.5);
    lamp.position.set(0, ROOM_H - 0.5, 0);

    roomGroup.add(floor, ceiling, backWall, leftWall, rightWall, frontSill, frontTop, frontGlass, door, desk, table, sofa, fanBlades, lamp);
    scene.add(roomGroup);
  }

  const SHOP_THEMES = {
    market: { wall: 0xf4e8d0, accent: 0xb45309, label: 'Market Stall' },
    shrine: { wall: 0x1c1410, accent: 0xc92a3e, label: 'Afrobeats Shrine' },
    shop: { wall: 0xe8f0f8, accent: 0x1e5c4a, label: 'Computer Village Shop' },
  };
  function enter(label = 'Nigerian Building') {
    if (active) return false;
    enterLabel = label;
    if (roomGroup) { scene.remove(roomGroup); roomGroup.traverse((o) => { if (o.isMesh) { o.geometry?.dispose(); } }); roomGroup = null; }
    ensureRoomBuilt();
    const p = loco.root.position;
    savedReturn.x = p.x;
    savedReturn.y = p.y;
    savedReturn.z = p.z;
    savedReturn.yaw = loco.root.rotation.y;

    roomOrigin.set(p.x, Math.max(480, p.y + 420), p.z);
    roomGroup.position.copy(roomOrigin);
    roomGroup.visible = true;

    loco.root.position.set(roomOrigin.x, roomOrigin.y + 0.05, roomOrigin.z - 2.4);
    loco.root.rotation.y = 0;
    camRig.state.yaw = Math.PI;
    camRig.state.pitch = 0.02;
    camRig.setMode('FP', true);
    camRig.snapImmediate(loco.root.position, loco.state);
    active = true;
    hud.showToast(`Entered ${label} — Press I to Exit to Street`);
    return true;
  }

  function exit() {
    if (!active) return false;
    active = false;
    if (roomGroup) roomGroup.visible = false;
    loco.root.position.set(savedReturn.x, savedReturn.y + 0.1, savedReturn.z);
    loco.root.rotation.y = savedReturn.yaw;
    camRig.setMode('TP', true);
    camRig.snapImmediate(loco.root.position, loco.state);
    hud.showToast('Exited to Street');
    return true;
  }

  function update(dt) {
    if (!active || !roomGroup) return;
    if (fanBlades) fanBlades.rotation.y += dt * 4.2;
    // Clamp player smoothly inside the procedural room floor
    const p = loco.root.position;
    const minX = roomOrigin.x - ROOM_W * 0.5 + 0.6;
    const maxX = roomOrigin.x + ROOM_W * 0.5 - 0.6;
    const minZ = roomOrigin.z - ROOM_D * 0.5 + 0.6;
    const maxZ = roomOrigin.z + ROOM_D * 0.5 - 0.6;
    if (p.x < minX) p.x = minX;
    if (p.x > maxX) p.x = maxX;
    if (p.z < minZ) p.z = minZ;
    if (p.z > maxZ) p.z = maxZ;
    p.y = roomOrigin.y;
  }

  function isNearLiveBuilding(pos, colliders) {
    if (!colliders || colliders.length === 0) return false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (pos.x >= c.minX - 2.4 && pos.x <= c.maxX + 2.4 && pos.z >= c.minZ - 2.4 && pos.z <= c.maxZ + 2.4) {
        return true;
      }
    }
    return false;
  }

  return {
    get isInside() { return active; },
    enter,
    exit,
    toggle(pos, colliders, label) {
      if (active) return exit();
      if (isNearLiveBuilding(pos, colliders)) return enter(label);
      return false;
    },
    isNearLiveBuilding,
    update,
    dispose() {
      if (!roomGroup) return;
      roomGroup.traverse((o) => {
        if (o.isMesh) {
          o.geometry?.dispose();
          o.material?.dispose();
        }
      });
      scene.remove(roomGroup);
      roomGroup = null;
    }
  };
}
