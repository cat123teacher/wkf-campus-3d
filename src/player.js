import * as THREE from 'three';
import { getContactShadowTexture } from './textures.js';
import { CampusPathfinder } from './pathfinding.js';
import {
  clampGrade,
  normalizeBuildId,
  getPlayerBuildSpec,
  getGradeTargetHeight,
  getWalkCadenceFactor,
  normalizeCharacterToHeight,
  getOverheadY,
} from './heightScale.js';
import {
  CAMPUS_DIMS,
  CLASSROOM_SPECS,
  COLLIDERS_1F,
  COLLIDERS_GF,
  GRAND_STAIR,
  STAIR_BASIS,
  WALKABLE_1F_ZONES,
  worldToStairLocal,
} from './campusConfig.js';

/**
 * Base outdoor & common-area seating spots (1/F Grade 1-6 classroom empty chairs
 * are dynamically registered from classrooms.js via registerInteractiveSeats!)
 */
const BASE_SEAT_SPOTS = [
  // G/F Atrium Plaza planter benches
  { id: 'atrium-bench-1', floor: 'GF', type: 'bench', label: '中庭長椅', x: 22.0, y: 0.46, floorY: 0, z: -20.2, facingYaw: 0 },
  { id: 'atrium-bench-2', floor: 'GF', type: 'bench', label: '中庭長椅', x: 36.5, y: 0.46, floorY: 0, z: -20.2, facingYaw: 0 },
  { id: 'atrium-bench-3', floor: 'GF', type: 'bench', label: '中庭長椅', x: 22.0, y: 0.46, floorY: 0, z: -28.2, facingYaw: Math.PI },
  { id: 'atrium-bench-4', floor: 'GF', type: 'bench', label: '中庭長椅', x: 36.5, y: 0.46, floorY: 0, z: -28.2, facingYaw: Math.PI },
  // 1/F Primary School Library reading corners
  { id: 'lib-seat-1', floor: '1F', type: 'bench', label: '圖書館閱讀角', x: 18.0, y: 4.65, floorY: 4.2, z: -35.2, facingYaw: Math.PI },
  { id: 'lib-seat-2', floor: '1F', type: 'bench', label: '圖書館閱讀角', x: 20.5, y: 4.65, floorY: 4.2, z: -36.8, facingYaw: Math.PI },
  { id: 'lib-seat-3', floor: '1F', type: 'bench', label: '圖書館閱讀角', x: 23.2, y: 4.65, floorY: 4.2, z: -35.0, facingYaw: -Math.PI / 2 },
  // 1/F Atrium ring resting spot
  { id: 'ring-bench-1', floor: '1F', type: 'bench', label: '中庭迴廊休憩座', x: 26.0, y: 4.65, floorY: 4.2, z: -29.2, facingYaw: 0 },
];

function createPlayerBubbleSprite() {
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 84;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.3, 0.54, 1);
  sprite.position.set(0, 1.78, 0);
  sprite.visible = false;
  sprite.userData.canvas = c;
  sprite.userData.tex = tex;
  return sprite;
}

