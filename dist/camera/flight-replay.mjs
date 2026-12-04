import * as THREE from 'three';

const SAMPLE_INTERVAL = 1 / 20;
const MAX_SAMPLES = 20 * 90;

export function createFlightReplay({ camera, loco, aerial, terrain, onRestore }) {
  const costume = [aerial.wingsuitGroup, aerial.parachuteGroup, aerial.powerBoostGroup];
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  let frames = [];
  let timestamp = 0;
  let sampleAt = 0;
  let elapsed = 0;
  let index = 0;
  let restore = null;

  function capture() {
    return {
      time: timestamp, position: loco.root.position.clone(), heading: loco.root.quaternion.clone(),
      lean: loco.model.quaternion.clone(), visible: loco.model.visible,
      costume: costume.map(group => ({ visible: group.visible, rotation: group.quaternion.clone() })),
      yaw: loco.root.rotation.y, speed: aerial.state.active ? aerial.state.airspeed : 0
    };
  }

  function apply(frame) {
    loco.root.position.copy(frame.position);
    loco.root.quaternion.copy(frame.heading);
    loco.model.quaternion.copy(frame.lean);
    loco.model.visible = frame.visible;
    costume.forEach((group, i) => {
      group.visible = frame.costume[i].visible;
      group.quaternion.copy(frame.costume[i].rotation);
    });
  }

  function stop() {
    if (!restore) return;
    apply(restore.pose);
    camera.fov = restore.fov;
    camera.near = restore.near;
    camera.updateProjectionMatrix();
    restore = null;
    onRestore();
  }

  return {
    get playing() { return Boolean(restore); },
    get available() { return frames.length >= 20; },
    reset() {
      stop();
      frames = [];
      timestamp = 0;
      sampleAt = 0;
    },
    record(dt, final = false) {
      timestamp += dt;
      if (!final && timestamp < sampleAt) return;
      const frame = capture();
      if (frames.at(-1)?.time === frame.time) frames[frames.length - 1] = frame;
      else frames.push(frame);
      if (frames.length > MAX_SAMPLES) frames.shift();
      sampleAt = timestamp + SAMPLE_INTERVAL;
    },
    play() {
      if (restore || !this.available) return false;
      restore = { pose: capture(), fov: camera.fov, near: camera.near };
      elapsed = frames[0].time;
      index = 0;
      return true;
    },
    stop,
    update(dt) {
      if (!restore) return;
      elapsed += dt;
      while (index + 1 < frames.length && frames[index + 1].time <= elapsed) index++;
      const a = frames[index];
      const b = frames[index + 1];
      if (!b) { stop(); return; }
      const t = (elapsed - a.time) / (b.time - a.time);
      apply(t < 0.5 ? a : b);
      loco.root.position.lerpVectors(a.position, b.position, t);
      loco.root.quaternion.slerpQuaternions(a.heading, b.heading, t);
      loco.model.quaternion.slerpQuaternions(a.lean, b.lean, t);
      costume.forEach((group, i) => {
        group.quaternion.slerpQuaternions(a.costume[i].rotation, b.costume[i].rotation, t);
      });
      const yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * t;
      const speed = THREE.MathUtils.lerp(a.speed, b.speed, t);
      const wide = 1 - THREE.MathUtils.smoothstep(speed, 2, 38);
      const orbit = yaw - 1.18 + Math.sin(elapsed * 0.55) * 0.44;
      const radius = 9 + wide * 21;
      position.copy(loco.root.position);
      position.x += Math.sin(orbit) * radius;
      position.z += Math.cos(orbit) * radius;
      position.y += 3.8 + wide * 11;
      position.y = Math.max(position.y, terrain.height(position.x, position.z) + 2.5);
      camera.position.copy(position);
      target.copy(loco.root.position);
      target.y += 0.9;
      camera.lookAt(target);
      camera.fov = 58 + wide * 14;
      camera.near = 0.1;
      camera.updateProjectionMatrix();
    }
  };
}
