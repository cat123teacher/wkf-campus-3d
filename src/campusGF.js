import * as THREE from 'three';
import { CAMPUS_DIMS, GRAND_STAIR } from './campusConfig.js';
import { createArtBannerTexture } from './materials.js';
import { PROP_PLACEMENTS } from './modelLoader.js';
import { getContactShadowTexture } from './textures.js';

function makeBox(w, h, d, mat, x, y, z, cast = true, receive = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/**
 * Procedural Fallback: Orange-Wood Glass Trophy Display Cabinet
 */
function createProceduralTrophyCabinet(mats) {
  const g = new THREE.Group();
  g.add(makeBox(3.6, 2.7, 0.75, mats.orangeWood, 0, 1.35, 0));
  g.add(makeBox(3.32, 2.38, 0.08, mats.darkMetal, 0, 1.38, 0.34, false, true));
  for (let row = 0; row < 3; row++) {
    const sy = 0.65 + row * 0.68;
    g.add(makeBox(3.3, 0.05, 0.52, mats.warmWood, 0, sy, 0.12, false, true));
    for (let col = -3; col <= 3; col++) {
      const tx = col * 0.44;
      const cupH = 0.24 + ((Math.abs(col) + row) % 3) * 0.06;
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.04, cupH, 10),
        (col + row) % 2 === 0 ? mats.goldTrophy : mats.stainlessSteel
      );
      cup.position.set(tx, sy + 0.1 + cupH / 2, 0.18);
      g.add(cup);
    }
  }
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(3.32, 2.38), mats.clearCurtainGlass);
  glass.position.set(0, 1.38, 0.385);
  g.add(glass);
  // Lightweight soft contact shadow under every tree canopy (zero dynamic shadow cost!)
  const treeShadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.75 * scale, 14),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  treeShadow.rotation.x = -Math.PI / 2;
  treeShadow.position.y = 0.04;
  g.add(treeShadow);

  return g;
}

/**
 * Procedural Fallback: Soccer Goal
 */
function createProceduralSoccerGoal(mats) {
  const g = new THREE.Group();
  const w = 3.4;
  const h = 2.15;
  const d = 1.15;
  const postGeo = new THREE.CylinderGeometry(0.055, 0.055, h, 12);
  const leftPost = new THREE.Mesh(postGeo, mats.whitePaintMetal);
  leftPost.position.set(-w / 2, h / 2, 0);
  leftPost.castShadow = true;
  g.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, mats.whitePaintMetal);
  rightPost.position.set(w / 2, h / 2, 0);
  rightPost.castShadow = true;
  g.add(rightPost);

  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, w + 0.1, 12), mats.whitePaintMetal);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, h, 0);
  crossbar.castShadow = true;
  g.add(crossbar);

  const netMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.35,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(w, h), netMat);
  backNet.position.set(0, h / 2, -d);
  g.add(backNet);
  // Lightweight soft contact shadow under every tree canopy (zero dynamic shadow cost!)
  const treeShadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.75 * scale, 14),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  treeShadow.rotation.x = -Math.PI / 2;
  treeShadow.position.y = 0.04;
  g.add(treeShadow);

  return g;
}

/**
 * Subtropical Multi-Layered Hong Kong Campus Tree (organic deep-green foliage cluster)
 */
export function createCampusTree(mats, scale = 1.0) {
  const g = new THREE.Group();
  const trunkH = 2.4 * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.28 * scale, trunkH, 7),
    mats.treeBark
  );
  trunk.position.y = trunkH / 2;
  trunk.castShadow = false;
  trunk.receiveShadow = true;
  g.add(trunk);

  const puffs = [
    [0, trunkH + 1.05 * scale, 0, 1.55 * scale, 1.15 * scale, mats.foliageDark],
    [0.95 * scale, trunkH + 0.72 * scale, 0.65 * scale, 1.2 * scale, 0.9 * scale, mats.foliageGreen],
    [-0.9 * scale, trunkH + 0.85 * scale, -0.55 * scale, 1.25 * scale, 0.95 * scale, mats.foliageGreen],
    [0.55 * scale, trunkH + 1.55 * scale, -0.65 * scale, 1.1 * scale, 0.85 * scale, mats.foliageLight],
    [-0.5 * scale, trunkH + 1.65 * scale, 0.6 * scale, 1.05 * scale, 0.85 * scale, mats.foliageLight],
    [0.1 * scale, trunkH + 2.05 * scale, 0.05 * scale, 0.95 * scale, 0.75 * scale, mats.foliageGreen],
  ];
  for (const [x, y, z, rx, ry, mat] of puffs) {
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), mat);
    crown.scale.set(rx, ry, rx * 0.92);
    crown.position.set(x, y, z);
    crown.rotation.set(x * 0.4, y * 0.7, z * 0.3);
    crown.castShadow = false; // Contact shadow disc underneath handles tree grounding with 0 shadow-pass cost!
    crown.receiveShadow = true;
    g.add(crown);
  }
  // Lightweight soft contact shadow under every tree canopy (zero dynamic shadow cost!)
  const treeShadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.75 * scale, 14),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  treeShadow.rotation.x = -Math.PI / 2;
  treeShadow.position.y = 0.04;
  g.add(treeShadow);

  return g;
}

/**
 * Reusable Detailed Architectural Roof:
 * Recessed waterproof grey-taupe deck + 0.85m parapet walls with coping caps +
 * HVAC chiller units, water tanks & optional protruding concrete lift/stair core towers.
 */
