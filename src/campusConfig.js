/**
 * Centralized Campus Spatial Configuration — v2 + Grade 1-6 Classrooms (1 Unit = 1 Meter)
 * Campus footprint: 115m (East-West, X: -57.5..+57.5) x 85m (North-South, Z: -42.5..+42.5)
 * Coordinate convention: +X = East, -X = West, -Z = North, +Z = South, +Y = Up
 */

export const CAMPUS_DIMS = {
  width: 115,
  depth: 85,
  halfW: 57.5,
  halfD: 42.5,
  gfY: 0,
  f1Y: 4.2,
  f1CeilingH: 3.8,
  f2Y: 8.0,
  atriumVoidH: 16.0,
};

/**
 * Iconic Diagonal Grand Staircase (正門斜大樓梯直上一樓)
 */
export const GRAND_STAIR = {
  bottomCenter: { x: -11.5, z: 33.5 },
  width: 13.0,
  steps: 28,
  stepRun: 0.4,
  length: 28 * 0.4, // 11.2m
  height: 4.2,
  angleRad: (14 * Math.PI) / 180,
};

const _sinA = Math.sin(GRAND_STAIR.angleRad);
const _cosA = Math.cos(GRAND_STAIR.angleRad);
export const STAIR_BASIS = {
  dirX: -_sinA,
  dirZ: -_cosA,
  rightX: _cosA,
  rightZ: -_sinA,
  topCenter: {
    x: GRAND_STAIR.bottomCenter.x - _sinA * GRAND_STAIR.length,
    z: GRAND_STAIR.bottomCenter.z - _cosA * GRAND_STAIR.length,
  },
  bottomApproach: {
    x: GRAND_STAIR.bottomCenter.x + _sinA * 1.8,
    z: GRAND_STAIR.bottomCenter.z + _cosA * 1.8,
  },
  topApproach: {
    x: GRAND_STAIR.bottomCenter.x - _sinA * (GRAND_STAIR.length + 1.8),
    z: GRAND_STAIR.bottomCenter.z - _cosA * (GRAND_STAIR.length + 1.8),
  },
};

export function worldToStairLocal(x, z) {
  const dx = x - GRAND_STAIR.bottomCenter.x;
  const dz = z - GRAND_STAIR.bottomCenter.z;
  const u = dx * STAIR_BASIS.rightX + dz * STAIR_BASIS.rightZ;
  const v = dx * STAIR_BASIS.dirX + dz * STAIR_BASIS.dirZ;
  return { u, v };
}

export function stairLocalToWorld(u, v) {
  const x = GRAND_STAIR.bottomCenter.x + u * STAIR_BASIS.rightX + v * STAIR_BASIS.dirX;
  const z = GRAND_STAIR.bottomCenter.z + u * STAIR_BASIS.rightZ + v * STAIR_BASIS.dirZ;
  const t = Math.max(0, Math.min(1, v / GRAND_STAIR.length));
  const y = t * GRAND_STAIR.height;
  return { x, y, z };
}

/**
 * North-East Atrium Open Void on 1/F (overlooking G/F Atrium Plaza below)
 */
export const ATRIUM_VOID = {
  minX: 16.0,
  maxX: 43.0,
  minZ: -27.5,
  maxZ: -20.5,
};

/**
 * 6 Independent Classrooms on 1/F: Grade 1 to Grade 6 (West -> East)
 * Each room: 8.5m wide x 7.5m deep x 3.8m tall (X: 6.0..57.0, Z: -17.5..-10.0)
 */
export const CLASSROOM_SPECS = Array.from({ length: 6 }, (_, i) => {
  const grade = i + 1;
  const minX = 6.0 + i * 8.5;
  const maxX = minX + 8.5;
  const minZ = -17.5;
  const maxZ = -10.0;
  const heightMeters = Number((1.15 + i * 0.066).toFixed(2)); // 1.15m (G1) -> 1.48m (G6)
  return {
    grade,
    name: `Grade ${grade}`,
    minX,
    maxX,
    minZ,
    maxZ,
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
    doorX: minX + 1.15,
    doorZ: maxZ,
    heightMeters,
    heightScale: Number((heightMeters / 1.38).toFixed(3)),
  };
});

/**
 * Build simplified grouped colliders for the 6 classrooms:
 * - Room divider walls + South viewing walls (leaving every 1.6m door open!)
 * - 4 grouped double-desk column AABBs per room (keeps 0.78m aisles & 2m front zone walkable!)
 */
