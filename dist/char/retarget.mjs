import * as THREE from 'three';

/**
 * World-space skeletal retargeting with in-place pelvis bounce & weight shift.
 *
 * Copies whole-hierarchy world-space bone rotation deltas from the clip donor
 * onto the target skeleton AND preserves real mocap vertical (Y) and lateral (X)
 * pelvis translation while stripping only forward (Z) root progression so the
 * character moves with genuine weight instead of floating stiffly.
 */
const _bareCache = new Map();
const bareBoneName = (n = '') => {
  let out = _bareCache.get(n);
  if (out === undefined) {
    out = n.replace(/^mixamorig:?/i, '');
    _bareCache.set(n, out);
  }
  return out;
};

export function buildRetargeter(sourceRoot, targetRoot) {
  const srcAll = allNodes(sourceRoot);
  const tgtAll = allNodes(targetRoot);
  const srcBones = srcAll.filter(o => o.isBone);
  const tgtBones = tgtAll.filter(o => o.isBone);

  const srcRestWorld = worldQuats(srcAll, () => null);
  const tgtRestWorld = worldQuats(tgtAll, () => null);

  const srcHip = srcBones.find(b => /Hips$/i.test(b.name));
  const tgtHip = tgtBones.find(b => /Hips$/i.test(b.name));
  const frameFix = (srcHip && tgtHip)
    ? tgtRestWorld.get(tgtHip).clone().multiply(srcRestWorld.get(srcHip).clone().invert())
    : new THREE.Quaternion();
  const frameFixInv = frameFix.clone().invert();

  // Compute rest hip world positions & height ratio to scale hip bounce accurately
  const srcHipRestW = new THREE.Vector3();
  const tgtHipRestW = new THREE.Vector3();
  if (srcHip) srcHip.getWorldPosition(srcHipRestW);
  if (tgtHip) tgtHip.getWorldPosition(tgtHipRestW);
  const heightRatio = (srcHipRestW.y > 0.05 && tgtHipRestW.y > 0.05)
    ? tgtHipRestW.y / srcHipRestW.y
    : 1;

  // World scale of tgtHip's parent so we convert world-meter deltas back into tgtHip local units (cm)
  const tgtHipParentScale = new THREE.Vector3(1, 1, 1);
  const tgtHipParentQuatInv = new THREE.Quaternion();
  if (tgtHip?.parent) {
    tgtHip.parent.getWorldScale(tgtHipParentScale);
    tgtHip.parent.getWorldQuaternion(tgtHipParentQuatInv).invert();
  }
  const srcHipParentScale = new THREE.Vector3(1, 1, 1);
  const srcHipParentQuat = new THREE.Quaternion();
  if (srcHip?.parent) {
    srcHip.parent.getWorldScale(srcHipParentScale);
    srcHip.parent.getWorldQuaternion(srcHipParentQuat);
  }

  return function retarget(clip, name, opts = {}) {
    const fps = opts.fps || 30;
    const duration = clip.duration;
    const times = [];
    const step = 1 / fps;
    for (let t = 0; t < duration; t += step) times.push(+t.toFixed(4));
    times.push(+duration.toFixed(4));

    const sampled = sampleClip(clip, srcBones);
    const hipPosSampler = srcHip ? sampleBonePos(clip, srcHip) : null;
    const outValues = new Map();
    for (const bone of tgtBones) outValues.set(bone, new Float32Array(times.length * 4));

    // Sample hip world-space deltas across the clip so we can keep real vertical bounce (Y)
    // and lateral weight sway (X) while stripping linear forward root motion (Z).
    let hipOutPos = null;
    if (tgtHip && hipPosSampler) {
      const worldDeltas = times.map(time => {
        const p = hipPosSampler(time);
        const localDelta = p.clone().sub(srcHip.position);
        localDelta.multiply(srcHipParentScale).applyQuaternion(srcHipParentQuat);
        localDelta.applyQuaternion(frameFix).multiplyScalar(heightRatio);
        return localDelta;
      });
      const first = worldDeltas[0];
      const last = worldDeltas[worldDeltas.length - 1];
      const driftX = last.x - first.x;
      const driftZ = last.z - first.z;
      // Average Y offset so hip rests near natural bind height
      const meanY = worldDeltas.reduce((s, d) => s + d.y, 0) / worldDeltas.length;

      hipOutPos = new Float32Array(times.length * 3);
      worldDeltas.forEach((d, frame) => {
        const frac = frame / Math.max(1, times.length - 1);
        // Strip root forward progression (Z) & any linear X drift, keep real cyclic X sway & Y bounce
        const cleanW = new THREE.Vector3(
          THREE.MathUtils.clamp((d.x - first.x - driftX * frac), -0.08, 0.08),
          THREE.MathUtils.clamp((d.y - meanY) * 0.92, -0.10, 0.10),
          0
        );
        // Convert back to tgtHip local space
        cleanW.applyQuaternion(tgtHipParentQuatInv);
        cleanW.set(
          cleanW.x / (tgtHipParentScale.x || 1),
          cleanW.y / (tgtHipParentScale.y || 1),
          cleanW.z / (tgtHipParentScale.z || 1)
        );
        const finalLocal = tgtHip.position.clone().add(cleanW);
        const o = frame * 3;
        hipOutPos[o] = finalLocal.x;
        hipOutPos[o + 1] = finalLocal.y;
        hipOutPos[o + 2] = finalLocal.z;
      });
    }

    times.forEach((time, frame) => {
      const srcWorld = worldQuats(srcAll, (node) => {
        const s = sampled.get(node);
        return s ? s(time) : node.quaternion;
      });

      const tgtSet = new Set(tgtAll);
      const tgtWorld = new Map();
      for (const node of tgtAll) {
        const parent = node.parent;
        const parentWorld = parent && tgtSet.has(parent) ? tgtWorld.get(parent) : null;

        if (!node.isBone) {
          const w = parentWorld ? parentWorld.clone().multiply(node.quaternion) : node.quaternion.clone();
          tgtWorld.set(node, w);
          continue;
        }

        const sBone = srcBones.find(b => bareBoneName(b.name) === bareBoneName(node.name));
        const sRest = srcRestWorld.get(sBone);
        const sNow = sBone ? srcWorld.get(sBone) : null;
        const tRest = tgtRestWorld.get(node);
        if (!sRest || !sNow || !tRest) {
          const w = parentWorld ? parentWorld.clone().multiply(node.quaternion) : node.quaternion.clone();
          tgtWorld.set(node, w);
          continue;
        }

        const delta = frameFix.clone()
          .multiply(sNow.clone().multiply(sRest.clone().invert()))
          .multiply(frameFixInv);
        const desiredWorld = delta.multiply(tRest);
        const local = parentWorld ? parentWorld.clone().invert().multiply(desiredWorld) : desiredWorld.clone();
        tgtWorld.set(node, desiredWorld);

        const arr = outValues.get(node);
        const o = frame * 4;
        arr[o] = local.x; arr[o + 1] = local.y; arr[o + 2] = local.z; arr[o + 3] = local.w;
      }
    });

    const tracks = [];
    for (const [bone, values] of outValues) {
      tracks.push(new THREE.QuaternionKeyframeTrack(bone.name + '.quaternion', times.slice(), Array.from(values)));
    }
    if (tgtHip && hipOutPos) {
      tracks.push(new THREE.VectorKeyframeTrack(tgtHip.name + '.position', times.slice(), Array.from(hipOutPos)));
    }
    return new THREE.AnimationClip(name || clip.name, duration, tracks);
  };
}