export function addDetailedRoof(parent, mats, x, yTop, z, w, d, opts = {}) {
  const parapetH = opts.parapetH ?? 0.85;
  const parapetT = 0.36;
  const g = new THREE.Group();
  g.position.set(x, yTop, z);

  g.add(makeBox(w - parapetT * 2, 0.14, d - parapetT * 2, mats.roofWaterproof, 0, 0.07, 0, false, true));

  const addParapet = (pw, pd, px, pz) => {
    g.add(makeBox(pw, parapetH, pd, mats.whiteStucco, px, parapetH / 2, pz));
    g.add(makeBox(pw + 0.06, 0.1, pd + 0.06, mats.parapetCap, px, parapetH + 0.04, pz, false, true));
  };
  addParapet(w, parapetT, 0, -d / 2 + parapetT / 2);
  addParapet(w, parapetT, 0, d / 2 - parapetT / 2);
  addParapet(parapetT, d - parapetT * 2, -w / 2 + parapetT / 2, 0);
  addParapet(parapetT, d - parapetT * 2, w / 2 - parapetT / 2, 0);

  if (opts.hvac !== false && w >= 7 && d >= 7) {
    const hvacCount = Math.min(3, Math.max(1, Math.floor(Math.max(w, d) / 12)));
    for (let i = 0; i < hvacCount; i++) {
      const alongX = w >= d;
      const offset = (i - (hvacCount - 1) / 2) * (alongX ? w * 0.26 : d * 0.26);
      const hx = alongX ? offset : -w * 0.12;
      const hz = alongX ? -d * 0.1 : offset;
      g.add(makeBox(2.4, 1.15, 1.5, mats.hvacMetal, hx, 0.68, hz));
      g.add(makeBox(1.8, 0.08, 1.0, mats.darkMetal, hx, 1.28, hz, false, false));
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.5, 16), mats.stainlessSteel);
    tank.position.set(w * 0.25, 0.85, d * 0.15);
    tank.castShadow = true;
    g.add(tank);
  }

  if (opts.stairTower) {
    const tw = Math.min(5.2, w * 0.48);
    const td = Math.min(5.2, d * 0.48);
    const th = opts.towerHeight ?? 3.4;
    const tx = (opts.towerOffsetX ?? 0) * (w / 2 - tw / 2 - 0.6);
    const tz = (opts.towerOffsetZ ?? 0) * (d / 2 - td / 2 - 0.6);
    g.add(makeBox(tw, th, td, mats.whiteStucco, tx, th / 2, tz));
    g.add(makeBox(tw - 0.4, 0.12, td - 0.4, mats.roofWaterproof, tx, th + 0.06, tz, false, true));
    g.add(makeBox(tw + 0.1, 0.32, td + 0.1, mats.parapetCap, tx, th + 0.14, tz, false, true));
  }

  parent.add(g);
}

/**
 * High-Detail Multi-Story Architectural Wing Builder:
 * 3D recessed dark blue-grey reflective glass bands, horizontal white concrete sunshades,
 * vertical structural piers, and detailed waterproof parapet roofs.
 */
export function buildArchitecturalWing(
  parent,
  mats,
  { w, h, d, cx, yBase, cz, numFloors, baysX, baysZ, towerOffsetX = -1, towerOffsetZ = -1 }
) {
  const g = new THREE.Group();
  g.position.set(cx, yBase, cz);

  g.add(makeBox(w - 0.7, h - 0.2, d - 0.7, mats.architecturalGlass, 0, h / 2, 0, true, true));

  const floorH = h / numFloors;
  for (let f = 0; f <= numFloors; f++) {
    const fy = f * floorH;
    if (f < numFloors) {
      g.add(makeBox(w - 0.1, 1.05, d - 0.1, mats.whiteStucco, 0, fy + 0.52, 0));
    }
    g.add(makeBox(w + 0.28, 0.24, d + 0.28, mats.whiteStucco, 0, fy + 0.08, 0));
  }

  for (let i = 0; i <= baysX; i++) {
    const px = -w / 2 + (i / baysX) * w;
    g.add(makeBox(0.62, h, 0.52, mats.whiteStucco, px, h / 2, d / 2 - 0.18));
    g.add(makeBox(0.62, h, 0.52, mats.whiteStucco, px, h / 2, -d / 2 + 0.18));
  }

  for (let j = 1; j < baysZ; j++) {
    const pz = -d / 2 + (j / baysZ) * d;
    g.add(makeBox(0.52, h, 0.62, mats.whiteStucco, w / 2 - 0.18, h / 2, pz));
    g.add(makeBox(0.52, h, 0.62, mats.whiteStucco, -w / 2 + 0.18, h / 2, pz));
  }

  addDetailedRoof(g, mats, 0, h, 0, w, d, {
    parapetH: 0.9,
    hvac: true,
    stairTower: true,
    towerHeight: 3.4,
    towerOffsetX,
    towerOffsetZ,
  });

  parent.add(g);
}

/**
 * Helper: Build a flat ribbon mesh along a 3D CatmullRomCurve3 (for curved walkways & driveways)
 */