function buildClassroomColliders1F() {
  const boxes = [];
  // North exterior wall of all 6 rooms
  boxes.push({ minX: 5.8, maxX: 57.2, minZ: -17.7, maxZ: -17.25 });

  // 7 vertical divider walls between rooms
  for (let i = 0; i <= CLASSROOM_SPECS.length; i++) {
    const wx = 6.0 + i * 8.5;
    boxes.push({ minX: wx - 0.14, maxX: wx + 0.14, minZ: -17.5, maxZ: -10.0 });
  }

  // Per-room South corridor viewing wall (leaving West-side 1.9m net open door!) + 4 grouped desk blocks
  // Pair centers spaced 2.10m apart; collider half-width 0.54m -> 1.02m net walkable aisle (>= 0.95m)!
  const pairCentersX = [-3.15, -1.05, 1.05, 3.15];
  for (const room of CLASSROOM_SPECS) {
    // South wall right of open doorway (net opening: 2.05 - 0.14 = 1.91m >= 1.5m)
    boxes.push({ minX: room.minX + 2.05, maxX: room.maxX, minZ: -10.14, maxZ: -9.86 });

    // 4 grouped double-desk blocks (each covers 2x4 = 8 desks + seated students as 1 simple AABB)
    for (const px of pairCentersX) {
      const cx = room.centerX + px;
      boxes.push({
        minX: cx - 0.54,
        maxX: cx + 0.54,
        minZ: room.centerZ - 1.66,
        maxZ: room.centerZ + 2.52,
      });
    }
  }
  return boxes;
}

/**
 * Walkable bounding boxes on 1/F (Y = 4.2m)
 */
export const WALKABLE_1F_ZONES = [
  // 1/F Main Entrance Lobby / Exhibition Hall & Open Podium
  { minX: -22.2, maxX: 14.5, minZ: 13.5, maxZ: 24.6 },
  // 1/F Central North-South Covered Corridor (seamlessly connected North to Atrium Ring!)
  { minX: -6.1, maxX: 14.4, minZ: -33.6, maxZ: 16.0 },
  // 1/F East Soccer Pitch Viewing Corridor & Gallery
  { minX: 9.8, maxX: 14.5, minZ: -10.5, maxZ: 24.2 },
  // 1/F Teaching Block South Corridor fronting Grade 1 - Grade 6 (X: 5.5..57.2)
  { minX: 5.5, maxX: 57.2, minZ: -10.4, maxZ: -6.8 },
  // 1/F Grade 1 - Grade 6 Classrooms Interiors (walkable through every open door & 0.78m aisles!)
  { minX: 6.1, maxX: 56.9, minZ: -17.3, maxZ: -9.8 },
  // 1/F Atrium Ring Corridor around ATRIUM_VOID
  { minX: 5.5, maxX: 16.0, minZ: -31.5, maxZ: -17.2 },
  { minX: 43.0, maxX: 47.6, minZ: -31.5, maxZ: -17.2 },
  { minX: 5.5, maxX: 47.6, minZ: -20.5, maxZ: -17.2 },
  { minX: 5.5, maxX: 47.6, minZ: -31.5, maxZ: -27.5 },
  // 1/F Primary School Library interior walkway
  { minX: 12.4, maxX: 28.6, minZ: -40.0, maxZ: -30.5 },
];

/**
 * Solid obstacle AABBs on G/F (Y = 0)
 */
export const COLLIDERS_GF = [
  { minX: -1.5, maxX: 2.5, minZ: 37.5, maxZ: 41.0 },
  { minX: -22.5, maxX: -16.0, minZ: 40.5, maxZ: 41.6 },
  { minX: -6.5, maxX: -1.5, minZ: 40.5, maxZ: 41.6 },
  { minX: 1.5, maxX: 12.0, minZ: 17.5, maxZ: 35.5 },
  { minX: 1.5, maxX: 9.8, minZ: 1.5, maxZ: 13.5 },
  { minX: 13.5, maxX: 17.2, minZ: -3.5, maxZ: 23.5 },
  { minX: 33.2, maxX: 36.8, minZ: -0.5, maxZ: 1.2 },
  { minX: 33.2, maxX: 36.8, minZ: 32.8, maxZ: 34.5 },
  // NE 6-Story Teaching Block G/F Classrooms (aligned under Grade 1-6)
  { minX: 6.2, maxX: 56.8, minZ: -17.6, maxZ: -10.2 },
  // NE Northernmost Wing
  { minX: 12.5, maxX: 48.0, minZ: -40.5, maxZ: -31.2 },
  // West Roundabout Central Tree Island
  { minX: -39.0, maxX: -25.0, minZ: -6.0, maxZ: 8.0 },
  // NW Northern Driveway Central Green Island
  { minX: -41.0, maxX: -19.0, minZ: -32.0, maxZ: -25.5 },
];

/**
 * Solid obstacle AABBs on 1/F (Y = 4.2m)
 */
