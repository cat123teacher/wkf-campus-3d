import * as THREE from 'three';

/**
 * Unified Grade 1 - Grade 6 & Adult Realistic Height Scaling System (src/heightScale.js)
 * - Zero extra Draw Calls or geometry overhead
 * - Exact Box3 rawHeight measurement + strict ground-plane shoe alignment (box.min.y === 0)
 * - Shared across Protagonist, Roaming NPCs, Assembly Formation, Vignettes, Traffic & 1/F Classrooms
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

export const REFERENCE_STUDENT_HEIGHT = 1.30;

export function clampGrade(grade) {
  const n = Math.round(Number(grade) || 3);
  return Math.max(1, Math.min(6, n));
}

/**
 * Returns realistic target height (meters) for Grade 1–6.
 * @param {number} grade 1..6
 * @param {boolean} withJitter whether to apply natural ±0.03..0.04m individual variation
 * @param {number|null} seed optional deterministic seed (e.g. NPC id) so heights stay stable
 */
export function getGradeTargetHeight(grade, withJitter = true, seed = null) {
  const g = clampGrade(grade);
  const spec = GRADE_HEIGHT_SPECS[g];
  if (!withJitter) return spec.base;
  let r;
  if (typeof seed === 'number') {
    const s = Math.sin(seed * 12.9898 + g * 78.233) * 43758.5453;
    r = (s - Math.floor(s)) * 2 - 1; // [-1, 1]
  } else {
    r = Math.random() * 2 - 1;
  }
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
 * by measuring its true Box3 height first, scaling cleanly, and snapping shoe soles to y = 0.
 *
 * @param {THREE.Object3D} modelObj The character model (not the outer world-positioned root!)
 * @param {number} targetHeight Target height in meters
 * @param {{ centerXZ?: boolean, subtleProportion?: boolean }} [opts]
 * @returns {{ actualHeight: number, scaleY: number, scaleXZ: number }}
 */
export function normalizeCharacterToHeight(
  modelObj,
  targetHeight,
  { centerXZ = false, subtleProportion = true } = {}
) {
  modelObj.updateMatrixWorld(true);
  const box1 = new THREE.Box3().setFromObject(modelObj);
  const size1 = new THREE.Vector3();
  box1.getSize(size1);
  const rawHeight = size1.y > 0.01 ? size1.y : targetHeight;

  const scaleY = targetHeight / rawHeight;
  // Keep very subtle XZ proportion balance (at most ±3%) so G6 isn't overly bulky and G1 isn't squished
  const propAdjust = subtleProportion
    ? THREE.MathUtils.clamp(1 + (REFERENCE_STUDENT_HEIGHT / targetHeight - 1) * 0.08, 0.97, 1.03)
    : 1.0;
  const scaleXZ = scaleY * propAdjust;

  modelObj.scale.set(
    modelObj.scale.x * scaleXZ,
    modelObj.scale.y * scaleY,
    modelObj.scale.z * scaleXZ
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

  return { actualHeight: targetHeight, scaleY, scaleXZ };
}

/**
 * Overhead UI Y-offset helper (bubbles, tags, quest markers)
 */
export function getOverheadY(actualHeight, extraOffset = 0.25) {
  return (Number(actualHeight) || REFERENCE_STUDENT_HEIGHT) + extraOffset;
}
