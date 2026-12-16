import * as THREE from 'three';
import { ATRIUM_VOID, CAMPUS_DIMS } from './campusConfig.js';
import { addDetailedRoof } from './campusGF.js';
import { PROP_PLACEMENTS } from './modelLoader.js';
import { buildGradeClassrooms } from './classrooms.js';

function makeBox(w, h, d, mat, x, y, z, cast = true, receive = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/**
 * White Low Parapet Wall + Translucent Frosted Glass & Stainless Steel Railing
 */
function addGlassRailing(parent, mats, x1, z1, x2, z2, yBase) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;
  const angle = Math.atan2(x2 - x1, z2 - z1);

  const railGroup = new THREE.Group();
  railGroup.position.set(cx, yBase, cz);
  railGroup.rotation.y = angle + Math.PI / 2;

  railGroup.add(makeBox(len, 0.3, 0.22, mats.whiteStucco, 0, 0.15, 0));

  const glass = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, 0.84, 0.04), mats.frostedGlass);
  glass.position.set(0, 0.72, 0);
  railGroup.add(glass);

  const topRail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, len + 0.04, 10),
    mats.stainlessSteel
  );
  topRail.rotation.z = Math.PI / 2;
  topRail.position.set(0, 1.18, 0);
  railGroup.add(topRail);

  const posts = Math.max(2, Math.round(len / 1.8));
  for (let i = 0; i <= posts; i++) {
    const px = -len / 2 + (i / posts) * len;
    railGroup.add(makeBox(0.05, 0.92, 0.05, mats.stainlessSteel, px, 0.74, 0, false, false));
  }

  parent.add(railGroup);
}

/**
 * Procedural Fallback: Library Bookshelf
 */
function createProceduralBookshelf(mats) {
  const g = new THREE.Group();
  g.add(makeBox(2.4, 1.8, 0.45, mats.warmWood, 0, 0.9, 0));
  const bookColors = [0x2b5a8e, 0xb84032, 0x3b7a57, 0xd49b27, 0x6b3fa0, 0xd66828];
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = 0.28 + shelf * 0.4;
    for (let b = 0; b < 9; b++) {
      const mat = new THREE.MeshStandardMaterial({
        color: bookColors[(shelf * 5 + b) % bookColors.length],
        roughness: 0.75,
      });
      g.add(makeBox(0.21, 0.26, 0.34, mat, -0.96 + b * 0.24, sy, 0.08, false, false));
    }
  }
  return g;
}

/**
 * Procedural Fallback: Student Desk & Chair Set
 */
function createProceduralDeskSet(mats) {
  const g = new THREE.Group();
  g.add(makeBox(0.7, 0.04, 0.5, mats.warmWood, 0, 0.72, 0));
  g.add(makeBox(0.04, 0.72, 0.42, mats.darkMetal, -0.3, 0.36, 0));
  g.add(makeBox(0.04, 0.72, 0.42, mats.darkMetal, 0.3, 0.36, 0));
  g.add(makeBox(0.42, 0.04, 0.42, mats.blueAluminum, 0, 0.44, 0.42));
  g.add(makeBox(0.42, 0.38, 0.04, mats.blueAluminum, 0, 0.68, 0.62));
  return g;
}

/**
 * Build the complete v2 First Floor (1/F, Y = 4.2m, ceiling height 3.8m)
 * Strictly aligned with plan_1f_v2.jpg:
 * NW Driveway, West Roundabout, SW Walkway, SE Soccer Pitch & NE Atrium Plaza are OPEN VOIDS!
 */
