import * as THREE from 'three';

/**
 * Unified Grade 1 - Grade 6 Height & Body Build Variation System (src/heightScale.js)
 * - Zero extra Draw Calls or geometry overhead
 * - Exact Box3 rawHeight measurement + strict ground-plane shoe alignment (box.min.y === 0)
 * - Non-uniform width/depth build scaling applied ONLY to the outer character root (ZERO skeleton shearing!)
 */

export const GRADE_HEIGHT_SPECS = {
  1: { base: 1.18, jitter: 0.03, seatedScale: 0.86, label: 'Grade 1', zh: '小一' },
  2: { base: 1.24, jitter: 0.03, seatedScale: 0.91, label: 'Grade 2', zh: '小二' },
  3: { base: 1.30, jitter: 0.03, seatedScale: 0.96, label: 'Grade 3', zh: '小三' },
  4: { base: 1.36, jitter: 0.035, seatedScale: 1.00, label: 'Grade 4', zh: '小四' },
  5: { base: 1.43, jitter: 0.035, seatedScale: 1.05, label: 'Grade 5', zh: '小五' },
  6: { base: 1.51, jitter: 0.04, seatedScale: 1.10, label: 'Grade 6', zh: '小六' },
};

export const ADULT_HEIGHT_SPECS = {
  female_teacher: 1.66,
  male_teacher: 1.75,
  principal: 1.75,
};

export const PLAYER_BUILD_SPECS = {
  slim: { id: 'slim', label: '纖瘦', widthFactor: 0.90, depthFactor: 0.895 },
  standard: { id: 'standard', label: '標準', widthFactor: 1.00, depthFactor: 1.00 },
  chubby: { id: 'chubby', label: '圓潤', widthFactor: 1.12, depthFactor: 1.126 },
};

export const REFERENCE_STUDENT_HEIGHT = 1.30;

function seededUnit(seed, salt = 0) {
  if (typeof seed === 'number') {
    const x = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
    return x - Math.floor(x); // [0, 1)
  }
  return Math.random();
}

export function clampGrade(grade) {
  const n = Math.round(Number(grade) || 3);
  return Math.max(1, Math.min(6, n));
}

export function normalizeBuildId(buildId) {
  if (buildId === 'slim' || buildId === 'chubby') return buildId;
  return 'standard';
}

export function getPlayerBuildSpec(buildId) {
  return PLAYER_BUILD_SPECS[normalizeBuildId(buildId)];
}

/**
 * Computes front-back depthFactor coupled with widthFactor so rounded builds
 * have natural 3D volume (never flattened cardboard), strictly clamped to [0.87, 1.16].
 */
export function computeDepthFactor(widthFactor) {
  const w = THREE.MathUtils.clamp(Number(widthFactor) || 1.0, 0.87, 1.16);
  return Number(THREE.MathUtils.clamp(1 + (w - 1) * 1.05, 0.87, 1.16).toFixed(3));
}

/**
 * Realistic student body build distribution:
 * - 20% Slim (0.87 - 0.93)
 * - 55% Standard (0.95 - 1.05)
 * - 25% Chubby / Sturdy (1.07 - 1.16)
 */
export function getRandomStudentBuild(seed = null) {
  const roll = seededUnit(seed, 19);
  const t = seededUnit(seed, 47);
  let buildType = 'standard';
  let widthFactor = 1.0;

  if (roll < 0.20) {
    buildType = 'slim';
    widthFactor = 0.87 + t * 0.06; // 0.87 - 0.93
  } else if (roll < 0.75) {
    buildType = 'standard';
    widthFactor = 0.95 + t * 0.10; // 0.95 - 1.05
  } else {
    buildType = 'chubby';
    widthFactor = 1.07 + t * 0.09; // 1.07 - 1.16
  }

  widthFactor = Number(THREE.MathUtils.clamp(widthFactor, 0.87, 1.16).toFixed(3));
  const depthFactor = computeDepthFactor(widthFactor);
  return { buildType, widthFactor, depthFactor };
}

/**
 * Subtle realistic adult body variation for Teachers, Principal & Traffic Warden (0.94 - 1.08)
 */
export function getAdultBuild(seed = null) {
  const t = seededUnit(seed, 73);
  const widthFactor = Number((0.94 + t * 0.14).toFixed(3));
  const depthFactor = computeDepthFactor(widthFactor);
  return { buildType: 'adult', widthFactor, depthFactor };
}

