import * as THREE from 'three';
import { CAMPUS_DIMS, CLASSROOM_SPECS } from './campusConfig.js';
import { getSeatedGradeScale, getClassroomStudentBuild } from './heightScale.js';

/**
 * High-Performance 6-Classroom System (Grade 1 - Grade 6)
 * - 6 independent classrooms (8.5m x 7.5m x 3.8m) with open 1.6m doors & viewing windows
 * - 192 desk & chair sets (4 double-desk pairs x 4 rows per room) rendered via THREE.InstancedMesh
 * - 192 seated students (exact 16 boys + 16 girls per room, Grade 1 -> Grade 6 height scaling)
 *   rendered via shared THREE.InstancedMesh with 15m proximity LOD animation
 */

function makeBox(w, h, d, mat, x, y, z, cast = true, receive = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/** Crisp 3D Doorplate Sign Texture (e.g. "Grade 1" / "小一 · 32人") */
function createDoorplateTexture(gradeNum) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#1e3a6d';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#e5b949';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 80px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`Grade ${gradeNum}`, 256, 78);

  ctx.fillStyle = '#ffd970';
  ctx.font = '700 34px "Microsoft JhengHei", sans-serif';
  ctx.fillText(`小${['一', '二', '三', '四', '五', '六'][gradeNum - 1]}課室 · 32 人`, 256, 142);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Interactive Electronic Whiteboard Texture */
function createWhiteboardTexture(gradeNum) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f4f7fa';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#234e94';
  ctx.fillRect(0, 0, 512, 46);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px "Microsoft JhengHei", sans-serif';
  ctx.fillText(`Grade ${gradeNum} · 今日課堂目標`, 20, 31);

  ctx.fillStyle = '#243652';
  ctx.font = '600 22px "Microsoft JhengHei", sans-serif';
  ctx.fillText('1. 互動電子白板探究活動', 28, 96);
  ctx.fillText('2. 小組協作討論與分享', 28, 138);
  ctx.fillText('3. 課堂練習與總結', 28, 180);

  // Small colorful diagram on right
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(350, 82, 120, 18);
  ctx.fillStyle = '#10b981';
  ctx.fillRect(350, 114, 92, 18);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(350, 146, 108, 18);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Colorful Classroom Bulletin Board Texture */
function createBulletinTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#c89b62'; // Cork board
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#7c5832';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 502, 182);

  const papers = [
    [28, 26, 86, 68, '#fff7d6'],
    [130, 22, 92, 74, '#e0f2fe'],
    [240, 30, 88, 66, '#fce7f3'],
    [346, 24, 130, 72, '#dcfce7'],
    [40, 108, 110, 62, '#ede9fe'],
    [172, 106, 105, 64, '#ffedd5'],
    [298, 108, 96, 62, '#fef9c3'],
    [412, 108, 74, 62, '#dbeafe'],
  ];
  for (const [x, y, w, h, col] of papers) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#d94848';
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 6, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Compute the 32 seat coordinates inside a classroom (8.5m wide x 7.5m deep):
 * 4 double-desk pairs across X (center-to-center 2.10m, 1.10m pair width -> 1.00m net aisle >= 0.95m!)
 * x 4 horizontal rows along Z (front 2.0m teaching zone)
 */
export function getClassroomSeatLayout(room) {
  const seats = [];
  const pairCentersX = [-3.15, -1.05, 1.05, 3.15];
  const halfPairOffset = 0.28; // two 0.55m desks side-by-side (1.10m pair -> 1.00m aisle)
  const rowZOffsets = [-1.45, -0.32, 0.81, 1.94];

  let idx = 0;
  for (let r = 0; r < 4; r++) {
    for (let p = 0; p < 4; p++) {
      for (let side = 0; side < 2; side++) {
        const localX = pairCentersX[p] + (side === 0 ? -halfPairOffset : halfPairOffset);
        const localZ = rowZOffsets[r];
        // Strict 16 boys + 16 girls alternating boy/girl desk pairs!
        const isGirl = (r + p + side) % 2 === 1;
        seats.push({
          seatIndex: idx++,
          row: r,
          pair: p,
          x: room.centerX + localX,
          z: room.centerZ + localZ,
          isGirl,
        });
      }
    }
  }
  return seats;
}

/**
 * Build all 6 Grade 1 - Grade 6 Classrooms on 1/F with InstancedMesh rendering & 15m LOD animation
 */
export async function buildGradeClassrooms(f1Group, mats, modelLoader, walkableMeshes) {
  const Y = CAMPUS_DIMS.f1Y; // 4.2m
  const H = CAMPUS_DIMS.f1CeilingH; // 3.8m
  const slabT = 0.28;

  const classroomsGroup = new THREE.Group();
  classroomsGroup.name = 'Grade1_to_Grade6_Classrooms';
  f1Group.add(classroomsGroup);

  const bulletinMat = new THREE.MeshStandardMaterial({
    map: createBulletinTexture(),
    roughness: 0.78,
  });
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff8ea,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const mapleDeskMat = new THREE.MeshStandardMaterial({ color: 0xd9b382, roughness: 0.56, metalness: 0.04 });
  const deskFrameMat = new THREE.MeshStandardMaterial({ color: 0x7b828a, roughness: 0.44, metalness: 0.65 });
  const chairBlueMat = new THREE.MeshStandardMaterial({ color: 0x2d62a3, roughness: 0.52, metalness: 0.08 });
  const lockerMat = new THREE.MeshStandardMaterial({ color: 0xc9d1da, roughness: 0.55, metalness: 0.25 });

  // =========================================================================
  // 1. CLASSROOM ARCHITECTURE SHELLS (6 rooms x 8.5m x 7.5m x 3.8m)
  // =========================================================================
  const totalW = CLASSROOM_SPECS.length * 8.5; // 51.0m
  const blockCenterX = (CLASSROOM_SPECS[0].minX + CLASSROOM_SPECS[CLASSROOM_SPECS.length - 1].maxX) / 2;
  const blockCenterZ = CLASSROOM_SPECS[0].centerZ;

  // Continuous walkable classroom floor slab
  const floorSlab = makeBox(totalW, slabT, 7.6, mats.terraceTile, blockCenterX, Y - slabT / 2, blockCenterZ, true, true);
  floorSlab.userData.walkableFloor = '1F';
  classroomsGroup.add(floorSlab);
  walkableMeshes.push(floorSlab);

  // North exterior wall (front teaching wall of all 6 rooms)
  classroomsGroup.add(makeBox(totalW, H, 0.28, mats.whiteStucco, blockCenterX, Y + H / 2, -17.5));

  // Shared vertical divider walls between rooms (7 walls total)
  for (let i = 0; i <= CLASSROOM_SPECS.length; i++) {
    const wx = CLASSROOM_SPECS[0].minX + i * 8.5;
    classroomsGroup.add(makeBox(0.24, H, 7.5, mats.whiteStucco, wx, Y + H / 2, blockCenterZ));
  }

  // Per-room South corridor wall (1.6m open door + half-height wall + clear viewing glass + 3D doorplate),
  // Interactive Whiteboard, Teacher Podium & Chair, Back Lockers & Bulletin Board
  const allSeats = [];
  const interactiveSeats = [];
  for (const room of CLASSROOM_SPECS) {
    const zSouth = room.maxZ; // -10.0

    // Open Doorway on West-South side: [room.minX + 0.35 .. room.minX + 1.95] -> 1.6m wide!
    const doorRightX = room.minX + 2.05;
    const solidSpanW = room.maxX - doorRightX;
    const solidCenterX = doorRightX + solidSpanW / 2;

    // Door frame lintel above 1.6m open door (Y = 2.35..3.8)
    classroomsGroup.add(makeBox(2.05, H - 2.35, 0.24, mats.whiteStucco, room.minX + 1.02, Y + 2.35 + (H - 2.35) / 2, zSouth));
    // Open door leaf swung inward against West divider wall
    classroomsGroup.add(makeBox(0.08, 2.25, 1.35, mats.warmWood, room.minX + 0.22, Y + 1.13, zSouth - 0.72));

    // 3D Doorplate Sign above open classroom door facing South corridor ("Grade 1" .. "Grade 6")
    const signBox = makeBox(1.45, 0.54, 0.08, mats.darkMetal, room.minX + 1.15, Y + 2.75, zSouth + 0.14, false, false);
    classroomsGroup.add(signBox);
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(1.38, 0.48),
      new THREE.MeshStandardMaterial({ map: createDoorplateTexture(room.grade), roughness: 0.4 })
    );
    signFace.position.set(room.minX + 1.15, Y + 2.75, zSouth + 0.19);
    classroomsGroup.add(signFace);

    // Corridor viewing wall: low concrete wall (0..1.05m) + large clear glass window (1.05..2.9m) + top lintel
    classroomsGroup.add(makeBox(solidSpanW, 1.05, 0.24, mats.whiteStucco, solidCenterX, Y + 0.525, zSouth));
    classroomsGroup.add(makeBox(solidSpanW, 0.9, 0.24, mats.whiteStucco, solidCenterX, Y + 3.35, zSouth));
    classroomsGroup.add(makeBox(solidSpanW - 0.1, 1.85, 0.06, mats.clearCurtainGlass, solidCenterX, Y + 1.98, zSouth, false, false));

    // Front Teaching Zone (North wall Z = -17.32): Interactive Electronic Whiteboard + Teacher Podium & Chair
    classroomsGroup.add(makeBox(3.6, 1.45, 0.1, mats.darkMetal, room.centerX, Y + 1.75, -17.32, false, false));
    const wbFace = new THREE.Mesh(
      new THREE.PlaneGeometry(3.42, 1.3),
      new THREE.MeshStandardMaterial({ map: createWhiteboardTexture(room.grade), roughness: 0.35 })
    );
    wbFace.position.set(room.centerX, Y + 1.75, -17.26);
    classroomsGroup.add(wbFace);

    // Teacher podium & chair in front-left corner
    classroomsGroup.add(makeBox(1.35, 0.82, 0.65, mats.warmWood, room.centerX - 2.4, Y + 0.41, -16.45));
    classroomsGroup.add(makeBox(0.48, 0.48, 0.48, chairBlueMat, room.centerX - 2.4, Y + 0.24, -17.0));

    // Back Student Lockers (low 0.95m along South wall inside classroom, below viewing window!)
    classroomsGroup.add(makeBox(solidSpanW - 0.5, 0.92, 0.42, lockerMat, solidCenterX, Y + 0.46, zSouth - 0.34));
    // Colorful Bulletin Board on East divider wall
    const bBoard = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.35), bulletinMat);
    bBoard.rotation.y = -Math.PI / 2;
    bBoard.position.set(room.maxX - 0.14, Y + 1.75, room.centerZ);
    classroomsGroup.add(bBoard);

    // Collect 32 seats for this classroom (reserve 2 aisle-side seats as permanently empty for the player!)
    const hScaleRoom = 0.88 + (room.grade - 1) * 0.035;
    const seatSurfaceWorldY = Number((Y + 0.39 * hScaleRoom).toFixed(3));
    const roomSeats = getClassroomSeatLayout(room);
    for (const s of roomSeats) {
      const isReservedA = s.row === 3 && s.pair === 0 && s.seatIndex % 2 === 1; // Back-left aisle right inside doorway!
      const isReservedB = s.row === 0 && s.pair === 1 && s.seatIndex % 2 === 1; // Front-center aisle near whiteboard!
      const reservedEmpty = isReservedA || isReservedB;
      allSeats.push({ ...s, grade: room.grade, heightScale: room.heightScale, reservedEmpty });
      if (reservedEmpty) {
        interactiveSeats.push({
          id: `g${room.grade}-chair-${isReservedA ? 'a' : 'b'}`,
          x: Number(s.x.toFixed(3)),
          y: seatSurfaceWorldY,
          floorY: Y,
          z: Number((s.z + 0.38).toFixed(3)),
          facingYaw: Math.PI, // Facing North (-Z) whiteboard
          floor: '1F',
          type: 'classroom_chair',
          label: `Grade ${room.grade} 課室空位`,
          grade: room.grade,
        });
      }
    }

    // Also register the Teacher Podium Chair (facing South toward students)
    interactiveSeats.push({
      id: `g${room.grade}-teacher-chair`,
      x: Number((room.centerX - 2.4).toFixed(3)),
      y: Number((Y + 0.48).toFixed(3)),
      floorY: Y,
      z: -17.0,
      facingYaw: 0, // Facing South (+Z) toward students
      floor: '1F',
      type: 'teacher_chair',
      label: `Grade ${room.grade} 講台老師椅`,
      grade: room.grade,
    });
  }

  // Optional showcase Meshy AI desk_set.glb check (only used for instancing if lightweight; otherwise crisp PBR InstancedMesh)
  let externalDeskMesh = null;
  const probe = await modelLoader.loadOrFallback('student_desk_set', () => null);
  if (probe.isExternal && probe.object) {
    let triCount = 0;
    let firstMesh = null;
    probe.object.traverse((c) => {
      if (c.isMesh && c.geometry) {
        const count = c.geometry.index ? c.geometry.index.count / 3 : c.geometry.attributes.position.count / 3;
        triCount += count;
        if (!firstMesh) firstMesh = c;
      }
    });
    if (firstMesh && triCount <= 4500) {
      externalDeskMesh = firstMesh;
    }
  }

  // =========================================================================
  // 2. INSTANCED MESHES FOR ALL 192 DESKS, 192 CHAIRS, BOOKS & CEILING LEDS
  // =========================================================================
  const TOTAL = allSeats.length; // 192
  const dummy = new THREE.Object3D();

  // Ceiling LED Light Strips (4 strips per room = 24 instances -> 1 Draw Call)
  const instLED = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.06, 0.18), ledStripMat, CLASSROOM_SPECS.length * 4);
  let ledIdx = 0;
  for (const room of CLASSROOM_SPECS) {
    for (const lx of [-2.0, 2.0]) {
      for (const lz of [-1.6, 1.5]) {
        dummy.position.set(room.centerX + lx, Y + H - 0.12, room.centerZ + lz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instLED.setMatrixAt(ledIdx++, dummy.matrix);
      }
    }
  }
  instLED.instanceMatrix.needsUpdate = true;
  instLED.castShadow = false;
  instLED.receiveShadow = false;
  classroomsGroup.add(instLED);

  if (externalDeskMesh) {
    const instExtDesk = new THREE.InstancedMesh(externalDeskMesh.geometry, externalDeskMesh.material, TOTAL);
    instExtDesk.castShadow = false; // Performance: disable shadow casting on 192 instanced desks
    instExtDesk.receiveShadow = true;
    allSeats.forEach((s, i) => {
      dummy.position.set(s.x, Y, s.z);
      dummy.rotation.set(0, Math.PI, 0);
      dummy.scale.setScalar(0.85);
      dummy.updateMatrix();
      instExtDesk.setMatrixAt(i, dummy.matrix);
    });
    instExtDesk.instanceMatrix.needsUpdate = true;
    classroomsGroup.add(instExtDesk);
  } else {
    // High-detail low-poly PBR Instanced Desks & Ergonomic Chairs (only 6 Draw Calls for ALL 192 sets!)
    const instDeskTop = new THREE.InstancedMesh(new THREE.BoxGeometry(0.54, 0.035, 0.42), mapleDeskMat, TOTAL);
    const instDeskDrawer = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.11, 0.34), deskFrameMat, TOTAL);
    const instDeskLegs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.50, 0.66, 0.36), deskFrameMat, TOTAL);
    const instChairSeat = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.04, 0.34), chairBlueMat, TOTAL);
    const instChairBack = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.34, 0.04), chairBlueMat, TOTAL);
    const instDeskBook = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.20, 0.025, 0.15),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
      TOTAL
    );

    const bookPalette = [0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xec4899];
    const tmpColor = new THREE.Color();

    allSeats.forEach((s, i) => {
      const hScale = 0.88 + (s.grade - 1) * 0.035; // Slight desk height progression G1->G6
      const deskH = 0.68 * hScale;

      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, hScale, 1);

      // Desk top
      dummy.position.set(s.x, Y + deskH, s.z);
      dummy.updateMatrix();
      instDeskTop.setMatrixAt(i, dummy.matrix);

      // Under-desk book shelf/drawer
      dummy.position.set(s.x, Y + deskH - 0.1, s.z);
      dummy.updateMatrix();
      instDeskDrawer.setMatrixAt(i, dummy.matrix);

      // Metal legs frame
      dummy.position.set(s.x, Y + deskH / 2, s.z);
      dummy.scale.set(0.14, hScale, 0.92);
      dummy.updateMatrix();
      instDeskLegs.setMatrixAt(i, dummy.matrix);

      // Ergonomic chair positioned cleanly behind desk (+Z = +0.38, facing North -Z toward whiteboard)
      const chairZ = s.z + 0.38;
      const seatH = 0.39 * hScale;
      dummy.scale.set(1, 1, 1);
      dummy.position.set(s.x, Y + seatH, chairZ);
      dummy.updateMatrix();
      instChairSeat.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.x, Y + seatH + 0.19, chairZ + 0.17);
      dummy.updateMatrix();
      instChairBack.setMatrixAt(i, dummy.matrix);

      // Random textbook / pencil case on desktop
      dummy.position.set(s.x + ((i % 3) - 1) * 0.1, Y + deskH + 0.03, s.z - 0.03);
      dummy.rotation.set(0, ((i * 37) % 10 - 5) * 0.05, 0);
      dummy.updateMatrix();
      instDeskBook.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(bookPalette[i % bookPalette.length]);
      instDeskBook.setColorAt(i, tmpColor);
    });

    for (const im of [instDeskTop, instDeskDrawer, instDeskLegs, instChairSeat, instChairBack, instDeskBook]) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = false;
      im.receiveShadow = true;
      classroomsGroup.add(im);
    }
  }

  // =========================================================================
  // 3. INSTANCED MESHES FOR ALL 192 SEATED STUDENTS (Smooth Rounded Formal Uniforms!)
  // =========================================================================
  const jerseyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6, envMapIntensity: 0.8 }); // Crisp white formal shirt
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68, envMapIntensity: 0.78 }); // Per-instance navy trousers / tartan teal skirt
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.45, envMapIntensity: 0.8 }); // Black leather school shoes
  const skinBaseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, envMapIntensity: 0.8 });
  const hairBaseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76, envMapIntensity: 0.7 });
  const bagBaseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.64, envMapIntensity: 0.75 });

  const instTorso = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.135, 0.22, 5, 10), jerseyMat, TOTAL);
  const instShorts = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.13, 0.06, 4, 8), shortsMat, TOTAL);
  const instShoes = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.055, 0.11, 4, 8), shoeMat, TOTAL);
  const instHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 12, 10), skinBaseMat, TOTAL);
  const instBag = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.11, 0.12, 4, 8), bagBaseMat, TOTAL);

  const boyIndices = [];
  const girlIndices = [];
  allSeats.forEach((s, i) => (s.isGirl ? girlIndices.push(i) : boyIndices.push(i)));

  const instBoyHair = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.122, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairBaseMat,
    boyIndices.length
  );
  const instGirlHair = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.12, 0.145, 0.24, 8),
    hairBaseMat,
    girlIndices.length
  );
  const instGirlPony = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.055, 6, 6),
    hairBaseMat,
    girlIndices.length
  );

  const skinPalette = [0xf5cfb3, 0xeec2a2, 0xf8d7be, 0xe6b896];
  const hairPalette = [0x1b1714, 0x29201a, 0x36271d, 0x141210];
  const bagPalette = [0x2563eb, 0xdc2626, 0xea580c, 0x7c3aed, 0x059669, 0xdb2777, 0xca8a04];
  const cTmp = new THREE.Color();

  // Store per-student animation state for 15m proximity LOD updates
  const studentMeta = [];
  let bIdx = 0;
  let gIdx = 0;

  const writeStudentPose = (meta, bobY = 0, headPitch = 0, headYaw = 0) => {
    const { idx, x, z, sc, wf, df, seatY, isGirl, genderIdx } = meta;
    const headWf = 1 + (wf - 1) * 0.45;
    const headDf = 1 + (df - 1) * 0.45;

    // Seated shorts/hips anchored squarely onto chair seat surface with realistic X/Z build variation (0.88 - 1.12)
    dummy.position.set(x, seatY + 0.015 + 0.055 * sc, z + 0.38);
    dummy.rotation.set(0, Math.PI, 0);
    dummy.scale.set(sc * wf, sc, sc * df);
    dummy.updateMatrix();
    instShorts.setMatrixAt(idx, dummy.matrix);

    // Shoes: G6 rests solidly on floor under desk; G1 naturally sits slightly above floor matching shorter legs
    const shoeY = Y + 0.036 * sc + Math.max(0, (1.0 - sc) * 0.09);
    dummy.position.set(x, shoeY, z + 0.11);
    dummy.rotation.set(0, Math.PI, 0);
    dummy.scale.set(sc * wf, sc, sc * df);
    dummy.updateMatrix();
    instShoes.setMatrixAt(idx, dummy.matrix);

    // Torso centered at z + 0.40 (clear of desk back edge z+0.21 AND chair backrest z+0.53!)
    const torsoY = seatY + 0.28 * sc + bobY;
    dummy.position.set(x, torsoY, z + 0.40);
    dummy.rotation.set(headPitch * 0.3, Math.PI, 0);
    dummy.scale.set(sc * wf, sc, sc * df);
    dummy.updateMatrix();
    instTorso.setMatrixAt(idx, dummy.matrix);

    // Head facing North (-Z) toward interactive electronic whiteboard (gentle build proportion so faces stay natural)
    const headY = seatY + 0.53 * sc + bobY;
    dummy.position.set(x, headY, z + 0.38);
    dummy.rotation.set(headPitch, Math.PI + headYaw, 0);
    dummy.scale.set(sc * headWf, sc, sc * headDf);
    dummy.updateMatrix();
    instHead.setMatrixAt(idx, dummy.matrix);

    // Hair synced with head
    if (!isGirl) {
      dummy.position.set(x, headY + 0.015 * sc, z + 0.38);
      dummy.rotation.set(headPitch - 0.12, Math.PI + headYaw, 0);
      dummy.scale.set(sc * headWf, sc, sc * headDf);
      dummy.updateMatrix();
      instBoyHair.setMatrixAt(genderIdx, dummy.matrix);
    } else {
      dummy.position.set(x, headY - 0.02 * sc, z + 0.40);
      dummy.rotation.set(headPitch, Math.PI + headYaw, 0);
      dummy.scale.set(sc * headWf, sc, sc * headDf);
      dummy.updateMatrix();
      instGirlHair.setMatrixAt(genderIdx, dummy.matrix);

      // Ponytail at back of head (+Z since student faces -Z)
      dummy.position.set(x, headY + 0.01 * sc, z + 0.40 + 0.13 * sc * headDf);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sc * headWf, sc, sc * headDf);
      dummy.updateMatrix();
      instGirlPony.setMatrixAt(genderIdx, dummy.matrix);
    }

    // Colorful backpack hanging cleanly on the back of the chair backrest (z + 0.62)
    dummy.position.set(x, seatY + 0.15, z + 0.62);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0.95);
    dummy.updateMatrix();
    instBag.setMatrixAt(idx, dummy.matrix);
  };

  allSeats.forEach((s, i) => {
    const hScale = 0.88 + (s.grade - 1) * 0.035;
    const seatY = Y + 0.39 * hScale;
    const seatedScale = getSeatedGradeScale(s.grade); // Strict Grade 1 (0.86x) -> Grade 6 (1.10x) progression!
    const build = getClassroomStudentBuild(i + 1); // Natural slim/standard/chubby variation (0.88 - 1.12)
    const genderIdx = s.isGirl ? gIdx++ : bIdx++;
    const meta = {
      idx: i,
      grade: s.grade,
      x: s.x,
      z: s.z,
      sc: seatedScale,
      wf: build.widthFactor,
      df: build.depthFactor,
      seatY,
      isGirl: s.isGirl,
      reservedEmpty: !!s.reservedEmpty,
      genderIdx,
      phase: (i * 1.73) % (Math.PI * 2),
    };
    studentMeta.push(meta);
    writeStudentPose(meta, 0, 0.08, 0);

    cTmp.setHex(skinPalette[i % skinPalette.length]);
    instHead.setColorAt(i, cTmp);
    cTmp.setHex(s.isGirl ? 0x1e6b7b : 0x1c2b48); // Girl blue-green tartan skirt vs Boy dark navy trousers
    instShorts.setColorAt(i, cTmp);
    cTmp.setHex(bagPalette[(i * 3) % bagPalette.length]);
    instBag.setColorAt(i, cTmp);
    cTmp.setHex(hairPalette[(i * 5) % hairPalette.length]);
    if (!s.isGirl) {
      instBoyHair.setColorAt(genderIdx, cTmp);
    } else {
      instGirlHair.setColorAt(genderIdx, cTmp);
      instGirlPony.setColorAt(genderIdx, cTmp);
    }
  });

  const allStudentMeshes = [instTorso, instShorts, instShoes, instHead, instBag, instBoyHair, instGirlHair, instGirlPony];
  for (const im of allStudentMeshes) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = false;
    im.receiveShadow = true;
    classroomsGroup.add(im);
  }

  // Group studentMeta by grade for fast 15m proximity LOD updates
  const studentsByGrade = new Map();
  for (const room of CLASSROOM_SPECS) {
    studentsByGrade.set(
      room.grade,
      studentMeta.filter((m) => m.grade === room.grade)
    );
  }

  // 6 Standing Classroom Teachers at Front Podiums (upgraded to real cached .glb teachers via attachCachedTeacherGLBs!)
  const classroomTeachersGroup = new THREE.Group();
  classroomsGroup.add(classroomTeachersGroup);

  const attachCachedTeacherGLBs = (npcManager) => {
    while (classroomTeachersGroup.children.length > 0) {
      classroomTeachersGroup.remove(classroomTeachersGroup.children[0]);
    }
    for (const room of CLASSROOM_SPECS) {
      const cloned = npcManager?.cloneCachedRole?.('npc_teacher', 1.0);
      if (cloned) {
        cloned.position.set(room.centerX - 1.2, Y, -16.45);
        classroomTeachersGroup.add(cloned);
      }
    }
  };

  // Raised-arm InstancedMesh for occasional student hand-raising during CLASS!
  const instRaisedArm = new THREE.InstancedMesh(
    new THREE.CapsuleGeometry(0.032, 0.28, 4, 6),
    new THREE.MeshStandardMaterial({ color: 0xf4ccb0, roughness: 0.65, envMapIntensity: 0.8 }),
    TOTAL
  );
  instRaisedArm.castShadow = false;
  instRaisedArm.receiveShadow = true;
  classroomsGroup.add(instRaisedArm);

  let currentSchedulePeriod = 'CLASS';

  const setStudentVisibilityMatrix = (meta, bobY = 0, headPitch = 0, headYaw = 0, raiseHand = false) => {
    if (!meta.present) {
      // Scale to 0 to hide absent or reserved-empty-chair students cleanly (and hide backpack on reserved empty seats!)
      dummy.position.set(meta.x, Y - 5, meta.z);
      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      instShorts.setMatrixAt(meta.idx, dummy.matrix);
      instShoes.setMatrixAt(meta.idx, dummy.matrix);
      instTorso.setMatrixAt(meta.idx, dummy.matrix);
      instHead.setMatrixAt(meta.idx, dummy.matrix);
      instRaisedArm.setMatrixAt(meta.idx, dummy.matrix);
      if (meta.reservedEmpty) {
        instBag.setMatrixAt(meta.idx, dummy.matrix);
      }
      if (!meta.isGirl) {
        instBoyHair.setMatrixAt(meta.genderIdx, dummy.matrix);
      } else {
        instGirlHair.setMatrixAt(meta.genderIdx, dummy.matrix);
        instGirlPony.setMatrixAt(meta.genderIdx, dummy.matrix);
      }
      return;
    }

    writeStudentPose(meta, bobY, headPitch, headYaw);

    // Optional raised hand during CLASS (ask/answer teacher's question)
    if (raiseHand) {
      dummy.position.set(meta.x + 0.14 * meta.sc, meta.seatY + 0.56 * meta.sc + bobY, meta.z + 0.36);
      dummy.rotation.set(0, 0, -0.18);
      dummy.scale.setScalar(meta.sc);
      dummy.updateMatrix();
      instRaisedArm.setMatrixAt(meta.idx, dummy.matrix);
    } else {
      dummy.position.set(meta.x, Y - 5, meta.z);
      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      instRaisedArm.setMatrixAt(meta.idx, dummy.matrix);
    }
  };

  const setSchedulePeriod = (periodId) => {
    currentSchedulePeriod = periodId;
    classroomTeachersGroup.visible = periodId === 'CLASS';

    // Occupancy ratio: CLASS 100% (except 2 reserved empty player seats per room!), ASSEMBLY 0%, RECESS ~25%, MORNING ~35%, DISMISSAL ~20%
    for (const m of studentMeta) {
      if (m.reservedEmpty) {
        m.present = false;
      } else if (periodId === 'CLASS') {
        m.present = true;
      } else if (periodId === 'ASSEMBLY') {
        m.present = false;
      } else if (periodId === 'RECESS') {
        m.present = m.idx % 4 === 0; // 25% quiet readers stay in class
      } else if (periodId === 'MORNING') {
        m.present = m.idx % 3 === 0; // ~33% early arrivals
      } else {
        m.present = m.idx % 5 === 0; // 20% packing up
      }
      setStudentVisibilityMatrix(m, 0, 0.08, 0, false);
    }

    for (const im of [...allStudentMeshes, instRaisedArm]) {
      im.instanceMatrix.needsUpdate = true;
    }
  };

  // Initialize all students present by default (schedule manager will sync immediately on start)
  setSchedulePeriod('CLASS');

  // Per-frame 15m Proximity LOD Animation Update
  const update = (playerPos, elapsed) => {
    if (!playerPos || playerPos.y < 2.2) return; // Skip when player is down on G/F
    let anyUpdated = false;
    let boyUpdated = false;
    let girlUpdated = false;

    for (const room of CLASSROOM_SPECS) {
      const dist = Math.hypot(playerPos.x - room.centerX, playerPos.z - room.centerZ);
      if (dist > 15.0) continue; // LOD cutoff: skip classrooms > 15m away

      const list = studentsByGrade.get(room.grade);
      for (const m of list) {
        if (!m.present) continue;
        const bobY = Math.sin(elapsed * 2.1 + m.phase) * 0.008;
        const headPitch = 0.1 + Math.max(0, Math.sin(elapsed * 0.85 + m.phase)) * 0.22;
        const headYaw = Math.sin(elapsed * 0.55 + m.phase * 1.7) * 0.16;
        // Occasional student hand-raising during CLASS!
        const raiseHand =
          currentSchedulePeriod === 'CLASS' &&
          m.idx % 7 === 0 &&
          Math.sin(elapsed * 0.6 + m.phase) > 0.55;
        setStudentVisibilityMatrix(m, bobY, headPitch, headYaw, raiseHand);
        if (m.isGirl) girlUpdated = true;
        else boyUpdated = true;
      }
      anyUpdated = true;
    }

    if (anyUpdated) {
      instTorso.instanceMatrix.needsUpdate = true;
      instHead.instanceMatrix.needsUpdate = true;
      instRaisedArm.instanceMatrix.needsUpdate = true;
      if (boyUpdated) instBoyHair.instanceMatrix.needsUpdate = true;
      if (girlUpdated) {
        instGirlHair.instanceMatrix.needsUpdate = true;
        instGirlPony.instanceMatrix.needsUpdate = true;
      }
    }
  };

  // Strict programmatic assertions verifying all 6 classrooms (32 desks, 16 boys, 16 girls, alternating pairs, increasing height)
  const tableRows = [];
  let prevScale = 0;
  for (const r of CLASSROOM_SPECS) {
    const list = studentsByGrade.get(r.grade);
    const boys = list.filter((m) => !m.isGirl).length;
    const girls = list.filter((m) => m.isGirl).length;
    let alternatingOK = true;
    for (let k = 0; k < list.length; k += 2) {
      if (list[k].isGirl === list[k + 1].isGirl) alternatingOK = false;
    }

    console.assert(list.length === 32, `[驗收失敗] ${r.name} 書桌椅數應為 32，實際為 ${list.length}`);
    console.assert(boys === 16, `[驗收失敗] ${r.name} 男生數應為 16，實際為 ${boys}`);
    console.assert(girls === 16, `[驗收失敗] ${r.name} 女生數應為 16，實際為 ${girls}`);
    console.assert(alternatingOK, `[驗收失敗] ${r.name} 未達男女同桌平均交錯分佈`);
    console.assert(r.heightScale > prevScale, `[驗收失敗] ${r.name} 身高比例未隨年級遞增`);
    prevScale = r.heightScale;

    tableRows.push({
      班別: r.name,
      書桌椅套數: list.length,
      男生人數: boys,
      女生人數: girls,
      男女排列方式: alternatingOK ? '男女同桌交錯配對 (✓)' : '分佈異常 (✗)',
      身高縮放比例: `${r.heightScale.toFixed(3)} (${r.heightMeters.toFixed(2)}m)`,
    });
  }

  const stats = {
    classrooms: CLASSROOM_SPECS.length,
    totalDesks: TOTAL,
    totalStudents: TOTAL,
    boys: boyIndices.length,
    girls: girlIndices.length,
    tableRows,
  };

  return { classroomsGroup, update, setSchedulePeriod, attachCachedTeacherGLBs, stats, interactiveSeats };
}