export async function buildCampus1F(mats, modelLoader, upperGroup) {
  const f1Group = new THREE.Group();
  f1Group.name = 'Campus_1F';

  const walkableMeshes = [];
  const Y = CAMPUS_DIMS.f1Y; // 4.2m
  const H = CAMPUS_DIMS.f1CeilingH; // 3.8m
  const slabT = 0.28;

  const addWalkableSlab = (w, d, cx, cz, mat = mats.terraceTile) => {
    const slab = makeBox(w, slabT, d, mat, cx, Y - slabT / 2, cz, true, true);
    slab.userData.walkableFloor = '1F';
    f1Group.add(slab);
    walkableMeshes.push(slab);
    return slab;
  };

  // =========================================================================
  // 1. SOUTH MAIN ENTRANCE 1/F LOBBY, EXHIBITION HALL & ADMIN WING
  // =========================================================================
  // 1/F Main Entrance Lobby / Exhibition Hall & Open Podium (X:-22.5..+2.0, Z:+13.5..+25.0)
  addWalkableSlab(24.5, 11.5, -10.25, 19.25, mats.atriumTile);
  // Glass railings overlooking SW Walkway & West Roundabout
  addGlassRailing(f1Group, mats, -22.4, 13.6, -22.4, 24.9, Y);
  addGlassRailing(f1Group, mats, -22.4, 13.6, -6.5, 13.6, Y);

  // 1/F East Admin Wing: Principal's Office, VP Office, Conference Room & Large Staff Room
  // (X:+2.2..+12.0, Z:+15.5..+34.5)
  addWalkableSlab(10.0, 19.5, 7.1, 25.0, mats.concrete);
  f1Group.add(makeBox(9.8, H, 19.0, mats.whiteStucco, 7.1, Y + H / 2, 25.0));
  // Recessed dark reflective glass facing East toward SE Soccer Pitch & West toward Lobby
  for (let wz = 18; wz <= 32; wz += 4.5) {
    f1Group.add(makeBox(0.22, 2.2, 3.2, mats.architecturalGlass, 12.02, Y + 2.0, wz, false, false));
  }
  addDetailedRoof(upperGroup, mats, 7.1, Y + H, 25.0, 9.8, 19.0, {
    parapetH: 0.85,
    hvac: true,
    stairTower: false,
  });

  // =========================================================================
  // 2. CENTRAL NORTH-SOUTH COVERED CORRIDOR & EAST SOCCER VIEWING GALLERY
  // =========================================================================
  // Central Spine Corridor (有蓋走廊 / 一樓走廊: X:-6.5..+12.0, Z:-34.0..+15.0)
  addWalkableSlab(18.5, 49.0, 2.75, -9.5, mats.atriumTile);
  // Frosted glass railings along the entire West edge overlooking Roundabout & NW Driveway!
  addGlassRailing(f1Group, mats, -6.4, -34.0, -6.4, 13.6, Y);
  addGlassRailing(f1Group, mats, -6.4, -34.0, 11.8, -34.0, Y);

  // Central Spine Lifts L1/L2 & Toilets Core (X:+1.5..+9.8, Z:+1.5..+13.5)
  f1Group.add(makeBox(8.3, H, 12.0, mats.whiteStucco, 5.65, Y + H / 2, 7.5));
  f1Group.add(makeBox(0.18, 2.4, 3.0, mats.stainlessSteel, 1.48, Y + 1.25, 5.0, false, false));
  addDetailedRoof(upperGroup, mats, 5.65, Y + H, 7.5, 8.5, 12.2, {
    parapetH: 0.85,
    hvac: true,
    stairTower: true,
    towerHeight: 3.0,
    towerOffsetX: 0,
    towerOffsetZ: 0.5,
  });

  // 1/F East Soccer Pitch Viewing Corridor & Gallery (觀景走廊及看台: X:+10.5..+14.8, Z:-10.5..+24.5)
  addWalkableSlab(4.4, 35.0, 12.65, 7.0, mats.terraceTile);
  // Frosted glass & stainless steel railings along East & South edges overlooking SE Soccer Pitch!
  addGlassRailing(f1Group, mats, 14.75, -6.8, 14.75, 24.4, Y);
  addGlassRailing(f1Group, mats, 12.0, 24.4, 14.75, 24.4, Y);

  // Roof canopy over Central Spine Corridor (in upperGroup so floor toggle reveals 1/F cleanly)
  addDetailedRoof(upperGroup, mats, 2.5, Y + H, -11.0, 18.0, 24.0, {
    parapetH: 0.75,
    hvac: false,
    stairTower: false,
  });

  // =========================================================================
  // 3. NORTH-EAST TEACHING BLOCK 1/F: GRADE 1 - GRADE 6 (6 FULL CLASSROOMS!)
  // =========================================================================
  // Extended South Corridor fronting Grade 1 - Grade 6 overlooking SE Soccer Pitch (X:5.5..57.4, Z:-10.0..-6.6)
  addWalkableSlab(52.0, 3.6, 31.4, -8.4, mats.terraceTile);
  addGlassRailing(f1Group, mats, 14.75, -6.75, 57.3, -6.75, Y);
  addGlassRailing(f1Group, mats, 57.3, -10.1, 57.3, -6.75, Y);

  // Build all 6 independent Grade 1 - Grade 6 Classrooms (192 Instanced desks & 192 seated students!)
  const classroomsSystem = await buildGradeClassrooms(f1Group, mats, modelLoader, walkableMeshes);

  // =========================================================================
  // 4. NORTH-EAST ATRIUM RING CORRIDOR (中庭環形走廊) & 16M GLASS SKYLIGHT
  // =========================================================================
  const { minX, maxX, minZ, maxZ } = ATRIUM_VOID; // X: 16..43, Z: -27.5..-20.5

  // Ring Corridor Walkable Slabs on all 4 sides of the NE Atrium Open Void
  addWalkableSlab(4.5, 14.0, 13.75, -24.5, mats.atriumTile); // West ring
  addWalkableSlab(5.0, 14.0, 45.5, -24.5, mats.atriumTile);  // East ring
  addWalkableSlab(36.5, 3.0, 29.75, -19.0, mats.atriumTile); // South ring (along 104-101)
  addWalkableSlab(36.5, 4.0, 29.75, -29.5, mats.atriumTile); // North ring (fronting Library & VA)

  // White Low Parapet + Translucent Frosted Glass & Stainless Steel Railings around NE Void
  addGlassRailing(f1Group, mats, minX, minZ, maxX, minZ, Y); // North void edge
  addGlassRailing(f1Group, mats, minX, maxZ, maxX, maxZ, Y); // South void edge
  addGlassRailing(f1Group, mats, minX, minZ, minX, maxZ, Y); // West void edge
  addGlassRailing(f1Group, mats, maxX, minZ, maxX, maxZ, Y); // East void edge
  // Outer East edge railing
  addGlassRailing(f1Group, mats, 47.9, -31.2, 47.9, -17.8, Y);

  // 16m High Glass Skylight Roof over NE Atrium (in upperGroup)
  const skyY = CAMPUS_DIMS.atriumVoidH;
  const skylight = new THREE.Mesh(new THREE.BoxGeometry(31.0, 0.14, 11.5), mats.skylightGlass);
  skylight.position.set(29.5, skyY, -24.0);
  upperGroup.add(skylight);
  for (let tx = 15.5; tx <= 43.5; tx += 4.66) {
    upperGroup.add(makeBox(0.24, 0.34, 11.8, mats.whitePaintMetal, tx, skyY - 0.2, -24.0, false, false));
  }
  for (let tz = -29.0; tz <= -19.0; tz += 5.0) {
    upperGroup.add(makeBox(31.4, 0.28, 0.24, mats.whitePaintMetal, 29.5, skyY - 0.2, tz, false, false));
  }

  // =========================================================================
  // 5. NORTHERNMOST CULTURAL WING 1/F: PRIMARY LIBRARY, STEM LAB & MUSIC/VA ROOM
  // =========================================================================
  // 5A. Primary School Library & Learning Resource Centre (X:12.0..29.0, Z:-40.5..-31.0)
  addWalkableSlab(17.0, 9.5, 20.5, -35.75, mats.warmWood);
  // North, West, East solid walls of Library
  f1Group.add(makeBox(17.0, H, 0.3, mats.whiteStucco, 20.5, Y + H / 2, -40.5));
  f1Group.add(makeBox(0.3, H, 9.5, mats.whiteStucco, 12.0, Y + H / 2, -35.75));
  f1Group.add(makeBox(0.3, H, 9.5, mats.whiteStucco, 29.0, Y + H / 2, -35.75));

  // Full Floor-to-Ceiling Glass Curtain Wall facing South Atrium Ring Corridor (Z = -31.1)
  // Leaving central doorway (X: 19.0..22.0) open so player can walk right into the library!
  f1Group.add(makeBox(6.8, H - 0.15, 0.12, mats.clearCurtainGlass, 15.5, Y + H / 2, -31.1, false, false));
  f1Group.add(makeBox(6.8, H - 0.15, 0.12, mats.clearCurtainGlass, 25.5, Y + H / 2, -31.1, false, false));
  for (const mx of [12.2, 15.5, 18.9, 22.1, 25.5, 28.8]) {
    f1Group.add(makeBox(0.08, H, 0.16, mats.stainlessSteel, mx, Y + H / 2, -31.1, false, false));
  }

  // Meshy AI Library Bookshelves & Reading Tables inside Primary School Library
  for (const p of PROP_PLACEMENTS.library_bookshelf) {
    const shelf = await modelLoader.loadOrFallback('library_bookshelf', () =>
      createProceduralBookshelf(mats)
    );
    shelf.object.position.set(p.x, p.y, p.z);
    shelf.object.rotation.y = p.rotationY;
    f1Group.add(shelf.object);
  }
  for (const rz of [-34.8, -38.0]) {
    f1Group.add(makeBox(3.2, 0.08, 1.3, mats.warmWood, 20.5, Y + 0.74, rz));
    f1Group.add(makeBox(0.1, 0.72, 1.1, mats.darkMetal, 19.2, Y + 0.36, rz));
    f1Group.add(makeBox(0.1, 0.72, 1.1, mats.darkMetal, 21.8, Y + 0.36, rz));
  }

  // 5B. Computer & Multimedia STEM Lab, Toilets & Music/Visual Arts Room (X:29.0..48.0, Z:-40.5..-31.0)
  addWalkableSlab(19.0, 9.5, 38.5, -35.75, mats.concrete);
  f1Group.add(makeBox(19.0, H, 9.3, mats.whiteStucco, 38.5, Y + H / 2, -35.85));
  for (const wx of [32.0, 38.5, 44.5]) {
    f1Group.add(makeBox(4.2, 2.3, 0.22, mats.architecturalGlass, wx, Y + 2.0, -31.18, false, false));
  }

  return { f1Group, walkableMeshes, classroomsSystem };
}
