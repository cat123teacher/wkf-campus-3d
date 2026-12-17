import * as THREE from 'three';
import { getContactShadowTexture } from './textures.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CAMPUS_DIMS, GRAND_STAIR, STAIR_BASIS, worldToStairLocal } from './campusConfig.js';
import { isMobileDevice } from './scene.js';
import {
  ADULT_HEIGHT_SPECS,
  getGradeTargetHeight,
  getRandomStudentBuild,
  getAdultBuild,
  getWalkCadenceFactor,
  normalizeCharacterToHeight,
  getOverheadY,
} from './heightScale.js';

/**
 * Living Campus AI NPC Manager (37 Active Characters: 1 Principal + 4 Teachers + 32 Students)
 * Drives all 7 Hong Kong Primary School Life Scenarios across MORNING / CLASS / RECESS / DISMISSAL:
 *  1. Morning Principal Greeting at Main Gate (STATE_GREET)
 *  2. Recess Tag / Run-Chase + Duty Teacher Warning (STATE_RUN_CHASE)
 *  3. Quiet Reading with 3D Open Storybook Prop (STATE_READ)
 *  4. SE Grass Pitch Mini Football Match with 3D Rolling Ball + 1/F Spectators (STATE_FOOTBALL)
 *  5. Corridor Small-Group Chatting & Snack Sharing (STATE_CHAT)
 *  6. Trophy Admiring, Water Fountain Queue & Walking to Nurse's Room (STATE_QUEUE)
 *  7. Afternoon Dismissal Queue at Covered Drop-Off & Main Gate Farewell (STATE_DISMISSAL)
 */

const BASE = import.meta.env.BASE_URL;

const NPC_GLB_CONFIG = {
  npc_boy: { url: `${BASE}models/npcs/npc_boy_walk.glb`, targetHeight: 1.30 },
  npc_girl: { url: `${BASE}models/npcs/npc_girl_walk.glb`, targetHeight: 1.30 },
  npc_teacher: { url: `${BASE}models/npcs/npc_teacher_walk.glb`, targetHeight: ADULT_HEIGHT_SPECS.female_teacher },
  npc_principal: { url: `${BASE}models/npcs/npc_principal_walk.glb`, targetHeight: ADULT_HEIGHT_SPECS.principal },
};

// ---------- Procedural Textures for Uniforms, Soccer Ball & Speech Bubbles ----------
function createTartanPlaidTexture() {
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

function createBoyTieTexture() {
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
  ctx.fillStyle = '#f2c94c';
  ctx.beginPath();
  ctx.arc(32, 150, 7, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoccerBallTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f7f8fa';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#1e2228';
  for (let y = 16; y < 128; y += 36) {
    for (let x = 16 + ((y / 36) % 2) * 20; x < 256; x += 42) {
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOverheadLabel(text, bgHex = 'rgba(22, 36, 59, 0.84)') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 84;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(24, 12, 208, 60, 30);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px "PingFang HK", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 43);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(1.0, 0.33, 1);
  sprite.visible = false;
  return sprite;
}

/** Dynamic Rounded White Speech Bubble Sprite */
function createSpeechBubbleSprite() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.35, 0.58, 1);
  sprite.visible = false;
  sprite.userData = { canvas: c, tex, lastText: '' };
  return sprite;
}

function updateSpeechBubbleText(sprite, text) {
  if (!sprite || sprite.userData.lastText === text) return;
  sprite.userData.lastText = text;
  const { canvas, tex } = sprite.userData;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!text) {
    tex.needsUpdate = true;
    return;
  }

  ctx.font = '700 32px "PingFang HK", "Microsoft JhengHei", sans-serif';
  const metrics = ctx.measureText(text);
  const boxW = Math.min(488, Math.max(190, metrics.width + 58));
  const boxX = (512 - boxW) / 2;

  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.strokeStyle = 'rgba(30, 58, 109, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(boxX, 14, boxW, 78, 24);
  ctx.fill();
  ctx.stroke();

  // Little downward speech tail
  ctx.beginPath();
  ctx.moveTo(244, 92);
  ctx.lineTo(256, 112);
  ctx.lineTo(268, 92);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#18263d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 54, boxW - 28);
  tex.needsUpdate = true;
}

/** 3D Open Colorful Storybook Prop for Reading Students */
function createOpenStorybookProp() {
  const g = new THREE.Group();
  const coverColors = [0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0x7c3aed];
  const coverMat = new THREE.MeshStandardMaterial({
    color: coverColors[Math.floor(Math.random() * coverColors.length)],
    roughness: 0.6,
  });
  const pageMat = new THREE.MeshStandardMaterial({ color: 0xfffdf5, roughness: 0.85 });

  const leftPage = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.22), pageMat);
  leftPage.position.set(-0.075, 0.01, 0);
  leftPage.rotation.z = 0.28;
  g.add(leftPage);

  const rightPage = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.22), pageMat);
  rightPage.position.set(0.075, 0.01, 0);
  rightPage.rotation.z = -0.28;
  g.add(rightPage);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.014, 0.23), coverMat);
  spine.position.set(0, -0.008, 0);
  g.add(spine);

  g.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = false;
      c.receiveShadow = true;
    }
  });
  return g;
}

/** Procedural Formal-Uniform Fallback Builder */
function createProceduralUniformLibrary() {
  const tartanTex = createTartanPlaidTexture();
  const boyTieTex = createBoyTieTexture();
  const shared = {
    skin: new THREE.MeshStandardMaterial({ color: 0xf4ccb0, roughness: 0.65 }),
    hairDark: new THREE.MeshStandardMaterial({ color: 0x201915, roughness: 0.78 }),
    hairGrey: new THREE.MeshStandardMaterial({ color: 0x5d6268, roughness: 0.78 }),
    whiteShirt: new THREE.MeshStandardMaterial({ color: 0xf6f7f9, roughness: 0.62 }),
    navyTrousers: new THREE.MeshStandardMaterial({ color: 0x182947, roughness: 0.72 }),
    navySuit: new THREE.MeshStandardMaterial({ color: 0x16243d, roughness: 0.66 }),
    lightBlueBlouse: new THREE.MeshStandardMaterial({ color: 0x9ec5e8, roughness: 0.6 }),
    darkGreyTrousers: new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.74 }),
    blackShoe: new THREE.MeshStandardMaterial({ color: 0x1c1e22, roughness: 0.38 }),
    whiteSock: new THREE.MeshStandardMaterial({ color: 0xf5f6f8, roughness: 0.75 }),
    lanyard: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 }),
    crestGold: new THREE.MeshStandardMaterial({ color: 0xe5b949, roughness: 0.35, metalness: 0.4 }),
    tartan: new THREE.MeshStandardMaterial({ map: tartanTex, roughness: 0.68 }),
    boyTie: new THREE.MeshStandardMaterial({ map: boyTieTex, roughness: 0.55 }),
  };

  function buildRole(roleType) {
    const root = new THREE.Group();
    const isAdult = roleType === 'npc_teacher' || roleType === 'npc_principal';
    const baseScale =
      roleType === 'npc_principal' ? 1.18 : roleType === 'npc_teacher' ? 1.12 : roleType === 'npc_boy' ? 0.91 : 0.88;

    const body = new THREE.Group();
    body.position.y = 0.74 * baseScale;
    root.add(body);

    const torsoMat =
      roleType === 'npc_principal'
        ? shared.navySuit
        : roleType === 'npc_teacher'
        ? shared.lightBlueBlouse
        : shared.whiteShirt;

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16 * baseScale, 0.28 * baseScale, 6, 12), torsoMat);
    torso.position.y = 0.22 * baseScale;
    body.add(torso);

    if (roleType === 'npc_boy') {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.055 * baseScale, 0.24 * baseScale, 0.02), shared.boyTie);
      tie.position.set(0, 0.23 * baseScale, 0.155 * baseScale);
      body.add(tie);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.05, 0.015), shared.crestGold);
      crest.position.set(0.075 * baseScale, 0.28 * baseScale, 0.15 * baseScale);
      body.add(crest);
    } else if (roleType === 'npc_girl') {
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.11 * baseScale, 0.06 * baseScale, 0.03), shared.tartan);
      bow.position.set(0, 0.35 * baseScale, 0.15 * baseScale);
      body.add(bow);
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155 * baseScale, 0.245 * baseScale, 0.32 * baseScale, 16),
        shared.tartan
      );
      skirt.position.y = -0.05 * baseScale;
      body.add(skirt);
    } else if (roleType === 'npc_teacher') {
      const lanyard = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.02), shared.lanyard);
      lanyard.position.set(0, 0.24 * baseScale, 0.16 * baseScale);
      body.add(lanyard);
    } else if (roleType === 'npc_principal') {
      const shirtV = new THREE.Mesh(new THREE.BoxGeometry(0.1 * baseScale, 0.22 * baseScale, 0.02), shared.whiteShirt);
      shirtV.position.set(0, 0.27 * baseScale, 0.155 * baseScale);
      body.add(shirtV);
    }

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145 * baseScale, 12, 10), shared.skin);
    head.position.y = 0.56 * baseScale;
    body.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.152 * baseScale, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      shared.hairDark
    );
    hair.position.y = 0.575 * baseScale;
    body.add(hair);

    const sleeveMat = roleType === 'npc_boy' || isAdult ? torsoMat : shared.whiteShirt;
    const armMat = roleType === 'npc_girl' ? shared.skin : sleeveMat;
    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.205 * baseScale, 0.34 * baseScale, 0);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042 * baseScale, 0.26 * baseScale, 5, 8), armMat);
      arm.position.y = -0.18 * baseScale;
      pivot.add(arm);
      body.add(pivot);
      return pivot;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    const legMat =
      roleType === 'npc_boy' || roleType === 'npc_principal'
        ? shared.navyTrousers
        : roleType === 'npc_teacher'
        ? shared.darkGreyTrousers
        : shared.skin;
    const makeLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.085 * baseScale, 0.7 * baseScale, 0);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.052 * baseScale, 0.44 * baseScale, 5, 8), legMat);
      leg.position.y = -0.3 * baseScale;
      pivot.add(leg);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095 * baseScale, 0.075 * baseScale, 0.18 * baseScale), shared.blackShoe);
      shoe.position.set(0, -0.65 * baseScale, 0.03 * baseScale);
      pivot.add(shoe);
      root.add(pivot);
      return pivot;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);

    root.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = false;
        c.receiveShadow = true;
      }
    });
    root.userData.rig = { body, leftArm, rightArm, leftLeg, rightLeg, baseY: 0.74 * baseScale };
    return root;
  }

  return { buildRole };
}