export const COLLIDERS_1F = [
  {
    minX: ATRIUM_VOID.minX - 0.25,
    maxX: ATRIUM_VOID.maxX + 0.25,
    minZ: ATRIUM_VOID.minZ - 0.25,
    maxZ: ATRIUM_VOID.maxZ + 0.25,
  },
  { minX: 2.5, maxX: 11.4, minZ: 16.2, maxZ: 34.5 },
  { minX: 1.8, maxX: 9.4, minZ: 2.0, maxZ: 13.0 },
  // Grade 1 - Grade 6 classroom walls + grouped 4-block seat colliders
  ...buildClassroomColliders1F(),
  // 1/F Library South glass wall left & right of open central doorway (X:18.8..22.2)
  { minX: 12.0, maxX: 18.6, minZ: -31.3, maxZ: -30.9 },
  { minX: 22.4, maxX: 29.0, minZ: -31.3, maxZ: -30.9 },
  // 1/F Computer STEM Lab, Toilets & Music/VA Room
  { minX: 29.2, maxX: 48.0, minZ: -40.5, maxZ: -31.2 },
];

/**
 * Updated Teleport Destinations (1/F includes Grade 1 - Grade 6 classroom entrances!)
 */
export const TELEPORT_POINTS = [
  // G/F
  { id: 'gf-gate', floor: 'GF', name: '正門廣場', pos: [-11.5, 0, 38.0], lookAt: [-11.5, 4.0, 24.0] },
  { id: 'gf-lift', floor: 'GF', name: '升降機 L1/L2', pos: [-0.35, 0, 5.0], lookAt: [1.45, 1.5, 5.0] },
  { id: 'gf-roundabout', floor: 'GF', name: '汽車道迴旋處', pos: [-17.5, 0, 4.0], lookAt: [-32.0, 1.5, 1.0] },
  { id: 'gf-walkway', floor: 'GF', name: '通往中學行人通道', pos: [-37.0, 0, 30.0], lookAt: [-32.0, 1.5, 10.0] },
  { id: 'gf-soccer', floor: 'GF', name: '東南足球場', pos: [35.0, 0, 24.0], lookAt: [35.0, 1.5, 6.0] },
  { id: 'gf-atrium', floor: 'GF', name: '東北中庭廣場', pos: [28.0, 0, -24.0], lookAt: [28.0, 2.5, -32.0] },
  { id: 'gf-north-wing', floor: 'GF', name: '多用途室與護士室', pos: [19.0, 0, -29.2], lookAt: [24.0, 2.0, -35.0] },
  // 1/F
  { id: '1f-lobby', floor: '1F', name: '一樓主入口大堂', pos: [-13.0, 4.2, 18.5], lookAt: [-2.0, 4.5, 14.0] },
  { id: '1f-viewing', floor: '1F', name: '足球場觀景走廊', pos: [12.8, 4.2, 12.0], lookAt: [35.0, 1.0, 17.0] },
  ...CLASSROOM_SPECS.map((room) => ({
    id: `1f-grade-${room.grade}`,
    floor: '1F',
    name: `Grade ${room.grade}`,
    pos: [room.doorX, 4.2, -8.5],
    lookAt: [room.centerX, 5.2, room.centerZ - 1.5],
  })),
  { id: '1f-library', floor: '1F', name: '小學圖書館', pos: [20.5, 4.2, -32.5], lookAt: [20.5, 5.4, -37.0] },
  { id: '1f-music-va', floor: '1F', name: '音樂及視覺藝術室', pos: [44.5, 4.2, -29.2], lookAt: [44.5, 5.2, -35.0] },
];

/**
 * Interactive Glowing Check-in Hotspots (including all 6 Grade 1-6 classroom doors!)
 */