function setPlayerBubbleText(sprite, text) {
  const c = sprite.userData.canvas;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(10, 8, c.width - 20, c.height - 18, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px "Noto Sans TC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 - 1);
  sprite.userData.tex.needsUpdate = true;
}

/** Procedural Tartan Plaid Texture for Girl Formal Skirt & Bow Tie */
function createPlayerTartanTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1f5e8a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(26, 128, 86, 0.72)';
  for (let i = 0; i < 256; i += 64) {
    ctx.fillRect(i, 0, 28, 256);
    ctx.fillRect(0, i, 256, 28);
  }
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  for (let i = 36; i < 256; i += 64) {
    ctx.fillRect(i, 0, 6, 256);
    ctx.fillRect(0, i, 256, 6);
  }
  ctx.fillStyle = '#d43535';
  for (let i = 13; i < 256; i += 64) {
    ctx.fillRect(i, 0, 2, 256);
    ctx.fillRect(0, i, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural Navy Necktie with Two Diagonal Orange Stripes for Boy Formal Uniform */
function createPlayerBoyTieTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#14264a';
  ctx.fillRect(0, 0, 64, 192);
  ctx.strokeStyle = '#e8781a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-10, 72);
  ctx.lineTo(74, 46);
  ctx.moveTo(-10, 102);
  ctx.lineTo(74, 76);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural Primary School Student Fallback (supports Boy/Girl x Formal/PE Uniform!)
 * Boy Formal: white long-sleeve shirt + crest + navy necktie w/ 2 orange stripes + navy trousers + black shoes
 * Girl Formal: white short-sleeve blouse + tartan bow tie + pleated tartan skirt + white socks + black Mary Janes + twin braids
 * PE Uniform: purple short-sleeve PE jersey + dark navy shorts + white sneakers (preserving boy/girl hairstyles!)
 */
function createProceduralStudent(gender = 'girl', uniformType = 'formal') {
  const root = new THREE.Group();
  root.name = `ProceduralStudent_${gender}_${uniformType}`;
  const isGirl = gender === 'girl';
  const isFormal = uniformType === 'formal';
  const sc = isGirl ? 0.90 : 0.94; // 1.25m girl vs 1.30m boy

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4ccb0, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x221c18, roughness: 0.78 });
  const topMat = new THREE.MeshStandardMaterial({
    color: isFormal ? 0xf6f7f9 : 0x6b3fa0,
    roughness: 0.62,
  });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x1a2b4c, roughness: 0.72 });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: isFormal ? 0x1b1e23 : 0xf6f7f9,
    roughness: 0.42,
  });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xf6f7f9, roughness: 0.72 });
  const crestMat = new THREE.MeshStandardMaterial({ color: 0xe5b949, roughness: 0.35, metalness: 0.4 });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.74 * sc;
  root.add(bodyGroup);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16 * sc, 0.27 * sc, 8, 14), topMat);
  torso.position.y = 0.21 * sc;
  torso.castShadow = true;
  bodyGroup.add(torso);

  if (isFormal) {
    // School crest badge on left chest
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.05, 0.015), crestMat);
    crest.position.set(0.075 * sc, 0.27 * sc, 0.15 * sc);
    bodyGroup.add(crest);

    if (isGirl) {
      const tartanMat = new THREE.MeshStandardMaterial({ map: createPlayerTartanTex(), roughness: 0.68 });
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.11 * sc, 0.06 * sc, 0.03), tartanMat);
      bow.position.set(0, 0.34 * sc, 0.15 * sc);
      bodyGroup.add(bow);
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155 * sc, 0.245 * sc, 0.32 * sc, 16),
        tartanMat
      );
      skirt.position.y = -0.05 * sc;
      skirt.castShadow = true;
      bodyGroup.add(skirt);
    } else {
      const tieMat = new THREE.MeshStandardMaterial({ map: createPlayerBoyTieTex(), roughness: 0.55 });
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.055 * sc, 0.24 * sc, 0.02), tieMat);
      tie.position.set(0, 0.22 * sc, 0.155 * sc);
      bodyGroup.add(tie);
      const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * sc, 0.17 * sc, 0.16 * sc, 14), navyMat);
      waist.position.y = 0.0;
      bodyGroup.add(waist);
    }
  } else {
    const shortsWaist = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * sc, 0.17 * sc, 0.17 * sc, 14), navyMat);
    shortsWaist.position.y = 0.0;
    shortsWaist.castShadow = true;
    bodyGroup.add(shortsWaist);
  }

  // Head + Gender-distinct Hairstyle
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.56 * sc;
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15 * sc, 16, 14), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.158 * sc, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.y = 0.015 * sc;
  hair.rotation.x = -0.14;
  hair.castShadow = true;
  headGroup.add(hair);

  if (isGirl) {
    // Twin braids for girl
    for (const side of [-1, 1]) {
      const braid = new THREE.Mesh(new THREE.CapsuleGeometry(0.036 * sc, 0.17 * sc, 5, 8), hairMat);
      braid.position.set(side * 0.14 * sc, -0.09 * sc, -0.04 * sc);
      braid.castShadow = true;
      headGroup.add(braid);
    }
  }

  const eyeGeo = new THREE.SphereGeometry(0.016 * sc, 8, 8);
  const leftEye = new THREE.Mesh(eyeGeo, hairMat);
  leftEye.position.set(-0.052 * sc, 0.01 * sc, 0.135 * sc);
  headGroup.add(leftEye);
  const rightEye = new THREE.Mesh(eyeGeo, hairMat);
  rightEye.position.set(0.052 * sc, 0.01 * sc, 0.135 * sc);
  headGroup.add(rightEye);

  // Articulated Arms
  const makeArm = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.21 * sc, 0.34 * sc, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * sc, 0.05 * sc, 0.16 * sc, 10), topMat);
    sleeve.position.y = -0.07 * sc;
    sleeve.castShadow = true;
    pivot.add(sleeve);
    const lowerArmMat = isFormal && !isGirl ? topMat : skinMat; // Long sleeve for boy formal
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.04 * sc, 0.22 * sc, 6, 10), lowerArmMat);
    arm.position.y = -0.25 * sc;
    arm.castShadow = true;
    pivot.add(arm);
    bodyGroup.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Articulated Legs
  const makeLeg = (side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.088 * sc, 0.69 * sc, 0);
    if (isFormal && !isGirl) {
      // Boy long navy trousers
      const trouser = new THREE.Mesh(new THREE.CapsuleGeometry(0.056 * sc, 0.44 * sc, 6, 10), navyMat);
      trouser.position.y = -0.3 * sc;
      trouser.castShadow = true;
      pivot.add(trouser);
    } else {
      if (!isFormal) {
        const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * sc, 0.06 * sc, 0.2 * sc, 10), navyMat);
        upper.position.y = -0.1 * sc;
        pivot.add(upper);
      }
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.046 * sc, 0.28 * sc, 6, 10), skinMat);
      shin.position.y = -0.36 * sc;
      shin.castShadow = true;
      pivot.add(shin);
      if (isFormal && isGirl) {
        const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * sc, 0.046 * sc, 0.13 * sc, 8), sockMat);
        sock.position.y = -0.55 * sc;
        pivot.add(sock);
      }
    }
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1 * sc, 0.08 * sc, 0.19 * sc), shoeMat);
    shoe.position.set(0, -0.64 * sc, 0.03 * sc);
    shoe.castShadow = true;
    pivot.add(shoe);
    root.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  root.userData.rig = { bodyGroup, leftArm, rightArm, leftLeg, rightLeg, baseY: 0.74 * sc };
  return root;
}

/**
 * Player Controller, Multi-floor Stair Physics, Click-to-Move Pathing & Dual Camera Modes
 */
export class CampusPlayerController {
  constructor({ scene, camera, domElement, modelLoader, walkableMeshes }) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    this.modelLoader = modelLoader;
    this.walkableMeshes = walkableMeshes;

    // Player state
    this.playerGroup = new THREE.Group();
    this.playerGroup.position.set(-11.5, 0, 38.0); // South main entrance forecourt spawn (v2)
    this.scene.add(this.playerGroup);

    this.facingYaw = Math.PI; // Facing North (-Z) toward main portico
    this.speed = 6.2; // meters/sec
    this.radius = 0.30; // Optimized for smooth doorway & 1.0m classroom aisle navigation
    this.walkPhase = 0;
    this.mixer = null;

    // Input state
    this.keys = new Set();
    this.joystick = { x: 0, y: 0, magnitude: 0 };
    this.waypoints = [];

    // Reusable math vectors for camera-relative 360° movement & quaternion.slerp turning
    this._camFwd = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._upVec = new THREE.Vector3(0, 1, 0);
    this._targetQuat = new THREE.Quaternion();

    // Camera state
    this.cameraMode = 'follow'; // 'follow' | 'overview'
    this.camYaw = 0; // 0 = camera behind player looking North (-Z)
    this.camPitch = 0.26; // radians above horizon
    this.camDistance = 7.2;
    this.overviewTarget = new THREE.Vector3(-4, 2, 0);
    this.overviewDistance = 92;
    this.overviewPitch = 0.78;
    this.overviewYaw = 0.25;

    // Multi-touch safe pointer interaction (tracks only its own camera pointerId!)
    this._dragging = false;
    this._camPointerId = null;
    this._pointerDownPos = { x: 0, y: 0 };
    this._lastPointerPos = { x: 0, y: 0 };
    this._raycaster = new THREE.Raycaster();

    // Animated click-to-move destination marker & A* path preview line
    this.pathfinder = new CampusPathfinder();
    this._finalNavTarget = null;
    this._finalNavFloor = null;
    this._stuckTimer = 0;
    this._stuckAnchor = new THREE.Vector3();
    this._repathRetries = 0;

    this.clickMarker = this._createClickMarker();
    this.scene.add(this.clickMarker);