// ---------- Safe Campus Waypoint Graph (Strictly inside G/F & 1/F Safe Zones!) ----------
const WAYPOINTS = {
  gf_gate: { x: -11.5, y: 0, z: 38.5, floor: 'GF', next: ['gf_stair_bot', 'gf_sw_entry'] },
  gf_dropoff: { x: -11.5, y: 0, z: 10.5, floor: 'GF', next: ['gf_lobby', 'gf_spine_s'] },
  gf_stair_bot: {
    x: STAIR_BASIS.bottomApproach.x,
    y: 0,
    z: STAIR_BASIS.bottomApproach.z,
    floor: 'GF',
    next: ['gf_gate', 'gf_lobby', 'f1_stair_top'],
  },
  gf_lobby: { x: -4.5, y: 0, z: 18.0, floor: 'GF', next: ['gf_stair_bot', 'gf_dropoff', 'gf_spine_s', 'gf_sw_mid'] },
  gf_spine_s: { x: -2.5, y: 0, z: 8.0, floor: 'GF', next: ['gf_lobby', 'gf_dropoff', 'gf_spine_mid'] },
  gf_spine_mid: { x: -2.0, y: 0, z: -5.0, floor: 'GF', next: ['gf_spine_s', 'gf_spine_n', 'gf_track_w'] },
  gf_spine_n: { x: 2.0, y: 0, z: -22.5, floor: 'GF', next: ['gf_spine_mid', 'gf_atrium_w', 'gf_atrium_c'] },
  gf_atrium_w: { x: 17.5, y: 0, z: -24.0, floor: 'GF', next: ['gf_spine_n', 'gf_atrium_c', 'gf_atrium_n'] },
  gf_atrium_c: { x: 28.5, y: 0, z: -24.5, floor: 'GF', next: ['gf_atrium_w', 'gf_atrium_e', 'gf_atrium_n'] },
  gf_atrium_e: { x: 40.5, y: 0, z: -24.0, floor: 'GF', next: ['gf_atrium_c', 'gf_atrium_n'] },
  gf_atrium_n: { x: 25.0, y: 0, z: -29.0, floor: 'GF', next: ['gf_atrium_w', 'gf_atrium_c', 'gf_atrium_e'] },
  gf_nurse: { x: 32.0, y: 0, z: -30.0, floor: 'GF', next: ['gf_atrium_n', 'gf_atrium_c'] },
  gf_track_w: { x: 18.8, y: 0, z: 6.0, floor: 'GF', next: ['gf_spine_mid', 'gf_track_s'] },
  gf_track_s: { x: 18.8, y: 0, z: 24.0, floor: 'GF', next: ['gf_track_w'] },
  gf_sw_entry: { x: -34.0, y: 0, z: 38.0, floor: 'GF', next: ['gf_gate', 'gf_sw_mid'] },
  gf_sw_mid: { x: -37.5, y: 0, z: 28.0, floor: 'GF', next: ['gf_sw_entry', 'gf_sw_n', 'gf_lobby'] },
  gf_sw_n: { x: -41.0, y: 0, z: 18.0, floor: 'GF', next: ['gf_sw_mid'] },

  f1_stair_top: {
    x: STAIR_BASIS.topApproach.x,
    y: CAMPUS_DIMS.f1Y,
    z: STAIR_BASIS.topApproach.z,
    floor: '1F',
    next: ['gf_stair_bot', 'f1_lobby', 'f1_principal_front'],
  },
  f1_lobby: { x: -12.0, y: CAMPUS_DIMS.f1Y, z: 19.0, floor: '1F', next: ['f1_stair_top', 'f1_principal_front', 'f1_spine_s'] },
  f1_principal_front: { x: -1.0, y: CAMPUS_DIMS.f1Y, z: 15.0, floor: '1F', next: ['f1_stair_top', 'f1_lobby', 'f1_spine_s', 'f1_view_s'] },
  f1_spine_s: { x: -2.0, y: CAMPUS_DIMS.f1Y, z: 6.0, floor: '1F', next: ['f1_lobby', 'f1_principal_front', 'f1_spine_mid'] },
  f1_spine_mid: { x: -1.5, y: CAMPUS_DIMS.f1Y, z: -8.5, floor: '1F', next: ['f1_spine_s', 'f1_spine_n', 'f1_grade1', 'f1_view_n'] },
  f1_spine_n: { x: 2.0, y: CAMPUS_DIMS.f1Y, z: -24.0, floor: '1F', next: ['f1_spine_mid', 'f1_ring_w', 'f1_ring_n1'] },
  f1_view_s: { x: 12.6, y: CAMPUS_DIMS.f1Y, z: 18.0, floor: '1F', next: ['f1_principal_front', 'f1_view_n'] },
  f1_view_n: { x: 12.6, y: CAMPUS_DIMS.f1Y, z: -4.0, floor: '1F', next: ['f1_view_s', 'f1_spine_mid', 'f1_grade1'] },
  f1_grade1: { x: 11.0, y: CAMPUS_DIMS.f1Y, z: -8.5, floor: '1F', next: ['f1_spine_mid', 'f1_view_n', 'f1_grade3'] },
  f1_grade3: { x: 27.5, y: CAMPUS_DIMS.f1Y, z: -8.5, floor: '1F', next: ['f1_grade1', 'f1_grade5'] },
  f1_grade5: { x: 45.0, y: CAMPUS_DIMS.f1Y, z: -8.5, floor: '1F', next: ['f1_grade3'] },
  f1_ring_w: { x: 13.5, y: CAMPUS_DIMS.f1Y, z: -24.0, floor: '1F', next: ['f1_spine_n', 'f1_ring_n1', 'f1_ring_s1'] },
  f1_ring_s1: { x: 28.0, y: CAMPUS_DIMS.f1Y, z: -18.8, floor: '1F', next: ['f1_ring_w', 'f1_ring_e'] },
  f1_ring_n1: { x: 20.5, y: CAMPUS_DIMS.f1Y, z: -29.5, floor: '1F', next: ['f1_spine_n', 'f1_ring_w', 'f1_ring_n2'] },
  f1_ring_n2: { x: 36.0, y: CAMPUS_DIMS.f1Y, z: -29.5, floor: '1F', next: ['f1_ring_n1', 'f1_ring_e'] },
  f1_ring_e: { x: 45.2, y: CAMPUS_DIMS.f1Y, z: -24.0, floor: '1F', next: ['f1_ring_n2', 'f1_ring_s1'] },
};

