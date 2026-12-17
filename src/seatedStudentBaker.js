import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * Real .glb Seated Student Geometry Baker (src/seatedStudentBaker.js)
 * - Reuses already-loaded formal uniform Boy & Girl .glb templates from npcManager (ZERO extra downloads/textures!)
 * - Applies the auto-validated world-axis seated pose (upright torso, thighs forward ~82°, shins down ~85°, ZERO feet-in-air)
 * - Bakes each SkinnedMesh into a static non-skinned BufferGeometry via applyBoneTransform() (ZERO skeleton/mixer cost!)
 * - Translates baked geometry so local (0, 0, 0) sits precisely at the hip underside contacting the chair seat, facing +Z.
 */

function applyWorldAxisRotation(bone, worldAxis, angleRad) {
  if (!bone || !bone.parent || !bone.userData.restQuat) return;
  bone.quaternion.copy(bone.userData.restQuat);
  bone.parent.updateMatrixWorld(true);
  const parentWorldQ = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(parentWorldQ);
  const localAxis = worldAxis.clone().applyQuaternion(parentWorldQ.invert()).normalize();
  const deltaQ = new THREE.Quaternion().setFromAxisAngle(localAxis, angleRad);
  bone.quaternion.premultiply(deltaQ);
}

function findBoneBySide(root, sideKey, matchFn) {
  let found = null;
  root.traverse((obj) => {
    if (found || !obj.isBone) return;
    const n = (obj.name || '').toLowerCase();
    const isSide =
      sideKey === 'left'
        ? n.includes('left') || n.endsWith('_l') || n.endsWith('.l') || n.includes('_l_')
        : n.includes('right') || n.endsWith('_r') || n.endsWith('.r') || n.includes('_r_');
    if (isSide && matchFn(n)) found = obj;
  });
  return found;
}

/**
 * Pose a cloned 1.30m formal uniform character into an auto-validated seated posture
 * and bake all its SkinnedMeshes into static BufferGeometries anchored at hip-bottom y = 0.
 *
 * @param {THREE.Object3D} templateScene Normalized ~1.30m character template (facing +Z, soles at y=0)
 * @returns {Array<{ geometry: THREE.BufferGeometry, material: THREE.Material }>}
 */