    this.pathLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.65,
      })
    );
    this.pathLine.visible = false;
    this.pathLine.frustumCulled = false;
    this.scene.add(this.pathLine);

    // Lightweight Grounded Soft Contact Shadow under Protagonist's Feet (zero dynamic shadow cost!)
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 16),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.025;
    this.contactShadow = contactShadow;
    this.playerGroup.add(contactShadow);

    this.grade = 3;
    this.buildId = 'standard';
    this.widthFactor = 1.0;
    this.depthFactor = 1.0;
    this.actualHeight = getGradeTargetHeight(3, false);
    this.baseModelY = 0;

    // Phase 1 Interactive States (Wave / Jump / Sit / Elevator Control Lock / Bubble)
    this.controlLocked = false;
    this.modalPaused = false;
    this.waveTimer = 0;
    this.jumpTimer = 0;
    this.jumpDuration = 0.58;
    this.jumpHeight = 0.65;
    this.landBounceTimer = 0;
    this.isSitting = false;
    this.activeSeat = null;
    this.preSitPos = null;
    this._seatedBones = null;
    this._savedBoneQuats = null;
    this.interactiveSeats = [...BASE_SEAT_SPOTS];
    this.bubbleTimer = 0;
    this.bubbleSprite = createPlayerBubbleSprite();
    this.playerGroup.add(this.bubbleSprite);

    this._bindEvents();
  }

  async initModel(gender = 'girl', uniformType = 'formal', grade = 3, buildId = 'standard') {
    await this.switchPlayerCharacter(gender, uniformType, grade, buildId);
  }

  /**
   * Seamless in-place Dual-Protagonist character swap (preserves exact X, Y, Z, floor, facing & camera!)
   * Supports Grade 1 - Grade 6 realistic height scaling (1.18m -> 1.51m) & Body Build (slim / standard / chubby).
   */
  async switchPlayerCharacter(
    gender = 'girl',
    uniformType = 'formal',
    grade = this.grade,
    buildId = this.buildId
  ) {
    this.gender = gender;
    this.uniformType = uniformType;
    this.grade = clampGrade(grade);
    this.buildId = normalizeBuildId(buildId);
    const buildSpec = getPlayerBuildSpec(this.buildId);
    this.widthFactor = buildSpec.widthFactor;
    this.depthFactor = buildSpec.depthFactor;
    this.actualHeight = getGradeTargetHeight(this.grade, false);

    // Cleanly dispose previous AnimationMixer & remove previous model (zero memory leaks!)
    if (this.mixer) {
      this.mixer.stopAllAction();
      if (this.model) this.mixer.uncacheRoot(this.model);
      this.mixer = null;
    }
    if (this.model) {
      this.playerGroup.remove(this.model);
      this.model = null;
    }

    let res = { object: null, isExternal: false, animations: [] };
    let runClipKey = null;

    if (uniformType === 'formal') {
      // Tier 1: Dedicated formal protagonist GLB
      const dedicatedKey = gender === 'boy' ? 'student_player_boy_walk' : 'student_player_girl_walk';
      runClipKey = gender === 'boy' ? 'student_player_boy_run' : 'student_player_girl_run';
      res = await this.modelLoader.loadOrFallback(dedicatedKey, () => null);
    } else if (uniformType === 'pe') {
      // Tier 1: Dedicated Purple PE Uniform GLB (Boy & Girl)
      const peKey = gender === 'boy' ? 'student_player_boy_pe_walk' : 'student_player_walk';
      runClipKey = gender === 'boy' ? 'student_player_boy_pe_run' : 'student_player_run';
      res = await this.modelLoader.loadOrFallback(peKey, () => null);
    }

    // Tier 2 (Anti-Block Protection): If requested outfit GLB ever fails, fall back to same-gender real GLB!
    if (!res.isExternal) {
      const sameGenderFormal = gender === 'boy' ? 'student_player_boy_walk' : 'student_player_girl_walk';
      res = await this.modelLoader.loadOrFallback(sameGenderFormal, () => null);
    }
    if (!res.isExternal) {
      const npcKey = gender === 'boy' ? 'npc_boy_walk' : 'npc_girl_walk';
      res = await this.modelLoader.loadOrFallback(npcKey, () => null);
    }

    // Tier 3: High-detail procedural formal/PE uniform fallback
    if (!res.isExternal || !res.object) {
      res = {
        object: createProceduralStudent(gender, uniformType),
        isExternal: false,
        animations: [],
      };
    }

    this.model = res.object;
    this.isExternalModel = res.isExternal;
    // Exact Box3 normalization to Grade 1–6 target height + outer-root body build + guaranteed shoe-sole grounding
    normalizeCharacterToHeight(this.model, this.actualHeight, {
      centerXZ: true,
      subtleProportion: true,
      widthFactor: this.widthFactor,
      depthFactor: this.depthFactor,
    });
    this.baseModelScale = this.model.scale.clone();
    this.baseModelX = this.model.position.x;
    this.baseModelY = this.model.position.y;
    this.baseModelZ = this.model.position.z;
    this._cacheSeatedBones();
    this.playerGroup.add(this.model);

    if (this.contactShadow) {
      this.contactShadow.scale.setScalar(
        THREE.MathUtils.clamp((this.actualHeight / 1.30) * this.widthFactor, 0.78, 1.32)
      );
    }
    if (this.bubbleSprite) {
      this.bubbleSprite.position.y = getOverheadY(this.actualHeight, 0.25);
    }
    this.onHeightChange?.(this.actualHeight, this.widthFactor, this.depthFactor);

    // Skeletal AnimationMixer setup with smooth crossFadeTo (Idle / Walk / Run)
    this.actions = {};
    this.activeActionName = null;

    if (res.isExternal && res.animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(this.model);
      const walkClip = res.animations[0];

      const idleClip = THREE.AnimationUtils.subclip(walkClip, 'Idle', 0, 1, 30);
      this.actions.idle = this.mixer.clipAction(idleClip);
      this.actions.idle.play();

      this.actions.walk = this.mixer.clipAction(walkClip);
      this.actions.walk.enabled = true;
      this.actions.walk.setEffectiveWeight(0);
      this.actions.walk.play();

      if (runClipKey) {
        const runClips = await this.modelLoader.tryLoadClips(runClipKey);
        if (runClips.length > 0) {
          this.actions.run = this.mixer.clipAction(runClips[0]);
          this.actions.run.enabled = true;
          this.actions.run.setEffectiveWeight(0);
          this.actions.run.play();
        }
      }

      this.activeActionName = 'idle';
    }
  }

  _switchAnim(targetName, fadeDuration = 0.2) {
    if (!this.mixer || this.activeActionName === targetName) return;
    const nextAction = this.actions[targetName];
    if (!nextAction) return;
    const prevAction = this.actions[this.activeActionName];
    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeDuration, false);
    } else {
      nextAction.play();
    }
    this.activeActionName = targetName;
  }

  _createClickMarker() {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.48, 28),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    g.visible = false;
    return g;
  }

  _updatePathPreviewLine() {
    if (!this.pathLine) return;
    if (this.waypoints.length === 0) {
      this.pathLine.visible = false;
      return;
    }
    const cur = this.playerGroup.position;
    const pts = [new THREE.Vector3(cur.x, cur.y + 0.12, cur.z)];
    for (const wp of this.waypoints) {
      pts.push(new THREE.Vector3(wp.x, wp.y + 0.12, wp.z));
    }
    this.pathLine.geometry.dispose();
    this.pathLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    this.pathLine.visible = true;
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (this.modalPaused) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
      this.keys.add(e.code);
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.clearWaypoints();
        if (this.isSitting) this.standUp();
      }
      if (e.code === 'Space' && !e.repeat && !this.spaceReserved) {
        this.triggerJump();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    this.domElement.addEventListener('pointerdown', (e) => {
      if (this.modalPaused) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (this._camPointerId !== null) return; // Ignore extra pointers while already orbiting
      this._dragging = true;
      this._camPointerId = e.pointerId;
      this._pointerDownPos = { x: e.clientX, y: e.clientY };
      this._lastPointerPos = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('pointermove', (e) => {
      if (this.modalPaused || !this._dragging || e.pointerId !== this._camPointerId) return;
      const dx = e.clientX - this._lastPointerPos.x;
      const dy = e.clientY - this._lastPointerPos.y;
      this._lastPointerPos = { x: e.clientX, y: e.clientY };

      if (this.cameraMode === 'follow') {
        this.camYaw -= dx * 0.0055;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0045, 0.12, 1.18);
      } else {
        this.overviewYaw -= dx * 0.005;
        this.overviewPitch = THREE.MathUtils.clamp(this.overviewPitch + dy * 0.0045, 0.32, 1.42);
      }
    });

    const endCamPointer = (e) => {
      if (!this._dragging || e.pointerId !== this._camPointerId) return;
      this._dragging = false;
      this._camPointerId = null;
      const moved = Math.hypot(
        e.clientX - this._pointerDownPos.x,
        e.clientY - this._pointerDownPos.y
      );
      if (e.type === 'pointerup' && moved < 6 && !this.controlLocked && !this.modalPaused) {
        if (this.isSitting) this.standUp();
        this._handleGroundClick(e.clientX, e.clientY);
      }
    };
    window.addEventListener('pointerup', endCamPointer);
    window.addEventListener('pointercancel', endCamPointer);

    // Two-finger pinch-to-zoom on mobile touchscreens
    let pinchStartDist = 0;
    this.domElement.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 2) {
          pinchStartDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
        }
      },
      { passive: true }
    );
    this.domElement.addEventListener(
      'touchmove',
      (e) => {
        if (e.touches.length === 2 && pinchStartDist > 0) {
          e.preventDefault();
          const curDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          const delta = pinchStartDist - curDist;
          pinchStartDist = curDist;
          if (this.cameraMode === 'follow') {
            this.camDistance = THREE.MathUtils.clamp(this.camDistance + delta * 0.035, 4.5, 26);
          } else {
            this.overviewDistance = THREE.MathUtils.clamp(this.overviewDistance + delta * 0.25, 32, 155);
          }
        }
      },
      { passive: false }
    );

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.cameraMode === 'follow') {
          this.camDistance = THREE.MathUtils.clamp(this.camDistance + e.deltaY * 0.01, 4.5, 26);
        } else {
          this.overviewDistance = THREE.MathUtils.clamp(
            this.overviewDistance + e.deltaY * 0.06,
            32,
            155
          );
        }
      },
      { passive: false }
    );
  }

  setJoystick(x, y, magnitude = Math.min(1, Math.hypot(x, y))) {
    this.joystick.x = x;
    this.joystick.y = y;
    this.joystick.magnitude = magnitude;
    if (magnitude > 0) {
      // Immediately cancel any active click-to-move auto-pathing when joystick is pushed
      this.clearWaypoints();
      if (this.isSitting) this.standUp();
    }
  }

  setControlLocked(locked) {
    this.controlLocked = !!locked;
    if (locked) {
      this.clearWaypoints();
    }
  }

  setModalPaused(paused) {
    this.modalPaused = !!paused;
    if (paused) {
      this.keys.clear();
      this.clearWaypoints();
      this._dragging = false;
      this._camPointerId = null;
    }
  }

  showBubble(text, duration = 2.6) {
    if (!this.bubbleSprite) return;
    setPlayerBubbleText(this.bubbleSprite, text);
    this.bubbleSprite.visible = true;
    this.bubbleTimer = duration;
  }

  triggerWave() {
    if (this.controlLocked) return false;
    this.waveTimer = 1.6;
    this.showBubble('👋 哈囉！', 2.4);
    return true;
  }

  triggerJump() {
    if (this.controlLocked) return false;
    if (this.jumpTimer > 0) return false;
    if (this.isSitting) this.standUp();
    this.jumpTimer = this.jumpDuration;
    this.landBounceTimer = 0;
    return true;
  }

  registerInteractiveSeats(seats) {
    if (!Array.isArray(seats) || !seats.length) return;
    const existingIds = new Set(this.interactiveSeats.map((s) => s.id));
    for (const s of seats) {
      if (s && s.id && !existingIds.has(s.id)) {
        this.interactiveSeats.push(s);
        existingIds.add(s.id);
      }
    }
  }

  _cacheSeatedBones() {
    this._allBones = [];
    this._legChains = [];
    this._seatedModelY = null;
    if (!this.model) return;

    const findChain = (sideKey) => {
      let upLeg = null;
      let lowerLeg = null;
      let foot = null;
      this.model.traverse((obj) => {
        if (!obj.isBone) return;
        const n = (obj.name || '').toLowerCase();
        const isSide =
          sideKey === 'left'
            ? n.includes('left') || n.endsWith('_l') || n.endsWith('.l') || n.includes('_l_')
            : n.includes('right') || n.endsWith('_r') || n.endsWith('.r') || n.includes('_r_');
        if (!isSide) return;
        if (n.includes('upleg') || n.includes('thigh')) upLeg = obj;
        else if ((n.includes('leg') && !n.includes('upleg')) || n.includes('shin') || n.includes('calf'))
          lowerLeg = obj;
        else if (n.includes('foot') || n.includes('ankle')) foot = obj;
      });
      if (upLeg && lowerLeg) {
        if (!foot && lowerLeg.children.length > 0) {
          foot = lowerLeg.children.find((c) => c.isBone) || lowerLeg.children[0];
        }
        return { upLeg, lowerLeg, foot };
      }
      return null;
    };

    this.model.traverse((obj) => {
      if (!obj.isBone) return;
      obj.userData.restQuat = obj.quaternion.clone();
      obj.userData.restPos = obj.position.clone();
      this._allBones.push(obj);
    });

    const left = findChain('left');
    const right = findChain('right');
    if (left) this._legChains.push(left);
    if (right) this._legChains.push(right);
  }

  _restoreRestPose() {
    if (!this._allBones) return;
    for (const b of this._allBones) {
      if (b.userData.restQuat) b.quaternion.copy(b.userData.restQuat);
      if (b.userData.restPos) b.position.copy(b.userData.restPos);
    }
  }

  /**
   * Rotates a bone around a world-space axis by angleRad ON TOP OF its cached Rest Pose
   * (converts worldAxis into bone.parent local space via inverse parentWorldQuaternion -> zero Euler gimbal/inversion bugs!).
   */
  _applyWorldAxisRotation(bone, worldAxis, angleRad) {
    if (!bone || !bone.parent || !bone.userData.restQuat) return;
    bone.quaternion.copy(bone.userData.restQuat);
    bone.parent.updateMatrixWorld(true);
    const parentWorldQ = new THREE.Quaternion();
    bone.parent.getWorldQuaternion(parentWorldQ);
    const localAxis = worldAxis.clone().applyQuaternion(parentWorldQ.invert()).normalize();
    const deltaQ = new THREE.Quaternion().setFromAxisAngle(localAxis, angleRad);
    bone.quaternion.premultiply(deltaQ);
  }

  /**
   * Auto-validated seated skeletal pose:
   * 1. Restores clean Rest Pose (never tilts Hips/Spine/Head).
   * 2. Tests ±82° on each UpLeg around character's right axis and auto-selects the sign
   *    that places the knee strictly IN FRONT of the hip (dot(knee - hip, charFwd) > 0).
   * 3. Tests ±85° on each LowerLeg around character's right axis and auto-selects the sign
   *    that places the foot strictly BELOW the knee (lowest footWorldY -> NEVER feet-in-air!).
   * 4. Measures resulting hip world Y and snaps thighs cleanly onto seatSurfaceWorldY.
   */
  _poseSeatedSkeleton(seat) {
    if (!this.model) return;

    // Reset model transform & full skeleton to clean Rest Pose first
    this._restoreRestPose();
    this.model.position.set(this.baseModelX || 0, this.baseModelY || 0, this.baseModelZ || 0);
    this.model.rotation.set(0, 0, 0);
    this.playerGroup.updateMatrixWorld(true);

    if (this._legChains && this._legChains.length > 0) {
      const charFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(this.playerGroup.quaternion).normalize();
      const charRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.playerGroup.quaternion).normalize();
      const hipPos = new THREE.Vector3();
      const kneePos = new THREE.Vector3();
      const footPos = new THREE.Vector3();
      const upAngle = THREE.MathUtils.degToRad(82);
      const kneeAngle = THREE.MathUtils.degToRad(85);

      let hipYSum = 0;
      let hipCount = 0;

      for (const chain of this._legChains) {
        const { upLeg, lowerLeg, foot } = chain;

        // 1. Auto-pick UpLeg rotation sign so knee is strictly IN FRONT of hip
        let bestUpSign = 1;
        let bestUpScore = -Infinity;
        for (const sign of [1, -1]) {
          this._applyWorldAxisRotation(upLeg, charRight, sign * upAngle);
          this.playerGroup.updateMatrixWorld(true);
          upLeg.getWorldPosition(hipPos);
          lowerLeg.getWorldPosition(kneePos);
          const diff = kneePos.clone().sub(hipPos);
          const fwdDot = diff.dot(charFwd);
          const score = fwdDot * 2.0 - Math.abs(diff.y) * 0.5;
          if (score > bestUpScore) {
            bestUpScore = score;
            bestUpSign = sign;
          }
        }
        this._applyWorldAxisRotation(upLeg, charRight, bestUpSign * upAngle);
        this.playerGroup.updateMatrixWorld(true);

        // 2. Auto-pick LowerLeg rotation sign so foot is strictly BELOW knee (lowest footWorldY!)
        if (foot) {
          let bestKneeSign = 1;
          let lowestFootY = Infinity;
          for (const sign of [1, -1]) {
            this._applyWorldAxisRotation(lowerLeg, charRight, sign * kneeAngle);
            this.playerGroup.updateMatrixWorld(true);
            foot.getWorldPosition(footPos);
            if (footPos.y < lowestFootY) {
              lowestFootY = footPos.y;
              bestKneeSign = sign;
            }
          }
          this._applyWorldAxisRotation(lowerLeg, charRight, bestKneeSign * kneeAngle);
          this.playerGroup.updateMatrixWorld(true);
        }

        upLeg.getWorldPosition(hipPos);
        hipYSum += hipPos.y;
        hipCount += 1;
      }

      // 3. Dynamically align hips onto seat surface world Y (works accurately for G1..G6!)
      if (hipCount > 0 && seat) {
        const currentHipWorldY = hipYSum / hipCount;
        const seatSurfaceWorldY = seat.y ?? (seat.floorY ?? 0) + 0.42;
        const thighHalfThickness = (this.actualHeight || 1.30) * 0.065;
        const targetHipWorldY = seatSurfaceWorldY + thighHalfThickness;
        const dy = THREE.MathUtils.clamp(targetHipWorldY - currentHipWorldY, -0.45, 0.15);
        this.model.position.y += dy;
        // Slight back-to-front adjustment so backrest & desk never clip
        if (seat.type === 'classroom_chair') {
          this.model.position.z += 0.03 - (this.depthFactor - 1.0) * 0.05;
        }
        this.playerGroup.updateMatrixWorld(true);
      }
      this._seatedModelY = this.model.position.y;
    } else {
      // Procedural fallback seated drop
      const seatLocalY = Math.max(0.32, (seat?.y ?? 0.42) - (seat?.floorY ?? 0));
      const drop = THREE.MathUtils.clamp(seatLocalY - (this.actualHeight || 1.30) * 0.46, -0.34, -0.10);
      this.model.position.y = (this.baseModelY || 0) + drop;
      this._seatedModelY = this.model.position.y;
    }
  }

  getNearestSeat(maxDist = 2.0) {
    if (this.controlLocked) return null;
    const p = this.playerGroup.position;
    let best = null;
    let bestDist = Infinity;
    for (const seat of this.interactiveSeats) {
      const seatFloorY = seat.floorY ?? seat.y ?? 0;
      if (Math.abs(p.y - seatFloorY) >= 1.8) continue;
      const isClassroom = seat.type === 'classroom_chair' || seat.type === 'teacher_chair';
      const limit = isClassroom ? Math.max(maxDist, 2.0) : Math.max(maxDist, 2.4);
      const d = Math.hypot(p.x - seat.x, p.z - seat.z);
      if (d <= limit && d < bestDist) {
        bestDist = d;
        best = { ...seat, dist: d };
      }
    }
    return best;
  }

  sitAt(seat) {
    if (!seat || this.controlLocked) return false;
    // Save safe walkable aisle position BEFORE sitting so standUp never gets stuck in desks!
    if (!this.isSitting) {
      this.preSitPos = this.playerGroup.position.clone();
    }
    this.clearWaypoints();
    this.isSitting = true;
    this.activeSeat = seat;
    const floorY = seat.floorY ?? 0;
    this.playerGroup.position.set(seat.x, floorY, seat.z);
    this.facingYaw = seat.facingYaw ?? Math.PI;
    this._targetQuat.setFromAxisAngle(this._upVec, this.facingYaw);
    this.playerGroup.quaternion.copy(this._targetQuat);
    // Apply auto-validated world-axis seated pose ONCE (mixer pauses while seated!)
    this._poseSeatedSkeleton(seat);
    const bubbleMsg =
      seat.type === 'classroom_chair'
        ? '📖 上課中（推動方向桿可起身）'
        : seat.type === 'teacher_chair'
        ? '👩‍🏫 小老師講課中！'
        : '📖 休息中';
    this.showBubble(bubbleMsg, 999);
    return true;
  }

  standUp() {
    if (!this.isSitting) return;
    this.isSitting = false;
    this.activeSeat = null;
    this._seatedModelY = null;
    this._restoreRestPose();
    // Safely return to pre-sit walkable aisle coordinates so player never clips desks!
    if (this.preSitPos) {
      this.playerGroup.position.copy(this.preSitPos);
      this.preSitPos = null;
    }
    if (this.model) {
      this.model.position.set(this.baseModelX || 0, this.baseModelY || 0, this.baseModelZ || 0);
      this.model.rotation.set(0, 0, 0);
    }
    if (this.mixer) {
      this.activeActionName = null;
      this._switchAnim('idle', 0.08);
      this.mixer.update(0.016);
    }
    if (this.bubbleSprite) {
      this.bubbleSprite.visible = false;
      this.bubbleTimer = 0;
    }
  }

  toggleSit() {
    if (this.controlLocked) return false;
    if (this.isSitting) {
      this.standUp();
      return true;
    }
    const seat = this.getNearestSeat(2.0);
    if (seat) {
      return this.sitAt(seat);
    }
    this.showBubble('走近課室空位或長椅再按坐下', 2.4);
    return false;
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
  }

  clearWaypoints() {
    this.waypoints = [];
    this._finalNavTarget = null;
    this._finalNavFloor = null;
    this._stuckTimer = 0;
    this._repathRetries = 0;
    this.clickMarker.visible = false;
    if (this.pathLine) this.pathLine.visible = false;
  }

  /**
   * Public A* Smart Navigation API (auto-snaps blocked targets, routes around pillars/planters/walls & cross-floor stairs!)
   */
  navigateTo(targetPos, targetFloorHint = null, isRetry = false) {
    if (this.isSitting) this.standUp();
    const clamped = new THREE.Vector3(
      THREE.MathUtils.clamp(targetPos.x, -CAMPUS_DIMS.halfW + 1.5, CAMPUS_DIMS.halfW - 1.5),
      targetPos.y,
      THREE.MathUtils.clamp(targetPos.z, -CAMPUS_DIMS.halfD + 1.5, CAMPUS_DIMS.halfD - 1.5)
    );

    const path = this.pathfinder.findPath(this.playerGroup.position, clamped, targetFloorHint);
    if (!path || path.length === 0) {
      this.clearWaypoints();
      return false;
    }

    this.waypoints = path;
    const endPt = path[path.length - 1];
    this._finalNavTarget = endPt.clone();
    this._finalNavFloor = targetFloorHint;
    this._stuckTimer = 0;
    this._stuckAnchor.copy(this.playerGroup.position);
    if (!isRetry) this._repathRetries = 0;

    this.clickMarker.position.set(endPt.x, endPt.y + 0.08, endPt.z);
    this.clickMarker.visible = true;
    this._updatePathPreviewLine();
    return true;
  }

  teleportTo(pos, lookAtPos) {
    this.clearWaypoints();
    this.playerGroup.position.set(pos[0], pos[1], pos[2]);
    if (lookAtPos) {
      const dx = lookAtPos[0] - pos[0];
      const dz = lookAtPos[2] - pos[2];
      this.facingYaw = Math.atan2(dx, dz);
      this.camYaw = Math.atan2(-dx, -dz);
    }
    if (this.cameraMode === 'overview') {
      this.overviewTarget.set(pos[0], pos[1], pos[2]);
    }
  }

  /**
   * Click-to-Move Raycast with automatic multi-floor routing via the diagonal Grand Staircase!
   */
  _handleGroundClick(clientX, clientY) {
    const rect = this.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this._raycaster.setFromCamera(ndc, this.camera);

    // Filter only currently visible walkable meshes
    const visibleTargets = this.walkableMeshes.filter((m) => {
      let cur = m;
      while (cur) {
        if (!cur.visible) return false;
        cur = cur.parent;
      }
      return true;
    });

    const hits = this._raycaster.intersectObjects(visibleTargets, false);
    if (hits.length === 0) return;

    const hit = hits[0];
    const targetFloor = hit.object.userData.walkableFloor || 'GF';
    const pt = hit.point.clone();

    if (targetFloor === 'STAIRS') {
      // Direct click on stairs: allow direct walk onto stair step
      this.waypoints = [pt];
      this.clickMarker.position.set(pt.x, pt.y + 0.08, pt.z);
      this.clickMarker.visible = true;
      this._updatePathPreviewLine();
      return;
    }

    this.navigateTo(pt, targetFloor);
  }

  /**
   * Check whether a proposed (x, z) collides with any solid AABB on the given floor
   */
  _isBlocked(x, z, colliders) {
    const r = this.radius;
    for (const box of colliders) {
      if (x + r > box.minX && x - r < box.maxX && z + r > box.minZ && z - r < box.maxZ) {
        return true;
      }
    }
    return false;
  }

  _isInside1FWalkable(x, z) {
    for (const zone of WALKABLE_1F_ZONES) {
      if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Resolve movement with accurate diagonal Grand Staircase height & floor/wall collision
   */
  _tryMove(nextX, nextZ) {
    const pos = this.playerGroup.position;
    nextX = THREE.MathUtils.clamp(nextX, -CAMPUS_DIMS.halfW + 1.2, CAMPUS_DIMS.halfW - 1.2);
    nextZ = THREE.MathUtils.clamp(nextZ, -CAMPUS_DIMS.halfD + 1.2, CAMPUS_DIMS.halfD - 1.2);

    const local = worldToStairLocal(nextX, nextZ);
    const halfStairW = GRAND_STAIR.width / 2 - 0.35;
    const onStairBand =
      Math.abs(local.u) <= halfStairW &&
      local.v >= -0.4 &&
      local.v <= GRAND_STAIR.length + 0.4;

    // 1. Transitioning on / along the diagonal Grand Staircase
    if (onStairBand) {
      const t = THREE.MathUtils.clamp(local.v / GRAND_STAIR.length, 0, 1);
      const stairY = t * GRAND_STAIR.height;
      // Only snap onto stairs if player is within reasonable vertical reach (prevents teleporting from under stairs)
      if (Math.abs(stairY - pos.y) <= 1.25) {
        pos.x = nextX;
        pos.z = nextZ;
        pos.y = stairY;
        return true;
      }
    }

    // 2. Currently on 1/F (Y >= 3.2)
    if (pos.y >= 3.2) {
      if (this._isInside1FWalkable(nextX, nextZ) && !this._isBlocked(nextX, nextZ, COLLIDERS_1F)) {
        pos.x = nextX;
        pos.z = nextZ;
        pos.y = CAMPUS_DIMS.f1Y;
        return true;
      }
      return false;
    }

    // 3. Currently on G/F (Y < 1.0)
    if (pos.y <= 1.0) {
      if (!this._isBlocked(nextX, nextZ, COLLIDERS_GF)) {
        pos.x = nextX;
        pos.z = nextZ;
        pos.y = 0;
        return true;
      }
      return false;
    }

    // 4. Mid-staircase: prevent stepping sideways off the stair cheek walls
    return false;
  }

  update(dt, elapsed) {
    const moveDir = new THREE.Vector3();

    // 1. Keyboard + 360° Analog Virtual Joystick input (strictly camera-relative via camera.getWorldDirection)
    let keyFwd = 0;
    let keyRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) keyFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) keyFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) keyRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) keyRight -= 1;

    const joyMag = this.joystick.magnitude;
    const usingJoystick = joyMag > 0;
    const forward = usingJoystick ? this.joystick.y : keyFwd;
    const right = usingJoystick ? this.joystick.x : keyRight;
    const inputMag = Math.min(1, Math.hypot(forward, right));

    let isMoving = false;
    const shiftRunning = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const joyRunning = usingJoystick && joyMag > 0.75;
    const isRunning = shiftRunning || joyRunning;

    // Analog speed curve: gentle walk (1.8..4.8 m/s) when lightly pushed, brisk jog (5.5..7.8 m/s) when pushed > 0.75
    let moveSpeed = shiftRunning ? 8.0 : 4.8;
    if (usingJoystick) {
      moveSpeed = joyRunning
        ? THREE.MathUtils.lerp(5.4, 7.8, (joyMag - 0.75) / 0.25)
        : THREE.MathUtils.lerp(1.8, 4.8, joyMag / 0.75);
    }

    const prevX = this.playerGroup.position.x;
    const prevZ = this.playerGroup.position.z;

    if (!this.controlLocked && !this.isSitting && inputMag > 0.01) {
      // Project live camera forward vector onto horizontal XZ plane
      this.camera.getWorldDirection(this._camFwd);
      this._camFwd.y = 0;
      if (this._camFwd.lengthSq() < 0.0001) {
        this._camFwd.set(0, 0, -1);
      } else {
        this._camFwd.normalize();
      }
      this._camRight.crossVectors(this._camFwd, this._upVec).normalize();

      moveDir
        .set(0, 0, 0)
        .addScaledVector(this._camFwd, forward)
        .addScaledVector(this._camRight, right);
      if (moveDir.lengthSq() > 0.0001) moveDir.normalize();

      const step = moveSpeed * dt;
      const cur = this.playerGroup.position;
      // Axis-separated sliding collision (full G/F, 1/F, classroom & Grand Staircase support)
      const movedFull = this._tryMove(cur.x + moveDir.x * step, cur.z + moveDir.z * step);
      if (!movedFull) {
        this._tryMove(cur.x + moveDir.x * step, cur.z) ||
          this._tryMove(cur.x, cur.z + moveDir.z * step);
      }
      this.facingYaw = Math.atan2(moveDir.x, moveDir.z);
      isMoving = true;
    } else if (!this.controlLocked && !this.isSitting && this.waypoints.length > 0) {
      // 2. A* Smart Waypoint Following + Wall Sliding + Stuck Auto-Recovery
      const target = this.waypoints[0];
      const cur = this.playerGroup.position;
      const dx = target.x - cur.x;
      const dz = target.z - cur.z;
      const dist = Math.hypot(dx, dz);
      const arriveThreshold = this.waypoints.length > 1 ? 0.42 : 0.35;

      if (dist < arriveThreshold) {
        this.waypoints.shift();
        this._stuckTimer = 0;
        this._stuckAnchor.copy(cur);
        if (this.waypoints.length === 0) {
          this.clearWaypoints();
        } else {
          this._updatePathPreviewLine();
        }
      } else {
        const step = Math.min(dist, moveSpeed * dt);
        const vx = (dx / dist) * step;
        const vz = (dz / dist) * step;
        const ok =
          this._tryMove(cur.x + vx, cur.z + vz) ||
          this._tryMove(cur.x + vx, cur.z) ||
          this._tryMove(cur.x, cur.z + vz);

        if (ok) {
          this.facingYaw = Math.atan2(dx, dz);
          isMoving = true;
        }

        // Stuck detection: if actual displacement < 0.08m over 0.6s, try re-pathing (max 2 retries) or stop cleanly
        this._stuckTimer += dt;
        if (this._stuckTimer >= 0.6) {
          const disp = Math.hypot(cur.x - this._stuckAnchor.x, cur.z - this._stuckAnchor.z);
          if (disp < 0.08) {
            if (this._finalNavTarget && this._repathRetries < 2) {
              this._repathRetries += 1;
              // Gentle lateral sidestep nudge before re-running A*
              const sideX = -dz / dist;
              const sideZ = dx / dist;
              const sign = this._repathRetries % 2 === 1 ? 0.35 : -0.35;
              this._tryMove(cur.x + sideX * sign, cur.z + sideZ * sign);
              this.navigateTo(this._finalNavTarget, this._finalNavFloor, true);
            } else {
              this.clearWaypoints();
            }
          } else {
            this._stuckTimer = 0;
            this._stuckAnchor.copy(cur);
          }
        }
      }
    }

    const actualDist = Math.hypot(
      this.playerGroup.position.x - prevX,
      this.playerGroup.position.z - prevZ
    );
    const actualSpeed = dt > 0.0001 ? actualDist / dt : 0;

    // Smooth 360° character turning via quaternion.slerp
    this._targetQuat.setFromAxisAngle(this._upVec, this.facingYaw);
    this.playerGroup.quaternion.slerp(this._targetQuat, Math.min(1, dt * 12));

    // Character skeletal / procedural walking animation synchronized with actual ground speed & grade cadence
    // NOTE: While seated, PAUSE AnimationMixer so walk/idle clips NEVER fight our clean seated skeleton pose!
    const cadence = getWalkCadenceFactor(this.actualHeight);
    if (this.mixer) {
      if (!this.isSitting) {
        if (isMoving && actualSpeed > 0.2) {
          const wantRun = isRunning && !!this.actions.run;
          this._switchAnim(wantRun ? 'run' : 'walk', 0.18);
          if (wantRun && this.actions.run) {
            this.actions.run.setEffectiveTimeScale(THREE.MathUtils.clamp(actualSpeed / 4.2, 0.75, 1.65) * cadence);
          } else if (this.actions.walk) {
            this.actions.walk.setEffectiveTimeScale(THREE.MathUtils.clamp(actualSpeed / 2.6, 0.55, 1.85) * cadence);
          }
        } else {
          this._switchAnim('idle', 0.22);
        }
        this.mixer.update(dt);
      }
    } else if (this.model && this.model.userData.rig) {
      const rig = this.model.userData.rig;
      if (this.isSitting) {
        rig.leftLeg.rotation.x = -1.35;
        rig.rightLeg.rotation.x = -1.35;
        rig.leftArm.rotation.x = -0.35;
        rig.rightArm.rotation.x = -0.35;
        rig.bodyGroup.position.y = (rig.baseY ?? 0.74) - 0.14;
      } else if (isMoving && actualSpeed > 0.2) {
        this.walkPhase += dt * actualSpeed * 2.3 * cadence;
        const swing = Math.sin(this.walkPhase) * (isRunning ? 0.68 : 0.5);
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        rig.leftArm.rotation.x = -swing * 0.85;
        rig.rightArm.rotation.x = swing * 0.85;
        rig.bodyGroup.position.y = (rig.baseY ?? 0.74) + Math.abs(Math.sin(this.walkPhase)) * 0.04;
      } else {
        rig.leftLeg.rotation.x *= 0.85;
        rig.rightLeg.rotation.x *= 0.85;
        rig.leftArm.rotation.x *= 0.85;
        rig.rightArm.rotation.x *= 0.85;
        rig.bodyGroup.position.y = rig.baseY ?? 0.74;
      }
    }

    // Phase 1: Vertical Parabolic Jump + Landing Bounce + Wave + Sit + Speech Bubble
    if (this.bubbleTimer > 0 && !this.isSitting) {
      this.bubbleTimer -= dt;
      if (this.bubbleTimer <= 0 && this.bubbleSprite) {
        this.bubbleSprite.visible = false;
      }
    }

    if (this.model) {
      let modelY = 0;
      let scaleYFactor = 1;
      let tiltZ = 0;

      if (this.jumpTimer > 0) {
        this.jumpTimer = Math.max(0, this.jumpTimer - dt);
        const progress = 1 - this.jumpTimer / this.jumpDuration; // 0 -> 1
        modelY = 4 * this.jumpHeight * progress * (1 - progress); // Parabolic arc peak 0.65m
        scaleYFactor = 1 + Math.sin(progress * Math.PI) * 0.06;
        if (this.jumpTimer === 0) {
          this.landBounceTimer = 0.16;
        }
      } else if (this.landBounceTimer > 0) {
        this.landBounceTimer = Math.max(0, this.landBounceTimer - dt);
        const bp = this.landBounceTimer / 0.16;
        scaleYFactor = 1 - Math.sin(bp * Math.PI) * 0.1;
      }

      if (this.waveTimer > 0) {
        this.waveTimer = Math.max(0, this.waveTimer - dt);
        const w = Math.sin(elapsed * 14.0);
        tiltZ = w * 0.09;
        if (this.model.userData.rig) {
          this.model.userData.rig.rightArm.rotation.x = -2.35 + w * 0.35;
        }
      }

      if (this.isSitting && this._seatedModelY !== null) {
        // Preserve exact dynamically-aligned seated hip position (no double drop!)
        this.model.position.y = this._seatedModelY;
        if (this.bubbleSprite) {
          const seatedDrop = this._seatedModelY - (this.baseModelY || 0);
          this.bubbleSprite.position.y = getOverheadY(this.actualHeight, 0.25) + seatedDrop;
        }
      } else {
        this.model.position.y = (this.baseModelY || 0) + modelY;
        this.model.position.z = this.baseModelZ || 0;
        if (this.baseModelScale) {
          this.model.scale.set(
            this.baseModelScale.x,
            this.baseModelScale.y * scaleYFactor,
            this.baseModelScale.z
          );
        }
        this.model.rotation.z = tiltZ;
        if (this.bubbleSprite) {
          this.bubbleSprite.position.y = getOverheadY(this.actualHeight, 0.25) + modelY;
        }
      }
    }

    // Animate click destination marker
    if (this.clickMarker.visible) {
      const pulse = 1 + Math.sin(elapsed * 6) * 0.14;
      this.clickMarker.scale.set(pulse, pulse, pulse);
    }

    // Update Camera
    this._updateCamera(dt);
  }

  _updateCamera(dt) {
    const smooth = Math.min(1, dt * 8.5);
    if (this.cameraMode === 'follow') {
      const p = this.playerGroup.position;
      const lookY = Math.max(1.12, (this.actualHeight || 1.30) * 1.06);
      const target = new THREE.Vector3(p.x, p.y + lookY, p.z);
      const horizDist = Math.cos(this.camPitch) * this.camDistance;
      const desiredPos = new THREE.Vector3(
        target.x + Math.sin(this.camYaw) * horizDist,
        target.y + Math.sin(this.camPitch) * this.camDistance,
        target.z + Math.cos(this.camYaw) * horizDist
      );
      this.camera.position.lerp(desiredPos, smooth);
      this.camera.lookAt(target);
    } else {
      const horizDist = Math.cos(this.overviewPitch) * this.overviewDistance;
      const desiredPos = new THREE.Vector3(
        this.overviewTarget.x + Math.sin(this.overviewYaw) * horizDist,
        this.overviewTarget.y + Math.sin(this.overviewPitch) * this.overviewDistance,
        this.overviewTarget.z + Math.cos(this.overviewYaw) * horizDist
      );
      this.camera.position.lerp(desiredPos, smooth);
      this.camera.lookAt(this.overviewTarget);
    }
  }
}