function buildCurvedRibbon(curve, halfWidth, yPos, mat, segments = 48) {
  const pts = curve.getSpacedPoints(segments);
  const positions = [];
  const indices = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const tan = curve.getTangentAt(i / segments).normalize();
    const nx = -tan.z;
    const nz = tan.x;
    positions.push(p.x - nx * halfWidth, yPos, p.z - nz * halfWidth);
    positions.push(p.x + nx * halfWidth, yPos, p.z + nz * halfWidth);
    if (i < pts.length - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build the complete v2 Ground Floor (G/F) + Upper 6-Story Architectural Shells
 * Strictly aligned with plan_gf_v2.jpg (NO basketball court, NO amphitheatre!)
 */
export async function buildCampusGF(mats, modelLoader) {
  const gfGroup = new THREE.Group();
  gfGroup.name = 'Campus_GF';

  const upperGroup = new THREE.Group();
  upperGroup.name = 'Campus_Upper_Shell';

  const walkableMeshes = [];

  // =========================================================================
  // 0. BASE CAMPUS FOOTPRINT (115m x 85m)
  // =========================================================================
  const baseSlab = makeBox(CAMPUS_DIMS.width, 0.14, CAMPUS_DIMS.depth, mats.concrete, 0, -0.07, 0, false, true);
  baseSlab.userData.walkableFloor = 'GF';
  gfGroup.add(baseSlab);
  walkableMeshes.push(baseSlab);

  // =========================================================================
  // 1. SOUTH-EAST ZONE: GREEN GRASS SOCCER PITCH & 3-LANE TRACK (貼近南面)
  // =========================================================================
  const pitchCX = 35.0;
  const pitchCZ = 17.0;

  // Grass surround under SE sports complex
  const seLawn = makeBox(38, 0.05, 48, mats.grassGround, pitchCX, 0.01, pitchCZ, false, true);
  seLawn.userData.walkableFloor = 'GF';
  gfGroup.add(seLawn);
  walkableMeshes.push(seLawn);

  // 3-Lane Brick-Red Running Track (total width 3.7m) wrapping the SE pitch
  const trackShape = new THREE.Shape();
  const outerR = 15.2;
  const straightHalf = 8.2;
  trackShape.absarc(0, straightHalf, outerR, 0, Math.PI, false);
  trackShape.absarc(0, -straightHalf, outerR, Math.PI, Math.PI * 2, false);
  trackShape.closePath();

  const innerHole = new THREE.Path();
  const innerR = outerR - 3.7;
  innerHole.absarc(0, straightHalf, innerR, 0, Math.PI, false);
  innerHole.absarc(0, -straightHalf, innerR, Math.PI, Math.PI * 2, false);
  innerHole.closePath();
  trackShape.holes.push(innerHole);

  const trackGeo = new THREE.ShapeGeometry(trackShape, 40);
  trackGeo.rotateX(-Math.PI / 2);
  const trackMesh = new THREE.Mesh(trackGeo, mats.runningTrack);
  trackMesh.position.set(pitchCX, 0.045, pitchCZ);
  trackMesh.receiveShadow = true;
  trackMesh.userData.walkableFloor = 'GF';
  gfGroup.add(trackMesh);
  walkableMeshes.push(trackMesh);

  // White lane divider lines on the 3-lane track
  for (const rOffset of [1.23, 2.46]) {
    const laneR = innerR + rOffset;
    const pts = [];
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI;
      pts.push(new THREE.Vector3(Math.cos(a) * laneR, 0.06, -straightHalf - Math.sin(a) * laneR));
    }
    for (let i = 0; i <= 32; i++) {
      const a = Math.PI + (i / 32) * Math.PI;
      pts.push(new THREE.Vector3(Math.cos(a) * laneR, 0.06, straightHalf - Math.sin(a) * laneR));
    }
    pts.push(pts[0].clone());
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0xeaece6 })
    );
    line.position.set(pitchCX, 0, pitchCZ);
    gfGroup.add(line);
  }

  // Striped Green Grass Soccer Pitch (20m E-W x 34m N-S, centered at X=35, Z=17)
  const pitchMesh = new THREE.Mesh(new THREE.PlaneGeometry(20, 34), mats.soccerPitch);
  pitchMesh.rotation.x = -Math.PI / 2;
  pitchMesh.position.set(pitchCX, 0.065, pitchCZ);
  pitchMesh.receiveShadow = true;
  pitchMesh.userData.walkableFloor = 'GF';
  gfGroup.add(pitchMesh);
  walkableMeshes.push(pitchMesh);

  // North & South Meshy AI Soccer Goals (read directly from PROP_PLACEMENTS.soccer_goal)
  for (const p of PROP_PLACEMENTS.soccer_goal) {
    const goal = await modelLoader.loadOrFallback('soccer_goal', () =>
      createProceduralSoccerGoal(mats)
    );
    goal.object.position.set(p.x, p.y, p.z);
    goal.object.rotation.y = p.rotationY;
    gfGroup.add(goal.object);
  }

  // West-side 4-Tier Concrete Spectator Stands & Rest Area (看台及休憩區, X: 13.5..17.2, Z: -3.5..+23.5)
  for (let tier = 0; tier < 4; tier++) {
    const tw = 0.85;
    const th = 0.45 * (tier + 1);
    gfGroup.add(makeBox(tw, th, 26, mats.concrete, 16.9 - tier * tw, th / 2, 10.0));
  }
  // Sun canopy over spectator stands
  gfGroup.add(makeBox(4.0, 0.14, 27, mats.whitePaintMetal, 15.6, 3.65, 10.0));
  for (let sz = -2; sz <= 22; sz += 6) {
    gfGroup.add(makeBox(0.14, 3.6, 0.14, mats.darkMetal, 13.9, 1.8, sz));
  }

  // 3.5m High Ball-Stop Wire Mesh Fence around East & South perimeter of SE soccer pitch
  const addFenceRun = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, 3.5), mats.wireFence);
    panel.position.set(cx, 1.75, cz);
    panel.rotation.y = angle + Math.PI / 2;
    gfGroup.add(panel);
    const posts = Math.max(2, Math.floor(len / 4));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      gfGroup.add(makeBox(0.08, 3.55, 0.08, mats.darkMetal, x1 + (x2 - x1) * t, 1.78, z1 + (z2 - z1) * t, false, false));
    }
  };
  addFenceRun(53.2, -5.5, 53.2, 40.5); // East
  addFenceRun(17.5, 40.5, 53.2, 40.5); // South

  // =========================================================================
  // 2. NORTH-EAST ZONE: 6-STORY TEACHING BLOCK, ATRIUM PLAZA & NORTH WING
  // =========================================================================
  // 2A. 6-Story Teaching Block G/F (aligned seamlessly under 1/F Grade 1-6: X:6.0..57.0, Z:-17.5..-10.0)
  gfGroup.add(makeBox(51.0, 4.2, 7.5, mats.whiteStucco, 31.5, 2.1, -13.75));
  // Recessed dark reflective glass windows facing South corridor & North atrium plaza
  for (let wx = 10; wx <= 53; wx += 4.8) {
    gfGroup.add(makeBox(3.4, 2.2, 0.22, mats.architecturalGlass, wx, 2.2, -9.98, false, false));
    gfGroup.add(makeBox(3.4, 2.2, 0.22, mats.architecturalGlass, wx, 2.2, -17.52, false, false));
  }
  // South-facing covered corridor overlooking SE Soccer Pitch (X:5.5..57.2, Z:-10.0..-6.6)
  const teachingCorrGF = makeBox(51.8, 0.06, 3.6, mats.terraceTile, 31.4, 0.03, -8.3, false, true);
  teachingCorrGF.userData.walkableFloor = 'GF';
  gfGroup.add(teachingCorrGF);
  walkableMeshes.push(teachingCorrGF);

  // Full 6-Story Teaching Block Upper Mass (Floors 2/F to 5/F, Y = 8.0m to 24.0m -> aligned over Grade 1-6!)
  buildArchitecturalWing(upperGroup, mats, {
    w: 51.4,
    h: 16.0,
    d: 8.2,
    cx: 31.5,
    yBase: 8.0,
    cz: -13.75,
    numFloors: 4,
    baysX: 10,
    baysZ: 2,
    towerOffsetX: 0.88,
    towerOffsetZ: 0,
  });

  // 2B. North-East Atrium Plaza & Glass Skylight Atrium (X:12..48, Z:-30.5..-18.0)
  const atriumPlaza = makeBox(36.5, 0.08, 13.0, mats.atriumTile, 30.0, 0.03, -24.25, false, true);
  atriumPlaza.userData.walkableFloor = 'GF';
  gfGroup.add(atriumPlaza);
  walkableMeshes.push(atriumPlaza);

  // Giant white columns with authentic HK school bright yellow foam safety pads + Velcro straps
  const addSafetyPaddedColumn = (cx, cz, totalH = 16.0, colR = 0.48) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(colR, colR + 0.02, totalH, 18), mats.whiteStucco);
    col.position.set(cx, totalH / 2, cz);
    col.castShadow = true;
    col.receiveShadow = true;
    gfGroup.add(col);

    // 2.0m bright yellow protective foam wrap
    const padR = colR + 0.095;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(padR, padR + 0.01, 2.0, 20), mats.yellowFoam);
    pad.position.set(cx, 1.04, cz);
    pad.castShadow = true;
    pad.receiveShadow = true;
    gfGroup.add(pad);

    // Subtle dark fastening straps around the yellow foam pad
    for (const sy of [0.35, 1.05, 1.75]) {
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(padR + 0.015, padR + 0.015, 0.06, 20), mats.darkMetal);
      strap.position.set(cx, sy, cz);
      gfGroup.add(strap);
    }
  };

  for (const [cx, cz] of [
    [15.5, -20.2], [24.8, -20.2], [34.2, -20.2], [43.5, -20.2],
    [15.5, -28.0], [24.8, -28.0], [34.2, -28.0], [43.5, -28.0],
  ]) {
    addSafetyPaddedColumn(cx, cz, 16.0, 0.46);
  }
  // Yellow safety-padded columns along the Central Covered Corridor (有蓋走廊) as well
  for (const [cx, cz] of [[-5.5, -4.0], [-5.5, 4.0], [-5.5, 12.0]]) {
    addSafetyPaddedColumn(cx, cz, 4.2, 0.34);
  }

  // Landscaped planter beds & benches in Atrium Plaza (matching plan_gf_v2.jpg curved green beds)
  for (const [px, pz] of [[22.0, -21.2], [36.5, -21.2], [22.0, -27.2], [36.5, -27.2]]) {
    gfGroup.add(makeBox(4.8, 0.48, 1.35, mats.stonePier, px, 0.25, pz));
    gfGroup.add(makeBox(4.4, 0.3, 1.0, mats.foliageLight, px, 0.56, pz));
  }

  // Meshy AI Orange-Wood Trophy Cabinets + Giant LED Screen + Stanchions along NE Atrium North wall
  for (const p of PROP_PLACEMENTS.atrium_trophy_cabinet) {
    const cab = await modelLoader.loadOrFallback('atrium_trophy_cabinet', () =>
      createProceduralTrophyCabinet(mats)
    );
    cab.object.position.set(p.x, p.y, p.z);
    cab.object.rotation.y = p.rotationY;
    gfGroup.add(cab.object);
  }

  // Giant Glowing LED Screen mounted on North Atrium wall facing South
  gfGroup.add(makeBox(4.2, 2.3, 0.22, mats.darkMetal, 27.0, 3.0, -30.8));
  const ledFace = new THREE.Mesh(new THREE.PlaneGeometry(3.95, 2.08), mats.ledScreen);
  ledFace.position.set(27.0, 3.0, -30.67);
  gfGroup.add(ledFace);

  // Meshy AI Silver Stanchions with Golden Velvet Ropes in NE Atrium
  for (const p of PROP_PLACEMENTS.stanchion_rope) {
    const stRes = await modelLoader.loadOrFallback('stanchion_rope', () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 12), mats.stainlessSteel));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.92, 10), mats.stainlessSteel);
      pole.position.y = 0.46;
      g.add(pole);
      return g;
    });
    stRes.object.position.set(p.x, p.y, p.z);
    stRes.object.rotation.y = p.rotationY;
    gfGroup.add(stRes.object);
  }

  // Colorful Hanging Student Art Banners across the NE Glass Skylight Atrium (multi-tier)
  const bannerColors = [
    ['#1d7863', '#ffffff'],
    ['#a62639', '#fff1d6'],
    ['#1e5fa8', '#e2f1ff'],
    ['#d97218', '#fff5e0'],
    ['#5d3899', '#f3e8ff'],
    ['#2b8a3e', '#eefbe8'],
  ];
  const bannerMats = bannerColors.map(
    ([bg, acc]) =>
      new THREE.MeshStandardMaterial({
        map: createArtBannerTexture(bg, acc),
        roughness: 0.68,
        side: THREE.DoubleSide,
      })
  );

  // Lower tier (Y = 3.7m, 5 tension cables x 6 colorful banners)
  for (let wi = 0; wi < 5; wi++) {
    const wz = -20.9 - wi * 1.65;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 28, 6), mats.stainlessSteel);
    cable.rotation.z = Math.PI / 2;
    cable.position.set(29.5, 3.76, wz);
    gfGroup.add(cable);
    for (let bi = 0; bi < 6; bi++) {
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 1.2),
        bannerMats[(wi * 2 + bi) % bannerMats.length]
      );
      flag.rotation.x = Math.PI / 2 + 0.16;
      flag.position.set(17.8 + bi * 4.65, 3.68, wz);
      gfGroup.add(flag);
    }
  }

  // Upper atrium skylight tier (Y = 7.8m, festive colorful art banners visible from 1/F & aerial view!)
  for (let ui = 0; ui < 3; ui++) {
    const uz = -21.8 - ui * 2.4;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 27, 6), mats.stainlessSteel);
    cable.rotation.z = Math.PI / 2;
    cable.position.set(29.5, 7.85, uz);
    gfGroup.add(cable);
    for (let bi = 0; bi < 6; bi++) {
      const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(1.9, 1.3),
        bannerMats[(ui * 3 + bi + 1) % bannerMats.length]
      );
      flag.rotation.x = Math.PI / 2 + 0.1;
      flag.position.set(18.2 + bi * 4.5, 7.78, uz);
      gfGroup.add(flag);
    }
  }

  // 2C. Northernmost Wing G/F (多用途室, 護士室, 男女/暢通易達洗手間: X:12.5..48.0, Z:-40.5..-31.2)
  gfGroup.add(makeBox(35.5, 4.2, 9.3, mats.whiteStucco, 30.25, 2.1, -35.85));
  for (let wx = 16; wx <= 45; wx += 4.8) {
    gfGroup.add(makeBox(3.4, 2.2, 0.22, mats.architecturalGlass, wx, 2.2, -31.18, false, false));
  }

  // Upper 3-Story North Cultural Wing (above 1/F Library & Music/VA Room, Y = 8.0m to 18.5m)
  buildArchitecturalWing(upperGroup, mats, {
    w: 36.2,
    h: 10.5,
    d: 9.8,
    cx: 30.25,
    yBase: 8.0,
    cz: -35.85,
    numFloors: 3,
    baysX: 7,
    baysZ: 2,
    towerOffsetX: -0.78,
    towerOffsetZ: 0,
  });

  // =========================================================================
  // 3. WEST & NORTH-WEST ZONE: VEHICULAR ROUNDABOUT & NORTHERN DRIVEWAY
  // =========================================================================
  // Lush green base across West & NW open areas
  const westGreen = makeBox(48, 0.04, 82, mats.grassGround, -33.5, 0.01, 0, false, true);
  westGreen.userData.walkableFloor = 'GF';
  gfGroup.add(westGreen);
  walkableMeshes.push(westGreen);

  // 3A. West-Central Vehicular Roundabout (汽車道迴旋處, center X=-32, Z=1)
  const rCX = -32.0;
  const rCZ = 1.0;
  const rOuter = 15.5;
  const rInner = 8.0;

  // Dual-lane asphalt roundabout ring
  const roundRing = new THREE.Mesh(new THREE.RingGeometry(rInner, rOuter, 48), mats.asphalt);
  roundRing.rotation.x = -Math.PI / 2;
  roundRing.position.set(rCX, 0.055, rCZ);
  roundRing.receiveShadow = true;
  roundRing.userData.walkableFloor = 'GF';
  gfGroup.add(roundRing);
  walkableMeshes.push(roundRing);

  // Helper: Crisp Painted White Road Directional Arrow (points along local +Z)
  const roadPaintMat = new THREE.MeshStandardMaterial({ color: 0xf0f1ec, roughness: 0.82 });
  const createRoadArrow = (scale = 1.0) => {
    const g = new THREE.Group();
    // Arrow shaft
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.38 * scale, 1.85 * scale), roadPaintMat);
    shaft.rotation.x = -Math.PI / 2;
    shaft.position.set(0, 0, -0.35 * scale);
    g.add(shaft);
    // Arrow head triangle
    const headShape = new THREE.Shape();
    headShape.moveTo(0, 1.35 * scale);
    headShape.lineTo(-0.68 * scale, 0.35 * scale);
    headShape.lineTo(0.68 * scale, 0.35 * scale);
    headShape.closePath();
    const headGeo = new THREE.ShapeGeometry(headShape);
    headGeo.rotateX(-Math.PI / 2);
    // Flip Z so tip points toward +Z
    const head = new THREE.Mesh(headGeo, roadPaintMat);
    head.rotation.y = Math.PI;
    head.position.set(0, 0, 1.65 * scale);
    g.add(head);
    return g;
  };

  // Solid white outer & inner curb lane lines around the Roundabout
  const outerLine = new THREE.Mesh(new THREE.RingGeometry(rOuter - 0.36, rOuter - 0.18, 64), roadPaintMat);
  outerLine.rotation.x = -Math.PI / 2;
  outerLine.position.set(rCX, 0.068, rCZ);
  gfGroup.add(outerLine);

  const innerLine = new THREE.Mesh(new THREE.RingGeometry(rInner + 0.18, rInner + 0.36, 64), roadPaintMat);
  innerLine.rotation.x = -Math.PI / 2;
  innerLine.position.set(rCX, 0.068, rCZ);
  gfGroup.add(innerLine);

  // White dashed lane divider circle inside roundabout
  const rMid = (rOuter + rInner) / 2;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 1.45), roadPaintMat);
    dash.position.set(rCX + Math.cos(a) * rMid, 0.07, rCZ + Math.sin(a) * rMid);
    dash.rotation.y = -a;
    gfGroup.add(dash);
  }

  // 8 Painted White Directional Arrows along both outer & inner lanes (HK clockwise roundabout flow)
  for (const laneR of [rInner + 1.85, rOuter - 1.85]) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + (laneR > rMid ? 0.35 : 0.0);
      const arrow = createRoadArrow(1.05);
      arrow.position.set(rCX + Math.cos(a) * laneR, 0.074, rCZ + Math.sin(a) * laneR);
      // Tangent for clockwise flow in XZ plane (where +X is East, +Z is South): (-sin(a), cos(a))
      arrow.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
      gfGroup.add(arrow);
    }
  }

  // Pedestrian Zebra Crossing where SW Pedestrian Walkway approaches the Roundabout
  for (let i = -3; i <= 3; i++) {
    const zebra = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.025, 2.8), roadPaintMat);
    zebra.position.set(-40.5 + i * 1.05, 0.072, 13.8);
    zebra.rotation.y = 0.28;
    gfGroup.add(zebra);
  }

  // White entry lane divider & directional arrow on West Entry Road
  for (let wx = -54; wx <= -45; wx += 2.6) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.025, 0.22), roadPaintMat);
    d.position.set(wx, 0.07, 1.0);
    gfGroup.add(d);
  }
  const entryArrow = createRoadArrow(1.0);
  entryArrow.position.set(-49.5, 0.074, -1.2);
  entryArrow.rotation.y = Math.PI / 2; // Pointing East into roundabout
  gfGroup.add(entryArrow);

  // Central Landscaped Tree Island (radius 7.8m) with raised stone curb & subtropical trees
  const islandCurb = new THREE.Mesh(new THREE.CylinderGeometry(7.9, 8.0, 0.28, 36), mats.concrete);
  islandCurb.position.set(rCX, 0.14, rCZ);
  islandCurb.receiveShadow = true;
  gfGroup.add(islandCurb);

  const islandGrass = new THREE.Mesh(new THREE.CylinderGeometry(7.55, 7.6, 0.32, 36), mats.grassGround);
  islandGrass.position.set(rCX, 0.16, rCZ);
  islandGrass.receiveShadow = true;
  gfGroup.add(islandGrass);

  for (const [ox, oz, sc] of [[0, 0, 1.3], [-3.2, 2.2, 0.95], [3.1, -2.0, 1.05], [-1.8, -3.4, 0.9]]) {
    const t = createCampusTree(mats, sc);
    t.position.set(rCX + ox, 0.3, rCZ + oz);
    gfGroup.add(t);
  }

  // Spur asphalt entry from West perimeter road into Roundabout + East Drop-off apron
  const westEntryRoad = makeBox(14, 0.05, 8.5, mats.asphalt, -50.0, 0.04, 1.0, false, true);
  westEntryRoad.userData.walkableFloor = 'GF';
  gfGroup.add(westEntryRoad);
  walkableMeshes.push(westEntryRoad);

  // East-side Covered Drop-off Area (有蓋上落客區, X:-15.5..-7.0, Z:-6..+14)
  const dropOffFloor = makeBox(11.0, 0.06, 22.0, mats.terraceTile, -11.5, 0.04, 4.0, false, true);
  dropOffFloor.userData.walkableFloor = 'GF';
  gfGroup.add(dropOffFloor);
  walkableMeshes.push(dropOffFloor);
  // Drop-off canopy roof & supporting columns
  gfGroup.add(makeBox(8.5, 0.26, 19.0, mats.whiteStucco, -10.8, 4.05, 4.0));
  for (const dz of [-4.0, 2.0, 8.0, 13.0]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 4.0, 12), mats.whiteStucco);
    c.position.set(-14.6, 2.0, dz);
    c.castShadow = true;
    gfGroup.add(c);
  }

  // 3B. North-West Northern Driveway & Turnaround Loop (北部車道及迴車道: X:-51..-8, Z:-38.5..-19.0)
  const nwCX = -30.0;
  const nwCZ = -28.8;
  const nwShape = new THREE.Shape();
  const nwOuterR = 9.5;
  const nwStraight = 11.5;
  nwShape.absarc(nwStraight, 0, nwOuterR, -Math.PI / 2, Math.PI / 2, false);
  nwShape.absarc(-nwStraight, 0, nwOuterR, Math.PI / 2, Math.PI * 1.5, false);
  nwShape.closePath();

  const nwHole = new THREE.Path();
  const nwInnerR = 3.6;
  nwHole.absarc(nwStraight, 0, nwInnerR, -Math.PI / 2, Math.PI / 2, false);
  nwHole.absarc(-nwStraight, 0, nwInnerR, Math.PI / 2, Math.PI * 1.5, false);
  nwHole.closePath();
  nwShape.holes.push(nwHole);

  const nwGeo = new THREE.ShapeGeometry(nwShape, 32);
  nwGeo.rotateX(-Math.PI / 2);
  const nwRoad = new THREE.Mesh(nwGeo, mats.asphalt);
  nwRoad.position.set(nwCX, 0.055, nwCZ);
  nwRoad.receiveShadow = true;
  nwRoad.userData.walkableFloor = 'GF';
  gfGroup.add(nwRoad);
  walkableMeshes.push(nwRoad);

  // Connecting road spur from NW Turnaround East into North Corridor & South into Roundabout
  const nwEastSpur = makeBox(14.0, 0.05, 6.2, mats.asphalt, -11.5, 0.05, -24.0, false, true);
  nwEastSpur.userData.walkableFloor = 'GF';
  gfGroup.add(nwEastSpur);
  walkableMeshes.push(nwEastSpur);

  const nwConnectSpur = makeBox(6.8, 0.05, 10.5, mats.asphalt, -21.5, 0.05, -15.0, false, true);
  nwConnectSpur.userData.walkableFloor = 'GF';
  gfGroup.add(nwConnectSpur);
  walkableMeshes.push(nwConnectSpur);

  // White lane dashes & directional arrows on the Northern Driveway & Turnaround Loop
  for (let lx = -40; lx <= -18; lx += 3.2) {
    gfGroup.add(makeBox(1.6, 0.025, 0.22, roadPaintMat, lx, 0.072, nwCZ - 6.6, false, false));
    gfGroup.add(makeBox(1.6, 0.025, 0.22, roadPaintMat, lx, 0.072, nwCZ + 6.6, false, false));
  }
  const nwArrowTop = createRoadArrow(1.0);
  nwArrowTop.position.set(-30.0, 0.074, nwCZ - 6.6);
  nwArrowTop.rotation.y = Math.PI / 2; // Eastbound on top straight
  gfGroup.add(nwArrowTop);

  const nwArrowBot = createRoadArrow(1.0);
  nwArrowBot.position.set(-30.0, 0.074, nwCZ + 6.6);
  nwArrowBot.rotation.y = -Math.PI / 2; // Westbound on bottom straight
  gfGroup.add(nwArrowBot);

  const nwArrowSpur = createRoadArrow(0.95);
  nwArrowSpur.position.set(-12.5, 0.074, -24.0);
  nwArrowSpur.rotation.y = Math.PI / 2;
  gfGroup.add(nwArrowSpur);

  // Trees on the NW central landscaped island
  for (const [tx, tz, sc] of [[-38, -28.8, 1.15], [-30, -28.8, 0.95], [-22, -28.8, 1.2]]) {
    const t = createCampusTree(mats, sc);
    t.position.set(tx, 0.1, tz);
    gfGroup.add(t);
  }

  // =========================================================================
  // 4. SOUTH-WEST ZONE: PEDESTRIAN WALKWAY TO SECONDARY SCHOOL (取代舊籃球場!)
  // =========================================================================
  const walkwayCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-34.0, 0, 41.5),
    new THREE.Vector3(-38.0, 0, 32.0),
    new THREE.Vector3(-42.5, 0, 22.0),
    new THREE.Vector3(-40.5, 0, 14.5),
  ]);
  const swWalkway = buildCurvedRibbon(walkwayCurve, 3.4, 0.055, mats.terraceTile, 36);
  swWalkway.userData.walkableFloor = 'GF';
  gfGroup.add(swWalkway);
  walkableMeshes.push(swWalkway);

  // Secondary pedestrian branch connecting SW Walkway East to Main Forecourt & Lobby
  const swBranchCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-38.5, 0, 28.0),
    new THREE.Vector3(-30.0, 0, 24.5),
    new THREE.Vector3(-21.0, 0, 22.5),
  ]);
  const swBranch = buildCurvedRibbon(swBranchCurve, 2.8, 0.055, mats.terraceTile, 24);
  swBranch.userData.walkableFloor = 'GF';
  gfGroup.add(swBranch);
  walkableMeshes.push(swBranch);

  // =========================================================================
  // 5. SOUTH MAIN ENTRANCE, ICONIC PORTICO + SUNKEN GARDEN & CENTRAL SPINE
  // =========================================================================
  // Red-brick Forecourt Plaza (正門廣場, X:-23..+2, Z:29..41)
  const forecourt = makeBox(25, 0.06, 12.5, mats.redBrickPlaza, -10.5, 0.03, 35.0, false, true);
  forecourt.userData.walkableFloor = 'GF';
  gfGroup.add(forecourt);
  walkableMeshes.push(forecourt);

  // Stone Gate Piers & Dark Grey Metal Main Gate along Z = 41 (open center X:-16..-6.5)
  gfGroup.add(makeBox(4.0, 2.4, 0.55, mats.stonePier, -24.5, 1.2, 41.0));
  gfGroup.add(makeBox(4.0, 2.4, 0.55, mats.stonePier, 4.5, 1.2, 41.0));
  const buildGateSection = (xStart, xEnd) => {
    const w = xEnd - xStart;
    const cx = (xStart + xEnd) / 2;
    gfGroup.add(makeBox(w, 0.08, 0.08, mats.darkMetal, cx, 2.15, 41.0));
    gfGroup.add(makeBox(w, 0.08, 0.08, mats.darkMetal, cx, 0.18, 41.0));
    const count = Math.floor(w / 0.35);
    for (let i = 0; i <= count; i++) {
      gfGroup.add(makeBox(0.045, 2.05, 0.045, mats.darkMetal, xStart + (i / count) * w, 1.15, 41.0, false, false));
    }
  };
  buildGateSection(-22.5, -16.0);
  buildGateSection(-6.5, -1.5);

  // Security Guardhouse (保安室 at X=0.5, Z=39.2)
  gfGroup.add(makeBox(4.0, 3.1, 3.5, mats.stonePier, 0.5, 1.55, 39.2));
  gfGroup.add(makeBox(4.5, 0.22, 4.0, mats.darkMetal, 0.5, 3.18, 39.2));
  gfGroup.add(makeBox(2.4, 1.25, 0.08, mats.clearCurtainGlass, 0.5, 1.85, 40.96, false, false));

  // Iconic Diagonal Grand Staircase (28 steps, width 13m, Y=0 to Y=4.2m)
  const stairGroup = new THREE.Group();
  stairGroup.position.set(GRAND_STAIR.bottomCenter.x, 0, GRAND_STAIR.bottomCenter.z);
  stairGroup.rotation.y = GRAND_STAIR.angleRad;

  const stepRise = GRAND_STAIR.height / GRAND_STAIR.steps;
  const stepRun = GRAND_STAIR.stepRun;
  for (let i = 0; i < GRAND_STAIR.steps; i++) {
    const h = (i + 1) * stepRise;
    const stepMesh = makeBox(
      GRAND_STAIR.width,
      h,
      stepRun + 0.02,
      i % 2 === 0 ? mats.concrete : mats.terraceTile,
      0,
      h / 2,
      -(i + 0.5) * stepRun
    );
    stepMesh.userData.walkableFloor = 'STAIRS';
    stairGroup.add(stepMesh);
    walkableMeshes.push(stepMesh);
  }

  const stairSlopeAngle = Math.atan2(GRAND_STAIR.height, GRAND_STAIR.length);
  const stairHypot = Math.hypot(GRAND_STAIR.height, GRAND_STAIR.length);
  for (const side of [-1, 1]) {
    const cheek = makeBox(
      0.45,
      1.15,
      stairHypot,
      mats.whiteStucco,
      side * (GRAND_STAIR.width / 2 + 0.22),
      GRAND_STAIR.height / 2 + 0.35,
      -GRAND_STAIR.length / 2
    );
    cheek.rotation.x = stairSlopeAngle;
    stairGroup.add(cheek);
  }
  for (const rx of [-3.2, 0, 3.2]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, stairHypot, 8), mats.stainlessSteel);
    rail.rotation.x = Math.PI / 2 - stairSlopeAngle;
    rail.position.set(rx, GRAND_STAIR.height / 2 + 0.92, -GRAND_STAIR.length / 2);
    stairGroup.add(rail);
  }
  gfGroup.add(stairGroup);

  // Iconic White Curved Giant Portico with Sunken Rooftop Green Garden & Circular Plaza
  const porticoGroup = new THREE.Group();
  porticoGroup.position.set(GRAND_STAIR.bottomCenter.x, 0, GRAND_STAIR.bottomCenter.z);
  porticoGroup.rotation.y = GRAND_STAIR.angleRad * 0.45;

  for (const [cx, cz] of [[-7.8, -0.4], [7.8, -0.4], [-7.8, -8.8], [7.8, -8.8]]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.64, 6.4, 24), mats.whiteStucco);
    col.position.set(cx, 3.2, cz);
    col.castShadow = true;
    col.receiveShadow = true;
    porticoGroup.add(col);
  }
  porticoGroup.add(makeBox(18.0, 0.55, 11.0, mats.whiteStucco, 0, 6.45, -4.6));
  porticoGroup.add(makeBox(12.8, 0.35, 7.8, mats.warmBeigeWall, 0, 6.1, -4.6));

  const curveShape = new THREE.Shape();
  curveShape.moveTo(-9.0, -10.2);
  curveShape.lineTo(9.0, -10.2);
  curveShape.lineTo(9.0, 0.2);
  curveShape.quadraticCurveTo(0, 1.9, -9.0, 0.2);
  curveShape.closePath();

  const extrudeGeom = new THREE.ExtrudeGeometry(curveShape, {
    depth: 6.2,
    bevelEnabled: false,
    curveSegments: 28,
  });
  extrudeGeom.rotateX(-Math.PI / 2);
  const porticoMass = new THREE.Mesh(extrudeGeom, mats.whiteStucco);
  porticoMass.position.set(0, 6.6, 0);
  porticoMass.castShadow = true;
  porticoMass.receiveShadow = true;
  porticoGroup.add(porticoMass);

  // Curved School Name & Emblem Signboard
  const signW = 17.2;
  const signH = 4.2;
  const signGeo = new THREE.PlaneGeometry(signW, signH, 28, 1);
  const posAttr = signGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const normX = posAttr.getX(i) / (signW / 2);
    posAttr.setZ(i, (1 - normX * normX) * 0.88);
  }
  signGeo.computeVertexNormals();
  const signMesh = new THREE.Mesh(signGeo, mats.schoolSign);
  signMesh.position.set(0, 9.5, 0.26);
  porticoGroup.add(signMesh);

  porticoGroup.add(makeBox(0.8, 12.0, 5.8, mats.orangeWood, -9.4, 6.0, -7.0));

  // Sunken Rooftop Green Garden + Central Circular Plaza atop Portico (Y = 12.8m)
  const rgY = 12.8;
  porticoGroup.add(makeBox(18.0, 0.9, 0.44, mats.whiteStucco, 0, rgY + 0.45, -10.0));
  porticoGroup.add(makeBox(18.0, 0.9, 0.44, mats.whiteStucco, 0, rgY + 0.45, 0.1));
  porticoGroup.add(makeBox(0.44, 0.9, 10.2, mats.whiteStucco, -8.8, rgY + 0.45, -4.95));
  porticoGroup.add(makeBox(0.44, 0.9, 10.2, mats.whiteStucco, 8.8, rgY + 0.45, -4.95));
  porticoGroup.add(makeBox(17.1, 0.18, 9.5, mats.grassGround, 0, rgY + 0.12, -4.95, false, true));
  const circlePlaza = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.7, 0.24, 36), mats.terraceTile);
  circlePlaza.position.set(0, rgY + 0.18, -4.95);
  circlePlaza.receiveShadow = true;
  porticoGroup.add(circlePlaza);

  gfGroup.add(porticoGroup);

  // G/F Admin, School Office, Medical Room, Staff Office, Toilets (X: 1.5..12.0, Z: 17.5..35.5)
  gfGroup.add(makeBox(10.5, 4.2, 18.0, mats.whiteStucco, 6.75, 2.1, 26.5));
  gfGroup.add(makeBox(0.2, 2.2, 12.0, mats.architecturalGlass, 12.05, 2.1, 26.5, false, false));

  // Central North-South Covered Spine Corridor (有蓋走廊 / 小學走廊: X:-7..+12, Z:-36..+24)
  const spineFloor = makeBox(20.0, 0.06, 62.0, mats.atriumTile, 2.5, 0.03, -6.0, false, true);
  spineFloor.userData.walkableFloor = 'GF';
  gfGroup.add(spineFloor);
  walkableMeshes.push(spineFloor);

  // Central Spine Lifts L1/L2, Toilets & Stairs Core (X:1.5..9.8, Z:1.5..13.5)
  gfGroup.add(makeBox(8.3, 4.2, 12.0, mats.whiteStucco, 5.65, 2.1, 7.5));
  gfGroup.add(makeBox(0.18, 2.4, 3.0, mats.stainlessSteel, 1.48, 1.25, 5.0, false, false)); // Lift doors L1/L2

  // ArchViz Finishing Micro-Details: Wall Skirting, Wood Louver Accents, School-Purple Trim & Emissive Corridor LEDs
  const skirtingMat = new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.72 });
  const schoolTrimMat = new THREE.MeshStandardMaterial({ color: 0x4c2a85, roughness: 0.42, metalness: 0.25 });
  const ledGlowMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });

  // Warm dark-grey wall skirting along lift core & G/F teaching block corridor
  gfGroup.add(makeBox(0.08, 0.22, 12.1, skirtingMat, 1.46, 0.11, 7.5, false, false));
  gfGroup.add(makeBox(51.2, 0.22, 0.08, skirtingMat, 31.5, 0.11, -9.96, false, false));

  // Architectural Wood Louver vertical slats accenting lift core West face
  for (let lz = 8.2; lz <= 13.0; lz += 0.45) {
    gfGroup.add(makeBox(0.08, 3.6, 0.12, mats.warmWood, 1.45, 2.05, lz, false, false));
  }
  // School-purple architectural cornice trim along 1/F slab edge facing SE pitch
  gfGroup.add(makeBox(51.6, 0.22, 0.16, schoolTrimMat, 31.5, 4.28, -6.92, false, false));

  // Emissive warm-white LED ceiling light panels along G/F Central Covered Corridor (zero PointLight cost!)
  for (let cz = -24; cz <= 18; cz += 5.5) {
    gfGroup.add(makeBox(1.8, 0.04, 0.45, ledGlowMat, -1.8, 4.04, cz, false, false));
  }
  for (let cx = 10; cx <= 52; cx += 6.0) {
    gfGroup.add(makeBox(1.6, 0.04, 0.4, ledGlowMat, cx, 4.04, -8.4, false, false));
  }

  // =========================================================================
  // 6. SUBTROPICAL PERIMETER & LANDSCAPING TREE CLUSTERS (Building Clearance Protected!)
  // =========================================================================
  // Protected indoor building footprints (G/F & 1/F Grade 1-6 Teaching Block, NE Wing, Atrium, Central Spine)
  const PROTECTED_BUILDING_ZONES = [
    { minX: 5.5, maxX: 57.5, minZ: -18.0, maxZ: -6.4 },   // 1/F Grade 1-6 Classrooms & South Corridor
    { minX: 11.5, maxX: 48.5, minZ: -40.5, maxZ: -17.5 }, // NE Atrium, Library, Music/VA & North Wing
    { minX: -15.5, maxX: 15.0, minZ: -33.5, maxZ: 31.0 }, // Central Spine, Lobby, Admin & Portico
  ];

  const isInsideOrTooCloseToBuilding = (x, z, clearance = 3.5) => {
    for (const b of PROTECTED_BUILDING_ZONES) {
      if (
        x >= b.minX - clearance &&
        x <= b.maxX + clearance &&
        z >= b.minZ - clearance &&
        z <= b.maxZ + clearance
      ) {
        return true;
      }
    }
    return false;
  };

  const treeCoords = [
    // East perimeter (shifted well clear of 1/F Grade 6 east wall X=57.0 & NE wing!)
    [60.5, -36], [60.5, -24], [55.2, 2], [55.2, 14], [55.2, 26], [55.2, 36],
    // North perimeter (outside North Wing Z=-40.5)
    [-52, -40], [-40, -40], [-24, -40], [-10, -39],
    // West & SW pedestrian walkway park landscaping
    [-54.5, -30], [-54.5, -16], [-54.5, 12], [-53.5, 24], [-51.5, 34], [-46, 38], [-27, 36], [-24, 28],
    // South perimeter
    [16, 41.2], [28, 41.2], [42, 41.2],
  ];
  treeCoords.forEach(([tx, tz], idx) => {
    const scale = 0.95 + (idx % 4) * 0.22;
    const canopyRadius = 2.1 * scale;
    if (isInsideOrTooCloseToBuilding(tx, tz, canopyRadius + 1.5)) return;
    const tree = createCampusTree(mats, scale);
    tree.position.set(tx, 0, tz);
    tree.rotation.y = (idx * 1.37) % (Math.PI * 2);
    gfGroup.add(tree);
  });

  return { gfGroup, upperGroup, walkableMeshes };
}