/**
 * Narrower seated classroom build variation (0.88 - 1.12) to guarantee zero desk/chair clipping
 */
export function getClassroomStudentBuild(seed = null) {
  const raw = getRandomStudentBuild(seed);
  const widthFactor = Number(THREE.MathUtils.clamp(raw.widthFactor, 0.88, 1.12).toFixed(3));
  const depthFactor = Number(THREE.MathUtils.clamp(computeDepthFactor(widthFactor), 0.88, 1.12).toFixed(3));
  return { buildType: raw.buildType, widthFactor, depthFactor };
}

/**
 * Returns realistic target height (meters) for Grade 1–6.
 */
export function getGradeTargetHeight(grade, withJitter = true, seed = null) {
  const g = clampGrade(grade);
  const spec = GRADE_HEIGHT_SPECS[g];
  if (!withJitter) return spec.base;
  const r = seededUnit(seed, g) * 2 - 1; // [-1, 1]
  return Number((spec.base + r * spec.jitter).toFixed(3));
}

export function getSeatedGradeScale(grade) {
  return GRADE_HEIGHT_SPECS[clampGrade(grade)].seatedScale;
}

/**
 * Cadence multiplier so shorter Grade 1 kids take brisker, non-sliding steps
 * and taller Grade 6 students stride naturally. Clamped cleanly to [0.88, 1.18].
 */
export function getWalkCadenceFactor(actualHeight) {
  const h = Math.max(0.95, Number(actualHeight) || REFERENCE_STUDENT_HEIGHT);
  return THREE.MathUtils.clamp(REFERENCE_STUDENT_HEIGHT / h, 0.88, 1.18);
}

/**
 * Normalizes any character Object3D (GLB or procedural) to an exact targetHeight in meters
 * and optional outer-root body build (widthFactor, depthFactor), snapping shoe soles to y = 0.
 * Never scales inner skeleton bones so animations stay 100% shear-free!
 */
export function normalizeCharacterToHeight(
  modelObj,
  targetHeight,
  {
    centerXZ = false,
    subtleProportion = true,
    widthFactor = 1.0,
    depthFactor = null,
  } = {}
) {
  modelObj.updateMatrixWorld(true);
  const box1 = new THREE.Box3().setFromObject(modelObj);
  const size1 = new THREE.Vector3();
  box1.getSize(size1);
  const rawHeight = size1.y > 0.01 ? size1.y : targetHeight;

  const scaleY = targetHeight / rawHeight;
  const propAdjust = subtleProportion
    ? THREE.MathUtils.clamp(1 + (REFERENCE_STUDENT_HEIGHT / targetHeight - 1) * 0.08, 0.97, 1.03)
    : 1.0;

  const safeW = THREE.MathUtils.clamp(Number(widthFactor) || 1.0, 0.87, 1.16);
  const safeD =
    depthFactor !== null && depthFactor !== undefined
      ? THREE.MathUtils.clamp(Number(depthFactor) || 1.0, 0.87, 1.16)
      : computeDepthFactor(safeW);

  const scaleX = scaleY * propAdjust * safeW;
  const scaleZ = scaleY * propAdjust * safeD;

  modelObj.scale.set(
    modelObj.scale.x * scaleX,
    modelObj.scale.y * scaleY,
    modelObj.scale.z * scaleZ
  );
  modelObj.updateMatrixWorld(true);

  const box2 = new THREE.Box3().setFromObject(modelObj);
  const center2 = new THREE.Vector3();
  box2.getCenter(center2);

  // Snap soles precisely to local y = 0 (zero floating, zero sinking into ground!)
  modelObj.position.y -= box2.min.y;
  if (centerXZ) {
    modelObj.position.x -= center2.x;
    modelObj.position.z -= center2.z;
  }
  modelObj.updateMatrixWorld(true);

  return { actualHeight: targetHeight, widthFactor: safeW, depthFactor: safeD, scaleX, scaleY, scaleZ };
}

/**
 * Overhead UI Y-offset helper (bubbles, tags, quest markers)
 */
export function getOverheadY(actualHeight, extraOffset = 0.25) {
  return (Number(actualHeight) || REFERENCE_STUDENT_HEIGHT) + extraOffset;
}