export function bakeSeatedRoleFromTemplate(templateScene) {
  if (!templateScene) return [];

  const wrapper = new THREE.Group();
  const cloned = SkeletonUtils.clone(templateScene);
  wrapper.add(cloned);
  wrapper.updateMatrixWorld(true);

  // 1. Cache clean Rest Pose on all bones
  cloned.traverse((obj) => {
    if (!obj.isBone) return;
    obj.userData.restQuat = obj.quaternion.clone();
    obj.userData.restPos = obj.position.clone();
  });

  const charFwd = new THREE.Vector3(0, 0, 1);
  const charRight = new THREE.Vector3(1, 0, 0);
  const hipPos = new THREE.Vector3();
  const kneePos = new THREE.Vector3();
  const footPos = new THREE.Vector3();
  const upAngle = THREE.MathUtils.degToRad(82);
  const kneeAngle = THREE.MathUtils.degToRad(85);
  const armAngle = THREE.MathUtils.degToRad(26);

  let hipXSum = 0;
  let hipYSum = 0;
  let hipZSum = 0;
  let hipCount = 0;

  // 2. Auto-validated leg chains (Left & Right)
  for (const side of ['left', 'right']) {
    const upLeg = findBoneBySide(cloned, side, (n) => n.includes('upleg') || n.includes('thigh'));
    const lowerLeg = findBoneBySide(
      cloned,
      side,
      (n) => (n.includes('leg') && !n.includes('upleg')) || n.includes('shin') || n.includes('calf')
    );
    let foot = findBoneBySide(cloned, side, (n) => n.includes('foot') || n.includes('ankle'));
    if (!foot && lowerLeg && lowerLeg.children.length > 0) {
      foot = lowerLeg.children.find((c) => c.isBone) || lowerLeg.children[0];
    }

    if (upLeg && lowerLeg) {
      // Auto-pick UpLeg sign -> knee strictly IN FRONT of hip
      let bestUpSign = 1;
      let bestUpScore = -Infinity;
      for (const sign of [1, -1]) {
        applyWorldAxisRotation(upLeg, charRight, sign * upAngle);
        wrapper.updateMatrixWorld(true);
        upLeg.getWorldPosition(hipPos);
        lowerLeg.getWorldPosition(kneePos);
        const diff = kneePos.clone().sub(hipPos);
        const score = diff.dot(charFwd) * 2.0 - Math.abs(diff.y) * 0.5;
        if (score > bestUpScore) {
          bestUpScore = score;
          bestUpSign = sign;
        }
      }
      applyWorldAxisRotation(upLeg, charRight, bestUpSign * upAngle);
      wrapper.updateMatrixWorld(true);

      // Auto-pick LowerLeg sign -> foot strictly BELOW knee (lowest footWorldY!)
      if (foot) {
        let bestKneeSign = 1;
        let lowestFootY = Infinity;
        for (const sign of [1, -1]) {
          applyWorldAxisRotation(lowerLeg, charRight, sign * kneeAngle);
          wrapper.updateMatrixWorld(true);
          foot.getWorldPosition(footPos);
          if (footPos.y < lowestFootY) {
            lowestFootY = footPos.y;
            bestKneeSign = sign;
          }
        }
        applyWorldAxisRotation(lowerLeg, charRight, bestKneeSign * kneeAngle);
        wrapper.updateMatrixWorld(true);
      }

      upLeg.getWorldPosition(hipPos);
      hipXSum += hipPos.x;
      hipYSum += hipPos.y;
      hipZSum += hipPos.z;
      hipCount += 1;
    }

    // Gentle forward arm rest toward lap/desk (auto-pick sign moving hand slightly forward +Z)
    const upperArm = findBoneBySide(
      cloned,
      side,
      (n) => (n.includes('arm') && !n.includes('fore') && !n.includes('lower')) || n.includes('upperarm')
    );
    const foreArm = findBoneBySide(cloned, side, (n) => n.includes('forearm') || n.includes('lowerarm'));
    if (upperArm && foreArm) {
      const shPos = new THREE.Vector3();
      const elPos = new THREE.Vector3();
      let bestArmSign = 1;
      let bestFwd = -Infinity;
      for (const sign of [1, -1]) {
        applyWorldAxisRotation(upperArm, charRight, sign * armAngle);
        wrapper.updateMatrixWorld(true);
        upperArm.getWorldPosition(shPos);
        foreArm.getWorldPosition(elPos);
        const fwd = elPos.clone().sub(shPos).dot(charFwd);
        if (fwd > bestFwd) {
          bestFwd = fwd;
          bestArmSign = sign;
        }
      }
      applyWorldAxisRotation(upperArm, charRight, bestArmSign * armAngle);
      wrapper.updateMatrixWorld(true);
    }
  }

  // 3. Compute hip-bottom seat contact anchor (y = 0 -> rests directly on chair surface!)
  const anchorX = hipCount > 0 ? hipXSum / hipCount : 0;
  const anchorY = hipCount > 0 ? hipYSum / hipCount - 0.082 : 0.56;
  const anchorZ = hipCount > 0 ? hipZSum / hipCount : 0;

  // 4. Bake every SkinnedMesh into a static non-skinned BufferGeometry
  wrapper.updateMatrixWorld(true);
  const bakedParts = [];
  const tmpV = new THREE.Vector3();

  cloned.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry?.attributes?.position) return;

    const srcGeo = obj.geometry;
    const posAttr = srcGeo.attributes.position;
    const count = posAttr.count;
    const bakedPos = new Float32Array(count * 3);

    if (obj.isSkinnedMesh && obj.skeleton) {
      obj.skeleton.update();
      for (let i = 0; i < count; i++) {
        tmpV.fromBufferAttribute(posAttr, i);
        obj.applyBoneTransform(i, tmpV);
        tmpV.applyMatrix4(obj.matrixWorld);
        bakedPos[i * 3] = tmpV.x - anchorX;
        bakedPos[i * 3 + 1] = tmpV.y - anchorY;
        bakedPos[i * 3 + 2] = tmpV.z - anchorZ;
      }
    } else {
      for (let i = 0; i < count; i++) {
        tmpV.fromBufferAttribute(posAttr, i);
        tmpV.applyMatrix4(obj.matrixWorld);
        bakedPos[i * 3] = tmpV.x - anchorX;
        bakedPos[i * 3 + 1] = tmpV.y - anchorY;
        bakedPos[i * 3 + 2] = tmpV.z - anchorZ;
      }
    }

    const bakedGeo = new THREE.BufferGeometry();
    bakedGeo.setAttribute('position', new THREE.BufferAttribute(bakedPos, 3));
    if (srcGeo.attributes.uv) {
      bakedGeo.setAttribute('uv', srcGeo.attributes.uv.clone());
    }
    if (srcGeo.index) {
      bakedGeo.setIndex(srcGeo.index.clone());
    }
    bakedGeo.computeVertexNormals();
    bakedGeo.computeBoundingBox();
    bakedGeo.computeBoundingSphere();

    // Share existing GPU material & textures (zero extra texture RAM!)
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (mat && 'envMapIntensity' in mat) {
      mat.envMapIntensity = 0.88;
    }
    bakedParts.push({ geometry: bakedGeo, material: mat });
  });

  return bakedParts;
}

/**
 * Builds cached static seated Boy & Girl baked parts from npcManager's already-loaded GLB templates.
 */
export function bakeSeatedStudentsFromNPCManager(npcManager) {
  const boyTpl = npcManager?.getRoleTemplate?.('npc_boy');
  const girlTpl = npcManager?.getRoleTemplate?.('npc_girl');
  const boyParts = boyTpl?.scene ? bakeSeatedRoleFromTemplate(boyTpl.scene) : [];
  const girlParts = girlTpl?.scene ? bakeSeatedRoleFromTemplate(girlTpl.scene) : [];
  console.log(
    `🪑 [SeatedStudentBaker] Baked static .glb seated meshes -> Boy parts: ${boyParts.length}, Girl parts: ${girlParts.length}`
  );
  return { boyParts, girlParts };
}