export class CampusNPCManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'Campus_Living_NPCs';
    this.scene.add(this.group);

    this.npcs = [];
    this.principal = null;
    this.teachers = [];
    this.students = [];

    this.userVisible = true;
    this.floorMode = 'both';
    this.currentPeriod = 'RECESS';
    this.playerName = '';

    this.gltfLoader = new GLTFLoader();
    const draco = new DRACOLoader();
    // Local Draco decoder in /public/draco/ + MeshoptDecoder (100% compatible with GitHub Pages subpath!)
    draco.setDecoderPath(`${BASE}draco/`);
    this.gltfLoader.setDRACOLoader(draco);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    this._templates = new Map();
    this._procedural = createProceduralUniformLibrary();
    this._tmpQuat = new THREE.Quaternion();
    this._up = new THREE.Vector3(0, 1, 0);

    // 3D Soccer Ball for Recess Mini-Match on SE Pitch
    this.soccerBall = this._createSoccerBall();
    this.ballVel = new THREE.Vector3(2.8, 0, -2.2);
    this.group.add(this.soccerBall);
  }

  _createSoccerBall() {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 12),
      new THREE.MeshStandardMaterial({ map: createSoccerBallTexture(), roughness: 0.48 })
    );
    ball.position.set(35.0, 0.28, 17.0);
    ball.castShadow = false;
    ball.receiveShadow = true;
    return ball;
  }

  async _loadRoleTemplate(roleKey) {
    // Load each role GLB ONCE and share textures/materials across all SkeletonUtils.clone() instances
    // (Now safe on mobile & iPad thanks to 512x512 JPEG textures!)
    if (this._templates.has(roleKey)) return this._templates.get(roleKey);
    const cfg = NPC_GLB_CONFIG[roleKey];
    try {
      const head = await fetch(cfg.url, { method: 'HEAD' });
      const ct = head.headers.get('content-type') || '';
      if (!head.ok || ct.includes('text/html')) {
        console.warn('[GLB Missing -> Fallback]', roleKey, cfg.url);
        this._templates.set(roleKey, null);
        return null;
      }
      const gltf = await new Promise((resolve, reject) => {
        this.gltfLoader.load(cfg.url, resolve, undefined, (err) => {
          console.error('[GLB Load Failed]', roleKey, cfg.url, err);
          reject(err);
        });
      });
      const raw = gltf.scene;
      raw.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = false;
          c.receiveShadow = true;
          c.frustumCulled = false;
        }
      });
      raw.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(raw);
      const size = new THREE.Vector3();
      box.getSize(size);
      const autoScale = size.y > 0.001 ? cfg.targetHeight / size.y : 1.0;
      raw.scale.multiplyScalar(autoScale);
      raw.updateMatrixWorld(true);
      const box2 = new THREE.Box3().setFromObject(raw);
      const center2 = new THREE.Vector3();
      box2.getCenter(center2);

      const wrapper = new THREE.Group();
      raw.position.set(
        raw.position.x - center2.x,
        raw.position.y - box2.min.y,
        raw.position.z - center2.z
      );
      wrapper.add(raw);
      const entry = { scene: wrapper, animations: gltf.animations || [] };
      console.log(`[GLB Loaded] ${roleKey} (${cfg.url}) | anims: ${entry.animations.length}`);
      this._templates.set(roleKey, entry);
      return entry;
    } catch (err) {
      console.error('[GLB Load Exception]', roleKey, cfg.url, err);
      this._templates.set(roleKey, null);
      return null;
    }
  }

  _spawnCharacter({ id, role, tag, grade, genderLabel, targetHeight, widthFactor = 1.0, depthFactor = 1.0 }) {
    const tpl = this._templates.get(role);
    const root = new THREE.Group();
    const isStudent = role === 'npc_boy' || role === 'npc_girl';
    const desiredHeight = targetHeight || (NPC_GLB_CONFIG[role]?.targetHeight ?? 1.30);

    let model;
    let mixer = null;
    let walkAction = null;
    let idleAction = null;

    if (tpl) {
      model = SkeletonUtils.clone(tpl.scene);
      if (tpl.animations.length > 0) {
        mixer = new THREE.AnimationMixer(model);
        const walkClip = tpl.animations[0];
        const idleClip = THREE.AnimationUtils.subclip(walkClip, 'Idle', 0, 1, 30);
        idleAction = mixer.clipAction(idleClip);
        idleAction.play();
        walkAction = mixer.clipAction(walkClip);
        walkAction.enabled = true;
        walkAction.setEffectiveWeight(0);
        walkAction.play();
      }
    } else {
      model = this._procedural.buildRole(role);
    }

    // Exact Box3 normalization + outer-root body build variation (ZERO skeleton shearing!) + shoe-sole grounding
    const norm = normalizeCharacterToHeight(model, desiredHeight, {
      centerXZ: false,
      subtleProportion: isStudent,
      widthFactor,
      depthFactor,
    });
    const baseModelY = model.position.y;
    root.add(model);

    // Optional 3D open storybook prop (shown only in STATE_READ!)
    const bookProp = createOpenStorybookProp();
    const charH = desiredHeight;
    bookProp.position.set(0, charH * 0.56, 0.32 * (charH / 1.30) * norm.depthFactor);
    bookProp.visible = false;
    root.add(bookProp);

    // Overhead role tag for Principal & Teachers (strictly anchored to actualHeight + 0.25m)
    let labelSprite = null;
    if (tag) {
      const bg = role === 'npc_principal' ? 'rgba(91, 44, 131, 0.88)' : 'rgba(26, 65, 130, 0.85)';
      labelSprite = createOverheadLabel(tag, bg);
      labelSprite.position.set(0, getOverheadY(charH, 0.25), 0);
      root.add(labelSprite);
    }

    // Invisible generous touch hitbox capsule scaled to actual character height
    const hitboxH = charH + 0.16;
    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, hitboxH, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitbox.position.y = hitboxH * 0.5;
    root.add(hitbox);

    // Lightweight Grounded Soft Contact Shadow scaled cleanly to both character height & body widthFactor
    if (!this._sharedShadowGeo) {
      this._sharedShadowGeo = new THREE.CircleGeometry(0.38, 12);
      this._sharedShadowMat = new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false,
      });
    }
    const npcShadow = new THREE.Mesh(this._sharedShadowGeo, this._sharedShadowMat);
    npcShadow.rotation.x = -Math.PI / 2;
    npcShadow.position.y = 0.025;
    npcShadow.scale.setScalar(THREE.MathUtils.clamp((charH / 1.38) * norm.widthFactor, 0.78, 1.35));
    root.add(npcShadow);

    // Dynamic floating speech bubble sprite (actualHeight + 0.25m, or above role tag)
    const bubbleSprite = createSpeechBubbleSprite();
    bubbleSprite.position.set(0, getOverheadY(charH, tag ? 0.58 : 0.25), 0);
    root.add(bubbleSprite);

    const npc = {
      id,
      role,
      tag: tag || null,
      grade: grade || null,
      actualHeight: charH,
      widthFactor: norm.widthFactor,
      depthFactor: norm.depthFactor,
      baseModelY,
      subject: null,
      dialoguePaused: false,
      dialogueLookTarget: new THREE.Vector3(),
      displayTitle: tag ? tag : `Grade ${grade} ${genderLabel}`,
      roleLabel: tag ? (role === 'npc_principal' ? '校園管理層' : '教職員') : `小${['一', '二', '三', '四', '五', '六'][grade - 1]}學生`,
      activityDesc: '校園自由活動中',
      root,
      model,
      bookProp,
      mixer,
      walkAction,
      idleAction,
      activeAnim: 'idle',
      labelSprite,
      bubbleSprite,
      bubbleText: '',
      bubbleTimer: 0,
      bubbleCooldown: 2 + Math.random() * 6,
      active: true,
      state: 'STATE_PATROL',
      speed: role === 'npc_principal' || role === 'npc_teacher' ? 1.1 : 1.25 + (id % 4) * 0.08,
      slowdownTimer: 0,
      currentNodeId: 'gf_lobby',
      targetNodeId: null,
      route: [],
      routeIdx: 0,
      anchorPos: new THREE.Vector3(),
      lookTarget: new THREE.Vector3(),
      chaseTarget: null,
      chaseBounds: null,
      pauseTimer: 1 + Math.random() * 2,
      walkPhase: Math.random() * Math.PI * 2,
    };

    // Tag all meshes so click-to-inspect raycasting finds this NPC immediately + tune IBL brightness
    root.traverse((c) => {
      if (c.isMesh) {
        c.userData.npcRef = npc;
        if (c.material && 'envMapIntensity' in c.material) {
          c.material.envMapIntensity = 0.88;
        }
      }
    });

    this.group.add(root);
    this.npcs.push(npc);
    return npc;
  }

  async init() {
    this.isMobile = isMobileDevice();
    await Promise.all(Object.keys(NPC_GLB_CONFIG).map((k) => this._loadRoleTemplate(k)));

    // Expose cached GLB template & cloning for Seated Student Baker, Traffic Warden & Classroom Teachers
    this.getRoleTemplate = (roleKey) => this._templates.get(roleKey) || null;
    this.cloneCachedRole = (roleKey, scale = 1.0) => {
      const tpl = this._templates.get(roleKey);
      if (!tpl) return null;
      const cloned = SkeletonUtils.clone(tpl.scene);
      cloned.scale.multiplyScalar(scale);
      cloned.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = false;
          c.receiveShadow = true;
          c.frustumCulled = false;
          if (c.material && 'envMapIntensity' in c.material) {
            c.material.envMapIntensity = 0.88;
          }
        }
      });
      return cloned;
    };

    // 1 Principal (Adult benchmark: 1.75m + subtle realistic adult build)
    const pBuild = getAdultBuild(100);
    this.principal = this._spawnCharacter({
      id: 0,
      role: 'npc_principal',
      tag: '校長',
      targetHeight: ADULT_HEIGHT_SPECS.principal,
      widthFactor: pBuild.widthFactor,
      depthFactor: pBuild.depthFactor,
    });

    // 4 Teachers on desktop, 2 Teachers on mobile (female ~1.66m, PE male teacher ~1.75m, subtle adult build 0.94-1.08)
    const teacherSpecs = [
      { tag: '中文老師', subject: 'chinese', height: ADULT_HEIGHT_SPECS.female_teacher },
      { tag: '英文老師', subject: 'english', height: ADULT_HEIGHT_SPECS.female_teacher + 0.02 },
      { tag: '數學老師', subject: 'math', height: ADULT_HEIGHT_SPECS.female_teacher - 0.01 },
      { tag: '體育老師', subject: 'pe', height: ADULT_HEIGHT_SPECS.male_teacher },
    ];
    const teacherCount = this.isMobile ? 2 : 4;
    for (let i = 0; i < teacherCount; i++) {
      const spec = teacherSpecs[i];
      const tBuild = getAdultBuild(200 + i);
      const t = this._spawnCharacter({
        id: 1 + i,
        role: 'npc_teacher',
        tag: spec.tag,
        targetHeight: spec.height,
        widthFactor: tBuild.widthFactor,
        depthFactor: tBuild.depthFactor,
      });
      t.subject = spec.subject;
      this.teachers.push(t);
    }

    // Active Students: 58 on desktop, 12 on mobile — persistent Grade 1–6 height + realistic slim/standard/chubby build
    const studentPoolSize = this.isMobile ? 12 : 58;
    for (let i = 0; i < studentPoolSize; i++) {
      const isGirl = i % 2 === 1;
      const grade = (i % 6) + 1;
      const targetHeight = getGradeTargetHeight(grade, true, i + 1);
      const sBuild = getRandomStudentBuild(i + 1);
      this.students.push(
        this._spawnCharacter({
          id: 5 + i,
          role: isGirl ? 'npc_girl' : 'npc_boy',
          grade,
          genderLabel: isGirl ? '女生' : '男生',
          targetHeight,
          widthFactor: sBuild.widthFactor,
          depthFactor: sBuild.depthFactor,
        })
      );
    }

    this.setSchedulePeriod('RECESS');
  }

  /**
   * Re-assign all 37 NPCs to authentic scenarios whenever the School Schedule Period changes!
   */
  setSchedulePeriod(periodId) {
    this.currentPeriod = periodId;

    // Reset all NPCs cleanly (never leave vignetteLocked / dialoguePaused / poseFrozen stuck across periods!)
    for (const npc of this.npcs) {
      npc.active = false;
      npc.bookProp.visible = false;
      npc.chaseTarget = null;
      npc.poseFrozen = false;
      npc.vignetteLocked = false;
      npc.dialoguePaused = false;
      npc.tagPauseTimer = 0;
      npc.route = [];
      npc.routeIdx = 0;
      npc.bubbleText = '';
      npc.bubbleTimer = 0;
      npc.bubbleSprite.visible = false;
      npc.slowdownTimer = 0;
      if (npc.model) {
        npc.model.position.y = 0;
        npc.model.rotation.x = 0;
      }
    }

    const place = (npc, x, y, z, yaw = 0) => {
      if (!npc) return false;
      npc.active = true;
      npc.root.position.set(x, y, z);
      npc.root.rotation.set(0, yaw, 0);
      npc.anchorPos.set(x, y, z);
      return true;
    };

    // =========================================================================
    // PERIOD 1: MORNING (07:50 早上上學 — Principal Greeting + Arriving Streams)
    // =========================================================================
    if (periodId === 'MORNING') {
      // Principal greeting at South Main Gate / Grand Staircase base
      place(this.principal, -10.8, 0, 34.8, 0.15);
      this.principal.state = 'STATE_GREET';
      this.principal.activityDesc = '正門迎賓，向返學同學微笑揮手打招呼';
      this._say(this.principal, '各位同學早晨！', 6);

      // Duty Teachers at Covered Drop-off & 1/F Lobby
      place(this.teachers[0], -12.0, 0, 14.5, -Math.PI / 2);
      this.teachers[0].state = 'STATE_GREET';
      this.teachers[0].activityDesc = '於有蓋上落客區迎接同學';

      place(this.teachers[1], -11.5, 4.2, 18.0, 0);
      this.teachers[1].state = 'STATE_GREET';
      this.teachers[1].activityDesc = '於一樓主入口大堂迎接學生返課室';

      // 18 Students streaming in from South Gate, SW Walkway & Covered Drop-off up the Grand Staircase!
      const morningRoutes = [
        ['gf_gate', 'gf_stair_bot', 'f1_stair_top', 'f1_lobby', 'f1_spine_s', 'f1_spine_mid', 'f1_grade1', 'f1_grade3'],
        ['gf_sw_entry', 'gf_sw_mid', 'gf_lobby', 'gf_stair_bot', 'f1_stair_top', 'f1_lobby', 'f1_spine_s', 'f1_grade1'],
        ['gf_dropoff', 'gf_lobby', 'gf_stair_bot', 'f1_stair_top', 'f1_lobby', 'f1_principal_front', 'f1_spine_s'],
      ];
      const morningCount = Math.min(18, this.students.length);
      for (let i = 0; i < morningCount; i++) {
        const s = this.students[i];
        if (!s) continue;
        const r = morningRoutes[i % morningRoutes.length];
        const startIdx = i % Math.min(4, r.length);
        const n = WAYPOINTS[r[startIdx]];
        place(s, n.x + ((i % 3) - 1) * 0.7, n.y, n.z + (((i + 1) % 3) - 1) * 0.7);
        s.state = 'STATE_PATROL';
        s.route = r;
        s.routeIdx = (startIdx + 1) % r.length;
        s.currentNodeId = r[startIdx];
        s.targetNodeId = r[s.routeIdx];
        s.activityDesc = '正步入校園並沿斜大樓梯前往一樓課室';
      }
    }

    // =========================================================================
    // PERIOD 1.5: ASSEMBLY (08:05 全校足球場升旗禮 — Solemn 6-Grade Formation!)
    // =========================================================================
    else if (periodId === 'ASSEMBLY') {
      // Principal standing solemnly in front of formation facing West (-X) toward the 3 flagpoles
      place(this.principal, 25.2, 0, 17.0, -Math.PI / 2);
      this.principal.state = 'STATE_QUEUE';
      this.principal.lookTarget.set(22.8, 1.5, 17.0);
      this.principal.activityDesc = '正於東南足球場主持全校升旗禮';

      // Teachers standing along front/sides of formation
      const tCoords = [
        [26.2, 11.0],
        [26.2, 23.0],
        [30.5, 9.0],
        [30.5, 25.0],
      ];
      this.teachers.forEach((t, idx) => {
        const c = tCoords[idx % tCoords.length];
        if (!place(t, c[0], 0, c[1], -Math.PI / 2)) return;
        t.state = 'STATE_QUEUE';
        t.lookTarget.set(22.8, 1.5, 17.0);
        t.activityDesc = '正於足球場陪同同學肅立參與升旗禮';
      });

      // Pick 2 Senior (Grade 5/6) Student Flag Bearers standing beside the flagpole platform
      const sortedByGradeDesc = [...this.students].sort(
        (a, b) => (b.grade || 0) - (a.grade || 0) || (b.actualHeight || 1.3) - (a.actualHeight || 1.3)
      );
      const bearerA = sortedByGradeDesc[0];
      const bearerB = sortedByGradeDesc[1];
      const bearerSet = new Set([bearerA, bearerB].filter(Boolean));

      if (bearerA) {
        place(bearerA, 23.8, 0, 15.6, -Math.PI / 2);
        bearerA.state = 'STATE_QUEUE';
        bearerA.lookTarget.set(22.8, 2.0, 17.0);
        bearerA.activityDesc = '升旗手：正於升旗台旁肅立升旗';
      }
      if (bearerB) {
        place(bearerB, 23.8, 0, 18.4, -Math.PI / 2);
        bearerB.state = 'STATE_QUEUE';
        bearerB.lookTarget.set(22.8, 2.0, 17.0);
        bearerB.activityDesc = '升旗手：正於升旗台旁肅立升旗';
      }

      // Authentic Hong Kong School Assembly Formation:
      // 6 columns ordered Grade 1 (left/North) -> Grade 6 (right/South),
      // and within EVERY column sorted shortest-front -> tallest-back facing the 3 flagpoles (-X)!
      const maxPerGrade = this.isMobile ? 2 : 5;
      for (let g = 1; g <= 6; g++) {
        const gradeLine = this.students
          .filter((s) => s && s.grade === g && !bearerSet.has(s))
          .sort((a, b) => (a.actualHeight || 1.3) - (b.actualHeight || 1.3))
          .slice(0, maxPerGrade);
        const z = 13.4 + (g - 1) * 1.44;
        gradeLine.forEach((s, rowIdx) => {
          const x = 27.6 + rowIdx * 1.35;
          if (!place(s, x, 0, z, -Math.PI / 2)) return;
          s.state = 'STATE_QUEUE';
          s.lookTarget.set(22.8, 2.5, 17.0);
          s.activityDesc = `Grade ${g} 升旗方陣：正於東南足球場肅立參與升旗禮`;
        });
      }
    }

    // =========================================================================
    // PERIOD 2: CLASS (08:30 上課時間 — Quiet Hallways, 192 Seated in Classrooms)
    // =========================================================================
    else if (periodId === 'CLASS') {
      // Principal patrolling 1/F Grade 1-6 corridor
      const pNode = WAYPOINTS.f1_grade1;
      place(this.principal, pNode.x, pNode.y, pNode.z);
      this.principal.state = 'STATE_PATROL';
      this.principal.route = ['f1_principal_front', 'f1_spine_s', 'f1_spine_mid', 'f1_grade1', 'f1_grade3', 'f1_grade5'];
      this.principal.routeIdx = 4;
      this.principal.currentNodeId = 'f1_grade1';
      this.principal.targetNodeId = 'f1_grade3';
      this.principal.activityDesc = '正於一樓課室走廊巡堂';

      // 1 Teacher walking along 1/F corridor
      place(this.teachers[0], 20.5, 4.2, -29.5);
      this.teachers[0].state = 'STATE_PATROL';
      this.teachers[0].route = ['f1_ring_n1', 'f1_ring_w', 'f1_spine_n', 'f1_spine_mid', 'f1_grade1'];
      this.teachers[0].routeIdx = 1;
      this.teachers[0].currentNodeId = 'f1_ring_n1';
      this.teachers[0].targetNodeId = 'f1_ring_w';
      this.teachers[0].activityDesc = '正抱著教材經過一樓走廊';

      // 2 Students briefly in corridor (heading to Nurse's Room / Washroom)
      place(this.students[0], 20.0, 0, -24.5);
      this.students[0].state = 'STATE_PATROL';
      this.students[0].route = ['gf_spine_n', 'gf_atrium_w', 'gf_atrium_n', 'gf_nurse'];
      this.students[0].routeIdx = 2;
      this.students[0].currentNodeId = 'gf_atrium_w';
      this.students[0].targetNodeId = 'gf_atrium_n';
      this.students[0].activityDesc = '上課中途前往地下層護士室';

      place(this.students[1], 14.0, 4.2, -8.5);
      this.students[1].state = 'STATE_PATROL';
      this.students[1].route = ['f1_grade1', 'f1_spine_mid', 'f1_spine_s'];
      this.students[1].routeIdx = 1;
      this.students[1].currentNodeId = 'f1_grade1';
      this.students[1].targetNodeId = 'f1_spine_mid';
      this.students[1].activityDesc = '上課期間快步前往洗手間';
    }

    // =========================================================================
    // PERIOD 3: RECESS (10:15 小息時間 — 58 ACTIVE STUDENTS ACROSS 5 HOTSPOTS!)
    // 65% immediately playing in the 5 hotspots; 35% actively streaming out from Grade 1-6 & Grand Stairs!
    // =========================================================================
    else if (periodId === 'RECESS') {
      // Principal strolling 1/F Atrium Ring & Lobby
      place(this.principal, 13.5, 4.2, -24.0);
      this.principal.state = 'STATE_PATROL';
      this.principal.route = ['f1_ring_w', 'f1_ring_n1', 'f1_ring_n2', 'f1_ring_e', 'f1_ring_s1'];
      this.principal.routeIdx = 1;
      this.principal.currentNodeId = 'f1_ring_w';
      this.principal.targetNodeId = 'f1_ring_n1';
      this.principal.activityDesc = '小息時間於一樓中庭迴廊巡視並關心同學';

      // 4 Duty Teachers supervising Atrium, Track/Corridor, 1/F Classrooms & Library
      place(this.teachers[0], 28.0, 0, -25.0);
      this.teachers[0].state = 'STATE_PATROL';
      this.teachers[0].route = ['gf_atrium_w', 'gf_atrium_c', 'gf_atrium_e', 'gf_atrium_n'];
      this.teachers[0].routeIdx = 2;
      this.teachers[0].currentNodeId = 'gf_atrium_c';
      this.teachers[0].targetNodeId = 'gf_atrium_e';
      this.teachers[0].activityDesc = '小息當值老師：於東北中庭廣場維持秩序';

      place(this.teachers[1], 18.8, 0, 12.0);
      this.teachers[1].state = 'STATE_PATROL';
      this.teachers[1].route = ['gf_track_w', 'gf_track_s'];
      this.teachers[1].routeIdx = 1;
      this.teachers[1].currentNodeId = 'gf_track_w';
      this.teachers[1].targetNodeId = 'gf_track_s';
      this.teachers[1].activityDesc = '小息當值老師：於東南足球場邊看顧同學';

      if (this.teachers[2]) {
        place(this.teachers[2], 22.0, 4.2, -8.5);
        this.teachers[2].state = 'STATE_PATROL';
        this.teachers[2].route = ['f1_grade1', 'f1_grade3', 'f1_grade5'];
        this.teachers[2].routeIdx = 1;
        this.teachers[2].currentNodeId = 'f1_grade1';
        this.teachers[2].targetNodeId = 'f1_grade3';
        this.teachers[2].activityDesc = '小息當值老師：於一樓課室走廊巡視';
      }

      if (this.teachers[3]) {
        place(this.teachers[3], 20.5, 4.2, -29.5);
        this.teachers[3].state = 'STATE_PATROL';
        this.teachers[3].route = ['f1_ring_n1', 'f1_ring_n2', 'f1_ring_w'];
        this.teachers[3].routeIdx = 1;
        this.teachers[3].currentNodeId = 'f1_ring_n1';
        this.teachers[3].targetNodeId = 'f1_ring_n2';
        this.teachers[3].activityDesc = '於一樓圖書館門口協助同學借書';
      }

      // Mobile Low-Memory Balanced Recess Roster (12 Real GLB Students + 2 Teachers + 1 Principal = 15 NPCs)
      if (this.isMobile) {
        this.soccerBall.position.set(35.0, 0.28, 17.0);
        this.ballVel.set(5.0, 0, -4.2);
        // 4 Football players on SE Pitch (students 0..3)
        [[31.5, 11.0], [38.5, 12.0], [33.5, 22.0], [37.5, 21.0]].forEach(([fx, fz], idx) => {
          const s = this.students[idx];
          if (!place(s, fx, 0.06, fz)) return;
          s.state = 'STATE_FOOTBALL';
          s.speed = 2.85;
          s.anchorPos.set(fx, 0.06, fz);
          s.activityDesc = '正在東南草地足球場進行小息足球賽';
        });
        // 3 Tag / Run-Chase players in NE Atrium Plaza (students 4..6)
        const atriumBounds = { minX: 16.8, maxX: 42.5, minZ: -29.0, maxZ: -19.2 };
        for (let k = 0; k < 3; k++) {
          const s = this.students[4 + k];
          if (!place(s, 20.0 + k * 6.5, 0, -23.0 - (k % 2) * 3.0)) continue;
          s.state = 'STATE_RUN_CHASE';
          s.speed = 2.65;
          s.chaseBounds = atriumBounds;
          s.chaseTarget = k === 0 ? null : this.students[4 + k - 1];
          s.anchorPos.set(22 + k * 5, 0, -24.0);
          s.activityDesc = '正在東北中庭廣場玩「捉伊因」追逐遊戲';
        }
        // 2 Students streaming on G/F Plaza, Grand Stairs & Corridor (students 7..8)
        const mobGfRoutes = [
          ['f1_lobby', 'f1_stair_top', 'gf_stair_bot', 'gf_lobby', 'gf_spine_s', 'gf_spine_mid'],
          ['gf_gate', 'gf_stair_bot', 'gf_lobby', 'gf_spine_s', 'gf_track_w'],
        ];
        for (let m = 0; m < 2; m++) {
          const s = this.students[7 + m];
          const r = mobGfRoutes[m];
          const n = WAYPOINTS[r[0]];
          if (!place(s, n.x, n.y, n.z)) continue;
          s.state = 'STATE_PATROL';
          s.speed = 1.55;
          s.route = r;
          s.routeIdx = 1;
          s.currentNodeId = r[0];
          s.targetNodeId = r[1];
          s.pauseTimer = 0.2;
          s.activityDesc = '小息結伴沿斜大樓梯與有蓋走廊走動';
        }
        // 2 Students on 1/F Grade 1-6 Corridor & Viewing Terrace (students 9..10)
        if (place(this.students[9], 14.0, 4.2, 8.0, Math.PI / 2)) {
          this.students[9].state = 'STATE_CHAT';
          this.students[9].lookTarget.set(35.0, 1.0, 17.0);
          this.students[9].activityDesc = '正在一樓觀景走廊觀看足球賽並歡呼';
        }
        if (place(this.students[10], 11.0, 4.2, -8.5)) {
          const r = ['f1_grade1', 'f1_grade3', 'f1_grade5', 'f1_spine_mid'];
          this.students[10].state = 'STATE_PATROL';
          this.students[10].speed = 1.5;
          this.students[10].route = r;
          this.students[10].routeIdx = 1;
          this.students[10].currentNodeId = r[0];
          this.students[10].targetNodeId = r[1];
          this.students[10].activityDesc = '小息剛走出 Grade 1–6 課室';
        }
        // 1 Quiet Reader in 1/F Library (student 11)
        if (place(this.students[11], 20.5, 4.2, -35.8, 0)) {
          this.students[11].state = 'STATE_READ';
          this.students[11].bookProp.visible = true;
          this.students[11].activityDesc = '正在一樓小學圖書館專心閱讀故事書';
        }
      } else {
        // =======================================================================
        // DESKTOP HOTSPOT 1: 東南草地足球場與跑道 (14 students: 10 football + 4 track runners!)
        // =======================================================================
      this.soccerBall.position.set(35.0, 0.28, 17.0);
      this.ballVel.set(5.2, 0, -4.4);
      const fbPositions = [
        [30.5, 8.5], [39.5, 9.0], [34.5, 13.5], [31.0, 17.0], [38.5, 16.5],
        [35.5, 20.5], [30.0, 23.5], [39.5, 23.0], [33.5, 27.5], [37.0, 27.0],
      ];
      fbPositions.forEach(([fx, fz], idx) => {
        const s = this.students[idx]; // 0..9
        place(s, fx, 0.06, fz);
        s.state = 'STATE_FOOTBALL';
        s.speed = 2.85 + (idx % 3) * 0.28;
        s.anchorPos.set(fx, 0.06, fz);
        s.activityDesc = '正在東南草地足球場熱血進行小息迷你足球賽';
      });
      // 4 Track Runners racing/jogging along SE Pitch West Track
      const trackBounds = { minX: 17.8, maxX: 21.8, minZ: 1.0, maxZ: 31.0 };
      for (let k = 0; k < 4; k++) {
        const s = this.students[10 + k]; // 10..13
        place(s, 18.6 + (k % 2) * 1.4, 0, 4.0 + k * 6.5);
        s.state = 'STATE_RUN_CHASE';
        s.speed = 2.75 + (k % 2) * 0.25;
        s.chaseBounds = trackBounds;
        s.chaseTarget = k === 0 ? null : this.students[10 + k - 1];
        s.anchorPos.set(19.5, 0, 26.0 - k * 5);
        s.activityDesc = '正在東南跑道邊進行小息賽跑與慢跑';
      }

      // =======================================================================
      // HOTSPOT 2: 東北中庭廣場 (14 students: 3 tag groups = 8 runners + 4 chat/trophy + 2 nurse/roam)
      // =======================================================================
      const atriumBounds = { minX: 16.8, maxX: 42.5, minZ: -29.0, maxZ: -19.2 };
      for (let k = 0; k < 8; k++) {
        const s = this.students[14 + k]; // 14..21
        const grp = Math.floor(k / 3);
        place(s, 18.5 + (k % 4) * 5.8, 0, -21.0 - grp * 2.8);
        s.state = 'STATE_RUN_CHASE';
        s.speed = 2.6 + (k % 3) * 0.2;
        s.chaseBounds = atriumBounds;
        s.chaseTarget = k % 3 === 0 ? null : this.students[14 + k - 1];
        s.anchorPos.set(20 + (k % 4) * 6, 0, -24.0);
        s.activityDesc = '正在東北中庭廣場玩「捉伊因」追逐遊戲';
      }
      // 2 Students admiring Trophy Cabinets
      place(this.students[22], 19.6, 0, -29.0, Math.PI);
      this.students[22].state = 'STATE_QUEUE';
      this.students[22].lookTarget.set(20.0, 1.5, -30.5);
      this.students[22].activityDesc = '正在地下中庭獎盃展示櫃前駐足欣賞';

      place(this.students[23], 20.6, 0, -28.9, Math.PI);
      this.students[23].state = 'STATE_QUEUE';
      this.students[23].lookTarget.set(20.0, 1.5, -30.5);
      this.students[23].activityDesc = '正在地下中庭參觀歷屆校隊獎盃';

      // 2 Students chatting in NE Atrium Plaza
      place(this.students[24], 34.5, 0, -22.5, 0.5);
      this.students[24].state = 'STATE_CHAT';
      this.students[24].lookTarget.set(35.3, 0, -22.5);
      this.students[24].activityDesc = '正在東北中庭廣場與同學分享小息趣事';

      place(this.students[25], 35.8, 0, -22.5, -Math.PI / 2);
      this.students[25].state = 'STATE_CHAT';
      this.students[25].lookTarget.set(34.5, 0, -22.5);
      this.students[25].activityDesc = '正在東北中庭廣場與同學聊天';

      // 2 Students walking together toward G/F North Wing Nurse's Room
      for (let n = 0; n < 2; n++) {
        const s = this.students[26 + n]; // 26..27
        place(s, 23.5 + n * 0.9, 0, -27.2);
        s.state = 'STATE_PATROL';
        s.speed = 1.05;
        s.route = ['gf_atrium_w', 'gf_atrium_n', 'gf_nurse', 'gf_atrium_c'];
        s.routeIdx = 2;
        s.currentNodeId = 'gf_atrium_n';
        s.targetNodeId = 'gf_nurse';
        s.activityDesc = '正結伴步行前往地下北翼護士室';
      }

      // =======================================================================
      // HOTSPOT 3: 地下正門廣場、斜大樓梯湧出與有蓋走廊 (10 students)
      // =======================================================================
      // 2 Students queuing at water fountain / washroom
      place(this.students[28], 0.4, 0, 5.2, Math.PI / 2);
      this.students[28].state = 'STATE_QUEUE';
      this.students[28].lookTarget.set(1.5, 1.0, 5.2);
      this.students[28].activityDesc = '正在地下洗手間及飲水機外整齊排隊';

      place(this.students[29], -0.45, 0, 5.2, Math.PI / 2);
      this.students[29].state = 'STATE_QUEUE';
      this.students[29].lookTarget.set(1.5, 1.0, 5.2);
      this.students[29].activityDesc = '正在排隊等候裝水';

      // 2 Students chatting in G/F Central Covered Corridor
      place(this.students[30], -2.6, 0, 2.8, 0.8);
      this.students[30].state = 'STATE_CHAT';
      this.students[30].lookTarget.set(-1.6, 0, 2.8);
      this.students[30].activityDesc = '正在地下有蓋走廊分享小食';

      place(this.students[31], -1.4, 0, 2.8, -Math.PI / 2);
      this.students[31].state = 'STATE_CHAT';
      this.students[31].lookTarget.set(-2.6, 0, 2.8);
      this.students[31].activityDesc = '正在地下有蓋走廊聊天';

      // 6 Students actively streaming down Grand Staircase & roaming G/F Plaza / Spine Corridor
      const gfStreamRoutes = [
        ['f1_lobby', 'f1_stair_top', 'gf_stair_bot', 'gf_lobby', 'gf_spine_s', 'gf_spine_mid', 'gf_spine_n', 'gf_atrium_w'],
        ['gf_gate', 'gf_stair_bot', 'gf_lobby', 'gf_spine_s', 'gf_spine_mid', 'gf_track_w'],
        ['gf_lobby', 'gf_sw_mid', 'gf_sw_entry', 'gf_gate', 'gf_stair_bot'],
      ];
      for (let m = 0; m < 6; m++) {
        const s = this.students[32 + m]; // 32..37
        const r = gfStreamRoutes[m % gfStreamRoutes.length];
        const si = m % r.length;
        const n = WAYPOINTS[r[si]];
        place(s, n.x + ((m % 3) - 1) * 0.65, n.y, n.z + (((m + 1) % 3) - 1) * 0.65);
        s.state = 'STATE_PATROL';
        s.speed = 1.55 + (m % 2) * 0.25;
        s.route = r;
        s.routeIdx = (si + 1) % r.length;
        s.currentNodeId = r[si];
        s.targetNodeId = r[s.routeIdx];
        s.pauseTimer = 0.2;
        s.activityDesc = '小息結伴沿斜大樓梯與有蓋走廊前往操場玩耍';
      }

      // =======================================================================
      // HOTSPOT 4: 一樓 Grade 1–6 課室走廊與足球場觀景台 (14 students)
      // =======================================================================
      // 4 Spectators cheering along 1/F East Viewing Terrace overlooking the soccer match!
      for (let sp = 0; sp < 4; sp++) {
        const s = this.students[38 + sp]; // 38..41
        place(s, 14.0, 4.2, 4.0 + sp * 4.2, Math.PI / 2);
        s.state = 'STATE_CHAT';
        s.lookTarget.set(35.0, 1.0, 17.0);
        s.activityDesc = '正在一樓觀景走廊扶欄杆觀看足球賽並歡呼';
      }
      // 4 Students in 2 chat pairs outside Grade 1-6 doors
      const f1Chats = [
        [15.8, -8.3, 16.9, -8.3],
        [33.5, -8.3, 34.6, -8.3],
      ];
      f1Chats.forEach(([x1, z1, x2, z2], ci) => {
        const a = this.students[42 + ci * 2];
        const b = this.students[43 + ci * 2];
        place(a, x1, 4.2, z1, Math.PI / 2);
        a.state = 'STATE_CHAT';
        a.lookTarget.set(x2, 4.2, z2);
        a.activityDesc = '剛走出課室，於一樓走廊與同學分享小食聊天';

        place(b, x2, 4.2, z2, -Math.PI / 2);
        b.state = 'STATE_CHAT';
        b.lookTarget.set(x1, 4.2, z1);
        b.activityDesc = '剛走出課室，於一樓走廊討論下堂課';
      });
      // 6 Students actively emerging from Grade 1-6 classroom doors & walking along 1/F corridors toward stairs/library!
      const f1EmergeRoutes = [
        ['f1_grade1', 'f1_spine_mid', 'f1_spine_s', 'f1_lobby', 'f1_stair_top', 'gf_stair_bot', 'gf_lobby'],
        ['f1_grade3', 'f1_grade1', 'f1_view_n', 'f1_view_s', 'f1_principal_front'],
        ['f1_grade5', 'f1_grade3', 'f1_grade1', 'f1_spine_mid', 'f1_spine_n', 'f1_ring_n1'],
      ];
      for (let e = 0; e < 6; e++) {
        const s = this.students[46 + e]; // 46..51
        const r = f1EmergeRoutes[e % f1EmergeRoutes.length];
        const si = e % Math.min(3, r.length);
        const n = WAYPOINTS[r[si]];
        place(s, n.x + ((e % 3) - 1) * 0.7, n.y, n.z + (((e + 1) % 3) - 1) * 0.45);
        s.state = 'STATE_PATROL';
        s.speed = 1.5 + (e % 3) * 0.2;
        s.route = r;
        s.routeIdx = (si + 1) % r.length;
        s.currentNodeId = r[si];
        s.targetNodeId = r[s.routeIdx];
        s.pauseTimer = 0.15;
        s.activityDesc = '小息剛走出 Grade 1–6 課室，準備前往中庭或觀景台';
      }

      // =======================================================================
      // HOTSPOT 5: 一樓圖書館與中庭環形走廊 (6 students: 4 quiet readers + 2 walkers)
      // =======================================================================
      const readSpots = [
        [18.2, 4.2, -35.5, 0, '正在一樓小學圖書館專心閱讀故事書'],
        [20.5, 4.2, -37.2, Math.PI, '正在一樓小學圖書館書桌看繪本'],
        [23.2, 4.2, -35.0, -Math.PI / 2, '正在一樓小學圖書館挑選圖書'],
        [26.0, 4.2, -29.2, 0, '正在一樓中庭環形走廊安靜看書'],
      ];
      readSpots.forEach(([x, y, z, yaw, desc], idx) => {
        const s = this.students[52 + idx]; // 52..55
        place(s, x, y, z, yaw);
        s.state = 'STATE_READ';
        s.bookProp.visible = true;
        s.activityDesc = desc;
      });
      for (let w = 0; w < 2; w++) {
        const s = this.students[56 + w]; // 56..57
        const r = ['f1_ring_w', 'f1_ring_n1', 'f1_ring_n2', 'f1_ring_e', 'f1_ring_s1'];
        const si = w * 2;
        const n = WAYPOINTS[r[si]];
        place(s, n.x, n.y, n.z);
        s.state = 'STATE_PATROL';
        s.speed = 1.35;
        s.route = r;
        s.routeIdx = (si + 1) % r.length;
        s.currentNodeId = r[si];
        s.targetNodeId = r[s.routeIdx];
        s.pauseTimer = 0.3;
        s.activityDesc = '正在一樓中庭環形走廊散步俯瞰中庭';
      }
      } // end desktop RECESS branch
    }

    // =========================================================================
    // PERIOD 4: DISMISSAL (15:15 放學時間 — Descending Stairs, Bus Queue & Farewell)
    // =========================================================================
    else if (periodId === 'DISMISSAL') {
      // Principal & Duty Teacher waving goodbye at Main Gate
      place(this.principal, -10.5, 0, 36.2, 0);
      this.principal.state = 'STATE_GREET';
      this.principal.activityDesc = '於正門歡送同學放學並揮手道別';
      this._say(this.principal, '聽日見，返屋企小心啲！', 6);

      place(this.teachers[0], -12.2, 0, 12.0, -Math.PI / 2);
      this.teachers[0].state = 'STATE_GREET';
      this.teachers[0].activityDesc = '於有蓋上落客區維持校巴及家長接送秩序';

      // 6 Students neatly queuing at Covered Drop-Off Area waiting for school buses / parents
      for (let q = 0; q < 6; q++) {
        const s = this.students[q];
        place(s, -13.2 + (q % 2) * 1.1, 0, 1.0 + Math.floor(q / 2) * 2.2, -Math.PI / 2);
        s.state = 'STATE_QUEUE';
        s.lookTarget.set(-20.0, 1.0, 4.0);
        s.activityDesc = '放學時間於有蓋上落客區排隊等候校巴／家長車';
      }

      // 12 Students descending Grand Staircase from 1/F toward Main Gate & SW Walkway
      const dismissRoutes = [
        ['f1_grade1', 'f1_spine_mid', 'f1_spine_s', 'f1_lobby', 'f1_stair_top', 'gf_stair_bot', 'gf_gate'],
        ['f1_lobby', 'f1_stair_top', 'gf_stair_bot', 'gf_lobby', 'gf_sw_mid', 'gf_sw_entry'],
      ];
      const dismissEnd = Math.min(18, this.students.length);
      for (let i = 6; i < dismissEnd; i++) {
        const s = this.students[i];
        if (!s) continue;
        const r = dismissRoutes[i % dismissRoutes.length];
        const startIdx = i % Math.min(4, r.length);
        const n = WAYPOINTS[r[startIdx]];
        place(s, n.x + ((i % 3) - 1) * 0.65, n.y, n.z + (((i + 1) % 3) - 1) * 0.65);
        s.state = 'STATE_PATROL';
        s.route = r;
        s.routeIdx = (startIdx + 1) % r.length;
        s.currentNodeId = r[startIdx];
        s.targetNodeId = r[s.routeIdx];
        s.activityDesc = '放學沿斜大樓梯下樓準備離校';
      }
    }

    this._applyVisibility();

    // Console Diagnostics for RECESS liveliness verification
    if (periodId === 'RECESS') {
      const visibleStudents = this.students.filter((s) => s.active && s.root.visible);
      const gfCount = visibleStudents.filter((s) => s.root.position.y < 2.2).length;
      const f1Count = visibleStudents.filter((s) => s.root.position.y >= 2.2).length;
      const runningCount = visibleStudents.filter(
        (s) => s.state === 'STATE_RUN_CHASE' || s.state === 'STATE_FOOTBALL'
      ).length;
      const stuckCount = visibleStudents.filter(
        (s) => s.state === 'STATE_PATROL' && !s.targetNodeId
      ).length;
      console.log('🔔 [小息 RECESS 活躍學生即時診斷]');
      console.log(
        `   • 場上可見活躍學生總數: ${visibleStudents.length} 人 (G/F: ${gfCount} 人 / 1/F: ${f1Count} 人)`
      );
      console.log(
        `   • 正在奔跑／踢足球學生: ${runningCount} 人 (${Math.round((runningCount / Math.max(1, visibleStudents.length)) * 100)}%) | 卡死未更新數: ${stuckCount}`
      );
      console.log(
        `   • 活躍師長: 1 校長 + ${this.teachers.filter((t) => t.active).length} 值日老師 | 樓層顯示模式: ${this.floorMode}`
      );
    }
  }

  _say(npc, text, duration = 4.2) {
    npc.bubbleText = text;
    npc.bubbleTimer = duration;
    updateSpeechBubbleText(npc.bubbleSprite, text);
  }

  setPlayerName(name) {
    this.playerName = (name || '').trim();
  }

  setVisible(visible) {
    this.userVisible = visible;
    this._applyVisibility();
  }

  setFloorMode(mode) {
    this.floorMode = mode;
    this._applyVisibility();
  }

  _applyVisibility() {
    this.group.visible = this.userVisible;
    if (!this.userVisible) return;

    // Soccer ball visible only during RECESS and when G/F is visible
    this.soccerBall.visible = this.currentPeriod === 'RECESS' && this.floorMode !== '1f';

    for (const npc of this.npcs) {
      if (!npc.active) {
        npc.root.visible = false;
        continue;
      }
      const y = npc.root.position.y;
      if (this.floorMode === 'gf') npc.root.visible = y < 2.4;
      else if (this.floorMode === '1f') npc.root.visible = y >= 2.0;
      else npc.root.visible = true;
    }
  }

  /** Raycast helper for Click-to-Inspect NPC Mini Status Card */
  pickNPCRecord(raycaster) {
    if (!this.userVisible) return null;
    const hits = raycaster.intersectObjects(this.group.children, true);
    for (const h of hits) {
      const npc = h.object?.userData?.npcRef;
      if (npc && npc.active && npc.root.visible) {
        return npc;
      }
    }
    return null;
  }

  pickNPC(raycaster) {
    const npc = this.pickNPCRecord(raycaster);
    if (!npc) return null;
    const floorLabel = npc.root.position.y >= 3.2 ? '一樓 1/F' : '地下 G/F';
    return {
      title: npc.displayTitle,
      roleLabel: npc.roleLabel,
      activityDesc: npc.activityDesc,
      floorLabel,
    };
  }

  _setNPCAnim(npc, name) {
    if (!npc.mixer || npc.activeAnim === name) return;
    const nextAct = name === 'walk' ? npc.walkAction : npc.idleAction;
    const prevAct = npc.activeAnim === 'walk' ? npc.walkAction : npc.idleAction;
    if (!nextAct) return;
    nextAct.reset();
    nextAct.enabled = true;
    nextAct.setEffectiveWeight(1);
    if (prevAct && prevAct !== nextAct) prevAct.crossFadeTo(nextAct, 0.22, false);
    else nextAct.play();
    npc.activeAnim = name;
  }

  _turnToward(npc, tx, tz, dt) {
    const dx = tx - npc.root.position.x;
    const dz = tz - npc.root.position.z;
    if (dx * dx + dz * dz < 0.001) return;
    this._tmpQuat.setFromAxisAngle(this._up, Math.atan2(dx, dz));
    npc.root.quaternion.slerp(this._tmpQuat, Math.min(1, dt * 7.5));
  }

  _updateSoccerBall(dt) {
    if (!this.soccerBall.visible) return;
    const b = this.soccerBall.position;
    b.x += this.ballVel.x * dt;
    b.z += this.ballVel.z * dt;
    // Ground rolling friction
    const drag = Math.pow(0.45, dt);
    this.ballVel.multiplyScalar(drag);
    // Keep strictly inside SE grass pitch bounds (X: 26..44, Z: 2.5..31.5)
    if (b.x < 26.0) { b.x = 26.0; this.ballVel.x = Math.abs(this.ballVel.x) * 0.8; }
    if (b.x > 44.0) { b.x = 44.0; this.ballVel.x = -Math.abs(this.ballVel.x) * 0.8; }
    if (b.z < 2.5) { b.z = 2.5; this.ballVel.z = Math.abs(this.ballVel.z) * 0.8; }
    if (b.z > 31.5) { b.z = 31.5; this.ballVel.z = -Math.abs(this.ballVel.z) * 0.8; }
    // Visual ball spin
    this.soccerBall.rotation.x += this.ballVel.z * dt * 2.5;
    this.soccerBall.rotation.z -= this.ballVel.x * dt * 2.5;
  }

  update(dt, elapsed, camera, playerPos, cameraMode = 'follow') {
    if (!this.userVisible || this.npcs.length === 0) return;

    this._updateSoccerBall(dt);

    // Track active bubbles to strictly cap at <= 6 simultaneous speech bubbles within 14m of camera
    const bubbleCandidates = [];

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      if (!npc.active) {
        npc.root.visible = false;
        continue;
      }

      const pos = npc.root.position;
      if (this.floorMode === 'gf') npc.root.visible = pos.y < 2.4;
      else if (this.floorMode === '1f') npc.root.visible = pos.y >= 2.0;
      else npc.root.visible = true;
      if (!npc.root.visible) continue;

      // Overhead role tag ("校長" / "老師") within 8m of player
      if (npc.labelSprite && playerPos) {
        npc.labelSprite.visible = pos.distanceTo(playerPos) <= 8.0;
      }

      // Speech bubble timer countdown
      if (npc.bubbleTimer > 0) {
        npc.bubbleTimer -= dt;
      } else {
        npc.bubbleCooldown -= dt;
      }

      if (npc.slowdownTimer > 0) npc.slowdownTimer -= dt;

      // ---- RPG Face-to-Face Dialogue Pause (smoothly turn toward player & stand idle) ----
      if (npc.dialoguePaused) {
        this._turnToward(npc, npc.dialogueLookTarget.x, npc.dialogueLookTarget.z, dt);
        this._setNPCAnim(npc, 'idle');
        if (npc.mixer) npc.mixer.update(dt);
        if (npc.bubbleSprite) npc.bubbleSprite.visible = false;
        continue;
      }

      // ---- 10-Vignette Director Lock (managed by src/npcVignettes.js, keep bubbles & idle anim live!) ----
      if (npc.vignetteLocked) {
        this._setNPCAnim(npc, 'idle');
        if (npc.mixer) npc.mixer.update(dt);
        const camDistV = camera ? pos.distanceTo(camera.position) : 0;
        const bRangeV = cameraMode === 'overview' ? 28.0 : 14.0;
        if (npc.bubbleTimer > 0 && npc.bubbleText && camDistV <= bRangeV) {
          bubbleCandidates.push({ npc, camDist: camDistV });
        } else if (npc.bubbleSprite) {
          npc.bubbleSprite.visible = false;
        }
        continue;
      }

      // ---- Principal interactive player greeting within 4m (personalized with kid's name!) ----
      if (npc === this.principal && playerPos && pos.distanceTo(playerPos) <= 4.0) {
        this._turnToward(npc, playerPos.x, playerPos.z, dt);
        this._setNPCAnim(npc, 'idle');
        if (npc.bubbleTimer <= 0) {
          const callName = this.playerName ? this.playerName : '同學';
          const msg =
            this.currentPeriod === 'MORNING'
              ? `${callName}早晨！快啲返課室啦！`
              : this.currentPeriod === 'RECESS'
              ? `${callName}，玩得開心啲呀！`
              : this.currentPeriod === 'DISMISSAL'
              ? `${callName}，放學返屋企小心啲呀！`
              : `${callName}，上堂要專心聽書呀！`;
          this._say(npc, msg, 4.5);
        }
      }

      // ---- State Machine ----
      let actualSpeed = 0;

      if (npc.state === 'STATE_GREET') {
        this._setNPCAnim(npc, 'idle');
        if (npc.bubbleTimer <= 0 && npc.bubbleCooldown <= 0) {
          const lines =
            this.currentPeriod === 'MORNING'
              ? ['各位同學早晨！', '今日精神好好呀！', '慢慢行，唔使急呀']
              : ['聽日見，返屋企小心啲！', '各位同學再見！'];
          this._say(npc, lines[Math.floor(Math.random() * lines.length)], 4.0);
          npc.bubbleCooldown = 5 + Math.random() * 5;
        }
      } else if (npc.state === 'STATE_READ') {
        this._setNPCAnim(npc, 'idle');
        if (npc.bubbleTimer <= 0 && npc.bubbleCooldown <= 0) {
          const lines = ['📖 呢本故事書好好睇', '借呢本返去睇先', '呢個圖畫好靚呀'];
          this._say(npc, lines[Math.floor(Math.random() * lines.length)], 4.0);
          npc.bubbleCooldown = 7 + Math.random() * 8;
        }
      } else if (npc.state === 'STATE_CHAT' || npc.state === 'STATE_QUEUE') {
        this._turnToward(npc, npc.lookTarget.x, npc.lookTarget.z, dt);
        this._setNPCAnim(npc, 'idle');
        // During ASSEMBLY, keep absolute solemn silence (NO casual chatter bubbles!)
        if (this.currentPeriod !== 'ASSEMBLY' && npc.bubbleTimer <= 0 && npc.bubbleCooldown <= 0) {
          const lines =
            npc.state === 'STATE_QUEUE'
              ? npc.activityDesc.includes('獎盃')
                ? ['嘩，好多獎盃呀！', '呢個係足球隊冠軍！']
                : npc.activityDesc.includes('校巴')
                ? ['校巴嚟緊喇！', '聽日見呀！']
                : ['排隊飲水先', '好快到我喇']
              : npc.activityDesc.includes('觀景')
              ? ['好球！加油呀！', '射門喇！']
              : ['你帶咗咩小食呀？', '下堂係咪視覺藝術堂？', '陣間一齊去圖書館！'];
          this._say(npc, lines[Math.floor(Math.random() * lines.length)], 3.8);
          npc.bubbleCooldown = 6 + Math.random() * 9;
        }
      } else if (npc.state === 'STATE_RUN_CHASE') {
        // Upgraded Tag/Chase ("捉伊因") with S-Curve Evasion & Dynamic Role Swap at <= 0.95m!
        const b = npc.chaseBounds;
        if (npc.tagPauseTimer > 0) {
          npc.tagPauseTimer -= dt;
          this._setNPCAnim(npc, 'idle');
        } else {
          let tx = npc.anchorPos.x;
          let tz = npc.anchorPos.z;
          if (npc.chaseTarget) {
            tx = npc.chaseTarget.root.position.x;
            tz = npc.chaseTarget.root.position.z;
            const dCatch = Math.hypot(tx - pos.x, tz - pos.z);
            if (dCatch <= 0.95 && (!npc.tagCooldown || npc.tagCooldown <= 0)) {
              // Caught! Swap "it" (做鬼) roles with a brief joyful pause!
              const target = npc.chaseTarget;
              npc.chaseTarget = null;
              target.chaseTarget = npc;
              npc.tagPauseTimer = 0.55;
              target.tagPauseTimer = 0.55;
              npc.tagCooldown = 3.5;
              target.tagCooldown = 3.5;
              // Pick opposite escape anchor for former chaser
              npc.anchorPos.set(
                b.minX + Math.random() * (b.maxX - b.minX),
                pos.y,
                b.minZ + Math.random() * (b.maxZ - b.minZ)
              );
              this._say(npc, '捉到你啦！輪到你做鬼！', 3.4);
              this._say(target, '唔好走呀！我追返你！', 3.4);
            }
          } else {
            // Evader weaves along S-curves inside safe zone
            if (Math.hypot(tx - pos.x, tz - pos.z) < 1.4) {
              npc.anchorPos.set(
                b.minX + Math.random() * (b.maxX - b.minX),
                pos.y,
                b.minZ + Math.random() * (b.maxZ - b.minZ)
              );
              tx = npc.anchorPos.x;
              tz = npc.anchorPos.z;
            }
            const sway = Math.sin(elapsed * 3.8 + npc.id) * 1.1;
            tx = THREE.MathUtils.clamp(tx + sway, b.minX, b.maxX);
            tz = THREE.MathUtils.clamp(tz + Math.cos(elapsed * 3.2 + npc.id) * 0.9, b.minZ, b.maxZ);
          }
          if (npc.tagCooldown > 0) npc.tagCooldown -= dt;

          const dx = tx - pos.x;
          const dz = tz - pos.z;
          const dist = Math.hypot(dx, dz) || 1;
          const spd = npc.slowdownTimer > 0 ? 1.15 : npc.speed;
          const step = Math.min(dist, spd * dt);
          pos.x = THREE.MathUtils.clamp(pos.x + (dx / dist) * step, b.minX, b.maxX);
          pos.z = THREE.MathUtils.clamp(pos.z + (dz / dist) * step, b.minZ, b.maxZ);
          actualSpeed = dt > 0.0001 ? step / dt : 0;
          this._turnToward(npc, tx, tz, dt);
          this._setNPCAnim(npc, 'walk');
        }

        // Duty Teacher proximity check (< 6m) -> teacher warns & runner slows briefly!
        for (const t of this.teachers) {
          if (t.active && Math.abs(t.root.position.y - pos.y) < 1.0 && t.root.position.distanceTo(pos) < 6.0) {
            if (npc.slowdownTimer <= 0) {
              npc.slowdownTimer = 2.6;
              this._turnToward(t, pos.x, pos.z, dt * 4);
              if (t.bubbleTimer <= 0) this._say(t, '同學行慢啲，小心跌親！', 3.5);
            }
          }
        }

        if (npc.bubbleTimer <= 0 && npc.bubbleCooldown <= 0) {
          this._say(npc, npc.chaseTarget ? '等等我呀！' : '捉唔到我！', 3.2);
          npc.bubbleCooldown = 5 + Math.random() * 6;
        }
      } else if (npc.state === 'STATE_FOOTBALL') {
        const bp = this.soccerBall.position;
        const distBall = Math.hypot(bp.x - pos.x, bp.z - pos.z);
        // Closest 2 players sprint for ball; others jog near formation anchor
        const tx = distBall < 9.5 ? bp.x : (npc.anchorPos.x + bp.x) * 0.5;
        const tz = distBall < 9.5 ? bp.z : (npc.anchorPos.z + bp.z) * 0.5;
        const dx = tx - pos.x;
        const dz = tz - pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const step = Math.min(d, npc.speed * dt);
        pos.x = THREE.MathUtils.clamp(pos.x + (dx / d) * step, 25.5, 44.5);
        pos.z = THREE.MathUtils.clamp(pos.z + (dz / d) * step, 2.0, 32.0);
        actualSpeed = dt > 0.0001 ? step / dt : 0;
        this._turnToward(npc, tx, tz, dt);
        this._setNPCAnim(npc, actualSpeed > 0.2 ? 'walk' : 'idle');

        // Kick the ball when reaching it! (livelier ball velocity!)
        if (distBall < 0.8) {
          const targetGoalZ = npc.id % 2 === 0 ? 2.5 : 31.5;
          const kickDx = 35.0 + (Math.random() - 0.5) * 14 - bp.x;
          const kickDz = targetGoalZ - bp.z;
          const kLen = Math.hypot(kickDx, kickDz) || 1;
          this.ballVel.set((kickDx / kLen) * 9.2, 0, (kickDz / kLen) * 9.2);
          if (npc.bubbleTimer <= 0) {
            this._say(npc, Math.random() > 0.5 ? '傳波比我！' : '射門！好球！', 3.0);
          }
        }
      } else {
        // STATE_PATROL (Route or Waypoint Graph Roaming — shorter 1.0-2.2s recess pause!)
        if (npc.pauseTimer > 0) {
          npc.pauseTimer -= dt;
          this._setNPCAnim(npc, 'idle');
        } else if (npc.targetNodeId && WAYPOINTS[npc.targetNodeId]) {
          const target = WAYPOINTS[npc.targetNodeId];
          const dx = target.x - pos.x;
          const dz = target.z - pos.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 0.5) {
            npc.currentNodeId = npc.targetNodeId;
            if (npc.route.length > 0) {
              npc.routeIdx = (npc.routeIdx + 1) % npc.route.length;
              npc.targetNodeId = npc.route[npc.routeIdx];
              npc.pauseTimer =
                this.currentPeriod === 'MORNING' || this.currentPeriod === 'DISMISSAL'
                  ? 0.25
                  : this.currentPeriod === 'RECESS'
                  ? 1.0 + Math.random() * 1.2
                  : 2.0 + Math.random() * 2.5;
            }
            this._setNPCAnim(npc, 'idle');
          } else {
            const step = Math.min(dist, npc.speed * dt);
            pos.x += (dx / dist) * step;
            pos.z += (dz / dist) * step;
            actualSpeed = dt > 0.0001 ? step / dt : 0;

            const curFloor = WAYPOINTS[npc.currentNodeId]?.floor;
            if (curFloor && curFloor !== target.floor) {
              const local = worldToStairLocal(pos.x, pos.z);
              const t = THREE.MathUtils.clamp(local.v / GRAND_STAIR.length, 0, 1);
              pos.y = t * GRAND_STAIR.height;
            } else {
              pos.y = target.y;
            }
            this._turnToward(npc, target.x, target.z, dt);
            this._setNPCAnim(npc, 'walk');

            // Morning / Dismissal students greeting Principal as they pass within 3.5m!
            if (
              (this.currentPeriod === 'MORNING' || this.currentPeriod === 'DISMISSAL') &&
              npc.role.startsWith('npc_') &&
              npc !== this.principal &&
              this.principal &&
              pos.distanceTo(this.principal.root.position) < 3.5 &&
              npc.bubbleTimer <= 0
            ) {
              this._say(
                npc,
                this.currentPeriod === 'MORNING' ? '校長早晨！' : '校長再見！',
                3.2
              );
            }
            // Nurse's room student bubble
            if (npc.activityDesc.includes('護士室') && npc.bubbleTimer <= 0 && npc.bubbleCooldown <= 0) {
              this._say(npc, '我陪你去搵姑娘啦', 3.5);
              npc.bubbleCooldown = 8;
            }
          }
        }
      }

      // Collect speech bubble candidates within 14m of camera (STRICTLY SUPPRESSED during ASSEMBLY!)
      const camDist = camera ? pos.distanceTo(camera.position) : 0;
      const bubbleRange = cameraMode === 'overview' ? 28.0 : 14.0;
      if (this.currentPeriod !== 'ASSEMBLY' && npc.bubbleTimer > 0 && npc.bubbleText && camDist <= bubbleRange) {
        bubbleCandidates.push({ npc, camDist });
      } else {
        npc.bubbleSprite.visible = false;
      }

      // Animation LOD & Static Attention Pose Optimization:
      // During ASSEMBLY standing at attention, settle cleanly into frame-0 upright standing idle ONCE then pause mixer!
      if (this.currentPeriod === 'ASSEMBLY' && npc.state === 'STATE_QUEUE') {
        if (!npc.poseFrozen) {
          npc.poseFrozen = true;
          if (npc.mixer && npc.idleAction) {
            if (npc.walkAction) npc.walkAction.setEffectiveWeight(0);
            npc.idleAction.reset();
            npc.idleAction.enabled = true;
            npc.idleAction.setEffectiveWeight(1);
            npc.idleAction.play();
            npc.activeAnim = 'idle';
            npc.mixer.update(0.016);
          }
        }
        continue;
      }

      // Animation LOD: based on PLAYER position (55m) in follow mode, or 180m in Bird's-Eye Overview!
      // Position movement above NEVER freezes regardless of distance!
      const refDist =
        cameraMode === 'overview'
          ? camDist
          : playerPos
          ? pos.distanceTo(playerPos)
          : camDist;
      const animCutoff = cameraMode === 'overview' ? 180.0 : 55.0;
      if (refDist <= animCutoff) {
        const cadence = getWalkCadenceFactor(npc.actualHeight);
        if (npc.mixer) {
          if (npc.activeAnim === 'walk' && npc.walkAction) {
            const baseTs = npc.state === 'STATE_RUN_CHASE' || npc.state === 'STATE_FOOTBALL' ? 1.65 : THREE.MathUtils.clamp(actualSpeed / 1.35, 0.72, 1.48);
            npc.walkAction.setEffectiveTimeScale(baseTs * cadence);
          }
          npc.mixer.update(dt);
        } else if (npc.model.userData.rig) {
          const rig = npc.model.userData.rig;
          if (actualSpeed > 0.15) {
            npc.walkPhase += dt * actualSpeed * 5.2 * cadence;
            const swing = Math.sin(npc.walkPhase) * 0.5;
            rig.leftLeg.rotation.x = swing;
            rig.rightLeg.rotation.x = -swing;
            rig.leftArm.rotation.x = -swing * 0.75;
            rig.rightArm.rotation.x = swing * 0.75;
          } else if (npc.state === 'STATE_GREET') {
            rig.rightArm.rotation.x = -2.2 + Math.sin(elapsed * 6.0) * 0.35; // Friendly wave!
            rig.leftLeg.rotation.x *= 0.85;
            rig.rightLeg.rotation.x *= 0.85;
          } else {
            rig.leftLeg.rotation.x *= 0.85;
            rig.rightLeg.rotation.x *= 0.85;
            rig.leftArm.rotation.x *= 0.85;
            rig.rightArm.rotation.x *= 0.85;
          }
        }
      }
    }

    // Show at most 6 closest speech bubbles simultaneously to keep the viewport clean!
    bubbleCandidates.sort((a, b) => a.camDist - b.camDist);
    bubbleCandidates.forEach((item, idx) => {
      item.npc.bubbleSprite.visible = idx < 6;
    });
  }

  /**
   * Called when the player presses the 👋 Wave button.
   * Any Principal or Teacher within 5m immediately turns toward the player, waves back, and replies!
   */
  respondToPlayerWave(playerPos) {
    if (!playerPos) return 0;
    const prefix = this.playerName ? `${this.playerName}` : '同學';
    const principalReplies = [
      `${prefix}你好有禮貌！`,
      `今日加油呀，${prefix}！`,
      `${prefix}精神好好，繼續努力！`,
    ];
    const teacherReplies = [
      `${prefix}你好有禮貌！`,
      `今日加油呀！`,
      `哈囉${prefix}，上堂要專心呀！`,
    ];

    const staffList = [this.principal, ...this.teachers].filter((n) => n && n.active && n.root.visible);
    let responded = 0;

    for (const npc of staffList) {
      const pos = npc.root.position;
      const dx = playerPos.x - pos.x;
      const dy = playerPos.y - pos.y;
      const dz = playerPos.z - pos.z;
      if (Math.abs(dy) > 2.2) continue;
      const dist = Math.hypot(dx, dz);
      if (dist <= 5.0) {
        npc.facingYaw = Math.atan2(dx, dz);
        npc.root.rotation.y = npc.facingYaw;
        npc.pauseTimer = Math.max(npc.pauseTimer || 0, 3.0);
        const pool = npc.roleKey === 'principal' ? principalReplies : teacherReplies;
        const line = pool[Math.floor(Math.random() * pool.length)];
        this._say(npc, line, 4.5);
        responded += 1;
      }
    }
    return responded;
  }

  /**
   * Phase 4 & 5: Smart Weather & Season Reactions
   * - RAIN / STORM: outdoor students briskly run for covered corridors with rain/storm bubbles
   * - RAINBOW / SNOW: nearby students admire the rainbow or snow with Cantonese reactions
   * - Switching back from RAIN/STORM restores normal schedule period activities!
   */
  setWeather(weatherId) {
    const prev = this.currentWeather || 'SUNNY';
    this.currentWeather = weatherId;

    const isSheltering = weatherId === 'RAIN' || weatherId === 'STORM';
    const wasSheltering = prev === 'RAIN' || prev === 'STORM';

    if (isSheltering) {
      const shelterRoutes = [
        ['gf_spine_s', 'gf_spine_mid', 'gf_lobby'],
        ['gf_spine_mid', 'gf_spine_n', 'gf_atrium_w'],
        ['gf_lobby', 'gf_spine_s', 'gf_spine_mid'],
      ];
      const quotes =
        weatherId === 'STORM'
          ? ['行雷閃電呀！入室內先！', '好大聲雷聲呀，快啲去有蓋走廊！', '行雷閃電呀！入室內先！']
          : ['落雨啦！快啲去有蓋走廊避雨！', '好彩有有蓋走廊！', '嘩落微雨呀，入去避雨先！'];
      let quoteCount = 0;

      for (let i = 0; i < this.students.length; i++) {
        const s = this.students[i];
        if (!s || !s.active || !s.root.visible) continue;
        const p = s.root.position;
        const isOutdoorGF =
          p.y < 2.2 && ((p.x > 14.5 && p.z > -6.0) || p.z > 27.0 || s.state === 'STATE_FOOTBALL');
        if (isOutdoorGF) {
          const r = shelterRoutes[i % shelterRoutes.length];
          s.state = 'STATE_PATROL';
          s.speed = weatherId === 'STORM' ? 2.9 : 2.65;
          s.route = r;
          s.routeIdx = 0;
          s.currentNodeId = r[0];
          s.targetNodeId = r[0];
          s.pauseTimer = 0;
          s.activityDesc =
            weatherId === 'STORM' ? '行雷閃電，正快步跑進有蓋走廊避雨' : '落微雨，正快步跑往有蓋走廊避雨';
          if (quoteCount < 4) {
            this._say(s, quotes[quoteCount % quotes.length], 5.2);
            quoteCount += 1;
          }
        }
      }
    } else {
      if (wasSheltering) {
        this.setSchedulePeriod(this.currentPeriod);
      }
      if (weatherId === 'RAINBOW' || weatherId === 'SNOW') {
        const line =
          weatherId === 'RAINBOW' ? '嘩！天空有彩虹呀！' : '冬天落雪好靚呀！記得著多件衫！';
        let shown = 0;
        for (const s of this.students) {
          if (!s || !s.active || !s.root.visible) continue;
          if (shown < 3) {
            this._say(s, line, 5.0);
            shown += 1;
          }
        }
      }
    }
  }

  disperseFromAssembly() {
    const returnRoutes = [
      ['gf_track_w', 'gf_spine_mid', 'gf_spine_s', 'gf_lobby', 'gf_stair_bot', 'f1_stair_top', 'f1_lobby'],
      ['gf_track_s', 'gf_track_w', 'gf_spine_mid', 'gf_spine_s', 'gf_lobby', 'gf_stair_bot', 'f1_stair_top'],
    ];
    for (let i = 0; i < this.students.length; i++) {
      const s = this.students[i];
      if (!s || !s.active) continue;
      const r = returnRoutes[i % returnRoutes.length];
      s.poseFrozen = false;
      s.vignetteLocked = false;
      s.dialoguePaused = false;
      s.state = 'STATE_PATROL';
      s.speed = 1.65;
      s.route = r;
      s.routeIdx = 0;
      s.currentNodeId = r[0];
      s.targetNodeId = r[0];
      s.pauseTimer = (i % 4) * 0.25;
      s.activityDesc = '升旗禮成，正有序返回一樓課室上課';
    }
  }

  setSeason(seasonId) {
    const seasonLines = {
      SPRING: '春天啲花開得好靚呀！',
      AUTUMN: '秋天吹風好舒服呀！',
      WINTER: '冬天好清涼呀！記得著多件衫！',
    };
    const line = seasonLines[seasonId];
    if (!line) return;
    let shown = 0;
    for (const s of this.students) {
      if (!s || !s.active || !s.root.visible) continue;
      if (shown < 2) {
        this._say(s, line, 4.8);
        shown += 1;
      }
    }
  }
}