export const HOTSPOTS = [
  {
    id: 'hs-gate',
    floor: 'GF',
    floorLabel: '地下 G/F · 正門地標',
    title: '正門白色弧形門樓與斜大樓梯',
    pos: [-11.5, 0.05, 35.5],
    radius: 3.4,
    desc: '香港浸會大學附屬學校王錦輝中小學正門廣場。四根巨型白色圓柱托起宏偉弧形門樓與天台下沉綠化圓形花園，下方為 28 級斜大樓梯，直達一樓主入口展覽大廳。',
    facts: ['28 級斜大樓梯', '直達 1/F 展覽大廳', '安睦里正門入口'],
  },
  {
    id: 'hs-atrium',
    floor: 'GF',
    floorLabel: '地下 G/F · 東北中庭',
    title: '東北中庭廣場與玻璃天幕中庭',
    pos: [24.0, 0.05, -24.0],
    radius: 3.6,
    desc: '位於 6 層教學樓北側的寬闊中庭廣場與玻璃天幕中庭，陳列橘木玻璃獎盃展示櫃、金色絨布圍欄、鮮黃色柱底防撞墊與多層彩色學生藝術掛旗。',
    facts: ['16m 挑空玻璃天幕', '橘木玻璃獎盃櫃', '彩色學生藝術掛旗'],
  },
  {
    id: 'hs-soccer',
    floor: 'GF',
    floorLabel: '地下 G/F · 東南運動區',
    title: '東南綠色草地足球場與三線跑道',
    pos: [35.0, 0.05, 17.0],
    radius: 4.5,
    desc: '坐落於校園東南角的標準草地足球場與外圍 3 條磚紅色塑膠跑道，西側緊鄰中央走廊設有階梯式看台及休憩區，一樓觀景走廊亦可俯瞰全場賽事。',
    facts: ['條紋草地足球場', '3 線磚紅塑膠跑道', '西側看台與 1/F 觀景台'],
  },
  {
    id: 'hs-library',
    floor: '1F',
    floorLabel: '一樓 1/F · 文化學習北翼',
    title: '小學圖書館及學習資源中心',
    pos: [20.5, 4.25, -29.5],
    radius: 3.4,
    desc: '位於一樓最北端中庭環形走廊旁，全落地玻璃幕牆面向中庭挑空區，館內擺放實木書架與閱讀桌，毗鄰電腦及多媒體創科室與音樂視覺藝術室。',
    facts: ['全落地玻璃幕牆', '雙面實木圖書架', '俯瞰東北中庭廣場'],
  },
  // 6 Classroom Door Info Hotspots (Grade 1 - Grade 6)
  ...CLASSROOM_SPECS.map((room) => ({
    id: `hs-grade-${room.grade}`,
    floor: '1F',
    floorLabel: `一樓 1/F · 小${['一', '二', '三', '四', '五', '六'][room.grade - 1]}課室`,
    title: `Grade ${room.grade}｜32 人（16 男 16 女）`,
    pos: [room.doorX, 4.25, -8.9],
    radius: 2.2,
    desc: `標準 8.5m × 7.5m 小學課室，採「4 組雙人併桌 × 4 橫排」佈局，共配置 32 套書桌椅與 32 名男女同桌配對學生（平均身高約 ${room.heightMeters}m）。前方設有互動電子白板與教師講台，歡迎直接走進課室參觀！`,
    facts: ['32 人（16 男 16 女）', '4 組併桌 × 4 橫排', `平均身高 ${room.heightMeters}m`],
  })),
];

/**
 * Determine human-readable zone name from player position
 */
export function getZoneName(x, y, z) {
  if (y > 0.3 && y < 3.9) return '正門斜大樓梯';
  if (y >= 3.9) {
    for (const room of CLASSROOM_SPECS) {
      if (x >= room.minX && x <= room.maxX && z >= room.minZ && z <= room.maxZ) {
        return `${room.name} 課室（32 人）`;
      }
    }
    if (z < -30.5 && x >= 12 && x < 29) return '小學圖書館及學習資源中心';
    if (z < -30.5 && x >= 29 && x < 41) return '電腦及多媒體創科室';
    if (z < -30.5 && x >= 41) return '音樂及視覺藝術室';
    if (x >= 6 && z >= -31.5 && z <= -17.5) return '中庭環形走廊';
    if (x >= 5.5 && z > -10.5 && z <= -6.5) return '一樓 Grade 1–6 課室走廊';
    if (x >= 10.5 && z > -6.5) return '一樓足球場觀景走廊及看台';
    if (z >= 13.5 && x < 2.5) return '一樓主入口大堂 / 展覽大廳';
    if (z >= 13.5 && x >= 2.5) return '校長室 / 教員室行政區';
    return '一樓中央有蓋走廊';
  }
  // G/F
  if (x >= 17.5 && z >= -6.5) return '東南綠色草地足球場與跑道';
  if (x >= 12.5 && x < 17.5 && z >= -6.5 && z <= 25) return '足球場看台及休憩區';
  if (x >= 12 && z < -30.5) return '北翼多用途室與護士室';
  if (x >= 12 && z >= -30.5 && z <= -18.0) return '東北中庭廣場與玻璃天幕中庭';
  if (x >= 6 && z > -18.0 && z < -6.5) return '教學樓地下課室 (G/F)';
  if (x <= -16 && z >= 16) return '行人通道（通往中學）';
  if (x <= -16 && z < -17) return '北部車道及迴車道';
  if (x <= -16 && z >= -17 && z < 16) return '西面汽車道迴旋處';
  if (x > -16 && x <= -6.5 && z >= -7 && z <= 14) return '有蓋上落客區';
  if (z >= 26) return '正門廣場 / 露天廣場';
  if (z >= 14 && x < 2) return '地下大堂 / 接待處';
  if (z >= 14 && x >= 2) return '校務處 / 醫療室 / 教師辦公室';
  return '中央有蓋走廊 / 小學走廊';
}