function allNodes(root) {
  const arr = [];
  root.updateWorldMatrix(true, true);
  root.traverse(o => arr.push(o));
  return arr;
}

function worldQuats(nodes, localFn) {
  const set = new Set(nodes);
  const out = new Map();
  for (const node of nodes) {
    const local = localFn(node) || node.quaternion;
    const parent = node.parent;
    const parentWorld = parent && set.has(parent) ? out.get(parent) : null;
    out.set(node, parentWorld ? parentWorld.clone().multiply(local) : local.clone());
  }
  return out;
}

function sampleClip(clip, bones) {
  const byBone = new Map();
  for (const track of clip.tracks) {
    if (!track.name.endsWith('.quaternion')) continue;
    const boneName = track.name.slice(0, track.name.lastIndexOf('.'));
    const bone = bones.find(b => bareBoneName(b.name) === bareBoneName(boneName));
    if (!bone) continue;
    const interp = track.createInterpolant();
    const buffer = interp.resultBuffer;
    byBone.set(bone, (time) => {
      interp.evaluate(time);
      return new THREE.Quaternion(buffer[0], buffer[1], buffer[2], buffer[3]);
    });
  }
  return byBone;
}

function sampleBonePos(clip, bone) {
  const track = clip.tracks.find(t => t.name.endsWith('.position') && bareBoneName(t.name.slice(0, t.name.lastIndexOf('.'))) === bareBoneName(bone.name));
  if (!track) return null;
  const interp = track.createInterpolant();
  const buffer = interp.resultBuffer;
  return (time) => {
    interp.evaluate(time);
    return new THREE.Vector3(buffer[0], buffer[1], buffer[2]);
  };
}
